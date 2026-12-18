---
"@vertekum/ext-export-figma": minor
---

The Figma model moves to contract `draft.08`. A merged model can set the composition once: `options.compositions.behind` puts every value that differs between compositions behind one hidden collection with a mode per composition, so each other collection keeps its names and only its own modes. Variables can say which design-tool pickers offer them: `options.scopes` rules match variable names and set `scopes`; `scopes` is now optional (absent = not set, `[]` = no picker).
