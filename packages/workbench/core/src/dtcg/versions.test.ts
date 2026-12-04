import { describe, expect, it } from 'vitest';
import type { ResolverDocument } from '../document/resolver-types';
import {
  entryAt,
  hasVersionEntries,
  projectFiles,
  VERSION_EXTENSION,
  versionAxis,
  versionOf,
} from './versions';

const ORDER = ['v1', 'v2', 'v3'];

const versioned = (value: unknown, entries: Record<string, unknown>) => ({
  $type: 'color',
  $value: value,
  $extensions: { [VERSION_EXTENSION]: entries },
});

const resolver = (
  contexts: Record<string, []>,
  def?: string,
): ResolverDocument => ({
  version: '2025.10',
  sets: {},
  modifiers: {
    version: { contexts, ...(def !== undefined ? { default: def } : {}) },
  },
  resolutionOrder: [{ $ref: '#/modifiers/version' }],
});

describe('versionAxis', () => {
  it('is the version modifier, its contexts in order, and its default', () => {
    expect(versionAxis(resolver({ v1: [], v2: [] }, 'v1'))).toEqual({
      modifier: 'version',
      order: ['v1', 'v2'],
      default: 'v1',
    });
  });

  it('is absent when the composition declares no version modifier', () => {
    expect(
      versionAxis({ ...resolver({ v1: [] }), modifiers: {} }),
    ).toBeUndefined();
  });

  it('a selection naming no version takes the default', () => {
    const axis = versionAxis(resolver({ v1: [], v2: [] }, 'v2'));
    if (!axis) throw new Error('no axis');
    expect(versionOf(axis, {})).toBe('v2');
    expect(versionOf(axis, { version: 'v1' })).toBe('v1');
  });
});

describe('entryAt — ordered fallback', () => {
  it('takes the latest entry at or before the version', () => {
    expect(entryAt({ v2: 'b' }, ORDER, 'v3')).toEqual({
      version: 'v2',
      value: 'b',
    });
    expect(entryAt({ v2: 'b', v3: 'c' }, ORDER, 'v3')?.value).toBe('c');
  });

  it('has none before the first entry, or for an unknown version', () => {
    expect(entryAt({ v2: 'b' }, ORDER, 'v1')).toBeUndefined();
    expect(entryAt({ v2: 'b' }, ORDER, 'v9')).toBeUndefined();
  });
});

describe('projectFiles', () => {
  const files = {
    'colors.tokens.json': {
      brand: versioned('#111111', { v2: '#222222' }),
      plain: { $type: 'color', $value: '#333333' },
    },
    'palette.tokens.json': {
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
    },
    'untouched.tokens.json': { x: { $type: 'number', $value: 1 } },
  };

  it('replaces a versioned token’s $value, and drops the extension', () => {
    const { files: out, applied } = projectFiles(files, ORDER, 'v2');
    expect(out['colors.tokens.json']).toEqual({
      brand: { $type: 'color', $value: '#222222' },
      plain: { $type: 'color', $value: '#333333' },
    });
    expect(applied).toBe(2);
  });

  it('patches a group’s payload for the version, keeping its other options', () => {
    const out = projectFiles(files, ORDER, 'v2').files['palette.tokens.json'];
    expect(out).toEqual({
      teal: {
        $extensions: {
          'org.vertekum.generate/ramp': {
            anchor: '{brand}',
            scalar: '100-500/100',
            hueDrift: -30,
          },
        },
      },
    });
  });

  it('v3 keeps the v2 entry where v3 names none', () => {
    const out = projectFiles(files, ORDER, 'v3').files['colors.tokens.json'];
    expect((out as { brand: { $value: unknown } }).brand.$value).toBe(
      '#222222',
    );
  });

  it('the first version takes $value: nothing applied', () => {
    const { files: out, applied } = projectFiles(files, ORDER, 'v1');
    expect(applied).toBe(0);
    expect((out['colors.tokens.json'] as { brand: unknown }).brand).toEqual({
      $type: 'color',
      $value: '#111111',
    });
  });

  it('never mutates its input, and passes files without entries through as-is', () => {
    const before = structuredClone(files);
    const { files: out } = projectFiles(files, ORDER, 'v2');
    expect(files).toEqual(before);
    expect(out['untouched.tokens.json']).toBe(files['untouched.tokens.json']);
  });

  it('a $root token and a pointer entry project like any value', () => {
    const tree = {
      ramp: {
        $root: versioned('#000000', { v2: { $ref: '#/brand/$value' } }),
      },
    };
    const out = projectFiles({ 'a.tokens.json': tree }, ORDER, 'v2').files;
    expect(out['a.tokens.json']).toEqual({
      ramp: { $root: { $type: 'color', $value: { $ref: '#/brand/$value' } } },
    });
  });

  it('hasVersionEntries finds an entry anywhere, $root included', () => {
    expect(hasVersionEntries(files)).toBe(true);
    expect(
      hasVersionEntries({ 'u.tokens.json': files['untouched.tokens.json'] }),
    ).toBe(false);
  });
});
