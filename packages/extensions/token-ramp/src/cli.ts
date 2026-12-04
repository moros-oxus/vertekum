import {
  type CommandDescriptor,
  type Document,
  type DtcgNode,
  restoreFiles,
  type Token,
  VERSION_EXTENSION,
  versionAxis,
} from '@vertekum/core';
import {
  aliasTarget,
  followAliases,
  type RampCarrier,
  rampCarriers,
  rampContext,
} from './api';
import {
  COMMITTED,
  computeRamp,
  RAMP_KEY,
  type RampConfig,
  type RampPayload,
} from './ramp';

/**
 * `vertekum ramp build [--check]` — the COMMITTED mode. Writes each ramp's computed stops as
 * real tokens under its group, each MARKED as committed, so a later build knows which children it
 * owns: it rewrites marked stops and never touches an unmarked child (an authored override) or
 * `$root`. `--check` compares the marked stops against a fresh computation and fails on
 * staleness — the CI guard. Overrides are never stale, and a step with no child is virtual —
 * served by the codec.
 *
 * Token versions: a committed stop is an authored token, so a version's projection would keep its
 * `$value` rather than regenerate it. So each stop is written with its version entries too — the
 * stop computed in every version's projection, recorded wherever it differs from the value that
 * version would otherwise inherit (`$value`, or an earlier version's entry).
 *
 * The handler edits the raw trees (the file is the model) and applies them as one undoable
 * command; the runner owns persistence, `--dry-run`, `--json`, and refuses a change that would
 * introduce errors.
 */
export function rampBuildCommand(
  settings: () => RampConfig,
): CommandDescriptor {
  return {
    name: 'ramp build',
    description:
      'write each ramp payload’s computed stops as real tokens (--check: report stale stops instead)',
    args: [],
    options: [
      {
        flag: '--check',
        description:
          'compare committed stops against the payloads; fail when stale',
      },
    ],
    run(ctx) {
      const document = (ctx.project as { document?: Document }).document;
      if (!document) throw new Error('no project document');
      const files = document.getFiles();
      const tokens = document.getAllTokens();
      const carriers = rampCarriers(files);
      if (carriers.length === 0) {
        throw new Error('no ramp payloads in the collection');
      }

      const computed: Computed[] = compute(files, tokens, settings()).map(
        (ramp) => ({ ...ramp, versions: {} }),
      );
      // Each version's stops, recorded where they differ from what that version would inherit.
      for (const doc of document.getResolvers().values()) {
        const axis = versionAxis(doc);
        if (!axis) continue;
        let previous = new Map(computed.map((r) => [keyOf(r), r.stops]));
        for (const version of axis.order) {
          const at = compute(
            document.getFilesAt(axis.order, version),
            document.getTokensAt(axis.order, version),
            settings(),
            version,
          );
          const current = new Map(at.map((r) => [keyOf(r), r.stops]));
          for (const ramp of computed) {
            const stops = current.get(keyOf(ramp));
            const before = previous.get(keyOf(ramp));
            if (!stops || !before) continue;
            for (const [name, stop] of Object.entries(stops)) {
              if (JSON.stringify(stop) === JSON.stringify(before[name]))
                continue;
              ramp.versions[name] = { ...ramp.versions[name], [version]: stop };
            }
          }
          previous = current;
        }
      }

      if (ctx.options.check === true) {
        const stale: string[] = [];
        for (const ramp of computed) {
          const node = nodeAt(files, ramp.set, ramp.path);
          for (const name of ramp.committed) {
            if (!(name in ramp.stops)) continue; // a step the scalar no longer names
            const stop = ramp.stops[name];
            const child = node?.[name] as DtcgNode | undefined;
            const entries = (child?.$extensions as DtcgNode | undefined)?.[
              VERSION_EXTENSION
            ];
            if (
              child?.$type !== 'color' ||
              JSON.stringify(child.$value) !== JSON.stringify(stop) ||
              JSON.stringify(entries ?? {}) !==
                JSON.stringify(ramp.versions[name] ?? {})
            ) {
              stale.push(`${ramp.path.join('.')}.${name}`);
            }
          }
        }
        if (stale.length > 0) {
          throw new Error(
            `stale ramp stop(s): ${stale.join(', ')} — run 'ramp build'`,
          );
        }
        const committed = computed.filter((r) => r.committed.length > 0).length;
        return {
          summary: `${committed} committed ramp(s) fresh, ${computed.length - committed} virtual`,
          data: { ramps: rampData(computed, files) },
        };
      }

      const next = structuredClone(files);
      let stops = 0;
      let kept = 0;
      for (const ramp of computed) {
        const node = nodeAt(next, ramp.set, ramp.path);
        if (!node) continue;
        for (const name of ramp.committed) delete node[name];
        for (const [name, stop] of Object.entries(ramp.stops)) {
          if (ramp.overrides.includes(name)) {
            kept++;
            continue;
          }
          const entries = ramp.versions[name];
          node[name] = {
            $type: 'color',
            $value: stop,
            $extensions: {
              [RAMP_KEY]: COMMITTED,
              ...(entries ? { [VERSION_EXTENSION]: entries } : {}),
            },
          };
          stops++;
        }
      }
      document.apply(restoreFiles(next));
      return {
        summary: `built ${computed.length} ramp(s), ${stops} stop(s)${
          kept > 0 ? `, ${kept} override(s) kept` : ''
        }`,
        data: { ramps: rampData(computed, next) },
      };
    },
  };
}

