import type { Exporter } from '@vertekum/core';
import { z } from 'zod';
import type { FigmaDialect, OutputFile } from './dialect';
import { fingerprintOf } from './fingerprint';
import { type BuiltComposition, mergeModels } from './merge';
import { buildModelWithDeps, claimsOf, type TypeContributor } from './model';
import { applyScopes, type ScopeRule } from './scopes';

/**
 * The `figma` exporter: builds the Figma-shaped model from the resolved composition and emits it
 * as the canonical artifact (`figma.model.json` — the `vertekum` dialect, always on), then runs
 * each configured dialect writer over the model. Writers and type contributors are config-passed
 * plugs (the terrazzo pattern): no registry, third parties ship them as packages.
 */

export interface FigmaOptions {
  /** Per-$type model contributors for custom types (e.g. a per-side unfolder). */
  types?: Record<string, TypeContributor>;
  /** Dialect writers; the canonical model is emitted regardless. */
  dialects?: FigmaDialect[];
  /**
   * Per modifier: where a path its contexts override lives. `own-collection` (default): in the
   * modifier's collection. `behind-set`: the set keeps the variable, aliased per composition into
   * a hidden copy in `<modifier>/<composition>` (`<modifier>` in a model built from one
   * composition) — so a new override never moves a variable a design file is bound to.
   */
  modifiers?: Record<string, { overrides?: 'own-collection' | 'behind-set' }>;
  /**
   * In a model of several compositions: `behind` names ONE hidden collection, with a mode per
   * composition, that every value differing between compositions aliases — so each other
   * collection keeps only its own modes and a designer sets the composition (the brand) once.
   * Absent: a collection whose compositions differ gains a mode per composition.
   */
  compositions?: { behind?: string };
  /**
   * Which pickers offer each variable: rules matched against the variable's name (slash form, `*`
   * one segment, `**` any number), optionally narrowed to a collection and a type; the first match
   * wins. With rules, a variable no rule matches — and every hidden one — is offered in no picker.
   * Absent: no variable says (the design tool's default).
   */
  scopes?: ScopeRule[];
}

const OPTIONS = z
  .object({
    types: z
      .record(z.custom<TypeContributor>((v) => typeof v === 'function'))
      .optional(),
    dialects: z
      .array(
        z.object({
          id: z.string(),
          write: z.custom<FigmaDialect['write']>(
            (v) => typeof v === 'function',
          ),
        }),
      )
      .optional(),
    modifiers: z
      .record(
        z.object({
          overrides: z.enum(['own-collection', 'behind-set']).optional(),
        }),
      )
      .optional(),
    compositions: z.object({ behind: z.string().min(1).optional() }).optional(),
    scopes: z
      .array(
        z.object({
          match: z.string().min(1),
          collection: z.string().optional(),
          type: z.enum(['COLOR', 'FLOAT', 'STRING', 'BOOLEAN']).optional(),
          scopes: z.array(z.string()),
        }),
      )
      .optional(),
  })
  .optional();

export const figmaExporter: Exporter = {
  id: 'figma',
  name: 'Figma model',
  optionsSchema: OPTIONS,
  async transform(input) {
    const options = (input.options ?? {}) as FigmaOptions;
    // One model per composition, then merged. A single-composition target takes the same path:
    // the merge stamps identity and leaves one model untouched.
    const resolved = input.compositions?.length
      ? input.compositions
      : [
          {
            name: input.resolver.name ?? '',
            base: input.base,
            variants: input.variants,
            resolver: input.resolver,
            ...(input.versions ? { versions: input.versions } : {}),
          },
        ];
    // Ownership is decided ONCE, across every composition: a path one composition's modifier
    // owns lands in that modifier's collection for all of them (each contributing its own
    // contexts as modes), so no variable is split across collections by brand.
    const ownershipNotices: string[] = [];
    const behindSet = new Set(
      Object.entries(options.modifiers ?? {})
        .filter(([, setting]) => setting.overrides === 'behind-set')
        .map(([modifier]) => modifier),
    );
    for (const modifier of Object.keys(options.modifiers ?? {})) {
      if (!resolved.some((c) => modifier in c.resolver.modifiers)) {
        ownershipNotices.push(
          `options.modifiers names '${modifier}', which no composition declares — ignored`,
        );
      }
    }
    const claimed = new Map<string, string>();
    for (const composition of resolved) {
      for (const [path, modifier] of claimsOf(
        composition.resolver,
        input.tokens,
        ownershipNotices,
        behindSet,
      )) {
        const held = claimed.get(path);
        if (held === undefined) claimed.set(path, modifier);
        else if (held !== modifier) {
          ownershipNotices.push(
            `'${path}' is owned by '${held}' in one composition and '${modifier}' in '${composition.name}' — modelled under '${held}'`,
          );
        }
      }
    }
    const built: BuiltComposition[] = [];
    for (const composition of resolved) {
      const { model, deps, copies } = await buildModelWithDeps(
        {
          base: composition.base,
          variants: composition.variants,
          resolver: composition.resolver,
          tokens: input.tokens,
          ...(composition.versions ? { versions: composition.versions } : {}),
        },
        {
          composition: composition.name || undefined,
          types: options.types,
          claimed,
          behindSet,
          // Several compositions' copies sit side by side only in a merged model.
          qualify: resolved.length > 1,
        },
      );
      built.push({ composition: composition.name, model, deps, copies });
    }
    const model = mergeModels(built, input.target, {
      ...(options.compositions?.behind !== undefined
        ? { behind: options.compositions.behind }
        : {}),
    });
    model.source.notices.unshift(...new Set(ownershipNotices));
    applyScopes(model, options.scopes, model.source.notices);
    model.source.fingerprint = await fingerprintOf(model);
    const files: OutputFile[] = [
      {
        path: 'figma.model.json',
        content: `${JSON.stringify(model, null, 2)}\n`,
      },
    ];
    for (const dialect of options.dialects ?? []) {
      for (const file of dialect.write(model)) {
        files.push({
          path: `${dialect.id}/${file.path}`,
          content: file.content,
        });
      }
    }
    return files;
  },
};
