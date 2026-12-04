import { describe, expect, it } from 'vitest';
import { createDocument, type Document } from '../document/document';
import type { DtcgNode } from '../dtcg/parse';
import { VERSION_EXTENSION } from '../dtcg/versions';
import type { CommandDescriptor } from '../shell/types';
import { builtinCommands } from './index';

/** Token versions: `token set --version` and `version retire`. */
const rgb = (n: number) => ({
  colorSpace: 'srgb',
  components: [n, n, n],
  alpha: 1,
});

const resolver = (versions: string[], name = 'brand'): DtcgNode => ({
  version: '2025.10',
  name,
  sets: { core: { sources: [{ $ref: 'core.json' }] } },
  modifiers: {
    version: {
      default: versions[0],
      contexts: Object.fromEntries(versions.map((v) => [v, []])),
    },
  },
  resolutionOrder: [{ $ref: '#/sets/core' }, { $ref: '#/modifiers/version' }],
});

function project(
  core: DtcgNode,
  versions = ['v1', 'v2'],
  extra: Record<string, DtcgNode> = {},
): Document {
  const document = createDocument();
  document.hydrate({
    'core.json': core,
    'brand.resolver.json': resolver(versions),
    ...extra,
  });
  return document;
}

async function run(
  name: string,
  document: Document,
  args: Record<string, string>,
  options: Record<string, unknown> = {},
) {
  const verb = builtinCommands().find(
    (c) => c.name === name,
  ) as CommandDescriptor;
  return verb.run({ project: { document }, args, options });
}

const node = (document: Document, ...path: string[]) => {
  let cursor = document.getFiles()['core.json'] as Record<string, unknown>;
  for (const key of path) cursor = cursor[key] as Record<string, unknown>;
  return cursor;
};

