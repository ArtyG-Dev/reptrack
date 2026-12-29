# Claude Code — Consolidated Prompt: Finish Outstanding Follow-ups + Usability Overhaul

Two parts. **Part A** reconciles the five earlier follow-up prompts, so every one of them is confirmed done. **Part B** is a usability overhaul: icons with small animations, faster correction of mis-parsed exercises, a simpler interface overall, and small rewards for progress.

Work in order. Commit after each section. Push to `origin main` only through the PR flow in §0.

---

## 0. Setup and safety

1. `git pull`. Confirm `main` is clean and run the full acceptance suite. Record the baseline in `ACCEPTANCE.md`.
2. Copy the five earlier prompt files into `docs/prompts/` if they aren't already there, so the history is in the repo:
   - `FOLLOWUP_PROMPT_3D_VISUALS.md`
   - `FOLLOWUP_PROMPT_FORGE_ROTATE_PLATES.md`
   - `FOLLOWUP_PROMPT_KEMET_BASE_FORGE_SPIN_TERMINAL_KATAKANA.md`
   - `FOLLOWUP_PROMPT_TERMINAL_ORBIT_FRACTAL_COLOUR.md`
   - `FOLLOWUP_PROMPT_MUSCLE_MAP_3D.md`
3. Tag the current state `v-pre-ux` and push the tag. Do all the work on a branch, `feature/ux-overhaul`, and merge through a PR only when every check in this file passes.
4. **Keep the existing legacy copy** at `/reptrack/legacy/` (the pre-muscle-map version) exactly as it is. Don't rebuild or replace it, and keep its data isolated as already specified.

---

## Part A — Reconcile the earlier follow-ups

For each of the five prompts in `docs/prompts/`, check every acceptance item against the **current code and the live site**, not against what earlier notes claim. Use the Playwright screenshot checks those prompts define. Record a status table in `ACCEPTANCE.md` with one of these per item:

- **Done and verified:** cite the screenshot or test that proves it.
- **Partly done:** finish it, then verify.
- **Not done:** implement it, then verify.

Pay particular attention to these, because they are the easiest to get wrong or leave half-finished:

- **Pyramid base inscription must read exactly `RepTrack © ArtyG-Dev`.** An earlier version of the prompt said `Reptracker © ArtyG-Dev`. If the live build shows "Reptracker", correct it.
- **Forge default spin:** horizontal plane, opposite in direction to Kemet. Plates are loaded according to `streakLevel`.
- **Terminal:** katakana glyphs with the Latin fallback, plus the clamped orbit (±40° yaw / ±25° pitch).
- **Fractal:** drag changes hue and warmth (no zoom), the colours are remembered, and the contrast sweep passes.
- **Muscle map:**
  - 3D mannequin with the flat-figure fallback.
  - Sets / Weight counting toggle.
  - Muscle assignment is optional for custom exercises, with the "Unassigned" row and its reminder.
  - The legacy copy keeps its data isolated.
- **Flash limiter** is enforced on every lightning effect (≤ 3 flashes in any 1 s window).

Don't start Part B until every Part A item is "Done and verified".

---

## Part B — Usability overhaul

### B0. Measure before changing

Using Playwright, time and count the taps for these core tasks, and record a **before** baseline in `UX_AUDIT.md`:

1. Start a session.
2. Log one set of a known exercise.
3. Log the same set again ("repeat last").
4. Correct a wrongly parsed set.
5. Delete a wrongly created exercise.
6. End the session.

**Targets after this pass:** logging a set ≤ 2 taps, repeating a set = 1 tap, correcting a wrong set ≤ 2 taps, removing a wrong entry ≤ 2 taps (with undo). Record the **after** numbers in the same file.

### B1. Less text, more icons, with labels kept

- **Navigation and primary actions:**
  - Use a consistent icon set: inline SVG, a single style and stroke weight, with no icon font or external library.
  - Keep **short text labels under the bottom navigation icons**. Unlabelled icons are a known usability and accessibility problem, especially in a gym where people glance at the screen.
  - Elsewhere, replace explanatory text with icons plus tooltips or accessible labels, so instructions only appear where they're needed.
