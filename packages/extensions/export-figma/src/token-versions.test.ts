import {
  createDocument,
  type DtcgNode,
  type ExporterInput,
  resolveExporterInput,
  VERSION_EXTENSION,
} from '@vertekum/core';
import { expect, test } from 'vitest';
import { figmaExporter } from './figma';
import type { FigmaCollection, FigmaModel, FigmaVariable } from './model';
import MODEL_SCHEMA from './model.schema.json';

/**
 * Token versions (a version's value stored in the token) in Figma: every variable keeps its name
 * and collection; a mode whose value comes from a versioned token aliases that token's entry in
 * the hidden `version/<composition>` collection, which holds its value in each version.
 *
 * brand-a declares `version` (v1, v2 — empty contexts); brand-b doesn't. Shared `theme.json`.
 */
const oklch = (hue: number) => ({
  colorSpace: 'oklch',
  components: [0.6, 0.1, hue],
  alpha: 1,
});
const color = (hue: number, v2?: unknown) => ({
  $type: 'color',
  $value: oklch(hue),
  ...(v2 !== undefined ? { $extensions: { [VERSION_EXTENSION]: { v2 } } } : {}),
});

function collection(options: { v2File?: boolean } = {}) {
  const brand = (name: string, versioned: boolean) => ({
    version: '2025.10',
    name,
    sets: {
      colors: { sources: [{ $ref: `${name}/colors.json` }] },
      theme: { sources: [{ $ref: 'theme.json' }] },
    },
    modifiers: {
      scheme: {
        default: 'light',
        contexts: {
          light: [{ $ref: `${name}/light.json` }],
          dark: [{ $ref: `${name}/dark.json` }],
        },
      },
      ...(versioned
        ? {
            version: {
              default: 'v1',
              contexts: {
                v1: [],
                v2: options.v2File ? [{ $ref: `${name}/v2.json` }] : [],
              },
            },
          }
        : {}),
    },
    resolutionOrder: [
      { $ref: '#/sets/colors' },
      { $ref: '#/modifiers/scheme' },
      { $ref: '#/sets/theme' },
      ...(versioned ? [{ $ref: '#/modifiers/version' }] : []),
    ],
  });
  const files: Record<string, DtcgNode> = {
    'brand-a/colors.json': { color: { brand: color(188, oklch(300)) } },
    'brand-b/colors.json': { color: { brand: color(30) } },
    'brand-a/light.json': { tint: color(100) },
    'brand-a/dark.json': { tint: color(200, oklch(250)) },
    'brand-b/light.json': { tint: color(110) },
    'brand-b/dark.json': { tint: color(210) },
    'theme.json': {
      accent: { $type: 'color', $value: '{color.brand}' },
      text: color(10, '{color.brand}'),
    },
    'brand-a.resolver.json': brand('brand-a', true),
    'brand-b.resolver.json': brand('brand-b', false),
  };
  if (options.v2File) {
    files['brand-a/v2.json'] = { accent: color(330) };
  }
  const document = createDocument();
  document.hydrate(files);
  return document;
}

