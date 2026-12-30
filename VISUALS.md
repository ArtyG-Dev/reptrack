# VISUALS.md — the 3D skins, shown rather than described

Every animated skin at three levels of progress, on the Today view and in the full-screen
graphic view. These are real renders, not mock-ups. Headless Chromium drew them through the
same WebGL2 code path a phone uses; the machine has no GPU, so SwiftShader ran those shaders
on the CPU. The pixels are the same, only the speed differs.

Regenerate with `npm run visuals` (local) or `npm run visuals -- --url <deployed site>`
(writes to `docs/screenshots/live/`). Each shot is set to its level by feeding the renderer
simulated metrics through `window.__backdrop.setActivity`:

| Shot | `streakLevel` | `monthPercent` | `intensity` |
|---|---|---|---|
| 0 | 0 | 0% | 0 |
| 0.5 | 5 | 50% | 0.5 |
| 1 | 10 | 100% | 1 |

`intensity = clamp(0.6 × streakLevel / 10 + 0.4 × monthPercent, 0, 1)`. It lives in
`js/theme-engine.js`, and `CLAUDE.md` explains the weighting.

---

## Kemet: rotating ten-tier pyramid, halo, sparks, halo-to-pyramid lightning

| | Today | Full screen |
|---|---|---|
| **0** | <img src="docs/screenshots/kemet-0-today.jpg" width="200" alt="Kemet at intensity 0, Today view"> | <img src="docs/screenshots/kemet-0-full.jpg" width="200" alt="Kemet at intensity 0, full screen"> |
| **0.5** | <img src="docs/screenshots/kemet-0_5-today.jpg" width="200" alt="Kemet at intensity 0.5, Today view"> | <img src="docs/screenshots/kemet-0_5-full.jpg" width="200" alt="Kemet at intensity 0.5, full screen"> |
| **1** | <img src="docs/screenshots/kemet-1-today.jpg" width="200" alt="Kemet at intensity 1, Today view"> | <img src="docs/screenshots/kemet-1-full.jpg" width="200" alt="Kemet at intensity 1, full screen"> |

At 0 the pyramid is unlit stone with neon hieroglyph detailing and countable seams, turning
slowly. At 0.5 five tiers are lit, the halo has appeared and sparks fall from it. At 1 all
ten tiers are lit, the apex blooms, the halo is at its brightest, and the sparks travel
further. The 1 Today shot caught a branching bolt from the halo down to the pyramid.

## Forge: 3D barbell, heat shader, embers, heat haze

| | Today | Full screen |
|---|---|---|
| **0** | <img src="docs/screenshots/forge-0-today.jpg" width="200" alt="Forge at intensity 0, Today view"> | <img src="docs/screenshots/forge-0-full.jpg" width="200" alt="Forge at intensity 0, full screen"> |
| **0.5** | <img src="docs/screenshots/forge-0_5-today.jpg" width="200" alt="Forge at intensity 0.5, Today view"> | <img src="docs/screenshots/forge-0_5-full.jpg" width="200" alt="Forge at intensity 0.5, full screen"> |
| **1** | <img src="docs/screenshots/forge-1-today.jpg" width="200" alt="Forge at intensity 1, Today view"> | <img src="docs/screenshots/forge-1-full.jpg" width="200" alt="Forge at intensity 1, full screen"> |

Cold iron at 0, still clearly a barbell. The bar and plates heat dull red, then orange, then
yellow, then white-hot as `monthPercent` climbs, using the existing thresholds. Embers get
denser and rise faster, and heat haze shimmers above the bar near the top of the range.

### Forge plates: `streakLevel` loads the bar

The bar starts bare and gains plates in matching pairs as the level rises, using the table
in `MANUAL_TEST.md` Check 2. Heat still follows `monthPercent`, so plates and heat are two
independent layers. These are held reduced-motion frames, so each shows exactly its level.

