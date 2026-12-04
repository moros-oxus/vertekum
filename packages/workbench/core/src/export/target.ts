import type { ResolverDocument } from '../document/resolver-types';
import { emptyResolver } from '../document/resolver-types';
import type { Token } from '../document/types';
import type { DtcgNode } from '../dtcg/parse';
import { interchangeFiles } from '../dtcg/serialize';
import type { CommandExtension } from '../shell/types';
import type { ExporterInput, ExporterService, OutputFile } from './exporter';
import { lowerInput, type TypeLoweringService } from './lowering';
import { presentInterchange } from './present';
import { resolveExporterInput, type VersionProjector } from './resolve-input';

/**
 * A configured, repeatable export target (ADR-0018): which exporter runs, over which composition,
 * with what options, writing where. Declared in config; run by `vertekum build` and by the export
 * route, so both drive one code path.
 */
export interface Target {
  /** Defaults to `exporter`; must be unique across targets. Selected by `--target`. */
  id?: string;
  /** An exporter id from the registry. */
  exporter: string;
  /** A resolver document name. Omitted means flat: all tokens, no resolution. */
  composition?: string;
  /**
   * Several resolver document names, resolved into one export — for exporters that merge
   * compositions into a single artifact (brands sharing one design file). Mutually exclusive
   * with `composition`; `core.targets` reports setting both.
   */
  compositions?: string[];
  /** Output dir, relative to the project dir. */
  out: string;
  /** Passed through as `ExporterInput.options`; validated against the exporter's schema. */
  options?: unknown;
  /** Defaults to true. A disabled target is skipped unless named explicitly. */
  enabled?: boolean;
}

export interface TargetResult {
  id: string;
  target: Target;
  files: OutputFile[];
}

/** A target's effective id: its own, or the exporter's. */
export function targetId(target: Target): string {
  return target.id ?? target.exporter;
}

/**
 * The run model: resolve each target's composition, run its exporter, return the emitted files.
 * Pure — no filesystem. The caller writes (Node `fs` for the CLI, the bridge for the browser).
 * Disabled targets are skipped unless named in `only`, since naming one is explicit intent.
 */
export async function runTargets(
  targets: Target[],
  ctx: {
    registry: ExporterService;
    tokens: Token[];
    resolvers: Map<string, ResolverDocument>;
    /** The collection's raw file trees, for exporters that hand files to an external tool. */
    files?: Record<string, DtcgNode>;
    only?: string[];
    /** The `build` command's extension chain — consulted per target, per staged token (present.ts). */
    extensions?: CommandExtension[];
    /**
     * Custom types' lowerings (ADR-0013, amended: resolve + prepare). Every bundle an exporter
     * receives is lowered, and staged files fall back to it where no presentation answers — so an
     * exporter only ever sees standard DTCG types.
     */
    lowerings?: TypeLoweringService;
    /**
     * The collection projected onto a version (token versions) — the document's `getTokensAt` and
     * `getFilesAt`. Without it, a composition's version axis resolves the collection as written.
     */
    versions?: VersionProjector & {
      filesAt(
        order: readonly string[],
        version: string,
      ): Record<string, DtcgNode>;
    };
  },
): Promise<TargetResult[]> {
  const selected = targets.filter((t) =>
    ctx.only ? ctx.only.includes(targetId(t)) : t.enabled !== false,
  );
  // Exporters receive the INTERCHANGE form: codec carriers inlined as plain tokens, so a tool
  // that stages files verbatim (the terrazzo bridge) sees real tokens where the store holds
  // conformant empty-group carriers. Identity when no codec tokens exist.
  const interchange =
    ctx.files === undefined
      ? undefined
      : interchangeFiles(ctx.files, ctx.tokens);
  const results: TargetResult[] = [];
  for (const target of selected) {
    const exporter = ctx.registry.get(target.exporter);
    if (!exporter) {
      throw new Error(`unknown exporter '${target.exporter}'`);
    }
    const named = target.compositions ?? [];
    let input: ExporterInput;
    if (named.length > 0) {
      // Every named composition, resolved the same way a single one is. The first also fills
      // base/variants/resolver, so an exporter that ignores `compositions` is unaffected.
      const compositions = named.map((name) => {
        const resolver = ctx.resolvers.get(name);
        if (!resolver) {
          throw new Error(`unknown composition '${name}'`);
        }
        const resolved = resolveExporterInput(
          resolver,
          ctx.tokens,
          ctx.versions,
        );
        return {
          name,
          base: resolved.base,
          variants: resolved.variants,
          resolver,
          ...(resolved.versions ? { versions: resolved.versions } : {}),
        };
      });
      const [first] = compositions;
      input = {
        base: first?.base ?? ctx.tokens,
        variants: first?.variants ?? [],
        resolver: first?.resolver ?? emptyResolver(),
        tokens: ctx.tokens,
        ...(first?.versions ? { versions: first.versions } : {}),
        compositions,
      };
    } else if (target.composition === undefined) {
      input = {
        base: ctx.tokens,
        variants: [],
        resolver: emptyResolver(),
        tokens: ctx.tokens,
      };
    } else {
      const resolver = ctx.resolvers.get(target.composition);
      if (!resolver) {
        throw new Error(`unknown composition '${target.composition}'`);
      }
      input = resolveExporterInput(resolver, ctx.tokens, ctx.versions);
    }
    // Prepared per exporter: a presentation may answer for this exporter alone; everything else
    // is lowered. Identity when no chain and no lowerings exist.
    const staged =
      interchange === undefined
        ? undefined
        : await presentInterchange(
            interchange,
            ctx.tokens,
            ctx.extensions ?? [],
            target.exporter,
            ctx.lowerings,
          );
    // Per version, the staged files are the projection's, staged the same way.
    const projector = ctx.versions;
    const view = input.versions;
    if (view && projector && ctx.files !== undefined) {
      input = {
        ...input,
        versions: {
          ...view,
          filesAt: (version) => {
            const tokens = projector.tokensAt(view.order, version);
            return presentInterchange(
              interchangeFiles(projector.filesAt(view.order, version), tokens),
              tokens,
              ctx.extensions ?? [],
              target.exporter,
              ctx.lowerings,
            );
          },
        },
      };
    }
    const prepared = ctx.lowerings ? lowerInput(input, ctx.lowerings) : input;
    const files = await exporter.transform({
      ...prepared,
      target: targetId(target),
      files: staged,
      options: target.options,
    });
    results.push({ id: targetId(target), target, files });
  }
  return results;
}
