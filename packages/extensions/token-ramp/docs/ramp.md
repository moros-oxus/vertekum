# How a shade is calculated

A ramp is built in OKLCH — the perceptual colour space where equal moves look equal —
from exactly one input colour: the **anchor**. Everything else is arithmetic, which is
the point: move the anchor, and the whole family follows.

## 1. The steps come from the scalar

`"scalar": "100-1000/100"` names ten steps: 100, 200, … 1000. Any stepped range
works — `"050-500/50"` names ten differently. Leading zeros set zero-padding.

## 2. Each step gets a lightness

The step number *is* a lightness — a contrast duty — never a measure of saturation.
Two ways to assign it:

- **The curve** (default): lightness travels from `lightness.first` (0.958 — near
  white) to `lightness.last` (0.27 — near black). `ease: 1` spaces the steps evenly;
  raise it to bunch the light end, lower it to bunch the dark end.
- **The ladder**: an explicit `step → L` table in settings (or per-ramp). Where the
  table speaks, it wins — this is how a hand-tuned ladder is reproduced digit for
  digit.

## 3. The anchor lands — and is never repainted

The anchor's own lightness is measured, and it lands on the step whose ladder
lightness is nearest. That step carries the anchor **as authored**: an anchor written
as a reference (`{brand.accent}`) is kept as that reference, so the step is an alias to
the named colour in every output (a `var()` in CSS, an alias in a design tool); an
anchor written as a colour is kept verbatim — its exact lightness, chroma, hue, and
hex. The ladder positions the anchor; it never repaints it, and neither does gamut
mapping (§5). This is why anchors legitimately land on different steps in different families: a
naturally light brand yellow lands high, a deep brand charcoal lands low.

`anchorStep` pins the anchor instead. While the anchor's lightness fits between the pinned
step's neighbours the ladder is kept, so pinning an anchor where it already sits changes
nothing. When it doesn't fit, the ladder is re-fitted on each side of the pinned step: the lighter steps' lightness is mapped linearly from `[first, L(step)]` onto
`[first, Lₐ]`, the darker ones from `[L(step), last]` onto `[Lₐ, last]`. The ends stay where
they were, each side keeps its spacing shape, and the step means the same role whatever the
anchor's lightness. That matters when the anchor changes, as in a new version of a brand.

## 4. Chroma arches through the anchor

Saturation must fall toward both ends — pale washes and deep shades are less
colourful than the brand colour itself. Writing the anchor's chroma as `Cₐ` and its
lightness as `Lₐ`:

- **Lighter than the anchor**: `C = Cₐ × ((1−L) / (1−Lₐ))^kl`, where `kl` is solved
  so the palest step's chroma is exactly `lightFraction × Cₐ` (0.2 by default:
  one-fifth of the brand colour's saturation). Solving per family is what makes the
  palest wash equally washed-out everywhere, *wherever* the anchor landed —
  `kl = ln(lightFraction) / ln((1−L_first) / (1−Lₐ))`.
- **Darker than the anchor**: `C = Cₐ × (L / Lₐ)^darkExponent` (0.85 by default;
  higher means duller deep shades).

## 5. Chroma is mapped into the gamut

The arch is arithmetic, and arithmetic does not know what a screen can show. A saturated
anchor drives its mid and dark steps past what sRGB can represent — the chroma is
real, but no display honours it, and a consumer's exporter is then forced to emit
every such stop two or three times, once per gamut, to say the same thing.

So each computed stop is mapped into the target gamut: **lightness and hue are held,
and chroma alone is reduced to the boundary.** That is the perceptual repair. Clipping
the red, green and blue channels independently — the obvious alternative — moves hue
and lightness as a side effect, which is how a stored colour and its hex fallback end
up describing two different colours.

`gamut` chooses the target: `srgb` (default), `display-p3`, or `none` to store the
arch's own chroma wherever it lands. The stop is mapped at the precision it is stored
at, so the value written is the value that was checked.

**The anchor is exempt.** Its step carries the anchor as authored (§3), mapping
included — an authored colour belongs to whoever authored it, not to the generator.

## 6. Hue holds — with one escape hatch

Every step keeps the anchor's hue. The exception is `hueDrift`: steps darker than the
anchor rotate linearly, reaching the full drift at the last step. Its reason to exist
is yellow — dark yellows at held hue read as olive; drifting a few degrees toward
orange keeps them amber.

## Worked example

Anchor `#1DB1A8`, measured at OKLCH `L 0.688, C 0.115, h 188.2`, on a ten-step
ladder whose first step is `L 0.958`:

```
kl = ln(0.2) / ln((1 − 0.958)/(1 − 0.688)) = 0.80

step 100 (L 0.958, lighter):  C = 0.115 × ((1−0.958)/(1−0.688))^0.80 = 0.023  → #E1F6F4
step 500 (nearest 0.688):     the anchor, verbatim                             → #1DB1A8
step 600 (L 0.635, darker):   C = 0.115 × (0.635/0.688)^0.85        = 0.107  → #149F97
step 1000 (L 0.270, darker):  C = 0.115 × (0.270/0.688)^0.85        = 0.052  → #002E2B
```

