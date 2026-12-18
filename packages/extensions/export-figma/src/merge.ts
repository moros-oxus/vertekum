import type {
  FigmaCollection,
  FigmaModel,
  FigmaStyle,
  FigmaType,
  FigmaVariable,
  ModelDeps,
} from './model';
import { MODEL_VERSION } from './model';

/**
 * Merging several compositions into one model — derived from the resolvers' STRUCTURE, never from
 * values (which change every release; the structure a design file binds to must not).
 *
 * A collection is SHARED when every composition holding it has the same modes and variables, and
 * each value depends on the same files — its own source file, plus the files a flattened reference
 * passes through (an alias depends only on its own file: Figma resolves it per mode). Otherwise it
 * gains one mode per composition — even while the values happen to be identical. A collection that
 * already has modes takes the (composition, context) pairs that EXIST; a variable a composition
 * doesn't have simply has no value for its modes. Every absence is a notice; nothing is invented.
 */

export interface BuiltComposition {
  composition: string;
  model: FigmaModel;
  /**
   * What each value depends on (`buildModelWithDeps`). Without it the merge falls back to
   * comparing values — kept for direct callers; the exporter always supplies it.
   */
  deps?: ModelDeps;
  /** Collections that hold one composition's hidden copies — passed through, never merged. */
  copies?: string[];
}

export interface MergeOptions {
  /**
   * The name of ONE hidden collection the composition axis sits behind, with a mode per
   * composition (see `behindCollection`). Absent: a collection whose compositions differ gains a
   * mode per composition.
   */
  behind?: string;
}

/** Stable JSON (sorted keys) — the only comparison of "do these compositions differ?". */
export function stable(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  return `{${Object.keys(value as object)
    .sort()
    .map(
      (key) =>
        `${JSON.stringify(key)}:${stable((value as Record<string, unknown>)[key])}`,
    )
    .join(',')}}`;
}

/**
 * The comparison form of a collection: an ALIASED mode's concrete value is dropped, because the
 * alias wins in the host and the resolved value behind it is inert. Without this, two compositions
 * whose only difference is what an alias points AT — same edge, different colour behind it — read
 * as different and split a collection that Figma would render identically.
 */
function canonical(collection: FigmaCollection): unknown {
  return {
    modes: collection.modes,
    variables: collection.variables.map((variable) => ({
      name: variable.name,
      type: variable.type,
      alias: variable.alias ?? {},
      values: Object.fromEntries(
        Object.entries(variable.valuesByMode).filter(
          ([mode]) => variable.alias?.[mode] === undefined,
        ),
      ),
    })),
  };
}

/**
 * Two compositions' copies of a collection share one structure: same modes, same variables, and
 * every value depends on the same files. Values themselves never enter into it.
 */
function sameStructure(
  part: Part,
  first: Part,
  depsOf: Map<string, ModelDeps>,
): boolean {
  const a = part.collection;
  const b = first.collection;
  if (stable(a.modes) !== stable(b.modes)) return false;
  const names = (c: FigmaCollection) => c.variables.map((v) => v.name).sort();
  if (stable(names(a)) !== stable(names(b))) return false;
  const depsA = depsOf.get(part.composition);
  const depsB = depsOf.get(first.composition);
  return a.variables.every(
    (v) => stable(depsA?.get(v.name)) === stable(depsB?.get(v.name)),
  );
}

/** A single-mode set collection carries the mode name `default`, which never reaches a merged name. */
function isSingleMode(collection: FigmaCollection): boolean {
  return collection.modes.length === 1 && collection.modes[0] === 'default';
}

function listed(names: string[]): string {
  return names.length <= 5
    ? names.join(', ')
    : `${names.slice(0, 5).join(', ')} +${names.length - 5} more`;
}

interface Part {
  composition: string;
  collection: FigmaCollection;
}

/**
 * The "not available" sentinels — Figma-only, one per variable type (an alias must match its type),
 * in their own single-mode collection so they sit in no real group. Loud on purpose: a mode that
 * shows magenta has no token behind it.
 */
export const NOT_AVAILABLE = 'NOT_AVAILABLE';
const SENTINEL_VALUE: Record<FigmaType, unknown> = {
  COLOR: { r: 1, g: 0, b: 1, a: 1 },
  FLOAT: 0,
  STRING: NOT_AVAILABLE,
  BOOLEAN: false,
};
const sentinelName = (type: FigmaType): string => `${NOT_AVAILABLE}/${type}`;

