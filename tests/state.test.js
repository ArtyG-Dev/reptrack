/* state.js's exercise-dictionary seeding and backfill, run against
 * fake-indexeddb. See the backfill note in state.js for why this exists:
 * SEED_EXERCISES only gets written to an empty dictionary, so an install
 * that already had exercises before a starter category was added (yoga,
 * pilates, ...) never received it otherwise.
 */

import 'fake-indexeddb/auto';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import * as db from '../js/db.js';
import * as store from '../js/store.js';
import * as state from '../js/state.js';
import { SEED_EXERCISES } from '../js/exercises-seed.js';

async function freshDatabase() {
  db._resetConnection();
  await new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(db.DB_NAME);
    req.onsuccess = resolve;
    req.onerror = () => reject(req.error);
    req.onblocked = resolve;
  });
}

beforeEach(freshDatabase);

// Today's Strength section — a stand-in for an older dictionary that
// predates the Calisthenics/Yoga/Pilates starters, not a historically exact
// reconstruction of any particular past release.
const STRENGTH_ONLY = SEED_EXERCISES.slice(0, 18);

test('a fresh install seeds every starter exercise, across every category, and marks the backfill done', async () => {
  const { exercises, settings } = await state.init();
  assert.equal(exercises.length, SEED_EXERCISES.length);
  const categories = new Set(exercises.map((ex) => ex.category));
  for (const cat of ['strength', 'calisthenics', 'yoga', 'pilates']) {
    assert.ok(categories.has(cat), `expected a seeded ${cat} exercise`);
  }
  assert.equal(settings.seedBackfillDone, true);
});

test('a dictionary from before the newer starter categories existed gets backfilled once, without touching what is already there', async () => {
  // Has exercises already, so state.init()'s seed-if-empty branch never runs.
  for (const ex of STRENGTH_ONLY) await store.addExercise(ex);
  assert.equal((await store.listExercises()).length, 18);

  const { exercises, settings } = await state.init();
  assert.equal(exercises.length, SEED_EXERCISES.length, 'every starter not already present should now exist');
  const categories = new Set(exercises.map((ex) => ex.category));
  assert.ok(categories.has('yoga') && categories.has('pilates'), 'newer categories should have been backfilled');

  for (const ex of STRENGTH_ONLY) {
    assert.ok(exercises.some((e) => e.name === ex.name), `${ex.name} should still be present`);
  }
  assert.equal(settings.seedBackfillDone, true);
});

test('the backfill never runs twice — a deliberately deleted starter exercise does not come back', async () => {
  for (const ex of STRENGTH_ONLY) await store.addExercise(ex);
  await state.init();                              // first boot after the update — backfill runs, flag set

  const afterFirstBoot = await store.listExercises();
  const yogaPose = afterFirstBoot.find((ex) => ex.category === 'yoga');
  assert.ok(yogaPose, 'sanity check: the backfill actually added a yoga exercise');
  await store.deleteExercise(yogaPose.id);

  await state.init();                              // a later boot
  const afterSecondBoot = await store.listExercises();
  assert.ok(!afterSecondBoot.some((ex) => ex.id === yogaPose.id), 'a deliberately deleted starter must not reappear');
});

test('the backfill matches by name case-insensitively, so an already-present starter is never duplicated', async () => {
  await store.addExercise({ name: 'bench press', aliases: [], muscleGroup: 'chest' });
  const { exercises } = await state.init();
  const benchPresses = exercises.filter((ex) => ['bench press', 'bench press (flat)'].includes(ex.name.toLowerCase()));
  assert.equal(benchPresses.length, 1, 'the seed\'s "Bench Press" must not duplicate the existing lower-case one');
});

/* ---------- editing a logged set ---------- */

