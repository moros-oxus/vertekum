import {
  type Dirent,
  type FSWatcher,
  watch as fsWatch,
  readdirSync,
  statSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import {
  type Diagnostic,
  EXPORTER_SERVICE,
  type ExporterService,
  runTargets,
  TYPE_LOWERING_SERVICE,
  type TypeLoweringService,
} from '@vertekum/core';
import { writeTextFile } from '@vertekum/core/node';
import { loadProject, type Project } from '../loadProject';
import { readTargets } from './build';
import { collectDiagnostics, formatDiagnostic } from './check';
import { writeArtifacts } from './run-contributed';

/**
 * `vertekum watch`: one ordered pass on every change — reload, generators, check, targets.
 *
 * A fourth verb rather than `build --watch`, because `build` terminates with a meaningful exit
 * code that CI and agents depend on, and rather than `dev`, which means Vite plus the bridge. The
 * loop writes files and nothing else: whoever watches those files (Vite, and so Ladle) reacts.
 */

export interface WatchOptions {
  /** The project directory — reloaded from disk on every pass. */
  cwd: string;
  target?: string[];
  /** Emit one JSON event per line on stdout instead of human progress on stderr. */
  json?: boolean;
  /** Quiet period before a pass starts; a multi-file save is then one rebuild. */
  debounceMs?: number;
}

export interface PassResult {
  ok: boolean;
  /** Paths written this pass, relative to the project dir. */
  files: string[];
  diagnostics: Diagnostic[];
  ms: number;
  /** Set when a generator threw or the project failed to load. */
  error?: string;
}

const DEBOUNCE_MS = 120;

/**
 * One pass. Generators run first and their artifacts ARE written — a built schema is an input to
 * the check that follows, so the project is reloaded to pick them up. Export targets are written
 * only when the check passes, which is what keeps the last good output on disk for a consumer.
 */
export async function runPass(options: WatchOptions): Promise<PassResult> {
  const started = Date.now();
  const files: string[] = [];
  const done = (rest: Omit<PassResult, 'files' | 'ms'>): PassResult => ({
    ...rest,
    files,
    ms: Date.now() - started,
  });

  let project: Project;
  try {
    project = await loadProject(options.cwd, { fresh: true });
  } catch (error) {
    return done({
      ok: false,
      diagnostics: [],
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const generators = project.kernel.commands
    .list()
    .filter((command) => command.generator);
  for (const command of generators) {
    try {
      const result =
        (await command.run({ project, args: {}, options: {} })) ?? undefined;
      files.push(...writeArtifacts(project, result));
    } catch (error) {
      return done({
        ok: false,
        diagnostics: [],
        error: `${command.name}: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  // Generators write what the validators read, so the project is reloaded before checking.
  if (files.length > 0) {
    project = await loadProject(options.cwd, { fresh: true });
  }

  const diagnostics = await collectDiagnostics(project);
  if (diagnostics.some((d) => d.severity === 'error')) {
    return done({ ok: false, diagnostics });
  }

  const registry =
    project.kernel.services.get<ExporterService>(EXPORTER_SERVICE);
  if (!registry || registry.list().length === 0) {
    return done({ ok: true, diagnostics });
  }

  const results = await runTargets(readTargets(project), {
    registry,
    tokens: project.document.getAllTokens(),
    resolvers: project.document.getResolvers(),
    files: project.document.getFiles(),
    versions: {
      tokensAt: project.document.getTokensAt,
      filesAt: project.document.getFilesAt,
    },
    only: options.target,
    extensions: project.kernel.commands.extensionsOf('build'),
    lowerings: project.kernel.services.get<TypeLoweringService>(
      TYPE_LOWERING_SERVICE,
    ),
  });
  for (const result of results) {
    for (const file of result.files) {
      const path = `${result.target.out}/${file.path}`;
      await writeTextFile(project.projectDir, path, file.content);
      files.push(path);
    }
  }
  return done({ ok: true, diagnostics });
}

/** Every path a pass watches: the collection, the config, and what each generator reads. */
export function watchPaths(project: Project): string[] {
  const paths = new Set<string>([project.collectionDir]);
  if (project.configPath) paths.add(project.configPath);
  for (const command of project.kernel.commands.list()) {
    for (const path of command.generator?.reads({ project }) ?? []) {
      paths.add(path);
    }
  }
  return [...paths];
}

/** Never walked into: installed dependencies and git's own store are not project sources. */
const SKIP_DIRS = new Set(['node_modules', '.git']);

/**
 * Every directory at or under `root`, so each can be watched on its own.
 *
 * `fs.watch(dir, { recursive: true })` is NOT used, on the evidence: on Linux (verified on CI,
 * Node 24.20) it attaches without error and then delivers no events at all, so a token edit was
 * never noticed. Watching each directory individually is what chokidar, Vite and `tsc --watch` do,
 * for the same reason, and it costs one inotify handle per directory — a token collection is small.
 */
export function directoriesUnder(root: string, depth = 8): string[] {
  const found: string[] = [];
  const walk = (dir: string, left: number): void => {
    found.push(dir);
    if (left === 0) return;
    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // vanished mid-walk, or unreadable: not watchable, not fatal
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue;
      walk(join(dir, entry.name), left - 1);
    }
  };
  walk(root, depth);
  return found;
}

/**
 * The debouncing, self-ignoring event loop.
 *
 * A pass writes into directories it also watches — generated schemas most obviously — so every
 * path it wrote is remembered and the events those writes raise are dropped. Without that the
 * loop feeds itself forever.
 */
export async function runWatch(options: WatchOptions): Promise<number> {
  const debounceMs = options.debounceMs ?? DEBOUNCE_MS;
  const emit = (event: Record<string, unknown>): void => {
    if (options.json) {
      process.stdout.write(`${JSON.stringify(event)}\n`);
    }
  };
  const log = (line: string): void => {
    if (!options.json) process.stderr.write(`${line}\n`);
  };
  /**
   * `VTK_WATCH_DEBUG=1`: trace what the watcher was told by the filesystem. Always stderr, even
   * under `--json`, so it never pollutes the event stream. Filesystem watching differs by
   * platform, and on a machine you cannot attach to this trace is the only evidence there is.
   */
  const debug = (line: string): void => {
    if (process.env.VTK_WATCH_DEBUG) process.stderr.write(`[watch] ${line}\n`);
  };

  const report = (result: PassResult, trigger?: string): void => {
    emit({
      event: 'pass',
      ok: result.ok,
      ms: result.ms,
      ...(trigger ? { trigger } : {}),
      files: result.files,
      ...(result.error ? { error: result.error } : {}),
      ...(result.diagnostics.length ? { diagnostics: result.diagnostics } : {}),
    });
    if (result.ok) {
      log(`rebuilt ${result.files.length} file(s) in ${result.ms}ms`);
      return;
    }
    if (result.error) log(result.error);
    for (const diagnostic of result.diagnostics) {
      log(formatDiagnostic(diagnostic));
    }
    log('kept the last good output; still watching');
  };

  /**
   * Paths this process wrote, and when. A pass writes into directories it also watches — a
   * generator's artifacts most obviously — so those events must not look like edits. Entries
   * expire: a file we wrote minutes ago and a human edits now IS an edit.
   */
  const written = new Map<string, number>();
  const SELF_WRITE_MS = 3_000;
  const remember = (result: PassResult): void => {
    const now = Date.now();
    for (const file of result.files) {
      written.set(resolve(options.cwd, file), now);
    }
  };
  const isOurs = (path: string): boolean => {
    const at = written.get(path);
    return at !== undefined && Date.now() - at < SELF_WRITE_MS;
  };

  const first = await runPass(options);
  remember(first);
  report(first);

  // Paths come from a loaded project; if the first pass could not load one, there is nothing to
  // watch and the invocation — not the tokens — is what is wrong.
  let project: Project;
  try {
    project = await loadProject(options.cwd, { fresh: true });
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`,
    );
    return 2;
  }

  const paths = watchPaths(project);
  debug(`node ${process.version} on ${process.platform}`);
  for (const path of paths) debug(`watching ${path}`);

  const watchers: FSWatcher[] = [];
  let timer: NodeJS.Timeout | undefined;
  let pending: string | undefined;
  let running = false;

  /**
   * Run passes until nothing is pending.
   *
   * The loop matters: a save that lands WHILE a pass is running must not be lost. Returning early
   * because one is in flight would drop it silently — the edit would simply never take effect, and
   * on a slow machine (CI, a cold cache) that is the common case, not the rare one.
   */
  const drain = async (): Promise<void> => {
    running = true;
    try {
      while (pending !== undefined) {
        const fired = pending;
        pending = undefined;
        const result = await runPass(options);
        remember(result);
        report(result, fired);
      }
    } finally {
      running = false;
    }
  };

  const schedule = (trigger: string): void => {
    pending = trigger;
    if (timer) clearTimeout(timer);
    // A pass already running will pick `pending` up on its next turn of the loop.
    timer = setTimeout(() => {
      if (!running) void drain();
    }, debounceMs);
  };

  const attached = new Set<string>();

  /** Watch one directory (not recursively) or one file; a directory added later is picked up. */
  const attach = (path: string): void => {
    if (attached.has(path)) return;
    attached.add(path);
    try {
      watchers.push(
        fsWatch(path, (event, filename) => {
          const changed = filename ? resolve(path, filename) : path;
          // Our own writes raised this: dropping them is what stops the loop feeding itself.
          if (isOurs(changed)) {
            debug(`${event} ${changed} — ours, ignored`);
            return;
          }
          debug(`${event} ${changed} — scheduling`);
          // A new directory brings its own watcher, since this one does not see inside it.
          try {
            if (statSync(changed).isDirectory()) {
              for (const dir of directoriesUnder(changed)) attach(dir);
            }
          } catch {
            // Removed between the event and the check — nothing to attach to.
          }
          schedule(changed);
        }),
      );
    } catch {
      log(`cannot watch ${path} — skipped`);
    }
  };

  for (const path of paths) {
    let isDirectory = false;
    try {
      isDirectory = statSync(path).isDirectory();
    } catch {
      log(`cannot watch ${path} — skipped`);
      continue;
    }
    if (isDirectory) {
      for (const dir of directoriesUnder(path)) attach(dir);
    } else {
      attach(path);
    }
  }
  debug(`attached ${attached.size} watcher(s)`);

  // Announced only once every watcher is armed. Emitting this before the attach loop made it a
  // promise the process had not yet kept: a save in that window raised no event and was lost
  // outright — no debounce, no queue, nothing to recover it. Rare on a fast machine, ordinary on a
  // slow one, which is why it read as "Linux drops events" and blocked two releases.
  emit({ event: 'watching', paths });
  log(`watching ${paths.length} path(s); ctrl-c to stop`);

  return await new Promise<number>((done) => {
    const stop = (): void => {
      if (timer) clearTimeout(timer);
      for (const watcher of watchers) watcher.close();
      log('stopped');
      done(0);
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });
}
