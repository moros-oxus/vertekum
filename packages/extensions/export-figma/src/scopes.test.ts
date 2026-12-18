import {
  createDocument,
  type DtcgNode,
  type ExporterInput,
  resolveExporterInput,
} from '@vertekum/core';
import { expect, test } from 'vitest';
import { figmaExporter } from './figma';
import type { FigmaModel, FigmaVariable } from './model';
import { matchesName } from './scopes';

/**
 * Scopes — which of the design tool's pickers offer a variable — from rules in the target's
 * options. Absent: not set (the tool's default, every picker). `[]`: no picker. A list: those.
 */
const color = (hue: number) => ({
  $type: 'color',
  $value: { colorSpace: 'oklch', components: [0.6, 0.1, hue], alpha: 1 },
});
const px = (value: number) => ({
  $type: 'dimension',
  $value: { value, unit: 'px' },
});

function collection() {
  const files: Record<string, DtcgNode> = {
    'core.json': {
      red: color(30),
      transparent: color(0),
      space: { sm: px(4) },
    },
    'theme.json': {
      color: {
        text: { body: { $type: 'color', $value: '{red}' } },
        background: { surface: color(200) },
        border: { subtle: color(210) },
      },
      space: { gap: { $type: 'dimension', $value: '{space.sm}' } },
      type: {
        body: {
          size: px(16),
          family: { $type: 'fontFamily', $value: ['Inter'] },
        },
      },
      hidden: { flag: { $type: 'string', $value: 'x' } },
    },
    'acme.resolver.json': {
      version: '2025.10',
      name: 'acme',
      sets: {
        core: { sources: [{ $ref: 'core.json' }] },
        theme: { sources: [{ $ref: 'theme.json' }] },
      },
      resolutionOrder: [{ $ref: '#/sets/core' }, { $ref: '#/sets/theme' }],
    },
  };
  const document = createDocument();
  document.hydrate(files);
  return document;
}

async function model(options: object): Promise<FigmaModel> {
  const document = collection();
  const tokens = document.getAllTokens();
  const resolver = document.getResolvers().get('acme');
  if (!resolver) throw new Error('no acme');
  const { base, variants } = resolveExporterInput(resolver, tokens);
  const input: ExporterInput = {
    base,
    variants,
    resolver,
    tokens,
    target: 'figma',
    options,
  };
  const [file] = await figmaExporter.transform(input);
  return JSON.parse(file?.content ?? '{}') as FigmaModel;
}

const variable = (m: FigmaModel, collection: string, name: string) => {
  const found = m.collections
    .find((c) => c.name === collection)
    ?.variables.find((v) => v.name === name);
  if (!found) throw new Error(`no ${collection}:${name}`);
  return found as FigmaVariable;
};

const RULES = [
  { match: 'color/text/**', scopes: ['TEXT_FILL'] },
  { match: 'color/background/**', scopes: ['FRAME_FILL', 'SHAPE_FILL'] },
  { match: 'color/**', scopes: ['STROKE_COLOR'] },
  { match: 'space/*', collection: 'theme', scopes: ['GAP'] },
  { match: 'type/**/size', scopes: ['FONT_SIZE'] },
  { match: 'type/**', type: 'STRING', scopes: ['FONT_FAMILY'] },
];

test('the pattern: `*` is one segment, `**` any number, including none', () => {
  expect(matchesName('color/text/**', 'color/text/body')).toBe(true);
  expect(matchesName('color/text/**', 'color/text')).toBe(true);
  expect(matchesName('color/text/**', 'color/textual')).toBe(false);
  expect(matchesName('space/*', 'space/gap')).toBe(true);
  expect(matchesName('space/*', 'space/gap/lg')).toBe(false);
  expect(matchesName('type/**/size', 'type/body/size')).toBe(true);
  expect(matchesName('type/**/size', 'type/size')).toBe(true);
  expect(matchesName('type/**/size', 'type/body/family')).toBe(false);
  expect(matchesName('color/*-bold', 'color/red-bold')).toBe(true);
  expect(matchesName('red', 'red')).toBe(true);
});

test('the first matching rule wins; collection and type narrow a rule', async () => {
  const m = await model({ scopes: RULES });
  expect(variable(m, 'theme', 'color/text/body').scopes).toEqual(['TEXT_FILL']);
  expect(variable(m, 'theme', 'color/background/surface').scopes).toEqual([
    'FRAME_FILL',
    'SHAPE_FILL',
  ]);
  expect(variable(m, 'theme', 'color/border/subtle').scopes).toEqual([
    'STROKE_COLOR',
  ]);
  expect(variable(m, 'theme', 'space/gap').scopes).toEqual(['GAP']);
  expect(variable(m, 'theme', 'type/body/size').scopes).toEqual(['FONT_SIZE']);
  expect(variable(m, 'theme', 'type/body/family').scopes).toEqual([
    'FONT_FAMILY',
  ]);
});

test('with rules, a variable no rule matches is in no picker', async () => {
  const m = await model({ scopes: RULES });
  // `space/*` names `theme`, so core's space/sm matches nothing.
  expect(variable(m, 'core', 'space/sm').scopes).toEqual([]);
  expect(variable(m, 'core', 'red').scopes).toEqual([]);
  expect(variable(m, 'theme', 'hidden/flag').scopes).toEqual([]);
});

test('without the option, no variable carries scopes', async () => {
  const m = await model({});
  for (const c of m.collections) {
    for (const v of c.variables) expect('scopes' in v).toBe(false);
  }
});

test('a scope that is not valid for the type is dropped, with a notice naming the rule', async () => {
  const m = await model({
    scopes: [
      { match: 'space/*', collection: 'theme', scopes: ['GAP', 'TEXT_FILL'] },
      { match: 'red', scopes: ['NOT_A_SCOPE', 'TEXT_FILL'] },
    ],
  });
  expect(variable(m, 'theme', 'space/gap').scopes).toEqual(['GAP']);
  expect(variable(m, 'core', 'red').scopes).toEqual(['TEXT_FILL']);
  expect(m.source.notices).toContain(
    "scopes rule 1 ('space/*'): 'TEXT_FILL' is not a FLOAT scope — dropped",
  );
  expect(m.source.notices).toContain(
    "scopes rule 2 ('red'): 'NOT_A_SCOPE' is not a COLOR scope — dropped",
  );
});

test('ALL_SCOPES stands alone', async () => {
  const m = await model({
    scopes: [{ match: 'red', scopes: ['ALL_SCOPES', 'TEXT_FILL'] }],
  });
  expect(variable(m, 'core', 'red').scopes).toEqual(['ALL_SCOPES']);
  expect(m.source.notices).toContain(
    "scopes rule 1 ('red'): ALL_SCOPES stands alone — the other scopes are dropped",
  );
});
