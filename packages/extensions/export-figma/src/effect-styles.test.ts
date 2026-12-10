import {
  createDocument,
  type DtcgNode,
  type ExporterInput,
  resolveExporterInput,
} from '@vertekum/core';
import { expect, test } from 'vitest';
import { figmaExporter } from './figma';
import { bindable, type FigmaModel, type FigmaStyle } from './model';

/**
 * A shadow lands as an effect style in the form a design tool applies: every layer indexed,
 * colours in sRGB like a COLOR variable, lengths as px strings like a FLOAT variable, and members
 * authored as references to a variable bound to it — as text styles are.
 */
const oklch = (l: number, c: number, h: number, alpha = 1) => ({
  colorSpace: 'oklch',
  components: [l, c, h],
  alpha,
});
const color = (hue: number) => ({
  $type: 'color',
  $value: oklch(0.6, 0.1, hue),
});
const dim = (value: number, unit: string) => ({ value, unit });
const layer = (overrides: Record<string, unknown> = {}) => ({
  color: oklch(0.2, 0.02, 260, 0.25),
  offsetX: dim(0, 'px'),
  offsetY: dim(0.25, 'rem'),
  blur: dim(8, 'px'),
  spread: dim(0, 'px'),
  ...overrides,
});
const shadow = (value: unknown) => ({ $type: 'shadow', $value: value });

function collection() {
  const brand = (name: string) => ({
    version: '2025.10',
    name,
    sets: {
      core: { sources: [{ $ref: `${name}/core.json` }] },
      theme: { sources: [{ $ref: 'theme.json' }] },
    },
    resolutionOrder: [{ $ref: '#/sets/core' }, { $ref: '#/sets/theme' }],
  });
  const files: Record<string, DtcgNode> = {
    'a/core.json': {
      brand: color(188),
      elevation: shadow(layer({ color: oklch(0.3, 0.05, 188, 0.3) })),
    },
    'b/core.json': {
      brand: color(30),
      elevation: shadow(layer({ color: oklch(0.3, 0.05, 30, 0.3) })),
    },
    'theme.json': {
      surface: color(200),
      space: { sm: { $type: 'dimension', $value: dim(0.5, 'rem') } },
      shadow: {
        one: shadow(layer({ color: oklch(0.6, 0.1, 200) })),
        two: shadow([layer(), layer({ offsetY: dim(4, 'px') })]),
        inner: shadow([layer({ inset: true }), layer({ inset: false })]),
        bound: shadow(layer({ color: '{brand}', offsetY: '{space.sm}' })),
        broken: shadow(layer({ color: '{missing.color}' })),
      },
      type: {
        rem: {
          $type: 'typography',
          $value: {
            fontFamily: 'Inter',
            fontSize: dim(1, 'rem'),
            fontWeight: 400,
            letterSpacing: dim(0.05, 'rem'),
            lineHeight: 1.5,
          },
        },
        em: {
          $type: 'typography',
          $value: {
            fontFamily: 'Inter',
            fontSize: dim(16, 'px'),
            fontWeight: 400,
            letterSpacing: dim(0.02, 'em'),
            lineHeight: 1.5,
          },
        },
        px: {
          $type: 'typography',
          $value: {
            fontFamily: 'Inter',
            fontSize: dim(16, 'px'),
            fontWeight: 400,
            letterSpacing: dim(0.5, 'px'),
            lineHeight: 1.5,
          },
        },
      },
    },
    'a.resolver.json': brand('a'),
    'b.resolver.json': brand('b'),
  };
  const document = createDocument();
  document.hydrate(files);
  return document;
}

async function model(compositions: string[]): Promise<FigmaModel> {
  const document = collection();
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
    target: 'figma',
    options: {},
    ...(compositions.length > 1 ? { compositions: resolved } : {}),
  };
  const [file] = await figmaExporter.transform(input);
  return JSON.parse(file?.content ?? '{}') as FigmaModel;
}

const styleOf = (m: FigmaModel, name: string): FigmaStyle => {
  const found = m.styles.find((s) => s.name === name);
  if (!found) {
    throw new Error(
      `no style '${name}' — have ${m.styles.map((s) => s.name).join(', ')}`,
    );
  }
  return found;
};
const props = (style: FigmaStyle) =>
  Object.fromEntries(style.properties.map((p) => [p.property, p.value]));