type Computed = RampCarrier & {
  stops: Record<string, unknown>;
  /** Per stop, the version entries a committed stop carries (version → stop). */
  versions: Record<string, Record<string, unknown>>;
};

const keyOf = (ramp: { set: string; path: string[] }) =>
  `${ramp.set}\u0000${ramp.path.join('.')}`;

/** Every carrier's computed stops over one view of the collection (as written, or a version's). */
function compute(
  files: Record<string, DtcgNode>,
  tokens: Token[],
  config: RampConfig,
  version?: string,
): Array<RampCarrier & { stops: Record<string, unknown> }> {
  return rampCarriers(files).map((carrier) => {
    const payload = carrier.payload as RampPayload;
    const ramp = computeRamp(
      payload,
      config,
      followAliases(payload.anchor, tokens),
      rampContext(
        payload,
        config,
        (value) => followAliases(value, tokens),
        (value) => aliasTarget(value, tokens),
      ),
    );
    if ('error' in ramp) {
      throw new Error(
        `'${carrier.path.join('.')}'${version === undefined ? '' : ` (version '${version}')`}: ${ramp.error}`,
      );
    }
    return { ...carrier, stops: ramp.stops };
  });
}

/**
 * The machine-readable result both modes emit under `--json`: every ramp's EFFECTIVE stops — an
 * override's value where the author wrote one, the file's value for a committed stop, else the
 * computed one — and which steps are overridden. A first-class value source: documentation
 * pipelines read this instead of parsing CSS.
 */
function rampData(
  computed: Computed[],
  files: Record<string, DtcgNode>,
): Array<{
  set: string;
  path: string;
  committed: boolean;
  overridden: string[];
  stops: Record<string, unknown>;
}> {
  return computed.map((ramp) => {
    const node = nodeAt(files, ramp.set, ramp.path);
    const stops: Record<string, unknown> = {};
    for (const [name, stop] of Object.entries(ramp.stops)) {
      const child = node?.[name] as DtcgNode | undefined;
      stops[name] = child && '$value' in child ? child.$value : stop;
    }
    return {
      set: ramp.set,
      path: ramp.path.join('.'),
      committed: ramp.committed.length > 0,
      overridden: ramp.overrides.filter((name) => name in ramp.stops),
      stops,
    };
  });
}

function nodeAt(
  files: Record<string, DtcgNode>,
  set: string,
  path: string[],
): DtcgNode | undefined {
  let cursor: DtcgNode | undefined = files[`${set}.json`];
  for (const segment of path) {
    if (!cursor) return undefined;
    const next: unknown = cursor[segment];
    cursor = next && typeof next === 'object' ? (next as DtcgNode) : undefined;
  }
  return cursor;
}
