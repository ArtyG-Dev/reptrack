# MANUAL_TEST.md — the device checks

Everything else is verified automatically. These two cannot be: no headless browser can
tell you whether Android's audio focus ducked your music, and no desktop CPU can tell you
what a background animation costs a mid-range phone.

**Time needed: about two minutes for the first, five for the second.**

---

## Check 1: voice logging must not interrupt music

1. Serve RepTrack over HTTPS (or `http://localhost` via USB port-forwarding) and open it
   in **Chrome on your Android phone**. Install it: menu → *Add to Home screen*. Launch it
   from the home screen icon, not the browser tab.
2. Start music playing in another app — Spotify, YouTube Music, whatever you train to.
   Let it play out loud or through headphones; volume up enough to notice a dip.
3. In RepTrack, tap **Start session**.
4. Tap **🎤 Log by voice** and say: *“bench press 60 kilos for 10”*.
5. Grant the microphone permission if asked, then repeat step 4.

### What to watch for

| Observation | Meaning |
|---|---|
| Music keeps playing at the same volume through the whole recognition | ✅ Pass — this is the intended behaviour |
| Music dips in volume briefly, then returns | ⚠️ Partial — Android ducked for the mic. Note it and tell me |
| Music **pauses or stops** | ❌ Fail — tell me and I will switch the mic button to open the text entry directly |

Then confirm the parsed set appears (60 kg × 10) and tap **Save**.

---

## Check 2: the 3D skins and the full-screen view on a real phone (one pass, ~5 minutes)

Since the WebGL2 pass the skins draw on the phone's GPU. Nothing headless can measure that:
`npm run skins` runs on a machine with **no GPU**, where WebGL2 is emulated on the CPU, so it
can only prove the app's own JavaScript is cheap (under 1% of a core) — not that the GPU work
is. The budget in the brief (~5% CPU on a mid-range Android, the phone not heating up) is only
answerable here. See `VISUALS.md` for what each skin should look like at each level.

1. On the phone, **Settings → Theme → Kemet**. Then **Forge**, **Fractal**, **Terminal**.
2. For each: leave it on the Today tab for ~30 seconds and just watch. It should move
   smoothly — the pyramid and barbell turning, the fractal breathing, the glyphs falling.
3. Tap **View** (bottom right of the Today cards). The graphic fills the screen with the
   level shown at the bottom. On Kemet and Forge, drag sideways to turn it; let go and it
   carries on by itself. Tap the scene once — the level label hides; tap again to bring it
   back.
4. Press the **Android back button (or back gesture)**. You should be back on Today, still
   in RepTrack — not dropped out of the app. Open **View** again and leave via **✕** too.
5. Then do one real thing — start a session and log a set by voice.

Do the whole pass on one charge and keep a hand on the back of the phone: **after five
minutes across the four skins it should not feel warmer than it does browsing the web.**
Fractal and Kemet do the most per-pixel work, so watch those hardest. If the phone has no
WebGL2 (rare on anything from the last six years), the skins quietly fall back to the
previous flat 2D versions — that is the designed behaviour, not a fault.

**Forge, specifically (about a minute):** open Forge, tap **View**, and drag the barbell
around both ways. Drag sideways to swing it end-on so you look straight down the bar, and up
or down to flip it over. Let go: it should drift smoothly back and carry on turning by
itself, not snap. Then check the plates against your level. Show the level label at the
bottom (tap the scene, or **Show level**), and the plates on each side should match this
table, identical on both sides:

| Level | Per side, inner → outer |
|---|---|
| 0 | bare bar |
| 1 / 2 / 3 | one green / one blue / one red |
| 4 / 5 | red + green / red + blue |
| 6 / 7 | 2 red / 2 red + blue |
| 8 / 9 | 3 red / 3 red + blue |
| 10 | 4 red, filling the sleeve up to the end collar |

If you levelled up since you last had Forge open, the new plates should slide on once as
the Today screen appears.

**Three more quick looks (about a minute):**

- **Kemet base:** open Kemet, tap **View**, and drag *upwards* until you are looking at the
  bottom of the pyramid. It should be solid dark stone with `RepTrack © ArtyG-Dev` engraved
  in gold, readable, not back to front.
- **Forge turntable:** open Forge and watch it next to Kemet. The barbell stays level and
  turns like it's on a turntable, the *opposite* way to the pyramid.