test('editing a set can create a PR, and can take one away — flags are recomputed across the exercise', async () => {
  await state.init();
  const bench = state.getState().exercises.find((e) => e.name === 'Bench press (flat)');
  const [a] = await state.logSets(bench.id, [{ weight: 60, unit: 'kg', reps: 10 }]);
  const [b] = await state.logSets(bench.id, [{ weight: 50, unit: 'kg', reps: 10 }]);
  const flags = () => Object.fromEntries(state.getState().allSets.map((s) => [s.id, s.isPR]));
  assert.deepEqual(flags(), { [a.id]: true, [b.id]: false });

  // Edit the lighter set up past the first: it becomes the PR.
  await state.updateSetEntry({ ...b, weight: 70 });
  assert.deepEqual(flags(), { [a.id]: true, [b.id]: true }, 'a heavier later set is a PR');

  // Edit the first set up: now the later 70 no longer beats it.
  await state.updateSetEntry({ ...a, weight: 80 });
  assert.deepEqual(flags(), { [a.id]: true, [b.id]: false }, 'an edit can remove a PR');

  // And it is stored, not just in memory.
  const stored = Object.fromEntries((await store.allSets()).map((s) => [s.id, s.isPR]));
  assert.deepEqual(stored, flags());
  assert.equal(state.getState().lastSet.weight, 70, 'the last set reflects its edit');
});

/* ---------- Stage 3: muscle backfill ---------- */

const oldShaped = (ex) => { const { primaryMuscles, secondaryMuscles, ...rest } = ex; return rest; };

test('muscle backfill: starters by name, others from muscleGroup, never overwriting, once', async () => {
  const bench = await store.addExercise({ name: 'bench press', muscleGroup: 'chest' });           // starter, other case
  const custom = await store.addExercise({ name: 'Sled Push', muscleGroup: 'legs' });             // not a starter
  const chosen = await store.addExercise({ name: 'Deadlift', primaryMuscles: ['glutes'] });       // already set
  const legacy = await store.addExercise({ name: 'Cable Fly', muscleGroup: 'chest' });
  await store.updateExercise(oldShaped(legacy));                                                   // field absent
  const { exercises, settings } = await state.init();
  const get = (id) => exercises.find((e) => e.id === id);
  assert.deepEqual(get(bench.id).secondaryMuscles, ['front-delts', 'triceps']);
  assert.deepEqual(get(custom.id).primaryMuscles, ['quads', 'hamstrings', 'glutes']);
  assert.deepEqual(get(custom.id).secondaryMuscles, []);
  assert.deepEqual(get(chosen.id).primaryMuscles, ['glutes'], 'a non-empty choice is never overwritten');
  assert.deepEqual(get(legacy.id).primaryMuscles, ['upper-chest', 'lower-chest'], 'old Chest is both halves now');
  assert.equal(settings.muscleBackfillDone, true);

  // Once: an exercise someone later cleared stays cleared on the next boot.
  await store.updateExercise({ ...get(custom.id), primaryMuscles: [], secondaryMuscles: [] });
  const again = await state.init();
  assert.deepEqual(again.exercises.find((e) => e.id === custom.id).primaryMuscles, []);
});

test('a schema-1 backup with no muscle fields imports, and its exercises get muscles', async () => {
  await state.init();
  const backup = {
    app: 'reptrack', schemaVersion: 1, sessions: [], sets: [], runs: [], settings: [],
    exercises: [
      { id: 'ex_old_1', name: 'Pull Up', aliases: [], muscleGroup: 'back', category: 'calisthenics', mode: 'reps', isCustom: false, isBodyweight: true },
      { id: 'ex_old_2', name: 'Arm Wrestle', aliases: [], muscleGroup: 'arms', category: 'strength', mode: 'reps', isCustom: true, isBodyweight: false }
    ]
  };
  for (const mode of ['replace', 'merge']) {
    await store.importAll(backup, { mode });
    await state.reloadAll();
    const ex = state.getState().exercises;
    assert.deepEqual(ex.find((e) => e.id === 'ex_old_1').secondaryMuscles, ['biceps', 'rear-delts', 'forearms'], mode);
    assert.deepEqual(ex.find((e) => e.id === 'ex_old_2').primaryMuscles, ['biceps', 'triceps'], mode);
  }
});

