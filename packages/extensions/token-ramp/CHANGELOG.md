# @vertekum/ext-token-ramp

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

- [`62e44af`](https://github.com/moros-oxus/vertekum/commit/62e44afcb9d6ef0700bea3e9f34fb1b67601a56f) Thanks [@tschemmer](https://github.com/tschemmer)! - `match` alpha twins are stored in oklch like every other ramp stop — still solved in the gamut's RGB space, at a precision that converts back within half a channel step — and a twin with no chroma is written with hue 0 instead of the conversion's noise.
- Updated dependencies []:
  - @vertekum/core@0.12.1

## 0.12.0

### Minor Changes

- [`ca66a50`](https://github.com/moros-oxus/vertekum/commit/ca66a503d2b75baa8daf4703427ea92ca146a546) Thanks [@tschemmer](https://github.com/tschemmer)! - Ramps can generate a translucent twin series (`color.red.A100` beside `color.red.100`) with the payload's new `alpha` option, in three modes: `solid` (the solid stop at a stepped opacity), `anchor` (the anchor at a stepped opacity), and `match` (the colour that, laid over a background, reproduces the solid stop). Twins that are exactly the anchor's colour borrow it by JSON Pointer. Alpha defaults layer through settings and profiles; `check` reports `ramp/missing-background`, `ramp/unresolved-background` and `ramp/alpha-gamut`. `computeRamp`'s stop type widens to include pointer-linked and RGB-stored stops.

### Patch Changes

- Updated dependencies [[`ca66a50`](https://github.com/moros-oxus/vertekum/commit/ca66a503d2b75baa8daf4703427ea92ca146a546)]:
  - @vertekum/core@0.12.0

## 0.11.0

### Minor Changes

- [`96388e3`](https://github.com/moros-oxus/vertekum/commit/96388e3570464734ea7d1001b0ead03c628dba12) Thanks [@tschemmer](https://github.com/tschemmer)! - Ramp stops can be overridden: a hand-written stop replaces only itself while the rest keep generating. `ramp build` marks the stops it writes (`"org.vertekum.generate/ramp": "committed"`) and keeps overrides; `--check` ignores them; `data.ramps` reports effective stops and an `overridden` list; `ramp/unknown-stop` warns about a child that names no step. A ramp committed by an earlier version has unmarked stops, which now read as overrides — delete them and run `ramp build` again.

### Patch Changes

- Updated dependencies [[`96388e3`](https://github.com/moros-oxus/vertekum/commit/96388e3570464734ea7d1001b0ead03c628dba12)]:
  - @vertekum/core@0.11.0

## 0.10.0

### Minor Changes

- [`c235ed0`](https://github.com/moros-oxus/vertekum/commit/c235ed01dd4c0143ac5812f0eac03bedeb3d9b86) Thanks [@tschemmer](https://github.com/tschemmer)! - A ramp whose anchor is authored as a reference (`"anchor": "{brand.accent}"`) now keeps that reference on the anchor's step, so the step is an alias to the named colour in every output — a `var()` in CSS, an alias in a Figma model — instead of a copy of its value. The colours are unchanged; an anchor written as a colour is still carried verbatim. Committed ramps built before this report stale under `ramp build --check` until rebuilt.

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

### Minor Changes

- [`9cec3e8`](https://github.com/moros-oxus/vertekum/commit/9cec3e8ad3b756e1d2ff4907715b727978979eb0) Thanks [@tschemmer](https://github.com/tschemmer)! - Generated ramp stops are now mapped into a target gamut instead of storing whatever chroma the arch produced. A new `gamut` setting — `srgb` (default), `display-p3`, or `none` for the previous behaviour — resolves through the usual chain of settings, profile and payload, holding lightness and hue and reducing chroma to the gamut boundary. A stop's `hex` is derived from the mapped colour, so it and `components` no longer describe different colours. The anchor's own step is still carried verbatim and is never mapped.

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

- [`a35485a`](https://github.com/moros-oxus/vertekum/commit/a35485a227a9e94271b041bc020f8edf28e0137b) Thanks [@tschemmer](https://github.com/tschemmer)! - A group codec's carrier may hold a `$root` token — the root parses as the group's own value and the generated children appear beside it (previously such a group silently generated nothing). `ramp build` now emits every computed stop as `data.ramps` under `--json`, making `--dry-run --json` a first-class value source.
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

- [`96145e3`](https://github.com/moros-oxus/vertekum/commit/96145e3894d53b4a9cc95e3c64a3e79c4eca365a) Thanks [@tschemmer](https://github.com/tschemmer)! - Multi-brand ramp physics: settings gain `profiles` (named partials — a brand's ladder, a tweaked curve) and `defaultProfile`; a ramp payload selects one with `profile`. Resolution is per field through defaults ← settings ← profile ← payload, ladders merging by step key; an unknown profile is `ramp/unknown-profile`, never a silent fallback.
- Updated dependencies []:
  - @vertekum/core@0.3.6

## 0.3.5

### Patch Changes

- Updated dependencies [[`86eb7a3`](https://github.com/moros-oxus/vertekum/commit/86eb7a33302c84b0db6be1f5e9bb9b1cf77a4d8a)]:
  - @vertekum/core@0.3.5

## 0.3.4

### Patch Changes

- [`b00e906`](https://github.com/moros-oxus/vertekum/commit/b00e906bd3ad52056c6ac34fed920053f05404ec) Thanks [@tschemmer](https://github.com/tschemmer)! - Group codecs — one payload, many tokens: a leaf group carrying a registered codec key expands into generated child tokens (views with mutation refusal, exported via interchange; alias-resolving payloads). `ValidationInput` gains the raw collection `files` for validators whose subject is group data. First release of `@vertekum/ext-token-ramp`: colour ramps from a single brand anchor — fixed lightness ladder, chroma arched through the anchor in OKLCH, virtual (generated) and committed (`vertekum ramp build [--check]`) modes.
- Updated dependencies [[`b00e906`](https://github.com/moros-oxus/vertekum/commit/b00e906bd3ad52056c6ac34fed920053f05404ec)]:
  - @vertekum/core@0.3.4
