# @vertekum/ext-export-figma

Exports a resolved token composition as a **Figma-shaped model** — collections,
modes, variables, aliases, and styles — plus pluggable **dialect writers** that
reshape the model for specific Figma importers.

## The model is the artifact

The exporter's canonical output, `figma.model.json`, is a versioned document
(schema shipped as `model.schema.json`) describing one composition in Figma's own
vocabulary:

- Each resolver **set** becomes a single-mode collection.
- Each **modifier** becomes a collection whose contexts are its modes, with values
  resolved per context. The composition *is* the topology — nothing to configure.
- **Which collection a token lands in is decided by files, never values.** A token
  belongs to a modifier's collection when a file one of that modifier's contexts
  references defines it — including the *override* pattern, where the default context
  references nothing and another context overrides paths a set defines. Every other
  token belongs to the set whose file defines it. Values change every release and
  never move a variable. A *new* override does, by default: the path moves into the
  modifier's collection. A modifier set to [`behind-set`](#overrides-behind-the-set)
  keeps it where it is.
- A path two modifiers override lands under the one **resolved last** (it wins at
  resolution), with a notice; `check` warns about it, since a mode-based tool can show
  only one of them.
- A modifier that overrides nothing emits no collection, and says so.
- A group's own value (`$root`) is named by the group: `color/steel`, beside
  `color/steel/100`.
- **References survive as alias edges** (per mode); a reference whose target has no
  variable is materialized instead — never dropped. An alias names its target with
  its collection, `{ "collection": "core", "name": "font/sans" }`, since one name can
  exist in more than one collection.
- **Figma is variables and styles**: typography tokens become text styles, shadows
  become effect styles, each with resolved per-property values in the form a design
  tool applies. A length is a px string, by the same rule as a FLOAT variable
  (`0.5rem` → `"8px"`). A style member authored as a reference to a token that has a
  variable names it in `variable`, with its `collection`; a reference to anything else
  is materialized and names none.
- A text style **binds** the members a design tool can follow per mode: `font-family`
  (STRING), `font-size`, `font-weight`, a `px` `letter-spacing` and a `px`
  `line-height` (FLOAT). Text case and decoration never bind. An `em` letter spacing is
  a fraction of the font size: it stays `em` (a design tool reads it as a percentage)
  and never binds.
- An effect style holds one property per shadow layer member, named
  `<layer>/<member>` from `0`, a one-layer shadow included: `0/color`, `0/offsetX`,
  `0/offsetY`, `0/blur`, `0/spread`, and `0/inset: true` only on an inset layer. The
  colour is `{r,g,b,a}`, the same conversion as a COLOR variable; the lengths are px
  strings. The colour binds to a COLOR variable and the lengths to FLOAT ones; `inset`
  never binds. A colour with no sRGB form leaves the style out, with a notice — a
  style is never half-written.
- A style **depends** on its own file and on every file an unbound member reaches. A
  bound member is resolved per mode by the design tool, so it adds nothing: a shadow
  whose colour references a brand colour stays one style across compositions.
- A design tool reads a bound line height as **px**, while a token line height is a
  multiplier. So the variable of a token a text style's `lineHeight` references holds
  the token **translated**: the style's font size × the multiplier, per mode, rounded
  to 2 decimals (56 × 1.2143 → `68`). The style's `line-height` is then a px string
  (`"68px"`) and binds; the variable's `source` keeps the token's own value. The
  variable depends on the font size's files too, so it takes a mode per composition
  whenever the size differs. It stays a multiplier — unbound, with a notice — when one
  token is the line height of styles with different font sizes, or when the size
  varies where the variable has no modes. A line height written as a literal in the
  typography token has no variable and stays a multiplier, which already follows the
  font size.
- Every variable carries the **Figma-typed value** (`COLOR` as `{r,g,b,a}` floats,
  dimensions as unitless px `FLOAT`, `STRING`, `BOOLEAN`) *and* the verbatim DTCG
  `source` — a consumer of the model loses nothing to any importer's dialect.
- Every variable records its **`sources`**: per mode, the file (set) its value came
  from — where an edit made in a design tool belongs.
- `source.fingerprint` is `sha256:` of the model's collections and styles — never of
  `source` itself — so two models compare equal exactly when a design file would hold
  the same thing.
- A deprecated token's variables and style carry **`deprecated`**: the DTCG
  `$deprecated` reason, or `""` when it gave none. A consumer should **show** it (a
  description, a warning) and keep the entity — a deprecated token still exists. A
  removed token is simply absent from the model.