| | Level 0 | Level 3 | Level 6 | Level 10 |
|---|---|---|---|---|
| **Cool** (month 0%) | <img src="docs/screenshots/forge-plates-L0-cool.jpg" width="150" alt="Forge level 0, cool: bare bar"> | <img src="docs/screenshots/forge-plates-L3-cool.jpg" width="150" alt="Forge level 3, cool: one red plate per side"> | <img src="docs/screenshots/forge-plates-L6-cool.jpg" width="150" alt="Forge level 6, cool: two red plates per side"> | <img src="docs/screenshots/forge-plates-L10-cool.jpg" width="150" alt="Forge level 10, cool: four red plates per side"> |
| **White-hot** (month 100%) | <img src="docs/screenshots/forge-plates-L0-hot.jpg" width="150" alt="Forge level 0, white-hot"> | <img src="docs/screenshots/forge-plates-L3-hot.jpg" width="150" alt="Forge level 3, white-hot"> | <img src="docs/screenshots/forge-plates-L6-hot.jpg" width="150" alt="Forge level 6, white-hot"> | <img src="docs/screenshots/forge-plates-L10-hot.jpg" width="150" alt="Forge level 10, white-hot"> |

The colours stay distinct on a white-hot bar: red + green (level 4), red + blue (5), three
red + blue (9).

<img src="docs/screenshots/forge-plates-L4-hot.jpg" width="150" alt="Forge level 4, white-hot: red and green plates"> <img src="docs/screenshots/forge-plates-L5-hot.jpg" width="150" alt="Forge level 5, white-hot: red and blue plates"> <img src="docs/screenshots/forge-plates-L9-hot.jpg" width="150" alt="Forge level 9, white-hot: three red and one blue plate">

A plate caught mid-slide (level 3 → 4: the small green plate going on), and a drag in the
full-screen view (before, after):

<img src="docs/screenshots/forge-plates-sliding-on.jpg" width="150" alt="A small green plate sliding onto the sleeve mid-animation"> <img src="docs/screenshots/forge-drag-before.jpg" width="150" alt="Forge before a drag"> <img src="docs/screenshots/forge-drag-after.jpg" width="150" alt="Forge after a drag: tilted end-over">

## Fractal: GPU Mandelbrot, zooming toward Seahorse Valley

| | Today | Full screen |
|---|---|---|
| **0** | <img src="docs/screenshots/fractal-0-today.jpg" width="200" alt="Fractal at intensity 0, Today view"> | <img src="docs/screenshots/fractal-0-full.jpg" width="200" alt="Fractal at intensity 0, full screen"> |
| **0.5** | <img src="docs/screenshots/fractal-0_5-today.jpg" width="200" alt="Fractal at intensity 0.5, Today view"> | <img src="docs/screenshots/fractal-0_5-full.jpg" width="200" alt="Fractal at intensity 0.5, full screen"> |
| **1** | <img src="docs/screenshots/fractal-1-today.jpg" width="200" alt="Fractal at intensity 1, Today view"> | <img src="docs/screenshots/fractal-1-full.jpg" width="200" alt="Fractal at intensity 1, full screen"> |

At 0 the whole set is shown, desaturated and at 60 iterations. As intensity rises the view
zooms toward Seahorse Valley (−0.7436, 0.1318), iterations climb to 300 (the mobile cap)
and saturation rises. At 1 the seahorse spirals are resolved. The deepest zoom keeps about
20 float32 steps per pixel, so it stays free of precision blockiness.

## Terminal: perspective data field

| | Today | Full screen |
|---|---|---|
| **0** | <img src="docs/screenshots/terminal-0-today.jpg" width="200" alt="Terminal at intensity 0, Today view"> | <img src="docs/screenshots/terminal-0-full.jpg" width="200" alt="Terminal at intensity 0, full screen"> |
| **0.5** | <img src="docs/screenshots/terminal-0_5-today.jpg" width="200" alt="Terminal at intensity 0.5, Today view"> | <img src="docs/screenshots/terminal-0_5-full.jpg" width="200" alt="Terminal at intensity 0.5, full screen"> |
| **1** | <img src="docs/screenshots/terminal-1-today.jpg" width="200" alt="Terminal at intensity 1, Today view"> | <img src="docs/screenshots/terminal-1-full.jpg" width="200" alt="Terminal at intensity 1, full screen"> |

