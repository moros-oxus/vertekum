import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { expect, test } from 'vitest';
import { bin, exampleFixture } from './e2e-fixture';

const run = promisify(execFile);

/**
 * Token versions end to end, on the brands example: acme declares a `version` modifier, an agent
 * gives its brand anchor a v2 value by verb, `check` and `build` carry it — the brand ramp
 * regenerates under v2 into acme's hidden Figma version entries, names unchanged — and
 * `version retire v1` folds v2 into the files and removes the modifier.
 */
test('version a brand anchor by verb, build it, and retire v1', async () => {
  const cwd = await exampleFixture('versions', 'brands');
  const vtk = (...args: string[]) => run('node', [bin, ...args], { cwd });
  const file = (name: string) => join(cwd, 'tokens', name);

  const resolverPath = file('acme.resolver.json');
  const resolver = JSON.parse(await readFile(resolverPath, 'utf8'));
  resolver.modifiers.version = { default: 'v1', contexts: { v1: [], v2: [] } };
  resolver.resolutionOrder.push({ $ref: '#/modifiers/version' });
  await writeFile(resolverPath, `${JSON.stringify(resolver, null, 2)}\n`);

  await vtk(
    'token',
    'set',
    'anchor.brand',
    '{"colorSpace":"oklch","components":[0.55,0.2,150],"alpha":1}',
    '--set',
    'acme/palette',
    '--version',
    'v2',
  );
  const palette = JSON.parse(await readFile(file('acme/palette.json'), 'utf8'));
  expect(
    palette.anchor.brand.$extensions['org.vertekum.version'].v2.components,
  ).toEqual([0.55, 0.2, 150]);
  expect(palette.anchor.brand.$value.components).toEqual([0.55, 0.2, 265]);
  // Only the entry is written: the type stays inherited from the group.
  expect(palette.anchor.brand.$type).toBeUndefined();

  await vtk('check');
  await vtk('build');
  const model = JSON.parse(
    await readFile(join(cwd, 'output/figma/figma.model.json'), 'utf8'),
  );
  const entries = model.collections.find(
    (c: { name: string }) => c.name === 'version/acme',
  );
  expect(entries?.modes).toEqual(['v1', 'v2']);
  const names = entries.variables.map((v: { name: string }) => v.name);
  expect(names).toContain('palette/anchor/brand');
  // The ramp regenerated under v2: its computed steps are versioned too, same names.
  expect(names).toContain('palette/color/brand/100');
  expect(
    entries.variables.every(
      (v: { hiddenFromPublishing?: boolean }) => v.hiddenFromPublishing,
    ),
  ).toBe(true);

  const retired = await vtk('version', 'retire', 'v1');
  expect(retired.stdout).toMatch(/version modifier is removed/);
  const folded = JSON.parse(await readFile(file('acme/palette.json'), 'utf8'));
  expect(folded.anchor.brand.$value.components).toEqual([0.55, 0.2, 150]);
  expect(folded.anchor.brand.$extensions).toBeUndefined();
  const after = JSON.parse(await readFile(resolverPath, 'utf8'));
  expect(after.modifiers.version).toBeUndefined();
  await vtk('check');
}, 120_000);
