import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  build,
  defineConfig,
  type LintRuleLonghand,
  type LintRuleShorthand,
  type Plugin,
  parse,
} from '@terrazzo/parser';
import type {
  DtcgNode,
  Exporter,
  ExporterInput,
  OutputFile,
  Token,
} from '@vertekum/core';
import { isResolverFile } from '@vertekum/core';
import { z } from 'zod';
import { restoreNameCase } from './case';
import { correctKnownLimitations } from './to-terrazzo';

/**
 * Terrazzo plugin instances are live objects, so the schema validates the surrounding shape only —
 * a plugin's own options are its business. `describe` still publishes these keys, so an agent can
 * see what a target accepts without reading this source.
 *
 * STRICT: the surface exposes exactly the tool configuration that does not overlap the run
 * contract. The runner owns placement and sources — `outDir` is the target's `out`, and vertekum's
 * files ARE the sources — so a colliding terrazzo key must fail loudly, not vanish in a zod strip.
 */
export const TerrazzoOptions = z
  .object({
    plugins: z
      .array(z.unknown())
      .default([])
      .describe(
        'terrazzo plugin instances, e.g. css() from @terrazzo/plugin-css. No plugins means no output.',
      ),
    lint: z
      .record(z.unknown())
      .optional()
      .describe(
        "terrazzo lint rule overrides, merged over this exporter's defaults",
      ),
  })
  .strict();

/**
 * Terrazzo rejects the legacy string colour form by default. Values are stored in 2025.10 object
 * notation (`vertekum migrate values` converts older repos); the lint override keeps hex STRINGS
 * working too, since terrazzo converts those itself.
 */
/** terrazzo's own rule-config shape, so defaults and overrides merge into what it accepts. */
type LintRules = Record<string, LintRuleShorthand | LintRuleLonghand>;

const DEFAULT_LINT_RULES: LintRules = {
  'core/valid-color': ['error', { legacyFormat: true }],
};

interface TerrazzoOutputFile {
  filename: string;
  contents: string | Uint8Array;
}

/**
 * Vertekum passes the files; terrazzo resolves and formats.
 *
 * Hand-off is disk-based by terrazzo's design: its parser refuses in-memory sources beside a
 * resolver ("Resolver must be the only input") and loads the referenced set files from disk
 * itself. So the set files are STAGED — verbatim, except the two known-limitation corrections —
 * and the target's resolver is handed in-memory with a filename inside the staging dir. With no
 * composition, the corrected set files go in directly as plain multi-sources.
 *
 * This also makes the exporter Node-only. A browser invocation fails on the missing `files` (or
 * on `node:fs`) rather than silently emitting nothing.
 */