Glyph columns recede over a grid floor. Near glyphs are large and bright; far ones are small,
dim and blurred. Progress is shown in four ways at once, so it reads in a still frame and not
only in motion:

| | 0 | 0.5 | 1 |
|---|---|---|---|
| Columns falling | 35% | ~68% | 100% |
| Columns led by a glowing head | 12% | ~56% | 100% |
| Trail length | 6 glyphs | 10 | 14 |
| Packet bursts along the grid | none | yes (from 0.3) | yes |
| Fall speed | 0.9× | 2.1× | 3.3× |

Measured over 12 frames at each level: bright-glyph coverage is **0.24% → 0.99% → 4.77%** of
the screen, and average light is 28 → 32 → 51. At 0 it is sparse but readable, which keeps the
original "clearly visible at default" fix. (Any single still is a lottery about where the
columns happen to be, which is why those numbers are averaged.)

---

## Kemet base, Forge turntable, Terminal katakana

**Kemet's base.** The pyramid used to be hollow underneath (left). It now has a solid, lit
stone base engraved with `RepTrack © ArtyG-Dev` in gold with a cyan glow, reading correctly
(not mirrored) when you turn the pyramid to look up at it (right). It never shows in the
default view.

<img src="docs/screenshots/kemet-base-before.jpg" width="150" alt="Before: looking up into the hollow pyramid"> <img src="docs/screenshots/kemet-base-underside.jpg" width="150" alt="After: the solid base with the RepTrack © ArtyG-Dev inscription">

**Forge spins on a turntable, the opposite way to Kemet.** These are two frames about 1 s
apart at full intensity. Kemet's pyramid turns one way (left pair). Forge's bar stays level
and swings the other way, from three-quarter view to side-on (right pair).

<img src="docs/screenshots/kemet-spin-a.jpg" width="150" alt="Kemet, first frame"> <img src="docs/screenshots/kemet-spin-b.jpg" width="150" alt="Kemet, about one second later"> <img src="docs/screenshots/forge-spin-a.jpg" width="150" alt="Forge, first frame"> <img src="docs/screenshots/forge-spin-b.jpg" width="150" alt="Forge, about one second later, turned the opposite way">

**Terminal katakana** at intensity 0.5: half-width katakana with the digits kept, and about
half the glyphs mirrored (left). With katakana unavailable it falls back to the old Latin
set, unmirrored and with no boxes (right).

<img src="docs/screenshots/terminal-katakana.jpg" width="150" alt="Terminal with half-width katakana, some mirrored"> <img src="docs/screenshots/terminal-latin-fallback.jpg" width="150" alt="Terminal falling back to Latin when katakana cannot be drawn">

## Terminal look-around and Fractal recolouring

**Terminal: drag looks around inside the field**, clamped at ±40° yaw and ±25° pitch, and
eases back to straight-on when you let go. These shots are held at each clamp: left, right,
looking down, looking up, a corner, and back at centre. The glyphs are point sprites, so they
always face you and stay readable at every angle.

<img src="docs/screenshots/terminal-orbit-left.jpg" width="130" alt="Terminal looking 40° left"> <img src="docs/screenshots/terminal-orbit-right.jpg" width="130" alt="Terminal looking 40° right"> <img src="docs/screenshots/terminal-orbit-up.jpg" width="130" alt="Terminal at the pitch clamp, looking down"> <img src="docs/screenshots/terminal-orbit-down.jpg" width="130" alt="Terminal at the pitch clamp, looking up"> <img src="docs/screenshots/terminal-orbit-corner.jpg" width="130" alt="Terminal at both clamps"> <img src="docs/screenshots/terminal-orbit-centre.jpg" width="130" alt="Terminal back at centre">

**Fractal: drag recolours.** Sideways turns the hue (0°, 90°, 180°, 270°) and up/down sets
warmth (warmest, coolest). The first time, a hint says so. The chosen colours carry into the
normal Today view (last shot: a fresh profile, so the set is fully zoomed out).

