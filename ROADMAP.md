# ROADMAP.md

The roadmap proper is `docs/PHASE_ROADMAP.md`: the four phases, the security checklist
and the specs for builds that are designed but not built. This file is the short index
the briefs refer to, plus a running list of ideas that were noted rather than built.

## Specified, not built

- **Class & PT attendance**: `docs/PHASE_ROADMAP.md` → "Later build — class & PT
  attendance". The schema is reserved (`Session.sessionType`, `className`, `instructor`,
  `location`, `attendance`, DB version 2), and nothing user-facing reads it yet.
- **Phase 2 (nutrition and bodyweight), Phase 3 (multi-user), Phase 4 (auth, social,
  the over-activity guardrail)**: `docs/PHASE_ROADMAP.md`.
- **Equipment filter for muscle suggestions** (from the figure-styles brief, §5.4; out of
  scope there). "Only suggest exercises for equipment I have."
  - *Data.* `Exercise.equipment[]` (additive, no DB version change): any of `barbell`,
    `dumbbell`, `kettlebell`, `cable`, `machine`, `band`, `bench`, `pull-up bar`,
    `bodyweight`. An exercise needs *all* of its list; an empty list means none needed.
    Starters get theirs from a table in `exercises-seed.js`, applied once (a
    `settings.equipmentBackfillDone` flag, like the muscle backfill); custom exercises
    default to empty and are editable in the exercise sheet as chips.
  - *Setting.* `settings.equipmentOwned[]` (default: everything, so nothing changes until
    the user opts in), edited in Settings → Logging as chips, plus a "Gym (everything)" /
    "Home" quick pick.
  - *Panel.* In the muscle panel, a single toggle "Only what I have" (remembered) hides
    exercises needing anything not owned, with a line saying how many are hidden. It never
    hides an exercise already in the running session, and never changes counts.
  - *Tests.* A pure `availableExercises(exercises, owned)` in `muscles.js`; the toggle and
    the hidden count in `musclemap.test.js`.

## Ideas noted, not built

Things that came up while building and were deliberately left out, so they aren't lost.
Each needs a brief before it is built.

From the usability pass (B4, "speed ideas"):

- **Supersets.** Two exercises alternated with one rest between rounds; "Same again"
  would repeat the pair. Needs a grouping field on sets and a rest rule per group.
- **Plate maths.** "60 kg" shown as the plates per side for the user's own bar and
  plates. Pure arithmetic; needs a small equipment setting.
- **Rest that starts from the last rep, not the save.** A "done" tap on the bar before
  the confirm sheet would make the countdown honest when the sheet is slow to confirm.
- **Voice "same again" while the screen is locked.** Not possible on the web without
  continuous listening, which the hard constraints rule out; noted so nobody tries.
- **A per-exercise default increment** (1 kg for dumbbells, 2.5 kg for barbells) for the
  −/+ steppers, instead of the one 2.5 kg / 5 lb step.
- **Warm-up ramp.** Offer 40/60/80% of the first working set as warm-ups in one tap.
