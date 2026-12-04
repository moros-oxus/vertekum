import type {
  ResolverDocument,
  ResolverSelection,
} from '../document/resolver-types';
import type { DtcgNode } from './parse';

/**
 * Token versions: a version's value stored in the token, beside `$value`.
 *
 * ```jsonc
 * "brand": { "$type": "color", "$value": "#1db1a8",
 *   "$extensions": { "org.vertekum.version": { "v2": "#6b4fd8" } } }
 * ```
 *
 * On a group carrying a generator payload, an entry patches that payload's options for the version
 * (`{ "v2": { "org.vertekum.generate/ramp": { "hueDrift": -30 } } }`).
 *
 * The axis is the resolver's `version` modifier — standard DTCG, its contexts usually empty — and its
 * context order is the version order. A version is a PROJECTION: the collection as of version V is
 * every token taking its entry for the latest version at or before V (else its `$value`), every
 * payload taking its patch likewise; parsing, generation and resolution then run unchanged. So a
 * scheme file versions its own tokens, and a ramp regenerates per version in its own scheme's file.
 */
export const VERSION_EXTENSION = 'org.vertekum.version';

/** The resolver modifier that is the version axis. */
export const VERSION_MODIFIER = 'version';

export interface VersionAxis {
  /** The modifier's name in the resolver. */
  modifier: string;
  /** Its contexts, in order — the version order. */
  order: string[];
  /** The version a selection that names none resolves to. */
  default: string;
}

/** The composition's version axis, or undefined when it declares none. */
export function versionAxis(
  resolver: ResolverDocument,
): VersionAxis | undefined {
  const mod = resolver.modifiers[VERSION_MODIFIER];
  if (!mod) return undefined;
  const order = Object.keys(mod.contexts);
  const first = order[0];
  if (first === undefined) return undefined;
  return {
    modifier: VERSION_MODIFIER,
    order,
    default:
      mod.default !== undefined && order.includes(mod.default)
        ? mod.default
        : first,
  };
}

/** The version a selection resolves to under an axis. */
export function versionOf(
  axis: VersionAxis,
  selection: ResolverSelection,
): string {
  const chosen = selection[axis.modifier];
  return chosen !== undefined && axis.order.includes(chosen)
    ? chosen
    : axis.default;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A node's version entries (version → value or payload patch), when it has any. */
export function versionEntries(
  node: unknown,
): Record<string, unknown> | undefined {
  if (!isRecord(node)) return undefined;
  const extensions = node.$extensions;
  if (!isRecord(extensions)) return undefined;
  const entries = extensions[VERSION_EXTENSION];
  return isRecord(entries) ? entries : undefined;
}

/** Child keys of a group node: `$root` is a token, every other `$`-key is metadata. */
const childKeys = (node: Record<string, unknown>): string[] =>
  Object.keys(node).filter((key) => key === '$root' || !key.startsWith('$'));

/** Every versioned node in a tree, with its JSON path (group keys, `$root` included). */
export function versionedNodes(
  tree: DtcgNode,
): Array<{ path: string[]; node: Record<string, unknown>; isToken: boolean }> {
  const out: Array<{
    path: string[];
    node: Record<string, unknown>;
    isToken: boolean;
  }> = [];
  const walk = (node: unknown, path: string[]) => {
    if (!isRecord(node)) return;
    if (versionEntries(node)) {
      out.push({ path, node, isToken: '$value' in node });
    }
    if ('$value' in node) return;
    for (const key of childKeys(node)) walk(node[key], [...path, key]);
  };
  walk(tree, []);
  return out;
}

/** Whether any file carries version entries — the fast path for collections without versions. */
export function hasVersionEntries(files: Record<string, DtcgNode>): boolean {
  return Object.values(files).some((tree) => versionedNodes(tree).length > 0);
}

/** The entry that applies at `version`: the latest one at or before it in `order`. */
export function entryAt(
  entries: Record<string, unknown>,
  order: readonly string[],
  version: string,
): { version: string; value: unknown } | undefined {
  const at = order.indexOf(version);
  if (at < 0) return undefined;
  for (let i = at; i >= 0; i--) {
    const name = order[i] as string;
    if (Object.hasOwn(entries, name)) {
      return { version: name, value: entries[name] };
    }
  }
  return undefined;
}

/**
 * The collection as of `version`: each versioned token's `$value` replaced by its entry, each
 * versioned group's payloads patched by its entry, and every version extension removed (the
 * projection holds one version). Files without entries are returned as the same objects; files
 * with them are cloned, so the input is never mutated. `applied` counts the entries used — zero
 * means the projection equals the collection as written.
 */
export function projectFiles(
  files: Record<string, DtcgNode>,
  order: readonly string[],
  version: string,
): { files: Record<string, DtcgNode>; applied: number } {
  let applied = 0;
  const out: Record<string, DtcgNode> = {};
  for (const [name, tree] of Object.entries(files)) {
    if (versionedNodes(tree).length === 0) {
      out[name] = tree;
      continue;
    }
    const copy = structuredClone(tree) as DtcgNode;
    for (const { node, isToken } of versionedNodes(copy)) {
      const entries = versionEntries(node) as Record<string, unknown>;
      const hit = entryAt(entries, order, version);
      const extensions = node.$extensions as Record<string, unknown>;
      delete extensions[VERSION_EXTENSION];
      if (hit) {
        applied++;
        if (isToken) {
          node.$value = hit.value;
        } else if (isRecord(hit.value)) {
          for (const [key, patch] of Object.entries(hit.value)) {
            const current = extensions[key];
            extensions[key] =
              isRecord(current) && isRecord(patch)
                ? { ...current, ...patch }
                : patch;
          }
        }
      }
      if (Object.keys(extensions).length === 0) delete node.$extensions;
    }
    out[name] = copy;
  }
  return { files: out, applied };
}
