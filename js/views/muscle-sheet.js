/* The panel behind a tap on a muscle (on the figure or in the ranked list)
 * and, in Stage 5, an Orrery planet: the total for the period in the active
 * counting mode and its trend, a gentle note if the muscle is notably
 * under-trained next to the others, then the exercises that work it, as the
 * main muscle and as a supporting one. Each has an Add toggle; the chosen ones
 * are added to the running session as planned exercises, or start a session
 * with them. Undo takes either back. It suggests and never blocks: the
 * recovery note is a line of text, and every button works.
 */

import * as state from '../state.js';
import { el, openSheet, toast, undoToast, humanDate } from '../ui.js';
import { MUSCLE_LABELS, recentlyTrained, PERIODS, periodRange, muscleTotals, muscleTrend, panelExercises, underTrainedNote } from '../muscles.js';
import { renderChart } from '../chart.js';
import { formatWeight } from '../progression.js';
import { todayISO } from '../store.js';
import { exerciseSheet } from './exercises.js';
import { exerciseIcon, keepPlaying } from '../exercise-icons.js';

const formatSets = (v) => { const n = Math.round(v * 10) / 10; return `${n} set${n === 1 ? '' : 's'}`; };
const plural = (n) => `${n} exercise${n === 1 ? '' : 's'}`;

/**
 * @param {string[]} muscles one muscle, or a region's muscles
 * @param {string} [title] defaults to the muscle's name
 */
