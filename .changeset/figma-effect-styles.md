---
"@vertekum/ext-export-figma": patch
---

Shadows export as effect styles a design tool can apply directly: every layer is indexed (`0/color`, a one-layer shadow included), the colour is sRGB `{r,g,b,a}` like a COLOR variable, lengths are px strings, and a member authored as a reference to a variable is bound to it — so a shadow follows a mode and stays one style across compositions. Style lengths authored in rem now come out in px (a `1rem` font size is `"16px"`); an `em` letter spacing stays `em`.
