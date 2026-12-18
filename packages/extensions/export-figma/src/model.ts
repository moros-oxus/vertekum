import {
  dtcg,
  type ExporterInput,
  exportPath,
  modifierOwners,
  ROOT_TOKEN,
  type Token,
} from '@vertekum/core';

/**
 * The Figma-shaped model — the artifact, and the contract.
 *
 * A resolved view of one composition in Figma's own vocabulary: collections with modes,
 * variables with per-mode values and alias edges, and styles (Figma is variables AND styles).
 * The topology mirrors the resolver: each SET becomes a single-mode collection; each MODIFIER
 * becomes a collection whose contexts are its modes. The composition IS the topology.
 *
 * Every variable carries both the Figma-typed value (`valuesByMode`) and the verbatim DTCG
 * `source` — dialect writers consume the lossy half; a consumer that understands the model
 * (a Figma plugin, an agent) gets the lossless half.
 */

/**
 * The contract version: names the model's SHAPE (what `model.schema.json` accepts), not a package
 * release or token content. `draft.NN` while the shape is unstable; `YYYY.MM` once declared stable.
 * The schema is closed, so ANY shape change — an added optional field included — takes a new
 * version, as does a change in what a field's values MEAN (draft.06: a line-height variable holds
 * px; draft.07: references name their collection; draft.08: `scopes` is optional, and `[]` means
 * no picker rather than not set). A version is spent when a package releases it.
 */
export const MODEL_VERSION = 'draft.08';

export type FigmaType = 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN';

/** A variable named with its collection — a name can exist in more than one. */
export interface VariableRef {
  collection: string;
  name: string;
}

export interface FigmaVariable {
  /** Slash-joined token path — Figma's grouping separator. */
  name: string;
  type: FigmaType;
  /** Figma-typed value per mode: COLOR `{r,g,b,a}` floats, FLOAT unitless px, string, boolean. */
  valuesByMode: Record<string, unknown>;
  /** Per-mode alias target, with its collection. An alias wins over the value for that mode. */
  alias?: Record<string, VariableRef>;
  /** The authored DTCG notation, verbatim — the lossless half. */
  source?: { $type: string; $value: unknown };
  /**
   * Per mode, the source file (set = file, without `.json`) its value came from — where an edit
   * made in the design tool belongs when it flows back.
   */
  sources?: Record<string, string>;
  /** DTCG `$deprecated`: the reason, or `""` when none was given. Absent = not deprecated. */
  deprecated?: string;
  /**
   * Kept out of a published library: an internal copy another variable aliases (a modifier's
   * decision behind a set's variable). Absent = published.
   */
  hiddenFromPublishing?: true;
  /**
   * Which of the design tool's pickers offer the variable (its own scope names): absent = not set
   * (the tool's default, every picker), `[]` = none, a list = those. Set by the target's `scopes`
   * rules (see `scopes.ts`).
   */
  scopes?: string[];
  /** Reserved: nothing populates it yet; the schema keeps its seat. */
  codeSyntax: Record<string, string>;
}

export interface FigmaCollection {
  name: string;
  /** Mode names, default first. Single-mode collections have `['default']`. */
  modes: string[];
  variables: FigmaVariable[];
  /**
   * Where each mode came from, when several compositions were merged into this collection —
   * so a consumer never parses mode names. Absent when the collection has one composition.
   */
  modeSources?: Record<string, { composition: string; context?: string }>;
}

export interface FigmaStyleProperty {
  property: string;
  /** Resolved value as a design tool applies it: lengths as px strings, an effect colour sRGB. */
  value: unknown;
  /** Bound member variable (slash name), when the member was authored as a reference. */
  variable?: string;
  /** The collection holding `variable` — present exactly when `variable` is. */
  collection?: string;
}

export interface FigmaStyle {
  kind: 'text' | 'effect';
  name: string;
  properties: FigmaStyleProperty[];
  source: { $type: string; $value: unknown };
  /** DTCG `$deprecated`: the reason, or `""` when none was given. Absent = not deprecated. */
  deprecated?: string;
}

export interface FigmaModel {
  version: typeof MODEL_VERSION;
  source: {
    /** The target that produced this artifact — its identity to a consumer. */
    target?: string;
    /** Every composition it holds, in configured order. */
    compositions: string[];
    generator: string;
    notices: string[];
    /**
     * `sha256:<hex>` of the model's content — its collections and styles, never this `source`
     * block — so two models compare equal exactly when a design file would hold the same thing.
     */
    fingerprint?: string;
    /**
     * The "not available" sentinels, when the model has any: a merged collection's variable that
     * a composition lacks aliases, in that composition's modes, the sentinel of its type — a
     * visible marker instead of a blank, and a signal for write-back (still aliased = no token for
     * that composition; changed = a new one). Named here so a consumer never parses names.
     */
    notAvailable?: {
      collection: string;
      variables: Partial<Record<FigmaType, string>>;
    };
  };
  collections: FigmaCollection[];
  styles: FigmaStyle[];
}

/**
 * A custom-type model contributor (config-passed via the exporter's `options.types`): maps ONE
 * mode-value of a token to variable atoms. `suffix` extends the token's path (per-side unfolds);
 * an atom may carry a concrete `value` or an `alias` (dotted token path).
 */
export type TypeContributor = (
  value: unknown,
  token: Token,
) => Array<{
  suffix?: string;
  type: FigmaType;
  value?: unknown;
  alias?: string;
}>;

export interface BuildModelOptions {
  composition?: string;
  types?: Record<string, TypeContributor>;
  /**
   * Path → the modifier whose collection holds it, decided ACROSS every composition merged into
   * one model (so a path lands in one collection for all of them). Omitted: derived from this
   * composition's resolver alone.
   */
  claimed?: Map<string, string>;
  /**
   * Modifiers whose overrides stay BEHIND the set's variable: the set keeps the variable (aliased
   * per composition into the modifier's hidden copy), and the modifier emits one collection per
   * composition, `<modifier>/<composition>`.
   */
  behindSet?: Set<string>;
  /**
   * Whether a collection of this composition's hidden copies (behind-set copies, version entries)
   * names the composition: `<modifier>/<composition>`. Default true — a model merging several
   * compositions needs it to tell their copies apart; a model built from one composition passes
   * false and names it `<modifier>`, unless a set or a modifier's own collection holds that name.
   */
  qualify?: boolean;
}

