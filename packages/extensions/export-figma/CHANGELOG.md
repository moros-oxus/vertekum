# @vertekum/ext-export-figma

## 0.19.0

### Minor Changes

- [`f17c7be`](https://github.com/moros-oxus/vertekum/commit/f17c7bef580b0bc149411f4656a97ad1cd18129c) Thanks [@tschemmer](https://github.com/tschemmer)! - The Figma model moves to contract `draft.08`. A merged model can set the composition once: `options.compositions.behind` puts every value that differs between compositions behind one hidden collection with a mode per composition, so each other collection keeps its names and only its own modes. Variables can say which design-tool pickers offer them: `options.scopes` rules match variable names and set `scopes`; `scopes` is now optional (absent = not set, `[]` = no picker).

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.19.0

## 0.18.1

### Patch Changes

- [`963e5cd`](https://github.com/moros-oxus/vertekum/commit/963e5cd7434c75419db45cd7af6c15152b08e442) Thanks [@tschemmer](https://github.com/tschemmer)! - Shadows export as effect styles a design tool can apply directly: every layer is indexed (`0/color`, a one-layer shadow included), the colour is sRGB `{r,g,b,a}` like a COLOR variable, lengths are px strings, and a member authored as a reference to a variable is bound to it — so a shadow follows a mode and stays one style across compositions. Style lengths authored in rem now come out in px (a `1rem` font size is `"16px"`); an `em` letter spacing stays `em`.
- Updated dependencies []:
  - @vertekum/core@0.18.1

## 0.18.0

### Minor Changes

- [`e3181af`](https://github.com/moros-oxus/vertekum/commit/e3181af31f2d003f50dba6e07d341bb1f369aeac) Thanks [@tschemmer](https://github.com/tschemmer)! - A Figma model built from one composition names its hidden collections after the modifier alone — `sub-theme`, `version` — instead of `sub-theme/<composition>`, `version/<composition>`; a merged model keeps the suffix, and so does a copies collection whose bare name a set or a modifier's own collection already holds (with a notice). The agent skill says so.

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.18.0

## 0.17.0

### Minor Changes

- [`018da80`](https://github.com/moros-oxus/vertekum/commit/018da80ca323ed9a1bb2200c5ddd35aeaa84a8f8) Thanks [@tschemmer](https://github.com/tschemmer)! - Token versions: a token can carry a value per version beside its `$value` (`$extensions["org.vertekum.version"]`), with the composition's `version` modifier as the axis. Every version resolves as the collection projected onto it, so a colour-scheme file's token can differ between light and dark, and ramps regenerate per version with the same step names (pin the anchor with the new `anchorStep`; `ramp build` writes each stop's version entries). `check` validates every version (`version/unknown`, `version/invalid-value`, `version/no-axis`, `ramp/anchor-step-moved`). Terrazzo resolves each permutation against its version, and the Figma model keeps every variable's name and collection, aliasing hidden per-version entries in `version/<composition>`. New verbs: `token set --version` and `version retire`.

### Patch Changes

- Updated dependencies [[`018da80`](https://github.com/moros-oxus/vertekum/commit/018da80ca323ed9a1bb2200c5ddd35aeaa84a8f8)]:
  - @vertekum/core@0.17.0

## 0.16.0

### Minor Changes

- [`7ec637d`](https://github.com/moros-oxus/vertekum/commit/7ec637d3184e0bd376816ba347f489a912d3ff84) Thanks [@tschemmer](https://github.com/tschemmer)! - Figma model `draft.07`: alias edges and text-style members name their collection (`{ collection, name }`), and a new `modifiers: { <name>: { overrides: 'behind-set' } }` option keeps a modifier's overrides behind the set's variable. The set keeps the variable and aliases a hidden copy, one collection per composition (`<modifier>/<composition>`), so a new override never moves a variable a design file is bound to. Two behind-set modifiers chain. The agent skill documents running a theme variant (a sub-theme, a v2) side by side as an override-pattern modifier.

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.16.0

## 0.15.0

### Minor Changes

- [`1909d93`](https://github.com/moros-oxus/vertekum/commit/1909d93109e0de1a67b75be110b212540bd6a837) Thanks [@tschemmer](https://github.com/tschemmer)! - A line-height token referenced by text styles is exported as a px variable (the style's font size × the multiplier, per mode, rounded to 2 decimals), and the text style binds its line height to it, so a style whose compositions differ in line height stays shared. The Figma model is contract `draft.06`.

### Patch Changes

- [`1909d93`](https://github.com/moros-oxus/vertekum/commit/1909d93109e0de1a67b75be110b212540bd6a837) Thanks [@tschemmer](https://github.com/tschemmer)! - A text style member that references a token whose own value is a reference (`"{font.weight.bold}"`) is now bound to that token's variable, so the style is no longer split per composition, and a font size referencing a dimension token now names its variable.
- Updated dependencies []:
  - @vertekum/core@0.15.0

## 0.14.0

### Minor Changes

- [`0f3ab77`](https://github.com/moros-oxus/vertekum/commit/0f3ab77f67e942527b23a30ca5c6e160dbc390ae) Thanks [@tschemmer](https://github.com/tschemmer)! - The Figma model contract moves to `draft.05`: a deprecated token's variables and style carry `deprecated` (the `$deprecated` reason, or `""`), so a design-tool consumer can mark them instead of hiding them.

- [`a3ee32c`](https://github.com/moros-oxus/vertekum/commit/a3ee32cc69dc07d40b6bbe987f856d6c530c2450) Thanks [@tschemmer](https://github.com/tschemmer)! - A merged model no longer splits a text style per composition when its compositions differ only in members the style binds (font family, size, weight, px letter spacing): the style is emitted once, unprefixed, and follows the design file's mode. A style member names `variable` only when that variable exists in the model.

### Patch Changes

- Updated dependencies [[`0f3ab77`](https://github.com/moros-oxus/vertekum/commit/0f3ab77f67e942527b23a30ca5c6e160dbc390ae)]:
  - @vertekum/core@0.14.0

## 0.13.0

### Patch Changes

- Updated dependencies [[`53c75b8`](https://github.com/moros-oxus/vertekum/commit/53c75b875003f3be8205b74dece8e768c03c8b0c)]:
  - @vertekum/core@0.13.0

## 0.12.1

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.12.1

## 0.12.0

### Patch Changes

- Updated dependencies [[`ca66a50`](https://github.com/moros-oxus/vertekum/commit/ca66a503d2b75baa8daf4703427ea92ca146a546)]:
  - @vertekum/core@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [[`96388e3`](https://github.com/moros-oxus/vertekum/commit/96388e3570464734ea7d1001b0ead03c628dba12)]:
  - @vertekum/core@0.11.0

## 0.10.0

### Minor Changes

- [`6e92a14`](https://github.com/moros-oxus/vertekum/commit/6e92a14ae4ece50eac0ba499adc0ebd6017a603a) Thanks [@tschemmer](https://github.com/tschemmer)! - A merged Figma model no longer leaves a composition's modes blank for a variable that composition lacks: they alias a typed "not available" sentinel (`NOT_AVAILABLE/COLOR` in magenta, `/FLOAT`, `/STRING`, `/BOOLEAN`) in its own collection, named in `source.notAvailable` — a visible marker in the design tool and a signal for write-back. The contract is now `draft.04`.

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.10.0

## 0.9.0

### Minor Changes

- [`28cbc56`](https://github.com/moros-oxus/vertekum/commit/28cbc56c44bcf5498aa1751f03c3ff04c4f7ae16) Thanks [@tschemmer](https://github.com/tschemmer)! - The Figma model's structure now comes from the resolvers' files, never from values: a modifier's collection holds every path its contexts' files define, several compositions share a collection exactly when they draw it from the same files, and a value edit no longer moves variables or modes. `$root` never reaches a variable name, each variable records per-mode `sources`, and `source.fingerprint` hashes the model's content; the contract is now `draft.03`.

### Patch Changes

- Updated dependencies [[`28cbc56`](https://github.com/moros-oxus/vertekum/commit/28cbc56c44bcf5498aa1751f03c3ff04c4f7ae16)]:
  - @vertekum/core@0.9.0

## 0.8.0

### Minor Changes

- [`1db40a5`](https://github.com/moros-oxus/vertekum/commit/1db40a5da6dece6300cb5b47afccacf5a047c802) Thanks [@tschemmer](https://github.com/tschemmer)! - A figma target may name several `compositions`, merged into one `figma.model.json`: collections that resolve identically are untouched, ones that differ gain a mode per composition, and moded collections take the (composition, context) pairs that exist. The model records `source.target`, `source.compositions` and per-collection `modeSources`; the contract is now `draft.02`.

### Patch Changes

- Updated dependencies [[`1db40a5`](https://github.com/moros-oxus/vertekum/commit/1db40a5da6dece6300cb5b47afccacf5a047c802)]:
  - @vertekum/core@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [[`f5900fe`](https://github.com/moros-oxus/vertekum/commit/f5900fe07b46dfea7cf5e6fd23b2a31e4b8cc512)]:
  - @vertekum/core@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [[`739344f`](https://github.com/moros-oxus/vertekum/commit/739344ffe4d80a9af1a6d503f2763714be62e8b8)]:
  - @vertekum/core@0.5.0

## 0.4.0

### Minor Changes

- [`2930833`](https://github.com/moros-oxus/vertekum/commit/29308335dafc9d2951722cba37b2c5bf264168ff) Thanks [@tschemmer](https://github.com/tschemmer)! - `figma.model.json` now carries a string contract version (`"version": "draft.01"`) instead of the integer `1`; readers pinned to `1` must accept `draft.01`.

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.4.0

## 0.3.15

### Patch Changes

- [`b1819c0`](https://github.com/moros-oxus/vertekum/commit/b1819c0f31411bf73a4fe9854b90ee73f8e3e36d) Thanks [@tschemmer](https://github.com/tschemmer)! - New extension: the `figma` exporter resolves a composition into a Figma-shaped model — each resolver set a single-mode collection, each modifier a collection whose contexts are its modes; references as alias edges; typography and shadows as styles with member-variable bindings; every variable carrying both the Figma-typed value and the verbatim DTCG source. Emitted as a versioned `figma.model.json` (JSON Schema shipped), with pluggable dialect writers in target options (`FigmaDialect` — pure model-to-files functions contributed as packages, the terrazzo-plugin pattern). Custom types plug in via `options.types` contributors.
- Updated dependencies []:
  - @vertekum/core@0.3.15
