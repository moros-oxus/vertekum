import {
  createDocument,
  type DtcgNode,
  type ExporterInput,
  resolveExporterInput,
} from '@vertekum/core';
import { expect, test } from 'vitest';
import { figmaExporter } from './figma';
import type { FigmaCollection, FigmaModel, FigmaVariable } from './model';
import MODEL_SCHEMA from './model.schema.json';

/**
 * `behind-set`: a modifier's overrides stay behind the set's variable. Two brands share one
 * `theme` file; each has a sub-theme (the override pattern: `standard` loads nothing) that
 * overrides different theme paths. Built from real parsed files, as `build` does.
 */
const color = (hue: number) => ({
  $type: 'color',
  $value: { colorSpace: 'oklch', components: [0.6, 0.1, hue], alpha: 1 },
});

interface Options {
  /** brand-a also gets a `version` modifier (v1 empty, v2 overriding the heading family). */
  version?: boolean;
  edit?: (files: Record<string, DtcgNode>) => void;
}

function collection({ version = false, edit }: Options = {}) {
  const brand = (name: string, subThemes: Record<string, unknown[]>) => ({
    version: '2025.10',
    sets: {
      core: { sources: [{ $ref: 'core.json' }] },
      palette: { sources: [{ $ref: `${name}/light.json` }] },
      theme: { sources: [{ $ref: 'theme.json' }] },
    },
    modifiers: {
      scheme: {
        default: 'light',
        contexts: { light: [], dark: [{ $ref: `${name}/dark.json` }] },
      },
      'sub-theme': {
        default: 'standard',
        contexts: { standard: [], ...subThemes },
      },
      ...(version && name === 'brand-a'
        ? {
            version: {
              default: 'v1',
              contexts: { v1: [], v2: [{ $ref: 'brand-a/v2.json' }] },
            },
          }
        : {}),
    },
    resolutionOrder: [
      { $ref: '#/sets/core' },
      { $ref: '#/sets/palette' },
      { $ref: '#/modifiers/scheme' },
      { $ref: '#/sets/theme' },
      { $ref: '#/modifiers/sub-theme' },
      ...(version && name === 'brand-a'
        ? [{ $ref: '#/modifiers/version' }]
        : []),
    ],
  });
  const files: Record<string, DtcgNode> = {
    'core.json': {
      space: { gap: { $type: 'dimension', $value: { value: 8, unit: 'px' } } },
      font: {
        sans: { $type: 'fontFamily', $value: ['Inter', 'sans-serif'] },
        serif: { $type: 'fontFamily', $value: ['Lora', 'serif'] },
      },
    },
    'brand-a/light.json': { mist: color(200) },
    'brand-a/dark.json': { mist: color(210) },
    'brand-b/light.json': { mist: color(200) },
    'brand-b/dark.json': { mist: color(220) },
    'theme.json': {
      surface: { $type: 'color', $value: '{mist}' },
      accent: color(30),
      leading: { $type: 'number', $value: 1.5 },
      heading: {
        family: { $type: 'fontFamily', $value: '{font.sans}' },
        weight: { $type: 'fontWeight', $value: 700 },
      },
      title: {
        $type: 'typography',
        $value: {
          fontFamily: '{heading.family}',
          fontSize: '{space.gap}',
          fontWeight: '{heading.weight}',
          lineHeight: '{leading}',
        },
      },
    },
    'brand-a/promo.json': {
      surface: color(10),
      heading: { family: { $type: 'fontFamily', $value: '{font.serif}' } },
    },
    'brand-b/editorial.json': {
      accent: color(60),
      heading: { weight: { $type: 'fontWeight', $value: 400 } },
    },
    'brand-a/v2.json': {
      heading: { family: { $type: 'fontFamily', $value: ['Merriweather'] } },
    },
    'brand-a.resolver.json': brand('brand-a', {
      promo: [{ $ref: 'brand-a/promo.json' }],
    }),
    'brand-b.resolver.json': brand('brand-b', {
      editorial: [{ $ref: 'brand-b/editorial.json' }],
    }),
  };
  edit?.(files);
  const document = createDocument();
  document.hydrate(files);
  return document;
}

const BEHIND = { modifiers: { 'sub-theme': { overrides: 'behind-set' } } };
const BOTH = {
  modifiers: {
    'sub-theme': { overrides: 'behind-set' },
    version: { overrides: 'behind-set' },
  },
};

async function model(
  document: ReturnType<typeof createDocument>,
  options?: object,
  compositions = ['brand-a', 'brand-b'],
): Promise<FigmaModel> {
  const tokens = document.getAllTokens();
  const resolved = compositions.map((name) => {
    const resolver = document.getResolvers().get(name);
    if (!resolver) throw new Error(`no ${name}`);
    const { base, variants } = resolveExporterInput(resolver, tokens);
    return { name, base, variants, resolver };
  });
  const [first] = resolved;
  const input: ExporterInput = {
    base: first?.base ?? [],
    variants: first?.variants ?? [],
    resolver: first?.resolver as ExporterInput['resolver'],
    tokens,
    target: 'figma',
    options,
    ...(compositions.length > 1 ? { compositions: resolved } : {}),
  };
  const [file] = await figmaExporter.transform(input);
  return JSON.parse(file?.content ?? '{}') as FigmaModel;
}

