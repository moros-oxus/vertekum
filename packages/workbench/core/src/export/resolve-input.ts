import type { ResolverDocument } from '../document/resolver-types';
import type { Token } from '../document/types';
import { materializeTokens } from '../dtcg/materialize';
import { resolveValues } from '../dtcg/resolve';
import { versionAxis, versionOf } from '../dtcg/versions';
import type { ExporterInput, VersionView } from './exporter';

/** The collection projected onto a version — the document's `getTokensAt`. */
export interface VersionProjector {
  tokensAt(order: readonly string[], version: string): Token[];
}

/**
 * Build an ExporterInput from a resolver + tokens: `base` is the default selection, and one `variant` per
 * non-base modifier context (each fully resolved). The raw `resolver`/`tokens` ride along for exporters
 * that resolve with their own engine (e.g. terrazzo). Pure — the route and a future CLI build it identically.
 *
 * Each bundle is re-materialized: a `#/` pointer addresses the FLATTENED document (resolver spec),
 * so its target — and whether it resolves at all — depends on the selection that built the bundle.
 */
export function resolveExporterInput(
  resolver: ResolverDocument,
  tokens: Token[],
  projector?: VersionProjector,
): ExporterInput {
  const versions = versionViewOf(resolver, projector);
  // A selection resolves against the collection as of its version (the default version when it
  // names none); without a version axis, against the collection as written.
  const at = (selection: Record<string, string>): Token[] =>
    versions ? versions.tokensAt(versionOf(versions, selection)) : tokens;
  const base = materializeTokens(resolveValues(resolver, {}, at({})));
  const variants: ExporterInput['variants'] = [];
  for (const [modifier, mod] of Object.entries(resolver.modifiers)) {
    const contexts = Object.keys(mod.contexts);
    const baseCtx = mod.default ?? contexts[0];
    for (const context of contexts) {
      if (context === baseCtx) continue;
      const selection = { [modifier]: context };
      variants.push({
        modifier,
        context,
        tokens: materializeTokens(
          resolveValues(resolver, selection, at(selection)),
        ),
      });
    }
  }
  return {
    base,
    variants,
    resolver,
    tokens,
    ...(versions ? { versions } : {}),
  };
}

/** The composition's version view, when it declares a version axis and a projector is at hand. */
export function versionViewOf(
  resolver: ResolverDocument,
  projector: VersionProjector | undefined,
): VersionView | undefined {
  const axis = versionAxis(resolver);
  if (!axis || !projector) return undefined;
  const tokensAt = (version: string) => projector.tokensAt(axis.order, version);
  return {
    modifier: axis.modifier,
    order: axis.order,
    default: axis.default,
    tokensAt,
    resolveAt: (selection) =>
      materializeTokens(
        resolveValues(
          resolver,
          selection,
          tokensAt(versionOf(axis, selection)),
        ),
      ),
  };
}
