import {
  addToken,
  moveTokens,
  removeToken,
  renamePath,
  replaceToken,
  restoreFiles,
  updateTokenValue,
} from '../document/commands';
import { setFileName } from '../document/files';
import { tokenId } from '../document/identity';
import { planRename } from '../document/rename';
import type { Token } from '../document/types';
import { isReference } from '../dtcg/references';
import { DEFAULT_SET } from '../dtcg/serialize';
import { getNodeAt } from '../dtcg/tree';
import { parseValueInput } from '../dtcg/values';
import {
  VERSION_EXTENSION,
  versionAxis,
  versionEntries,
} from '../dtcg/versions';
import type {
  CommandDescriptor,
  ValuePreparationContext,
  ValueProposal,
} from '../shell/types';
import {
  addressToken,
  commandExtensionsOf,
  documentOf,
  inheritedTypeAt,
  isGroupPath,
  parseValue,
  requireArg,
  requireSet,
  tokenAtPath,
  tokensAtPath,
  valueOptionsOf,
} from './context';

/**
 * The token curation verbs.
 *
 * Every one of these dispatches a document command that already existed — the engine was complete
 * long before it had a surface. What they add is the part a reducer must not do: **refusing**. A
 * reducer that no-ops on an invalid command is correct, because the UI has already constrained the
 * input; a CLI verb that no-ops is a silent failure an agent cannot see. So each verb states why
 * nothing would have happened and throws, and the runner turns that into exit 1 (ADR-0030 amendment).
 *
 * Handlers never write files and never print. They mutate the document; the runner persists.
 */
/** Types whose short-form strings transform into spec value objects. */
const TRANSFORMED = new Set(['color', 'dimension', 'duration']);

const ACCEPTED: Record<string, string> = {
  color:
    'hex (#rgb/#rrggbb/#rrggbbaa), a CSS colour function (rgb(), hsl(), oklch()…), a named colour, or a JSON value object',
  dimension:
    "a number with a spec unit ('4px', '0.25rem'), or a JSON value object",
  duration:
    "a number with a spec unit ('200ms', '0.2s'), or a JSON value object",
};

/** What `prepareValue` settles: the effective type, what the chain proposed, and the value. */
interface PreparedValue {
  /** Effective type: explicit ?? chain-proposed ?? inherited. */
  type?: string;
  /** The chain's type proposal, when one was made — the caller decides whether it is stored. */
  chainType?: string;
  value: unknown;
  /**
   * `$extensions` data the chain attached, merged by key across links. The caller writes it onto
   * the token — on `token set`, over what the token already carries, never replacing the whole
   * bucket.
   */
  extensions?: Record<string, unknown>;
}

/**
 * Short form in, spec form stored — with the command extension chain consulted first.
 *
 * References pass through untouched (aliases are strings by spec) and JSON objects pass through
 * trusted (the base binding validates them) — neither reaches the chain. A plain string flows
 * down the chain as a `ValuePreparationContext`: each handler proposes a type and/or value,
 * passes, or refuses by throwing. A partial proposal is idiomatic — propose a type alone and the
 * built-in transform parses the value downstream. After the chain, an unclaimed value goes
 * through the built-in short-form transforms by the effective type, and unparseable input for a
 * transforming type is a verb error naming the accepted forms — never a silent string write for
 * the gate to refuse with a schema message.
 */