/**
 * Per variable (and per style, keyed `style:<name>`), per mode: the files its value depends on —
 * its own source file, plus every file a FLATTENED reference passes through (an alias kept as an
 * alias depends only on its own file: Figma resolves it per mode). What the merge compares to
 * decide shared vs per-composition — structure, never values.
 */
export type ModelDeps = Map<string, Record<string, string>>;

const GENERATOR = '@vertekum/ext-export-figma';

/** Types whose per-token handling is built in (beyond these, `options.types` or a notice). */
const TEXT_TYPES = new Set([
  'string',
  'fontFamily',
  'textCase',
  'textDecoration',
  'strokeStyle',
]);

/** A group's own value (`$root`) is named by the group's path — never a name segment. */
const slash = (path: string[]): string => exportPath(path).join('/');
const dotToSlash = (dotted: string): string => slash(dotted.split('.'));

/** Every whole-value reference inside a value (composites included). */
function referencesIn(value: unknown, out: string[] = []): string[] {
  if (dtcg.tokens.isReference(value)) {
    out.push(dtcg.tokens.referenceToPath(value));
  } else if (Array.isArray(value)) {
    for (const item of value) referencesIn(item, out);
  } else if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value)) referencesIn(item, out);
  }
  return out;
}

/**
 * A composite member's VALUE: a member authored as a reference (`{font.family.sans}`) is followed
 * through the bundle to what it holds. Bundles keep references; a style property needs the value
 * (its variable binding is recorded separately).
 */
function deref(value: unknown, bundle: Map<string, Token>): unknown {
  let held = value;
  const seen = new Set<string>();
  while (dtcg.tokens.isReference(held)) {
    const path = dtcg.tokens.referenceToPath(held);
    if (seen.has(path)) return held;
    seen.add(path);
    const target = bundle.get(path) ?? bundle.get(`${path}.${ROOT_TOKEN}`);
    if (!target) return held;
    held = target.value;
  }
  return held;
}

/** The files a value's reference chain passes through, in a bundle (cycle-guarded). */
function chainFiles(
  value: unknown,
  bundle: Map<string, Token>,
  files: Set<string> = new Set(),
  seen: Set<string> = new Set(),
): Set<string> {
  for (const path of referencesIn(value)) {
    if (seen.has(path)) continue;
    seen.add(path);
    const target = bundle.get(path) ?? bundle.get(`${path}.${ROOT_TOKEN}`);
    if (!target) continue;
    files.add(target.set ?? 'tokens');
    chainFiles(target.sourceValue ?? target.value, bundle, files, seen);
  }
  return files;
}

function isDimension(value: unknown): value is { value: number; unit: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { value?: unknown }).value === 'number' &&
    typeof (value as { unit?: unknown }).unit === 'string'
  );
}

function px(value: { value: number; unit: string }): number {
  return value.unit === 'rem' || value.unit === 'em'
    ? value.value * 16
    : value.value;
}

/** A length as a style member holds it: a px string, by the same rule as a FLOAT variable. */
function pxString(value: { value: number; unit: string }): string {
  return `${px(value)}px`;
}

async function figmaColor(value: unknown): Promise<unknown> {
  // A value that isn't a colour (an unresolved reference) converts to nothing — never a throw.
  const srgb = (await dtcg.values.convertColor(value, 'srgb')) as
    | { components?: number[]; alpha?: number }
    | undefined;
  if (!Array.isArray(srgb?.components)) return undefined;
  const [r, g, b] = srgb.components;
  return { r, g, b, a: srgb.alpha ?? 1 };
}

/** One token's Figma type + converted value, or undefined when the type is not variable-shaped. */
async function convert(
  type: string,
  value: unknown,
): Promise<{ type: FigmaType; value: unknown } | undefined> {
  if (type === 'color') {
    return { type: 'COLOR', value: await figmaColor(value) };
  }
  if (type === 'dimension' && isDimension(value)) {
    return { type: 'FLOAT', value: px(value) };
  }
  if (type === 'duration' && isDimension(value)) {
    return { type: 'FLOAT', value: value.value };
  }
  if (
    type === 'number' ||
    (type === 'fontWeight' && typeof value === 'number')
  ) {
    return typeof value === 'number'
      ? { type: 'FLOAT', value }
      : { type: 'STRING', value: String(value) };
  }
  if (type === 'fontWeight') return { type: 'STRING', value: String(value) };
  if (type === 'fontFamily') {
    return {
      type: 'STRING',
      value: Array.isArray(value) ? String(value[0]) : String(value),
    };
  }
  if (TEXT_TYPES.has(type) && typeof value === 'string') {
    return { type: 'STRING', value };
  }
  if (typeof value === 'boolean') return { type: 'BOOLEAN', value };
  return undefined;
}

/** A token's deprecation in the model's form: the reason, `""` for a bare `true`. */
function deprecationOf(
  token: Token,
): { deprecated: string } | Record<string, never> {
  if (token.deprecated === undefined) return {};
  return {
    deprecated: typeof token.deprecated === 'string' ? token.deprecated : '',
  };
}

/**
 * Whether a design tool binds this style property to a variable of this type, so the style
 * follows the mode. A bound letter spacing or line height is read as pixels, so those bind only
 * when the value is px — a line height is px when its variable was translated (`lineHeights`),
 * and a multiplier otherwise. Text case and decoration can't bind at all. An effect layer's colour
 * binds to a COLOR variable and its lengths to FLOAT ones; `inset` never binds.
 */
const BINDABLE: Record<string, FigmaType> = {
  'font-family': 'STRING',
  'font-size': 'FLOAT',
  'font-weight': 'FLOAT',
  'letter-spacing': 'FLOAT',
  'line-height': 'FLOAT',
};

/** An effect-style layer member (`<n>/<member>`) → the variable type it binds to. */
const EFFECT_BINDABLE: Record<string, FigmaType> = {
  color: 'COLOR',
  offsetX: 'FLOAT',
  offsetY: 'FLOAT',
  blur: 'FLOAT',
  spread: 'FLOAT',
};

