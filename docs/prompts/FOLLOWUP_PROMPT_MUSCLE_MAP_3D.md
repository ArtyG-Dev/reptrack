# Claude Code — Follow-up Prompt: 3D Muscle Map, Counting Modes, Custom-Exercise Muscles (on a branch)

This pass upgrades the existing male/female body figures to a rotatable stylised 3D mannequin, adds a choice of counting mode, and sets up how custom exercises map to muscle groups. **Do §0 first.** I need to keep access to the current version of RepTrack, both its code and a working live copy.

---

## 0. Preserve the current version before any change

### 0.1 Git

1. `git pull` and confirm `main` is clean, with the acceptance suite green. Record the baseline in `ACCEPTANCE.md`.
2. Tag the current state: `git tag -a v-pre-musclemap -m "RepTrack before 3D muscle map"` and push the tag.
3. Create a permanent branch from it: `git branch stable-pre-musclemap v-pre-musclemap` and push it.
4. Do all the work below on a feature branch, `feature/muscle-map-3d`. Merge to `main` only after every acceptance check passes. Open a PR so the change is reviewable, and merge it yourself once it's green.

### 0.2 Live legacy copy

Pages serves one site, so publish the pre-change version as a static copy at **`https://artyg-dev.github.io/reptrack/legacy/`**, built from the `v-pre-musclemap` tag into a `legacy/` folder on `main`.

**Data isolation is critical.** Both versions run on the same origin (`artyg-dev.github.io`), so by default they would **share the same IndexedDB, localStorage and cache storage**. Then the new version's data migration could break the old one, or the old one could write data the new one doesn't expect. To prevent this, in the legacy copy only:
- Rename the IndexedDB database (e.g. `reptrack` → `reptrack-legacy`) and prefix all localStorage/sessionStorage keys (e.g. `legacy:`).
- Give the legacy service worker its own cache name and scope it to `/reptrack/legacy/`. Confirm the main service worker does **not** control or cache `/legacy/` pages.
- Legacy manifest: name "RepTrack (legacy)", its own `id` and `start_url` under `/legacy/`, so it doesn't replace the main installed app.
- Keep the `noindex` meta tag and the passcode gate in place.
- On the legacy copy's first launch, copy the current main database's data into `reptrack-legacy` once, as it is at the time of branching, so the legacy version opens with my history. After that the two versions are independent: workouts logged in one **do not** appear in the other. Show this in a small, dismissible banner on the legacy copy: "Legacy version: data here is separate from the main app."

Document all of this in `DEPLOY.md`, including how to retire the legacy copy later (delete `legacy/` and unregister its service worker).

---

## 1. Stylised 3D mannequin figures

Replace the flat figures as the primary view with a **stylised 3D mannequin** built in code, using the existing hand-rolled WebGL engine. Don't add a 3D model file, use a downloaded anatomy model, or add a library.

- **Construction:** smooth primitives (capsules and ellipsoids), **one per muscle group** (see §4), assembled into an artist's-mannequin figure. Each muscle-group primitive is a separate, individually shaded piece.
- **Figure options:** keep whichever options the current build offers. If neutral isn't one of them, add it. Male, female and neutral differ by proportions only. The style is an anatomy chart showing muscle groups only: no anatomical detail beyond muscle groups, and no surface realism.
- **Rotation:**
  - **Controls:** use the shared rotation handler from `theme-engine.js`, the same one Kemet and Forge use. Drag rotates it 360° horizontally, with vertical tilt clamped to ±30°.
  - **Full-screen view:** slow automatic rotation that resumes after release.
  - **Progress screen:** a static view at a three-quarter front angle until the user drags it.
- **Tapping a muscle:** use ray-picking to show its panel (name, total for the chosen period in the active counting mode, and a small trend chart).
- **Shading:**
  - Muscle groups are coloured on a scale by how much they've been trained in the chosen period (7 / 30 / 90 days).
  - Untrained muscles stay a neutral base colour.
  - The scale must stay readable in every theme.
- **Fallback and accessibility:**
  - The existing flat figures stay as the fallback when WebGL2 is unavailable and under `prefers-reduced-motion`. Update them to use the same counting data and colours.
  - Always show a **ranked list** of muscle groups next to the figure, so the map doesn't depend on colour alone. It also gives keyboard and screen-reader users full access.
- **Performance:** keep the existing budget (30 fps cap in normal view, pause when backgrounded or during voice recognition). Record the measured CPU cost.

---

## 2. Counting modes (toggle)

Add a toggle on the muscle map, persisted in Settings, with two modes:

### Sets (default)
- Each logged set adds **1** to the exercise's main muscles and **0.5** to its supporting muscles.
- Applies to every exercise type: weighted, bodyweight and hold-mode.