async function prepareValue(
  ctx: Parameters<CommandDescriptor['run']>[0],
  input: {
    verb: string;
    set: string;
    path: string[];
    explicit?: string;
    inherited?: string;
    raw: string;
  },
): Promise<PreparedValue> {
  const parsed = parseValue(input.raw);
  if (typeof parsed !== 'string' || isReference(parsed)) {
    return { type: input.explicit ?? input.inherited, value: parsed };
  }

  const context: ValuePreparationContext = {
    document: documentOf(ctx),
    set: input.set,
    path: input.path,
    type: { explicit: input.explicit, inherited: input.inherited },
    value: { original: input.raw, current: parsed },
    options: ctx.options,
  };
  let claimed = false;
  // `$extensions` data the chain attached, keyed by each extension's own namespaced key. Later
  // links merge over earlier ones at the KEY level, so two extensions writing different keys both
  // survive and only a genuine collision is last-wins.
  let extensions: Record<string, unknown> | undefined;
  for (const link of commandExtensionsOf(ctx, input.verb)) {
    const proposal = (await link.handle(context)) as ValueProposal | undefined;
    if (!proposal) continue;
    if (proposal.type !== undefined) context.type.current = proposal.type;
    if (proposal.extensions !== undefined) {
      extensions = { ...extensions, ...proposal.extensions };
    }
    if (proposal.value !== undefined) {
      context.value.current = proposal.value;
      claimed = true;
    }
  }

  const chainType = context.type.current;
  const type = input.explicit ?? chainType ?? input.inherited;
  // `extensions` rides out on EVERY post-chain path. A link that attaches data without claiming
  // the type or the value — an annotation, which is the common case — takes whichever of these
  // the value itself dictates, and dropping the payload on any one of them loses it silently.
  if (claimed) {
    return { type, chainType, value: context.value.current, extensions };
  }
  if (type === undefined) return { type, chainType, value: parsed, extensions };

  const object = await parseValueInput(type, parsed, valueOptionsOf(ctx));
  if (object !== undefined) {
    return { type, chainType, value: object, extensions };
  }
  if (TRANSFORMED.has(type)) {
    throw new Error(
      `'${parsed}' is not a valid ${type} value — expected ${ACCEPTED[type]}`,
    );
  }
  return { type, chainType, value: parsed, extensions };
}

/**
 * A token a GROUP codec generated has no file node — removing, moving or renaming it would either
 * silently no-op or corrupt the view. Its payload is the source; `token set` writes an override.
 */
function refuseGenerated(token: Token, path: string): void {
  if (token.generated) {
    throw new Error(
      `'${path}' is generated by '${token.codec}' — edit the payload on its group, or 'token set' it to override`,
    );
  }
}

