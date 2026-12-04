import { isResolverFile } from '../document/files';
import { isPointerObject } from '../dtcg/pointer';
import { isReference } from '../dtcg/references';
import { escapePointerSegment, referencedSetRefs } from '../dtcg/resolve';
import {
  VERSION_EXTENSION,
  versionAxis,
  versionEntries,
  versionedNodes,
} from '../dtcg/versions';
import type { Diagnostic, Validator } from './validator';
import { valueMatchesType } from './value-type';

/**
 * Token versions against the compositions that load each file:
 * - `version/unknown` (error): an entry names a version that no composition loading the file
 *   declares — it would apply nowhere, almost always a typo;
 * - `version/no-axis` (warning): a composition loads a file with entries but declares no version
 *   modifier, so it sees `$value` only;
 * - `version/invalid-value` (error): a literal entry that isn't a value of the token's own type. A
 *   version never changes a token's type — a token whose type would differ is a different token.
 *   (Reference entries are checked like any reference, in each version's projection.)
 */
export const versionValidator: Validator = {
  id: 'core.versions',
  name: 'Token versions',
  async validate({ resolvers, files, tokens }) {
    if (!files || resolvers.size === 0) return [];
    const typeOf = new Map(
      tokens.map((t) => [
        `${t.set ?? 'tokens'}\u0000${t.path.join('.')}`,
        t.type,
      ]),
    );
    const out: Diagnostic[] = [];
    for (const [file, tree] of Object.entries(files)) {
      if (isResolverFile(file)) continue;
      const nodes = versionedNodes(tree);
      if (nodes.length === 0) continue;
      const loaders = [...resolvers].filter(([, doc]) =>
        referencedSetRefs(doc).has(file),
      );
      const declared = new Set<string>();
      const without: string[] = [];
      for (const [name, doc] of loaders) {
        const axis = versionAxis(doc);
        if (axis) for (const version of axis.order) declared.add(version);
        else without.push(name);
      }
      if (without.length > 0) {
        out.push({
          code: 'version/no-axis',
          severity: 'warning',
          message: `'${file}' carries version entries, but ${without.map((n) => `'${n}'`).join(', ')} ${without.length === 1 ? 'declares' : 'declare'} no 'version' modifier — ${without.length === 1 ? 'it sees' : 'they see'} each token's $value only`,
          source: 'core',
          file,
        });
      }
      const set = file.replace(/\.json$/, '');
      for (const { path, node, isToken } of nodes) {
        const entries = versionEntries(node) ?? {};
        for (const [version, value] of Object.entries(entries)) {
          const at = `/${[...path, '$extensions', VERSION_EXTENSION, version]
            .map(escapePointerSegment)
            .join('/')}`;
          const type = typeOf.get(`${set}\u0000${path.join('.')}`);
          if (
            isToken &&
            type &&
            !isReference(value) &&
            !isPointerObject(value) &&
            (await valueMatchesType(type, value)) === false
          ) {
            out.push({
              code: 'version/invalid-value',
              severity: 'error',
              message: `'${path.join('.')}' has a '${version}' value that isn't a ${type} — a version never changes a token's type`,
              source: 'core',
              file,
              pointer: at,
            });
          }
          if (declared.size === 0 || declared.has(version)) continue;
          out.push({
            code: 'version/unknown',
            severity: 'error',
            message: `'${path.join('.')}' has an entry for version '${version}', which no composition loading '${file}' declares — known: ${[...declared].join(', ')}`,
            source: 'core',
            file,
            pointer: at,
          });
        }
      }
    }
    return out;
  },
};
