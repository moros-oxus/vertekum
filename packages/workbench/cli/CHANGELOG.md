# @vertekum/cli

## 0.19.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.19.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.18.1

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.18.1
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.18.0

### Patch Changes

- [`e3181af`](https://github.com/moros-oxus/vertekum/commit/e3181af31f2d003f50dba6e07d341bb1f369aeac) Thanks [@tschemmer](https://github.com/tschemmer)! - A Figma model built from one composition names its hidden collections after the modifier alone — `sub-theme`, `version` — instead of `sub-theme/<composition>`, `version/<composition>`; a merged model keeps the suffix, and so does a copies collection whose bare name a set or a modifier's own collection already holds (with a notice). The agent skill says so.
- Updated dependencies []:
  - vertekum@0.3.0
  - @vertekum/core@0.18.0
  - @vertekum/server@0.3.0

## 0.17.0

### Minor Changes

- [`018da80`](https://github.com/moros-oxus/vertekum/commit/018da80ca323ed9a1bb2200c5ddd35aeaa84a8f8) Thanks [@tschemmer](https://github.com/tschemmer)! - Token versions: a token can carry a value per version beside its `$value` (`$extensions["org.vertekum.version"]`), with the composition's `version` modifier as the axis. Every version resolves as the collection projected onto it, so a colour-scheme file's token can differ between light and dark, and ramps regenerate per version with the same step names (pin the anchor with the new `anchorStep`; `ramp build` writes each stop's version entries). `check` validates every version (`version/unknown`, `version/invalid-value`, `version/no-axis`, `ramp/anchor-step-moved`). Terrazzo resolves each permutation against its version, and the Figma model keeps every variable's name and collection, aliasing hidden per-version entries in `version/<composition>`. New verbs: `token set --version` and `version retire`.

### Patch Changes

- Updated dependencies [[`018da80`](https://github.com/moros-oxus/vertekum/commit/018da80ca323ed9a1bb2200c5ddd35aeaa84a8f8)]:
  - @vertekum/core@0.17.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.16.0

### Patch Changes

- [`7ec637d`](https://github.com/moros-oxus/vertekum/commit/7ec637d3184e0bd376816ba347f489a912d3ff84) Thanks [@tschemmer](https://github.com/tschemmer)! - Figma model `draft.07`: alias edges and text-style members name their collection (`{ collection, name }`), and a new `modifiers: { <name>: { overrides: 'behind-set' } }` option keeps a modifier's overrides behind the set's variable. The set keeps the variable and aliases a hidden copy, one collection per composition (`<modifier>/<composition>`), so a new override never moves a variable a design file is bound to. Two behind-set modifiers chain. The agent skill documents running a theme variant (a sub-theme, a v2) side by side as an override-pattern modifier.
- Updated dependencies []:
  - vertekum@0.3.0
  - @vertekum/core@0.16.0
  - @vertekum/server@0.3.0

## 0.15.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.15.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.14.0

### Patch Changes

- [`0f3ab77`](https://github.com/moros-oxus/vertekum/commit/0f3ab77f67e942527b23a30ca5c6e160dbc390ae) Thanks [@tschemmer](https://github.com/tschemmer)! - Tokens can be retired with DTCG `$deprecated` (on a token or a group, inherited, `false` opts out): `check` warns `token/deprecated-reference` on every live use, `build --json` lists deprecated tokens, and the release diff reports a newly deprecated token as its own `deprecated` change (patch) with a Deprecated section in the changelog.
- Updated dependencies [[`0f3ab77`](https://github.com/moros-oxus/vertekum/commit/0f3ab77f67e942527b23a30ca5c6e160dbc390ae)]:
  - @vertekum/core@0.14.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.13.0

### Minor Changes

- [`d3f2b51`](https://github.com/moros-oxus/vertekum/commit/d3f2b51d2bfcdadc0063f70afc7186da780a9dc2) Thanks [@tschemmer](https://github.com/tschemmer)! - New `vertekum batch <file>` (or `-` for stdin): runs several commands — the curation verbs and contributed commands — against one in-memory project, validates the end state once and writes once. All or nothing: every line is parsed first, a failing command stops the batch, and nothing is written unless the whole batch passes, so `--dry-run` previews an entire sequence. Lines are written as on the command line; a JSON array of argument arrays also works.

### Patch Changes

- Updated dependencies [[`53c75b8`](https://github.com/moros-oxus/vertekum/commit/53c75b875003f3be8205b74dece8e768c03c8b0c)]:
  - @vertekum/core@0.13.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.12.1

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.12.1
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.12.0

### Patch Changes

- Updated dependencies [[`ca66a50`](https://github.com/moros-oxus/vertekum/commit/ca66a503d2b75baa8daf4703427ea92ca146a546)]:
  - @vertekum/core@0.12.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.11.0

### Patch Changes

- Updated dependencies [[`96388e3`](https://github.com/moros-oxus/vertekum/commit/96388e3570464734ea7d1001b0ead03c628dba12)]:
  - @vertekum/core@0.11.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.10.0

### Patch Changes

- [`b7b3c60`](https://github.com/moros-oxus/vertekum/commit/b7b3c600c41137ff194f6e6c509e0363f217964c) Thanks [@tschemmer](https://github.com/tschemmer)! - The system default config is now resolved before it is merged under a project's config, so a default written in the function form (`defineConfig((env) => ({ … }))`) applies instead of being merged as a function.
- Updated dependencies []:
  - vertekum@0.3.0
  - @vertekum/core@0.10.0
  - @vertekum/server@0.3.0

## 0.9.0

### Patch Changes

- Updated dependencies [[`28cbc56`](https://github.com/moros-oxus/vertekum/commit/28cbc56c44bcf5498aa1751f03c3ff04c4f7ae16)]:
  - @vertekum/core@0.9.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.8.0

### Patch Changes

- Updated dependencies [[`1db40a5`](https://github.com/moros-oxus/vertekum/commit/1db40a5da6dece6300cb5b47afccacf5a047c802)]:
  - @vertekum/core@0.8.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.7.0

### Patch Changes

- [`cdb5d66`](https://github.com/moros-oxus/vertekum/commit/cdb5d66f39485a8002351913d37deffc49303cb7) Thanks [@tschemmer](https://github.com/tschemmer)! - `vertekum watch` no longer misses a change saved immediately after it starts: it now announces `watching` only once every watcher is armed, rather than just before attaching them. A save landing in that window raised no event at all and was lost outright — rare on a fast machine, ordinary on a slow one.
- Updated dependencies []:
  - vertekum@0.3.0
  - @vertekum/core@0.7.0
  - @vertekum/server@0.3.0

## 0.6.0

### Patch Changes

- Updated dependencies [[`f5900fe`](https://github.com/moros-oxus/vertekum/commit/f5900fe07b46dfea7cf5e6fd23b2a31e4b8cc512)]:
  - @vertekum/core@0.6.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.5.0

### Minor Changes

- [`739344f`](https://github.com/moros-oxus/vertekum/commit/739344ffe4d80a9af1a6d503f2763714be62e8b8) Thanks [@tschemmer](https://github.com/tschemmer)! - `vertekum watch` reruns one ordered pass on every change — generators, then check, then the export targets — so an edited `.dfn`, schema or token file lands in the consumer's output without a manual rebuild. A contributed command declares itself a generator with `generator: { reads }`, and `describe` reports which commands are generators. A failed pass keeps the last good export output; `--json` emits one event per line.

### Patch Changes

- Updated dependencies [[`739344f`](https://github.com/moros-oxus/vertekum/commit/739344ffe4d80a9af1a6d503f2763714be62e8b8)]:
  - @vertekum/core@0.5.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.4.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.4.0
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.15

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.3.15
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.14

### Patch Changes

- [`0649de6`](https://github.com/moros-oxus/vertekum/commit/0649de64a8eeec61a64a03a982b622cd5addec17) Thanks [@tschemmer](https://github.com/tschemmer)! - A reference is now exactly one curly alias — a multi-brace string like `{a} {b}` is a plain value (typically shorthand for the command extension chain), never a single reference, so pure-reference shorthands reach `token add`/`token set` chain links instead of being swallowed. The kernel also seeds the exporter registry before extensions activate, retiring the get-or-create ritual: an exporter extension just get()s `EXPORTER_SERVICE` and registers, and `build` reports "no exporters registered" when the registry is empty.
- Updated dependencies [[`0649de6`](https://github.com/moros-oxus/vertekum/commit/0649de64a8eeec61a64a03a982b622cd5addec17)]:
  - @vertekum/core@0.3.14
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.13

### Patch Changes

- [`def7e25`](https://github.com/moros-oxus/vertekum/commit/def7e25d2a77f892b233f4b2c6fce4705d4f2a19) Thanks [@tschemmer](https://github.com/tschemmer)! - The command extension chain: `ctx.commands.extend(name, link)` joins the chain of an existing command. Links on `token add`/`token set` prepare values before the built-in transforms — parse a custom type's short form, infer a type from the tree and the value's shape, or refuse with the accepted forms — with an explicit `--type` always beating a proposal. Links on `build` present tokens at interchange, so a custom type reaches every exporter in a form the downstream tool renders. Links propose and never write; order follows the config's `extensions` array; options a link declares join the command's flag set.
- Updated dependencies [[`def7e25`](https://github.com/moros-oxus/vertekum/commit/def7e25d2a77f892b233f4b2c6fce4705d4f2a19)]:
  - @vertekum/core@0.3.13
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.12

### Patch Changes

- Updated dependencies [[`bcb1f46`](https://github.com/moros-oxus/vertekum/commit/bcb1f46b9491f24560d88d7a1b416bd13dd553a4)]:
  - @vertekum/core@0.3.12
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.11

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.3.11
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.10

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.3.10
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.9

### Patch Changes

- Updated dependencies [[`a35485a`](https://github.com/moros-oxus/vertekum/commit/a35485a227a9e94271b041bc020f8edf28e0137b)]:
  - @vertekum/core@0.3.9
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.8

### Patch Changes

- Updated dependencies [[`18e8a1f`](https://github.com/moros-oxus/vertekum/commit/18e8a1fd3343e7dc530188d0b6f094d1dbf92e06)]:
  - @vertekum/core@0.3.8
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.7

### Patch Changes

- [`f72a0a9`](https://github.com/moros-oxus/vertekum/commit/f72a0a9a01b9fa24c535aa3ad8c2259f77676c9c) Thanks [@tschemmer](https://github.com/tschemmer)! - Schema `match` grows brace alternation in the glob (`colors-{light,black}.json` — standard comma convention, everywhere globs are matched) and accepts an array of patterns (a file matches when any does).
- Updated dependencies [[`f72a0a9`](https://github.com/moros-oxus/vertekum/commit/f72a0a9a01b9fa24c535aa3ad8c2259f77676c9c)]:
  - @vertekum/core@0.3.7
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.6

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.3.6
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.5

### Patch Changes

- [`86eb7a3`](https://github.com/moros-oxus/vertekum/commit/86eb7a33302c84b0db6be1f5e9bb9b1cf77a4d8a) Thanks [@tschemmer](https://github.com/tschemmer)! - Collection files may live in subdirectories — directories are purely organizational. A set's name is its collection-relative path (`brands/brand-a`); reading walks recursively, writing creates and cleans up directories, schema `match` globs the relative path, and `vtk resolver -s` paths re-join the tail as the set name (resolutionOrder refs RFC 6901-escape nested names, tolerantly read either way).
- Updated dependencies [[`86eb7a3`](https://github.com/moros-oxus/vertekum/commit/86eb7a33302c84b0db6be1f5e9bb9b1cf77a4d8a)]:
  - @vertekum/core@0.3.5
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.4

### Patch Changes

- [`b00e906`](https://github.com/moros-oxus/vertekum/commit/b00e906bd3ad52056c6ac34fed920053f05404ec) Thanks [@tschemmer](https://github.com/tschemmer)! - Group codecs — one payload, many tokens: a leaf group carrying a registered codec key expands into generated child tokens (views with mutation refusal, exported via interchange; alias-resolving payloads). `ValidationInput` gains the raw collection `files` for validators whose subject is group data. First release of `@vertekum/ext-token-ramp`: colour ramps from a single brand anchor — fixed lightness ladder, chroma arched through the anchor in OKLCH, virtual (generated) and committed (`vertekum ramp build [--check]`) modes.
- Updated dependencies [[`b00e906`](https://github.com/moros-oxus/vertekum/commit/b00e906bd3ad52056c6ac34fed920053f05404ec)]:
  - @vertekum/core@0.3.4
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.3

### Patch Changes

- [`9cff445`](https://github.com/moros-oxus/vertekum/commit/9cff4459526a0900295b4c8f1f90460fe753b77f) Thanks [@tschemmer](https://github.com/tschemmer)! - A relative `--cwd` no longer breaks config loading (`ERR_INVALID_MODULE_SPECIFIER`): the working directory is absolutized before discovery and the config is imported by file URL, which also makes loading correct on Windows.
- Updated dependencies []:
  - vertekum@0.3.0
  - @vertekum/core@0.3.3
  - @vertekum/server@0.3.0

## 0.3.2

### Patch Changes

- [`b591cb5`](https://github.com/moros-oxus/vertekum/commit/b591cb59351c937c0405601eeeee89e33a418fa7) Thanks [@tschemmer](https://github.com/tschemmer)! - Extending the DTCG schema: patch documents (top-level `$extends` mapping `dtcg#` anchors to additive deltas) declare custom and compound types — tokens carry them directly in `$type`/`$value`, validated by the patched effective schema. Anchors derive from the binding in effect; bindings assemble across config and extension routes with last-wins `id` replacement and origins in `describe`. Extensions can also register token codecs (`'token-codec'` service) that materialize `$extensions`-carried generative payloads into ordinary tokens, and schema bindings (`'schema-bindings'` service) without a config entry.

- [`83f296c`](https://github.com/moros-oxus/vertekum/commit/83f296c742bd7b5be22f509b4430829b4032605c) Thanks [@tschemmer](https://github.com/tschemmer)! - Resolver curation verbs: `vtk resolver add/remove/push/pop/order/default/list` edit compositions from the command line — generic verbs over an address path (`-s [resolver/]set`, `-m [resolver/]modifier[/context]`), with single-resolver elision, creation confined to `add`, and closest-name suggestions on every refusal. `vtk` joins `vertekum` as a bin alias.
- Updated dependencies [[`b591cb5`](https://github.com/moros-oxus/vertekum/commit/b591cb59351c937c0405601eeeee89e33a418fa7), [`83f296c`](https://github.com/moros-oxus/vertekum/commit/83f296c742bd7b5be22f509b4430829b4032605c), [`44122ed`](https://github.com/moros-oxus/vertekum/commit/44122ed8327c4d39b55c8c45d194f423fed96289)]:
  - @vertekum/core@0.3.2
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.1

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.3.1
  - vertekum@0.3.0
  - @vertekum/server@0.3.0

## 0.3.0

### Patch Changes

- Updated dependencies [[`84172d2`](https://github.com/moros-oxus/vertekum/commit/84172d2ca90320b60ec4c42730a69c056631a81c)]:
  - @vertekum/core@0.3.0
  - vertekum@0.1.0
  - @vertekum/server@0.1.0

## 0.1.2

### Patch Changes

- Updated dependencies [[`9c0f093`](https://github.com/moros-oxus/vertekum/commit/9c0f093b5016c6c0ca9cb5b5fd48598718e698d9)]:
  - @vertekum/core@0.1.2
  - vertekum@0.1.0
  - @vertekum/server@0.1.0

## 0.1.1

### Patch Changes

- [`6f843f3`](https://github.com/moros-oxus/vertekum/commit/6f843f38d95059910b94057df55e8e553a7d4bc9) Thanks [@tschemmer](https://github.com/tschemmer)! - `vertekum init` now scaffolds a grouped agent-skill set (`.claude/skills/vertekum/…` — a tokens skill covering the full verb, schema, and value-notation surface, plus a release-workflow skill), and `init --skill` refreshes the skills alone without touching the config; skills you have edited (stamp line removed) are never overwritten.

- [`34b1157`](https://github.com/moros-oxus/vertekum/commit/34b1157546027442bf98437699ea3b9da45ebe86) Thanks [@tschemmer](https://github.com/tschemmer)! - Contributed CLI commands can now declare file artifacts on their `CommandResult` (`files`); the runner writes them, keeps `--dry-run` and `--json` faithful, and refuses paths outside the working directory.
- Updated dependencies [[`34b1157`](https://github.com/moros-oxus/vertekum/commit/34b1157546027442bf98437699ea3b9da45ebe86)]:
  - @vertekum/core@0.1.1
  - vertekum@0.1.0
  - @vertekum/server@0.1.0