function mergeCollection(
  name: string,
  parts: Part[],
  notices: string[],
  sentinels: Set<FigmaType>,
): FigmaCollection {
  const modes: string[] = [];
  const modeSources: FigmaCollection['modeSources'] = {};
  const modeMap = new Map<string, Map<string, string>>();

  for (const { composition, collection } of parts) {
    const single = isSingleMode(collection);
    const map = new Map<string, string>();
    for (const mode of collection.modes) {
      const merged = single ? composition : `${composition}/${mode}`;
      modes.push(merged);
      modeSources[merged] = single
        ? { composition }
        : { composition, context: mode };
      map.set(mode, merged);
    }
    modeMap.set(composition, map);
  }

  // Contexts one composition has and another lacks: no mode is emitted for the pair.
  const contexts = new Set(
    parts.flatMap(({ collection }) =>
      isSingleMode(collection) ? [] : collection.modes,
    ),
  );
  for (const { composition, collection } of parts) {
    if (isSingleMode(collection)) continue;
    for (const context of contexts) {
      if (!collection.modes.includes(context)) {
        notices.push(
          `'${composition}' has no '${name}' context '${context}' — no mode emitted for it`,
        );
      }
    }
  }

  const order: string[] = [];
  const byName = new Map<string, FigmaVariable>();
  for (const { composition, collection } of parts) {
    const map = modeMap.get(composition);
    if (!map) continue;
    for (const variable of collection.variables) {
      let merged = byName.get(variable.name);
      if (!merged) {
        order.push(variable.name);
        merged = {
          name: variable.name,
          type: variable.type,
          valuesByMode: {},
          ...(variable.source ? { source: variable.source } : {}),
          ...(variable.deprecated !== undefined
            ? { deprecated: variable.deprecated }
            : {}),
          ...(variable.scopes !== undefined ? { scopes: variable.scopes } : {}),
          codeSyntax: variable.codeSyntax,
        };
        byName.set(variable.name, merged);
      } else {
        if (merged.type !== variable.type) {
          notices.push(
            `'${variable.name}' is ${merged.type} elsewhere and ${variable.type} in '${composition}' — kept ${merged.type}`,
          );
        }
        // One variable, one deprecation: the first composition's, with the disagreement said.
        if (merged.deprecated !== variable.deprecated) {
          notices.push(
            `'${variable.name}' is deprecated differently in '${composition}' — kept the first composition's`,
          );
        }
      }
      for (const [mode, value] of Object.entries(variable.valuesByMode)) {
        const to = map.get(mode);
        if (to !== undefined) merged.valuesByMode[to] = value;
      }
      for (const [mode, alias] of Object.entries(variable.alias ?? {})) {
        const to = map.get(mode);
        if (to !== undefined) merged.alias = { ...merged.alias, [to]: alias };
      }
      for (const [mode, file] of Object.entries(variable.sources ?? {})) {
        const to = map.get(mode);
        if (to !== undefined) {
          merged.sources = { ...merged.sources, [to]: file };
        }
      }
    }
  }

  // Variables a composition doesn't have: its modes alias the "not available" sentinel of the
  // variable's type — never left blank for the design tool to fill — said once per composition.
  for (const { composition, collection } of parts) {
    const has = new Set(collection.variables.map((v) => v.name));
    const missing = order.filter((varName) => !has.has(varName));
    if (missing.length === 0) continue;
    const modesOf = [...(modeMap.get(composition)?.values() ?? [])];
    for (const varName of missing) {
      const variable = byName.get(varName) as FigmaVariable;
      for (const mode of modesOf) {
        if (variable.valuesByMode[mode] !== undefined) continue;
        if (variable.alias?.[mode] !== undefined) continue;
        variable.alias = {
          ...variable.alias,
          [mode]: {
            collection: NOT_AVAILABLE,
            name: sentinelName(variable.type),
          },
        };
        sentinels.add(variable.type);
      }
    }
    notices.push(
      `collection '${name}': ${missing.length} variable(s) have no value in '${composition}' — aliased to ${NOT_AVAILABLE} (${listed(missing)})`,
    );
  }

  return {
    name,
    modes,
    variables: order.map((varName) => byName.get(varName) as FigmaVariable),
    modeSources,
  };
}

/**
 * A merged collection with the composition axis BEHIND one hidden collection (the
 * `compositions.behind` option): the collection keeps its names and only its own modes
 * (`default`, or its contexts); a mode every composition takes from the same place — same files,
 * same copy, the merge's own structural rule — keeps its value or alias; a mode that comes from
 * different places aliases an entry in the `behind` collection, which holds each composition's
 * value or alias in that composition's mode. Built from `mergeCollection`'s output, so its
 * notices and sentinels are the ones a merge always gives.
 */