- **Terminal katakana:** open Terminal. The falling characters should be Japanese katakana
  mixed with digits, some of them mirrored, and **never empty boxes (□)**. If your phone
  shows Latin letters A–F instead, it couldn't draw katakana and fell back on purpose. Tell
  me, because that would be unusual on Android.

**Two more:**

- **Terminal:** open it full screen and drag around. It's like turning your head inside the
  stream, and it stops before you see past its edges. Let go: it glides back to straight-on.
  The characters stay upright and readable the whole time.
- **Fractal:** open it full screen. The first time, a hint explains the gesture. Drag
  sideways (the colours cycle round) and up/down (warmer or cooler). Close it and reopen:
  the colours are kept. Back on Today, the background uses them too. **Settings → Reset
  Fractal colours** puts them back.

### What to watch for

| Observation | Meaning |
|---|---|
| Scrolling and tapping stay as smooth as they are on Light | ✅ Pass |
| The background is a slow drift/glow — no flicker, no strobe, nothing sharp | ✅ Pass — it should be barely noticeable |
| The background visibly freezes the instant the mic starts listening, and resumes after | ✅ Pass — this is the auto-pause working |
| The phone feels warm, or the battery drops noticeably faster than usual during a session | ❌ Over budget — tell me which skin and I'll simplify it (render the Today view below 2× pixels, cap Fractal's iterations lower, fewer particles, or drop the blur to a plain scrim on small screens) |
| **View** fills the screen, drag turns Kemet/Forge, and **back** returns to Today inside the app | ✅ Pass |
| Forge turns end-on and flips under your finger, and its plates match the table for your level | ✅ Pass |
| The barbell barely moves when dragged, or the plate count is wrong | ❌ Tell me your level and what you see |
| Back leaves the app, or the view gets stuck open | ❌ Tell me the phone and Chrome version |
| Lightning ever looks like a strobe — rapid flashing rather than separate strikes | ❌ Stop and tell me. It is capped in code at 3 flashes per second, so this would be a bug |
| Any stutter while scrolling, or the keyboard/mic feeling laggy | ❌ Same — tell me which skin |

Also worth a quick look while you're in there:

- **Settings → Background effects → Reduce background effects.** The background should go
  completely still — a frozen frame, not a slow one — and stay a still frame after a reload.
- **Text stays easy to read** over the moving background on all four, in daylight and in a
  dark room. The contrast is verified mathematically at both extremes of the animation, but
  a phone screen at low brightness in the sun is the real test. Pay particular attention to
  the **tab bar**, which now sits directly over each skin's focal graphic — that's the one
  spot where busy detail meets small text.
- **The whole graphic is visible**, not cut off behind the tab bar: you should be able to
  count all ten pyramid tiers, and see the full barbell including both outer plates.

---

## Check 3: the session conveniences (about 3 minutes)

- **Edit a set:** log a set, tap it in the list, change the reps with the − / + buttons, Save.
  The set updates in place, and a PR badge appears or disappears if the change makes or
  breaks a record. Say "make that 8": the editor opens with 8 filled in, waiting for Save.
- **Rest buzz:** set a short rest (Settings → Rest timer, e.g. 15), log a set, and wait. The
  phone should buzz twice when rest ends. **Some Android browsers ignore vibration while the
  screen is off**, so check with the screen on first. Switch "Vibrate when rest ends" off and
  it should stay silent.
- **Screen on:** start a session and leave the phone untouched past its usual screen-off
  time. With "Keep screen on during a session" on (the default), it should stay lit. End
  the session and it should time out as usual again.

## Check 4: data safety and the past (about 2 minutes)

- **Settings → Storage** should say "Protected" once you have logged a session (installed
  apps are normally granted). If it says "Not yet protected", tap "Ask the browser to keep
  my data", and export a backup either way.
- **Log an earlier session:** on Today, "Log an earlier session", pick yesterday, log a set,
  end it. The Diary should show it on yesterday, not today.
- **Fix a past set:** Diary → Day → tap a set, change it, Save.
- **Warm-ups:** say "warm up bench press 40 for 10". The set is badged Warm-up and never
  becomes a PR, however heavy.

## Check 5: a plan session (about 3 minutes)

- **Exercises → Plans → + New plan:** two exercises, e.g. Bench Press 2 × 8 @ 60 and
  Overhead Press 2 × 6 @ 40. Save.
