import { describe, expect, it } from 'vitest';
import { createDocument } from '../document/document';
import type { DtcgNode } from '../dtcg/parse';
import { VERSION_EXTENSION } from '../dtcg/versions';
import { resolveExporterInput } from '../export/resolve-input';
import { aliasValidator } from './builtin-validators';
import { versionValidator } from './version-validator';

/**
 * Token versions end to end through core: a document holding a versioned brand colour and a scheme
 * file whose token has its own v2 value, resolved, exported and checked per version.
 */
/** A stored colour object — the form `$value` holds. */
const rgb = (n: number) => ({
  colorSpace: 'srgb',
  components: [n, n, n],
  alpha: 1,
});

const v2 = (value: unknown) => ({
  $extensions: { [VERSION_EXTENSION]: { v2: value } },
});

const resolver = (withVersion = true): DtcgNode => ({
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
    ...(withVersion
      ? { version: { contexts: { v1: [], v2: [] }, default: 'v1' } }
      : {}),
  },
  resolutionOrder: [
    { $ref: '#/sets/core' },
    { $ref: '#/modifiers/color-scheme' },
    ...(withVersion ? [{ $ref: '#/modifiers/version' }] : []),
  ],
});

function collection(
  overrides: { dark?: DtcgNode; withVersion?: boolean } = {},
): Record<string, DtcgNode> {
  return {
    'core.json': {
      brand: { $type: 'color', $value: rgb(0.1), ...v2(rgb(0.2)) },
      teal: {
        100: { $type: 'color', $value: rgb(0.7) },
        900: { $type: 'color', $value: rgb(0.6) },
        800: { $type: 'color', $value: rgb(0.5) },
      },
    },
    'light.json': {
      surface: { $type: 'color', $value: '{teal.100}' },
    },
    'dark.json': overrides.dark ?? {
      surface: { $type: 'color', $value: '{teal.900}', ...v2('{teal.800}') },
    },
    'brand.resolver.json': resolver(overrides.withVersion ?? true),
  };
}

const loaded = (files: Record<string, DtcgNode>) => {
  const doc = createDocument();
  doc.hydrate(files);
  return doc;
};

const valueAt = (
  list: Array<{ path: string[]; value: unknown }>,
  path: string,
) => list.find((t) => t.path.join('.') === path)?.value;

describe('the document projects the collection per version', () => {
  it('v2 holds each token’s entry; the collection as written is untouched', () => {
    const doc = loaded(collection());
    expect(valueAt(doc.getTokensAt(['v1', 'v2'], 'v2'), 'brand')).toEqual(
      rgb(0.2),
    );
    expect(valueAt(doc.getAllTokens(), 'brand')).toEqual(rgb(0.1));
  });

  it('a version no entry applies to is the collection as written, by reference', () => {
    const doc = loaded(collection());
    expect(doc.getTokensAt(['v1', 'v2'], 'v1')).toBe(doc.getAllTokens());
  });

  it('a projection is cached, and dropped on change', () => {
    const doc = loaded(collection());
    const first = doc.getTokensAt(['v1', 'v2'], 'v2');
    expect(doc.getTokensAt(['v1', 'v2'], 'v2')).toBe(first);
    doc.hydrate(collection());
    expect(doc.getTokensAt(['v1', 'v2'], 'v2')).not.toBe(first);
  });
});

describe('exporter input resolves each selection against its version', () => {
  it('the base is v1; the version=v2 variant is v2; the view resolves dark × v2', () => {
    const doc = loaded(collection());
    const input = resolveExporterInput(
      doc.getResolvers().get('brand') as never,
      doc.getAllTokens(),
      { tokensAt: doc.getTokensAt },
    );
    expect(valueAt(input.base, 'brand')).toEqual(rgb(0.1));
    const version = input.variants.find((v) => v.modifier === 'version');
    expect(valueAt(version?.tokens ?? [], 'brand')).toEqual(rgb(0.2));
    expect(input.versions?.order).toEqual(['v1', 'v2']);
    const dark = input.variants.find((v) => v.context === 'dark');
    expect(valueAt(dark?.tokens ?? [], 'surface')).toBe('{teal.900}');
    expect(valueAt(input.versions?.tokensAt('v2') ?? [], 'brand')).toEqual(
      rgb(0.2),
    );
  });

  it('without a projector, a version axis resolves the collection as written', () => {
    const doc = loaded(collection());
    const input = resolveExporterInput(
      doc.getResolvers().get('brand') as never,
      doc.getAllTokens(),
    );
    expect(input.versions).toBeUndefined();
    const version = input.variants.find((v) => v.modifier === 'version');
    expect(valueAt(version?.tokens ?? [], 'brand')).toEqual(rgb(0.1));
  });
});

const check = async (files: Record<string, DtcgNode>) => {
  const doc = loaded(files);
  const input = {
    tokens: doc.getAllTokens(),
    sets: doc.getSets(),
    resolvers: doc.getResolvers(),
    files: doc.getFiles(),
    versions: { tokensAt: doc.getTokensAt },
  };
  return [
    ...(await aliasValidator.validate(input)),
    ...(await versionValidator.validate(input)),
  ];
};

describe('check', () => {
  it('a clean versioned collection has no findings', async () => {
    expect(await check(collection())).toEqual([]);
  });

  it('a dark-file v2 reference that dangles is found in the dark × v2 bundle', async () => {
    const found = await check(
      collection({
        dark: {
          surface: {
            $type: 'color',
            $value: '{teal.900}',
            ...v2('{teal.missing}'),
          },
        },
      }),
    );
    expect(found.map((d) => d.code)).toContain('token/dangling-alias');
    expect(
      found.find((d) => d.message.includes('teal.missing'))?.message,
    ).toMatch(/color-scheme=dark, version=v2/);
  });

  it('a v2 value of another type is refused — a version never changes a token’s type', async () => {
    const found = await check(
      collection({
        dark: {
          surface: { $type: 'color', $value: '{teal.900}', ...v2('12px') },
        },
      }),
    );
    const invalid = found.find((d) => d.code === 'version/invalid-value');
    expect(invalid?.severity).toBe('error');
    expect(invalid?.message).toMatch(
      /'surface' has a 'v2' value that isn't a color/,
    );
  });

  it('version/unknown: an entry for a version no loading composition declares', async () => {
    const files = collection();
    (files['core.json'] as Record<string, Record<string, unknown>>).brand = {
      $type: 'color',
      $value: rgb(0.1),
      $extensions: { [VERSION_EXTENSION]: { v9: rgb(0.6) } },
    };
    const found = await check(files);
    const unknown = found.find((d) => d.code === 'version/unknown');
    expect(unknown?.severity).toBe('error');
    expect(unknown?.file).toBe('core.json');
    expect(unknown?.pointer).toBe(`/brand/$extensions/${VERSION_EXTENSION}/v9`);
  });

  it('version/no-axis: a composition loading entries declares no version modifier', async () => {
    const found = await check(collection({ withVersion: false }));
    const warning = found.find((d) => d.code === 'version/no-axis');
    expect(warning?.severity).toBe('warning');
    expect(warning?.message).toMatch(/'brand' declares no 'version' modifier/);
  });
});