function behindCollection(
  merged: FigmaCollection,
  parts: Part[],
  depsOf: Map<string, ModelDeps>,
  behind: { name: string; compositions: string[]; entries: FigmaVariable[] },
  sentinels: Set<FigmaType>,
): FigmaCollection {
  const sources = merged.modeSources ?? {};
  const contexts: string[] = [];
  for (const source of Object.values(sources)) {
    const context = source.context ?? 'default';
    if (!contexts.includes(context)) contexts.push(context);
  }
  const single = contexts.length === 1 && contexts[0] === 'default';
  /** The merged mode holding a composition's context, if it has one. */
  const modeOf = (composition: string, context: string) =>
    Object.entries(sources).find(
      ([, s]) =>
        s.composition === composition && (s.context ?? 'default') === context,
    )?.[0];
  const has = new Map(
    parts.map(({ composition, collection }) => [
      composition,
      new Set(collection.variables.map((v) => v.name)),
    ]),
  );
  const structural = depsOf.size === behind.compositions.length;

  const variables = merged.variables.map((variable) => {
    const out: FigmaVariable = {
      name: variable.name,
      type: variable.type,
      valuesByMode: {},
      ...(variable.source ? { source: variable.source } : {}),
      ...(variable.deprecated !== undefined
        ? { deprecated: variable.deprecated }
        : {}),
      ...(variable.scopes !== undefined ? { scopes: variable.scopes } : {}),
      codeSyntax: variable.codeSyntax,
    };
    for (const context of contexts) {
      const modes = behind.compositions.map((c) => modeOf(c, context));
      const held = behind.compositions.every(
        (c, i) => modes[i] !== undefined && has.get(c)?.has(variable.name),
      );
      const place = (composition: string, mode: string) =>
        structural
          ? depsOf.get(composition)?.get(variable.name)?.[context]
          : stable({
              alias: variable.alias?.[mode],
              value:
                variable.alias?.[mode] === undefined
                  ? variable.valuesByMode[mode]
                  : undefined,
            });
      const places = behind.compositions.map((c, i) => {
        const mode = modes[i];
        return mode === undefined ? undefined : place(c, mode);
      });
      const same =
        held && places[0] !== undefined && places.every((p) => p === places[0]);
      const [first] = modes;
      if (same && first !== undefined) {
        if (variable.valuesByMode[first] !== undefined) {
          out.valuesByMode[context] = variable.valuesByMode[first];
        }
        const alias = variable.alias?.[first];
        if (alias) out.alias = { ...out.alias, [context]: alias };
        const file = variable.sources?.[first];
        if (file !== undefined)
          out.sources = { ...out.sources, [context]: file };
        continue;
      }
      // Different places: an entry, named after where it sits (as version entries are).
      const name = single
        ? `${merged.name}/${variable.name}`
        : `${merged.name}/${context}/${variable.name}`;
      const entry: FigmaVariable = {
        name,
        type: variable.type,
        valuesByMode: {},
        ...(variable.source ? { source: variable.source } : {}),
        hiddenFromPublishing: true,
        codeSyntax: {},
      };
      behind.compositions.forEach((composition, i) => {
        const mode = modes[i];
        const value =
          mode === undefined ? undefined : variable.valuesByMode[mode];
        const alias = mode === undefined ? undefined : variable.alias?.[mode];
        if (value !== undefined) entry.valuesByMode[composition] = value;
        if (alias) entry.alias = { ...entry.alias, [composition]: alias };
        const file = mode === undefined ? undefined : variable.sources?.[mode];
        if (file !== undefined) {
          entry.sources = { ...entry.sources, [composition]: file };
        }
        // A context this composition lacks: never blank — the sentinel, inside the entry.
        if (value === undefined && !alias) {
          entry.alias = {
            ...entry.alias,
            [composition]: {
              collection: NOT_AVAILABLE,
              name: sentinelName(variable.type),
            },
          };
          sentinels.add(variable.type);
        }
      });
      behind.entries.push(entry);
      out.alias = {
        ...out.alias,
        [context]: { collection: behind.name, name },
      };
      // The aliased mode's value is inert (the alias wins); it holds the first composition's.
      const value =
        first === undefined ? undefined : variable.valuesByMode[first];
      if (value !== undefined) out.valuesByMode[context] = value;
    }
    return out;
  });

  return {
    name: merged.name,
    modes: contexts,
    variables,
  };
}

function mergeStyles(
  built: BuiltComposition[],
  notices: string[],
  depsOf: Map<string, ModelDeps>,
): FigmaStyle[] {
  const keys: string[] = [];
  const parts = new Map<
    string,
    Array<{ composition: string; style: FigmaStyle }>
  >();
  for (const { composition, model } of built) {
    for (const style of model.styles) {
      const key = `${style.kind}:${style.name}`;
      if (!parts.has(key)) {
        keys.push(key);
        parts.set(key, []);
      }
      parts.get(key)?.push({ composition, style });
    }
  }

  const out: FigmaStyle[] = [];
  for (const key of keys) {
    const found = parts.get(key) ?? [];
    const [first] = found;
    if (!first) continue;
    // Structural when every composition says what its styles depend on; values otherwise.
    const depOf = (composition: string) =>
      depsOf.get(composition)?.get(`style:${first.style.name}`)?.default;
    const identical =
      depsOf.size === built.length
        ? found.every(
            (entry) => depOf(entry.composition) === depOf(first.composition),
          )
        : found.every((entry) => stable(entry.style) === stable(first.style));
    if (identical) {
      out.push(first.style);
      continue;
    }
    // A Figma style has no modes, so a style that differs cannot be merged: emit one per
    // composition, named for it, rather than silently picking a winner.
    notices.push(
      `style '${first.style.name}' differs between compositions — emitted one per composition`,
    );
    for (const { composition, style } of found) {
      out.push({ ...style, name: `${composition}/${style.name}` });
    }
  }
  return out;
}

