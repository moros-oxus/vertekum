import {
  createKernel,
  type Diagnostic,
  type DtcgNode,
  VALIDATOR_SERVICE,
  type ValidatorService,
  VERSION_EXTENSION,
} from '@vertekum/core';
import { expect, test } from 'vitest';
import { tokenRampExtension } from './index';
import { RAMP_KEY } from './ramp';

/**
 * Token versions through ramps: the brand colour carries a v2 value; light and dark palettes carry
 * the same teal payload, and dark patches its `hueDrift` for v2. Five steps (L .958, .786, .614,
 * .442, .27) put the v1 anchor (L 0.69) on 300 and the darker v2 anchor (L 0.40) on 400 — unless
 * pinned.
 */
type Node = Record<string, unknown>;

const oklch = (l: number, c: number, h: number) => ({
  colorSpace: 'oklch',
  components: [l, c, h],
  alpha: 1,
});

const payload = (extra: Node = {}) => ({
  [RAMP_KEY]: { anchor: '{brand.accent}', scalar: '100-500/100', ...extra },
});

function project(extra: Node = {}) {
  const kernel = createKernel();
  kernel.register(tokenRampExtension);
  kernel.start();
  kernel.document.hydrate({
    'core.json': {
      brand: {
        accent: {
          $type: 'color',
          $value: oklch(0.69, 0.11, 188),
          $extensions: { [VERSION_EXTENSION]: { v2: oklch(0.4, 0.15, 300) } },
        },
      },
    },
    'light.json': { color: { teal: { $extensions: payload(extra) } } },
    'dark.json': {
      color: {
        teal: {
          $extensions: {
            ...payload(extra),
            [VERSION_EXTENSION]: { v2: { [RAMP_KEY]: { hueDrift: -30 } } },
          },
        },
      },
    },
    'brand.resolver.json': {
      version: '2025.10',
      sets: { core: { sources: [{ $ref: 'core.json' }] } },
      modifiers: {
        'color-scheme': {
          contexts: {
            light: [{ $ref: 'light.json' }],
            dark: [{ $ref: 'dark.json' }],
          },
          default: 'light',
        },
        version: { contexts: { v1: [], v2: [] }, default: 'v1' },
      },
      resolutionOrder: [
        { $ref: '#/sets/core' },
        { $ref: '#/modifiers/color-scheme' },
        { $ref: '#/modifiers/version' },
      ],
    },
  });
  const doc = kernel.document;
  const at = (version: string, set: string, step: string) =>
    doc
      .getTokensAt(['v1', 'v2'], version)
      .find((t) => t.set === set && t.path.join('.') === `color.teal.${step}`)
      ?.value;
  const check = async (): Promise<Diagnostic[]> => {
    const validator = kernel.services
      .get<ValidatorService>(VALIDATOR_SERVICE)
      ?.list()
      .find((v) => v.id === 'ramp.payloads');
    if (!validator) throw new Error('no ramp validator');
    return validator.validate({
      tokens: doc.getAllTokens(),
      sets: doc.getSets(),
      resolvers: doc.getResolvers(),
      files: doc.getFiles(),
      versions: { tokensAt: doc.getTokensAt },
    });
  };
  const command = kernel.commands.list().find((c) => c.name === 'ramp build');
  if (!command) throw new Error('ramp build is not registered');
  const build = (options: Node = {}) =>
    command.run({ project: { document: doc }, args: {}, options });
  return { doc, at, check, build };
}

const hueOf = (value: unknown) =>
  (value as { components: number[] }).components[2];

test('under v2 every step regenerates from the v2 anchor, with the same names, per scheme', () => {
  const { at } = project();
  expect(hueOf(at('v1', 'light', '100'))).toBe(188);
  expect(hueOf(at('v2', 'light', '100'))).toBe(300);
  expect(hueOf(at('v2', 'dark', '100'))).toBe(300);
  // Dark's v2 patch drifts its darker-than-anchor steps; light's don't.
  expect(hueOf(at('v2', 'light', '500'))).toBe(300);
  expect(hueOf(at('v2', 'dark', '500'))).toBe(270);
});