export function bindable(
  property: string,
  type: FigmaType,
  value: unknown,
): boolean {
  const layered = /^\d+\/(.+)$/.exec(property);
  if (layered) return EFFECT_BINDABLE[layered[1] ?? ''] === type;
  if (BINDABLE[property] !== type) return false;
  if (property === 'letter-spacing' || property === 'line-height') {
    return typeof value === 'string' && value.trim().endsWith('px');
  }
  return true;
}

/** Typography members → text-style properties; shadow layers → effect-style properties. */
const TYPOGRAPHY_MEMBERS: Record<string, string> = {
  fontFamily: 'font-family',
  fontSize: 'font-size',
  fontWeight: 'font-weight',
  letterSpacing: 'letter-spacing',
  lineHeight: 'line-height',
  textCase: 'text-case',
  textDecoration: 'text-decoration',
};

/**
 * A style member's value: a length is a px string (rem × 16, as variables hold it). An `em` letter
 * spacing is a fraction of the style's own font size, so it stays `em` — a design tool reads it as
 * a percentage.
 */
function styleValue(member: unknown, property?: string): unknown {
  if (isDimension(member)) {
    return property === 'letter-spacing' && member.unit === 'em'
      ? `${member.value}em`
      : pxString(member);
  }
  if (Array.isArray(member)) {
    return member.map((item) => styleValue(item)).join(', ');
  }
  return member;
}

/**
 * Which modifier holds each path: the one resolved LAST among its owners (it wins at resolution;
 * a variable lives in one collection). Structure only — see `modifierOwners`.
 */
export function claimsOf(
  resolver: ExporterInput['resolver'],
  tokens: Token[],
  notices: string[],
  behindSet: ReadonlySet<string> = new Set(),
): Map<string, string> {
  const claimed = new Map<string, string>();
  for (const [path, all] of modifierOwners(resolver, tokens)) {
    // A behind-set modifier never claims: its paths stay with their set.
    const owners = all.filter((o) => !behindSet.has(o));
    const behind = all.filter((o) => behindSet.has(o));
    const winner = owners[owners.length - 1];
    if (winner === undefined) continue;
    claimed.set(path, winner);
    if (owners.length > 1) {
      notices.push(
        `'${path}' is overridden by ${owners.map((o) => `'${o}'`).join(' and ')} — modelled under '${winner}', resolved last`,
      );
    }
    if (behind.length > 0) {
      notices.push(
        `'${path}' is overridden by '${winner}' and by ${behind.map((o) => `'${o}'`).join(' and ')} (behind the set) — modelled under '${winner}'; ${behind.length === 1 ? 'its' : 'their'} values can't appear`,
      );
    }
  }
  return claimed;
}

/** The hidden collection of a behind-set modifier's copies, for one composition. */
export function copyCollectionName(
  modifier: string,
  composition: string | undefined,
): string {
  return composition ? `${modifier}/${composition}` : modifier;
}

type Bundle = Map<string, Token>;