export const tokenVerbs: CommandDescriptor[] = [
  {
    name: 'token add',
    description: 'create a token at a dotted path',
    args: [
      { name: 'path', description: 'dotted path, e.g. color.brand.500' },
      {
        name: 'value',
        description: 'DTCG value; JSON when parseable, else a string',
      },
    ],
    options: [
      {
        flag: '--type <type>',
        description:
          'DTCG $type (required unless a group above the path declares one)',
      },
      { flag: '--description <text>', description: 'DTCG $description' },
      {
        flag: '--set <set>',
        description: `token set (file) to add it to; default '${DEFAULT_SET}'`,
      },
    ],
    async run(ctx) {
      const document = documentOf(ctx);
      const path = requireArg(ctx, 'path');

      const set =
        (ctx.options.set as string) ?? document.getSets()[0] ?? DEFAULT_SET;
      requireSet(document, set);

      // Existence is a question about the TARGET set: the same path in another set is an
      // override — the layering resolvers compose — and the run's own check still refuses an add
      // that leaves an alias dangling in any composition.
      const existing = tokensAtPath(document, path).find((t) => t.set === set);
      if (existing?.generated) {
        throw new Error(
          `'${path}' is generated by '${existing.codec}' — use 'token set' to override it`,
        );
      }
      if (existing) {
        throw new Error(`'${path}' already exists in '${set}'`);
      }
      if (isGroupPath(document, path, set)) {
        throw new Error(`'${path}' is a group; a group cannot also be a token`);
      }

      const segments = path.split('.');

      // Two sources of truth, and no others: what the author declared, or what the group above
      // already declares. A sibling is a peer, not an authority — inferring from one let a single
      // token silently decide the type of everything added beside it.
      const explicit = ctx.options.type as string | undefined;
      const inherited = inheritedTypeAt(document, set, segments);
      // The chain runs BEFORE the missing-type refusal, so a handler can settle what neither the
      // flag nor a group did — and before the built-in transforms, so it can claim the value.
      const prepared = await prepareValue(ctx, {
        verb: 'token add',
        set,
        path: segments,
        explicit,
        inherited,
        raw: requireArg(ctx, 'value'),
      });
      const effective = prepared.type;
      if (!effective) {
        const parent = segments.slice(0, -1).join('.');
        throw new Error(
          `'${path}' needs a --type: no group above it${
            parent ? ` ('${parent}')` : ''
          } declares one`,
        );
      }

      // An inherited type is left INHERITED. Writing `$type` onto the token would copy a
      // declaration the group already makes, and the copy would not follow if the group's type
      // ever changed — `tokenNode` omits the key when the type is `''`. A chain-proposed type IS
      // written when it differs from the inheritance: that difference is the proposal's point.
      const stored =
        explicit ??
        (prepared.chainType !== undefined && prepared.chainType !== inherited
          ? prepared.chainType
          : '');

      document.apply(
        addToken({
          id: tokenId(set, segments),
          path: segments,
          type: stored,
          value: prepared.value,
          set,
          ...(ctx.options.description
            ? { description: ctx.options.description as string }
            : {}),
          ...(prepared.extensions ? { extensions: prepared.extensions } : {}),
        }),
      );

      return {
        summary: `added ${path} (${effective}${stored ? '' : ', inherited'}) to ${set}`,
      };
    },
  },

  {
    name: 'token remove',
    description: 'delete a token',
    args: [{ name: 'path', description: 'dotted path' }],
    options: [
      {
        flag: '--set <set>',
        description:
          'the set to remove it from — required when several sets hold the path',
      },
    ],
    run(ctx) {
      const document = documentOf(ctx);
      const path = requireArg(ctx, 'path');
      const token = addressToken(
        document,
        path,
        ctx.options.set as string | undefined,
      );
      if (!token) {
        const hint = isGroupPath(document, path)
          ? " — it is a group; remove its tokens, or use 'token rename' to move them"
          : '';
        throw new Error(`no token at '${path}'${hint}`);
      }
      refuseGenerated(token, path);

      document.apply(removeToken(token.id));
      return { summary: `removed ${path}` };
    },
  },

  {
    name: 'token set',
    description: "change a token's value, type, or description",
    args: [
      { name: 'path', description: 'dotted path' },
      {
        name: 'value',
        description: 'new value; omit when only --type/--description change',
        required: false,
      },
    ],
    options: [
      { flag: '--type <type>', description: 'set the DTCG $type' },
      {
        flag: '--description <text>',
        description: 'set the DTCG $description',
      },
      {
        flag: '--set <set>',
        description:
          'the set whose token to change — required when several sets hold the path; a set that lacks it gets an override',
      },
      {
        flag: '--version <version>',
        description:
          "set the token's value for a version (a context of the compositions' 'version' modifier), beside its $value; the first version writes $value",
      },
    ],
    async run(ctx) {
      const document = documentOf(ctx);
      const path = requireArg(ctx, 'path');
      const targetSet = ctx.options.set as string | undefined;
      const addressed = addressToken(document, path, targetSet);
      // A set that lacks the path, while another holds it, gets an OVERRIDE built from that token.
      const token =
        addressed ??
        (targetSet !== undefined ? tokensAtPath(document, path)[0] : undefined);
      if (!token) throw new Error(`no token at '${path}'`);
      const crossSet = addressed === undefined;
      const writeSet = crossSet
        ? (targetSet as string)
        : (token.set ?? DEFAULT_SET);

      const type = ctx.options.type as string | undefined;
      const description = ctx.options.description as string | undefined;
      const value = ctx.args.value;

      if (
        value === undefined &&
        type === undefined &&
        description === undefined
      ) {
        throw new Error(
          'nothing to change: pass a value, --type, or --description',
        );
      }

      // The transform keys on what the token IS BECOMING: an explicit --type wins, else the
      // chain's proposal, else the token's effective type (parse already resolved inheritance
      // into token.type).
      const prepared =
        value !== undefined
          ? await prepareValue(ctx, {
              verb: 'token set',
              set: writeSet,
              path: token.path,
              explicit: type,
              inherited: token.type,
              raw: value,
            })
          : undefined;
      const version = ctx.options.version as string | undefined;
      if (version !== undefined) {
        const written = writeVersionEntry(document, {
          token,
          path,
          version,
          crossSet,
          writeSet,
          value: prepared?.value,
          changesMore: type !== undefined || description !== undefined,
        });
        if (written !== undefined) return written;
        // The first version: its value IS $value — the ordinary write below.
      }

      // A chain-proposed type that differs from what the token already is gets stored — the
      // difference is the proposal's point (e.g. a shorthand upgrading a token's type).
      const chainType =
        prepared?.chainType !== undefined && prepared.chainType !== token.type
          ? prepared.chainType
          : undefined;

      // Two cases write an OVERRIDE rather than edit a node: a generated token has no node — the
      // real token the carrier rule lets replace it goes at its path, in its set (generation
      // first, authored wins) — and a set that lacks the path gets its own token there. Either
      // way, what the call does not change is taken from the token being overridden.
      if (token.generated || crossSet) {
        const set = writeSet;
        const becoming = type ?? chainType ?? token.type;
        const overrideDescription = description ?? token.description;
        document.apply(
          addToken({
            id: tokenId(set, token.path),
            path: token.path,
            // Left inherited when a group above already declares it, as `token add` does.
            type:
              becoming === inheritedTypeAt(document, set, token.path)
                ? ''
                : becoming,
            value: prepared !== undefined ? prepared.value : token.value,
            set,
            ...(overrideDescription !== undefined
              ? { description: overrideDescription }
              : {}),
            ...(prepared?.extensions
              ? { extensions: prepared.extensions }
              : {}),
          }),
        );
        return {
          summary: crossSet
            ? `overrode ${path} in ${set}`
            : `overrode ${path} (generated by '${token.codec}')`,
        };
      }

      // A value-only edit goes through updateTokenValue so it coalesces in the undo stack the same
      // way an editor keystroke does; anything touching other fields replaces the token wholesale.
      // Chain-attached `$extensions` count as touching another field — taking the fast path would
      // patch the value in place and silently drop them.
      if (
        type === undefined &&
        description === undefined &&
        !chainType &&
        prepared?.extensions === undefined
      ) {
        document.apply(
          updateTokenValue(token.id, (prepared as PreparedValue).value),
        );
        return { summary: `set ${path} = ${value}` };
      }

      document.apply(
        replaceToken(token.id, {
          ...token,
          ...(prepared !== undefined ? { value: prepared.value } : {}),
          ...(type !== undefined
            ? { type }
            : chainType !== undefined
              ? { type: chainType }
              : {}),
          ...(description !== undefined ? { description } : {}),
          // Merged over what the token already carries, per key: setting one category must not
          // erase another, nor any foreign vendor's data.
          ...(prepared?.extensions
            ? {
                extensions: { ...token.extensions, ...prepared.extensions },
              }
            : {}),
        }),
      );

      const changed = [
        value !== undefined ? 'value' : null,
        type !== undefined || chainType !== undefined ? 'type' : null,
        description !== undefined ? 'description' : null,
      ].filter(Boolean);
      return { summary: `set ${path}: ${changed.join(', ')}` };
    },
  },

  {
    name: 'token move',
    description: 'move a token to another set (set = file)',
    args: [
      { name: 'path', description: 'dotted path' },
      { name: 'set', description: 'destination set name' },
    ],
    options: [
      {
        flag: '--from <set>',
        description:
          'the set to move it out of — required when several sets hold the path',
      },
    ],
    run(ctx) {
      const document = documentOf(ctx);
      const path = requireArg(ctx, 'path');
      const token = addressToken(
        document,
        path,
        ctx.options.from as string | undefined,
        '--from',
      );
      if (!token) throw new Error(`no token at '${path}'`);
      refuseGenerated(token, path);

      const set = requireArg(ctx, 'set');
      requireSet(document, set);
      if (token.set === set) {
        throw new Error(`'${path}' is already in '${set}'`);
      }

      document.apply(moveTokens([token.id], set));
      return { summary: `moved ${path} → ${set}` };
    },
  },

  {
    name: 'token rename',
    description: 'rename a token or group, rewriting every reference to it',
    args: [
      { name: 'from', description: 'dotted path to rename' },
      { name: 'to', description: 'new dotted path' },
    ],
    options: [
      { flag: '--allow-group', description: 'permit renaming a whole group' },
    ],
    /**
     * Relocated verbatim from `@vertekum/ext-tokens` — reference-safe rename is a curation
     * primitive, not an extension feature. Behaviour is unchanged and its e2e spec still covers it.
     */
    run(ctx) {
      const document = documentOf(ctx);
      const fromPath = requireArg(ctx, 'from');
      const toPath = requireArg(ctx, 'to');
      const from = fromPath.split('.');
      const to = toPath.split('.');
      const plan = planRename(document.getAllTokens(), from, to);

      if (plan.repathed.length === 0) {
        throw new Error(`no token or group at '${fromPath}'`);
      }
      // Renaming a generated token directly is refused; renaming its GROUP is legitimate — the
      // carrier node moves whole and the children regenerate at the new path.
      const direct = tokenAtPath(document, fromPath);
      if (direct) refuseGenerated(direct, fromPath);
      if (plan.collisions.length > 0) {
        throw new Error(
          `'${toPath}' collides with: ${plan.collisions.join(', ')}`,
        );
      }
      if (plan.isGroup && ctx.options.allowGroup !== true) {
        throw new Error(
          `'${fromPath}' is a group (${plan.repathed.length} tokens). Pass --allow-group to rename it.`,
        );
      }

      // The policy is already enforced above; core's flag is the backstop for drivers that skip it.
      document.apply(renamePath(from, to, { allowGroup: true }));

      return {
        summary: `renamed ${fromPath} → ${toPath}: ${plan.repathed.length} token(s), ${plan.rewritten.length} reference(s)`,
        data: plan,
      };
    },
  },
];