export async function openMuscleSheet(muscles, title = MUSCLE_LABELS[muscles[0]]) {
  const s = state.getState();
  const today = todayISO();
  const byId = new Map(s.exercises.map((ex) => [ex.id, ex]));
  // The panel's total and trend use the muscle map's own period and counting mode.
  const days = PERIODS.includes(Number(s.settings.musclePeriodDays)) ? Number(s.settings.musclePeriodDays) : 7;
  const mode = s.settings.muscleCountMode === 'weight' ? 'weight' : 'sets';
  const unit = s.settings.unit || 'kg';
  const result = muscleTotals({ sets: s.allSets, exercisesById: byId, ...periodRange(today, days), mode, unit });
  const total = muscles.reduce((sum, m) => sum + (result.totals[m] || 0), 0);
  const excludedOnly = total === 0 && muscles.some((m) => result.excludedOnly.has(m));
  const trends = muscles.map((m) => muscleTrend({ sets: s.allSets, exercisesById: byId, muscle: m, todayISO: today, days, mode, unit }));
  const trend = trends[0].map((p, i) => ({ label: p.label, value: trends.reduce((sum, t) => sum + t[i].value, 0) }));
  const show = (v) => (mode === 'weight' ? `${formatWeight(Math.round(v))} ${unit}` : formatSets(v));
  const period = `the last ${days} days`;
  const chartHost = el('div', { id: 'muscle-trend' });
  const recent = muscles.some((m) => recentlyTrained(m, s.allSets, byId, today));
  const lists = panelExercises(muscles, state.activeExercises(), s.allSets);
  const count = lists.main.length + lists.supporting.length;
  const note = muscles.length === 1 ? underTrainedNote(muscles[0], result, days) : null;
  const inSession = new Set(s.session ? [...(s.session.plannedExerciseIds || []), ...s.sessionSets.map((x) => x.exerciseId)] : []);
  const chosen = new Set();
  const titleId = 'confirm-sheet-title';

  const goLabel = () => {
    const n = chosen.size ? ` (${chosen.size})` : '';
    return s.session ? `Add to session${n}` : `Start session with these${n}`;
  };

  renderChart(chartHost, trend, {
    title: `${title}, ${mode === 'weight' ? 'weight' : 'sets'} ${days === 7 ? 'per day' : 'per week'} over ${period}`,
    unitLabel: mode === 'weight' ? ` ${unit}` : ' sets',
    pointNoun: days === 7 ? 'days' : 'weeks',
    formatValue: (v) => (mode === 'weight' ? formatWeight(Math.round(v)) : String(Math.round(v * 10) / 10))
  });
  const action = await openSheet('confirm-sheet', (ctx) => el('div', { class: 'stack', id: 'muscle-sheet' },
    el('h2', { id: titleId, text: title }),
    el('p', { class: 'small', id: 'muscle-total', style: 'margin:0', text: excludedOnly ? `Only bodyweight or timed work in ${period}: not counted in the weight view.` : `${show(total)} in ${period}` }),
    chartHost,
    recent ? el('p', { class: 'small', id: 'recovery-note', style: 'margin:0' }, el('span', { class: 'badge badge-warn', text: 'Note' }), ' Trained recently — rest may serve it better.') : null,
    note ? el('p', { class: 'small', id: 'under-trained-note', style: 'margin:0', text: note }) : null,
    ...[['main', 'Works this as the main muscle', lists.main], ['supporting', 'Also works this', lists.supporting]]
      .filter(([, , rows]) => rows.length)
      .map(([key, heading, rows]) => el('section', { class: 'stack', id: `muscle-${key}` },
        el('h3', { style: 'margin:0', text: heading }),
        el('ul', { class: 'list' }, ...rows.map(({ exercise, lastISO }) => {
          const glyph = exerciseIcon(exercise, { size: 40 });
          const already = inSession.has(exercise.id);
          return el('li', { class: 'muscle-ex' },
            glyph,
            el('div', { class: 'grow' },
              el('strong', { text: exercise.name }),
              el('p', { class: 'small muted', style: 'margin:0', text: already ? 'Already in this session' : lastISO ? `Last done ${humanDate(lastISO)}` : 'Not done yet' })),
            el('button', {
              class: 'btn btn-sm muscle-add', type: 'button', 'aria-pressed': 'false', disabled: already,
              'aria-label': `Add ${exercise.name}`, dataset: { exerciseId: exercise.id },
              onclick: (e) => {
                const on = !chosen.has(exercise.id);
                if (on) chosen.add(exercise.id); else chosen.delete(exercise.id);
                e.currentTarget.setAttribute('aria-pressed', on ? 'true' : 'false');
                e.currentTarget.classList.toggle('btn-primary', on);
                e.currentTarget.textContent = on ? '✓ Added' : 'Add';
                if (on) keepPlaying(glyph); else { delete glyph.dataset.keep; glyph.stop(); }
                const go = document.getElementById('muscle-go');
                if (go) { go.disabled = chosen.size === 0; go.textContent = goLabel(); }
              }
            }, 'Add'));
        })))),
    count ? null : el('p', { class: 'empty', text: 'None of your exercises work this yet.' }),
    count ? null : el('button', {
      class: 'btn btn-block', type: 'button', id: 'add-exercise-for-muscle',
      onclick: () => ctx.close({ add: true })
    }, `Add an exercise for ${title}`),
    count ? el('button', {
      class: 'btn btn-primary btn-block', type: 'button', id: 'muscle-go', disabled: true,
      onclick: () => ctx.close({ plan: [...chosen] })
    }, goLabel()) : null,
    el('div', { class: 'sheet-actions' },
      el('button', { class: 'btn', type: 'button', 'data-autofocus': '', onclick: () => ctx.close(null) }, 'Close'))
  ), { labelledBy: titleId });

  if (action?.plan?.length) await addChosen(action.plan);
  if (action?.add) {
    const input = await exerciseSheet(null, { preselectMuscle: muscles[0] });
    if (input) { await state.addExercise({ ...input, isCustom: true }); toast(`Added ${input.name}.`); }
  }
}

/** Adds the chosen exercises to the running session as planned, or starts one
 *  with them. Undo removes what was added, or cancels the new session while
 *  nothing has been logged in it. */
async function addChosen(ids) {
  if (state.getState().session) {
    const added = await state.addPlannedExercises(ids);
    if (!added.length) { toast('Already in this session.'); return; }
    undoToast(`Added ${plural(added.length)} to session`, () => state.removePlannedExercises(added));
    return;
  }
  const { session, added } = await state.startSessionWith(ids);
  undoToast(`Started a session with ${plural(added.length)}`, async () => {
    const now = state.getState();
    if (now.session?.id !== session.id) return;
    if (now.sessionSets.length) { toast('Sets are logged in it now, so it stays.'); return; }
    await state.discardSession();
    toast('Session cancelled.');
  });
}