const variableValue = (m: FigmaModel, name: string) =>
  m.collections.flatMap((c) => c.variables).find((v) => v.name === name)
    ?.valuesByMode;

test('a one-layer shadow is indexed like any other', async () => {
  const m = await model(['a']);
  const style = styleOf(m, 'shadow/one');
  expect(style.kind).toBe('effect');
  expect(style.properties.map((p) => p.property)).toEqual([
    '0/color',
    '0/offsetX',
    '0/offsetY',
    '0/blur',
    '0/spread',
  ]);
});

test('a colour is sRGB {r,g,b,a}, exactly what the same colour gives as a COLOR variable', async () => {
  const m = await model(['a']);
  const colour = props(styleOf(m, 'shadow/one'))['0/color'];
  expect(colour).toEqual(variableValue(m, 'surface')?.default);
  expect(Object.keys(colour as object)).toEqual(['r', 'g', 'b', 'a']);
  // Alpha survives.
  expect((props(styleOf(m, 'shadow/two'))['0/color'] as { a: number }).a).toBe(
    0.25,
  );
});

test('lengths are px strings: rem and em × 16, like a FLOAT variable', async () => {
  const m = await model(['a']);
  expect(props(styleOf(m, 'shadow/two'))).toMatchObject({
    '0/offsetX': '0px',
    '0/offsetY': '4px',
    '0/blur': '8px',
    '0/spread': '0px',
    '1/offsetY': '4px',
  });
});

test('`inset` is present only when the layer is inset', async () => {
  const m = await model(['a']);
  const p = props(styleOf(m, 'shadow/inner'));
  expect(p['0/inset']).toBe(true);
  expect('1/inset' in p).toBe(false);
  expect('0/inset' in props(styleOf(m, 'shadow/one'))).toBe(false);
});

test('a member authored as a reference to a variable is bound to it; a literal is not', async () => {
  const m = await model(['a']);
  const style = styleOf(m, 'shadow/bound');
  const colour = style.properties.find((p) => p.property === '0/color');
  const offset = style.properties.find((p) => p.property === '0/offsetY');
  expect(colour).toMatchObject({ variable: 'brand', collection: 'core' });
  expect(colour?.value).toEqual(variableValue(m, 'brand')?.default);
  expect(offset).toMatchObject({
    value: '8px',
    variable: 'space/sm',
    collection: 'theme',
  });
  const blur = style.properties.find((p) => p.property === '0/blur');
  expect(blur?.variable).toBeUndefined();
  expect(blur?.collection).toBeUndefined();
});

test('merged: a shadow that differs only through a bound colour stays one shared style', async () => {
  const m = await model(['a', 'b']);
  const names = m.styles.map((s) => s.name);
  expect(names).toContain('shadow/bound');
  expect(names).not.toContain('a/shadow/bound');
  // A literal difference still splits it per composition.
  expect(names).toEqual(expect.arrayContaining(['a/elevation', 'b/elevation']));
  expect(names).not.toContain('elevation');
});

test('a colour with no sRGB form leaves the style out, with a notice', async () => {
  const m = await model(['a']);
  expect(m.styles.map((s) => s.name)).not.toContain('shadow/broken');
  expect(m.source.notices).toContain(
    "style 'shadow/broken' layer 0: the colour has no sRGB form",
  );
});

test('effect bindings check the type: color binds COLOR, lengths FLOAT, inset never', () => {
  expect(bindable('0/color', 'COLOR', {})).toBe(true);
  expect(bindable('0/color', 'FLOAT', {})).toBe(false);
  expect(bindable('1/blur', 'FLOAT', '8px')).toBe(true);
  expect(bindable('0/offsetX', 'STRING', '8px')).toBe(false);
  expect(bindable('0/inset', 'BOOLEAN', true)).toBe(false);
});

test('text-style lengths are px too: rem × 16; a px style is unchanged', async () => {
  const m = await model(['a']);
  expect(props(styleOf(m, 'type/rem'))).toMatchObject({
    'font-size': '16px',
    'letter-spacing': '0.8px',
  });
  expect(props(styleOf(m, 'type/px'))).toMatchObject({
    'font-size': '16px',
    'letter-spacing': '0.5px',
  });
});

test('an em letter spacing stays em: it is a fraction of the font size, not of 16px', async () => {
  const m = await model(['a']);
  expect(props(styleOf(m, 'type/em'))['letter-spacing']).toBe('0.02em');
});
