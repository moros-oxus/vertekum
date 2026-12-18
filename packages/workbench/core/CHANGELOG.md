# @vertekum/core

## 0.19.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.18.0

## 0.17.0

### Minor Changes

- [`018da80`](https://github.com/moros-oxus/vertekum/commit/018da80ca323ed9a1bb2200c5ddd35aeaa84a8f8) Thanks [@tschemmer](https://github.com/tschemmer)! - Token versions: a token can carry a value per version beside its `$value` (`$extensions["org.vertekum.version"]`), with the composition's `version` modifier as the axis. Every version resolves as the collection projected onto it, so a colour-scheme file's token can differ between light and dark, and ramps regenerate per version with the same step names (pin the anchor with the new `anchorStep`; `ramp build` writes each stop's version entries). `check` validates every version (`version/unknown`, `version/invalid-value`, `version/no-axis`, `ramp/anchor-step-moved`). Terrazzo resolves each permutation against its version, and the Figma model keeps every variable's name and collection, aliasing hidden per-version entries in `version/<composition>`. New verbs: `token set --version` and `version retire`.

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.15.0

## 0.14.0

### Patch Changes

- [`0f3ab77`](https://github.com/moros-oxus/vertekum/commit/0f3ab77f67e942527b23a30ca5c6e160dbc390ae) Thanks [@tschemmer](https://github.com/tschemmer)! - Tokens can be retired with DTCG `$deprecated` (on a token or a group, inherited, `false` opts out): `check` warns `token/deprecated-reference` on every live use, `build --json` lists deprecated tokens, and the release diff reports a newly deprecated token as its own `deprecated` change (patch) with a Deprecated section in the changelog.
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.14.0

## 0.13.0

### Minor Changes

- [`53c75b8`](https://github.com/moros-oxus/vertekum/commit/53c75b875003f3be8205b74dece8e768c03c8b0c) Thanks [@tschemmer](https://github.com/tschemmer)! - Token verbs address a token in a set: `token add --set` only refuses a path the target set already holds, so a brand override of a shared path can be added; `token set` and `token remove` take `--set`, and `token move` takes `--from`; a path held by several sets without the flag is refused, naming them (it used to act on the first match). `token set --set` on a set that lacks the path creates the override there. Saves write only the files that changed, each in its own source key order, so a padded `"050"` no longer moves after `"100"`.

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.13.0

## 0.12.1

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.12.1

## 0.12.0

### Patch Changes

- [`ca66a50`](https://github.com/moros-oxus/vertekum/commit/ca66a503d2b75baa8daf4703427ea92ca146a546) Thanks [@tschemmer](https://github.com/tschemmer)! - A group codec's context gains `target(value)`: the path of the token at the end of an alias chain, when a value-position JSON Pointer can address it — so a generated token can borrow part of another token's value instead of copying it.
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.12.0

## 0.11.0

### Minor Changes

- [`96388e3`](https://github.com/moros-oxus/vertekum/commit/96388e3570464734ea7d1001b0ead03c628dba12) Thanks [@tschemmer](https://github.com/tschemmer)! - A group codec's stops now generate beside authored children: a real child of the carrier group overrides the generated token it names instead of switching the whole group off, and `token set` on a generated token writes that override (`token remove` on it brings the generated token back).

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.10.0

## 0.9.0

### Minor Changes

- [`28cbc56`](https://github.com/moros-oxus/vertekum/commit/28cbc56c44bcf5498aa1751f03c3ff04c4f7ae16) Thanks [@tschemmer](https://github.com/tschemmer)! - Every exporter now receives a prepared input: generated tokens (colour ramps) resolve their references in their own file and compositions first, so each brand's ramp follows its own anchor; custom types arrive lowered to standard DTCG types through the new `TYPE_LOWERING_SERVICE`, with `build` chain presentations answering per exporter (`InterchangePresentationContext.exporter`); `check` warns when two modifiers override the same path (`resolver/shared-override`); `describe` lists lowered types; `modifierOwners` and `exportPath` are exported.

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.9.0

## 0.8.0

### Minor Changes

- [`1db40a5`](https://github.com/moros-oxus/vertekum/commit/1db40a5da6dece6300cb5b47afccacf5a047c802) Thanks [@tschemmer](https://github.com/tschemmer)! - A figma target may name several `compositions`, merged into one `figma.model.json`: collections that resolve identically are untouched, ones that differ gain a mode per composition, and moded collections take the (composition, context) pairs that exist. The model records `source.target`, `source.compositions` and per-collection `modeSources`; the contract is now `draft.02`.

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.7.0

## 0.6.0

### Minor Changes

- [`f5900fe`](https://github.com/moros-oxus/vertekum/commit/f5900fe07b46dfea7cf5e6fd23b2a31e4b8cc512) Thanks [@tschemmer](https://github.com/tschemmer)! - Tokens and groups can carry notes for documentation, agents and MCP: `@vertekum/ext-token-docs` stores one note per configured category under `org.vertekum.docs`, written while a token is created or changed (`token add … --comment "…"`) or through `docs set|show|remove`. Core now preserves every `$extensions` key verbatim — the old allow-list silently dropped unrecognised `org.vertekum.*` keys whenever a node was rewritten — and a command-chain link can read the invocation's options and attach `$extensions` data through `ValueProposal.extensions`.

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.6.0

## 0.5.0

### Minor Changes

- [`739344f`](https://github.com/moros-oxus/vertekum/commit/739344ffe4d80a9af1a6d503f2763714be62e8b8) Thanks [@tschemmer](https://github.com/tschemmer)! - `vertekum watch` reruns one ordered pass on every change — generators, then check, then the export targets — so an edited `.dfn`, schema or token file lands in the consumer's output without a manual rebuild. A contributed command declares itself a generator with `generator: { reads }`, and `describe` reports which commands are generators. A failed pass keeps the last good export output; `--json` emits one event per line.

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.4.0

## 0.3.15

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.15

## 0.3.14

### Patch Changes

- [`0649de6`](https://github.com/moros-oxus/vertekum/commit/0649de64a8eeec61a64a03a982b622cd5addec17) Thanks [@tschemmer](https://github.com/tschemmer)! - A reference is now exactly one curly alias — a multi-brace string like `{a} {b}` is a plain value (typically shorthand for the command extension chain), never a single reference, so pure-reference shorthands reach `token add`/`token set` chain links instead of being swallowed. The kernel also seeds the exporter registry before extensions activate, retiring the get-or-create ritual: an exporter extension just get()s `EXPORTER_SERVICE` and registers, and `build` reports "no exporters registered" when the registry is empty.
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.14

## 0.3.13

### Patch Changes

- [`def7e25`](https://github.com/moros-oxus/vertekum/commit/def7e25d2a77f892b233f4b2c6fce4705d4f2a19) Thanks [@tschemmer](https://github.com/tschemmer)! - The command extension chain: `ctx.commands.extend(name, link)` joins the chain of an existing command. Links on `token add`/`token set` prepare values before the built-in transforms — parse a custom type's short form, infer a type from the tree and the value's shape, or refuse with the accepted forms — with an explicit `--type` always beating a proposal. Links on `build` present tokens at interchange, so a custom type reaches every exporter in a form the downstream tool renders. Links propose and never write; order follows the config's `extensions` array; options a link declares join the command's flag set.
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.13

## 0.3.12

### Patch Changes

- [`bcb1f46`](https://github.com/moros-oxus/vertekum/commit/bcb1f46b9491f24560d88d7a1b416bd13dd553a4) Thanks [@tschemmer](https://github.com/tschemmer)! - A configured schema that compiles but crashes during validation (a ref cycle, a validator too large for the stack) now surfaces as a `schema/invalid-schema` diagnostic naming the binding and file instead of taking every command down — so `schema build` can always regenerate a broken artifact. The builder's emit dedupe also hoists subtrees repeated as a single shared object reference, which previously escaped structural sharing entirely.
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.12

## 0.3.11

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.11

## 0.3.10

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.10

## 0.3.9

### Patch Changes

- [`a35485a`](https://github.com/moros-oxus/vertekum/commit/a35485a227a9e94271b041bc020f8edf28e0137b) Thanks [@tschemmer](https://github.com/tschemmer)! - A group codec's carrier may hold a `$root` token — the root parses as the group's own value and the generated children appear beside it (previously such a group silently generated nothing). `ramp build` now emits every computed stop as `data.ramps` under `--json`, making `--dry-run --json` a first-class value source.
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.9

## 0.3.8

### Patch Changes

- [`18e8a1f`](https://github.com/moros-oxus/vertekum/commit/18e8a1fd3343e7dc530188d0b6f094d1dbf92e06) Thanks [@tschemmer](https://github.com/tschemmer)! - `{group}` references resolve to the group's `$root` token, as the spec intends — `$root` never appears in a reference (the format schema forbids `$` segments), exactly as it never appears in an exported name. Previously a `$root` token could not be legally referenced at all.
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.8

## 0.3.7

### Patch Changes

- [`f72a0a9`](https://github.com/moros-oxus/vertekum/commit/f72a0a9a01b9fa24c535aa3ad8c2259f77676c9c) Thanks [@tschemmer](https://github.com/tschemmer)! - Schema `match` grows brace alternation in the glob (`colors-{light,black}.json` — standard comma convention, everywhere globs are matched) and accepts an array of patterns (a file matches when any does).
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.7

## 0.3.6

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.6

## 0.3.5

### Patch Changes

- [`86eb7a3`](https://github.com/moros-oxus/vertekum/commit/86eb7a33302c84b0db6be1f5e9bb9b1cf77a4d8a) Thanks [@tschemmer](https://github.com/tschemmer)! - Collection files may live in subdirectories — directories are purely organizational. A set's name is its collection-relative path (`brands/brand-a`); reading walks recursively, writing creates and cleans up directories, schema `match` globs the relative path, and `vtk resolver -s` paths re-join the tail as the set name (resolutionOrder refs RFC 6901-escape nested names, tolerantly read either way).
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.5

## 0.3.4

### Patch Changes

- [`b00e906`](https://github.com/moros-oxus/vertekum/commit/b00e906bd3ad52056c6ac34fed920053f05404ec) Thanks [@tschemmer](https://github.com/tschemmer)! - Group codecs — one payload, many tokens: a leaf group carrying a registered codec key expands into generated child tokens (views with mutation refusal, exported via interchange; alias-resolving payloads). `ValidationInput` gains the raw collection `files` for validators whose subject is group data. First release of `@vertekum/ext-token-ramp`: colour ramps from a single brand anchor — fixed lightness ladder, chroma arched through the anchor in OKLCH, virtual (generated) and committed (`vertekum ramp build [--check]`) modes.
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.4

## 0.3.3

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.3

## 0.3.2

### Patch Changes

- [`b591cb5`](https://github.com/moros-oxus/vertekum/commit/b591cb59351c937c0405601eeeee89e33a418fa7) Thanks [@tschemmer](https://github.com/tschemmer)! - Extending the DTCG schema: patch documents (top-level `$extends` mapping `dtcg#` anchors to additive deltas) declare custom and compound types — tokens carry them directly in `$type`/`$value`, validated by the patched effective schema. Anchors derive from the binding in effect; bindings assemble across config and extension routes with last-wins `id` replacement and origins in `describe`. Extensions can also register token codecs (`'token-codec'` service) that materialize `$extensions`-carried generative payloads into ordinary tokens, and schema bindings (`'schema-bindings'` service) without a config entry.

- [`83f296c`](https://github.com/moros-oxus/vertekum/commit/83f296c742bd7b5be22f509b4430829b4032605c) Thanks [@tschemmer](https://github.com/tschemmer)! - Resolver curation verbs: `vtk resolver add/remove/push/pop/order/default/list` edit compositions from the command line — generic verbs over an address path (`-s [resolver/]set`, `-m [resolver/]modifier[/context]`), with single-resolver elision, creation confined to `add`, and closest-name suggestions on every refusal. `vtk` joins `vertekum` as a bin alias.

- [`44122ed`](https://github.com/moros-oxus/vertekum/commit/44122ed8327c4d39b55c8c45d194f423fed96289) Thanks [@tschemmer](https://github.com/tschemmer)! - `vertekum check` now warns (`resolver/unreferenced-set`) when a token set is referenced by no composition — its tokens were validated but reached no output. Flat projects (no resolvers) are unaffected.
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.2

## 0.3.1

### Patch Changes

- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.1

## 0.3.0

### Minor Changes

- The coordinated wave: every published package moves in lockstep from here (core additionally gains affixed scale names — `evaluateScale` prefix/suffix).

### Patch Changes

- [`84172d2`](https://github.com/moros-oxus/vertekum/commit/84172d2ca90320b60ec4c42730a69c056631a81c) Thanks [@tschemmer](https://github.com/tschemmer)! - Affixed scales: a parenthesized formula may carry word fragments on either or both ends — `(2-4)xs` → `2xs 3xs 4xs`, `xs(2-4)`, `x(2-8/2)s` — with the full formula grammar (geometric ratios, quantization, zero-pad) available inside the parentheses. `evaluateScale` gains optional `prefix`/`suffix`; affixes wrap the names while values stay numeric. The additive step is now optional: `2-4` means `2-4/1`.
- Updated dependencies []:
  - @vertekum/schema-dtcg@0.3.0

## 0.1.2

### Patch Changes

- [`9c0f093`](https://github.com/moros-oxus/vertekum/commit/9c0f093b5016c6c0ca9cb5b5fd48598718e698d9) Thanks [@tschemmer](https://github.com/tschemmer)! - Adds `evaluateScale` — the shared authority for generating a scale's names and values: stepped and multiplied (geometric) forms, fractional factors, quantization to a nearest multiple, zero-padded names, and reported collisions.

## 0.1.1

### Patch Changes

- [`34b1157`](https://github.com/moros-oxus/vertekum/commit/34b1157546027442bf98437699ea3b9da45ebe86) Thanks [@tschemmer](https://github.com/tschemmer)! - Contributed CLI commands can now declare file artifacts on their `CommandResult` (`files`); the runner writes them, keeps `--dry-run` and `--json` faithful, and refuses paths outside the working directory.
