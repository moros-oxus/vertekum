---
"@vertekum/ext-export-figma": minor
"@vertekum/figma-dialect-microsoft": minor
"@vertekum/cli": patch
---

Figma model `draft.07`: alias edges and text-style members name their collection (`{ collection, name }`), and a new `modifiers: { <name>: { overrides: 'behind-set' } }` option keeps a modifier's overrides behind the set's variable. The set keeps the variable and aliases a hidden copy, one collection per composition (`<modifier>/<composition>`), so a new override never moves a variable a design file is bound to. Two behind-set modifiers chain. The agent skill documents running a theme variant (a sub-theme, a v2) side by side as an override-pattern modifier.
