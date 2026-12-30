# Claude Code — Follow-up Prompt: Vitruvian Ink & Marble Figure Styles + Muscle-to-Exercise Suggestions

**Run this after `FOLLOWUP_PROMPT_CONSOLIDATED_UX.md` has been fully completed and merged.** It depends on that pass's verified muscle map, animated exercise icons and Undo toast pattern.

This pass:
1. Refines the 3D muscle figure (male, female, neutral) into two selectable art styles:
   - **Ink:** inspired by Leonardo da Vinci's Vitruvian Man drawing.
   - **Marble:** inspired by Michelangelo-style sculpture.
2. Lets the user tap a muscle to get exercise suggestions they can add to a session.

---

## 0. Setup

1. `git pull`, confirm `main` is clean and the suite is green, and record the baseline in `ACCEPTANCE.md`.
2. Tag `v-pre-figure-styles` and push it. Work on `feature/figure-styles`, and merge through a PR only when every check below passes.
3. Leave `/reptrack/legacy/` untouched.

Both source works are centuries old and in the public domain. Use them as **style references only**: original geometry, shaders and composition, with no copied or traced imagery.

---

## 1. Refined figure geometry (shared by both styles)

### Proportions
- Rebuild the figure to Vitruvian-canon proportions: arm span equal to height, about 8 head-heights tall, and the navel as the centre of the circle composition.
- Male, female and neutral are **parameter sets on the same figure builder**, not separate models. They differ by proportions only.

### Sculpted muscle forms
- Replace the plain capsules and ellipsoids with more sculpted forms: tapered capsules, superellipsoids, overlapping shapes and smoothed normals. Muscle groups should read as anatomical forms, not mannequin parts.
- **Keep one separately selectable piece per canonical muscle group.** Tap-to-select and per-muscle shading depend on it.
- Generate the mesh in code at load. Target < 200 ms on a mid-range Android phone, and record the measurement.
- **No runtime voxel or marching-cubes generation, no model files, no libraries.**

### Presentation
- An anatomy chart of muscle groups: smooth forms, with no anatomical detail beyond the muscle groups, on every figure option.

---

## 2. Style A — "Ink" (Leonardo, Vitruvian)

- **Rendering:**
  - Ink outlines (inverted-hull or screen-space edge pass).
  - Fine **cross-hatched shading** whose density follows the lighting.
  - Sepia/brown ink colour.
- **Background:**
  - Aged **parchment**, generated procedurally with noise in a shader. No image files.
  - Faint marginal "notes" made of **invented scribble marks, not real text**. Purely decorative, marked `aria-hidden`.
- **Muscle highlighting:**
  - Trained muscle groups get a **red-chalk wash** (warm iron-oxide red) that deepens with training volume in the active counting mode (Sets or Weight).
  - Untrained muscles stay plain ink.
- **The Vitruvian composition:**
  - A **circle and a square** framing the figure.
  - A **second, ghosted pose** overlapping the first: arms raised, legs apart, in lighter ink.
  - Drawn as a flat overlay or a second translucent mesh, whichever looks cleaner.

### Fade on rotation (decided)
- The frame and ghost pose are visible only when the figure faces front: fully shown within ±10° of the front, fading out completely by ±25°.
- When the figure eases back to the front after the user lets go, they fade back in over about 0.4 s.
- The figure itself stays fully visible from every angle.

---

## 3. Style B — "Marble" (Michelangelo-inspired sculpture)

- **Material:** white stone with **procedural veining** (noise-based, in a shader), soft studio lighting, subtle ambient occlusion in the creases between muscle forms.
- **Setting:** a simple **stone plinth** under the figure, on a dark, quiet gallery-style background.
- **Muscle highlighting:** trained muscle groups **glow warmly from within the stone**, like light through alabaster. The glow strengthens with training volume. Untrained muscles stay plain marble.
- **No circle or square frame:** that composition belongs to the Ink style.

---

## 4. Style selection and shared behaviour