test('taxonomy v2 on an existing install: retired ids renamed, starters corrected once, edits kept', async () => {
  const pull = await store.addExercise({ name: 'Pull Up', isCustom: false, primaryMuscles: ['lats'], secondaryMuscles: ['biceps', 'upper-back', 'rear-delts'] });
  const row = await store.addExercise({ name: 'Barbell Row', isCustom: false, primaryMuscles: ['lats'], secondaryMuscles: ['biceps'] });   // edited by the user
  const mine = await store.addExercise({ name: 'Rack Pull', isCustom: true, primaryMuscles: ['upper-back', 'glutes'], secondaryMuscles: ['lats'] });
  await store.saveSettings({ muscleBackfillDone: true, seedBackfillDone: true });
  const { exercises, settings } = await state.init();
  const get = (id) => exercises.find((e) => e.id === id);
  assert.deepEqual(get(pull.id).secondaryMuscles, ['biceps', 'rear-delts', 'forearms'], 'the corrected starter mapping');
  assert.deepEqual([get(row.id).primaryMuscles, get(row.id).secondaryMuscles], [['upper-back-lats'], ['biceps']], 'renamed, edit kept');
  assert.deepEqual([get(mine.id).primaryMuscles, get(mine.id).secondaryMuscles], [['upper-back-lats', 'glutes'], []], 'never in both lists');
  assert.equal(settings.muscleTaxonomyV2Done, true);
  for (const ex of exercises) for (const m of [...ex.primaryMuscles, ...ex.secondaryMuscles]) assert.ok(!['lats', 'upper-back'].includes(m), `${ex.name}: ${m}`);
});

/* ---------- the usability pass (B3): undo, merge, archive, learned aliases ---------- */

const named = (name) => state.getState().exercises.find((e) => e.name === name);

test('a removed set comes back exactly as it was on Undo, PR flags recomputed', async () => {
  await state.init();
  const bench = named('Bench press (flat)');
  const [first] = await state.logSets(bench.id, [{ weight: 60, unit: 'kg', reps: 8 }]);
  const [second] = await state.logSets(bench.id, [{ weight: 70, unit: 'kg', reps: 8 }]);
  const removed = await state.removeSet(second.id);
  assert.equal(removed.id, second.id);
  assert.equal(state.getState().sessionSets.length, 1);
  await state.restoreSets([removed]);
  const s = state.getState();
  assert.deepEqual(s.sessionSets.map((x) => x.id), [first.id, second.id]);
  assert.equal(s.lastSet.id, second.id);
  assert.equal(s.allSets.find((x) => x.id === second.id).isPR, true);
  assert.equal((await store.allSets()).length, 2);
});

test('merging moves every set, adds the old name as a learned alias, removes the source, and undoes cleanly', async () => {
  await state.init();
  const bench = named('Bench press (flat)');
  const wrong = await state.addExercise({ name: 'Bench Pass', aliases: ['bench pas'], createdBy: 'voice' });
  assert.equal(wrong.createdBy, 'voice');
  assert.ok(wrong.createdAt > 0);
  await state.logSets(wrong.id, [{ weight: 60, unit: 'kg', reps: 8 }, { weight: 60, unit: 'kg', reps: 8 }]);

  const snapshot = await state.mergeExercise(wrong.id, bench.id);
  let s = state.getState();
  assert.equal(named('Bench Pass'), undefined);
  assert.equal(s.allSets.filter((x) => x.exerciseId === bench.id).length, 2);
  assert.ok(named('Bench press (flat)').aliases.includes('bench pass'));
  assert.deepEqual(named('Bench press (flat)').learnedAliases, ['bench pass', 'bench pas']);
  const { parseTranscript } = await import('../js/parser.js');
  assert.equal(parseTranscript('bench pass 60 kilos for 8', state.parserContext()).exercise.name, 'Bench press (flat)', 'saying the misheard name now finds the right exercise');

  await state.undoMerge(snapshot);
  s = state.getState();
  assert.ok(named('Bench Pass'));
  assert.equal(s.allSets.filter((x) => x.exerciseId === named('Bench Pass').id).length, 2);
  assert.ok(!named('Bench press (flat)').aliases.includes('bench pass'));
  assert.equal((await store.listExercises()).filter((e) => e.name === 'Bench Pass').length, 1);
});