- **Today → Start from plan:** tap Bench Press in the checklist. The sheet opens with two
  rows of 60 × 8; save them. The item ticks and reads "2 / 2".
- **Say a planned set** ("overhead press 40 for 6") — it counts, "1 / 2". **Say an
  unplanned one** ("deadlift 100 for 5") — it appears under Extra.
- **Edit a set** in the list (tap it), change the reps, Save — the count still follows.
- **End session:** "Update plan to what I did?" appears with No highlighted. Either answer
  is fine; No must leave the plan as it was.

## Check 6: muscles (about 1 minute)

- **Exercises → edit Deadlift:** the muscle chips are easy to tap; Glutes, Hamstrings and
  Lower back are on under Primary. Tapping a Secondary chip that's on under Primary moves it.
- **Progress → Weekly sets by muscle:** after a session, the bars read sensibly on a
  phone-width screen and the labels don't clip.

## Check 7: the body map (about 2 minutes)

- **Progress → This week's muscles:** after a session, the trained muscles are coloured.
  Tap a thigh, a pec and a hamstring with a thumb: each opens its sheet first time.
- **Flip** shows the back. **Settings → Body map figure** changes the outline.
- In the sheet, **Log this** opens the normal set sheet; Save logs it.
- After 6+ chest sets today, tapping a pec shows "Trained recently — rest may serve it
  better", and Log this still works.

## Check 8: the three new skins (about 3 minutes)

- **Monolith** (Settings → Theme): View, drag the cube sideways and let go. It turns to the
  nearest face in under half a second, then carries on turning. Dragging up and down tilts
  it a little and no further.
- **Constellation:** View, give it a long spin. It eases back after you let go. Watch the
  stars for ten seconds: they should shimmer gently, never blink.
- **Orrery:** View, tap a planet. Its region's exercises appear. Close the sheet; the
  view is still there. With a keyboard, Tab rings each planet in turn.

## Check 9: the 3D muscle map and the legacy copy (about 4 minutes)

- **Rotate the mannequin:** Progress → Your muscles. Drag sideways: it turns all the way
  round. Drag up and down: it tilts a little and stops. Tap a thigh: the Quads panel opens.
  Full screen: it turns slowly by itself and carries on after you let go.
- **Switch counting modes:** Weight shows kilograms and the note about bodyweight and
  timed exercises; push-ups and planks don't count as zero. Switch back to Sets, then
  reopen the app: the choice is kept. Try 30 and 90 days too.
- **Add a custom exercise without muscles, then edit it later:** Exercises → Add, name it
  "Cable crossover", leave muscles empty, save. Log it: it appears as Unassigned in the
  list. After 3 sets a small prompt offers to set its muscles. Tap "Not now", then edit the
  exercise and pick Chest: the chest now counts all its sets.
- **Say an exercise that isn't in the list** ("pec deck fly 40 for 12"): it offers to create
  it, with a suggestion; "Assign later" works too.
- **Open the legacy copy** (`/reptrack/legacy/`): it's the old version, with a banner
  saying its data is separate. Log a set there; it does not appear in the main app, and a
  set logged in the main app does not appear there.

## Check 10: the usability pass (about 4 minutes)

On the phone, with a session started:

1. **Swipe to delete, then Undo.** Log a set, swipe it left until the row goes red and let
   go: it disappears and a toast says "Deleted … Undo". Tap **Undo** within six seconds: the
   set is back with the same numbers. *Pass:* the swipe follows your finger, a short swipe
   does nothing, and Undo restores the set.
2. **Merge, then say the misheard name.** Say an exercise that isn't in the list (say
   "sled push 60 kilos for 8"), choose **Assign later** and save. In Exercises, under
   "Created by voice — review", tap **Merge** and pick the exercise it should have been.
   Back on Today, say the same misheard name again. *Pass:* the sheet now picks the right
   exercise.
3. **Rest buzz.** Log a set and lock nothing; wait out the rest countdown (or tap −15s a few
   times). *Pass:* the phone buzzes once when it reaches "Rest done" (Android; iPhones
   ignore web vibration).
4. **A personal record celebration.** Log a heavier set of something than ever before.
   *Pass:* a short burst of confetti in the theme's colours, about a second and a half, a
   small buzz, nothing flashing hard, and the screen still usable while it plays. With
   "Reduce motion" on in the phone's settings, a still "Personal record" badge instead.

