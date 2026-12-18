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
 * `compositions: { behind: 'brand' }`: in a merged model, what differs between compositions sits
 * behind ONE hidden collection with a mode per composition, so a designer sets the brand once.
 * Every other collection keeps its names and only its own modes. Two brands share the `theme`
 * file; each has its own palette, a dark scheme, a sub-theme behind the set; brand-a also has a
 * version. brand-a's scheme has a colour (`glow`) brand-b lacks.
 */
const color = (hue: number) => ({
  $type: 'color',
  $value: { colorSpace: 'oklch', components: [0.6, 0.1, hue], alpha: 1 },
});

function collection(edit?: (files: Record<string, DtcgNode>) => void) {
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
      ...(name === 'brand-a'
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
      ...(name === 'brand-a' ? [{ $ref: '#/modifiers/version' }] : []),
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
    // The same mist in both brands' light palettes — but from two files.
    'brand-a/light.json': { mist: color(200), glow: color(90) },
    'brand-a/dark.json': { mist: color(210), glow: color(95) },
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

const COPIES = {
  'sub-theme': { overrides: 'behind-set' },
  version: { overrides: 'behind-set' },
};
const BEHIND = { compositions: { behind: 'brand' }, modifiers: COPIES };
const TODAY = { modifiers: COPIES };

async function model(
  options: object,
  compositions = ['brand-a', 'brand-b'],
  document = collection(),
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
const names = (c: FigmaCollection) => c.variables.map((v) => v.name).sort();

test('every collection keeps its names and only its own modes; the brand is set once', async () => {
  const today = await model(TODAY);
  const m = await model(BEHIND);
  for (const name of ['scheme', 'theme']) {
    expect(names(collectionOf(m, name))).toEqual(
      names(collectionOf(today, name)),
    );
    expect(collectionOf(m, name).modeSources).toBeUndefined();
  }
  expect(collectionOf(m, 'theme').modes).toEqual(['default']);
  expect(collectionOf(m, 'scheme').modes).toEqual(['light', 'dark']);

  const brand = collectionOf(m, 'brand');
  expect(brand.modes).toEqual(['brand-a', 'brand-b']);
  expect(brand.modeSources).toEqual({
    'brand-a': { composition: 'brand-a' },
    'brand-b': { composition: 'brand-b' },
  });
  expect(brand.variables.every((v) => v.hiddenFromPublishing)).toBe(true);
});

test('a value from the same place stays direct; one from different places aliases an entry', async () => {
  const m = await model(BEHIND);
  // `leading` comes from theme.json for both brands (in px: the title binds it as a line height).
  const leading = variableOf(m, 'theme', 'leading');
  expect(leading.alias).toBeUndefined();
  expect(Object.keys(leading.valuesByMode)).toEqual(['default']);
  expect(leading.sources).toEqual({ default: 'theme' });

  // `accent`: brand-a's is theme.json's, brand-b's aliases its sub-theme copy.
  expect(variableOf(m, 'theme', 'accent').alias).toEqual({
    default: { collection: 'brand', name: 'theme/accent' },
  });
  const entry = variableOf(m, 'brand', 'theme/accent');
  expect(entry.alias).toEqual({
    'brand-b': { collection: 'sub-theme/brand-b', name: 'accent' },
  });
  expect(Object.keys(entry.valuesByMode).sort()).toEqual([
    'brand-a',
    'brand-b',
  ]);
  expect(entry.sources).toEqual({ 'brand-a': 'theme', 'brand-b': 'theme' });

  // A modifier's collection: the entry is named with its context.
  expect(variableOf(m, 'scheme', 'mist').alias).toEqual({
    light: { collection: 'brand', name: 'scheme/light/mist' },
    dark: { collection: 'brand', name: 'scheme/dark/mist' },
  });
});

test('the rule is structural: the same value from two files still goes through an entry', async () => {
  const m = await model(BEHIND);
  // Both light mists are oklch(0.6 0.1 200), one in each brand's palette file.
  const entry = variableOf(m, 'brand', 'scheme/light/mist');
  expect(entry.valuesByMode['brand-a']).toEqual(entry.valuesByMode['brand-b']);
  expect(entry.sources).toEqual({
    'brand-a': 'brand-a/light',
    'brand-b': 'brand-b/light',
  });
});

test('a brand without the value: NOT_AVAILABLE in the entry only, with the notice', async () => {
  const m = await model(BEHIND);
  expect(variableOf(m, 'scheme', 'glow').alias).toEqual({
    light: { collection: 'brand', name: 'scheme/light/glow' },
    dark: { collection: 'brand', name: 'scheme/dark/glow' },
  });
  expect(variableOf(m, 'brand', 'scheme/dark/glow').alias).toEqual({
    'brand-b': { collection: 'NOT_AVAILABLE', name: 'NOT_AVAILABLE/COLOR' },
  });
  expect(
    Object.keys(variableOf(m, 'brand', 'scheme/dark/glow').valuesByMode),
  ).toEqual(['brand-a']);
  const visible = m.collections.filter(
    (c) => c.name !== 'brand' && c.name !== 'NOT_AVAILABLE',
  );
  for (const c of visible) {
    for (const v of c.variables) {
      for (const target of Object.values(v.alias ?? {})) {
        expect(target.collection).not.toBe('NOT_AVAILABLE');
      }
    }
  }
  expect(m.source.notices.some((n) => /NOT_AVAILABLE \(glow\)/.test(n))).toBe(
    true,
  );
});

test('copies, shared collections and styles are as without the option', async () => {
  const today = await model(TODAY);
  const m = await model(BEHIND);
  for (const name of ['core', 'sub-theme/brand-a', 'sub-theme/brand-b']) {
    expect(collectionOf(m, name)).toEqual(collectionOf(today, name));
  }
  expect(collectionOf(m, 'version/brand-a')).toEqual(
    collectionOf(today, 'version/brand-a'),
  );
  expect(m.styles).toEqual(today.styles);
  // The copies are reached through entries.
  expect(variableOf(m, 'brand', 'theme/heading/family').alias).toMatchObject({
    'brand-a': { collection: 'version/brand-a' },
  });
});

/**
 * Resolves a model's variables the way a design tool does: each collection at the mode the frame
 * picks (else its first), following aliases across collections.
 */
function resolver(m: FigmaModel, frame: Record<string, string>) {
  const index = new Map<string, { c: FigmaCollection; v: FigmaVariable }>();
  for (const c of m.collections) {
    for (const v of c.variables)
      index.set(`${c.name}\u0000${v.name}`, { c, v });
  }
  const resolve = (collection: string, name: string, depth = 0): unknown => {
    const hit = index.get(`${collection}\u0000${name}`);
    if (!hit) return `MISSING ${collection}:${name}`;
    if (depth > 20) return 'CYCLE';
    const mode = frame[collection] ?? hit.c.modes[0] ?? '';
    const alias = hit.v.alias?.[mode];
    if (alias) return resolve(alias.collection, alias.name, depth + 1);
    return hit.v.valuesByMode[mode] ?? `NOVALUE ${collection}:${name}@${mode}`;
  };
  return resolve;
}

test('every variable resolves as without the option, in every brand × scheme × sub-theme × version', async () => {
  const today = await model(TODAY);
  const m = await model(BEHIND);
  const subThemes: Record<string, string[]> = {
    'brand-a': ['standard', 'promo'],
    'brand-b': ['standard', 'editorial'],
  };
  const versions: Record<string, string[]> = {
    'brand-a': ['v1', 'v2'],
    'brand-b': ['v1'],
  };
  let checked = 0;
  for (const brand of ['brand-a', 'brand-b']) {
    for (const scheme of ['light', 'dark']) {
      for (const sub of subThemes[brand] ?? []) {
        for (const version of versions[brand] ?? []) {
          const contexts: Record<string, string> = {
            scheme,
            'sub-theme': sub,
            version,
          };
          // Today: every merged collection at this brand's mode for the context.
          const before: Record<string, string> = {};
          for (const c of today.collections) {
            const mode = Object.entries(c.modeSources ?? {}).find(
              ([, s]) =>
                s.composition === brand &&
                (s.context === undefined ||
                  s.context === contexts[c.name.split('/')[0] ?? '']),
            )?.[0];
            if (mode) before[c.name] = mode;
          }
          // Behind: the brand once, every other collection at its own context.
          const after: Record<string, string> = { brand };
          for (const c of m.collections) {
            const ctx = contexts[c.name.split('/')[0] ?? ''];
            if (ctx && c.modes.includes(ctx)) after[c.name] = ctx;
          }
          const a = resolver(today, before);
          const b = resolver(m, after);
          for (const c of today.collections) {
            if (c.name.includes('/') || c.name === 'NOT_AVAILABLE') continue;
            for (const v of c.variables) {
              if (v.hiddenFromPublishing) continue;
              const x = a(c.name, v.name);
              if (typeof x === 'string' && /^NOVALUE/.test(x)) continue;
              expect([
                brand,
                scheme,
                sub,
                version,
                c.name,
                v.name,
                b(c.name, v.name),
              ]).toEqual([brand, scheme, sub, version, c.name, v.name, x]);
              checked++;
            }
          }
        }
      }
    }
  }
  expect(checked).toBeGreaterThan(50);
});

test('one composition: the option is ignored, with a notice', async () => {
  const m = await model(BEHIND, ['brand-a']);
  expect(m.collections.map((c) => c.name)).not.toContain('brand');
  expect(m.source.notices).toContain(
    'options.compositions.behind applies to a model of several compositions — ignored',
  );
});

test('a taken name: merged as without the option, with a notice', async () => {
  const document = collection((files) => {
    for (const name of ['brand-a', 'brand-b']) {
      const resolver = files[`${name}.resolver.json`] as {
        sets: Record<string, unknown>;
        resolutionOrder: unknown[];
      };
      resolver.sets.brand = { sources: [{ $ref: 'extra.json' }] };
      resolver.resolutionOrder.unshift({ $ref: '#/sets/brand' });
    }
    files['extra.json'] = { extra: color(5) };
  });
  const m = await model(BEHIND, ['brand-a', 'brand-b'], document);
  expect(collectionOf(m, 'theme').modes).toEqual(['brand-a', 'brand-b']);
  expect(m.source.notices).toContain(
    "options.compositions.behind names 'brand', which a collection already has — merged with a mode per composition",
  );
});

test('without the option, the merged model is as before', async () => {
  const m = await model(TODAY);
  expect(collectionOf(m, 'theme').modes).toEqual(['brand-a', 'brand-b']);
  expect(m.collections.map((c) => c.name)).not.toContain('brand');
});

test('with scope rules: the visible names are matched; entries, copies and sentinels are in no picker', async () => {
  const m = await model({
    ...BEHIND,
    scopes: [
      { match: 'surface', collection: 'theme', scopes: ['FRAME_FILL'] },
      {
        match: 'heading/*',
        collection: 'theme',
        type: 'STRING',
        scopes: ['FONT_FAMILY'],
      },
    ],
  });
  expect(variableOf(m, 'theme', 'surface').scopes).toEqual(['FRAME_FILL']);
  expect(variableOf(m, 'theme', 'heading/family').scopes).toEqual([
    'FONT_FAMILY',
  ]);
  expect(variableOf(m, 'theme', 'accent').scopes).toEqual([]);
  for (const name of [
    'brand',
    'sub-theme/brand-a',
    'version/brand-a',
    'NOT_AVAILABLE',
  ]) {
    for (const v of collectionOf(m, name).variables)
      expect(v.scopes).toEqual([]);
  }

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
});
