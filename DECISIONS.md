# DECISIONS.md

Choices made without asking, and why. Anything here is cheap to reverse — say the word.

---

### 1. It lives on the `Reptracker` branch of `ArtyG-Dev/GridAIcon`, not its own repo

The build prompt asked for a new repo `artyg-dev/reptrack`. This session's GitHub App
credential cannot create repositories — `POST /user/repos` returns
`403 Resource not accessible by integration` — and `gh` is not available here. You then
created the **`Reptracker` branch** on `ArtyG-Dev/GridAIcon`, so the whole project lives in
`reptrack/` on that branch.

It is self-contained: its own `package.json`, tests, tooling and docs. Moving it to a real
repo later is `git subtree split` or a plain copy — nothing here depends on GridAIcon.

### 2. It is not nested under an "RTG proposal tree"

The prompt said to locate an `RTG*` / `rtg*proposal*` folder on local disk and nest the
project inside it. This session runs in a fresh container holding only the GridAIcon
clone; no such tree exists here. `reptrack/` sits at the repository root instead.

### 3. Runs, `lastModified`, `visibility` and `store.js` are in Phase 1

`PHASE_ROADMAP.md` puts all four in Phase 1 and says explicitly that retrofitting them
later means a data migration. They cost little now, so they are built now:

- **Runs/cardio** — distance, unit, duration; pace is derived, never stored.
- **`lastModified`** — stamped by `db.js` on every record write.
- **`visibility`** — `'private'` on every record; nothing reads it yet.
- **`store.js`** — the single storage seam. A test fails the build if any feature module
  imports `db.js` directly.

Nutrition stays unbuilt: it is the Phase 2 slot, and a test asserts the store does not exist.

### 4. Weekly summary: one tap, share-first, download as fallback

`shareOrDownloadText()` tries Web Share with a real `.txt` file (which Android Chrome
supports) and falls back to a download everywhere else — one tap either way, no
intermediate preview screen. The summary week is the one currently shown in the Diary, so
you can send last week's just as easily as this week's.

### 5. Monday-first weeks

Both the calendar and the weekly summary treat Monday as the first day. Sunday belongs to
the week just gone.

### 6. `dateISO` is denormalised onto each set

A set stores its session's date. Without it, drawing one exercise's history means reading
every session to join. It is written once at log time and never edited independently.

### 7. Epley for estimated 1RM

`weight × (1 + reps/30)`, with a single rep returning the weight itself. It is the common
choice, close enough in the 1–10 rep range that matters, and simple enough to explain.
Everything is normalised to kg internally so a mixed kg/lb history still compares.

### 8. Progression nudge: same top set twice, then suggest

Suggests the next loadable jump (1.25 kg / 5 lb) only after the same top set appears in two
or more sessions. Quiet by design — one line, no notification, no target-setting.

### 9. Voice numbers: "four" after a unit means "for"

`"sixty kilos four ten"` is a common mis-transcription of `"sixty kilos for ten"`. The
parser repairs that one specific shape (unit word, then "four", then another number).
Ambiguities it does *not* guess at fail loudly with a reason rather than logging something
wrong.

### 10. Unknown exercises fail rather than guess

If the spoken name doesn't clear the fuzzy-match threshold, the app says which lift it
nearly matched and stops. Silently logging to the wrong exercise corrupts a progression
chart, and that is worse than a re-tap.

### 11. Bodyweight exercises read a lone number as reps

`"pull ups 12"` is 12 reps, not 12 kg. Marked per-exercise with `isBodyweight`, editable in
the Exercises tab.

### 12. Icons are generated, not drawn

`scripts/gen-icons.mjs` writes the PNGs directly with `zlib` and a hand-rolled PNG chunk
writer — no image library, no binary blobs of unknown provenance, and `npm run icons`
regenerates them at any size.

### 13. Dev dependencies exist, runtime dependencies do not

`fake-indexeddb`, `playwright`, `lighthouse`, `chrome-launcher` and `axe-core` are test
tooling and are `devDependencies`. The shipped app has zero dependencies and no build step;
a test fails if a runtime dependency or a `build` script ever appears.

### 14. Footprint uses a ×3 overhead factor

IndexedDB stores structured clones with per-record and index overhead. Chrome's LevelDB
backing usually lands within ~2× the serialised size for records this small; the report
uses ×3 so the number quoted is a ceiling, not an optimistic estimate.

### 15. Lighthouse is pinned to 11.x

Lighthouse 12 removed the PWA category, and the acceptance criterion is "Lighthouse PWA
≥ 90". Pinning to `^11.7.1` keeps that score measurable.

### 16. Deployment is prepared but not performed

`DEPLOYMENT.md` and `deploy/github-pages.yml` are ready to go, but GitHub Pages on a free
plan requires a **public** repository, and `ArtyG-Dev/GridAIcon` is private. Per your
instruction I have stopped short of publishing anything and asked first.

**Update:** resolved — `artyg-dev/reptrack` now exists as its own public repo, created via
`git subtree split` from the `Reptracker` branch, with `.github/workflows/pages.yml`
publishing to `https://artyg-dev.github.io/reptrack/`. That repo is canonical going
forward; the `Reptracker` branch on `ArtyG-Dev/GridAIcon` is kept in sync as a courtesy
snapshot but `artyg-dev/reptrack` is where development happens.

---

## Exercise categories, collapsible panels, colour schemes (follow-up)

### 17. `category` and `mode` are separate axes, not one enum

