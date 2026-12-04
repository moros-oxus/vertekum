import { restoreFiles } from '../document/commands';
import { isResolverFile, resolverFileName } from '../document/files';
import type { DtcgNode } from '../dtcg/parse';
import { referencedSetRefs } from '../dtcg/resolve';
import {
  entryAt,
  VERSION_EXTENSION,
  versionAxis,
  versionEntries,
  versionedNodes,
} from '../dtcg/versions';
import type { CommandDescriptor } from '../shell/types';
import { documentOf, requireArg } from './context';

/**
 * The token-version verbs (a version's value stored in the token, beside `$value`).
 *
 * `version retire <oldest>` folds the oldest version away: every token's `$value` becomes the
 * value the next version resolves to (its entry, by ordered fallback, else `$value`), every
 * payload takes the next version's patch, and the entries that version no longer needs go. The
 * context leaves each resolver declaring it (the default moving on), and with one version left the
 * `version` modifier and every entry go. Nothing is re-pointed: names never changed.
 *
 * It refuses what a fold can't decide: a version that isn't the oldest, a version context that
 * loads files (those tokens' home is a human choice), and a composition that loads a folded file
 * without declaring the version — its values would silently change.
 */
export const versionVerbs: CommandDescriptor[] = [
  {
    name: 'version retire',
    description:
      'fold the oldest version into $value and remove it from every composition (one left: the version modifier goes too)',
    args: [{ name: 'version', description: 'the oldest version, e.g. v1' }],
    options: [],
    run(ctx) {
      const document = documentOf(ctx);
      const retired = requireArg(ctx, 'version');
      const resolvers = document.getResolvers();
      const declaring = [...resolvers].filter(([, doc]) =>
        versionAxis(doc)?.order.includes(retired),
      );
      if (declaring.length === 0) {
        throw new Error(`no composition declares version '${retired}'`);
      }
      let order: string[] | undefined;
      for (const [name, doc] of declaring) {
        const axis = versionAxis(doc);
        if (!axis) continue;
        if (axis.order[0] !== retired) {
          throw new Error(
            `'${retired}' isn't the oldest version of '${name}' (${axis.order.join(', ')}) — retire versions oldest first`,
          );
        }
        if (axis.order.length < 2) {
          throw new Error(
            `'${name}' has no version after '${retired}' to fold into`,
          );
        }
        if (order && order.join() !== axis.order.join()) {
          throw new Error(
            `compositions declare different versions (${order.join(', ')} / ${axis.order.join(', ')}) — align them before retiring`,
          );
        }
        order = axis.order;
        const mod = doc.modifiers[axis.modifier];
        for (const context of [retired, axis.order[1] as string]) {
          if ((mod?.contexts[context] ?? []).length > 0) {
            throw new Error(
              `'${name}' version '${context}' loads files — move their tokens into the brand's own files first, then retire`,
            );
          }
        }
      }
      const versions = order as string[];
      const next = versions[1] as string;
      const last = versions.length === 2;

      const files = structuredClone(document.getFiles()) as Record<
        string,
        DtcgNode
      >;
      const folded: string[] = [];
      for (const [file, tree] of Object.entries(files)) {
        if (isResolverFile(file)) continue;
        const nodes = versionedNodes(tree);
        if (nodes.length === 0) continue;
        // A composition that loads this file without the version would see its values move.
        const blind = [...resolvers]
          .filter(([, doc]) => referencedSetRefs(doc).has(file))
          .filter(([, doc]) => !versionAxis(doc)?.order.includes(retired))
          .map(([name]) => name);
        let changed = false;
        for (const { node, isToken } of nodes) {
          const entries = versionEntries(node) as Record<string, unknown>;
          const hit = entryAt(entries, versions, next);
          if (hit) {
            changed = true;
            if (isToken) node.$value = hit.value;
            else if (hit.value && typeof hit.value === 'object') {
              const extensions = node.$extensions as Record<string, unknown>;
              for (const [key, patch] of Object.entries(
                hit.value as Record<string, unknown>,
              )) {
                const current = extensions[key];
                extensions[key] =
                  current &&
                  typeof current === 'object' &&
                  patch &&
                  typeof patch === 'object'
                    ? { ...current, ...patch }
                    : patch;
              }
            }
          }
          // The fold makes every entry up to `next` redundant; with one version left, all go.
          for (const version of last ? Object.keys(entries) : [retired, next]) {
            delete entries[version];
          }
          const extensions = node.$extensions as Record<string, unknown>;
          if (Object.keys(entries).length === 0)
            delete extensions[VERSION_EXTENSION];
          if (Object.keys(extensions).length === 0) delete node.$extensions;
        }
        if (changed && blind.length > 0) {
          throw new Error(
            `'${file}' is loaded by ${blind.map((n) => `'${n}'`).join(', ')}, which ${blind.length === 1 ? "doesn't" : "don't"} declare version '${retired}' — retiring would change ${blind.length === 1 ? 'its' : 'their'} values`,
          );
        }
        if (changed) folded.push(file);
      }

      for (const [name, doc] of declaring) {
        const file = resolverFileName(name);
        const raw = files[file] as
          | {
              modifiers?: Record<
                string,
                { contexts: Record<string, unknown>; default?: string }
              >;
              resolutionOrder?: Array<{ $ref: string }>;
            }
          | undefined;
        const axis = versionAxis(doc);
        if (!raw?.modifiers || !axis) continue;
        if (last) {
          delete raw.modifiers[axis.modifier];
          raw.resolutionOrder = (raw.resolutionOrder ?? []).filter(
            (entry) => entry.$ref !== `#/modifiers/${axis.modifier}`,
          );
        } else {
          const mod = raw.modifiers[axis.modifier];
          if (!mod) continue;
          delete mod.contexts[retired];
          if (mod.default === undefined || mod.default === retired) {
            mod.default = next;
          }
        }
      }

      document.apply(restoreFiles(files));
      return {
        summary: `retired version '${retired}' — ${folded.length} file(s) folded into '${next}'${
          last
            ? `; '${next}' is now the only version, so the version modifier is removed`
            : ''
        }`,
        data: { retired, into: next, files: folded, modifierRemoved: last },
      };
    },
  },
];