test('an unpinned anchor that moves step in v2 is a warning naming both steps', async () => {
  const { at, check } = project();
  expect(at('v1', 'light', '300')).toBe('{brand.accent}');
  expect(at('v2', 'light', '400')).toBe('{brand.accent}');
  const moved = (await check()).filter(
    (d) => d.code === 'ramp/anchor-step-moved',
  );
  // One per palette: the same message in two files is two findings.
  expect(moved.map((d) => d.file).sort()).toEqual(['dark.json', 'light.json']);
  expect(moved[0]?.severity).toBe('warning');
  expect(moved[0]?.message).toMatch(
    /under version 'v2' the anchor lands on step '400', not '300' as in 'v1'.*"anchorStep": "300"/,
  );
});

test('anchorStep pins the anchor in every version, and the ladder keeps its ends', async () => {
  const { at, check } = project({ anchorStep: '300' });
  expect(at('v1', 'light', '300')).toBe('{brand.accent}');
  expect(at('v2', 'light', '300')).toBe('{brand.accent}');
  const l = (version: string, step: string) =>
    (at(version, 'light', step) as { components: number[] }).components[0];
  // v1's anchor fits between 200 and 400: the ladder is kept, exactly as unpinned.
  const unpinned = project();
  for (const step of ['100', '200', '400', '500']) {
    expect(at('v1', 'light', step)).toEqual(unpinned.at('v1', 'light', step));
  }
  // v2's (L 0.40) is darker than 400 (L .442): the ladder re-fits around it, ends kept.
  expect(l('v2', '100')).toBe(l('v1', '100'));
  expect(l('v2', '500')).toBe(l('v1', '500'));
  expect(l('v2', '400')).toBeGreaterThan(0.27);
  expect(l('v2', '400')).toBeLessThan(0.4);
  expect(l('v2', '200')).toBeGreaterThan(0.4);
  expect(
    (await check()).filter((d) => d.code === 'ramp/anchor-step-moved'),
  ).toEqual([]);
});

test('an anchorStep that names no step is an error', async () => {
  const { check } = project({ anchorStep: '250' });
  const found = (await check()).find(
    (d) => d.code === 'ramp/unresolved-anchor',
  );
  expect(found?.message).toMatch(/anchorStep '250' is not a step/);
});

test('ramp build writes each stop’s version entries, and --check holds them to the payloads', async () => {
  const { doc, build } = project({ anchorStep: '300' });
  await build();
  const teal = (set: string) =>
    ((doc.getFiles()[`${set}.json`] as Node).color as Node).teal as Node;
  const stop = teal('dark')['500'] as Node;
  const entries = (stop.$extensions as Node)[VERSION_EXTENSION] as Node;
  expect(hueOf(stop.$value)).toBe(188);
  expect(hueOf(entries.v2)).toBe(270);
  // A committed stop's projection is its entry: v2 still sees the regenerated value.
  expect(
    hueOf(
      doc
        .getTokensAt(['v1', 'v2'], 'v2')
        .find((t) => t.set === 'dark' && t.path.join('.') === 'color.teal.500')
        ?.value,
    ),
  ).toBe(270);
  // The anchor's own step aliases the anchor in both versions: no entry.
  expect((teal('light')['300'] as Node).$extensions).toEqual({
    [RAMP_KEY]: 'committed',
  });
  expect(() => build({ check: true })).not.toThrow();

  // Change v2's anchor without rebuilding: the committed entries are stale.
  const files = structuredClone(doc.getFiles()) as Record<string, DtcgNode>;
  (
    (((files['core.json'] as Node).brand as Node).accent as Node)
      .$extensions as Node
  )[VERSION_EXTENSION] = { v2: oklch(0.5, 0.15, 30) };
  doc.hydrate(files);
  expect(() => build({ check: true })).toThrow(/stale ramp stop/);
});