A calisthenics plank is still a timed hold; a pilates roll-up is still counted reps. So
`Exercise.category` (what kind of training) and `Exercise.mode` (`reps` or `hold` — how
it's logged) vary independently. The seed data reflects that: Plank is
`calisthenics`+`hold`, Roll Up is `pilates`+`reps`.

### 18. `category` is freeform, not a fixed enum — but the picker is a real `<select>`, not a `<datalist>`

The follow-up said "extensible list, not hardcoded to five forever." `CATEGORIES` in
`exercises-seed.js` is five values used to seed data and order the picker, but nothing
enforces them — a sixth is just a typed string away. No schema change needed to add one.

The first version of this used a text `<input list="...">` with a `<datalist>` of
suggestions. A user reported "not seeing the display choices" — `<datalist>` suggestion UI
is genuinely unreliable across browsers, especially on mobile, where it can show no arrow
and no visible options at all. Replaced with a real `<select>` listing every known category
plus an explicit "Other (type your own)…" option that reveals a text field — every choice
is now always visible, and freeform categories still work exactly as before.

### 19. A round becomes a separate SetEntry, same as a rep-mode "set"

"Plank 30 seconds 3 rounds" logs three separate 30-second hold entries, exactly the way
"squat 100 kilos 5 reps 3 sets" already logged three separate rep-mode entries. One
mechanism, reused, rather than a parallel "rounds" field to maintain.

### 20. "Each side" produces two entries with a `side` field, not one entry doubled

`SetEntry.side` (`'left' | 'right' | null`) is a small additive field beyond what the spec's
data-model bullet asked for (which named only `holdSeconds`), needed to make "downward dog
30 seconds each side" mean what it says — two holds, not one logged twice as long. It
defaults to `null` and reps-mode sets never set it.

### 21. A set's mode is read from `holdSeconds != null`, not a stored `mode` field on the set

`SetEntry` doesn't duplicate its exercise's `mode` — the presence of `holdSeconds` already
says which kind of set this is, and `progression.recordScore()` is the one place that
branch lives. Storing `mode` redundantly on every set would just be another place the two
copies could drift apart.

### 22. Disclosure state lives in `settings.panelState`, not a new store

`{ exercises: { strength: true, ... }, session: { yoga: true, ... } }` — two scopes,
persisted through the existing settings mechanism. No new IndexedDB store, no new export
concern (it's already carried in every settings-inclusive backup).

### 23. "Most recently used category starts expanded" is computed, not stored per-category

`state.mostRecentCategory()` looks at whichever set has the highest `lastModified` right
now — reusing the sync-readiness stamp from decision #3 for an unrelated, purely local
purpose. Once a user explicitly toggles a section, that stored choice overrides the
computed default for that category from then on.

### 24. Neon replaces the old Light/Dark/Match-system toggle, not a fourth option

The follow-up asked for exactly two schemes: "Light (default) and High-Contrast Neon."
Rather than ship three-plus options (auto/light/dark/neon) I collapsed Settings → Theme to
the two the spec describes. `DEFAULT_SETTINGS.theme` changed from `'auto'` to `'light'` to
match "Light (default)" literally; `applyTheme()` maps anything that isn't `'neon'`
(including an old saved `'auto'`/`'dark'` from before this change) to `'light'`, so nobody
is left with a broken theme after this update.

### 25. Neon's palette was verified programmatically before it went in the stylesheet

All 17 contrast pairs were computed with the exact luminance/contrast formulas
`contrast.test.js` uses (not eyeballed) before being written into CSS — every pair clears
4.5:1 with real margin (the tightest is danger-on-surface-2 at 5.83:1). The one pre-existing
animation (`.mic-btn.is-listening`'s recording pulse) is untouched and unrelated to the
theme; no glow/pulse/flash was added for neon, and a test enforces that no new
`@keyframes` appears anywhere in the stylesheet.

### 26. Lighthouse now runs twice, gated on `?theme=` query override

`app.js` reads an optional `?theme=light|neon` URL param at boot to preview a scheme
without touching the saved setting — built for `scripts/run-lighthouse.mjs` to score both,
but harmless (and mildly useful) as a general preview hook.

---

## Search indexing (follow-up)

### 27. `robots.txt` disallows everything; the noindex meta tag is the belt to that braces

Exactly the two mechanisms the follow-up asked for, no more: `Disallow: /` for every user
agent, and `<meta name="robots" content="noindex, nofollow, noarchive, nosnippet">` in
`index.html`'s `<head>`, checked programmatically against every `.html` file in the repo
(currently just the one) so a future page can't ship without it.

I did **not** add an `X-Robots-Tag` HTTP header — GitHub Pages doesn't let you set custom
response headers on static content, so there's nowhere to put it. `DEPLOYMENT.md` states
this explicitly (the follow-up's exact wording) rather than silently omitting it, so the
gap is documented, not hidden.

### 28. `robots.txt` gets a real `text/plain` content-type from the dev server

`scripts/serve.mjs` had no `.txt` entry in its content-type map, so `robots.txt` would have
served as `application/octet-stream` locally (GitHub Pages serves it correctly on its own).
Added `.txt → text/plain; charset=utf-8` so the local server — used for the Lighthouse run
and the browser tests — matches real-world behaviour, and so a test can actually assert the
content-type is right rather than working around a local-only quirk.

### 29. This does not make the app private, and the docs say so plainly

robots.txt and a noindex meta tag are requests compliant crawlers honour — they are not
access control. The URL still works for anyone who has it; the repo being public (required
for free Pages) means the source and the exact URL are discoverable by anyone browsing
GitHub regardless of indexing rules; and non-compliant bots/scrapers ignore both mechanisms
entirely. `DEPLOYMENT.md`'s new section says this in the same terms the follow-up used,
rather than letting "we blocked search engines" read as "we made it private" by omission.
If you want the app unreachable by an unauthenticated visitor, that's authentication — a
different feature, not something this update attempts.

### 30. Lighthouse SEO dropping from 100 to 92 is the correct outcome, not a regression to fix

Lighthouse's `is-crawlable` audit scores 0 for any page carrying a noindex meta tag —
"blocked from indexing" is a failure by SEO's definition, and a success by this update's.
`scripts/run-lighthouse.mjs`/`run-acceptance.mjs` only gate `accessibility` and `pwa`, never
`seo`, so this doesn't fail the build; `ACCEPTANCE.md` explains it next to the measured
numbers rather than leaving a 92 unexplained.

---

## Animated frosted-glass skins (follow-up)

### 31. The motion is a canvas, not CSS — because it has to be able to stop

The brief says "prefer CSS animations and lightweight canvas", and CSS would have been the
cheaper-looking choice. I went with canvas anyway, for one reason that outranks cost: the
animation must pause *during voice recognition*, and CSS animation has no reliable stop.
`animation-play-state: paused` still keeps the compositor holding animated layers, and
anything driven by `@keyframes` cannot be single-stepped to render one static frame for
`prefers-reduced-motion` — you can only slow it, which is exactly what the brief rules out.

A rAF loop gated on one `shouldRun()` predicate gives all four behaviours for free: the
30fps cap, `visibilitychange`, the voice pause, and reduced-motion-as-a-still-frame. It also
gives the frame counter that makes every one of those testable — "did it stop" is an
assertion about a number, not a guess about a compositor. Measured cost is 2.4–3.2% of one
core, comfortably inside the budget, so the cheaper option would have bought nothing.

The stylesheet still contains exactly one `@keyframes` (the pre-existing mic pulse) and a
test enforces that, unchanged from before.

### 32. Contrast over a moving background is made provable, not asserted

"4.5:1 on the animated background at its lightest and darkest states" is easy to claim and
hard to verify — you cannot check every frame. So the architecture makes the claim
structural instead:

1. Each skin declares `--backdrop-base` (darkest) and `--backdrop-ink` (lightest).
2. `backdrop.js` may only paint colours read from `--backdrop-*` custom properties. It
   contains no colour literals at all.
3. A test asserts every `--backdrop-*` token's luminance falls inside `[base, ink]`.
4. Contrast is then checked with the glass scrim alpha-composited over *those two
   endpoints* — which, given (2) and (3), brackets every frame the canvas can produce.

The load-bearing rule is (2). Hardcode one colour in the draw function and the proof
silently stops holding while every test still passes, which is why it's called out in
`CLAUDE.md` as well as in the file.

### 33. Frost is an edge treatment, and that is a contrast decision as much as a tonal one

`.cal-day.is-frosted` sets `border-color` and two inset `box-shadow`s. It changes no
background and no text colour. That means it cannot move any contrast ratio, so frosted
calendar cells need no separate contrast verification — there's a test asserting the rule
holds. It also happens to be the gentlest version of the effect visually, which is the
point.

### 34. Frost is binary and extent-capped, so "never deepens" is structural

The brief says frost must reach a mild state and stop, never accumulating into a scoreboard
of shame. Rather than tuning an opacity ramp to plateau, frost is simply on or off, and
`frostedDates()` returns at most 21 cells drawn only from the *current* gap. A 200-day
absence renders identically to a 21-day one — there is a test asserting exactly that set
equality — and one comeback session clears every frosted cell at once, because a closed gap
is never frosted retroactively.

This also means there is no state to get wrong: no accumulating counter, nothing that could
drift, nothing that survives a comeback.

### 35. The consistency baseline is the user's own rate, capped at ~3×/week

`baselineTarget()` measures training days per fortnight over everything *before* the recent
window, and compares recent activity to that. Two guards on it:

- **Floor of 2, ceiling of 6.** Without the ceiling, a very consistent period would ratchet
  the bar upward until the glow could only ever fall — success would make the effect
  punishing, which inverts the whole design principle.
- **Fewer than 14 days of prior history → a fixed target of 3.** A new user has no baseline
  to be measured against, and borrowing someone else's would be meaningless. They get a
  modest target and, therefore, visible early progress.

The 28-day window blended in at 40% is what makes a single dropped session move the glow by
under 0.15 — the constraint the brief states most explicitly. It has a test named after it,
because it is precisely the sort of thing a later "simplify this formula" pass would remove
without noticing.

### 36. "Pause activity effects" freezes the clock, it does not edit the data

Pausing stamps `activityPausedAt` and every consistency calculation is then evaluated as of
that date rather than today. One settings key; zero writes to sessions, sets or runs. This
was the only implementation I'd trust against the brief's "without erasing history" — an
approach that inserted placeholder days, or excluded a range from the window, would be
mutating training data to serve a cosmetic effect, and would be visible in an export.

Un-pausing needs no repair step: it just resumes from the real clock.

### 37. The activity visuals produce no copy at all

The brief asks for no text that scolds or quantifies a lapse. The strongest form of that is
not careful wording — it is having nothing to word. Nothing reads `consistency.js` except
the canvas draw functions and one CSS class on a calendar cell. There is no streak count, no
"days since", no `aria-live` announcement of frost, and no nudge derived from consistency
anywhere.

A browser test walks the full rendered text of every tab plus every `aria-label`, `title`
and live region under a lapsed-veteran profile and fails on scold-shaped phrasing. It should
never be able to fire; it exists so that a future feature can't quietly reintroduce the
thing the brief ruled out.

Deliberately *not* announced to screen readers, despite frost being a visual-only signal:
announcing it would be the exact "you have missed N days" message the brief forbids, just
delivered to the people least able to ignore it. It carries no information the calendar
doesn't already show.

### 38. The skin CPU number is reported as an increment, and called a proxy

`scripts/measure-skins.mjs` samples CDP `TaskDuration` in headless Chromium — a desktop CPU,
main thread only, blind to GPU compositing of the blur. It is not a mid-range Android and I
have not pretended otherwise: it reports each skin's cost *over a no-canvas baseline*, which
is the part that transfers between machines, and `ACCEPTANCE.md` states the limits next to
the number rather than in a footnote. The device check is in `MANUAL_TEST.md`, which now has
two checks rather than one.

The static-mode run is the useful companion measurement: it records 0 frames drawn while
sampling, which is direct evidence that reduced-effects mode costs nothing at all rather
than merely costing less.

### 39. Glass is gated behind `@supports`, with an opaque fallback

A translucent panel over moving content, in a browser with no `backdrop-filter`, is exactly
the contrast failure the whole scheme is built to avoid. So `--surface` is opaque by
default in the three skins and only becomes translucent inside an
`@supports (backdrop-filter: blur(1px))` block. A test asserts the fallback exists. Nobody
gets an unreadable panel because their browser is old.

---

## Skin fixes: visibility, lightning, embers and flame (follow-up)

### 40. The root cause was visibility, not wiring — and the diagnosis is worth stating precisely

Live testing on the deployed site reported Terminal as barely visible and Fractal/Forge as
not animating at all. Before touching any drawing code, I checked whether the loop was
actually running: `window.__backdrop.getDiagnostics()` showed `running: true` and a rising
`frames` counter for all three skins, with zero console errors, and reading the raw canvas
pixels back out (`getImageData`) showed non-flat content in every case. **The render loop,
the theme wiring, the pause/resume logic and the palette lookup were all working exactly as
built.** There was no dead code path, no swallowed exception, no CSS selector mismatch.

The actual defects were about amplitude and legibility, and they compounded:

1. **Terminal's raw alpha values were too low.** Grid pulse at 0.05-0.08 and stream alpha at
   0.18-0.40, composited under the frosted glass panels' fixed 88% opacity (itself required
   by the 4.5:1 contrast proof — see decision 32 — so it wasn't a lever available to pull),
   rendered as functionally black. Confirmed by rendering the canvas alone: average pixel
   brightness was 4-11 out of 255.
2. **Fractal's backing store was too small and too blurred to read as a shape.** 0.12× the
   viewport (down to 49×108px on a phone-sized viewport) blurred by 18px CSS blur turns five
   radial gradients into a flat, textureless wash — there is no bloom left to see, whatever
   the alpha. This alone would read as "not running" to anyone looking for a fractal pattern.
3. **Forge tied its entire visual to `activity.glow`, including the dumbbell silhouette
   itself.** The common case for anyone opening the app for the first time — the exact
   moment someone is most likely to be testing it — is zero training history, hence
   `glow = 0`. At `glow = 0` the old code drew a 55%-alpha iron-coloured bar on a near-black
   background with no separate contour, which is close enough to imperceptible that "no sign
   of a flame" was a completely accurate description of what was on screen, even though the
   flame was never meant to appear until heat rose — the *base state* (dumbbell + a few
   embers) was supposed to be visible regardless, and it wasn't.

None of this shows up as an error, a failed assertion, or a stopped loop — it only shows up
as "doesn't look like anything's happening", which is exactly what was reported. The fix is
therefore a set of amplitude/resolution/base-state changes, not a rewiring, and the two are
easy to conflate — worth writing down so a future regression report gets diagnosed the same
way (check the diagnostics and the raw pixels *before* assuming the loop is broken).

### 41. Fixes stayed inside the existing contrast proof, by construction

The contrast guarantee (decision 32) holds because `backdrop.js` may only paint colours
declared as `--backdrop-*` tokens, and every such token's luminance is tested to fall inside
`[--backdrop-base, --backdrop-ink]`. Raising the *alpha* at which a token is drawn — which is
all the Terminal and base-state fixes below do — changes nothing about the token's own hex
value, so it cannot move the luminance-range test. Lightning and the flame lick reuse
existing tokens (`--backdrop-ink` for bolts, a mix of `--backdrop-ember`/`--backdrop-ink` for
flame) rather than introducing new ones, so no new CSS was needed to keep the invariant
intact. `tests/contrast.test.js` passed unmodified.

### 42. A bounded-region gradient fill, added as a side effect of the fractal fix, paid for the rest

Canvas fill cost is proportional to the pixel count of the rect actually drawn, not the
gradient's radius — the original code filled the *entire* canvas for every radial gradient
(five blooms, one forge glow), even though nothing past the outer colour stop is anything
but transparent. `fillRadialBounded()` clips each fill to its own bounding box. Applying it
everywhere a radial gradient is drawn meant Forge's new embers and flame lick, and Fractal's
larger backing store (0.12× → 0.18×) and lightning, landed at **lower** measured CPU than
before (terminal 2.4%→2.2%, fractal 2.3%→2.1%, forge 3.5%→2.8% over baseline) rather than
higher. This wasn't the goal going in; it fell out of fixing fractal's resolution and turned
out to be exactly the kind of headroom the added visuals needed.

### 43. Forge's base state is now decoupled from heat; only the "hot" elements are gated

Per the original brief's "base state" section (a dumbbell silhouette and faint sparks,
present regardless of consistency) — which the first implementation didn't actually honour,
tying opacity for *everything* including the silhouette to `heat`. Now: the dumbbell fill
gets a fixed contour stroke (readable at any heat) and a minimum of `EMBER_MIN_ACTIVE` (5)
embers drift regardless of consistency. Heat still governs the glow's brightness, how many
additional embers join, how bright they burn, and — new — a flame lick above the bar that
stays completely off below `FLAME_START_HEAT` (0.35) and ramps in gradually above it, so "no
visible flame at low consistency, brighter sustained flame at high consistency" from the
brief is a real gate in the code, not just a description.

### 44. Lightning's flicker-hazard cap is a hard floor, checked in code and in a test

Per the brief: "no more than one bolt-flash per few seconds even at max intensity". This is
`LIGHTNING.minIntervalS = 3.5` in `js/backdrop.js`, enforced via `Math.max(minIntervalS, …)`
in the scheduler — so it holds structurally at glow = 1, not just as an average across a
sample. Flash duration is `LIGHTNING.durationS = 0.15` (about 4-5 frames at the 30fps cap),
fading linearly rather than cutting off, and peak brightness itself scales with consistency
(0.20 alpha at glow 0, up to 0.60 at glow 1) so even a flash at maximum intensity is a
moody flicker in the theme's own ink colour, not a flash to white. `branchCount` scales 0→2
with glow, so a quiet profile only ever sees a single unbranched line ("single-branch
flickers" from the brief), and a consistent one sees more frequent, more branching strikes.

`tests/browser.test.js` → "fractal lightning respects the flicker-hazard floor and gets more
frequent as consistency rises" seeds a cold and a hot profile, samples `boltFlashes` (a new
diagnostics counter) over a 16s window for each, and asserts both that the hot profile
flashes at least as often as the cold one and that the implied average gap in the busiest
sample never drops meaningfully below the 3.5s floor.

### 45. The consistency-scaling claim in ACCEPTANCE.md #35 was corrected, not just re-verified

The original skins update recorded criterion #35 ("glow scales with the consistency score")
as verified by a browser test asserting "the rendered glow differs between a seeded
consistent profile and a seeded silent one" — but no such test existed; only the frost tests
(which seed *old*, not recent, activity) were in the suite. The formula itself was correct
(unit-tested in `consistency.test.js` and confirmed by direct probing during this fix), but
the acceptance record overstated what the browser suite actually covered. Two real tests
now exist — "forge is visibly warmer for a consistent profile than a fresh one" (pixel
brightness, cold vs. hot) and the lightning-frequency test above — and `ACCEPTANCE.md` #35
now cites them by name instead of a description that didn't match any test in the file.

---

## Crawler exclusion re-verified and hardened

### 46. "Checked by hand" for #28 had already gone stale — two rows shipped with bare, auto-linkable URLs

Asked to re-confirm the app stays crawler-exclusion/direct-access-only, I re-read every doc
mention of `artyg-dev.github.io` rather than trusting the earlier "checked by hand" note.
Two rows already in `ACCEPTANCE.md` (added when the deployment was first re-verified,
predating the automated check) wrote the live URL as bare text — `live at
https://artyg-dev.github.io/reptrack/` — with no surrounding backticks. GitHub's markdown
renderer auto-links a bare URL like that under GFM, which is exactly the kind of crawlable
hyperlink `DEPLOYMENT.md` and criterion #28 both claim doesn't exist anywhere in the repo's
own docs. Fixed by wrapping both in backticks.

`robots.txt`, the noindex meta tag, and the underlying tests covering them
(`pwa-static.test.js`, `browser.test.js`) were all still intact and passing — the actual
opt-out mechanism was never broken, only the doc-hygiene guarantee around it.

### 47. "Checked by hand" is now a test, so it can't go stale silently again

A manual check that already missed one real regression isn't a check going forward. Added
`pwa-static.test.js` → "the live URL is never a crawlable hyperlink in the repo's own docs":
scans every `.md` file in the repo, fails on a markdown link (`[label](url)`) whose target
contains the live host regardless of how the label is formatted, and fails on any mention of
the host outside a backtick code span or fenced block — the exact GFM auto-link condition
that caused the regression. Verified the test actually catches the pre-fix text before
trusting it (ran the regex against the two offending rows directly), rather than assuming a
new assertion is correct because it happens to pass against already-fixed content.

---

## Widening the reward range (direct request, not a follow-up doc)

Asked directly — "I'm not seeing much if any of the fractal patterns... only a few faint
sparks [on Forge]... increase the incidence of effects from the first use onwards and then
reward a consistent streak with greater visual embellishment... having the speed and
brightness [of Terminal] increase with an improved streak would be good."

### 48. Terminal is now consistency-responsive — a deliberate departure from the original brief

The original skins brief only asked Fractal and Forge to respond to training consistency;
Terminal was meant to be flat ambient texture. Real usage showed that reads as "the app
doesn't react to anything I do" for the one skin where it's most visible day-to-day (Terminal
has no separate "hot" state to notice — it either changes or it doesn't). This is a direct,
explicit ask from actual use, not an inference, so `drawTerminal()` now scales three things
with `activity.glow`: fall speed (×1 to ×1.85), overall brightness (×0.85 to ×1.5), and the
odds any given stream draws in the brightest colour token rather than a dimmer one.

That last point is the "colour variance" ask. Colour variety comes from literally drawing a
different token per stream (`--backdrop-stream`, the new `--backdrop-stream-2`, or
`--backdrop-ink`), chosen by a value seeded once per stream and never mixed — see decision
50 for why mixing was avoided. Only the *odds* of landing in the brightest bucket shift with
glow, so the palette itself never leaves the three literal tokens.

### 49. Floors raised across all three skins, not just the ceilings

"We don't want the user to feel punished or discouraged from the outset" was explicit and
came first in the request, before "reward a consistent streak" — so every change here raises
the zero-consistency floor at least as much as it raises the high-consistency ceiling:

- **Forge**: `EMBER_MIN_ACTIVE` 5→9, ember alpha floor 0.16→0.24 (ceiling 0.30→0.48 on top of
  that), glow gradient floor 0.16→0.22 (ceiling 0.42→0.53), `FLAME_START_HEAT` 0.35→0.22 so a
  flame lick starts appearing sooner rather than staying invisible through most of the range.
  A fourth flame lick joins only past `flameT > 0.6` — sustained streaks get something a
  shorter one doesn't, which is the "greater embellishment" half of the ask.
- **Fractal**: brightness floor (`lift`) 0.35→0.55 (ceiling 0.90→1.00), alpha multiplier
  0.62→0.78, and a new `grow` factor (0.85→1.15) makes blooms visibly larger, not just
  brighter, at high consistency — a second reward dimension on top of colour. Backing store
  resolution raised again, 0.18→0.24 (CSS blur correspondingly 11px→8px), because at the
  smaller size even the raised floor read as a formless wash rather than a bloom shape.
  Lightning's `maxIntervalS` (how rare a flash is at zero consistency) dropped 12s→9s — still
  rare, not absent, at rest; `minIntervalS` (the flicker-hazard floor) is untouched at 3.5s.
- **Terminal**: base stream speed range 6-20→9-25 px/s (a flat "slightly faster" bump the ask
  named directly), independent of the new glow multiplier on top.

Measured brightness deltas (headless Chromium, cold = no history vs. hot = 14 consecutive
days on an established baseline, `getImageData` sampling): Terminal max brightness 105→191,
Fractal average 81→141, Forge average 27→74. All three are now clearly perceptible in a
before/after comparison, and none is dark-to-the-point-of-invisible at zero consistency
(`tests/browser.test.js` asserts a floor on the cold reading for Forge and Terminal, matching
the "not punishing" half of the request as a real assertion, not just a design note).

### 50. Colour variety without blending: token selection, not token mixing

Terminal's colour variance is implemented by literally drawing one of three unblended tokens
per stream (`--backdrop-stream`, `--backdrop-stream-2`, `--backdrop-ink`), never a `mix()` of
them. This was a deliberate choice over the more obvious "blend toward a brighter hue as glow
rises": `mix()`'s existing comment already flagged that a linear RGB blend's luminance isn't
guaranteed to sit between its two endpoints' for two arbitrary colours (proven with a
concrete counter-example — a red/green blend can land darker than either). Drawing a literal
token sidesteps the question: whatever `contrast.test.js` already proves about a token
individually is automatically true of every pixel Terminal ever draws, no new reasoning
required. `--backdrop-stream-2` (`#1c5248`, a teal accent) was chosen and its luminance
checked against the existing generic "every backdrop token sits inside the range" test before
being added — no special-casing needed, that test already covers any new `--backdrop-*` name.

### 51. Forge's `mix()` usage got the test it was only ever informally justified by

While re-checking whether the widened Forge ranges were still safe, I re-examined the
existing claim (mix()'s own comment, written in an earlier session) that its two endpoint
colours were "directionally darker-or-lighter... in all three channels" — checked that
claim numerically and it's false (iron→ember's blue channel moves the *opposite* direction
from its red and green channels). The luminance still happens to stay in range across the
whole heat/flame parameter space, because the weighted luminance formula is dominated by the
green channel, which *is* monotonic for this particular colour family — but that's a fact
about these four specific colours, not a property of "directionally ordered channels" in
general, and the old comment overstated the guarantee. Fixed the comment to say what's
actually true, and added `tests/contrast.test.js` → "forge's mixed colours never escape the
backdrop range", which reimplements the exact `hot`/`ironShape`/`edge`/`flameColor` formulas
from `backdrop.js` and sweeps heat and flameT from 0 to 1 in 0.02 steps, asserting every
resulting luminance stays inside `[base, ink]`. This is the one runtime colour computation in
the entire backdrop system that isn't covered by "the canvas only ever paints a declared
token" — it needed its own proof, and now has one.

---

## Exercise dictionary backfill (direct request, diagnosing a support question)

Asked directly: "Under exercise types I'm only seeing 22 under strength as a default — where
are the other ones such as yoga, pilates, cardio and calisthenics?"

### 52. The 22 were the original Phase 1 seed list, not a bug in the current one

Diagnosed before writing anything: `js/exercises-seed.js` today has 18 strength + 5
calisthenics + 3 yoga + 3 pilates = 29 starters, not 22 under strength. But `git show` on the
Phase 1 commit showed the *original* seed list had exactly 22 exercises, none with a
`category` field at all (categories didn't exist yet). `views/exercises.js` groups by
`ex.category || 'strength'` — so every exercise from before that field existed silently
lands in the Strength bucket. That's what the user was looking at: their own dictionary,
frozen at Phase 1, not a rendering bug.

The reason it never updated: `state.init()`'s seed loop is `if (!exercises.length)` — it only
ever writes `SEED_EXERCISES` into a genuinely empty store. An install that already had 22
exercises from Phase 1 skipped seeding entirely when categories, and later yoga/pilates, were
added — there was never a path that reconciled an existing dictionary against a growing seed
list. (There's also no "cardio" category in the exercise dictionary at all, by design — see
decision 3: runs/cardio are logged through the separate Runs feature, not the exercise list.)

### 53. Backfill by name, once, additive-only — the same shape as every other migration here

`state.init()` now does, when the dictionary is non-empty and `settings.seedBackfillDone` is
still false: build a set of existing exercise names (trimmed, lower-cased), find every
`SEED_EXERCISES` entry not in that set, add just those, then set the flag. A fresh install
still takes the original all-empty branch and sets the same flag immediately, so it's never
re-scanned on its next boot either.

Three deliberate constraints, in order of how much they cost to get wrong:

- **Never touches an existing record.** Only additions. A user's own edits, renames, and
  custom exercises are never read, let alone written.
- **Runs exactly once per install.** Gated on a settings key (`seedBackfillDone`, additive —
  see decision on `category`/`mode`/`holdSeconds` in `db.js`'s header comment for the
  pattern), not re-checked on every boot. This means a starter a user deliberately deletes
  stays deleted — the alternative (re-scan every boot) would silently resurrect it the next
  time the app opens, which is a worse bug than the one being fixed.
- **Matches by name, not by identity.** Exercise records carry no seed-id, so "is this starter
  already here" can only mean "does a record with this name already exist" (case-insensitive).
  The known cost: a user who renamed a starter (e.g. "Bench Press" → "Bench") will see the
  original name added back as a second entry on their first post-update boot. Adding a
  proper seed-id to every exercise record would close this gap but is a bigger schema change
  than a one-time dictionary top-up warrants; documented here and in `CLAUDE.md` rather than
  solved, so a future maintainer doesn't have to rediscover it.

`tests/state.test.js` (new) covers all three constraints directly: a fresh install gets every
starter across every category; an existing dictionary gets exactly the missing starters and
nothing already present is altered; a second boot after the flag is set does not resurrect a
deliberately deleted starter; and a starter already present under different casing is not
duplicated.

---

## Kemet skin + prominent streak-responsive graphics

Per `docs/FOLLOWUP_PROMPT_KEMET.md`.

### 54. The progression metric is a rolling window, not a consecutive-day streak — as the brief itself directed

The brief opens by overriding its own earlier framing: the effects had been described as a
consecutive-day streak, and it asks for a rolling-window training-day count instead, because
a strict streak resets on one rest day and therefore only climbs if you train daily. That
rewards overtraining, when adaptation happens during recovery, and collides with the
over-activity guardrail already planned for Phase 4.

Implemented as `streakState()` in `js/consistency.js`, reusing the same 14/28-day blend the
existing `glow` uses, then a compressive curve, then a clamp, then rounding to 0–10.

**`targetDays: 7` (3.5×/week) is the load-bearing choice.** The brief asks that 4–5×/week be
*capable* of reaching maximum, and separately that a single rest day not visibly drop the
level. Those two requirements are in tension on a 10-point scale: if the target is exactly
what 4×/week produces, you sit on the boundary and one dropped session costs a tier. Setting
the target *below* the sustained rate gives the clamp headroom to absorb a missed session
entirely. Measured: at 4×, 5× and 7×/week a rest day moves the level by exactly zero.

Being precise about the guarantee, because "does not visibly drop" is easy to overclaim: at
2–3×/week — below the target rate — a rest day does cost one tier of ten. That is the metric
honestly reflecting a genuinely lower training rate, and it is a *gradual ease*, never the
reset a consecutive-day streak would inflict. `tests/consistency.test.js` pins both halves:
zero movement at 4–5×/week, and "at most one tier, never to zero" below it.

### 55. `streakLevel` is absolute where `glow` is relative, and that asymmetry is the point

`glow` measures the user against their *own* prior baseline — right for warmth, because a
2×/week trainer holding their own pattern deserves to read as consistent. `streakLevel`
measures against a fixed 3.5×/week target instead.

Making it baseline-relative would have been the "consistent" choice and would have been
wrong: a beginner's baseline is near zero, so their second session would light all ten tiers
and the mechanic would have nowhere left to go. The brief's stated purpose for discrete tiers
is "a beginner unmistakable visible progress" — which requires an absolute scale with room
above them. Both numbers are exposed from `activityVisualState()`; `CLAUDE.md` states the
distinction so a future change doesn't quietly collapse them into one.

### 56. The Mandelbrot is rendered twice at seed time and never computed in the frame loop

The brief flags it explicitly: "do not compute a full Mandelbrot per frame". `buildMandelbrot()`
renders two offscreen buffers when the skin mounts or resizes — one at 14 iterations (coarse,
soft) and one at 96 (filaments resolved) — and the loop only ever `drawImage`s them.

Cross-fading *between the two buffers* is what makes "faint and low-detail → vivid and sharply
resolved" a real change in resolved structure rather than the same picture at two opacities.
It costs one extra `drawImage` per frame, which is nothing, and the per-pixel work happens
once. This is the only per-pixel code in `backdrop.js`, and the file header now says so
rather than continuing to claim there is none.

Measured after the change: fractal 2.9% of one core over baseline, unchanged from before the
Mandelbrot existed, against a 5% budget.

### 57. The feature band stops above the tab bar — found by screenshotting, not by testing the canvas

First implementation put all three signature graphics in the literal bottom third of the
viewport. The canvas diagnostics were perfect: ten tiers lit, correct geometry, no errors.
The screenshot showed the bottom two pyramid tiers sitting behind the fixed tab bar.

"All ten tiers light up cumulatively" is false in the only way that matters if two of them
are behind opaque chrome — you cannot count what you cannot see. `featureBand()` now insets
the band by the tab bar's height, and `browser.test.js` asserts the band's bottom clears the
tab bar's top for every skin.

The general lesson, now in `CLAUDE.md`: `getImageData` on the backdrop canvas cannot tell you
what the page looks like. It sees neither the glass scrim nor the chrome drawn over it. A
graphic that is "prominent" on the canvas and invisible on the page passes every canvas-based
assertion. Screenshot the page.

### 58. Two new structural guards on the contrast proof, both prompted by this change

The proof rests on "the canvas only ever paints declared `--backdrop-*` tokens, all of which
are tested to lie inside `[base, ink]`". Adding a fourth skin with eight tokens surfaced two
ways that can quietly stop being true:

- **A renderer can read a token its theme never declares.** `readPalette()` supplies a
  hardcoded fallback for every token, so the skin renders fine — in a colour no contrast test
  has ever seen. `SKIN_TOKENS` in `backdrop.js` now declares which tokens each renderer
  reads, and a test cross-checks it against the stylesheet.
- **An additive composite op would break the bound.** Source-over alpha is a convex
  combination, so stacked draws land between the colours involved; `'lighter'` or `'screen'`
  would let two mid-tone layers sum past `--backdrop-ink`. Nothing used one, but nothing
  stopped it either. A test now asserts `globalCompositeOperation` never appears in
  `backdrop.js`.

Both are cheap, and both close a gap where the code would keep passing while the *proof*
silently stopped holding — the same failure mode as decision 32's "paint a colour that isn't
a token".

### 59. The glass scrim went from .88 to .92, and the opaque fallbacks were recomputed to match

The brief anticipates this: "A brighter, sharper graphic in the bottom third makes this
harder — if text sits over that region, strengthen the scrim rather than dropping contrast."

Worth being precise about what changed and why, because the numbers alone don't justify it:
contrast passed at .88, and still passes at .92 with 7:1+ margins everywhere. The reason to
strengthen it anyway is that a computed ratio is measured against a *flat* backdrop colour,
and the bottom third is no longer flat — it's a Mandelbrot's filaments, or ten tier seams, or
plate edges. Text over high-frequency detail reads as harder work than the same ratio over a
smooth gradient, and WCAG's arithmetic doesn't model that. The tab bar sits directly over the
band, so it was the concrete case.

`--surface`/`--surface-2` are documented as "the scrim over `--backdrop-base`", used as the
opaque fallback where `backdrop-filter` is unsupported. They were computed at .88, so they
were recomputed at .92 — otherwise the documented invariant would have quietly become false
and the no-blur fallback would no longer match the blurred rendering.

### 60. Kemet's `--backdrop-ink` is a bright cyan, chosen against the scrim rather than by eye

`--backdrop-ink` is the luminance *ceiling* — the lightest colour the canvas may paint — and
neon detailing needs headroom that a dark ceiling doesn't give. Rather than picking a colour
and hoping, I swept candidate ceilings against the composited scrim first: at .92 alpha the
worst text pair stays above 7:1 even with an ink luminance of 0.31. `#5f8f96` (0.243) leaves
room for the cyan hieroglyphs (0.174) and violet arcs (0.158) while keeping every text pair
at 7.45:1 or better — comfortably clear of the 4.5 floor at the *lightest* extreme the
animation can reach.

`scripts/check-skin-palettes.mjs` was the tool for this, which is what it exists for: tune
the palette before it reaches the stylesheet, using the same arithmetic the test enforces.

---

## The "3kg shows as 300kg" report, and the audio-persistence verification

Per `docs/FOLLOWUP_PROMPT_AUDIO_VERIFY_AND_WEIGHT_BUG.md`.

### 61. The weight was never wrong — the volume line was being misread, and that is still a real defect

The brief asked, correctly, to establish whether this was a storage bug or a display bug
before touching anything, because a storage bug would mean existing data is corrupt. I
checked that first, empirically rather than by reading code:

- **Storage is correct.** Logged 3, 3.5, 30 and 300 kg through *both* entry paths (voice with
  a stubbed recogniser, and the tap-to-text/manual path), then read the raw `SetEntry.weight`
  straight out of IndexedDB. Every value round-tripped exactly: `3` stored as `3`.
- **Every weight renders correctly, on every screen.** Today, Diary and Progress all showed
  `3 kg × 10`. `describeSet()`, `formatNumber()` and `formatWeight()` are all correct, and
  there is no stray `× 100` anywhere in the source (checked directly — every `* 100` in the
  codebase is a two-decimal rounding idiom with its matching `/ 100`).

So there is **no data corruption and no repair migration to write.** Saying so plainly is
the point of this entry: a migration written on the assumption of a write-path bug would
have rewritten correct user data, which is far worse than the reported symptom.

What the user actually saw is real, though. Reproduced exactly by logging a realistic light
session — 3 kg × 10 reps × 10 sets — which rendered:

```
10 sets · 300 kg volume
Bench Press
  1  3 kg × 10
  2  3 kg × 10
  …
```

`300 kg` is arithmetically right (3 × 10 × 10 = 300 kg of total volume) but it is a bare
number in a weight unit, sitting one line above a list of `3 kg` sets, with a single
trailing word carrying the entire burden of distinguishing the two. Reading that as "it
thinks my 3 kg is 300 kg" is not a misunderstanding — it is the display inviting the wrong
parse.

**Fix:** the label now leads. `10 sets · total volume 300 kg`. Both Today and Diary route
through one shared `formatVolumeLine()` in `progression.js` so they cannot drift apart
again. Notably the plain-text weekly summary already did this (`VOLUME     300 kg`) — the UI
was the odd one out, and the fix brings it into line with a convention the codebase had
already settled on elsewhere.

**Regression cover** (`browser.test.js`): one test logs 3, 3.5, 30 and 300 kg via both entry
paths and asserts, for each, that IndexedDB holds the exact value and that all three screens
render `N kg × 10` and never `N×100 kg × …`. A second test asserts the volume line reads
`total volume 300 kg` and specifically *not* `300 kg volume`, so the old phrasing cannot
come back.

### 62. One related inconsistency found and deliberately left alone

Sets render in the unit they were logged in (`describeSet` uses `entry.unit`), while the
volume line converts to the user's display-unit preference. A set logged in kg by someone
whose display unit is lb therefore shows `3 kg × 10` above `total volume 66 lb`. Both
numbers are correct and each is right in its own terms, but they are in different units on
adjacent lines.

Not changed, because both candidate fixes are worse than the situation: converting the set
display would show someone a weight they never entered and cannot match to the plates they
loaded, and pinning volume to the set's unit breaks down the moment a session mixes units.
Flagged here rather than silently accepted, per the brief's instruction about ambiguous
cases — it is a judgement call, and it is the user's to overturn.

### 63. The audio guarantee is now enforced at runtime, and the claim narrowed to what is actually provable

"No audio is ever stored" was previously enforced only statically — `pwa-static.test.js`
bans `MediaRecorder`/`getUserMedia`/`AudioContext` in the source. That proves the app cannot
*capture* audio, which is the strongest part of the argument, but it never demonstrated the
storage side.

`browser.test.js` → "a full voice log writes zero audio bytes to any app-controlled storage"
closes it: it drives a complete voice log (mic tap → stubbed recogniser → transcript →
confirm → commit) and then sweeps every storage backend the origin can write — *every*
IndexedDB database rather than just RepTrack's, every Cache Storage entry and its
content-type, `localStorage` and `sessionStorage` — recursively inspecting values for
`Blob`s, `ArrayBuffer`s, typed arrays, `data:audio/…` URIs, audio MIME types and long opaque
base64 runs. It additionally asserts the committed set carries no field outside the
documented schema, so a binary payload can't ride along on a legitimate record.

**I verified the test fails when it should**, rather than trusting a green pass on a check
that might assert nothing: planting an `audio/webm` Blob, a `data:audio/…` string, a raw
`ArrayBuffer` and a 2000-character base64 run across IndexedDB and `localStorage` produced
exactly four findings.

**The claim in the docs was narrowed to match what is provable.** `CLAUDE.md` and
`DEPLOYMENT.md` now say: the Web Speech API is a live recognition stream, not a recorder, so
the app never receives audio to begin with — a stronger position than "we delete it" — and
the tests cover storage *this origin controls*. They explicitly do **not** cover what Chrome,
Android or a platform speech service does inside its own process; some implementations
recognise server-side and may buffer audio there. That is invisible to the app and
unclearable by it, and claiming otherwise would be overreach. Anyone needing a guarantee
that spans the platform should use the tap-to-text fallback, which reaches every voice
feature without a microphone.

---

## Monthly-progress halo (Kemet) and white-hot bars (Forge)

Per `docs/FOLLOWUP_PROMPT_MONTHLY_HALO_1.md`.

### 64. `monthPercent` is a third metric, kept deliberately separate from the other two

There are now three independent signals feeding the skins, and the brief is explicit that
the new one must not be conflated with `streakLevel`:

| | `glow` | `streakLevel` | `monthPercent` |
|---|---|---|---|
| Window | rolling 14/28 days | rolling 14/28 days | this calendar month |
| Scale | 0–1 continuous | 0–10 integer | 0–1 continuous |
| Measured against | the user's own baseline | an absolute target | days elapsed this month |

They are layered, never combined: Kemet shows tiers *and* a halo, Forge shows barbell clarity
*and* white-hot bars. A strong rolling streak crossing into a new month legitimately shows a
full pyramid with the halo just starting — that is the honest picture of two different
things, and collapsing them into one number would lose it.

### 65. Elapsed days as the denominator, exactly as the brief instructed, and it matters more than it looks

`monthPercent = training days this month / day-of-month`. The brief pre-empted the naive
implementation and it was right to: against the full month, training every single day of the
first week caps at 7/31 ≈ 23%, so a perfect run would leave the halo dark until mid-month.
Against elapsed days a perfect run reads 100% on any date. There is a test named for exactly
that case, asserting both the 100% and that the naive denominator would have read under 25%.

The honest cost, stated in `CLAUDE.md` rather than damped away: early in a month the metric
is *jumpy* by construction — on the 3rd, one missed day is 67%. That is inherent to the
definition being asked for, not a defect, and widening the window to smooth it would quietly
turn it back into the rolling metric we already have.

### 66. The month boundary carries the previous month out over two days

The raw ratio resets hard at midnight on the 1st: a month finishing at 100% becomes 0/1 the
next morning and the halo would slam off. `MONTH.carryDays: 2` blends the previous month's
final figure out linearly, so a perfect June reads 100% → 67% → 33% → 0% across the 30th,
1st, 2nd and 3rd. Chosen over damping the ratio itself because it touches only the boundary,
leaving the metric's definition intact everywhere else.

### 67. Two new backdrop tokens per skin, and the luminance ceiling had to rise for both

`--backdrop-ink` is the ceiling — the lightest colour the canvas may paint — and both new
effects reach past the old one: Forge's bars go white-hot, Kemet's halo goes bright gold.

Raising ink alone would have silently changed the *existing* streak visuals, because both
renderers used `ink` as the warm/bright endpoint of their `mix()` calls. So the old value
got its own name in each skin — `--backdrop-glow` (Forge) and `--backdrop-star` (Kemet), both
unchanged in value — and `ink` became purely the ceiling. Existing appearance is byte-for-byte
identical; only the headroom moved.

Verified before writing any CSS that the brighter ceilings still clear the contrast floor at
the *lightest* extreme: worst text pair is 6.35:1 (Forge) and 6.78:1 (Kemet) against a 4.5
requirement. The .92 scrim does the work — a near-white backdrop still only lifts the panel
to `#251d18`.

### 68. Heat and halo colours are token cross-fades, not blends

Both new layers could have interpolated toward a computed colour. Neither does. Forge's
dull-red → orange → yellow → white ramp picks the two adjacent stops from four declared
tokens and draws each at a weight; Kemet's halo layers `--backdrop-halo` and
`--backdrop-halo-hot` at separate alphas. Every pixel is therefore a literal declared token
at some alpha — a convex combination, provably inside `[base, ink]` — and neither needs the
bespoke luminance proof that Forge's one remaining `mix()` still requires.

### 69. The flicker cap became skin-wide, because two layers can now flash independently

Kemet runs two bolt tracks: the streak-driven pyramid crawl and the month-driven halo
lightning. Each obeying `minIntervalS` separately is *not* the same guarantee as before —
two tracks could put flashes 0.1s apart on screen while both satisfied their own floor.

Added `lastFlashAt`, a module-level gate every track must clear before firing. The cap is now
a statement about what the eye actually sees rather than about any one layer. This is a case
where honouring the brief's constraint ("same flicker-hazard cap as all prior lightning
effects") required *changing* the mechanism, not just reusing it.

### 70. Two visual corrections found by testing and by looking, not by reading the code

- **The halo plateaued at 58%.** `brighten` was a smoothstep saturating at 0.58, so the top
  forty points of the range added sparks and arcs but no actual light — while the brief calls
  for "halo at its brightest" in the 90–100% band. Caught by the browser test that sweeps
  month-percent expecting a monotonic rise. `strike` now feeds ring brightness too.
- **The Forge bloom washed out the plates.** The first bloom radius was proportional to
  segment *width*, which on the full-length rod threw a halo wide enough to obscure the
  plates — and the plates are what carry the streak signal. Two layers that are meant to be
  independently readable had become one. Replaced with an inflated-outline glow that follows
  whatever shape it is given, so the rod and the vertical bars each glow along their length.

### 71. A test that measures the wrong thing is a broken test, even when it fails "correctly"

"Both metrics high must exceed either alone" initially failed on Kemet — and the code was
right. Peak pixel brightness cannot rise when the halo is by construction the brightest
element on screen; lighting the pyramid tiers beneath it adds a great deal of light without
touching the maximum. Switched that assertion to *average* brightness (total light), which is
the measure that actually matches the claim, and kept max brightness for the "is the peak
brighter" assertions where it is the right instrument. Both helpers now sit side by side with
a comment explaining when each applies.

### 72. Follow-up tuning from live review: the halo is a flattened torus, and the vertical bars glow

Two adjustments after seeing it running:

- The halo was a perfect circle, which read as a drawn ring with a hole punched in the middle
  rather than a glow — and a circle wide enough to look deliberate is also tall enough to
  reach the card panel above it, which would have forced either overlapping the UI or
  shortening the pyramid. It is now an ellipse at roughly 1:0.32. Flattening buys the width
  without the height: it sits in the gap and the pyramid keeps all ten tiers.

  **The first version of that torus cost 10.8% of a core — double the budget — and dropped
  Kemet to 16fps.** It was built from four concentric strokes of the ring band, which looked
  right and was quietly ruinous: stroking an ellipse with a ~32px line width is a large
  antialiased fill, four times a frame. Rebuilt as a *single* radial gradient with the band
  shaped into its colour stops, drawn through a y-scale to make it elliptical — same picture,
  3.5%. `npm run skins` caught it on the acceptance pass, which is the entire argument for
  that gate running every time rather than once per feature. Worth noting the run that caught
  it also threw a 9.4% outlier on Fractal, which two clean re-runs did not reproduce — a
  measurement on a loaded machine, not a regression. Re-run before acting on a number.
- The white-hot layer glowed the rod but left the vertical bars looking cold beside it. They
  now take the same heat ramp at 1.35× intensity — they are the tallest, most readable pieces
  of the barbell, and the effect is called "white-hot bars".

### 73. The 3D skins are hand-rolled WebGL2, and "≤ 20 KB" is met gzipped, not raw

The brief asked for no 3D library, with the engine at ≤ ~20 KB. The renderer core
(`js/gl.js`: compile, buffers, the multisample target, six matrix functions, screen-space
thick lines) is **6.1 KB raw**. The four scenes (`js/backdrop-gl.js`) are 39.6 KB raw, and
most of that is GLSL source held as strings. Shader text does not minify the way JS does
without a build step, and this project has no build step. Shipped size is **16 KB gzipped**
for the core plus scenes, 19 KB with `theme-engine.js` included. So the target is met as
transferred and missed as raw bytes on disk. For scale, Three.js is ~600 KB raw. No
dependency was added, so no exception needed recording.

### 74. The contrast proof moved from "by construction" to "by a bounding pass"

The 2D renderer keeps every frame inside `[--backdrop-base, --backdrop-ink]` because it
only paints token colours with source-over blending (#40, #68). Lit 3D shading, specular,
bloom and additive glow cannot promise that. So the WebGL2 renderer draws each scene into
an offscreen target, and one final pass clamps every pixel's relative luminance into that
range. It scales down above the ceiling and adds equal grey below the floor. Both are exact
in linear RGB, because luminance is linear there. Consequences:

- **Additive blending is allowed in WebGL scenes only.** The halo, sparks, embers and
  bolts all use it, as the brief asks for the halo. The old rule still binds the 2D
  renderer, where nothing clamps afterwards, and `contrast.test.js` still enforces it
  there. CLAUDE.md now scopes the rule accordingly.
- **The guarantee is checked on pixels, not argued.** `browser.test.js` reads every pixel
  of all four skins back at five metric combinations and asserts none exceeds the ink
  ceiling. Before this pass that test read the 2D canvas directly, which under WebGL is
  never drawn, so it would have passed vacuously. All pixel reads now go through
  `__backdrop.readPixels()`, which serves whichever renderer is live.
- **In the full-screen view the ceiling is lifted to white.** No text sits over the graphic
  there except the level pill and two buttons, which carry their own 92% glass scrim, and
  `visuals.test.js` checks them at 4.5:1 against the real pixels.

### 75. Flash safety is now WCAG 2.3.1's number, enforced by one limiter

Previously the rule was a stricter floor, invented for this app: no flash closer than 3.5 s
to the last (#69). This brief explicitly wants faster, more frequent lightning that is
capped at **3 flashes in any 1 s window**, in code. So `theme-engine.js` has one
`createFlashLimiter()`. It is a sliding window, not a per-second bucket, which would allow
six flashes across a second boundary. Every bolt in both renderers requests it, so the cap
covers what the eye sees, not any one layer. The scheduling rate is set well below the cap:
at maximum intensity each track averages one strike per ~1.2 s. Intensity buys branching
and frequency up to that rate, never past the cap. The cap is tested for every theme in
node (10 simulated seconds at 30 and 60 fps) and in real Chromium (10 s at maximum).

This is a relaxation of the old floor, made deliberately because the brief asked for it.
If strikes ever feel like a strobe on a device, raising `LIGHTNING.fastDelayS` is a
one-number change and stays inside the WCAG cap either way.

Found on the way: a strike booked while intensity was low (up to ~10 s away) was not
pulled in when intensity jumped, so lightning lagged real progress. `updateBoltTrack` now
caps a pending wait at the current level's longest gap.

### 76. Terminal and Fractal ink were raised, because their ceilings made them invisible

Terminal's `--backdrop-ink` was `#2f5567`, luminance 0.08. That was the cause of the earlier
"barely visible" bug, and a 3D field bounded by it could not be bright either. Fractal's
`#4a3a7a` (0.06) capped the zoomed filaments at a murk. At 92% glass both had a lot of
headroom: the new inks (`#7fd8ec`, `#cdbdf8`) still leave the worst text pair at 6.7:1 and
6.5:1. `contrast.test.js` re-proves every pair against the new range. The 2D fallback gets
brighter too, which is intended.

### 77. The full-screen level label, and "the activity visuals never speak"

CLAUDE.md says no streak counts and no copy derived from consistency. The brief explicitly
asks for "Tier 6 of 10 · 58% this month" in the full-screen view, so it is there, kept
inside the spirit of the rule. It states only what has been earned and never a gap, a
count of missed days or a nudge. It appears only in a view the user chose to open, hides
with one tap, and is not `aria-live`, so it is never announced unprompted. It reads the
values the scene is actually drawing, so label and picture cannot disagree. The
`theme layer never scolds` test still passes over every tab.

### 78. CPU is measured, but on a machine with no GPU, and the numbers say so

`npm run skins` now reports per renderer. With WebGL2, app JavaScript costs **+0.7–0.9% of
a core**, the same as the 2D skins. Total main-thread time reads 56–82%, which looks
alarming, so it was investigated before being explained. A WebGL2 canvas that only clears
costs 14% of the main thread here versus 3% for 2D: with no GPU, Chromium composites in
software and reads every WebGL frame back synchronously. The rest is the main thread blocked
on SwiftShader, which runs the GPU work on 2–3 CPU cores. A phone does that on its GPU,
asynchronously. So the gate is the app's own JavaScript for WebGL2 and total CPU for the 2D
fallback, and the blocked time and the GPU-process figure are recorded beside it, not
hidden. The real ~5%-on-a-phone answer needs the phone (`MANUAL_TEST.md` Check 2).

Real GPU load still matters on a phone, so two choices bear on it:

- **4× MSAA only below 2× device pixels.** At DPR 2 the pixels are small enough that
  multisampling would roughly quadruple fill bandwidth for edges nobody can see.
- **`min(devicePixelRatio, 2)` is honoured on the Today view too**, as the brief says, even
  though 92% glass covers most of that frame. Rendering Today at 1× would cut its GPU work
  roughly fourfold. It is the first thing to try if the phone check runs warm, and is not
  done pre-emptively because the brief asked for sharpness.

GL context creation and shader compilation are lazy: nothing happens until a glass skin is
chosen, and each skin compiles only its own programs. A test caught the alternative. Eager
creation slowed boot enough that the Light theme was applied late after a reload.

### 79. Class/PT attendance: schema only, a real migration, no SCHEMA_VERSION bump

`Session` gains `sessionType` (`gym | run | class | pt`) plus null `className`,
`instructor`, `location` and `attendance`. The brief says existing sessions migrate "to gym
or run". Runs live in their own store and are not Sessions, so every existing Session is a
gym session. `'run'` is reserved for a future where a run is logged as a Session. The
database goes to version 2 solely to stamp that field on old records. Older backups are
filled on import. `SCHEMA_VERSION` (the backup format) is **not** bumped: the top-level
shape did not change, and bumping it would make older app versions refuse newer backups
they can read perfectly well.

The later-build spec is in `docs/PHASE_ROADMAP.md`, not a new `ROADMAP.md`, so there is one
roadmap rather than two that drift apart.

### 80. Two things the brief referred to that did not exist

- **A "passcode gate"** is listed among existing tests to keep green. There is no passcode
  gate anywhere in the code or tests. Nothing was built for it, because inventing an auth
  feature inside a visuals pass would be the wrong place to do it.
- **The browser tests had been silently skipping** in any environment where Playwright
  ships `chrome-linux64/` rather than `chrome-linux/`. The helper now finds both. Chromium
  also needs `--enable-unsafe-swiftshader` to keep software WebGL. Without it, a future
  Chromium would quietly drop the tests to the 2D fallback and they would test the wrong
  renderer.

### 81. Terminal's progression is now visible in a still frame, not just in motion

On review, Terminal at 0 and 0.5 looked almost identical in screenshots. Most of what scaled
was speed and flicker rate, which a still cannot show. Its brightest glyphs also already hit
the ink ceiling at 0, so "brighter" had nowhere to go. Four changes make the reward something
you can see at a glance. Density now rises from 35% of columns (was 65%). A glowing
`--backdrop-ink` head is earned: 12% of columns at 0, rising to all of them. Trails lengthen
from 6 to 14 glyphs. Packet bursts start at 0.3 instead of 0.45. The stream colours' base
gain went up (1.1 → 1.5) so the sparser 0 state stays readable. Measured over 12 frames,
bright-glyph coverage goes 0.24% → 0.99% → 4.77% across 0 / 0.5 / 1. The bounding pass still
clamps every pixel and the scene has no lightning, so neither the contrast proof nor the
flash cap is touched.

### 82. Why Forge drag-to-rotate "did nothing", and the plates that now load with the level

**Root cause, measured before fixing.** None of the three suspects in the brief. The drag
handler was not keyed to Kemet: the same 100px drag moved both scenes' rotation angle by
the same 1.20 rad. Forge simply applied that angle about the **barbell's own long axis**
(`rotationX(f.spin)`), the axis it auto-rotates around. A barbell is almost perfectly
symmetric about that axis, so a 69° turn changed **0.11%** of the screen (the plate spokes
and grip knurl), against **6.5%** for the same drag on Kemet. The handler also only read
horizontal movement, so turning it end-on or flipping it was impossible. The previous
test checked the rotation *number*, which did change, rather than the picture, so it passed.

**Fix: one shared orbit in `theme-engine.js`.** Drag is now a world-space yaw (horizontal)
and pitch (vertical) offset applied *on top of* each scene's own auto-rotation, so any
scene turns the way the finger moves, whatever axis it spins on. While held, auto-rotation
stops. On release the offset eases back along the shortest path (τ 0.45 s) while
auto-rotation resumes. Under reduced motion a drag still turns the held frame, because the
user chose that motion, but nothing eases or auto-rotates afterwards. `graphic-view.js` has
one pointer path for both themes, and arrow keys (now including Up/Down) go through the
same three calls. Kemet behaves slightly differently from before: a horizontal drag used to
be folded permanently into its spin, and now eases back too, to match Forge. No pinch-zoom:
Kemet never had it.

The tests now assert pixels and on-screen positions. A drag must change >2% of the frame,
dragging right must move the near side right, and dragging up must tilt the near end up
and the far end down.

**Plates (`streakLevel` → per-side plates, per the brief's table).** The level 1–3 swaps
(small → medium → large) were kept. In screenshots they read naturally as "heavier", so the
fallback to one-pair-per-level was not needed. Further choices:

- **Colours:** large red, medium blue, small green. The competition convention runs red /
  blue / yellow / green / white by weight, and with three sizes I skipped yellow, which
  reads poorly next to a yellow-hot bar. They are `--backdrop-plate-*` tokens, so the
  contrast tests cover them, and the bounding pass still clamps every pixel. Plates take
  only a 10% wash of the heat glow (steel takes 100%), which is what keeps them
  distinguishable when the bar is white-hot. `visuals.test.js` samples their rendered rims
  at heat 0 and 1.
- **Countable stacks:** identical plates side by side merged into one block, so each plate
  has a dark seam at its faces.
- **Fit:** the sleeve is sized from the table. Level 10 (four large) ends 0.003 units short
  of the end collar.
- **Motion:** one plate moves at a time, as on a real bar. An outer plate comes off before an
  inner one changes, and new plates go on inner-first. On: 0.6 s slide from past the sleeve
  end, easing into its seat. Off: 0.9 s, fading as it slides out, with no frame-to-frame
  jump. Voice recognition and a hidden page pause it (the loop stops); reduced motion snaps
  to the right plates.
- **Between visits:** `settings.forgePlatesSeenLevel` remembers the level whose plates last
  settled on screen. If the level is higher next time Forge opens, the new plates go on in
  front of the user once. If it is *lower*, the bar just shows the right plates: replaying a
  lapse as plates coming off would be exactly the punishment the theme exists to avoid. An
  install that predates the setting (`null`) starts in place. The save goes through a new
  `state.rememberSetting()`, which does not notify subscribers. A test caught
  `updateSettings()` here: it re-rendered every view and re-pushed the activity values in
  the middle of an animation.
- **Heat and plates are independent layers.** A fully loaded cool bar and a lightly loaded
  white-hot one are both shown in `VISUALS.md`. Pause activity effects freezes the level,
  and therefore the plates.
- **The 2D fallback is unchanged** (fixed plates, no orbit). It only runs without WebGL2 or
  during a lost context. Extending it is straightforward if wanted, but it was left out to
  keep the change to what was asked.

Forge's "brighter as the level climbs" assertion now uses total light instead of the peak.
Plates cover part of the brightest steel, so the peak can dip slightly (539 → 530) while
total light nearly triples (26 → 42 → 71).

### 83. Kemet's hollow underside: the base face was never in the mesh

**Cause, checked before fixing:** not culling. Face culling is never enabled anywhere in the
renderer (no `CULL_FACE`/`cullFace` in the code), and winding therefore never hid anything.
`pyramidMesh()` simply looped over the **four side faces only**. A pyramid seen from the
default camera never needed a base, so it was never built. Once drag-to-rotate could flip
the pyramid, looking up from below showed the inside of the four faces
(`docs/screenshots/kemet-base-before.jpg`).

**Fix:** a square base (face 4) built from exactly the same four corner vertices as the
sides, so there is no gap at the edges, with an outward normal straight down. It is lit by
the same light as the faces, and the light from above leaves it as dark stone under the
ambient term, as an underside should be. The inscription `RepTrack © ArtyG-Dev` is drawn
once with a system font stack (no font file) into a cached canvas texture: sharp lettering
in one channel, a blurred copy in another for the glow. It renders in `--backdrop-gold-hot`
with a `--backdrop-glyph` (cyan) halo, so it reads as engraved rather than a label.

**Not mirrored, by construction:** the base's u runs along +x and the text's "up" along +z.
Seen from below (looking up +y), right × up = +x × +z = −y, which points back at the
viewer, so it is a proper rotation of the page, never a reflection. `visuals.test.js`
checks it on screen: from below, the base faces the camera, the text's start is left of its
end, its top is above its centre, and it is centred. The default camera looks down on the
pyramid, so the base never faces it in normal Today view (also asserted), and nothing
changes under reduced motion.

### 84. Forge spins level on a turntable, opposite to Kemet

The old auto-rotation was a slow roll about the bar's own long axis, which a round bar
barely shows (the same symmetry behind #82). Forge now turns about the vertical axis with
the bar level, showing front, end-on and back, in the opposite direction to Kemet. Both use
the shared intensity-scaled speed and the one-turn-per-8-s cap. The axis and direction are
one constant, `FORGE_AUTO_ROTATION = { axis: 'vertical', direction: -1 }`, beside
`KEMET_AUTO_ROTATION`; `'tumble'` (end over end) is the documented one-line alternative.
The forge glow, embers and heat haze are now positioned from the turning bar, so they swing
round with it rather than staying put while it turns. Drag works as before through the
shared orbit and eases back into this spin; reduced motion has no auto-rotation (tested).
`visuals.test.js` compares the two themes over ~1 s: Kemet's heading rises, Forge's falls,
and the bar's end stays at exactly world height 0 while it swings round.

### 85. Terminal streams half-width katakana, half of them mirrored, with a Latin fallback

**Character set: half-width katakana** (U+FF66–U+FF9D), chosen over full-width. They are
the narrow forms, so a column reads as a dense vertical stream at the rendered sizes, where
full-width glyphs crowd the cell. 22 of them replace the Latin letters A–F; the ten digits
stay. **About half the glyphs are mirrored**, picked by a hash of (column, slot, glyph
lifetime). The same lifetime key that picks the character picks the mirroring, so a glyph
keeps its orientation until its character changes and never flips frame to frame. The atlas
holds a normal row and a mirrored row, drawn once (`scale(-1, 1)`) and only sampled by the
shader, with no per-frame `fillText`. `theme-engine.test.js` checks the formula's split
(about 50%) through a JS twin, `mirrorFlag()`.

**No font file.** The atlas uses the system stack `"Noto Sans CJK JP", "Noto Sans JP",
"Hiragino Sans", "Yu Gothic", sans-serif`; Android ships Noto Sans CJK. **No tofu, ever:**
before building the atlas, every katakana in the set is drawn and compared with a character
no font has (U+FFFF, which every browser draws as the same box) and with blank. Every glyph
must differ from both and from each other. Otherwise the old `0–9 A–F` Latin set is used,
unmirrored, exactly as before. `visuals.test.js` forces that path by making the canvas draw
katakana as U+FFFF, and asserts the Latin set.

The headless machine here had no CJK font, so the `fonts-noto-cjk` OS package (the same
Noto Sans CJK family Android ships) was installed to render the screenshots. That is a
property of this test box, not the app: nothing was added to the repo or the footprint, and
on a box without it the test expects, and gets, the Latin fallback.

### 86. Terminal: a clamped look-around, through the one shared orbit

Terminal is a place, not an object, so dragging moves the **viewpoint** around inside the
field: the look direction turns and the field follows the finger, as in a panorama. It goes
through the same `orbit*` handler as Kemet and Forge. `ORBIT_STYLE` in `theme-engine.js`
gives each scene its rules:

- **Terminal:** clamped to ±40° yaw and ±25° pitch, easing home over about a second
  (τ 0.3 s), and snapping home on release under reduced motion.
- **Kemet and Forge:** unchanged. Unclamped, τ 0.45 s, and they stay put under reduced motion.

The clamp limits the accumulated angle, not the finger's travel, so a drag past the stop
responds the instant it reverses. The floor-grid shader turns its rays by the same yaw, so
the grid, packet bursts and glyphs stay locked together.

Two things the clamp needed that it didn't obviously need:

- **The field had to be widened.** Columns were placed in the straight-on frustum only
  (±0.55 × depth), so turning 40° would have shown empty space. They now span ±1.3 × depth,
  enough for the full yaw plus the half field of view, and there are 170 of them instead of
  72 to keep the visible density the same.
- **The near field was empty.** Looking down showed only the floor, so the nearest columns
  now start at 1.2 units instead of 3.

**Billboarding is by construction.** The glyphs are GL point sprites, which are always
screen-aligned, so a katakana never turns edge-on whatever the view. They still sample the
same cached atlas, mirrored row included. Data velocity, the katakana mix, the Latin
fallback and the flash limiter are untouched.

### 87. Fractal: drag recolours (hue and warmth), remembered everywhere

In the Fractal's full-screen view a drag changes **which colours** are used and never moves
the view (no rotate, pan or zoom). Horizontal movement turns the hue: one screen width is a
full turn, and it wraps. Vertical movement sets warmth from −1 to +1: up warms, it's
clamped, and it doesn't wrap. It is driven by *movement*, so a tap or the start of a new
drag can never jump the colours, and a press only starts recolouring once it travels past
the tap slop. The arrow keys do the same in steps of 15° of hue and 0.1 of warmth.

**A transform, not a new palette.** `tinted()` in the bloom and Mandelbrot shaders rotates
the existing colours about the grey axis and leans them warm or cool. Progress still drives
saturation, iterations, zoom and detail exactly as before. The inside of the set is untouched,
and so is the lightning colour, which is drawn separately. A colour change never goes near
the flash limiter. The luminance-bounding pass still clamps every pixel.

**Memory.** `settings.fractalColour` (`{ hue, warmth }`, default `{ 0, 0 }`) is saved when the
full-screen view closes, and only if it changed. `app.js` applies the saved value on boot and
after every state change, which is how **Reset Fractal colours** in Settings and a JSON
**import** take effect with no extra wiring. It skips this while the full-screen view is open,
where the user's live drag is the truth. The export already carries every settings row, so
the colours travel in backups with no format change (`db.test.js` round-trips them).

**The first-use hint** ("Drag sideways to change colour, up and down for warmth") shows the
first time the Fractal opens full screen, and `settings.fractalHintSeen` is set when it
shows. It is dismissed with *Got it*, or by simply starting to recolour.

**Contrast:** the sweep the brief asked for (hues 0/90/180/270° × warmth −1/0/+1 × intensity 0
and 1, measured against real pixels behind every text element on Today) passes all 24
combinations at ≥ 4.5:1. The bounding pass already caps luminance whatever the hue, so the
glass scrim did not need strengthening, and the user's colour range is not limited.

**A bug found on the way:** Esc (and the arrow keys) only worked while focus was inside the
dialog. Pressing on the scene moves focus to the page body, so after any drag, Esc did
nothing. Keys are now handled at document level while the view is open. This affected Kemet
and Forge too, and has its own test.

The 2D fallback renderer is not tinted. It only runs without WebGL2.

### 88. Baseline before the plans / body-map / three-skins pass (Stage 0)

`npm ci`, `npm test` and `npm run acceptance` on `960cb93`, before any change: **272 tests
passing, 0 failing**. Lighthouse: PWA 100; Accessibility 100 on all six themes; Performance
85 (Light), Best practices 100, SEO 92 (the deliberate noindex, #27). The four animated
themes score Performance 50–55 on this machine because headless Chromium here renders WebGL2
on the CPU (#78); it is recorded, not gated. Skin cost, app JS over baseline: Terminal +0.8%,
Fractal +0.7%, Forge +0.9%, Kemet +1.0%. Footprint 3.508 MB of 50 MB. Nothing was failing,
so no Stage 0 repair was needed.

### 89. Stage 1: editing sets, quick adjust, "make that N", rest buzz, wake lock, backup reminder

- **Editing a set** reopens the same confirm sheet as a one-set editor: the set's own values
  are filled in, the exercise is fixed, and there is no "+ Another set". Saving goes through
  `state.updateSetEntry()`, which now **recomputes PR flags for that exercise** in true
  chronological order (date, then session start, then set order) and writes back only the
  flags that changed. An edit can create a PR or take one away; both directions are tested
  in `state.test.js`. Deleting a set is unchanged, as the brief asked, and does not recompute.
- **Quick adjust** buttons sit under each field, on every row of the sheet, for logging and
  editing alike: reps ±1, weight ± the user's progression step (`progressionStepKg`/`Lb`,
  by that row's unit), holds ±5 s. They are real 44 px buttons labelled with what they do
  ("Set 1 weight up by 2.5 kg").
- **"make that N" / "change that to N"** is a parser intent (`amend-last`) that proposes a
  new value for the most recently logged set and opens it in the editor. Nothing changes
  until it is confirmed. On a **hold** it changes the seconds, since a hold has no reps.
- **Rest buzz:** `navigator.vibrate([200, 100, 200])` when rest reaches zero, behind
  "Vibrate when rest ends" (on by default). **`Exercise.restSec`** (null = the default) is
  set in the Exercises editor; the timer started after a commit uses it.
- **Wake lock** (`js/wake.js`): held while a session is active and "Keep screen on during a
  session" is on (the default), released when the session ends or is discarded, and taken
  again when the page becomes visible. A refused or unsupported request is silent.
- **Backup reminder** (`js/reminders.js`, pure): after *finishing* a session only, if the last
  export was 30+ days ago (or never, with at least 5 sessions), and at most once every 7
  days. It is one toast with an "Export now" action, never a dialog, and never states how
  long it has been. `settings.lastExportAt` is stamped on every export, and Settings shows
  "Last backup: <date>" or "Never backed up". `toast()` gained an optional single action
  button for this.
- **Regression sweep** (`tests/sweep.test.js`) was added before any feature work and runs
  with the suite. It includes a real backup exported from the live schema-1 build
  (`tests/fixtures/backup-live-schema1.json`), so "old backups still import" is tested
  against a genuine file rather than a hand-written one.

### 90. Repair: the theme sweep could read diagnostics before the first frame

Once, under full parallel load, `sweep.test.js` → "every theme loads normally…" failed
transiently. It passed alone and in the next three full runs, so the message was never
captured. Cause: the test read `getDiagnostics()` straight after boot and asserted
`frames > 0`, and under heavy SwiftShader load the first frame of an animated skin can land
a moment after the shell is interactive. Fix: wait for the first frame before asserting.
Every assertion is unchanged; only the read is no longer racing the renderer.

### 91. Stage 1 live verification, and a GitHub-side deploy failure

`scripts/verify-live.mjs` (new; run after every stage) against the deployed site: service
worker scoped to `/reptrack/` with the single cache `reptrack-shell-v8`; the app reloads with
the network cut off after one visit; the real pre-work backup
(`tests/fixtures/backup-live-schema1.json`) imports complete (1 session, 5 sets, 1 run, 29
exercises); a logged set is tappable to edit and quick adjust works; the new Settings
controls are present; no console errors. All pass.

The first Pages run for the Stage 1 push failed **after** the tests passed. The artifact
uploaded, then `deploy-pages` reported "No artifacts named github-pages were found" and named
GitHub's own API as the likely cause. Re-running the failed job then hit the opposite
problem: the first attempt's artifact had appeared late, leaving two. A fresh run of the
workflow (`workflow_dispatch` on `main`) deployed cleanly. No code changed; nothing in the
repo caused it.

### 92. Stage 1b (added at the user's request): data safety, past sessions, RPE, warm-ups

Five gaps found while reviewing the app, none of them in Stages 2–5. The user approved
doing them before Stage 2.

- **Persistent storage.** Everything lives on the phone, and without
  `navigator.storage.persist()` the browser may clear an origin's data when the device runs
  low on space. It is asked once there is something worth keeping: on boot if sessions
  exist, and after finishing one. A fresh, empty install is never asked. Chrome on Android
  decides without a prompt and grants installed apps. Settings states the result plainly
  and offers "Ask the browser to keep my data" while it is not granted. Backups remain the
  real safety net, and the copy says so.
- **Earlier sessions.** "Log an earlier session" starts one on a chosen past date, and
  "Change date" moves an open one. Future dates are refused. The sets' denormalised
  `dateISO` moves with the session, and PRs are recomputed for every exercise in it,
  because moving a heavy session earlier can strip a later set's PR. Both directions are
  tested in the browser.
- **Editing from the Diary.** The Day view's sets open the same editor as Today's, via the
  exported `editSet()`, so finished sessions can be corrected.
- **RPE** gets an optional 1–10 field in the sheet (it was parsed and stored but never
  visible) and shows as "@ RPE 8" in set descriptions when present.
- **Warm-up sets** (`SetEntry.isWarmup`) are logged and badged but count toward nothing. A
  single `workingSets()` filter in `progression.js` and a 0 score from `recordScore()` keep
  them out of PRs, top sets, chart points, volume and the nudge. This was done before
  Stage 3 on purpose, so the muscle maths starts out excluding them rather than being
  reworked later. The zero-audio test's documented-schema list gains `isWarmup`. That
  extends the documented schema; the test's sweep and its "no unexpected fields" check are
  unchanged.
- **Found on the way:** `.btn` sets `display`, which beats the `hidden` attribute, so a
  hidden button stayed visible. `.btn[hidden] { display: none }` fixes it for every button.

### 93. Stage 1b live verification

`scripts/verify-live.mjs reptrack-shell-v9`: 15/15 on the deployed site, on repeated runs.
Cache v9 under `/reptrack/`, offline reload, the pre-work schema-1 backup imports complete,
the Stage 1 checks, and Stage 1b on the live build: "Log an earlier session" offered, a
spoken warm-up pre-ticks the box beside the RPE field, an open session can change date,
Settings states the storage protection, and no console errors. Two checks first failed
because the *script* read the page before an asynchronous re-render; both now wait for the
element. The app was right both times.

### 94. Stage 2: plans

A plan is a named, ordered list of exercises with targets (`plans` store, DB version 3;
backup `SCHEMA_VERSION` 2, and a schema-1 backup with no plans still imports as empty).
The version-3 upgrade only creates the store, so nothing already stored is touched.

- **Counting is pure** (`js/plans.js`, `tests/plans.test.js`). Logged working sets count
  toward the item with the same exercise; an exercise planned twice fills its items in
  order; anything unplanned, or done past every target, is Extra. Warm-ups never count.
- **The user's word beats the count.** Tick, untick and Skip are stored per session in
  `Session.planMarks` keyed by item index, so the plan itself is never edited by a session.
  A known edge: reordering a plan's items mid-session moves the marks to whatever item now
  sits at that index. Reordering mid-session is rare and the counted sets are unaffected,
  so a stable item id was not worth adding.
- **Nothing commits without confirmation.** Tapping an item opens the normal set sheet
  prefilled with the target, one row per set still to do. Voice logging needs no plan
  awareness at all: it logs a set as before, and the checklist counts it.
- **"Update plan to what I did?"** is a sheet with No focused, so dismissing it changes
  nothing. Yes takes each done item's set count and top set; items not done keep theirs.
  "Save as plan" in the Diary builds a plan from a finished session the same way.
- **Hold items** store `targetHoldSec` and null reps/weight; reps items the reverse, so a
  plan can't carry a stale field from an exercise that was changed in the editor.


### 95. Stage 2 live verification

`scripts/verify-live.mjs reptrack-shell-v10`: 19/19 on the deployed site. Cache v10,
offline reload, the pre-work schema-1 backup imports complete into the version-3 database,
the Stage 1 and 1b checks, and on the live build: a plan saves and is listed, starting from
it and tapping an item prefills its target, the item ticks at its target, and finishing
offers "Update plan to what I did?". No console errors.
Test count 303 → 320. Acceptance: Lighthouse a11y 100 in all six themes, PWA 100, skins
+0.8–1.0% app JS.

### 96. Repair: a new exercise's own rest time was dropped

Found while reading `db.makeExercise()` for Stage 3. Stage 1 added `restSec` to the
Exercises editor, but `makeExercise()` built the record from a fixed list of fields that
didn't include it, so a rest time typed when *adding* an exercise was lost; editing an
existing one worked, which is the only path the Stage 1 test drove. Cause: a new field was
added to the editor and to `updateExercise`, not to the constructor. Fix: `makeExercise()`
keeps `restSec` (null when blank). A db test covers both cases.

### 97. Stage 3: muscles and the weekly charts

- **Taxonomy and mappings** as the brief lists them; the seed mappings are in
  `exercises-seed.js` and the ones the brief spells out (Deadlift, Bench Press, Pull Up) are
  pinned by `tests/muscles.test.js`. Child's Pose has none: it is a rest pose, and claiming
  a muscle for it would put sets on the chart that weren't training. Downward Dog has only
  secondaries (hamstrings, calves) for the same reason.
- **The backfill's guess from `muscleGroup` is primaries only.** A guess that also claimed
  secondaries would add half-sets nobody chose.
- **Imports.** A Replace import brings the backup's settings, so the once-pass runs again
  if the backup predates it; a Merge keeps this install's flag. Either way an exercise
  arriving *without* the fields is filled, which is what "an old backup imports, then the
  backfill fills it" needs, while an empty list chosen in the editor is never touched.
- **Charts stay hand-rolled.** `computeBars()` is pure geometry beside `computeChart()`,
  with tests; this week is solid, last week a thin faint bar under it, on one shared scale.
  Rows are in taxonomy order (not sorted by count), so a muscle is always in the same place
  week to week; untrained muscles are left out. The picker below draws any muscle's last
  12 Monday-based weeks with the existing line chart.
- **Volume for a bodyweight exercise is its total reps**, and the metric's label says so,
  rather than a chart of zeros.
- **Chips**, not a multi-select: 18 toggle buttons with `aria-pressed`, 44 px tall, updated
  in place so keyboard focus stays on the chip just pressed.


### 98. Stage 3 live verification

`scripts/verify-live.mjs reptrack-shell-v11`: 22/22 on the deployed site, including the
restSec repair (#96), which shipped in this push. The pre-work schema-1 backup imports and
its exercises come out with muscles (Pull Up → lats), the weekly-sets bars draw, and the
volume and total-reps metrics are offered. No console errors. Tests 320 → 336; Lighthouse
a11y 100 in all six themes; skins within budget.

### 99. Stage 4: the body map

- **Hand-built and parametric.** `bodymap.js` draws the figure from ellipses and one
  outline polygon, generated from three proportions (shoulder, waist, hip half-widths), so
  neutral, male and female are the same drawing at different widths. It is a schematic,
  not anatomy: its job is to be tappable and readable at phone width. Muscles that show on
  both views (side delts, forearms, calves) are a control on one view only, so each of the
  18 muscles is exactly one button; the other drawing is `aria-hidden`.
- **Heat** uses four tokens per theme, mixed from each theme's card colour towards its
  accent. Heat is a fill, so `contrast.test.js` holds the top level to WCAG 1.4.11's 3:1
  against its card (for glass: the opaque fallback and the scrim over both backdrop
  extremes) and requires each level to step ≥1.5:1 from the one below and further from
  the card. The set count is always also in the legend, the tooltip and the accessible
  name ("Hamstrings: 5 sets this week"), so colour is never the only cue.
- **Definition is lifetime and monotonic by construction**: lifetime weighted sets plus
  five per PR on an exercise where the muscle is primary, through fixed steps
  (20/60/150/300/500). No date enters the sum, which is why a 60-day lapse can't change it
  (tested in node and, by moving every set 60 days back, in Chromium). Deleting sets can
  lower it, which is the record being corrected rather than a lapse.
- **No leanness, body fat or size, anywhere.** Definition is drawn as outline weight and
  inner lines; the shapes themselves never change with any level. A future opt-in could
  use Phase 2 bodyweight data, and only if the user asks for it. It is not built and
  nothing here depends on it.
- **"The last 48 hours"** is today and yesterday, because sets carry a date and not a time.
  The guard is a line of text. Every button still works.
- **"Log this"** opens the normal confirm sheet; a session starts only if a set is saved,
  so cancelling leaves nothing behind. In a plan session the exercise shows under Extra
  without any special case.
- **Found on the way, a real `openSheet()` bug:** `dialog.close()` queues its `close`
  event, so a sheet opened in the same `<dialog>` straight after another got the old
  sheet's event and closed at once. Nothing before this stage chained two sheets in the
  same dialog, so it never showed. `onClose` now ignores a close event while the dialog is
  open again. The "Log this" browser test covers it.


### 100. Repair: an intermittent features-test failure under acceptance load

Stage 4's acceptance run failed one test, "re-dating a session recomputes PRs", which then
passed 5/5 alone, twice with two copies of the file running at once, and in two full
`npm test` runs (352/352). The acceptance runner printed only the test's name, so the
cause is inferred, not observed: the assertion that fails waits on `waitSets()`, the one
IndexedDB polling helper with a 5-second ceiling, while every Playwright wait around it
has 30 seconds, and in acceptance all the browser test files run at once on SwiftShader.
Fix: `waitSets()`/`waitPlans()` get the same 30-second ceiling. What they wait *for* is
unchanged, and so is every assertion. `run-acceptance.mjs` now prints each failing test's
error and stack too, so a future intermittent failure can be read from the log.

### 101. Stage 4 live verification

`scripts/verify-live.mjs reptrack-shell-v12`: 24/24 on the deployed site. On top of the
earlier stages' checks: the body map has one control per muscle (18), and pressing Enter on
a muscle opens its exercise suggestions. No console errors. Tests 336 → 352; Lighthouse
a11y 100 in all six themes; skins within budget; footprint 3.753 MB.

### 102. Repair: the max-intensity flash test, batched

Adding skins took the "10 s at maximum intensity" test from four pages rendering at once on
SwiftShader to seven. The flash cap held on every skin, but the check that the lightning
skins are really busy at maximum failed for Fractal: its scene clock ran only 3.4 s in 10 s
of wall time, too little to count strikes. The test was calibrated at four pages, so it now
runs in batches of at most four. What it asserts is unchanged.

### 103. Stage 5 — Monolith

- **Data, not decoration.** The four faces are the last four calendar weeks, Monday-based
  like the weekly summary, this week on the front. A day still to come has no bar; a past
  rest day has an unlit one, so the weeks read as a pattern, not a score. A PR day's cap is
  the brightest token the skin has (`--backdrop-bar-pr`).
- **The snap folds the drag into the heading first**, then eases the heading to the
  nearest multiple of 90° with a smoothstep over 0.4 s, which is short enough to read as
  settling, not as a second animation. Auto-rotation waits for it, then resumes from the
  face. A new grab cancels a snap in progress. Under reduced motion it is instant and the
  frame stays held. Tilt is clamped to ±30° so the bottom face (no data) never shows.
- **Shared plumbing added here**: `js/skin-data.js` (pure), `state.skinData()`,
  `backdrop.setSkinData()`/`getSkinData()`, and `f.data`/`f.frost` for the GL scenes. The
  backdrop now imports one pure module; it still reads nothing back out of the app.
- A test that hard-coded Kemet as the last theme in the picker (to check the last pick
  survives a reload) now uses the list's last entry. That is a value this stage changes on
  purpose; what it checks is unchanged.

### 104. Stage 5 — Constellation

- **Latitude is a hash of the date over ±24°, not ±54°.** The first pass used most of the
  sphere, so consecutive days jumped far up and down and the figure read as long vertical
  streaks. A band keeps the figure legible. Longitude stays the day of the year, so a
  month's figure is a 30° arc and the sky slowly fills as the year goes on.
- **"Lines never deleted by a later drop"** is the peak level's window: links exist for
  every consecutive pair inside it; inside the current level's window they are bright,
  outside it a trace (25%). Lines ease in when new. The first data push opens on the real
  figure rather than drawing it from nothing. The window is relative to today, so a line
  can still age out of it with time. A lower level never removes one.
- **Flash safety, measured.** No lightning at all. Twinkle is a ≤15% brightness swing at
  ≤1 Hz per star. `visuals.test.js` reads real frames at maximum intensity, full screen,
  300 stars: turning at full speed, the largest frame-to-frame change in any 48 px block
  stays under WCAG's 10% (stars crossing block edges); held still so only twinkle is left,
  it must stay under 1%. The first version of that test mixed the two and measured 3%,
  which was motion, not flashing. Both are now asserted separately.
- A faint graticule (three latitude rings) is always drawn, so a fresh install with no
  stars still shows a sky rather than an empty background.

### 105. Stage 5 — Orrery

- **Regions** as the brief lists them; `REGIONS` is tested to cover all 18 muscles exactly
  once. Size uses the same weighted sets as the body map, with a floor so an untrained
  region is still a planet you can tap. Rings are `min(3, lifetime PRs)` on exercises
  whose primary muscles touch the region, read literally from the brief, so the first
  three PRs each add a ring and rings never go away.
- **Speed within the cap.** Planet angles are `spin` times a Kepler-like factor that is at
  most 1 for the innermost planet, so no planet turns faster than the shared cap allows.
- **Tap and keyboard.** Hit-testing uses the planets' positions from the last drawn frame
  in either renderer, with a 22 px minimum radius (a 44 px target). For the keyboard there
  is one real button per planet in the full-screen view, off-screen until focused; focus
  shows its name as a chip and rings the planet in the scene, and Enter opens the Stage 4
  sheet for the region. The sheet opens over the full-screen view, and the view's own
  Esc/Tab handling now stands aside while a sheet is open, so Esc closes only the sheet.
- The sun mixes `sun` → `sun-hot` by the month and toward `sun-cool` by frost in the GL
  scene (bounded by the luminance pass, DECISIONS #74). The 2D fallback layers the same
  tokens with plain source-over, never a blend.


### 106. Stage 5 live verification, and where the whole brief landed

`scripts/verify-live.mjs reptrack-shell-v13`: 28/28 on the deployed site. Every earlier
stage's checks still pass on the live build, the pre-work schema-1 backup still imports
complete, Monolith, Constellation and Orrery are offered and draw, and the Orrery's eight
planets are tappable in the full-screen view. No console errors.

Across the brief: tests 272 → 387 (all passing, twice in a row before each push).
Lighthouse accessibility 100 and PWA 100 in all nine themes. Performance on Light went
85 → 80, which is within run-to-run noise on this machine and not gated; glass themes stay
45–55 because SwiftShader renders WebGL on the CPU. Skin cost over the no-canvas baseline:
+0.8 to +1.9% app JS, all within the +5% budget; the 2D fallbacks run at 2.5–3.8%.
Footprint 3.508 → 3.795 MB of 50 MB; the shell 0.42 → 0.46 MB.

### 107. 3D muscle map brief: what was asked, what was decided

Per `docs/FOLLOWUP_PROMPT_MUSCLE_MAP_3D.md`.

- **Two answers from the user before starting.** The brief asked to keep "the passcode gate"
  on the legacy copy. RepTrack has never had one (#80), and the user chose not to add one:
  the copy keeps `noindex` only. The brief's canonical list drops Adductors; at the user's
  choice it stays as an 18th group, so inner-thigh work still shows.
- **The tag could not be pushed.** This session's git access accepts branch pushes but
  refuses tag pushes (HTTP 403, every time), and no available GitHub tool creates a tag. The
  tag `v-pre-musclemap` exists locally on `368cad9`, and the branch `stable-pre-musclemap`
  marks exactly that commit on GitHub. The legacy copy was built from the tag. To publish
  the tag: `git push origin v-pre-musclemap` from a clone that has it, or a GitHub release on
  `368cad9`.
- **Taxonomy v2.** `lats` + `upper-back` merged into `upper-back-lats` and `traps` added; a
  migration renames the retired ids everywhere (always, so old backups too) and, once,
  corrects starters still on their original mapping. **Seed mapping changes:**
  - Overhead Press: supporting Upper back → Traps.
  - Front Squat: supporting Upper back → Adductors.
  - Deadlift: supporting Upper back + Lats → Upper back / lats + Traps.
  - Barbell Row: main Lats + Upper back → Upper back / lats; supporting gains Traps.
  - Lat Pulldown: main Lats → Upper back / lats; supporting Upper back → Rear shoulders.
  - Face Pull: supporting Upper back → Traps.
  - Pull Up: main Lats → Upper back / lats; supporting Upper back dropped (now part of the
    main group), Forearms added.
  - Downward Dog: supporting gains Front shoulders.
  - Child's Pose: supporting Lower back, so no starter is ever Unassigned.
- **Heat across periods.** Sets mode keeps the Stage 4 thresholds (under 4 / 4–9 / 10+ a
  week) and scales a 30- or 90-day total to a week, so a colour means the same at any
  period. Weight mode has no absolute scale that fits every lifter, so it is relative to
  the most-trained group in view. The legend says which.
- **The trend is daily over 7 days.** The brief asks for weekly totals; over a 7-day period
  that is one point, which shows nothing. 30 and 90 days are weekly.
- **Weight mode excludes bodyweight exercises entirely**, as the brief says, including a
  pull-up logged with added weight. A muscle trained only that way reads "bodyweight /
  timed only", never 0, and the note under the map says what is left out.
- **The reminder counts logged working sets** of the exercise. A prompt is recorded when
  it is shown, so an ignored prompt still counts as one of the two.
- **The Muscle group dropdown is gone from the editor.** The brief moves the mapping to the
  muscle lists, and keeping both would offer two answers to one question. The field stays
  on records.
- **The 3D figure draws on demand and keeps one context.** Progress re-renders on every
  state change, so the canvas is moved between renders rather than recreated (a context per
  render would be dropped by the browser). On Progress it costs nothing until touched.
  Definition (outline weight) stays on the flat figures; the 3D figure shows the period's
  heat only.
- **Keyboard and screen readers use the ranked list.** The canvas is labelled but not
  focusable. Every group is a button in the list, which opens the same panel a tap does.
  The flat figures stay fully keyboard-operable. Full screen listens for Esc on the
  document, because a drag moves focus off the overlay.
- **The panel's suggestions still say "this week".** Their order (fewest sets this week)
  is the Stage 4 rule and is unchanged; the panel's total and trend use the chosen period.

### 108. The legacy copy

See `DEPLOY.md` for the mechanism. Choices made there:
- `legacy/` is generated by `scripts/build-legacy.mjs` from the tag and committed, because
  Pages has no build step. Every edit asserts its target appears exactly once.
- Each service worker deletes only caches with its own prefix. The old activate step
  deleted every cache but its own, so the two versions would have cleared each other's.
- The main worker skips `/legacy/` entirely. Without that, a first visit to `/legacy/` would
  be answered with the main shell.
- The data copy happens on the copy's **first launch**, from the main database as it is
  then, not literally "at the time of branching", which no code can reach back to. New
  muscle ids are mapped back so the old views count that work.
- `pwa-static`'s precache check now skips `legacy/`, which has its own worker; a new test
  applies the same check to the legacy worker against its own folder.
- A test bug found on the way: Playwright's `waitForFunction` does not await an async
  predicate, so a Promise counted as "true" and the wait passed at once. That test now
  polls with `evaluate`.

### 109. Muscle map cost, measured

`node scripts/measure-musclemap.mjs` (headless Chromium, WebGL on SwiftShader, 6 s
samples): on Progress with the 3D figure on screen, **+0% app JS and 0 frames**: it is drawn
on demand. In full screen, turning: **+0.5% app JS over the no-canvas baseline**,
28.4 fps (cap 30). Main-thread time reads ~99% there, which is nearly all waiting on
SwiftShader, the same effect reported for the skins and for the same reason. Lowering the
sphere grid from 14×20 to 12×18 took full screen from 24.3 to 28.4 fps here with no
visible difference. Footprint stays far under 50 MB (see ACCEPTANCE).

### 110. 3D muscle map: merged and verified live

PR ArtyG-Dev/reptrack#1 merged as `98a407c` after `npm run acceptance` passed on its head
(414 tests, Lighthouse a11y 100 in all nine themes, skins within budget, footprint
4.307 MB). The Pages run for the merge succeeded, and the deployed worker is
`reptrack-shell-v14`. `scripts/verify-live.mjs reptrack-shell-v14`: 37/37 on the live site.
That covers every earlier stage's checks, the muscle map with all 18 groups and Weight mode,
and the legacy copy at `/reptrack/legacy/`: the old version, banner, `noindex`, its own
database beside the main one, its own worker in control, its own cache with the main one
kept, and the main data unchanged by opening it. A separate live run logged sets in both
versions: the main app's two sets were copied once (2), a set logged in legacy left
main at 2, and a set logged in main left legacy at 3.

Still open: the tag `v-pre-musclemap` is not on GitHub (#107); the branch
`stable-pre-musclemap` marks the same commit.

### 111. Engine size, re-measured for seven scenes (#73 was for four)

Re-checked for the consolidated UX pass's reconciliation. The core, `js/gl.js`, is
**6.4 KB raw, 2.4 KB gzipped**. The scenes, `js/backdrop-gl.js`, are now seven (Monolith,
Constellation and Orrery joined the first four): **64.2 KB raw, 21.2 KB gzipped**. Together
that is **23.1 KB gzipped**, over the ~20 KB guide that #73 met with four scenes.

The deviation stands, for the same reasons as #73 plus one. The engine proper (the part
the guide was about, as opposed to the scenes drawn with it) is 2.4 KB. Most of the scene
file is GLSL held as strings, which no build step minifies here because there isn't one.
**Each skin's shaders compile lazily on first use** (`SOURCES`/`MAKERS`), so a phone pays
the GPU cost of one scene, not seven. For scale, a single 3D library is ~600 KB. The
footprint is 4.3 MB of the 50 MB budget.

### 112. Exercise icons move with the Web Animations API, not CSS @keyframes

The brief asked for "CSS animation on SVG parts". The stylesheet holds exactly one
`@keyframes` (the mic pulse), and `contrast.test.js` keeps it that way: motion in this
app has to be stoppable at once, for voice recognition and a hidden tab, and a CSS
animation can't be reliably stopped. So the icons animate the same SVG parts (each joint
of a small stick figure is a `<g>` with a CSS `transform`) through `element.animate()`.
The effect is the same as CSS animation; `setPaused()` in `js/exercise-icons.js` stops
every running icon in one call, and today.js calls it while the mic listens.

Each starter exercise has its own pair of poses (start → end), described as where the
hip is, which way the torso points, and where the hands and feet go. Elbows and knees are
solved by two-link IK, so a pose reads like the movement. A custom exercise gets its
category's icon (strength, calisthenics, yoga, pilates, cardio, or a general one). All are
drawn in code, with no image files and nothing traced. Measured: **1.7–2.0 KB of SVG per
icon** as rendered, under the ~2 KB guide; the whole module is one file. An icon moves
while its exercise is selected in the set sheet and while it's the exercise being logged,
on hover, and for a few seconds after a long press on touch. Otherwise it holds its start
pose, and under reduced motion it never moves.

### 113. A repeated set saves in one tap, with Undo, without the confirm sheet

The hard rule is "nothing commits without confirmation", and every set still goes
through the edit sheet the first time. "Same again" is the one exception: it copies a
set from this session that was already confirmed, so the sheet would ask the user to
check numbers they checked a minute ago. The brief's target is one tap. It saves at once
and the toast shows exactly what was logged, with Undo for six seconds. Voice "same
again" still opens the sheet, as before: speech can be misheard, a button can't.

### 114. Deleting a set or an exercise uses Undo, not a question

A confirm sheet on every delete costs a tap each time and is answered on reflex, so it
protects less than it seems to. A set's delete (button, swipe or voice "scratch that")
now happens at once with a 6 s Undo that restores the exact record. Deleting an exercise
that has no sets is the same. One case still asks, twice: deleting an exercise **with**
its history first offers Merge or Archive, and choosing Delete asks again with the number
of sets that go with it, since that is the one removal that loses training data.

### 115. Corrections teach aliases, visibly

When the sheet's exercise is changed from the one that was heard, or a misheard name is
pointed at an existing exercise ("Use that one"), the heard phrase becomes an alias of the
chosen exercise (`Exercise.learnedAliases`, also in `aliases[]` so the parser needs no
change). The toast says so and offers Undo, and the editor lists learned names with a
button to forget each one. Nothing is learned silently, so a bad lesson is easy to see
and undo. A merge does the same with the merged exercise's name.

### 116. "One more rep" only on a tie, and never as a warning

`oneMoreRep()` in `progression.js` fires when a working set exactly matches the most reps
ever done at that weight: a record is its own reward, and below best says nothing. Once
per exercise per session, always with "only if your form stays clean", and silent under
the recovery guard, in a deload (the word in the session notes or the plan's name), while
activity effects are paused, past RPE 9, or with the Settings toggle off. The recovery
guard is counted from sets **before** today's session; counted with it, the guard would
switch the nudge off after six sets of any session, which is when it's most useful.

### 117. Celebrations share the page's flash gate and play one at a time

`js/celebrate.js` draws on one canvas over the page, 1.35 s each, in the theme's own
colours. A firework's bright core asks `backdrop.requestPageFlash()`, a sliding-window
limiter on the wall clock that every backdrop bolt also has to pass (a non-consuming
`wouldGrant()` check, then both limiters are spent), so the skins' lightning and the
fireworks together still never exceed 3 flashes in any second. The bright area of every
frame is measured and stays well under a quarter of the screen. A record and the weekly
goal on the same set play in turn (a small queue) rather than one cutting the other off.
Reduced motion shows a still badge, voice recognition and a hidden tab skip it, and each
is announced once through a polite live region. Level-up lines ("A new tier is lit.")
deliberately carry no number, as with every activity visual.

### 118. One Vitruvian figure builder; the poses come from the canon, not from art

`js/mannequin.js` now builds the figure from a skeleton: shoulders, elbows, wrists, hips,
knees and ankles placed by `VITRUVIAN` (eight heads tall, navel at 0.6 of the height), and
each arm's length set so the span equals the height exactly, whatever the shoulder width. So
male, female and neutral are three parameter sets on one builder, and the canon is checked
by test rather than eyeballed. The ghost pose is the same builder with the legs apart by 14°
and the arms raised until the fingertips touch the circle through the soles, solved
numerically; the circle and square are then exactly Leonardo's construction around our
figure, with nothing traced. The figure stands in the square pose (arms level), because that
is the pose the composition frames; the camera fits the circle and the plinth.

Muscle forms are tapered superellipsoids, overlapping a smaller body core so they read as
forms on a body, not parts of a doll. Picking stays analytic and pure (a bounding sphere,
then stepping each part's inside–outside test along the ray, then bisection), so the node
tests still pick from every side. Crease shading is baked per vertex at load by probing just
off the surface for other parts. Generating a figure takes 12–33 ms in node and 37–69 ms in
Chromium with the CPU throttled 4×, against the 200 ms target; the first version took 557 ms
throttled and was rewritten to size each part's grid to the part and to stop allocating in
the inner loops.

### 119. Ink rests facing front; Marble keeps the three-quarter view

The brief has Ink's circle, square and ghost pose show only within ±10° of the front, and
fade back in "when the figure eases back to the front after the user lets go". So Ink rests
at the front on Progress and eases back there over 0.6 s after a drag (a short loop that
stops once settled; nothing runs at rest). Marble keeps the existing three-quarter resting
view and stays where it is left, as the map did before, since a sculpture reads better
from an angle and the brief leaves its rotation unchanged. Under reduced motion both are a
static front view: no auto-rotation, a drag still works, and Ink snaps back with its fades
applied instantly. The fade follows the heading down at once and comes back no faster than
0.4 s (`stepFrameFade`), so a quick return can't pop the frame in.

### 120. Reduced motion no longer means the flat figures

The earlier rule showed the flat SVG figures under `prefers-reduced-motion`. The brief
replaces it: reduced motion means no movement, not no 3D. The flat figures are now the
fallback only without WebGL2 or after a lost context. Tests that used reduced motion to get
the flat figures now remove WebGL2 instead.

### 121. Planned exercises live on the session and are dropped at the end

"Add" in the muscle panel writes `Session.plannedExerciseIds` (additive, no DB version
change). A planned exercise is only an id: no set exists until one is logged, so nothing
that counts (PRs, volume, the muscle map, streak level, month percent) can see it. Ending
the session empties the list, so a plan that was never done is not saved as an empty entry.
"Start session with these" is a normal session, and its Undo discards it only while it has
no sets; once a set is logged, Undo leaves it alone and says so. Anything already planned or
logged in the session is shown as "Already in this session" and never added twice.

### 122. The figure styles' colours are their own, and the parchment is painted once

Ink and Marble are independent of the app theme, so their colours are `--fig-*` tokens
declared once in `:root` and never overridden by a theme; the renderer reads only those.
No text is ever drawn over the figure except the full-screen hint, which now sits on the
theme's own `--surface`, so every panel and list ratio is the theme's, checked by
`contrast.test.js`, and `musclemap.test.js` asserts the style changes none of their colours
in any of the nine themes. For CPU: the parchment noise is painted into a texture once per
canvas size and copied each frame, which took Ink's full-screen main-thread time on
SwiftShader from 95% to about 40%; app JavaScript stays at +0.5–0.7% of a core in both
styles. The trained-muscle wash and glow start at a floor (25%) so a little training is
visible, then deepen to full at 10 weekly sets (Sets) or the most-trained group (Weight).


### 123. Exercise icons run on one rig with joint limits

**Why the movements were impossible.** Each icon was drawn from end points: a pose named
where the hands and feet were, and a two-link solver found the elbow and knee. Two links
have two solutions, and several poses (bench press, barbell row, dumbbell curl, pull-up,
dip) had per-pose overrides that picked the mirror one, so elbows bent backwards and knees
forwards. The torso was one rigid line, so a roll-up or sit-up could only pivot at the hip,
and because `rotate()` interpolates the numbers as written, a torso written as −180° in one
pose and 30° in the next swung the long way round, through the floor. Nothing knew what a
joint could do, so nothing could refuse it. A first fix (removing the overrides, a fixed
angle window) helped, but did not stop a new pose making the same mistake.

**What replaced it.** `js/icon-rig.js` is a 2D skeleton: head, neck, a four-segment spine,
pelvis, upper arm, forearm, hand, thigh, shin and foot, each pivoting at its joint in a
parent→child chain. Keyframes are joint angles (a key may still give a hand or foot target,
which the solver turns into angles, always with the anatomical bend). `LIMITS` holds each
joint's range per view: elbows and knees bend one way only, hips, shoulders and each spine
segment stay inside a normal range. `resolveKey()` clamps anything outside and reports it,
the icon module warns in development, and the test fails on any clamp. Each group's CSS
rotation is an affine function of its joint angle, so the browser's interpolation between
two in-range frames stays in range; the motion is sampled at eight frames per step with
the IK solved at each, so hands on a bar stay on it. Props are static (bench, bar, floor) or
held at the end of a hand or foot. `tests/exercise-icons.test.js` checks 60 frames through
every loop against the limits and every declared contact (hand on bar, foot on floor or
platform, back on bench) within 0.6 of a unit, and checks the flagged movements by their
shape (the dip's elbows go back, the curl's upper arm stays still, the roll-up's spine
segments flex in order, the sit-up starts from bent knees). `ANIMATION_REVIEW.md` has a
strip of each. The leg curl lies face down. Zero rotations are left out of the markup and
the props share one path, which keeps every icon under 2 KB with the longer names.

### 124. Bench press has three variants, and chest is two halves

Ron asked for flat, incline and decline. "Bench press" is renamed "Bench press (flat)" on
the same record, so its history stays where it is; every set logged before is treated as
flat, because nothing recorded the angle and flat is by far the most common. The rename
runs once (`settings.starterV3Done`, `migrateStarterV3()`), only on a starter that still
has its shipped name, and only moves the muscles if they are still the shipped ones: an
edited exercise keeps the user's choice. "bench", "bench press" and "flat bench" mean flat;
"incline bench/press" incline; "decline bench/press" decline. No back muscle is mapped to
any of them: the lats stabilise the bar but are not trained by it in any countable way, and
mapping them would inflate the back's count for chest work.

Chest is now Upper chest and Lower chest, so the variants can differ (incline: upper chest
and front shoulders; decline: lower chest; flat: both). The retired `chest` id is renamed to
both halves wherever it appears (exercises and imports), so an existing chest exercise
counts the same on each half and nothing looks cooler after the update. The ranked list
keeps the halves together under a "Chest" heading, each with its own total; the Orrery's
chest planet counts each half at half weight so its size does not double. The keyword table
sends "incline" presses and flyes to the upper half and "decline" to the lower; a plain
press keeps both. Sit-up and Incline bench sit-up (alias "decline sit-up") are new starters.

### 125. The three builds differ in mass and stature, and Marble lights them

The build setting did reach both styles: the mesh is keyed by build and rebuilt. The
problem was that male, female and neutral differed by a few centimetres of shoulder and hip
width, and Marble's soft, mostly ambient light flattened what difference there was, so side
on they were under 1% of pixels apart. The builds now differ in shoulder-to-hip ratio, waist,
limb and muscle thickness (`mass`) and height (`stature`), the female build has a bust
contour on the lower chest, and neutral is computed as the midpoint of the two
(`midway()`), so it cannot drift. Marble gets a stronger key light and a soft rim light,
applied before the volume glow so the glow still reads. `tests/musclemap.test.js` renders
each build front and side in both styles and requires a clear pixel difference between
every pair (the old builds fail it side on).

### 126. A custom sit-up is merged into the built-in Sit-up

Ron asked for Sit-up as a built-in exercise, and for any sit-up he had already made himself to
be merged into it with its history. The v3 update (#124) only added a starter when nothing
already stood for it, so a custom "Sit ups" kept the built-in one out, and stayed custom with no
rig animation of its own. A one-time pass (`settings.sitUpMergeDone`, `mergeCustomSitUps()` in
`state.js`) now finds custom exercises whose name or alias is a sit-up (ignoring case, spaces
and hyphens: "Sit ups", "situps", "Sit-Up"), adds the built-in Sit-up if it is missing, and
merges each one into it through the same path as Exercises → Merge: every set moves, PRs are
recomputed, the old name becomes a learned alias so saying it still works, and a plan or
planned list that named it now names the built-in one. Exercises that only mention sit-ups
("Weighted sit-up", "Incline bench sit-up") are left alone. It runs once, so a custom sit-up
made afterwards is the user's choice and stays.