### Weight over time
- Each set adds **weight × reps** to its main muscles and **half that** to its supporting muscles. Show it in the user's chosen unit (kg/lb).
- **Bodyweight and hold-mode exercises have no added weight and are excluded from this mode.** Say so plainly: show a line under the map, such as "Weight view excludes bodyweight and timed exercises (e.g. push-ups, planks)". Never let them show as zero, because that would wrongly suggest the muscle wasn't trained.
- "Over time": the panel for a tapped muscle shows a trend chart of weekly totals across the selected period. In Sets mode it's the same chart, in sets.

Both modes read from the same data. Switching modes changes nothing that's stored.

---

## 3. Custom exercises and muscle assignment

### 3.1 Data model
- Store the mapping **on the Exercise**, not on each SetEntry: `primaryMuscles: []` and `secondaryMuscles: []`.
- The muscle map is calculated from SetEntry + Exercise when it's displayed, so editing an exercise's muscles **automatically re-counts its whole history**. No migration and no repair pass are needed.
- Migrate the existing single `muscleGroup` field into `primaryMuscles`. Check and, where needed, correct the seeded exercises' mappings (strength, calisthenics, core, flexibility). List any changes you make in `DECISIONS.md`.

### 3.2 Creating a custom exercise
- Muscle selection is **optional**. Offer it as a list, plus tap-to-select on the figure.
- **Suggested pre-fill:** a small on-device keyword table suggests muscles from the exercise name, e.g. curl → biceps, row → upper back, press → chest/shoulders, squat → quads/glutes, deadlift → hamstrings/glutes/lower back, raise → shoulders, crunch → abs. Show it as a suggestion the user confirms or changes. Don't apply it silently. No network and no AI.
- If skipped, the exercise is **Unassigned**.

### 3.3 Unassigned exercises
- They are counted in an **"Unassigned"** row in the ranked list (e.g. "Unassigned — 6 sets") and are **not** spread across the body or guessed at.
- **Always editable later:** any custom exercise's muscles can be edited from the Exercises screen at any time, not just once.
- **At least one reminder:** after an unassigned exercise has been logged 3 times, show **one** gentle, dismissible prompt ("Want to set which muscles *Cable fly* works? It'll then show on your muscle map."), with "Set muscles" and "Not now" buttons. If dismissed, show it at most once more, after a further 10 logs, then never again for that exercise. Store the reminder state per exercise.

### 3.4 Voice logging
If a spoken exercise name doesn't match the dictionary, the existing confirm step offers "Create *[name]* as a new exercise", with the optional muscle selection and pre-fill shown inline. "Assign later" is always available.

---

## 4. Canonical muscle groups

Use one list everywhere (the figure primitives, the selector and the ranked list):

Chest · Front shoulders · Side shoulders · Rear shoulders · Upper back / lats · Traps · Biceps · Triceps · Forearms · Abs · Obliques · Lower back · Glutes · Hip flexors · Quads · Hamstrings · Calves

Document the list and the keyword pre-fill table in `CLAUDE.md`.

---

## Acceptance additions

- [ ] Tag `v-pre-musclemap` and branch `stable-pre-musclemap` pushed. Work done on `feature/muscle-map-3d`, merged via PR only after green.
- [ ] Legacy copy live at `/reptrack/legacy/`: separate IndexedDB name, storage prefixes, its own service worker scope and cache, its own manifest id. Verified the main service worker doesn't control `/legacy/`. One-time data copy works, and the separate-data banner shows. `noindex` and the passcode gate are present.
- [ ] Verified that logging a workout in the main app doesn't change the legacy data, and vice versa.
- [ ] 3D mannequin built from primitives, one per muscle group. No model files or libraries. Rotates 360°, tilt clamped. Tap-to-select works. Figure options kept, with neutral added if it was missing.
- [ ] Flat figures used under reduced motion and without WebGL2, with the same data and colours. Ranked list always shown.
- [ ] Counting toggle persists. Sets mode counts 1 / 0.5. Weight mode counts weight×reps and half, excludes bodyweight and hold exercises with a visible note, and never shows them as zero. The trend chart works in both modes.
- [ ] Mapping stored on Exercise. Editing an exercise's muscles re-counts its history (test it). `muscleGroup` migrated. Seed mapping corrections listed in `DECISIONS.md`.
- [ ] Custom exercise creation: muscle selection optional, keyword pre-fill shown as a suggestion only.
- [ ] Unassigned row appears in the ranked list. Custom exercises editable any time. Reminder fires after 3 logs, at most once more after 10 more, then stops.
- [ ] Voice logging of an unknown name offers "create" with optional muscles.
- [ ] Screenshots of the mannequin at 4 angles, both counting modes, the Unassigned row and the legacy banner added to `docs/screenshots/` and `VISUALS.md`.
- [ ] CPU measured and within budget. Footprint still < 50 MB.
- [ ] Full existing suite green on the merged `main`. Cache version bumped. Both `/reptrack/` and `/reptrack/legacy/` re-verified live.
- [ ] `MANUAL_TEST.md` updated with the on-phone checks:
  - Rotate the mannequin.
  - Switch counting modes.
  - Add a custom exercise without muscles and edit it later.
  - Open `/reptrack/legacy/` and confirm it's the old version, with its data kept separate.