const collectionOf = (m: FigmaModel, name: string): FigmaCollection => {
  const found = m.collections.find((c) => c.name === name);
  if (!found) throw new Error(`no collection '${name}'`);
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
const names = (c: FigmaCollection) => c.variables.map((v) => v.name).sort();

test('the set keeps the variable; an overriding brand’s mode aliases its copy', async () => {
  const m = await model(collection(), BEHIND);
  const theme = collectionOf(m, 'theme');
  expect(names(theme)).toEqual([
    'accent',
    'heading/family',
    'heading/weight',
    'leading',
    'surface',
  ]);
  expect(theme.modes).toEqual(['brand-a', 'brand-b']);
  // brand-a's promo overrides surface; brand-b's sub-theme doesn't, so its mode is its own.
  expect(variableOf(m, 'theme', 'surface').alias).toEqual({
    'brand-a': { collection: 'sub-theme/brand-a', name: 'surface' },
    'brand-b': { collection: 'scheme', name: 'mist' },
  });
  expect(variableOf(m, 'theme', 'accent').alias).toEqual({
    'brand-b': { collection: 'sub-theme/brand-b', name: 'accent' },
  });
});

test('one hidden collection per brand, holding only what that brand overrides', async () => {
  const m = await model(collection(), BEHIND);
  expect(m.collections.map((c) => c.name)).not.toContain('sub-theme');
  const a = collectionOf(m, 'sub-theme/brand-a');
  expect(a.modes).toEqual(['standard', 'promo']);
  expect(names(a)).toEqual(['heading/family', 'surface']);
  expect(a.modeSources).toEqual({
    standard: { composition: 'brand-a', context: 'standard' },
    promo: { composition: 'brand-a', context: 'promo' },
  });
  const b = collectionOf(m, 'sub-theme/brand-b');
  expect(b.modes).toEqual(['standard', 'editorial']);
  expect(names(b)).toEqual(['accent', 'heading/weight']);
  expect(m.source.notices.join('\n')).not.toMatch(/comes only from/);
});

test('a context that doesn’t override a path holds the set’s value — never an alias to the set variable', async () => {
  const m = await model(collection(), BEHIND);
  const surface = variableOf(m, 'sub-theme/brand-a', 'surface');
  // standard: the set's value, a reference — so an alias to its target.
  expect(surface.alias).toEqual({
    standard: { collection: 'scheme', name: 'mist' },
  });
  // promo: its own literal.
  expect(surface.valuesByMode.promo).toBeDefined();
  const accent = variableOf(m, 'sub-theme/brand-b', 'accent');
  expect(accent.alias).toBeUndefined();
  expect(accent.valuesByMode.standard).toEqual(
    variableOf(m, 'theme', 'accent').valuesByMode['brand-a'],
  );
  for (const c of m.collections) {
    for (const v of c.variables) {
      for (const ref of Object.values(v.alias ?? {})) {
        if (c.name.startsWith('sub-theme/'))
          expect(ref.collection).not.toBe('theme');
      }
    }
  }
});

test('two behind-set modifiers chain: theme → version → sub-theme → the set’s value', async () => {
  const m = await model(collection({ version: true }), BOTH);
  expect(variableOf(m, 'theme', 'heading/family').alias?.['brand-a']).toEqual({
    collection: 'version/brand-a',
    name: 'heading/family',
  });
  const version = variableOf(m, 'version/brand-a', 'heading/family');
  // v1 overrides nothing: it falls through to the sub-theme's choice.
  expect(version.alias).toEqual({
    v1: { collection: 'sub-theme/brand-a', name: 'heading/family' },
  });
  expect(version.valuesByMode.v2).toBe('Merriweather');
  const sub = variableOf(m, 'sub-theme/brand-a', 'heading/family');
  expect(sub.alias).toEqual({
    standard: { collection: 'core', name: 'font/sans' },
    promo: { collection: 'core', name: 'font/serif' },
  });
  // brand-b has no version modifier: its mode still aliases its sub-theme only where overridden.
  expect(collectionOf(m, 'version/brand-a').modes).toEqual(['v1', 'v2']);
  expect(m.collections.map((c) => c.name)).not.toContain('version/brand-b');
});

test('every copy is hidden from publishing, and nothing else is', async () => {
  const m = await model(collection({ version: true }), BOTH);
  for (const c of m.collections) {
    const copy =
      c.name.startsWith('sub-theme/') || c.name.startsWith('version/');
    for (const v of c.variables) {
      expect(v.hiddenFromPublishing, `${c.name}/${v.name}`).toBe(
        copy ? true : undefined,
      );
    }
  }
});

test('a style binds the set’s variables and is emitted once — an override never splits it', async () => {
  const m = await model(collection(), BEHIND);
  expect(m.styles.map((s) => s.name)).toEqual(['title']);
  const [title] = m.styles;
  const member = (property: string) =>
    title?.properties.find((p) => p.property === property);
  expect(member('font-family')).toMatchObject({
    variable: 'heading/family',
    collection: 'theme',
  });
  expect(member('font-weight')).toMatchObject({
    variable: 'heading/weight',
    collection: 'theme',
  });
  expect(m.source.notices.join('\n')).not.toMatch(/differs between/);
});

test('adding an override changes no set variable’s name or collection', async () => {
  const shape = (m: FigmaModel) =>
    m.collections
      .filter((c) => !c.name.includes('/'))
      .map((c) => ({ name: c.name, variables: names(c) }));
  const before = await model(collection(), BEHIND);
  const after = await model(
    collection({
      edit: (files) => {
        (files['brand-b/editorial.json'] as Record<string, unknown>).surface =
          color(90);
      },
    }),
    BEHIND,
  );
  expect(shape(after)).toEqual(shape(before));
  expect(names(collectionOf(after, 'sub-theme/brand-b'))).toEqual([
    'accent',
    'heading/weight',
    'surface',
  ]);
  expect(variableOf(after, 'theme', 'surface').alias?.['brand-b']).toEqual({
    collection: 'sub-theme/brand-b',
    name: 'surface',
  });
});

test('a shared set whose brands alias different copies gets a mode per composition', async () => {
  // Without the option the theme file is shared and so is the collection.
  const plain = await model(collection());
  expect(collectionOf(plain, 'theme').modes).toEqual(['default']);
  const m = await model(collection(), BEHIND);
  expect(collectionOf(m, 'theme').modes).toEqual(['brand-a', 'brand-b']);
});

test('a path a plain modifier also overrides stays under it, and says so', async () => {
  const m = await model(
    collection({
      edit: (files) => {
        (files['brand-a/dark.json'] as Record<string, unknown>).surface =
          color(5);
      },
    }),
    BEHIND,
  );
  expect(names(collectionOf(m, 'scheme'))).toContain('surface');
  expect(names(collectionOf(m, 'theme'))).not.toContain('surface');
  expect(m.source.notices.join('\n')).toMatch(
    /'surface' is overridden by 'scheme' and by 'sub-theme' \(behind the set\)/,
  );
});

test('without the option nothing moves behind the set', async () => {
  const m = await model(collection());
  expect(names(collectionOf(m, 'sub-theme'))).toEqual([
    'accent',
    'heading/family',
    'heading/weight',
    'surface',
  ]);
  expect(
    m.collections.flatMap((c) =>
      c.variables.filter((v) => v.hiddenFromPublishing),
    ),
  ).toEqual([]);
});

test('a translated line height a sub-theme overrides holds px per context in its copy', async () => {
  const m = await model(
    collection({
      edit: (files) => {
        (files['brand-a/promo.json'] as Record<string, unknown>).leading = {
          $type: 'number',
          $value: 2,
        };
      },
    }),
    BEHIND,
  );
  const copy = variableOf(m, 'sub-theme/brand-a', 'leading');
  expect(copy.valuesByMode).toEqual({ standard: 12, promo: 16 }); // 8px × 1.5, 8px × 2
  expect(copy.alias).toBeUndefined();
  expect(variableOf(m, 'theme', 'leading').alias?.['brand-a']).toEqual({
    collection: 'sub-theme/brand-a',
    name: 'leading',
  });
  expect(
    m.styles[0]?.properties.find((p) => p.property === 'line-height'),
  ).toEqual({
    property: 'line-height',
    value: '12px',
    variable: 'leading',
    collection: 'theme',
  });
});

test('an option naming a modifier no composition declares is a notice', async () => {
  const m = await model(collection(), {
    modifiers: { mood: { overrides: 'behind-set' } },
  });
  expect(m.source.notices).toContain(
    "options.modifiers names 'mood', which no composition declares — ignored",
  );
});

test('a behind-set model is a valid draft.07 model, and draft.06 is not', async () => {
  const m = await model(collection({ version: true }), BOTH);
  expect(m.version).toBe('draft.07');
  const AjvModule = await import('ajv/dist/2020.js');
  const Ajv = (AjvModule.default ?? AjvModule) as unknown as new (
    options: object,
  ) => {
    compile(schema: object): ((data: unknown) => boolean) & {
      errors?: unknown;
    };
  };
  const validate = new Ajv({ strict: false }).compile(MODEL_SCHEMA);
  expect(validate(m), JSON.stringify(validate.errors)).toBe(true);
  expect(validate({ ...m, version: 'draft.06' })).toBe(false);
});