test('archiving hides an exercise from the parser and pickers but keeps its history; delete with sets is undoable', async () => {
  await state.init();
  const dip = named('Dip');
  await state.logSets(dip.id, [{ weight: 0, unit: 'kg', reps: 10 }]);
  await state.setArchived([dip.id], true);
  assert.ok(!state.activeExercises().some((e) => e.id === dip.id));
  assert.equal(state.getState().allSets.filter((x) => x.exerciseId === dip.id).length, 1, 'history kept');
  await state.setArchived([dip.id], false);
  assert.ok(state.activeExercises().some((e) => e.id === dip.id));

  const snap = await state.removeExercise(dip.id);
  assert.equal(named('Dip'), undefined);
  assert.equal((await store.allSets()).length, 0);
  await state.restoreExercises([snap]);
  assert.ok(named('Dip'));
  assert.equal((await store.allSets()).length, 1);
});

test('a learned alias is shown, matched and removable, and never duplicates a name', async () => {
  await state.init();
  const row = named('Barbell Row');
  assert.equal(await state.learnAlias(row.id, 'Barbel Rowing'), true);
  assert.equal(await state.learnAlias(row.id, 'barbell row'), false, 'its own name is not an alias');
  assert.deepEqual(named('Barbell Row').learnedAliases, ['barbel rowing']);
  const { parseTranscript } = await import('../js/parser.js');
  assert.equal(parseTranscript('barbel rowing 80 kilos for 5', state.parserContext()).exercise.name, 'Barbell Row');
  await state.forgetAlias(row.id, 'barbel rowing');
  assert.deepEqual(named('Barbell Row').learnedAliases, []);
  assert.ok(!named('Barbell Row').aliases.includes('barbel rowing'));
});

test('planned exercises: added with no sets, never duplicated, removable, and Undo-able', async () => {
  await state.init();
  const bench = named('Bench press (flat)');
  const squat = named('Back Squat');
  assert.deepEqual(await state.addPlannedExercises([bench.id]), [], 'no session: nothing is added');
  await state.startSession();
  await state.logSets(squat.id, [{ weight: 100, unit: 'kg', reps: 5 }]);
  const added = await state.addPlannedExercises([bench.id, squat.id, bench.id]);
  assert.deepEqual(added, [bench.id], 'squat is already in the session; bench only once');
  assert.deepEqual(await state.addPlannedExercises([bench.id]), [], 'adding again duplicates nothing');
  assert.deepEqual(state.plannedExercises(), [bench.id]);
  assert.equal(state.getState().sessionSets.length, 1, 'no sets were created');
  assert.equal((await store.allSets()).length, 1);
  await state.removePlannedExercises(added);                 // Undo
  assert.deepEqual(state.plannedExercises(), []);
});

test('a planned exercise leaves the planned list once logged; on ending, unlogged ones are dropped and count toward nothing', async () => {
  await state.init();
  const bench = named('Bench press (flat)');
  const row = named('Barbell Row');
  const { session, added } = await state.startSessionWith([bench.id, row.id]);
  assert.deepEqual(added, [bench.id, row.id]);
  assert.deepEqual((await store.listSessions()).find((x) => x.id === session.id).plannedExerciseIds, [bench.id, row.id], 'saved with the session while it runs');
  await state.logSets(bench.id, [{ weight: 60, unit: 'kg', reps: 8 }]);
  assert.deepEqual(state.plannedExercises(), [row.id], 'logged: no longer just planned');
  const finished = await state.endSession();
  assert.deepEqual(finished.plannedExerciseIds, [], 'the unlogged plan is dropped, not saved as an empty entry');
  const sets = await store.allSets();
  assert.deepEqual(sets.map((x) => x.exerciseId), [bench.id], 'only the logged set exists');
});