/**
 * Merge per-composition models into the artifact. One composition in, one model out (the
 * single-composition path stamps identity and nothing else).
 */
export function mergeModels(
  built: BuiltComposition[],
  target?: string,
  options: MergeOptions = {},
): FigmaModel {
  const notices: string[] = [];
  const multi = built.length > 1;
  for (const { composition, model } of built) {
    for (const notice of model.source.notices) {
      notices.push(multi ? `[${composition}] ${notice}` : notice);
    }
  }

  const [head] = built;
  const model: FigmaModel = {
    version: MODEL_VERSION,
    source: {
      ...(target === undefined ? {} : { target }),
      compositions: built.map((entry) => entry.composition).filter(Boolean),
      generator: head?.model.source.generator ?? '',
      notices,
    },
    collections: [],
    styles: [],
  };
  if (!head) return model;
  if (!multi) {
    if (options.behind !== undefined) {
      notices.push(
        'options.compositions.behind applies to a model of several compositions — ignored',
      );
    }
    model.collections = head.model.collections;
    model.styles = head.model.styles;
    return model;
  }

  const depsOf = new Map<string, ModelDeps>();
  for (const entry of built) {
    if (entry.deps) depsOf.set(entry.composition, entry.deps);
  }

  const sentinels = new Set<FigmaType>();
  const names: string[] = [];
  for (const { model: each } of built) {
    for (const collection of each.collections) {
      if (!names.includes(collection.name)) names.push(collection.name);
    }
  }

  // The composition axis behind one hidden collection — unless a collection already has the name.
  let behind:
    | { name: string; compositions: string[]; entries: FigmaVariable[] }
    | undefined;
  if (options.behind !== undefined) {
    if (names.includes(options.behind) || options.behind === NOT_AVAILABLE) {
      notices.push(
        `options.compositions.behind names '${options.behind}', which a collection already has — merged with a mode per composition`,
      );
    } else {
      behind = {
        name: options.behind,
        compositions: built.map((entry) => entry.composition),
        entries: [],
      };
    }
  }

  for (const name of names) {
    const parts: Part[] = [];
    for (const { composition, model: each } of built) {
      const collection = each.collections.find((c) => c.name === name);
      if (collection) parts.push({ composition, collection });
    }
    const [first] = parts;
    if (!first) continue;
    // A composition's own copies: one composition by construction, nothing to merge or say.
    if (built.some((entry) => entry.copies?.includes(name))) {
      model.collections.push(first.collection);
      continue;
    }
    if (parts.length === 1) {
      notices.push(
        `collection '${name}' comes only from '${first.composition}' — no composition modes`,
      );
      model.collections.push(first.collection);
      continue;
    }
    const identical = parts.every((part) =>
      depsOf.size === built.length
        ? sameStructure(part, first, depsOf)
        : stable(canonical(part.collection)) ===
          stable(canonical(first.collection)),
    );
    // The whole point: identical collections are left exactly as they are.
    if (identical) {
      model.collections.push(first.collection);
      continue;
    }
    const merged = mergeCollection(name, parts, notices, sentinels);
    model.collections.push(
      behind
        ? behindCollection(merged, parts, depsOf, behind, sentinels)
        : merged,
    );
  }

  if (behind && behind.entries.length > 0) {
    model.collections.push({
      name: behind.name,
      modes: behind.compositions,
      variables: behind.entries,
      modeSources: Object.fromEntries(
        behind.compositions.map((composition) => [
          composition,
          { composition },
        ]),
      ),
    });
  }

  if (sentinels.size > 0) {
    // Emitted only for the types actually used; the marker names them for consumers.
    const types = [...sentinels].sort();
    model.collections.push({
      name: NOT_AVAILABLE,
      modes: ['default'],
      variables: types.map((type) => ({
        name: sentinelName(type),
        type,
        valuesByMode: { default: SENTINEL_VALUE[type] },
        codeSyntax: {},
      })),
    });
    model.source.notAvailable = {
      collection: NOT_AVAILABLE,
      variables: Object.fromEntries(types.map((t) => [t, sentinelName(t)])),
    };
  }

  model.styles = mergeStyles(built, notices, depsOf);
  return model;
}
