import {
  createDocument,
  type DtcgNode,
  type ExporterInput,
  resolveExporterInput,
  VERSION_EXTENSION,
} from '@vertekum/core';
import { expect, test } from 'vitest';
import { figmaExporter } from './figma';
import type { FigmaCollection, FigmaModel } from './model';

/**
 * A model built from ONE composition names its hidden copies collections after the modifier alone
 * (`sub-theme`, `version`): the `/<composition>` suffix tells several compositions' copies apart,
 * and a single-composition model has nothing to tell apart. A merged model keeps the suffix.
 */
const color = (hue: number, v2?: number) => ({
  $type: 'color',
  $value: { colorSpace: 'oklch', components: [0.6, 0.1, hue], alpha: 1 },
  ...(v2 !== undefined
    ? {
        $extensions: {
          [VERSION_EXTENSION]: {
            v2: { colorSpace: 'oklch', components: [0.6, 0.1, v2], alpha: 1 },
          },
        },
      }
    : {}),
});

interface Options {
  /** The `version` modifier's v2 context loads a file (so, not behind the set, it owns a path). */
  v2File?: boolean;
  /** A set named `sub-theme` — the bare copies name is taken. */
  subThemeSet?: boolean;
}

function collection({ v2File = false, subThemeSet = false }: Options = {}) {
  const brand = (name: string) => ({
    version: '2025.10',
    name,
    sets: {
      core: { sources: [{ $ref: `${name}/core.json` }] },
      theme: { sources: [{ $ref: 'theme.json' }] },
      ...(subThemeSet
        ? { 'sub-theme': { sources: [{ $ref: 'extra.json' }] } }
        : {}),
    },
    modifiers: {
      'sub-theme': {
        default: 'standard',
        contexts: { standard: [], promo: [{ $ref: `${name}/promo.json` }] },
      },
      version: {
        default: 'v1',
        contexts: {
          v1: [],
          v2: v2File ? [{ $ref: `${name}/v2.json` }] : [],
        },
      },
    },
    resolutionOrder: [
      { $ref: '#/sets/core' },
      { $ref: '#/sets/theme' },
      ...(subThemeSet ? [{ $ref: '#/sets/sub-theme' }] : []),
      { $ref: '#/modifiers/sub-theme' },
      { $ref: '#/modifiers/version' },
    ],
  });
  const files: Record<string, DtcgNode> = {
    'a/core.json': { brand: color(188, 300) },
    'b/core.json': { brand: color(30, 60) },
    'theme.json': {
      surface: color(200),
      accent: { $type: 'color', $value: '{brand}' },
    },
    'extra.json': { extra: color(90) },
    'a/promo.json': { surface: color(10) },
    'b/promo.json': { surface: color(20) },
    'a/v2.json': { accent: color(330) },
    'b/v2.json': { accent: color(340) },
    'a.resolver.json': brand('a'),
    'b.resolver.json': brand('b'),
  };
  const document = createDocument();
  document.hydrate(files);
  return document;
}

const BEHIND = { modifiers: { 'sub-theme': { overrides: 'behind-set' } } };

/**
 * `single`: the exporter's single-composition input (`composition: 'a'`). `listed`: the same one
 * composition passed as `compositions: ['a']`.
 */
async function model(
  document: ReturnType<typeof createDocument>,
  compositions: string[],
  { listed = false, options = BEHIND as object } = {},
): Promise<FigmaModel> {
  const tokens = document.getAllTokens();
  const resolved = compositions.map((name) => {
    const resolver = document.getResolvers().get(name);
    if (!resolver) throw new Error(`no ${name}`);
    return {
      name,
      ...resolveExporterInput(resolver, tokens, {
        tokensAt: document.getTokensAt,
      }),
    };
  });
  const [first] = resolved;
  const input: ExporterInput = {
    base: first?.base ?? [],
    variants: first?.variants ?? [],
    resolver: first?.resolver as ExporterInput['resolver'],
    tokens,
    ...(first?.versions ? { versions: first.versions } : {}),
    target: 'figma',
    options,
    ...(compositions.length > 1 || listed ? { compositions: resolved } : {}),
  };
  const [file] = await figmaExporter.transform(input);
  return JSON.parse(file?.content ?? '{}') as FigmaModel;
}

const names = (m: FigmaModel) => m.collections.map((c) => c.name);
const collectionOf = (m: FigmaModel, name: string): FigmaCollection => {
  const found = m.collections.find((c) => c.name === name);
  if (!found) throw new Error(`no '${name}' — have ${names(m).join(', ')}`);
  return found;
};
const variableOf = (m: FigmaModel, collection: string, name: string) => {
  const found = collectionOf(m, collection).variables.find(
    (v) => v.name === name,
  );
  if (!found) throw new Error(`no '${collection}' variable '${name}'`);
  return found;
};

test('one composition: the copies collections are named after the modifier alone', async () => {
  const m = await model(collection(), ['a']);
  expect(names(m)).toContain('sub-theme');
  expect(names(m)).toContain('version');
  expect(names(m).filter((n) => n.includes('/'))).toEqual([]);
  // The set variables alias the bare names.
  expect(variableOf(m, 'theme', 'surface').alias).toEqual({
    default: { collection: 'sub-theme', name: 'surface' },
  });
  expect(variableOf(m, 'core', 'brand').alias).toEqual({
    default: { collection: 'version', name: 'core/brand' },
  });
});

test('the composition is still said: modeSources and source.compositions', async () => {
  const m = await model(collection(), ['a']);
  expect(m.source.compositions).toEqual(['a']);
  for (const name of ['sub-theme', 'version']) {
    const sources = Object.values(collectionOf(m, name).modeSources ?? {});
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.every((s) => s.composition === 'a')).toBe(true);
  }
});

test('`compositions: [a]` names them as `composition: a` does', async () => {
  const single = await model(collection(), ['a']);
  const listed = await model(collection(), ['a'], { listed: true });
  expect(names(listed)).toEqual(names(single));
});

test('several compositions keep the suffix', async () => {
  const m = await model(collection(), ['a', 'b']);
  expect(names(m)).toEqual(
    expect.arrayContaining([
      'sub-theme/a',
      'sub-theme/b',
      'version/a',
      'version/b',
    ]),
  );
  expect(names(m)).not.toContain('sub-theme');
  expect(names(m)).not.toContain('version');
});

test('a name a modifier’s own collection holds is taken: the copies keep the suffix, said', async () => {
  // `version` isn't behind the set and its v2 file overrides `accent`: it owns a `version`
  // collection, so the entries can't share the name.
  const m = await model(collection({ v2File: true }), ['a']);
  expect(collectionOf(m, 'version').variables.map((v) => v.name)).toEqual([
    'accent',
  ]);
  expect(variableOf(m, 'version/a', 'core/brand').hiddenFromPublishing).toBe(
    true,
  );
  expect(m.source.notices).toContain(
    "collection 'version' is taken — copies stay in 'version/a'",
  );
  // The behind-set copies don't collide, and drop the suffix.
  expect(names(m)).toContain('sub-theme');
});

test('a name a set holds is taken too', async () => {
  const m = await model(collection({ subThemeSet: true }), ['a']);
  expect(collectionOf(m, 'sub-theme').variables.map((v) => v.name)).toEqual([
    'extra',
  ]);
  expect(variableOf(m, 'theme', 'surface').alias).toEqual({
    default: { collection: 'sub-theme/a', name: 'surface' },
  });
  expect(m.source.notices).toContain(
    "collection 'sub-theme' is taken — copies stay in 'sub-theme/a'",
  );
});