<img src="docs/screenshots/fractal-colour-hint.jpg" width="130" alt="The first-use hint"> <img src="docs/screenshots/fractal-colour-h0-w0.jpg" width="130" alt="Hue 0°"> <img src="docs/screenshots/fractal-colour-h90-w0.jpg" width="130" alt="Hue 90°"> <img src="docs/screenshots/fractal-colour-h180-w0.jpg" width="130" alt="Hue 180°"> <img src="docs/screenshots/fractal-colour-h270-w0.jpg" width="130" alt="Hue 270°"> <img src="docs/screenshots/fractal-colour-h0-w1.jpg" width="130" alt="Warmest"> <img src="docs/screenshots/fractal-colour-h0-w-1.jpg" width="130" alt="Coolest"> <img src="docs/screenshots/fractal-colour-today.jpg" width="130" alt="Chosen colours in the Today view">

## Monolith: four weeks on four faces

| | Today | Full screen |
|---|---|---|
| **0** | <img src="docs/screenshots/monolith-0-today.jpg" width="200" alt="Monolith at intensity 0, Today view"> | <img src="docs/screenshots/monolith-0-full.jpg" width="200" alt="Monolith at intensity 0, full screen"> |
| **0.5** | <img src="docs/screenshots/monolith-0_5-today.jpg" width="200" alt="Monolith at intensity 0.5, Today view"> | <img src="docs/screenshots/monolith-0_5-full.jpg" width="200" alt="Monolith at intensity 0.5, full screen"> |
| **1** | <img src="docs/screenshots/monolith-1-today.jpg" width="200" alt="Monolith at intensity 1, Today view"> | <img src="docs/screenshots/monolith-1-full.jpg" width="200" alt="Monolith at intensity 1, full screen"> |

