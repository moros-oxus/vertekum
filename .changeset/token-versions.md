---
"@vertekum/core": minor
"@vertekum/cli": minor
"@vertekum/ext-token-ramp": minor
"@vertekum/ext-export-terrazzo": minor
"@vertekum/ext-export-figma": minor
---

Token versions: a token can carry a value per version beside its `$value` (`$extensions["org.vertekum.version"]`), with the composition's `version` modifier as the axis. Every version resolves as the collection projected onto it, so a colour-scheme file's token can differ between light and dark, and ramps regenerate per version with the same step names (pin the anchor with the new `anchorStep`; `ramp build` writes each stop's version entries). `check` validates every version (`version/unknown`, `version/invalid-value`, `version/no-axis`, `ramp/anchor-step-moved`). Terrazzo resolves each permutation against its version, and the Figma model keeps every variable's name and collection, aliasing hidden per-version entries in `version/<composition>`. New verbs: `token set --version` and `version retire`.