/**
 * `token set --version <v>`: the token's value for version v, stored beside its `$value` in
 * `$extensions["org.vertekum.version"]`. A value equal to `$value` removes the entry. Returns
 * undefined for the FIRST version of every axis declaring it — its value is `$value`, written the
 * ordinary way. Refuses what a version can't hold: another type, a generated token (version its
 * anchor or payload), a set that lacks the token, an undeclared version.
 */
function writeVersionEntry(
  document: ReturnType<typeof documentOf>,
  input: {
    token: Token;
    path: string;
    version: string;
    crossSet: boolean;
    writeSet: string;
    value: unknown;
    changesMore: boolean;
  },
): { summary: string } | undefined {
  const { token, path, version } = input;
  if (input.changesMore) {
    throw new Error(
      "--version sets one version's value only — a version never changes a token's type, and its description is the token's",
    );
  }
  if (input.value === undefined) throw new Error('--version needs a value');
  if (token.generated) {
    throw new Error(
      `'${path}' is generated by '${token.codec}' — version its anchor or its payload instead`,
    );
  }
  if (input.crossSet) {
    throw new Error(`'${input.writeSet}' has no '${path}' to version`);
  }
  const axes = [...document.getResolvers().values()]
    .map(versionAxis)
    .filter((axis) => axis !== undefined);
  const known = [...new Set(axes.flatMap((axis) => axis.order))];
  if (!known.includes(version)) {
    throw new Error(
      `no composition declares version '${version}' — ${known.length > 0 ? `known: ${known.join(', ')}` : "add a 'version' modifier to a resolver first"}`,
    );
  }
  const declaring = axes.filter((axis) => axis.order.includes(version));
  if (declaring.every((axis) => axis.order[0] === version)) return undefined;
  // The node is edited in place — only the entry changes, never an inherited `$type` or anything
  // else a token round-trip would restate.
  const files = structuredClone(document.getFiles());
  const tree = files[setFileName(token.set ?? DEFAULT_SET)];
  const node = tree ? getNodeAt(tree, token.path) : undefined;
  if (!node) throw new Error(`no node for '${path}' in its file`);
  const same =
    JSON.stringify(input.value) ===
    JSON.stringify(token.sourceValue ?? node.$value);
  const extensions = (node.$extensions ?? {}) as Record<string, unknown>;
  const entries = { ...(versionEntries(node) ?? {}) };
  if (same) delete entries[version];
  else entries[version] = input.value;
  if (Object.keys(entries).length > 0) extensions[VERSION_EXTENSION] = entries;
  else delete extensions[VERSION_EXTENSION];
  if (Object.keys(extensions).length > 0) node.$extensions = extensions;
  else delete node.$extensions;
  document.apply(restoreFiles(files));
  return {
    summary: same
      ? `${path}: '${version}' equals $value — its entry is removed`
      : `set ${path} = ${JSON.stringify(input.value)} for version '${version}'`,
  };
}