async function model(
  document: ReturnType<typeof createDocument>,
  compositions: string[],
  options: unknown = {},
): Promise<FigmaModel> {
  const tokens = document.getAllTokens();
  const resolved = compositions.map((name) => {
    const resolver = document.getResolvers().get(name);
    if (!resolver) throw new Error(`no ${name}`);
    const input = resolveExporterInput(resolver, tokens, {
      tokensAt: document.getTokensAt,
    });
    return { name, ...input };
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
    ...(compositions.length > 1 ? { compositions: resolved } : {}),
  };
  const [file] = await figmaExporter.transform(input);
  return JSON.parse(file?.content ?? '{}') as FigmaModel;
}

const collectionOf = (m: FigmaModel, name: string): FigmaCollection => {
  const found = m.collections.find((c) => c.name === name);
  if (!found) {
    throw new Error(
      `no collection '${name}' — have ${m.collections.map((c) => c.name).join(', ')}`,
    );
  }
  return found;
};
const variableOf = (
  m: FigmaModel,
  collection: string,
  name: string,
): FigmaVariable => {
  const found = collectionOf(m, collection).variables.find(
    (v) => v.name === name,
  );
  if (!found) throw new Error(`no '${collection}' variable '${name}'`);
  return found;
};
const hue = (value: unknown) => {
  const { r, g, b } = value as { r: number; g: number; b: number };
  return [r, g, b].map((n) => Math.round(n * 100) / 100).join(',');
};

test('a set variable keeps its name and collection, and aliases its version entry', async () => {
  const m = await model(collection(), ['brand-a']);
  expect(variableOf(m, 'colors', 'color/brand').alias).toEqual({
    default: { collection: 'version/brand-a', name: 'colors/color/brand' },
  });
  const entry = variableOf(m, 'version/brand-a', 'colors/color/brand');
  expect(collectionOf(m, 'version/brand-a').modes).toEqual(['v1', 'v2']);
  expect(entry.hiddenFromPublishing).toBe(true);
  expect(hue(entry.valuesByMode.v1)).not.toBe(hue(entry.valuesByMode.v2));
});

test('a scheme file’s versioned token gets its own entry, prefixed by its context', async () => {
  const m = await model(collection(), ['brand-a']);
  const tint = variableOf(m, 'scheme', 'tint');
  expect(tint.alias).toEqual({
    dark: { collection: 'version/brand-a', name: 'scheme/dark/tint' },
  });
  const entry = variableOf(m, 'version/brand-a', 'scheme/dark/tint');
  expect(hue(entry.valuesByMode.v1)).toBe(hue(tint.valuesByMode.dark));
  expect(hue(entry.valuesByMode.v2)).not.toBe(hue(entry.valuesByMode.v1));
});

test('an alias to a versioned token needs no entry: it follows its target', async () => {
  const m = await model(collection(), ['brand-a']);
  expect(variableOf(m, 'theme', 'accent').alias).toEqual({
    default: { collection: 'colors', name: 'color/brand' },
  });
  const names = collectionOf(m, 'version/brand-a').variables.map((v) => v.name);
  expect(names.sort()).toEqual([
    'colors/color/brand',
    'scheme/dark/tint',
    'theme/text',
  ]);
});

test('an entry whose v2 value is a reference aliases that variable in v2', async () => {
  const m = await model(collection(), ['brand-a']);
  const entry = variableOf(m, 'version/brand-a', 'theme/text');
  expect(entry.alias).toEqual({
    v2: { collection: 'colors', name: 'color/brand' },
  });
  expect(entry.valuesByMode.v1).toBeDefined();
});

test('merged: the versioned brand’s mode aliases its entry; the other brand’s holds its value', async () => {
  const m = await model(collection(), ['brand-a', 'brand-b']);
  const text = variableOf(m, 'theme', 'text');
  expect(text.alias?.['brand-a']).toEqual({
    collection: 'version/brand-a',
    name: 'theme/text',
  });
  expect(text.alias?.['brand-b']).toBeUndefined();
  expect(text.valuesByMode['brand-b']).toBeDefined();
  expect(
    m.source.notices.filter((n) => n.includes("modifier 'version'")),
  ).toEqual([]);
});

test('beside a file-based v2 context, both live in the one version collection', async () => {
  const m = await model(collection({ v2File: true }), ['brand-a'], {
    modifiers: { version: { overrides: 'behind-set' } },
  });
  const names = collectionOf(m, 'version/brand-a').variables.map((v) => v.name);
  expect(names).toContain('accent');
  expect(names).toContain('colors/color/brand');
  expect(variableOf(m, 'theme', 'accent').alias).toEqual({
    default: { collection: 'version/brand-a', name: 'accent' },
  });
});

test('without a version projection the model is unchanged — no entries', async () => {
  const document = collection();
  const resolver = document.getResolvers().get('brand-a');
  if (!resolver) throw new Error('no brand-a');
  const input = resolveExporterInput(resolver, document.getAllTokens());
  const [file] = await figmaExporter.transform({ ...input, target: 'figma' });
  const m = JSON.parse(file?.content ?? '{}') as FigmaModel;
  expect(m.collections.map((c) => c.name)).not.toContain('version/brand-a');
});

test('a versioned model is a valid draft.07 model', async () => {
  const AjvModule = await import('ajv/dist/2020.js');
  const Ajv = (AjvModule.default ?? AjvModule) as unknown as new (options: {
    strict: boolean;
  }) => {
    compile(
      schema: unknown,
    ): ((data: unknown) => boolean) & { errors?: unknown };
  };
  const validate = new Ajv({ strict: false }).compile(MODEL_SCHEMA);
  const m = await model(collection(), ['brand-a', 'brand-b']);
  expect(validate(m), JSON.stringify(validate.errors)).toBe(true);
});