- `scopes` says which of the design tool's pickers offer a variable: absent = not set (the
  tool's default, every picker), `[]` = no picker, a list = those pickers. The target's
  [`scopes`](#scopes) rules set it; without them it is absent.
- `codeSyntax` is a reserved field; nothing populates it yet.

### Versioning

The model's `version` names its **contract** — the shape `model.schema.json`
accepts — not a package release and not the tokens it holds. While the shape is
still settling, the version is a draft (`draft.01` … `draft.08`); once the shape
is declared stable, it takes a calendar version (`YYYY.MM`). The schema is closed,
so any change to the shape — an added optional field included — takes a new
version, as does a change in what a field's values mean (`draft.06`: a line-height
variable holds px; `draft.07`: references name their collection; `draft.08`: `scopes` is
optional, and `[]` means no picker rather than not set). Many package releases can share one
version. Readers should refuse a version
they don't know rather than guess at its shape.

### Several compositions in one model

A target may name several compositions, and they are merged into **one** artifact —
for brands that share a single design file:

```ts
{ id: 'figma', exporter: 'figma', compositions: ['acme', 'globex'], out: 'build/figma' }
```

Which compositions belong together is the only thing to configure. How they combine
is derived from the resolvers' **structure** — which files each one references —
never from what the values happen to be today:

- A collection every composition draws from the **same files** is shared, exactly as
  it is — no modes are added (`core`, loaded by both brands).
- A collection drawn from **different files** gains one mode per composition
  (`acme`, `globex`) — even while the values are identical. If it already has modes,
  the modes become the pairs that exist — `acme/light`, `globex/dark` — and a
  composition that lacks a context contributes no mode for it.
- A value that is an alias depends only on its own file (the design tool resolves the
  alias per mode); a reference that has to be flattened also depends on every file its
  chain passes through.
- Ownership is decided once for all compositions, so a path one composition's
  modifier owns lands in that modifier's collection for every composition.
- A collection only one composition has is kept whole.
- A variable a composition doesn't have simply has no value for that composition's
  modes.
- A variable's `deprecated` is the first composition's; compositions that disagree are
  named in a notice.
