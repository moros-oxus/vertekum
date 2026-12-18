# @vertekum/ext-token-docs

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

### Minor Changes

- [`f5900fe`](https://github.com/moros-oxus/vertekum/commit/f5900fe07b46dfea7cf5e6fd23b2a31e4b8cc512) Thanks [@tschemmer](https://github.com/tschemmer)! - Tokens and groups can carry notes for documentation, agents and MCP: `@vertekum/ext-token-docs` stores one note per configured category under `org.vertekum.docs`, written while a token is created or changed (`token add … --comment "…"`) or through `docs set|show|remove`. Core now preserves every `$extensions` key verbatim — the old allow-list silently dropped unrecognised `org.vertekum.*` keys whenever a node was rewritten — and a command-chain link can read the invocation's options and attach `$extensions` data through `ValueProposal.extensions`.

### Patch Changes

- Updated dependencies [[`f5900fe`](https://github.com/moros-oxus/vertekum/commit/f5900fe07b46dfea7cf5e6fd23b2a31e4b8cc512)]:
  - @vertekum/core@0.6.0