/** A line-height token's variable, translated to px. */
interface LineHeight {
  /** px in a bundle, 2 decimals — undefined when it isn't well-defined there. */
  at: (bundle: Bundle) => number | undefined;
  /** px in the default bundle — the style's plain value. */
  plain: number;
  /** The text styles whose `lineHeight` references the token (their font size is a dependency). */
  styles: Token[];
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** The token a reference names — a group reference reaches its `$root`. */
function referenced(value: unknown, bundle: Bundle): Token | undefined {
  if (!dtcg.tokens.isReference(value)) return undefined;
  const path = dtcg.tokens.referenceToPath(value);
  return bundle.get(path) ?? bundle.get(`${path}.${ROOT_TOKEN}`);
}

/**
 * Line heights: a token a text style's `lineHeight` references holds a multiplier, while a design
 * tool reads a line height bound to a variable as px. So the token's variable holds the token
 * TRANSLATED — the referencing style's font size × the multiplier, per mode, 2 decimals — when
 * that is well-defined. Otherwise it stays the multiplier (unbound, as before) and a notice says
 * why. The token keeps its value; the variable's `source` still says what it holds.
 */
function lineHeights(
  allTokens: Bundle,
  base: Bundle,
  modesOf: (path: string) => Array<{ mode: string; bundle: Bundle }>,
  allBundles: Bundle[],
  notices: string[],
): Map<string, LineHeight> {
  const referencing = new Map<string, Token[]>();
  for (const token of allTokens.values()) {
    if (token.type !== 'typography') continue;
    const raw = token.sourceValue ?? token.value;
    if (!raw || typeof raw !== 'object') continue;
    const target = referenced(
      (raw as Record<string, unknown>).lineHeight,
      allTokens,
    );
    if (!target) continue;
    const key = target.path.join('.');
    referencing.set(key, [...(referencing.get(key) ?? []), token]);
  }

  const indexes = new Map<Bundle, ReturnType<typeof dtcg.tokens.indexByPath>>();
  const resolved = (token: Token, bundle: Bundle): unknown => {
    const held = bundle.get(token.path.join('.')) ?? token;
    if (!dtcg.tokens.isReference(held.value)) return held.value;
    let index = indexes.get(bundle);
    if (!index) {
      index = dtcg.tokens.indexByPath([...bundle.values()]);
      indexes.set(bundle, index);
    }
    return dtcg.tokens.resolveValue(held, index);
  };
  /** The one font size (px) the styles share in a bundle; a string says why there isn't one. */
  const sizeIn = (styles: Token[], bundle: Bundle): number | string => {
    const sizes = new Set<number>();
    for (const style of styles) {
      const held = bundle.get(style.path.join('.')) ?? style;
      const member = (held.value as Record<string, unknown> | undefined)
        ?.fontSize;
      const size = deref(member, bundle);
      if (!isDimension(size)) {
        return "is the line height of a style whose font size isn't a dimension";
      }
      sizes.add(round2(px(size)));
    }
    const [only] = sizes;
    return sizes.size === 1 && only !== undefined
      ? only
      : 'is the line height of styles with different font sizes';
  };

  const out = new Map<string, LineHeight>();
  for (const [key, styles] of referencing) {
    const token = allTokens.get(key);
    if (!token) continue;
    const name = exportPath(token.path).join('.');
    const keep = (why: string) =>
      notices.push(`'${name}' ${why} — kept as a multiplier, not bound`);
    const modes = modesOf(key);
    const covered = new Set(modes.map((m) => m.bundle));
    const baseSize = sizeIn(styles, base);
    if (typeof baseSize === 'string') {
      keep(baseSize);
      continue;
    }
    // A size that varies along an axis the variable has no modes for can't be one value per mode.
    if (
      allBundles.some(
        (bundle) => !covered.has(bundle) && sizeIn(styles, bundle) !== baseSize,
      )
    ) {
      keep(
        'is a line height whose font size varies where its variable has no modes',
      );
      continue;
    }
    let why: string | undefined;
    for (const { bundle } of modes) {
      const size = sizeIn(styles, bundle);
      const multiplier = resolved(token, bundle);
      if (typeof size === 'string') why = size;
      else if (typeof multiplier !== 'number') why = "isn't a number";
      if (why !== undefined) break;
    }
    if (why !== undefined) {
      keep(why);
      continue;
    }
    const multiplier = resolved(token, base);
    if (typeof multiplier !== 'number') continue;
    const at = (bundle: Bundle): number | undefined => {
      const size = sizeIn(styles, bundle);
      const held = resolved(token, bundle);
      return typeof size === 'number' && typeof held === 'number'
        ? round2(size * held)
        : undefined;
    };
    out.set(key, { at, plain: round2(baseSize * multiplier), styles });
  }
  return out;
}

/** Build the Figma-shaped model from a resolved composition. */
export async function buildModel(
  input: ExporterInput,
  options: BuildModelOptions = {},
): Promise<FigmaModel> {
  return (await buildModelWithDeps(input, options)).model;
}

/**
 * The model, plus what each value depends on (for the merge).
 *
 * `input.base` is the default selection; `input.variants` are the fully-resolved non-default
 * contexts. A token belongs to a MODIFIER's collection when a file one of that modifier's contexts
 * references defines it — whether or not its value differs today; everything else lands in the
 * collection of the resolver SET whose file defines it. Values are read per mode from the
 * corresponding resolved bundle.
 */
export async function buildModelWithDeps(
  input: ExporterInput,
  options: BuildModelOptions = {},
): Promise<{ model: FigmaModel; deps: ModelDeps; copies: string[] }> {
  const notices: string[] = [];
  const deps: ModelDeps = new Map();
  const model: FigmaModel = {
    version: MODEL_VERSION,
    source: {
      compositions: options.composition ? [options.composition] : [],
      generator: GENERATOR,
      notices,
    },
    collections: [],
    styles: [],
  };

  const basePaths = new Map(input.base.map((t) => [t.path.join('.'), t]));

  // Modifier axes: context order as declared, default first; per-context resolved bundles.
  const axes = Object.entries(input.resolver.modifiers).map(
    ([modifier, mod]) => {
      const contexts = Object.keys(mod.contexts);
      const defaultContext = mod.default ?? contexts[0] ?? 'default';
      const ordered = [
        defaultContext,
        ...contexts.filter((c) => c !== defaultContext),
      ];
      const bundles = new Map<string, Map<string, Token>>();
      bundles.set(defaultContext, basePaths);
      for (const variant of input.variants) {
        if (variant.modifier !== modifier) continue;
        bundles.set(
          variant.context,
          new Map(variant.tokens.map((t) => [t.path.join('.'), t])),
        );
      }
      return { modifier, contexts: ordered, bundles };
    },
  );

  // Ownership by structure: the caller's cross-composition decision, else this resolver's own.
  // A path claimed by a modifier this composition doesn't declare stays with its set here.
  const behindSet = options.behindSet ?? new Set<string>();
  const claimed = new Map(
    [
      ...(options.claimed ??
        claimsOf(input.resolver, input.tokens, notices, behindSet)),
    ].filter(([, modifier]) => modifier in input.resolver.modifiers),
  );

  // Behind-set ownership, per path in this composition: the behind-set modifiers whose context
  // files define it, in resolution order. Only for paths no plain modifier claims.
  const behindOwners = new Map<string, string[]>();
  if (behindSet.size > 0) {
    for (const [path, owners] of modifierOwners(input.resolver, input.tokens)) {
      if (claimed.has(path)) continue;
      const list = owners.filter(
        (o) => behindSet.has(o) && o in input.resolver.modifiers,
      );
      if (list.length > 0) behindOwners.set(path, list);
    }
  }
  // A copies collection names its composition when the model merges several (`qualify`), or
  // when its bare name is taken: by a set's collection, or by a modifier's own collection (one
  // that claims a path here). Two kinds of collection never share a name.
  const qualify = options.qualify ?? true;
  const taken = new Set([
    ...Object.keys(input.resolver.sets),
    ...[...claimed.values()].filter((m) => !behindSet.has(m)),
  ]);
  const copyOf = (modifier: string) =>
    copyCollectionName(
      modifier,
      qualify || taken.has(modifier) ? options.composition : undefined,
    );
  // Token versions (a version's value stored in the token): the composition's version axis.
  const versions =
    input.versions && input.versions.modifier in input.resolver.modifiers
      ? input.versions
      : undefined;
  const versionCollection = versions ? copyOf(versions.modifier) : undefined;
  const copyModifiers = new Set(
    [...behindSet].filter((m) => m in input.resolver.modifiers),
  );
  if (versions) copyModifiers.add(versions.modifier);
  const copyNames = new Set([...copyModifiers].map((m) => copyOf(m)));
  if (!qualify && options.composition) {
    for (const modifier of copyModifiers) {
      if (taken.has(modifier)) {
        notices.push(
          `collection '${modifier}' is taken — copies stay in '${copyOf(modifier)}'`,
        );
      }
    }
  }
  // The paths each file defines — which context of a modifier overrides a path.
  const pathsOfFile = new Map<string, Set<string>>();
  for (const token of input.tokens) {
    const file = token.set ?? 'tokens';
    const paths = pathsOfFile.get(file) ?? new Set<string>();
    paths.add(token.path.join('.'));
    pathsOfFile.set(file, paths);
  }
  const overrides = (modifier: string, context: string, path: string) =>
    (
      (input.resolver.modifiers[modifier]?.contexts?.[context] ?? []) as Array<{
        $ref?: unknown;
      }>
    ).some(
      (source) =>
        typeof source.$ref === 'string' &&
        pathsOfFile.get(source.$ref.replace(/\.json$/, ''))?.has(path),
    );

  // Which set's collection a file's tokens land in (the first set listing it).
  const setOfFile = new Map<string, string>();
  for (const [setName, set] of Object.entries(input.resolver.sets)) {
    for (const source of set.sources ?? []) {
      const file = String((source as { $ref?: string }).$ref ?? '').replace(
        /\.json$/,
        '',
      );
      if (!setOfFile.has(file)) setOfFile.set(file, setName);
    }
  }
  /**
   * Token versions — who holds a versioned value. A token is versioned in its FILE (its entry lives
   * beside its `$value`), so each file holding a versioned token gets its own entries in the hidden
   * version collection, named after the file's place in the composition: `<set>/<path>` for a set
   * file, `<modifier>/<context>/<path>` for a context file. Any variable mode whose value comes from
   * a versioned token aliases its entry — a set variable, a modifier's variable, a behind-set copy
   * alike — and the entry holds the token's value in each version. One collection: a designer
   * picks the version once.
   */
  const holderOfFile = new Map<
    string,
    { name: string; selection: Record<string, string> }
  >();
  for (const [file, setName] of setOfFile) {
    holderOfFile.set(file, { name: setName, selection: {} });
  }
  for (const [modifier, mod] of Object.entries(input.resolver.modifiers)) {
    for (const [context, sources] of Object.entries(mod.contexts)) {
      for (const source of sources as Array<{ $ref?: unknown }>) {
        if (typeof source.$ref !== 'string') continue;
        const file = source.$ref.replace(/\.json$/, '');
        if (!holderOfFile.has(file)) {
          holderOfFile.set(file, {
            name: `${modifier}/${context}`,
            selection: { [modifier]: context },
          });
        }
      }
    }
  }
  const fileKey = (token: Token) =>
    `${token.set ?? 'tokens'}\u0000${token.path.join('.')}`;
  /** Per version, the projection's tokens by file and path. */
  const projected = new Map<string, Map<string, Token>>();
  const versioned = new Set<string>();
  if (versions) {
    for (const version of versions.order) {
      projected.set(
        version,
        new Map(versions.tokensAt(version).map((t) => [fileKey(t), t])),
      );
    }
    const before = projected.get(versions.default) ?? new Map();
    for (const [version, tokens] of projected) {
      if (version === versions.default) continue;
      for (const [key, token] of tokens) {
        const was = before.get(key);
        if (!was || !holderOfFile.has(token.set ?? 'tokens')) continue;
        if (
          JSON.stringify(was.sourceValue ?? was.value) !==
          JSON.stringify(token.sourceValue ?? token.value)
        ) {
          versioned.add(key);
        }
      }
    }
  }
  /** The version entry a held token's value comes from, when it is versioned. */
  const versionEntryOf = (held: Token): string | undefined =>
    versioned.has(fileKey(held))
      ? holderOfFile.get(held.set ?? 'tokens')?.name
      : undefined;

  /**
   * The collection holding a path's PUBLIC variable — what a reference to it names: its claiming
   * modifier's, else its set's. A path no collection holds has no variable.
   */
  const collectionOf = (path: string): string | undefined => {
    const claim = claimed.get(path);
    if (claim !== undefined) return claim;
    const held = basePaths.get(path);
    const set = held ? setOfFile.get(held.set ?? '') : undefined;
    if (set !== undefined) return set;
    // A path only behind-set contexts define has no set variable: its copy is public.
    const behind = behindOwners.get(path);
    const last = behind?.[behind.length - 1];
    return last !== undefined ? copyOf(last) : undefined;
  };
  /** Whether a path's set variable stays and aliases a copy (a set defines it). */
  const staysBehind = (path: string): boolean => {
    if (!behindOwners.has(path)) return false;
    const held = basePaths.get(path);
    return held !== undefined && setOfFile.has(held.set ?? '');
  };

  // First pass — every variable that will exist (name → type and collection), so alias edges and
  // style bindings can check their targets and name their collection.
  const variableNames = new Map<
    string,
    { type: FigmaType; collection: string }
  >();
  const refTo = (name: string): VariableRef | undefined => {
    const found = variableNames.get(name);
    return found ? { collection: found.collection, name } : undefined;
  };
  const atomsOf = async (
    token: Token,
    value: unknown,
  ): Promise<
    | Array<{
        suffix?: string;
        type: FigmaType;
        value?: unknown;
        alias?: string;
      }>
    | undefined
  > => {
    const contributor = options.types?.[token.type];
    if (contributor) return contributor(value, token);
    const converted = await convert(token.type, value);
    return converted
      ? [{ type: converted.type, value: converted.value }]
      : undefined;
  };
  const nameOf = (token: Token, suffix?: string): string =>
    suffix ? `${slash(token.path)}/${suffix}` : slash(token.path);

  const allTokens = new Map<string, Token>(basePaths);
  for (const variant of input.variants) {
    for (const token of variant.tokens) {
      const path = token.path.join('.');
      if (!allTokens.has(path)) allTokens.set(path, token);
    }
  }
  // A token's type comes from what it RESOLVES to: a reference (`"{font.weight.bold}"`) is a
  // string until it's followed, and typing it as one would refuse every binding to it.
  const allIndex = dtcg.tokens.indexByPath([...allTokens.values()]);
  for (const token of allTokens.values()) {
    if (token.type === 'typography' || token.type === 'shadow') continue;
    // A reference that doesn't resolve here keeps its raw value, typed as before.
    const value = dtcg.tokens.isReference(token.value)
      ? (dtcg.tokens.resolveValue(token, allIndex) ?? token.value)
      : token.value;
    const collection = collectionOf(token.path.join('.'));
    if (collection === undefined) continue;
    const atoms = await atomsOf(token, value);
    if (!atoms) continue;
    for (const atom of atoms) {
      variableNames.set(nameOf(token, atom.suffix), {
        type: atom.type,
        collection,
      });
    }
  }

  // The modes a path's variable takes: its modifier's contexts, else the set's one mode.
  const modesOf = (path: string) => {
    // A behind-set path's variable takes, in effect, the last owner's contexts (the set variable
    // aliases that copy).
    const behind = behindOwners.get(path);
    const owner = behind?.[behind.length - 1] ?? claimed.get(path);
    const axis = axes.find((a) => a.modifier === owner);
    return axis
      ? axis.contexts.map((context) => ({
          mode: context,
          bundle: axis.bundles.get(context) ?? basePaths,
        }))
      : [{ mode: 'default', bundle: basePaths }];
  };
  const translated = lineHeights(
    allTokens,
    basePaths,
    modesOf,
    [...new Set([basePaths, ...axes.flatMap((a) => [...a.bundles.values()])])],
    notices,
  );

  // Variable construction for one token across a mode set.
  const buildVariables = async (
    token: Token,
    modes: Array<{ mode: string; bundle: Map<string, Token> }>,
    /** Keys a copy's deps apart from its set variable's (same name, another collection). */
    depsPrefix = '',
    /** False when building the version entries themselves: they hold the versioned values. */
    versionRule = true,
  ): Promise<FigmaVariable[] | 'style' | undefined> => {
    if (token.type === 'typography' || token.type === 'shadow') {
      await buildStyle(token);
      return 'style';
    }
    const byName = new Map<string, FigmaVariable>();
    const lineHeight = translated.get(token.path.join('.'));
    for (const { mode, bundle } of modes) {
      const held = bundle.get(token.path.join('.')) ?? token;
      const raw = held.value;
      if (lineHeight) {
        // A line height translated to px: a value of its own, never an alias. It depends on
        // its own chain and on every file the styles' font size reaches.
        const name = nameOf(token);
        const variable = byName.get(name) ?? {
          name,
          type: 'FLOAT' as const,
          valuesByMode: {},
          source: { $type: token.type, $value: token.value },
          ...deprecationOf(held),
          codeSyntax: {},
        };
        byName.set(name, variable);
        const value = lineHeight.at(bundle);
        if (value !== undefined) variable.valuesByMode[mode] = value;
        const file = held.set ?? 'tokens';
        variable.sources = { ...variable.sources, [mode]: file };
        const files = chainFiles(raw, bundle, new Set([file]));
        for (const style of lineHeight.styles) {
          const heldStyle = bundle.get(style.path.join('.')) ?? style;
          files.add(heldStyle.set ?? 'tokens');
          chainFiles(
            (heldStyle.value as Record<string, unknown>).fontSize,
            bundle,
            files,
          );
        }
        deps.set(depsPrefix + name, {
          ...deps.get(depsPrefix + name),
          [mode]: [...files].sort().join('|'),
        });
        continue;
      }
      // A whole-value curly reference: alias when the target is a variable, else materialize.
      let aliasTarget: string | undefined;
      let value = raw;
      if (dtcg.tokens.isReference(raw)) {
        const target = dotToSlash(dtcg.tokens.referenceToPath(raw));
        if (variableNames.has(target)) aliasTarget = target;
        value = dtcg.tokens.resolveValue(
          held,
          dtcg.tokens.indexByPath([...bundle.values()]),
        );
      }
      const atoms = await atomsOf(held, value);
      if (!atoms) {
        if (mode === modes[0]?.mode) return undefined;
        continue;
      }
      for (const atom of atoms) {
        const name = nameOf(token, atom.suffix);
        let variable = byName.get(name);
        if (!variable) {
          variable = {
            name,
            type: atom.type,
            valuesByMode: {},
            source: { $type: token.type, $value: token.value },
            // One variable, one deprecation: the token's, as the first mode holds it.
            ...deprecationOf(held),
            codeSyntax: {},
          };
          byName.set(name, variable);
        }
        if (atom.value !== undefined) variable.valuesByMode[mode] = atom.value;
        const atomAlias =
          atom.alias !== undefined ? dotToSlash(atom.alias) : aliasTarget;
        const ref = atomAlias !== undefined ? refTo(atomAlias) : undefined;
        const aliased = ref !== undefined;
        if (ref) variable.alias = { ...variable.alias, [mode]: ref };
        // Where this mode's value lives — what a write-back edits.
        const file = held.set ?? 'tokens';
        variable.sources = { ...variable.sources, [mode]: file };
        // A versioned token's value: this mode aliases its entry in the version collection.
        const holder = versionRule ? versionEntryOf(held) : undefined;
        if (holder !== undefined && versionCollection !== undefined) {
          variable.alias = {
            ...variable.alias,
            [mode]: {
              collection: versionCollection,
              name: `${holder}/${name}`,
            },
          };
          deps.set(depsPrefix + name, {
            ...deps.get(depsPrefix + name),
            [mode]: [file, `→${versionCollection}`].sort().join('|'),
          });
          continue;
        }
        // What it depends on: its own file, plus a flattened reference's chain.
        // An alias into a per-composition copy depends on WHICH copy: two compositions aliasing
        // different brands' copies must never share one variable.
        const files = aliased
          ? new Set([
              file,
              ...(ref && copyNames.has(ref.collection)
                ? [`→${ref.collection}`]
                : []),
            ])
          : chainFiles(held.sourceValue ?? raw, bundle, new Set([file]));
        deps.set(depsPrefix + name, {
          ...deps.get(depsPrefix + name),
          [mode]: [...files].sort().join('|'),
        });
      }
    }
    return [...byName.values()];
  };

  const buildStyle = async (token: Token): Promise<void> => {
    const value = token.value;
    const own = new Set([token.set ?? 'tokens']);
    const recordDeps = (files: Set<string>) =>
      deps.set(`style:${slash(token.path)}`, {
        default: [...files].sort().join('|'),
      });
    const raw = token.sourceValue ?? value;
    if (
      token.type === 'typography' &&
      value &&
      typeof value === 'object' &&
      raw &&
      typeof raw === 'object'
    ) {
      const authoredMembers = raw as Record<string, unknown>;
      const resolved = value as Record<string, unknown>;
      const properties: FigmaStyleProperty[] = [];
      const bound = new Set<string>();
      for (const [member, property] of Object.entries(TYPOGRAPHY_MEMBERS)) {
        if (!(member in resolved)) continue;
        const authored = authoredMembers[member];
        const lineHeight =
          member === 'lineHeight'
            ? translated.get(
                referenced(authored, allTokens)?.path.join('.') ?? '',
              )
            : undefined;
        const plain = lineHeight
          ? `${lineHeight.plain}px`
          : styleValue(deref(resolved[member], basePaths), property);
        // `variable` names a variable that exists — a reference to anything else is
        // materialized, like an alias whose target has no variable.
        const target = dtcg.tokens.isReference(authored)
          ? dotToSlash(dtcg.tokens.referenceToPath(authored))
          : undefined;
        const found =
          target !== undefined ? variableNames.get(target) : undefined;
        if (target !== undefined && found !== undefined) {
          if (bindable(property, found.type, plain)) bound.add(member);
          properties.push({
            property,
            value: plain,
            variable: target,
            collection: found.collection,
          });
        } else {
          properties.push({ property, value: plain });
        }
      }
      // A style has no modes: it depends on its own file and on every file an UNBOUND member
      // reaches. A bound member is resolved per mode by the design tool, like an alias, so it
      // adds nothing — which is what lets one style serve every composition.
      const files = new Set(own);
      for (const [member, authored] of Object.entries(authoredMembers)) {
        if (!bound.has(member)) chainFiles(authored, basePaths, files);
      }
      recordDeps(files);
      model.styles.push({
        kind: 'text',
        name: slash(token.path),
        properties,
        source: { $type: token.type, $value: token.value },
        ...deprecationOf(token),
      });
      return;
    }
    if (token.type === 'shadow') {
      await buildEffect(token, raw, own, recordDeps);
      return;
    }
    recordDeps(chainFiles(raw, basePaths, own));
  };

  /**
   * A shadow's effect style, in the form a design tool applies: every layer indexed
   * (`<n>/<member>`), the colour in sRGB and lengths as px strings — as variables hold them — and
   * `inset` only when true. A member authored as a reference to a variable names it, as a text
   * style's does, and adds no dependencies. A colour with no sRGB form is never half-written: the
   * style is left out, with a notice.
   */
  const buildEffect = async (
    token: Token,
    raw: unknown,
    own: Set<string>,
    recordDeps: (files: Set<string>) => void,
  ): Promise<void> => {
    const name = slash(token.path);
    const layers = Array.isArray(token.value) ? token.value : [token.value];
    // The authored layers, where members may be references. A whole-value reference to another
    // shadow resolves, and binds nothing.
    const authoredLayers: unknown[] = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object'
        ? [raw]
        : [];
    const properties: FigmaStyleProperty[] = [];
    const bound = new Set<string>();
    for (const [index, layer] of layers.entries()) {
      if (!layer || typeof layer !== 'object') continue;
      const authored = (authoredLayers[index] ?? {}) as Record<string, unknown>;
      for (const [member, held] of Object.entries(
        layer as Record<string, unknown>,
      )) {
        const property = `${index}/${member}`;
        const resolved = deref(held, basePaths);
        if (member === 'inset') {
          if (resolved === true) properties.push({ property, value: true });
          continue;
        }
        const plain =
          member === 'color'
            ? await figmaColor(resolved)
            : styleValue(resolved);
        if (plain === undefined) {
          notices.push(
            `style '${name}' layer ${index}: the colour has no sRGB form`,
          );
          return;
        }
        const reference = authored[member];
        const target = dtcg.tokens.isReference(reference)
          ? dotToSlash(dtcg.tokens.referenceToPath(reference))
          : undefined;
        const found =
          target !== undefined ? variableNames.get(target) : undefined;
        if (target !== undefined && found !== undefined) {
          if (bindable(property, found.type, plain)) bound.add(property);
          properties.push({
            property,
            value: plain,
            variable: target,
            collection: found.collection,
          });
        } else {
          properties.push({ property, value: plain });
        }
      }
    }
    // As for a text style: its own file, and every file an UNBOUND member reaches.
    const files = new Set(own);
    if (authoredLayers.length === 0) chainFiles(raw, basePaths, files);
    for (const [index, layer] of authoredLayers.entries()) {
      if (!layer || typeof layer !== 'object') {
        chainFiles(layer, basePaths, files);
        continue;
      }
      for (const [member, authored] of Object.entries(
        layer as Record<string, unknown>,
      )) {
        if (!bound.has(`${index}/${member}`)) {
          chainFiles(authored, basePaths, files);
        }
      }
    }
    recordDeps(files);
    model.styles.push({
      kind: 'effect',
      name,
      properties,
      source: { $type: token.type, $value: token.value },
      ...deprecationOf(token),
    });
  };

  /**
   * A behind-set modifier's hidden collection for this composition: a copy of each path it
   * overrides here, its contexts as modes. A context that overrides the path holds its own value;
   * one that doesn't holds what resolves BENEATH this modifier — the previous behind-set owner's
   * copy (the chain), else the set's own value. A copy never aliases its set's variable.
   */
  const buildCopies = async (
    modifier: string,
    modes: Array<{ mode: string; bundle: Map<string, Token> }>,
  ): Promise<FigmaCollection | undefined> => {
    const collection = copyOf(modifier);
    const variables: FigmaVariable[] = [];
    const styles: string[] = [];
    for (const [path, owners] of behindOwners) {
      const index = owners.indexOf(modifier);
      if (index < 0) continue;
      const token = allTokens.get(path);
      if (!token) continue;
      if (token.type === 'typography' || token.type === 'shadow') {
        styles.push(exportPath(token.path).join('.'));
        continue;
      }
      const built = await buildVariables(token, modes, `${collection}:`);
      if (built === undefined || built === 'style') continue;
      const previous = index > 0 ? owners[index - 1] : undefined;
      const hidden = staysBehind(path);
      for (const variable of built) {
        if (previous !== undefined) {
          for (const { mode } of modes) {
            if (overrides(modifier, mode, path)) continue;
            variable.alias = {
              ...variable.alias,
              [mode]: { collection: copyOf(previous), name: variable.name },
            };
          }
        }
        if (hidden) variable.hiddenFromPublishing = true;
      }
      variables.push(...built);
    }
    for (const style of styles) {
      notices.push(
        `style '${style}' is overridden by '${modifier}' — a style has no modes; override its members instead`,
      );
    }
    if (variables.length === 0) return undefined;
    return {
      name: collection,
      modes: modes.map((m) => m.mode),
      variables,
      modeSources: Object.fromEntries(
        modes.map(({ mode }) => [
          mode,
          {
            composition: options.composition ?? input.resolver.name ?? '',
            context: mode,
          },
        ]),
      ),
    };
  };

  // Set collections: resolver sets in order; tokens by source file, minus modifier-claimed ones.
  const skipped = new Set<string>();
  for (const [setName, set] of Object.entries(input.resolver.sets)) {
    const files = new Set(
      (set.sources ?? []).map((source) =>
        String((source as { $ref?: string }).$ref ?? '').replace(/\.json$/, ''),
      ),
    );
    const variables: FigmaVariable[] = [];
    for (const token of input.base) {
      const path = token.path.join('.');
      if (claimed.has(path)) continue;
      if (!files.has(token.set ?? '')) continue;
      const built = await buildVariables(token, [
        { mode: 'default', bundle: basePaths },
      ]);
      if (built === undefined) {
        skipped.add(token.type);
        continue;
      }
      if (built === 'style') continue;
      const behind = staysBehind(path) ? behindOwners.get(path) : undefined;
      const last = behind?.[behind.length - 1];
      if (last !== undefined) {
        // The set's variable stays, and aliases the copy of the modifier resolved last.
        const collection = copyOf(last);
        for (const variable of built) {
          variable.alias = { default: { collection, name: variable.name } };
          const own = variable.sources?.default ?? token.set ?? 'tokens';
          deps.set(variable.name, { default: `${own}|→${collection}` });
        }
      }
      variables.push(...built);
    }
    if (variables.length === 0) continue; // styles only, or every path owned by a modifier
    model.collections.push({ name: setName, modes: ['default'], variables });
  }

  // Modifier collections: contexts as modes, values per resolved bundle.
  const copies: string[] = [];
  /** The version modifier emits its entries below, even when no file of its contexts overrides. */
  const quiet = (modifier: string) =>
    versions !== undefined &&
    modifier === versions.modifier &&
    versioned.size > 0;
  for (const axis of axes) {
    const modes = axis.contexts.map((context) => ({
      mode: context,
      bundle: axis.bundles.get(context) ?? basePaths,
    }));
    if (behindSet.has(axis.modifier)) {
      const collection = await buildCopies(axis.modifier, modes);
      if (collection) {
        model.collections.push(collection);
        copies.push(collection.name);
      } else if (!quiet(axis.modifier)) {
        notices.push(
          `modifier '${axis.modifier}' overrides nothing here — no collection emitted for it`,
        );
      }
      continue;
    }
    const variables: FigmaVariable[] = [];
    for (const [path, modifier] of claimed) {
      if (modifier !== axis.modifier) continue;
      const token = allTokens.get(path);
      if (!token) continue;
      const built = await buildVariables(token, modes);
      if (built === undefined) {
        skipped.add(token.type);
        continue;
      }
      if (built !== 'style') variables.push(...built);
    }
    if (variables.length === 0) {
      if (!quiet(axis.modifier)) {
        notices.push(
          `modifier '${axis.modifier}' overrides nothing here — no collection emitted for it`,
        );
      }
      continue;
    }
    model.collections.push({
      name: axis.modifier,
      modes: axis.contexts,
      variables,
    });
  }

  // Token versions: each versioned token's entry, holding its value in every version — resolved
  // where its file sits (a scheme file's entry in its scheme), and hidden from publishing.
  if (versions && versionCollection && versioned.size > 0) {
    const axis = axes.find((a) => a.modifier === versions.modifier);
    const order = axis?.contexts ?? versions.order;
    const bundleCache = new Map<string, Map<string, Token>>();
    const bundleAt = (selection: Record<string, string>) => {
      const key = JSON.stringify(selection);
      let bundle = bundleCache.get(key);
      if (!bundle) {
        bundle = new Map(
          versions.resolveAt(selection).map((t) => [t.path.join('.'), t]),
        );
        bundleCache.set(key, bundle);
      }
      return bundle;
    };
    const entries: FigmaVariable[] = [];
    const before = projected.get(versions.default) ?? new Map<string, Token>();
    for (const [key, token] of before) {
      if (!versioned.has(key)) continue;
      const holder = holderOfFile.get(token.set ?? 'tokens');
      if (!holder) continue;
      if (token.type === 'typography' || token.type === 'shadow') {
        notices.push(
          `style '${exportPath(token.path).join('.')}' has version values — a style has no modes; version its members instead`,
        );
        continue;
      }
      const path = token.path.join('.');
      const modes = order.map((version) => {
        const at = projected.get(version)?.get(key) ?? token;
        // The holder's own token wins here: its value in this version, resolved in its place.
        const bundle = new Map(
          bundleAt({ ...holder.selection, [versions.modifier]: version }),
        );
        bundle.set(path, at);
        return { mode: version, bundle };
      });
      const built = await buildVariables(
        token,
        modes,
        `${versionCollection}:${holder.name}/`,
        false,
      );
      if (built === undefined || built === 'style') continue;
      for (const variable of built) {
        variable.name = `${holder.name}/${variable.name}`;
        variable.hiddenFromPublishing = true;
        entries.push(variable);
      }
    }
    if (entries.length > 0) {
      const existing = model.collections.find(
        (c) => c.name === versionCollection,
      );
      if (existing) existing.variables.push(...entries);
      else {
        model.collections.push({
          name: versionCollection,
          modes: order,
          variables: entries,
          modeSources: Object.fromEntries(
            order.map((mode) => [
              mode,
              {
                composition: options.composition ?? input.resolver.name ?? '',
                context: mode,
              },
            ]),
          ),
        });
        copies.push(versionCollection);
      }
    }
  }

  for (const type of skipped) {
    notices.push(
      `tokens of type '${type}' have no Figma mapping — provide one via options.types`,
    );
  }
  return { model, deps, copies };
}