export const terrazzoExporter: Exporter = {
  id: 'terrazzo',
  name: 'Terrazzo',
  optionsSchema: TerrazzoOptions,
  async transform(input: ExporterInput): Promise<OutputFile[]> {
    const options = TerrazzoOptions.parse(input.options ?? {});
    if (options.plugins.length === 0) return [];
    if (!input.files) {
      throw new Error(
        'terrazzo exporter needs the collection files (ExporterInput.files) — run through `vertekum build`',
      );
    }

    const staging = await mkdtemp(join(tmpdir(), 'vertekum-terrazzo-'));
    try {
      const composed = Object.keys(input.resolver.sets).length > 0;
      const resolverFile = `${input.resolver.name ?? 'default'}.resolver.json`;
      // A composition hands terrazzo the resolver, which loads the staged sets itself; flat
      // targets hand the corrected sets directly. The resolver goes over AS AUTHORED (the raw
      // file when present) — re-serializing the parsed document could drop authored detail.
      const resolverSrc = JSON.stringify(
        input.files[resolverFile] ?? input.resolver,
      );
      const parseIn = async (
        dir: string,
        files: Record<string, DtcgNode>,
        tokens: Token[],
      ) => {
        const corrected: Array<[string, DtcgNode]> = Object.entries(files)
          .filter(([name]) => !isResolverFile(name))
          .map(([name, tree]) => [
            name,
            correctKnownLimitations(tree, tokens, name.replace(/\.json$/, '')),
          ]);
        for (const [name, tree] of corrected) {
          // Nested set names (`brands/brand-a.json`) need their directories staged too.
          await mkdir(dirname(join(dir, name)), { recursive: true });
          await writeFile(join(dir, name), JSON.stringify(tree));
        }
        const cwd = pathToFileURL(`${dir}/`);
        const config = defineConfig(
          {
            // The options schema guarantees an array and a record; what a plugin or a rule IS
            // stays terrazzo's to validate (it refuses a malformed one loudly), so they pass as
            // its types.
            plugins: options.plugins as Plugin[],
            lint: {
              rules: {
                ...DEFAULT_LINT_RULES,
                ...((options.lint ?? {}) as LintRules),
              },
            },
          },
          { cwd },
        );
        const sources = composed
          ? [{ filename: new URL(resolverFile, cwd), src: resolverSrc }]
          : corrected.map(([name, tree]) => ({
              filename: new URL(name, cwd),
              src: JSON.stringify(tree),
            }));
        return { parsed: await parse(sources, { config }), config };
      };

      // Token versions: a value that depends on the version AND another modifier (a dark file's
      // v2 value) is beyond a resolver, so terrazzo gets one resolver per version — each staged
      // from that version's projection — and plugins resolve each permutation through the one its
      // `version` input names. No synthetic names: every version is the same tokens, re-valued.
      const versions = composed ? input.versions : undefined;
      const filesAt = versions?.filesAt;
      const main =
        versions && filesAt
          ? await parseIn(
              staging,
              await filesAt(versions.default),
              versions.tokensAt(versions.default),
            )
          : await parseIn(staging, input.files, input.tokens);
      let resolver = main.parsed.resolver;
      if (versions && filesAt) {
        const byVersion = new Map<string, typeof resolver>();
        for (const version of versions.order) {
          if (version === versions.default) continue;
          const dir = join(staging, `.version-${version}`);
          const { parsed } = await parseIn(
            dir,
            await filesAt(version),
            versions.tokensAt(version),
          );
          byVersion.set(version, parsed.resolver);
        }
        resolver = dispatchByVersion(resolver, versions.modifier, byVersion);
      }

      // 2.7's build wants the parse result's resolver too — plugins (e.g. plugin-js) walk its
      // permutations for mode output.
      const result = await build(main.parsed.tokens, {
        resolver,
        sources: main.parsed.sources,
        config: main.config,
      });

      const files: TerrazzoOutputFile[] = Array.isArray(result)
        ? result
        : (result?.outputFiles ?? []);

      // CSS names keep their token's case — Terrazzo lowercases its declarations (see case.ts).
      return files.map((file) => {
        const path = String(file.filename);
        const content = String(file.contents);
        return {
          path,
          content: path.endsWith('.css')
            ? restoreNameCase(content, input.tokens)
            : content,
        };
      });
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  },
};

/**
 * The default version's resolver, with `apply(input)` answered by the resolver of the version the
 * input names. Everything else — permutation ids, modifiers, orthogonality — is the default
 * version's: every version has the same modifiers and the same tokens, only values differ.
 * Plugins resolve permutations through `apply` (plugin-css 2.7 does; a test pins it).
 */
export function dispatchByVersion<R extends object>(
  resolver: R,
  modifier: string,
  byVersion: Map<string, R>,
): R {
  return new Proxy(resolver, {
    get(target, key) {
      if (key === 'apply') {
        return (
          input: Record<string, unknown> | undefined,
          ...rest: unknown[]
        ) => {
          const version = input?.[modifier];
          const chosen =
            (typeof version === 'string'
              ? byVersion.get(version)
              : undefined) ?? target;
          return (
            chosen as unknown as { apply: (...args: unknown[]) => unknown }
          ).apply(input, ...rest);
        };
      }
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}