Each shot also gets training history to match its level (`scripts/capture-visuals.mjs` →
`seedSkinData()`, built with the app's own `js/skin-data.js`): none at 0, about half the
days at 0.5, nearly every day with some PRs at 1. The front face is this week. A lit bar is
a training day, a bright cap is a PR day, and the top face's rings fill with the month. At 0
the cube, its unlit bars and the empty rings are all still there.

## Constellation: one star per training day

| | Today | Full screen |
|---|---|---|
| **0** | <img src="docs/screenshots/constellation-0-today.jpg" width="200" alt="Constellation at intensity 0, Today view"> | <img src="docs/screenshots/constellation-0-full.jpg" width="200" alt="Constellation at intensity 0, full screen"> |
| **0.5** | <img src="docs/screenshots/constellation-0_5-today.jpg" width="200" alt="Constellation at intensity 0.5, Today view"> | <img src="docs/screenshots/constellation-0_5-full.jpg" width="200" alt="Constellation at intensity 0.5, full screen"> |
| **1** | <img src="docs/screenshots/constellation-1-today.jpg" width="200" alt="Constellation at intensity 1, Today view"> | <img src="docs/screenshots/constellation-1-full.jpg" width="200" alt="Constellation at intensity 1, full screen"> |

The year's stars form a band around the sphere, and the last 28 days are joined into one
figure at level 10. At 0 there are no stars yet; the faint graticule keeps the sky from
looking empty. The twinkle is measured from real frames at maximum intensity: held still,
the largest change in any 48-pixel area between frames is under 1% (WCAG counts a flash
at 10%).

## Orrery: eight regions round the month

| | Today | Full screen |
|---|---|---|
| **0** | <img src="docs/screenshots/orrery-0-today.jpg" width="200" alt="Orrery at intensity 0, Today view"> | <img src="docs/screenshots/orrery-0-full.jpg" width="200" alt="Orrery at intensity 0, full screen"> |
| **0.5** | <img src="docs/screenshots/orrery-0_5-today.jpg" width="200" alt="Orrery at intensity 0.5, Today view"> | <img src="docs/screenshots/orrery-0_5-full.jpg" width="200" alt="Orrery at intensity 0.5, full screen"> |
| **1** | <img src="docs/screenshots/orrery-1-today.jpg" width="200" alt="Orrery at intensity 1, Today view"> | <img src="docs/screenshots/orrery-1-full.jpg" width="200" alt="Orrery at intensity 1, full screen"> |

Planet size is the region's sets this week, and rings are its lifetime PRs (up to three).
The sun brightens with the month. At 0 every planet is at its minimum size. In the full-screen
view, tapping a planet opens that region's exercises.

---

## The 3D muscle map

Generated by `node scripts/capture-musclemap.mjs` from a session logged through the real UI
(squats, deadlifts, bench, pull-ups, overhead press, push-ups, a plank, and an exercise left
Unassigned), male figure, 7 days.

| Three-quarter front (resting view) | Front | Side | Back |
|---|---|---|---|
| <img src="docs/screenshots/musclemap-angle-3q.jpg" width="200" alt="Mannequin at the three-quarter front resting angle"> | <img src="docs/screenshots/musclemap-angle-front.jpg" width="200" alt="Mannequin from the front"> | <img src="docs/screenshots/musclemap-angle-side.jpg" width="200" alt="Mannequin from the side"> | <img src="docs/screenshots/musclemap-angle-back.jpg" width="200" alt="Mannequin from the back"> |

| Sets mode | Weight mode | Ranked list with the Unassigned row |
|---|---|---|
| <img src="docs/screenshots/musclemap-sets.jpg" width="200" alt="Muscle map card in Sets mode"> | <img src="docs/screenshots/musclemap-weight.jpg" width="200" alt="Muscle map card in Weight mode, with the note about excluded exercises"> | <img src="docs/screenshots/musclemap-unassigned.jpg" width="200" alt="The ranked list ending with the Unassigned row"> |

| A tapped muscle's panel | Full screen | The legacy copy's banner |
|---|---|---|
| <img src="docs/screenshots/musclemap-panel.jpg" width="200" alt="Quads panel with total and trend chart"> | <img src="docs/screenshots/musclemap-fullscreen.jpg" width="200" alt="Mannequin full screen"> | <img src="docs/screenshots/musclemap-legacy-banner.jpg" width="200" alt="Legacy copy showing the separate-data banner"> |

Muscle groups are coloured from the theme's own heat tokens, and untrained ones stay the
lightest. The grey parts are the mannequin itself and carry no muscle. In Weight mode,
groups trained only by bodyweight or timed work say so in the list, rather than showing 0.

---

## Part A reconciliation: taken from the live site

Captured by `node scripts/reconcile-live.mjs` against the deployed site, for the items the
consolidated UX brief singled out. The measured values are in
`docs/screenshots/reconcile/results.json` and in ACCEPTANCE.md → "Part A".

| Kemet base from below | Terminal katakana | Terminal Latin fallback (forced) |
|---|---|---|
| <img src="docs/screenshots/reconcile/kemet-underside.jpg" width="200" alt="Kemet pyramid base seen from below, inscribed RepTrack © ArtyG-Dev"> | <img src="docs/screenshots/reconcile/terminal-katakana.jpg" width="200" alt="Terminal stream in katakana, some glyphs mirrored"> | <img src="docs/screenshots/reconcile/terminal-latin-fallback.jpg" width="200" alt="Terminal stream in the Latin fallback"> |

| Forge plates, level 0 | level 3 | level 6 | level 10 |
|---|---|---|---|
| <img src="docs/screenshots/reconcile/forge-plates-L0.jpg" width="200" alt="Forge with no plates at level 0"> | <img src="docs/screenshots/reconcile/forge-plates-L3.jpg" width="200" alt="Forge plates at level 3"> | <img src="docs/screenshots/reconcile/forge-plates-L6.jpg" width="200" alt="Forge plates at level 6"> | <img src="docs/screenshots/reconcile/forge-plates-L10.jpg" width="200" alt="Forge plates at level 10"> |

| Fractal recoloured, after a reload | Muscle map, 3D | Muscle map, flat (reduced motion) |
|---|---|---|
| <img src="docs/screenshots/reconcile/fractal-recoloured-today.jpg" width="200" alt="Fractal in the Today view keeping its chosen colours after a reload"> | <img src="docs/screenshots/reconcile/musclemap-3d.jpg" width="200" alt="Muscle map card with the 3D mannequin"> | <img src="docs/screenshots/reconcile/musclemap-flat.jpg" width="200" alt="Muscle map card with the flat figures"> |

---

## The usability pass (`docs/screenshots/ux/`)

Regenerate with `node scripts/capture-ux.mjs` (393 × 852 at 2×).

| Screenshot | What it shows |
|---|---|
| `today-bar-steppers-hint.jpg` | The action bar (Voice · Same again · Add set) pinned above the tab bar; a set tapped open with −/+ steppers and "More"; "Last time" under the exercise; the one-more-rep note with its form qualifier; the repeat's Undo toast raised above the bar |
| `today-swipe-to-delete.jpg` | A set mid-swipe: the row follows the finger and its edge turns the danger colour past the reveal point |
| `today-deleted-undo.jpg` | After the swipe: the set is gone and the toast offers Undo for six seconds |
| `create-or-use-existing.jpg` | A misheard name: create it, assign later, or "Or was it one you already have?" with "Use that one" |
| `exercises-voice-review.jpg` | "Created by voice — review" with Merge and Delete per exercise |
| `exercises-merge-sheet.jpg` | Merge into…: moves the sets and keeps the old name as an alias |
| `exercises-delete-options.jpg` | Removing an exercise with history: Merge, Archive, or Delete with its sets (which asks again) |
| `exercises-bulk-select.jpg` | Select mode with two exercises ticked and the bulk bar |
| `settings-sections.jpg` | Settings as five sections, Appearance open |
| `celebrate-pr-light.jpg` | Confetti for a record, in the Light theme's colours |
| `celebrate-level-kemet.jpg` | Fireworks for a new Kemet tier, in Kemet's colours |
| `celebrate-goal-forge.jpg` | Fireworks for the weekly goal, in Forge's colours |
| `celebrate-reduced-motion-badge.jpg` | Reduced motion: a still badge, no animation |
| `sheet-exercise-icon-terminal.jpg` | The set sheet's animated exercise icon on a dark skin |

The celebrations are deliberately small: the brightest parts of any frame measure well
under a quarter of the screen (`tests/ux.test.js` asserts ≤ 25%), and firework cores go
through the same flash gate as the skins' lightning.

## What the tests prove from real pixels

Screenshots show what it looks like. These assertions show it is true every time, and they
run on every `npm test` (`tests/visuals.test.js`, plus the pixel tests in
`tests/browser.test.js`):

| Claim | How it is checked |
|---|---|
| Every skin renders through WebGL2, at `min(devicePixelRatio, 2)` | Diagnostics report `webgl2`; at DPR 3 the backing store is exactly 2× CSS pixels |
| The animation is running, not frozen | Two screenshots 500 ms apart differ, on Today and full screen, for every skin |
| Reduced motion holds still, and tiers stay countable | Under `prefers-reduced-motion` two screenshots are byte-identical. On Kemet, all 9 tier seams are counted from the pixel column through the front face |
| Text over the graphic stays readable | At intensity 0 and 1, every text element on Today and in full screen is checked against the glass composited over the real backdrop pixels behind it: ≥ 4.5:1 |
| No frame exceeds the declared luminance ceiling | Every pixel of every skin at five metric combinations is ≤ `--backdrop-ink` |
| Flash safety (WCAG 2.3.1) | 10 s at maximum intensity on all four skins in real Chromium never puts more than 3 flashes in a 1 s window. Same in `tests/theme-engine.test.js` at 30 and 60 fps |
| Rotation is capped | Rotation speeds up with intensity and never exceeds 2π/8 rad/s |
| It scales with progress | Kemet/Forge get brighter with the level; the month layer moves on its own; Fractal's zoom, iterations, saturation and edge detail all rise; Terminal carries more light |
| WebGL2 unavailable → the old 2D skins, never blank | `webgl2` forced unavailable: the 2D renderer animates and the frame is not blank |
| Context loss recovers | `WEBGL_lose_context` hands over to 2D (still animating), and restore brings the 3D scene back |
| Drag turns both 3D scenes visibly | One shared orbit. A drag changes >2% of the frame; right moves the near side right; up tilts the near end up and the far end down. It holds while dragging, eases back after release, and stays put under reduced motion |
| Kemet base | From below, the base faces the camera; the inscription runs left to right, upright and centred; the base is solid; it is hidden in the default view |
| Forge turntable | Over ~1 s of scene time Kemet's heading rises and Forge's falls, Forge stays under the cap, and the bar's end stays at world height 0 as it swings round |
| Terminal katakana | Katakana where a font draws them, Latin when it is forced unavailable, and a mirror split of about 50% fixed per glyph lifetime |
| Terminal look-around | A long drag stops exactly at ±40° / ±25°, the view moves, it eases home after release, and under reduced motion it snaps home to a pixel-identical default frame |
| Fractal recolouring | A quarter-width drag is a quarter turn of hue; it wraps; up warms (frame leans red) and stops at +1, down cools (leans blue) and stops at −1; a tap changes nothing; nothing rotates or zooms; colours survive exit, re-entry and reload, show in Today, export in JSON, and reset in both places; the hint shows once; arrow keys work; the contrast sweep (4 hues × 3 warmths × 2 intensities) holds 4.5:1 |
| Forge plates | Plates per level match the table (Today and full screen), the bar ends never clip, plate colours stay > 60 RGB apart at heat 0 and 1, slide-on and fade-off are seen mid-animation, and a level gained between visits replays once |
| Full-screen view | Focus moves in and returns to **View**; Esc, ✕ and browser back all close it (back stays in the app); a fixed overlay covers the viewport without the Fullscreen API; drag rotates Kemet/Forge, holds auto-rotation and resumes it on release |

## Figure styles: Ink and Marble

Generated by `node scripts/capture-figure-styles.mjs` from sessions logged through the real UI
(squat, deadlift, bench, pull-ups, overhead press, push-ups, curls), so the red chalk and the
glow sit on the muscles that work actually reached.

### Both styles × three figures, front and three-quarter

| | Front | Three-quarter |
|---|---|---|
| Ink, neutral | <img src="docs/screenshots/figure-styles/ink-neutral-front.jpg" width="180" alt="Ink style, neutral figure, front"> | <img src="docs/screenshots/figure-styles/ink-neutral-3q.jpg" width="180" alt="Ink style, neutral figure, three-quarter"> |
| Ink, male | <img src="docs/screenshots/figure-styles/ink-male-front.jpg" width="180" alt="Ink style, male figure, front"> | <img src="docs/screenshots/figure-styles/ink-male-3q.jpg" width="180" alt="Ink style, male figure, three-quarter"> |
| Ink, female | <img src="docs/screenshots/figure-styles/ink-female-front.jpg" width="180" alt="Ink style, female figure, front"> | <img src="docs/screenshots/figure-styles/ink-female-3q.jpg" width="180" alt="Ink style, female figure, three-quarter"> |
| Marble, neutral | <img src="docs/screenshots/figure-styles/marble-neutral-front.jpg" width="180" alt="Marble style, neutral figure, front"> | <img src="docs/screenshots/figure-styles/marble-neutral-3q.jpg" width="180" alt="Marble style, neutral figure, three-quarter"> |
| Marble, male | <img src="docs/screenshots/figure-styles/marble-male-front.jpg" width="180" alt="Marble style, male figure, front"> | <img src="docs/screenshots/figure-styles/marble-male-3q.jpg" width="180" alt="Marble style, male figure, three-quarter"> |
| Marble, female | <img src="docs/screenshots/figure-styles/marble-female-front.jpg" width="180" alt="Marble style, female figure, front"> | <img src="docs/screenshots/figure-styles/marble-female-3q.jpg" width="180" alt="Marble style, female figure, three-quarter"> |

### The three builds side by side

Male, neutral and female, left to right: Marble front, Marble three-quarter, Ink front, Ink
three-quarter. The builds differ in shoulder-to-hip ratio, waist, muscle thickness and height,
and neutral is their midpoint (DECISIONS #125). `tests/musclemap.test.js` checks the
difference from real pixels, front and side, in both styles.

<img src="docs/screenshots/figure-styles/builds-compare.jpg" width="600" alt="Male, neutral and female figures side by side in Marble and Ink, front and three-quarter">

### Exercise animations

Start, mid and end of every exercise icon are in [ANIMATION_REVIEW.md](ANIMATION_REVIEW.md)
(`node scripts/capture-animations.mjs`).

### Ink's frame fade

The circle, square and ghost pose are fully shown within ±10° of the front and gone by ±25°.

| 0° | 15° | 30° | 90° |
|---|---|---|---|
| <img src="docs/screenshots/figure-styles/fade-0.jpg" width="180" alt="Ink at 0 degrees, frame fully shown"> | <img src="docs/screenshots/figure-styles/fade-15.jpg" width="180" alt="Ink at 15 degrees, frame part-faded"> | <img src="docs/screenshots/figure-styles/fade-30.jpg" width="180" alt="Ink at 30 degrees, frame gone"> | <img src="docs/screenshots/figure-styles/fade-90.jpg" width="180" alt="Ink at 90 degrees, side view, frame gone"> |

### The muscle panel and adding to a session

| The card, Ink | The card, Marble | Panel, no session | Session started | Panel, session running | Planned on Today |
|---|---|---|---|---|---|
| <img src="docs/screenshots/figure-styles/card-ink.jpg" width="150" alt="Muscle map card in Ink"> | <img src="docs/screenshots/figure-styles/card-marble.jpg" width="150" alt="Muscle map card in Marble"> | <img src="docs/screenshots/figure-styles/panel-start.jpg" width="150" alt="Hamstrings panel with two exercises added and Start session with these"> | <img src="docs/screenshots/figure-styles/session-started.jpg" width="150" alt="Today with the session started and two planned exercises"> | <img src="docs/screenshots/figure-styles/panel-add.jpg" width="150" alt="Calves panel with Add to session"> | <img src="docs/screenshots/figure-styles/planned.jpg" width="150" alt="Planned exercises card with Log and remove buttons"> |

## CPU, measured honestly

`npm run skins`, recorded in `ACCEPTANCE.md`. The headless machine has **no GPU**, which
splits the numbers in two:

| | What it measures | Result |
|---|---|---|
| App JavaScript on the main thread | What RepTrack's own code costs per frame | **+0.7–0.9% of a core** per skin, inside the +5% gate |
| Main-thread total | The above, plus the main thread blocked while SwiftShader renders GPU work on the CPU | 56–82%. An artefact: a WebGL2 canvas that only *clears* already costs 14% here vs 3% for 2D |
| GPU process | SwiftShader rasterising the scene on the CPU | 190–290% (2–3 cores). This is GPU work emulated on a CPU, so it is recorded, not gated |
| 2D fallback | What runs where WebGL2 is unavailable | 2.4–2.9%, inside the gate |

The ~5%-on-a-mid-range-Android target is about a real GPU, which nothing here has. That is
the one check left for the phone: `MANUAL_TEST.md` → Check 2.

## Live site

The same 24 shots were captured from the **deployed** site after this push, in
`docs/screenshots/live/`. All four skins rendered through WebGL2 there, and the shots match the
local ones. Example, Kemet at 1 from the live deployment:

<img src="docs/screenshots/live/kemet-1-today.jpg" width="200" alt="Kemet at intensity 1, Today view, captured from the live site"> <img src="docs/screenshots/live/kemet-1-full.jpg" width="200" alt="Kemet at intensity 1, full screen, captured from the live site">

Status codes, the service worker scope and the cache version are recorded in `DEPLOYMENT.md` →
"Live verification".
