# @vertekum/ext-export-terrazzo

## 0.19.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.18.1

## 0.18.0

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

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [[`0f3ab77`](https://github.com/moros-oxus/vertekum/commit/0f3ab77f67e942527b23a30ca5c6e160dbc390ae)]:
  - @vertekum/core@0.14.0

## 0.13.0

### Patch Changes

- Updated dependencies [[`53c75b8`](https://github.com/moros-oxus/vertekum/commit/53c75b875003f3be8205b74dece8e768c03c8b0c)]:
  - @vertekum/core@0.13.0

## 0.12.1

### Patch Changes

- [`62e44af`](https://github.com/moros-oxus/vertekum/commit/62e44afcb9d6ef0700bea3e9f34fb1b67601a56f) Thanks [@tschemmer](https://github.com/tschemmer)! - CSS custom-property names keep their token's case (`color.neutral.A100` → `--color-neutral-A100`), in declarations and `var()` references alike, whatever the `variableName` passed to `@terrazzo/plugin-css` does.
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

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [[`28cbc56`](https://github.com/moros-oxus/vertekum/commit/28cbc56c44bcf5498aa1751f03c3ff04c4f7ae16)]:
  - @vertekum/core@0.9.0

## 0.8.0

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

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.4.0

## 0.3.15

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.3.15

## 0.3.14

### Patch Changes

- [`0649de6`](https://github.com/moros-oxus/vertekum/commit/0649de64a8eeec61a64a03a982b622cd5addec17) Thanks [@tschemmer](https://github.com/tschemmer)! - A reference is now exactly one curly alias — a multi-brace string like `{a} {b}` is a plain value (typically shorthand for the command extension chain), never a single reference, so pure-reference shorthands reach `token add`/`token set` chain links instead of being swallowed. The kernel also seeds the exporter registry before extensions activate, retiring the get-or-create ritual: an exporter extension just get()s `EXPORTER_SERVICE` and registers, and `build` reports "no exporters registered" when the registry is empty.
- Updated dependencies [[`0649de6`](https://github.com/moros-oxus/vertekum/commit/0649de64a8eeec61a64a03a982b622cd5addec17)]:
  - @vertekum/core@0.3.14

## 0.3.13

### Patch Changes

- Updated dependencies [[`def7e25`](https://github.com/moros-oxus/vertekum/commit/def7e25d2a77f892b233f4b2c6fce4705d4f2a19)]:
  - @vertekum/core@0.3.13

## 0.3.12

### Patch Changes

- Updated dependencies [[`bcb1f46`](https://github.com/moros-oxus/vertekum/commit/bcb1f46b9491f24560d88d7a1b416bd13dd553a4)]:
  - @vertekum/core@0.3.12

## 0.3.11

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.3.11

## 0.3.10

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.3.10

## 0.3.9

### Patch Changes

- Updated dependencies [[`a35485a`](https://github.com/moros-oxus/vertekum/commit/a35485a227a9e94271b041bc020f8edf28e0137b)]:
  - @vertekum/core@0.3.9

## 0.3.8

### Patch Changes

- Updated dependencies [[`18e8a1f`](https://github.com/moros-oxus/vertekum/commit/18e8a1fd3343e7dc530188d0b6f094d1dbf92e06)]:
  - @vertekum/core@0.3.8

## 0.3.7

### Patch Changes

- Updated dependencies [[`f72a0a9`](https://github.com/moros-oxus/vertekum/commit/f72a0a9a01b9fa24c535aa3ad8c2259f77676c9c)]:
  - @vertekum/core@0.3.7

## 0.3.6

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.3.6

## 0.3.5

### Patch Changes

- Updated dependencies [[`86eb7a3`](https://github.com/moros-oxus/vertekum/commit/86eb7a33302c84b0db6be1f5e9bb9b1cf77a4d8a)]:
  - @vertekum/core@0.3.5

## 0.3.4

### Patch Changes

- Updated dependencies [[`b00e906`](https://github.com/moros-oxus/vertekum/commit/b00e906bd3ad52056c6ac34fed920053f05404ec)]:
  - @vertekum/core@0.3.4

## 0.3.3

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.3.3

## 0.3.2

### Patch Changes

- Updated dependencies [[`b591cb5`](https://github.com/moros-oxus/vertekum/commit/b591cb59351c937c0405601eeeee89e33a418fa7), [`83f296c`](https://github.com/moros-oxus/vertekum/commit/83f296c742bd7b5be22f509b4430829b4032605c), [`44122ed`](https://github.com/moros-oxus/vertekum/commit/44122ed8327c4d39b55c8c45d194f423fed96289)]:
  - @vertekum/core@0.3.2

## 0.3.1

### Patch Changes

- Updated dependencies []:
  - @vertekum/core@0.3.1

## 0.3.0

### Minor Changes

- The coordinated wave: every published package moves in lockstep from here (core additionally gains affixed scale names — `evaluateScale` prefix/suffix).

### Patch Changes

- Updated dependencies [[`84172d2`](https://github.com/moros-oxus/vertekum/commit/84172d2ca90320b60ec4c42730a69c056631a81c)]:
  - @vertekum/core@0.3.0

## 0.1.2

### Patch Changes

- Updated dependencies [[`9c0f093`](https://github.com/moros-oxus/vertekum/commit/9c0f093b5016c6c0ca9cb5b5fd48598718e698d9)]:
  - @vertekum/core@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [[`34b1157`](https://github.com/moros-oxus/vertekum/commit/34b1157546027442bf98437699ea3b9da45ebe86)]:
  - @vertekum/core@0.1.1
