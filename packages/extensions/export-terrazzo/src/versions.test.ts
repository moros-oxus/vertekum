import css from '@terrazzo/plugin-css';
import {
  createDocument,
  createExporterRegistry,
  type DtcgNode,
  runTargets,
  VERSION_EXTENSION,
} from '@vertekum/core';
import { expect, test } from 'vitest';
import { terrazzoExporter } from './terrazzo';

/**
 * Token versions through Terrazzo: the brand colour has a v2 value, and the dark palette's surface
 * has a v2 value of its own — a value that depends on the scheme AND the version, which no single
 * resolver can express. Terrazzo gets one resolver per version, dispatched by the `version` input.
 */
const rgb = (n: number) => ({
  colorSpace: 'srgb',
  components: [n, n, n],
  alpha: 1,
});
const color = (n: number, v2?: unknown) => ({
  $type: 'color',
  $value: rgb(n),
  ...(v2 !== undefined ? { $extensions: { [VERSION_EXTENSION]: { v2 } } } : {}),
});

function files(versioned = true): Record<string, DtcgNode> {
  return {
    'core.json': {
      brand: color(0.1, versioned ? rgb(0.2) : undefined),
      ink: { $type: 'color', $value: '{brand}' },
    },
    'light.json': { surface: color(0.9) },
    'dark.json': { surface: color(0.3, versioned ? rgb(0.4) : undefined) },
    'default.resolver.json': {
      version: '2025.10',
      name: 'default',
      sets: { core: { sources: [{ $ref: 'core.json' }] } },
      modifiers: {
        'color-scheme': {
          default: 'light',
          contexts: {
            light: [{ $ref: 'light.json' }],
            dark: [{ $ref: 'dark.json' }],
          },
        },
        version: { default: 'v1', contexts: { v1: [], v2: [] } },
      },
      resolutionOrder: [
        { $ref: '#/sets/core' },
        { $ref: '#/modifiers/color-scheme' },
        { $ref: '#/modifiers/version' },
      ],
    },
  };
}

const PERMUTATIONS = [
  { input: {}, prepare: (c: string) => `:root {\n${c}\n}` },
  ...['light', 'dark'].flatMap((scheme) =>
    ['v1', 'v2'].map((version) => ({
      input: { 'color-scheme': scheme, version },
      prepare: (c: string) => `/* ${scheme} ${version} */\n${c}`,
    })),
  ),
];

async function sheet(collection: Record<string, DtcgNode>, project = true) {
  const document = createDocument();
  document.hydrate(collection);
  const registry = createExporterRegistry();
  registry.register(terrazzoExporter);
  const [result] = await runTargets(
    [
      {
        exporter: 'terrazzo',
        composition: 'default',
        out: 'lib',
        options: { plugins: [css({ permutations: PERMUTATIONS })] },
      },
    ],
    {
      registry,
      tokens: document.getAllTokens(),
      resolvers: document.getResolvers(),
      files: document.getFiles(),
      ...(project
        ? {
            versions: {
              tokensAt: document.getTokensAt,
              filesAt: document.getFilesAt,
            },
          }
        : {}),
    },
  );
  return result?.files.map((f) => f.content).join('\n') ?? '';
}

/** Each permutation block's value for a variable. */
function valuesOf(text: string, variable: string): Record<string, string> {
  const out: Record<string, string> = {};
  let block = '';
  for (const line of text.split('\n')) {
    const label = /\/\* (\w+ v\d) \*\//.exec(line);
    if (label) block = label[1] as string;
    const match = new RegExp(`--${variable}: ([^;]+);`).exec(line);
    if (match && block) out[block] = match[1] as string;
  }
  return out;
}

test('PINS plugin-css resolving through resolver.apply: each scheme × version gets its own values', async () => {
  const text = await sheet(files());
  const surface = valuesOf(text, 'surface');
  // The dark file's own v2 value — scheme AND version.
  expect(surface['dark v2']).not.toBe(surface['dark v1']);
  expect(surface['light v2']).toBe(surface['light v1']);
  const brand = valuesOf(text, 'brand');
  expect(brand['light v2']).not.toBe(brand['light v1']);
  expect(brand['dark v2']).toBe(brand['light v2']);
  // An alias follows its target in every version.
  expect(valuesOf(text, 'ink')['dark v2']).toBe('var(--brand)');
});

test('no synthetic names reach the CSS — every version is the same tokens, re-valued', async () => {
  const text = await sheet(files());
  const names = new Set(
    [...text.matchAll(/--([\w-]+):/g)].map((m) => m[1] as string),
  );
  expect([...names].sort()).toEqual(['brand', 'ink', 'surface']);
});

test('without version entries, the output is byte-identical with or without projections', async () => {
  expect(await sheet(files(false))).toBe(await sheet(files(false), false));
});