- Styles carry no modes in Figma, so a style whose files differ is emitted once per
  composition (`acme/typography/body`); otherwise it stays shared. A member the style
  binds counts like an alias — its own file only — so a style whose compositions differ
  only in bound members (each brand's font family) stays shared and follows the mode.
  A shared style's plain values are the first composition's.

### Not available

A merged collection can hold a variable one composition doesn't have — a colour only one brand
uses. Its modes for that composition are never left blank (a design tool fills a blank with
something arbitrary): they alias a **"not available" sentinel** of the variable's type, in its own
single-mode collection:

| Variable | Value |
| --- | --- |
| `NOT_AVAILABLE/COLOR` | magenta `#FF00FF` |
| `NOT_AVAILABLE/FLOAT` | `0` |
| `NOT_AVAILABLE/STRING` | `"NOT_AVAILABLE"` |
| `NOT_AVAILABLE/BOOLEAN` | `false` |

Only the types actually needed are emitted, and `source.notAvailable` names them, so a consumer
recognises a sentinel without parsing names. A mode that still aliases it has no token behind it;
a mode someone changed away from it is a value for that composition. The sentinels exist only in
this model — no token is created, and no other output changes.

Every absence or collision is recorded in `source.notices`; nothing is invented.
Each merged collection, and each `behind-set` copy collection, carries `modeSources`,
mapping every mode to the composition and context it came from, so a consumer never
parses mode names. The model records
no seat or mode limit: it stays faithful, and a consumer that cannot hold a
collection's modes splits it on import.

### Overrides behind the set

A modifier's contexts often override paths a set defines: a sub-theme restyling a few theme
tokens, or a version of a theme rolled out alongside the current one. By default each such path
moves into the modifier's collection, so a design file bound to the set's variable loses the
binding the first time any context overrides it. With `behind-set`, a modifier's overrides stay
behind the set's variable instead:

```ts
options: { modifiers: { 'sub-theme': { overrides: 'behind-set' } } }
```

- **The set keeps the variable**, with its name, in every composition. In a composition whose
  modifier overrides the path, that composition's mode aliases the modifier's copy. Adding an
  override never renames or moves a variable a design file binds to.
- **One collection per composition**, `<modifier>/<composition>` (`sub-theme/acme`), holding a
  copy of each path that composition's modifier overrides, its contexts as modes, with
  `modeSources`. A collection holds one composition's contexts only, so a frame can't pair one
  composition's set with another's modifier.
- **A model built from one composition** names the collection `<modifier>` (`sub-theme`): there
  is no other composition's copy to tell it from. If a set or a modifier's own collection
  already holds that name, the copies keep `<modifier>/<composition>`, with a notice.
- **A copy's value per context:** a context that overrides the path holds its value. One that
  doesn't (the empty default) holds what resolves beneath: the set's value, an alias where that
  is a reference. A copy never aliases its set's variable.
- **Copies are `hiddenFromPublishing`**, so a published library shows the set's variable only.
- **Two behind-set modifiers chain.** When both override a path, the set's variable aliases the
  copy of the one resolved last; its contexts that don't override the path alias the earlier
  modifier's copy, whose own fall through to the set. A frame's modes combine as the resolver
  combines them.
- **Text styles bind the set's variables**, so an override never splits a style.
- A path a modifier *without* the option also overrides stays under that modifier, with a
  notice: the behind-set values can't appear.
- A path only a modifier's contexts define (no set defines it) has no set variable; its copy is
  the variable, and isn't hidden.

### Token versions

A token may carry a value per version beside its `$value`
(`$extensions["org.vertekum.version"]`), the axis being the composition's `version` modifier
(see `@vertekum/core`'s resolver documentation). Versions need no option:

- **Every variable keeps its name and collection.** A mode whose value comes from a versioned
  token aliases that token's **entry** in a hidden collection, `version/<composition>`, with one
  mode per version. A designer sets the version once, on that collection. A model built from one
  composition names it `version`, as for behind-set copies.
- **An entry belongs to the file holding the token**, and is named after the file's place in
  the composition: `<set>/<path>` for a set file (`palette/color/brand/500`),
  `<modifier>/<context>/<path>` for a context file (`color-scheme/dark/surface`). So a
  colour-scheme file's v2 value has its own entry per scheme, and a set's variable, a
  modifier's variable and a behind-set copy all reach the right one.
- **An entry holds the token's value in each version**, resolved where its file sits: a value,
  or an alias where the version's value is a reference.
- **What gets an entry:** a token with its own version value, and a generated token whose value
  differs between versions (a ramp step under a versioned anchor). A reference to a versioned
  token gets none: it follows its target.
- **Entries are `hiddenFromPublishing`**, and share the collection with a behind-set `version`
  modifier's copies when its contexts also load files.
- A style with a version value can't be versioned (a style has no modes); version its members.

### Compositions behind one collection

In a merged model, every collection whose files differ gains a mode per composition, so a
designer picks the brand on each of them — and can pick different ones. With `behind`, the
composition axis sits behind **one** hidden collection instead, and is set once:

```ts
options: { compositions: { behind: 'brand' } }
```

- **Every collection keeps its names and only its own modes**: a set's collection one mode
  (`default`), a modifier's collection its contexts (`light`, `dark`). Nothing a design file binds
  to is renamed.
- **A value every composition takes from the same place keeps its value or alias**: the same
  files, the same copy — the structural rule the merge uses for whole collections, never a
  comparison of values.
- **A value that comes from different places aliases an entry** in the `behind` collection, with
  one mode per composition holding that composition's value or alias. An entry is named after
  where it sits: `<collection>/<path>` (`theme/color/surface`) for a set's collection,
  `<collection>/<context>/<path>` (`color-scheme/dark/color/teal/700`) for a modifier's.
- **Entries are `hiddenFromPublishing`**; the collection's `modeSources` name each mode's
  composition.
- **A composition without the value** aliases the ["not available"](#not-available) sentinel in
  its entry only: with the composition set once, a design file never reaches it.
- **Unchanged:** shared collections, collections one composition has (`behind-set` copies,
  version entries, a brand's own sets — an entry reaches them by alias), and styles.
- A model of one composition ignores the option, and a name a collection already has leaves the
  merge as without it — each with a notice.

### Scopes

A design tool's pickers offer every variable unless it says otherwise. Rules in the target's
options say which pickers offer which variables:

```ts
options: {
  scopes: [
    { match: 'color/text/**', collection: 'theme', scopes: ['TEXT_FILL'] },
    { match: 'color/background/**', collection: 'theme', scopes: ['FRAME_FILL', 'SHAPE_FILL'] },
    { match: 'space/**', collection: 'theme', scopes: ['GAP'] },
    { match: 'typography/**/size', collection: 'theme', scopes: ['FONT_SIZE'] },
  ],
}
```

- **`match`** is a pattern over the variable's name as it lands in the tool: `*` matches one
  segment (or part of one), `**` any number of segments, none included.
- **`collection`** and **`type`** (`COLOR`, `FLOAT`, `STRING`, `BOOLEAN`) narrow a rule.
- **The first matching rule wins.** With rules, a variable no rule matches is offered in **no**
  picker — it can still be bound where something binds it. Hidden variables (copies, entries) and
  the "not available" sentinels are always in none.
- **Each scope must suit the variable's type**; one that doesn't is dropped, with a notice naming
  the rule. `ALL_SCOPES` stands alone.

| Type | Scopes |
| --- | --- |
| `COLOR` | `ALL_FILLS`, `FRAME_FILL`, `SHAPE_FILL`, `TEXT_FILL`, `STROKE_COLOR`, `EFFECT_COLOR` |
| `FLOAT` | `CORNER_RADIUS`, `WIDTH_HEIGHT`, `GAP`, `STROKE_FLOAT`, `EFFECT_FLOAT`, `OPACITY`, `FONT_WEIGHT`, `FONT_SIZE`, `LINE_HEIGHT`, `LETTER_SPACING`, `PARAGRAPH_SPACING`, `PARAGRAPH_INDENT`, `TEXT_CONTENT` |
| `STRING` | `FONT_FAMILY`, `FONT_STYLE`, `TEXT_CONTENT` |
| any | `ALL_SCOPES`, alone |

## Configuration

```ts
import { figmaExportExtension } from '@vertekum/ext-export-figma';
import { microsoftManifest } from '@vertekum/figma-dialect-microsoft';

export default defineConfig({
  extensions: [figmaExportExtension],
  targets: [
    {
      id: 'figma',
      exporter: 'figma',
      composition: 'default',
      out: 'build/figma',
      options: {
        dialects: [microsoftManifest({ modes: 'native' })],
        types: { /* custom-$type contributors, see below */ },
      },
    },
  ],
});
```

| Option | Value space | Meaning |
| --- | --- | --- |
| `dialects` | `FigmaDialect[]` | writers run over the model; their files land under `<out>/<dialect-id>/`. The model itself is always emitted. |
| `types` | `Record<$type, TypeContributor>` | a per-target override for how a type becomes variables (below). Custom types normally arrive already lowered to standard types; a `$type` with no mapping is skipped with a notice in `figma.model.json`. |
| `modifiers` | `Record<modifier, { overrides: 'own-collection' \| 'behind-set' }>` | where a path a modifier's contexts override lives. `own-collection` (default): the modifier's collection. `behind-set`: the set keeps the variable ([above](#overrides-behind-the-set)). A modifier no composition declares is a notice. |
| `compositions` | `{ behind?: string }` | in a merged model, the hidden collection the composition axis sits behind ([above](#compositions-behind-one-collection)). Absent: a collection whose compositions differ gains a mode per composition. |
| `scopes` | `Array<{ match, collection?, type?, scopes }>` | which pickers offer each variable ([above](#scopes)). Absent: `scopes` is absent everywhere. |

## Dialects

A dialect is `{ id, write(model): OutputFile[] }` — a pure function from the model
to one importer's file shape. Ship your own as a package; pass an instance in
`options.dialects`.

The first dialect ships as its own contribution package —
`@vertekum/figma-dialect-microsoft` — targeting the `figma-variables-import`
plugin lineage (sidecar manifest, one DTCG string-dialect file per
collection-mode, with `native`/`split-collections`/`split-files` mode strategies
for seats without multi-mode collections). The model never downgrades; a
dialect's output does.

## Custom types

A custom type usually needs nothing here: the extension that owns the type registers a
**lowering** — its value in standard DTCG types — and every exporter receives the
lowered tokens (a `spacial` arrives as four `dimension` tokens and becomes four `FLOAT`
variables, references kept as aliases).

When one target needs a different mapping, `options.types` overrides it for that
target. A contributor maps one mode-value of a token to variable atoms:

```ts
const spacial: TypeContributor = (value, token) =>
  (value as Entry[]).map((entry, i) => ({
    suffix: ['top', 'right', 'bottom', 'left'][i], // extends the token's path
    type: 'FLOAT',
    ...(typeof entry === 'string'
      ? { alias: entry.slice(1, -1) }               // dotted token path
      : { value: entry.value }),
  }));
```

`suffix` unfolds a compound into sibling variables; `alias` becomes a real alias
edge when the target exists in the model.
