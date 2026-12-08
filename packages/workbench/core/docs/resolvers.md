# Resolvers and theming

Theme composition — which sets combine, under which contexts, in what order — is described
by **DTCG Resolver Module** documents (2025.10). A resolver is the truth of composition;
values stay in the token sets, and the resolver only references them.

Resolver documents live in the collection as `<name>.resolver.json`. The name — the file
name minus the suffix — is how an export target's
[`composition` field](./export.md#composition) selects one, which is the usual way a
composition is consumed. `vertekum describe` lists the compositions that exist, with
their modifiers and contexts.

## The document

```json
{
  "version": "2025.10",
  "name": "default",
  "sets": {
    "base": { "sources": [{ "$ref": "core.json" }, { "$ref": "brand.json" }] }
  },
  "modifiers": {
    "scheme": {
      "contexts": {
        "light": [{ "$ref": "light.json" }],
        "dark":  [{ "$ref": "dark.json" }]
      },
      "default": "light"
    }
  },
  "resolutionOrder": [
    { "$ref": "#/sets/base" },
    { "$ref": "#/modifiers/scheme" }
  ]
}
```

- **`sets`** — named groups of sources that always apply. A source is a set-file
  reference (`{ "$ref": "core.json" }`) or inline DTCG tokens.
- **`modifiers`** — the theme axes. Each maps context names to the sources that context
  contributes; `default` names the context used when no selection chooses one.
- **`resolutionOrder`** — the ordered walk: internal references to sets and modifiers.
  Later sources win.

Unknown top-level keys are preserved verbatim on round-trip.

## Resolution

A **selection** maps modifier names to chosen contexts — `{ "scheme": "dark" }`. An
unselected modifier falls back to its `default`, then to its first context.

Resolution happens at two levels:

- **Structure-level** (`dtcg.resolvers.resolveOrder`): collapse `resolutionOrder` under a
  selection to the ordered list of set files to merge.
- **Value-level** (`dtcg.resolvers.resolveValues`): merge the tokens of those sets — the
  winning token per path is the last set's, base position kept. References are preserved;
  dereference explicitly with `dtcg.tokens.flatten` when literals are wanted.

Both are pure functions; the same code path serves every consumer.

Because a `#/` pointer addresses the *flattened* document, each resolved bundle
re-materializes pointer references against itself: what a pointer targets — and whether
it resolves at all — can legitimately differ per selection.

## Validation

`dtcg.resolvers.validateResolver(doc, knownSetRefs)` reports semantic issues against the
sets that actually exist. Errors should block; warnings advise:

| Code             | Severity | Meaning                                                    |
| ---------------- | -------- | ---------------------------------------------------------- |
| `unknown-source` | error    | A source `$ref` names a token set that does not exist.     |
| `dangling-ref`   | error    | `resolutionOrder` references an undefined set or modifier. |
| `bad-default`    | error    | A modifier's `default` is not one of its contexts.         |
| `empty-contexts` | error    | A modifier has no contexts.                                |
| `single-context` | warning  | A modifier has only one context.                           |

Resolvers are curated from the command line — `vtk resolver add -s sem`,
`vtk resolver add -m theme/dark dark`, … — see the CLI's curation documentation for
the verb surface.

The same checks run as part of `vertekum check`, which adds two findings of its own:

- `unreferenced-set` (warning) — a token set that no resolver mentions anywhere, in any
  set's sources or any modifier context. Its tokens are validated but reach no output.
  Projects without resolvers never warn: the flat model merges every file.
- `shared-override` (warning) — a path defined by files that two modifiers' contexts
  reference. Resolution is unambiguous (the modifier resolved last wins), but a
  mode-based target holds each variable in one collection, so it can show only that
  modifier's values; a designer editing it there sees an incomplete picture. Override
  each path from one modifier — let the other reach it through an alias.

A modifier **owns** the paths its contexts' files define — whether or not their values
currently differ from the default. Mode-based exporters (Figma) build their structure
from this ownership, so it never moves when a value changes.

## Compositions and export

An export target names a resolver by name — `composition: 'default'` selects
`default.resolver.json`. The runner resolves the composition's default selection as the
exporter's `base` and every non-default modifier context as a variant, so the exporter
receives the whole theme at once — see [export](./export.md#composition). A target with
no `composition` is **flat**: all tokens, no resolution.

## Variants that run side by side

Some variants of a theme share a site, or a page, with the theme they vary: a marketing
**sub-theme** that restyles a few tokens, or a **version** of a brand's theme rolled out
alongside the current one while pages move over.

### Versions: the value stored in the token

A version gives a token a second value under the same name. The value sits beside `$value`,
in the token's own file:

```json
"accent": {
  "$type": "color",
  "$value": { "colorSpace": "oklch", "components": [0.69, 0.11, 188], "alpha": 1 },
  "$extensions": {
    "org.vertekum.version": {
      "v2": { "colorSpace": "oklch", "components": [0.55, 0.15, 300], "alpha": 1 }
    }
  }
}
```

The **axis** is a modifier named `version` in each composition that has versions. Its contexts
are the versions, in order, and usually load nothing:

```json
"modifiers": {
  "version": { "contexts": { "v1": [], "v2": [] }, "default": "v1" }
},
"resolutionOrder": [ …, { "$ref": "#/modifiers/version" } ]
```

- **A version is the collection as of that version.** Under `v2`, every token takes its `v2`
  entry, and everything else runs unchanged: references, generated tokens, the other
  modifiers.
- **Light and dark come free.** A colour-scheme file versions its own tokens, so a `v2` value
  can differ between schemes.
- **Generated tokens follow.** A ramp anchored on a versioned colour regenerates under `v2`, in
  its own scheme's file, with the same step names. To keep the anchor on one step whatever its
  lightness, pin it with the ramp's `anchorStep`.
- **A group carrying a generator payload** can patch the payload for a version:
  `"org.vertekum.version": { "v2": { "org.vertekum.generate/ramp": { "hueDrift": -30 } } }`.
- **Order matters.** A token's value under a version is its entry for the latest version at or
  before it, else `$value`. So `v3` keeps a `v2` value unless it names its own.
- **A version never changes a token's type.** An entry is a value of the token's own `$type`; a
  token whose type would differ is a different token. A version never removes a token either:
  that is `$deprecated`.
- **Entries in a shared file** apply in every composition that declares that version. A
  composition without a `version` modifier sees `$value`, and `check` warns that it does.

Other tools read `$value` and ignore the extension, so they see the first version.

**Set a value:** `vertekum token set <path> <value> --version v2`. The first version writes
`$value`, and a value equal to `$value` removes the entry.

**Retire a version:** `vertekum version retire v1`. Each token's `$value` becomes its `v2` value,
payloads take their `v2` patch, the context leaves every resolver, and the default moves to
`v2`. With one version left, the `version` modifier goes too. Nothing is re-pointed, because
no name changed.

`check` reports:

| Code | Severity | When |
| --- | --- | --- |
| `version/unknown` | error | An entry names a version that no composition loading the file declares. |
| `version/invalid-value` | error | A literal entry isn't a value of the token's type. |
| `version/no-axis` | warning | A composition loads a file with entries but declares no `version` modifier. |

References in entries are checked like any reference, in every version, scheme by scheme.

**For Figma**, every variable keeps its name and collection. A mode whose value comes from a
versioned token aliases an entry in a hidden collection, `version/<composition>` (`version` in
a model built from one composition), with one mode per version, so a designer picks the version
once. **For CSS through Terrazzo**, each permutation resolves against its version, so
`[color-scheme: dark, version: v2]` gets the dark file's `v2` values.

### Overrides: the variant loads files

A variant that replaces whole files, rather than values, is a **modifier** using the
*override* pattern:

- its default context loads nothing, so the default selection is the theme as it is;
- each other context loads only the files that change, holding only the paths they
  change.

```json
"modifiers": {
  "sub-theme": {
    "contexts": {
      "standard": [],
      "skin": [{ "$ref": "acme/sub-theme/skin.json" }]
    },
    "default": "standard"
  }
}
```

A context is selected per subtree at runtime, like any other modifier, so the variants can sit
on one page. A fix to the default sets reaches every context that doesn't override the path.
An override file loads whatever the other modifiers select, so its values can't differ between
schemes, and a generated token in it is generated once. For a version, prefer values in the
token.

**Not** a copied resolver (a second composition whose files drift from the first) and
**not** a branch or a separate package line (every shared fix cherry-picked twice). Choose
a separate composition only when the variant never shares a page with the theme it
varies.

**For Figma**, set the modifier's overrides to `behind-set` in the Figma exporter's options
(`@vertekum/ext-export-figma`). Design files stay bound to the set's variables while the
variant rolls out and after it retires, because a new override, or a retired modifier,
never moves a variable.