- **Settings:** group them into a few collapsible sections (Appearance, Logging, Effects and rewards, Data and privacy, Security), so the screen stops being a long wall of options.
- **Empty states:** show one icon, one short line and one action button (e.g. "No sessions yet" with a **Start** button). Drop the paragraphs.
- **Thumb reach:** put primary actions (Start, Log set, Mic, End) within reach of the thumb at the bottom of the screen. Tap targets must be at least 48 × 48 px.

### B2. Animated exercise icons

- Every **seeded** exercise gets a small icon of a simple figure performing the movement: inline SVG, about 2 KB or less each.
- **Animation:** the icon plays a short movement loop of about 1–2 s, the key motion of the exercise (a squat going down and up, a curl, a plank held with a subtle breathing pulse).
  - **Trigger:** plays when the exercise is selected, during an active set, or on mouse hover on desktop.
  - **Touch screens:** phones have no hover, so selection and long-press are the triggers on touch.
- **Custom exercises:** get a category icon (strength, calisthenics, core, flexibility, cardio, yoga, pilates) with a matching generic animation. The user can choose a different icon from the existing set.
- **Animation method:** CSS animation on SVG parts only. No GIFs, video or Lottie.
- **Reduced motion:** static icons only, showing the key pose.
- **Battery:** pause icon animations when the app is backgrounded or during voice recognition, the same as the themes.
- **Accessibility:** every icon has an accessible name matching the exercise name. Icons sit **alongside** the exercise name and never replace it.
- **Budget:** keep the total added size within the < 50 MB footprint (it should be well under 200 KB). Record the measured total.

### B3. Faster correction and removal of mis-parsed entries

**Log entries (sets):**
- **Swipe left on a logged set to delete it,** with an **Undo** toast lasting about 6 s, instead of a confirmation dialog. Also provide a visible delete button for keyboard, screen-reader and non-swipe use.
- **Tap a set to edit it inline:** weight and reps use large **− / +** steppers next to the number field, with step sizes that follow the unit (2.5 kg or 5 lb by default).
- **Voice corrections:** support "undo", "scratch that" and "delete last set" (removes the last logged set, with an Undo toast), and "make that 8 reps" or "that was 60 kilos" (edits the last set).

**Exercises in the list (wrongly created ones):**
- **Review voice-created exercises:** add a "Created by voice — review" filter that lists exercises created from voice parsing in the last 14 days, so mistakes are easy to find.
- **Merge into an existing exercise:** this is the main fix for mis-parses. Choose the wrong exercise (e.g. "bench pass") and merge it into the right one ("Bench press").
  - All its logged sets move to the right exercise.
  - The wrong name is **added as an alias** of the right exercise, so the same mishearing parses correctly next time.
  - Undo is available.
- **Deleting an exercise that has logged sets:** offer **Merge into…** (recommended), **Archive** (hide it but keep its history), or **Delete with its sets** (needs a clear second confirmation, because it removes history). An exercise with no sets is deleted with a single Undo toast.
- **Bulk edit:** a select mode in the exercise list for merging or deleting several mis-parsed entries at once, with Undo.
- **Learning from corrections:** whenever the user corrects a parsed exercise name at the confirm step, store the misheard text as an alias (local only). Show learned aliases in the exercise's details so they can be removed.

### B4. General ease of use (best practice, kept tight)

- **Repeat last set:** one-tap button during an active session.
- **Auto rest timer:** starts automatically after a set is logged, using the default rest time, and can be skipped or changed in one tap. On Android, a short haptic pulse (`navigator.vibrate`) when rest ends, if enabled.
- **Last time hint:** when an exercise is selected, show what you did last time in one compact line (e.g. "Last: 60 kg × 8, 8, 7").
- **Keep the confirm step** before committing any voice-parsed set, and make it one tap to accept.
- Don't add features beyond this list. Note any further ideas in `ROADMAP.md` instead of building them.