## Check 11: Ink and Marble figures, and adding from a muscle (about 4 minutes)

Open Progress → "Your muscles".

1. **Switch between Ink and Marble.** Tap **Marble** under "Figure style", then **Ink**.
   *Pass:* Ink is a sepia pen drawing on parchment with red chalk on the muscles you have
   trained; Marble is a white stone figure on a plinth with a warm glow in the same
   muscles. The choice is still there after closing and reopening the app, and Settings →
   Appearance → "Muscle map style" shows the same one.
2. **Rotate the Ink figure and watch the frame.** Drag the Ink figure slowly sideways.
   *Pass:* the circle, the square and the faint second pose (arms raised, legs apart) are
   there facing front, fade as it turns past about 10°, and are gone by about 25°. Let go:
   the figure eases back to the front and the frame fades back in over a beat, not
   instantly. The figure itself never fades.
3. **Add two exercises to a running session.** Start a session on Today, then on Progress
   tap a muscle (on the figure or in the list). Tap **Add** on two exercises, then **Add to
   session (2)**. *Pass:* a toast says "Added 2 exercises to session" with Undo, and Today
   shows them under "Planned" with no sets. Open the same muscle again: both show "Already
   in this session". Remove one with its bin button.
4. **"Start session with these".** End the session. Tap a muscle, add one exercise, and tap
   **Start session with these (1)**. *Pass:* a session starts with it planned. Tap **Undo**
   on the toast: the session is gone. End a session that still has a planned exercise with
   no sets: it isn't in the Diary as an empty entry.
5. **Speed.** *Pass:* the figure appears within about a second of opening Progress, and
   turning it full screen stays smooth in both styles.

## Check 12: exercise animations, bench variants and builds (about 5 minutes)

1. On Today, start a session and open the exercise list. Watch each of these icons through
   one full movement: Barbell Row, all three Bench press variants, Dip, Dumbbell Curl, Pull Up,
   Roll Up, Sit-up, Incline bench sit-up, Leg Press. Elbows should only bend forwards, knees
   only backwards, hands stay on the bar and the back stays on the bench. Note any that look
   wrong.
2. Tap the mic and say "incline bench 60 for 8". The confirm sheet should say
   **Bench press (incline)**, 60 kg × 8. Confirm it.
3. If you had made your own sit-up exercise, Exercises should now show only the built-in
   **Sit-up**, and its Progress chart should include your old sit-up sets.
4. Check that your old bench sessions now show as **Bench press (flat)** with the same history
   on Progress.
5. Open Progress → Your muscles. **Upper chest** and **Lower chest** should both be listed,
   together under a **Chest** heading, and the incline set should count on Upper chest only.
   Tap each half on the figure: each opens its own panel.
6. In Settings, set the figure style to Marble, then switch the build between male, neutral
   and female. Each should look clearly different (shoulders, hips, height), with neutral in
   between, and the figure should look lit rather than flat.

## While you are there (optional, 30 seconds each)

- **Offline:** turn on flight mode, force-close the app, reopen it from the home screen.
  It should launch normally and your session should still be there.
- **Weekly summary:** Diary → **Share or save this week (.txt)**. The Android share sheet
  should open with a `.txt` file attached. Send it to yourself and check it reads sensibly.
- **Fallback path:** if voice ever mishears, tap *Type it instead* on the sheet that
  appears and type the same phrase — it parses identically.

---

## What I do with the result

**Check 1 — music:**

- **Pass** → criterion #3 in `ACCEPTANCE.md` flips from ⚠️ to ✅. Nothing to change.
- **Ducks** → acceptable per the spec (“degrades gracefully”), recorded as such.
- **Pauses** → I change the mic button's default to tap-to-text and keep voice behind an
  opt-in in Settings. Roughly a ten-minute change; the fallback path is already built and
  tested.

**Check 2 — skins:**

- **Pass** → the device half of criterion #34 and of the 3D-visuals CPU line is recorded
  against the headless numbers.
- **Warm or stuttering** → I simplify the offending skin rather than shipping it as-is,
  which is what the brief asks for. In order of what I'd try: render the Today view (where
  92% glass covers most of it) at 1× instead of 2× device pixels, lower Fractal's iteration
  cap, halve the particle counts, then replace `backdrop-filter` with an opaque scrim below a
  screen-width threshold. The skin stays; the cost comes down.