test('"Start session with these" can be undone while nothing is logged', async () => {
  await state.init();
  const bench = named('Bench press (flat)');
  const { session } = await state.startSessionWith([bench.id]);
  assert.equal(state.getState().session.id, session.id);
  await state.discardSession();
  assert.equal(state.getState().session, null);
  assert.equal((await store.listSessions()).length, 0, 'no session left behind to count as a training day');
});

test('the figure style defaults to Ink, is saved, and travels in the JSON export and back', async () => {
  await state.init();
  assert.equal(state.getState().settings.figureStyle, 'ink');
  await state.updateSettings({ figureStyle: 'marble' });
  const backup = await store.exportAll();
  assert.ok(backup.settings.some((x) => x.key === 'figureStyle' && x.value === 'marble'), 'in the export');
  await store.wipeAll();
  assert.equal((await store.getSettings()).figureStyle, 'ink', 'wiped back to the default');
  await store.importAll(backup);
  assert.equal((await store.getSettings()).figureStyle, 'marble', 'restored by import');
});

/* ---------- v3 starters: bench variants, sit-ups, the chest split ---------- */

test('v3: Bench Press becomes Bench press (flat) with its sets and PRs, the new starters arrive once, nothing duplicates', async () => {
  const bench = await store.addExercise({ name: 'Bench Press', isCustom: false, aliases: ['bench', 'flat bench', 'barbell bench press', 'bench press'], muscleGroup: 'chest', primaryMuscles: ['chest'], secondaryMuscles: ['front-delts', 'triceps'] });
  const incline = await store.addExercise({ name: 'Incline Bench Press', isCustom: false, aliases: ['incline bench', 'incline press'], muscleGroup: 'chest', primaryMuscles: ['chest', 'front-delts'], secondaryMuscles: ['triceps'] });
  const sitUps = await store.addExercise({ name: 'Sit ups', isCustom: true, aliases: [], muscleGroup: 'core', primaryMuscles: ['abs'], secondaryMuscles: [] });
  const fly = await store.addExercise({ name: 'Cable Fly', isCustom: true, aliases: [], muscleGroup: 'chest', primaryMuscles: ['chest'], secondaryMuscles: ['front-delts'] });
  const set = await store.addSet({ sessionId: 's1', exerciseId: bench.id, dateISO: '2026-12-01', order: 0, weight: 100, unit: 'kg', reps: 5, isPR: true });
  await store.saveSettings({ seedBackfillDone: true, muscleBackfillDone: true, muscleTaxonomyV2Done: true });

  const { exercises } = await state.init();
  const get = (id) => exercises.find((e) => e.id === id);
  assert.equal(get(bench.id).name, 'Bench press (flat)', 'renamed in place');
  assert.deepEqual(get(bench.id).primaryMuscles, ['upper-chest', 'lower-chest']);
  for (const a of ['bench press', 'bench', 'flat bench']) assert.ok(get(bench.id).aliases.includes(a), a);
  assert.equal(get(incline.id).name, 'Bench press (incline)');
  assert.deepEqual(get(incline.id).primaryMuscles, ['upper-chest', 'front-delts']);
  const kept = state.getState().allSets.find((s) => s.id === set.id);
  assert.equal(kept.exerciseId, bench.id, 'its history stays with it');
  assert.equal(kept.isPR, true, 'and its PR');
  assert.deepEqual(get(fly.id).primaryMuscles, ['upper-chest', 'lower-chest'], 'Chest becomes both halves at the same level');
  assert.deepEqual(get(fly.id).secondaryMuscles, ['front-delts']);
  const named = (n) => exercises.filter((e) => e.name === n);
  assert.equal(named('Bench press (decline)').length, 1);
  assert.equal(named('Incline bench sit-up').length, 1);
  assert.equal(named('Sit-up').length, 1, 'the built-in Sit-up arrives');
  assert.equal(get(sitUps.id), undefined, 'and the custom "Sit ups" is merged into it');
  assert.ok(named('Sit-up')[0].aliases.includes('sit ups'));

  // Once: a starter deleted afterwards does not come back.
  await store.deleteExercise(named('Bench press (decline)')[0].id);
  const again = await state.init();
  assert.equal(again.exercises.filter((e) => e.name === 'Bench press (decline)').length, 0);
});

