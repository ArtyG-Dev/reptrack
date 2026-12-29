# UX audit — taps and time for the six core tasks

Measured by `node scripts/ux-audit.mjs <label>` in real Chromium (393 × 852, the
same phone-sized viewport the screenshots use). Every tap goes through one counting
helper; speech is a stubbed recogniser, so saying a phrase is not a tap. Time runs
from the first tap of a task until its result is in the app's own database, so it
measures the interface, not a person's typing or speaking. Each task takes the
shortest path the screen offers, so the same script measures before and after.

Targets from the brief: log a set ≤ 2 taps, repeat the last set = 1, correct a
set ≤ 2, remove a wrong exercise ≤ 2 with Undo.

## Before (`main` at `135be89`)

| Task | Taps | Time | Target | Path |
|---|---|---|---|---|
| 1. Start a session | 1 | 67 ms | — | Start session |
| 2. Log one set of a known exercise | 2 | 126 ms | ≤ 2 ✅ | mic → Save |
| 3. Repeat the last set | 2 | 117 ms | 1 ❌ | mic “same again” → Save |
| 4. Correct a wrongly parsed set | 3 | 216 ms | ≤ 2 ❌ | tap set → reps + → Save |
| 5. Delete a wrongly created exercise | 3 | 132 ms | ≤ 2 with Undo ❌ | Exercises → ✕ → confirm (no Undo) |
| 6. End the session | 3 | 182 ms | — | Today → End session → confirm |

## After (`feature/ux-overhaul` at `219284e`)

| Task | Taps | Time | Target | Path |
|---|---|---|---|---|
| 1. Start a session | 1 | 64 ms | — | Start session |
| 2. Log one set of a known exercise | 2 | 126 ms | ≤ 2 ✅ | mic → Save |
| 3. Repeat the last set | **1** | 68 ms | 1 ✅ | Same again (Undo toast) |
| 4. Correct a wrongly parsed set | **2** | 195 ms | ≤ 2 ✅ | tap set → reps + (saved at once, Undo) |
| 5. Delete a wrongly created exercise | **2** | 133 ms | ≤ 2 with Undo ✅ | Exercises → "Created by voice — review" ✕ (Undo toast) |
| 6. End the session | 3 | 262 ms | — | Today → End session → confirm |

Every target is met. Removing a single set, not in the six but asked about in B3, went
from 2 taps (✕ → confirm, no Undo) to 1 (✕ or a swipe, with Undo).

Ending a session takes the same three taps but 80 ms longer: that time is the session
celebration starting and the plan-update check, after the session is already saved.
Two things the counts can't show: the action bar now sits just above the tab bar at any
scroll position, so tasks 2–4 no longer need a scroll to the top of a long session first,
and the voice phrases "undo", "scratch that", "make that 8 reps" and "that was 60 kilos"
make corrections possible without touching the phone at all.