### B5. Encourage one more rep

- When the user is logging a set of an exercise and the current reps **equal** their best for that weight, show a small, dismissible nudge such as "Matched your best: 8. One more makes it a PR, if your form's still good."
- For hold exercises, the same idea in seconds ("5 seconds more beats your best hold").
- **Rules:**
  - At most once per exercise per session.
  - Never stack it with any other prompt.
  - Never show it when the Phase 4 over-activity guardrail is active, or during deload or "Pause activity effects".
  - Settings toggle "One-more-rep nudges", on by default.
- **Tone:** encouraging and optional. It always includes the "form" qualifier, because pushing past failure is how people get hurt.

### B6. Rewards: confetti and fireworks

- **When:** a new PR (weight or reps), a new Kemet tier or Forge plate level, a completed session, and the user's own weekly session goal if one exists. **Not** on every set, which would make the reward meaningless.
- **What:** a short burst of about 1.2–1.5 s.
  - Confetti for a completed session or a PR.
  - A small firework for a level-up.
  - Tinted to the active theme (gold sparks on Kemet, ember burst on Forge, theme accent colours elsewhere).
  - Drawn on one lightweight canvas overlay, with no library.
- **Safety:**
  - Firework bursts are bright flashes, so they must go through the existing **flash limiter** (≤ 3 flashes in any 1 s), and no burst may cover more than about a quarter of the screen at full brightness.
  - Under reduced motion, show a static badge ("New PR") instead of animation.
  - Skip effects during voice recognition.
  - Settings toggle "Celebration effects", on by default.
- **Haptics:** one short pulse on Android for a PR or level-up, if haptics are enabled.
- **Accessibility:** every celebration is also announced through an `aria-live` region (e.g. "New personal best: bench press 62.5 kg"), so the reward isn't purely visual.

---

## Acceptance additions

- [ ] Part A status table in `ACCEPTANCE.md`, with every item from all five earlier prompts "Done and verified", including the `RepTrack © ArtyG-Dev` inscription.
- [ ] `UX_AUDIT.md` has before/after tap counts and times for the 6 core tasks, with every target met.
- [ ] Bottom navigation uses icons with short labels. Settings grouped into collapsible sections. Empty states simplified. Tap targets ≥ 48 px.
- [ ] Every seeded exercise has an animated SVG icon. Custom exercises have category icons. Reduced motion is static, and animations pause when backgrounded or during voice. Total added size recorded.
- [ ] Swipe-to-delete with Undo, plus a visible delete button. Inline steppers. Voice commands "undo", "scratch that", "delete last set" and edit-last-set work.
- [ ] "Created by voice — review" filter. Merge into… moves the sets and adds the alias (test: after merging, the misheard name parses to the right exercise). Archive. Delete-with-sets needs a second confirmation. Bulk select. Undo on every destructive action.
- [ ] Repeat-last-set, auto rest timer with optional haptic, and last-time hint all present.
- [ ] One-more-rep nudge shows only when the user matches their best, at most once per exercise per session, always with the form qualifier, suppressed under the guardrail, deload or pause, and can be turned off.
- [ ] Celebrations fire only on the listed events, are theme-tinted, pass the flash-limiter test, show a static badge under reduced motion, can be turned off, and are announced via `aria-live`.
- [ ] Lighthouse accessibility ≥ 90 in every theme after these changes.
- [ ] CPU budget and < 50 MB footprint still met.
- [ ] Screenshots of new navigation, exercise icons (selected and static), swipe-delete with Undo, the merge flow, the nudge and a celebration frame added to `docs/screenshots/` and `VISUALS.md`.
- [ ] Full existing suite green. Merged via PR. Service worker cache version bumped. `/reptrack/` and `/reptrack/legacy/` both re-verified live.
- [ ] `MANUAL_TEST.md` updated with the on-phone checks:
  - Swipe-delete a set and undo it.
  - Merge a mis-parsed exercise, then say the misheard name again to confirm it now parses correctly.
  - Feel the rest-timer haptic.
  - Trigger a PR celebration.