test('v3: a fresh install starts with the three bench presses, Sit-up and Incline bench sit-up', async () => {
  const { exercises, settings } = await state.init();
  for (const n of ['Bench press (flat)', 'Bench press (incline)', 'Bench press (decline)', 'Sit-up', 'Incline bench sit-up']) {
    assert.equal(exercises.filter((e) => e.name === n).length, 1, n);
  }
  assert.equal(settings.starterV3Done, true);
});

test('a custom sit-up is merged into the built-in Sit-up once: its sets, PRs, plans and name are kept', async () => {
  // An install that already had the v3 update while a custom sit-up stood in for the built-in one.
  for (const seed of SEED_EXERCISES.filter((x) => x.name !== 'Sit-up')) await store.addExercise({ ...seed, isCustom: false });
  const mine = await store.addExercise({ name: 'Situps', isCustom: true, aliases: ['crunchy situps'], category: 'core', primaryMuscles: ['abs'], secondaryMuscles: [] });
  const other = await store.addExercise({ name: 'Weighted sit-up', isCustom: true, aliases: [], category: 'core', primaryMuscles: ['abs'], secondaryMuscles: [] });
  const a = await store.addSet({ sessionId: 's1', exerciseId: mine.id, dateISO: '2026-12-01', order: 0, weight: 5, unit: 'kg', reps: 20, isPR: true });
  const b = await store.addSet({ sessionId: 's2', exerciseId: mine.id, dateISO: '2026-12-08', order: 0, weight: 10, unit: 'kg', reps: 25, isPR: true });
  const plan = store.makePlan({ name: 'Core', items: [{ exerciseId: mine.id, targetSets: 3, targetReps: 20 }] });
  await store.savePlan(plan);
  await store.saveSettings({ seedBackfillDone: true, muscleBackfillDone: true, muscleTaxonomyV2Done: true, starterV3Done: true });

  const s = await state.init();
  const sitUp = s.exercises.filter((e) => e.name === 'Sit-up');
  assert.equal(sitUp.length, 1, 'one built-in Sit-up');
  assert.equal(sitUp[0].isCustom, false);
  assert.deepEqual([sitUp[0].primaryMuscles, sitUp[0].secondaryMuscles], [['abs'], ['hip-flexors', 'obliques']]);
  assert.ok(sitUp[0].aliases.includes('situps') && sitUp[0].aliases.includes('crunchy situps'), 'the old names still work by voice');
  assert.equal(s.exercises.find((e) => e.id === mine.id), undefined, 'the custom one is gone');
  assert.ok(s.exercises.find((e) => e.id === other.id), 'a different exercise that only mentions sit-ups is left alone');
  const moved = s.allSets.filter((x) => [a.id, b.id].includes(x.id));
  assert.deepEqual(moved.map((x) => x.exerciseId), [sitUp[0].id, sitUp[0].id], 'every set moved, so the history is kept');
  assert.deepEqual(moved.sort((x, y) => x.dateISO.localeCompare(y.dateISO)).map((x) => x.isPR), [true, true], 'and its PRs');
  assert.equal(s.plans[0].items[0].exerciseId, sitUp[0].id, 'a plan that named it now names the built-in one');
  assert.equal(s.settings.sitUpMergeDone, true);

  // Once: a custom sit-up made afterwards is the user's choice and stays.
  const later = await store.addExercise({ name: 'Sit ups', isCustom: true, aliases: [], primaryMuscles: ['abs'], secondaryMuscles: [] });
  const again = await state.init();
  assert.ok(again.exercises.find((e) => e.id === later.id));
});
