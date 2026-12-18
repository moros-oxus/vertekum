# @vertekum/figma-dialect-microsoft

## 0.19.0

### Patch Changes

- Updated dependencies [[`f17c7be`](https://github.com/moros-oxus/vertekum/commit/f17c7bef580b0bc149411f4656a97ad1cd18129c)]:
  - @vertekum/ext-export-figma@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [[`963e5cd`](https://github.com/moros-oxus/vertekum/commit/963e5cd7434c75419db45cd7af6c15152b08e442)]:
  - @vertekum/ext-export-figma@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [[`e3181af`](https://github.com/moros-oxus/vertekum/commit/e3181af31f2d003f50dba6e07d341bb1f369aeac)]:
  - @vertekum/ext-export-figma@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [[`018da80`](https://github.com/moros-oxus/vertekum/commit/018da80ca323ed9a1bb2200c5ddd35aeaa84a8f8)]:
  - @vertekum/ext-export-figma@0.17.0

## 0.16.0

### Minor Changes

- [`7ec637d`](https://github.com/moros-oxus/vertekum/commit/7ec637d3184e0bd376816ba347f489a912d3ff84) Thanks [@tschemmer](https://github.com/tschemmer)! - Figma model `draft.07`: alias edges and text-style members name their collection (`{ collection, name }`), and a new `modifiers: { <name>: { overrides: 'behind-set' } }` option keeps a modifier's overrides behind the set's variable. The set keeps the variable and aliases a hidden copy, one collection per composition (`<modifier>/<composition>`), so a new override never moves a variable a design file is bound to. Two behind-set modifiers chain. The agent skill documents running a theme variant (a sub-theme, a v2) side by side as an override-pattern modifier.

### Patch Changes

- Updated dependencies [[`7ec637d`](https://github.com/moros-oxus/vertekum/commit/7ec637d3184e0bd376816ba347f489a912d3ff84)]:
  - @vertekum/ext-export-figma@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies [[`1909d93`](https://github.com/moros-oxus/vertekum/commit/1909d93109e0de1a67b75be110b212540bd6a837), [`1909d93`](https://github.com/moros-oxus/vertekum/commit/1909d93109e0de1a67b75be110b212540bd6a837)]:
  - @vertekum/ext-export-figma@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [[`0f3ab77`](https://github.com/moros-oxus/vertekum/commit/0f3ab77f67e942527b23a30ca5c6e160dbc390ae), [`a3ee32c`](https://github.com/moros-oxus/vertekum/commit/a3ee32cc69dc07d40b6bbe987f856d6c530c2450)]:
  - @vertekum/ext-export-figma@0.14.0

## 0.13.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/ext-export-figma@0.13.0

## 0.12.1

### Patch Changes

- Updated dependencies []:
  - @vertekum/ext-export-figma@0.12.1

## 0.12.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/ext-export-figma@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/ext-export-figma@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [[`6e92a14`](https://github.com/moros-oxus/vertekum/commit/6e92a14ae4ece50eac0ba499adc0ebd6017a603a)]:
  - @vertekum/ext-export-figma@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [[`28cbc56`](https://github.com/moros-oxus/vertekum/commit/28cbc56c44bcf5498aa1751f03c3ff04c4f7ae16)]:
  - @vertekum/ext-export-figma@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [[`1db40a5`](https://github.com/moros-oxus/vertekum/commit/1db40a5da6dece6300cb5b47afccacf5a047c802)]:
  - @vertekum/ext-export-figma@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/ext-export-figma@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/ext-export-figma@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies []:
  - @vertekum/ext-export-figma@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies [[`2930833`](https://github.com/moros-oxus/vertekum/commit/29308335dafc9d2951722cba37b2c5bf264168ff)]:
  - @vertekum/ext-export-figma@0.4.0

## 0.3.15

### Patch Changes

- [`b1819c0`](https://github.com/moros-oxus/vertekum/commit/b1819c0f31411bf73a4fe9854b90ee73f8e3e36d) Thanks [@tschemmer](https://github.com/tschemmer)! - New package: the Microsoft Figma dialect writer, extracted as its own contribution (the terrazzo-plugin pattern). `microsoftManifest(options)` reshapes the Figma-shaped model for the figma-variables-import plugin lineage — sidecar manifest, one DTCG string-dialect file per collection-mode, styles flattened to per-property variables — with `native`, `split-collections`, and `split-files` mode strategies for seats without multi-mode collections.
- Updated dependencies [[`b1819c0`](https://github.com/moros-oxus/vertekum/commit/b1819c0f31411bf73a4fe9854b90ee73f8e3e36d)]:
  - @vertekum/ext-export-figma@0.3.15