- **Style selector:** on the muscle map and in Settings (Appearance): **Ink** (default) or **Marble**. Persisted, and included in JSON export/import.
- **Independence:** the figure style is independent of the app theme. Panel and list text must still meet ≥ 4.5:1 contrast in every theme with both styles.
- **Unchanged:** rotation, tap-to-select, the counting-mode toggle and the period selector (7 / 30 / 90 days).
- **Reduced motion:** where WebGL2 is available, show the chosen 3D style as a **static front view**, with the Ink frame and ghost pose shown, no auto-rotation, and fades applied instantly. This replaces the earlier rule that showed the flat figures under reduced motion: reduced motion means no movement, not no 3D. The flat figures remain the fallback **only when WebGL2 is unavailable**.
- **Always present:** the ranked muscle list.
- **Performance:** keep the existing budget (30 fps cap, pause when backgrounded or during voice recognition). Measure the CPU cost of each style. If hatching or the marble effect goes over budget, simplify it, and record what you changed.

---

## 5. Muscle → exercise suggestions → add to session

### 5.1 Suggestion panel
Tapping a muscle, on the figure **or** in the ranked list (keyboard and screen-reader path), opens a panel with:
- The muscle name and its total for the selected period in the active counting mode.
- A gentle note **only** if it's notably under-trained compared with the user's other muscle groups, e.g. "Not much hamstring work this month." No warnings and no scores.
- **"Works this as the main muscle":** exercises whose `primaryMuscles` include it. Recently used exercises first, then the rest alphabetically.
- **"Also works this":** exercises where it's a supporting muscle, in the same order.
- Each row shows the exercise's animated icon (from the UX pass), its name, and an **Add** toggle.
- Multi-select is allowed.

### 5.2 Adding (decided: works in both states)
- **Active session running:**
  - Selected exercises are added to the session as **planned exercises**, listed and ready to log, with **no sets created**.
  - Toast: "Added 2 exercises to session", with Undo.
  - An exercise already in the session isn't duplicated.
- **No session running:**
  - The button reads **"Start session with these"**. It starts a session with the selected exercises already planned.
  - Undo cancels the new session if no sets have been logged yet.

### 5.3 Planned exercises (minimal addition)
- A planned exercise with no sets can be removed from the session with one tap. No confirmation is needed, because nothing is lost.
- When a session ends, planned exercises with **no logged sets are dropped**. They are not saved as empty entries and don't count toward any metric.
- Planned exercises never count toward `streakLevel`, `monthPercent` or the muscle map until a set is logged.

### 5.4 Not in this pass
Equipment filtering ("only suggest exercises for equipment I have") is out of scope. Add a short spec to `ROADMAP.md` instead.

---

## Acceptance additions

- [ ] Tag `v-pre-figure-styles` pushed. Work merged via PR from `feature/figure-styles`. Legacy copy untouched.
- [ ] Figure rebuilt to Vitruvian proportions. Male, female and neutral are parameter sets. One selectable piece per muscle group. Mesh generation time measured (< 200 ms target). No model files or libraries.
- [ ] Ink style: outlines, density-following hatching, sepia, procedural parchment, decorative scribble margins (`aria-hidden`), red-chalk wash scaling with volume.
- [ ] Ink frame and ghost pose: fully visible within ±10° of front, gone by ±25°, fading back in over ~0.4 s on return. Verified with screenshots at 0°, 15°, 30° and 90°.
- [ ] Marble style: procedural veining, plinth, inner glow scaling with volume, no frame.
- [ ] Style selector persists and is included in export/import. Contrast ≥ 4.5:1 for panel text in every theme × both styles.
- [ ] Reduced motion shows the static 3D front view (Ink frame visible). Flat figures only when WebGL2 is unavailable.
- [ ] CPU cost recorded per style and within budget.
- [ ] Tapping a muscle on the figure or in the ranked list opens the panel. Main and supporting sections are ordered recent-first. The under-trained note shows only when warranted.
- [ ] Add during a session creates planned exercises with no sets, doesn't duplicate, and has Undo.
- [ ] Add with no session: "Start session with these" starts a session with the exercises planned. Undo cancels it if no sets are logged.
- [ ] Planned exercises with no sets are dropped on session end and never count toward any metric.
- [ ] Equipment filter specced in `ROADMAP.md` only.
- [ ] Screenshots of both styles × male, female and neutral at the front and three-quarter views, the fade sequence, the suggestion panel and the session add flow added to `docs/screenshots/` and `VISUALS.md`.
- [ ] Full existing suite green. Footprint < 50 MB. Service worker cache version bumped. `/reptrack/` and `/reptrack/legacy/` re-verified live.
- [ ] `MANUAL_TEST.md` updated with the on-phone checks:
  - Switch between Ink and Marble.
  - Rotate the Ink figure and watch the frame fade.
  - Tap a muscle and add two exercises to a running session.
  - With no session running, use "Start session with these".