## Alpha stops — a translucent twin

With `alpha` on, every step gets a twin whose name carries a prefix (`A300` beside
`300`). How the twin is made is the author's choice:

- **`solid`** — the solid stop's colour, at the step's opacity.
- **`anchor`** — the anchor's colour, at the step's opacity.
- **`match`** — a colour and an opacity that, laid over a background, reproduce the
  solid stop exactly.

For `solid` and `anchor`, each twin's opacity is assigned exactly as each step's
lightness is (§2), with the same two ways:

- **The curve** (default): opacity travels from `alpha.opacity.first` (0.05 — barely
  there) to `alpha.opacity.last` (0.9 — nearly solid), as
  `first + (last − first) · t^ease`, where `t` runs evenly from 0 at the first step to
  1 at the last. `ease: 1` spaces the steps evenly; raise it to keep the first twins
  faint for longer, lower it to strengthen them sooner.
- **The ladder**: an explicit `step → opacity` table (`alpha.ladder`), keyed by the
  plain step name (`'300'`, not `'A300'`). Where the table speaks, it wins, and its
  values are used as written.

One difference from lightness: there is no anchor exception. The anchor keeps its own
lightness on the step it lands on, but its twin takes the curve's or the ladder's
opacity like every other twin.

For `match`, nothing is chosen — everything is solved. Compositing a colour `C` at
opacity `a` over a background `B` gives `a·C + (1−a)·B` per channel. For that to equal
the solid stop `T`, each channel needs at least

```
a ≥ (T − B) / (1 − B)   where T > B   (the stop is lighter than the background)
a ≥ (B − T) / B         where T < B   (darker)
```

so the opacity is the largest of the three channels' needs — the most transparent twin
that can still reach `T` — rounded up, and then `C = B + (T − B) / a`. Browsers
composite in RGB channels, so the twin is *solved* in the gamut's RGB space (`srgb`, or
`display-p3`), then *stored* in oklch like every other stop, at a precision that
converts back to the same RGB within half a channel step. A twin with no chroma (a
near-black, a near-white) is stored with hue 0: its hue has no effect, and the
conversion's own value would be noise. Pale steps over a white page need little
opacity; deep steps need more.

## Profiles — multi-brand physics

A multi-brand system wants each brand's ladder declared once, not repeated in every
ramp. **Profiles** are named partials of the settings:

```ts
tokenRampExtension({
  profiles: {
    brand-a: {
      ladder: { '100': 0.958, /* … */ '1000': 0.27 },
      alpha: { ladder: { '100': 0.04, /* … */ '1000': 0.88 } },
    },
    brand-b: {
      lightness: { first: 0.97, last: 0.24, ease: 1.15 },
      alpha: { opacity: { first: 0.06, last: 0.85, ease: 1.3 } },
    },
  },
  defaultProfile: 'brand-a',
})
```

```json
{ "anchor": "{brand.brand-b-rose}", "scalar": "100-1000/100", "profile": "brand-b", "alpha": true }
```

Each ramp's effective physics — the alpha fields included — resolves per field through
four layers: built-in defaults ← top-level settings ← the selected profile ← the
payload's own overrides. `lightness` and `alpha.opacity` merge field by field;
`ladder` and `alpha.ladder` merge by step key. A profile's `alpha` supplies defaults
only — the twin series appears when the payload turns it on. The selected profile is the
payload's `profile`, else `defaultProfile`, else none; an unknown name is an error
that lists the defined profiles, never a silent fallback.

## Virtual, overridden, committed

A ramp group with no children is **virtual**: the stops exist in the model — for
aliases, validation, and export — but are written nowhere; the payload is the only
storage.

Generation comes first, and what is written wins. A real child of the group
**overrides** the stop it names — a hand-tuned value where the arithmetic falls short
— and every other stop still generates. An override is a fixed value: it takes no
part in the calculation (the other stops still arch through the anchor alone) and
does not follow the anchor when it moves. `token set` on a virtual stop writes an
override; removing the override brings the computed stop back. Overriding the
anchor's own step replaces it like any other.

`vertekum ramp build` **commits** the stops as real tokens, each marked
`"org.vertekum.generate/ramp": "committed"`. The mark is how a later build tells its
own stops from overrides: it rewrites marked stops and leaves every unmarked child
alone. `ramp build --check` fails when a marked stop no longer matches its payload —
the CI guard for a moved anchor; overrides are never stale. Under `--json`, both
modes emit every ramp as `data.ramps` — its effective stops and the overridden steps,
the machine-readable value source. A ramp group may also carry its own `$root` token;
it parses as the group's value beside the generated stops.

With token versions, a committed stop carries its version entries
(`"org.vertekum.version": { "v2": … }`) wherever a version's stop differs from the value it
would otherwise inherit. A committed stop is an authored token, so without them a version
would keep its `$value` rather than regenerate it.