describe('token set --version', () => {
  it('writes the entry beside $value, leaving $value alone', async () => {
    const doc = project({ brand: { $type: 'color', $value: rgb(0.1) } });
    await run(
      'token set',
      doc,
      { path: 'brand', value: JSON.stringify(rgb(0.2)) },
      { version: 'v2' },
    );
    expect(node(doc, 'brand')).toEqual({
      $type: 'color',
      $value: rgb(0.1),
      $extensions: { [VERSION_EXTENSION]: { v2: rgb(0.2) } },
    });
  });

  it('a value equal to $value removes the entry', async () => {
    const doc = project({
      brand: {
        $type: 'color',
        $value: rgb(0.1),
        $extensions: { [VERSION_EXTENSION]: { v2: rgb(0.2) } },
      },
    });
    const result = await run(
      'token set',
      doc,
      { path: 'brand', value: JSON.stringify(rgb(0.1)) },
      { version: 'v2' },
    );
    expect(result?.summary).toMatch(/entry is removed/);
    expect(node(doc, 'brand')).toEqual({ $type: 'color', $value: rgb(0.1) });
  });

  it('the first version writes $value', async () => {
    const doc = project({ brand: { $type: 'color', $value: rgb(0.1) } });
    await run(
      'token set',
      doc,
      { path: 'brand', value: JSON.stringify(rgb(0.3)) },
      { version: 'v1' },
    );
    expect(node(doc, 'brand').$value).toEqual(rgb(0.3));
  });

  it('refuses an undeclared version, and a type change', async () => {
    const doc = project({ brand: { $type: 'color', $value: rgb(0.1) } });
    await expect(
      (async () =>
        run(
          'token set',
          doc,
          { path: 'brand', value: '#fff' },
          { version: 'v9' },
        ))(),
    ).rejects.toThrow(/no composition declares version 'v9' — known: v1, v2/);
    await expect(
      (async () =>
        run(
          'token set',
          doc,
          { path: 'brand', value: '4px' },
          { version: 'v2', type: 'dimension' },
        ))(),
    ).rejects.toThrow(/a version never changes a token's type/);
  });
});

describe('version retire', () => {
  const versioned = (entries: Record<string, unknown>) => ({
    $type: 'color',
    $value: rgb(0.1),
    $extensions: { [VERSION_EXTENSION]: entries },
  });

  it('folds v2 into $value, and with one version left removes the modifier', async () => {
    const doc = project({
      brand: versioned({ v2: rgb(0.2) }),
      plain: { $type: 'color', $value: rgb(0.5) },
    });
    const result = await run('version retire', doc, { version: 'v1' });
    expect(node(doc, 'brand')).toEqual({ $type: 'color', $value: rgb(0.2) });
    expect(node(doc, 'plain')).toEqual({ $type: 'color', $value: rgb(0.5) });
    const raw = doc.getFiles()['brand.resolver.json'] as {
      modifiers: Record<string, unknown>;
      resolutionOrder: Array<{ $ref: string }>;
    };
    expect(raw.modifiers).toEqual({});
    expect(raw.resolutionOrder).toEqual([{ $ref: '#/sets/core' }]);
    expect(result?.summary).toMatch(/version modifier is removed/);
  });

  it('with versions left, v3 keeps its entry and the default moves on', async () => {
    const doc = project({ brand: versioned({ v2: rgb(0.2), v3: rgb(0.3) }) }, [
      'v1',
      'v2',
      'v3',
    ]);
    await run('version retire', doc, { version: 'v1' });
    expect(node(doc, 'brand')).toEqual(
      versionedValue(rgb(0.2), { v3: rgb(0.3) }),
    );
    const raw = doc.getFiles()['brand.resolver.json'] as {
      modifiers: { version: { contexts: object; default: string } };
    };
    expect(Object.keys(raw.modifiers.version.contexts)).toEqual(['v2', 'v3']);
    expect(raw.modifiers.version.default).toBe('v2');
  });

  it('a token with no v2 entry keeps $value — ordered fallback', async () => {
    const doc = project({ brand: versioned({ v3: rgb(0.3) }) }, [
      'v1',
      'v2',
      'v3',
    ]);
    await run('version retire', doc, { version: 'v1' });
    expect(node(doc, 'brand')).toEqual(
      versionedValue(rgb(0.1), { v3: rgb(0.3) }),
    );
  });

  it('folds a payload patch into the payload', async () => {
    const doc = project({
      teal: {
        $extensions: {
          'org.vertekum.generate/ramp': {
            anchor: '{brand}',
            scalar: '100-500/100',
          },
          [VERSION_EXTENSION]: {
            v2: { 'org.vertekum.generate/ramp': { hueDrift: -30 } },
          },
        },
      },
      brand: { $type: 'color', $value: rgb(0.1) },
    });
    await run('version retire', doc, { version: 'v1' });
    expect(node(doc, 'teal')).toEqual({
      $extensions: {
        'org.vertekum.generate/ramp': {
          anchor: '{brand}',
          scalar: '100-500/100',
          hueDrift: -30,
        },
      },
    });
  });

  it('refuses a version that is not the oldest, a context that loads files, and a blind composition', async () => {
    const doc = project({ brand: versioned({ v2: rgb(0.2) }) });
    await expect(
      (async () => run('version retire', doc, { version: 'v2' }))(),
    ).rejects.toThrow(/isn't the oldest version/);

    const withFile = createDocument();
    withFile.hydrate({
      'core.json': { brand: versioned({ v2: rgb(0.2) }) },
      'v2.json': {},
      'brand.resolver.json': {
        ...(resolver(['v1', 'v2']) as object),
        modifiers: {
          version: {
            default: 'v1',
            contexts: { v1: [], v2: [{ $ref: 'v2.json' }] },
          },
        },
      },
    });
    await expect(
      (async () => run('version retire', withFile, { version: 'v1' }))(),
    ).rejects.toThrow(/version 'v2' loads files/);

    const blind = project(
      { brand: versioned({ v2: rgb(0.2) }) },
      ['v1', 'v2'],
      {
        'other.resolver.json': {
          version: '2025.10',
          name: 'other',
          sets: { core: { sources: [{ $ref: 'core.json' }] } },
          modifiers: {},
          resolutionOrder: [{ $ref: '#/sets/core' }],
        },
      },
    );
    await expect(
      (async () => run('version retire', blind, { version: 'v1' }))(),
    ).rejects.toThrow(/'other', which doesn't declare version 'v1'/);
  });
});

function versionedValue(value: unknown, entries: Record<string, unknown>) {
  return {
    $type: 'color',
    $value: value,
    $extensions: { [VERSION_EXTENSION]: entries },
  };
}
