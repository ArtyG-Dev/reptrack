/* Exercises — the local dictionary the voice parser matches against. */

import * as state from '../state.js';
import { el, clear, toast, undoToast, openSheet, confirmSheet, disclosure, titleCase, emptyState } from '../ui.js';
import { icon } from '../icons.js';
import { CATEGORIES } from '../exercises-seed.js';
import { MUSCLE_LABELS, isUnassigned } from '../muscles.js';
import { musclePicker } from './muscle-picker.js';
import { describeTarget } from '../plans.js';
import { exerciseIcon } from '../exercise-icons.js';

let filter = '';
let containerRef = null;
let selecting = null;           // a Set of exercise ids while bulk-selecting, else null

/* "Created by voice — review": exercises made from a spoken name this recently. */
export const VOICE_REVIEW_DAYS = 14;

export function exerciseSheet(existing = null, { preselectMuscle = null, name: presetName = '' } = {}) {
  const titleId = 'confirm-sheet-title';
  return openSheet('confirm-sheet', (ctx) => {
    const name = el('input', { type: 'text', id: 'ex-name', value: existing?.name || presetName, required: true, 'data-autofocus': '' });
    const aliases = el('input', { type: 'text', id: 'ex-aliases', value: (existing?.aliases || []).join(', '), placeholder: 'bench, flat bench' });
    // Aliases learned from corrections, each removable on its own.
    const learnedList = el('div', { class: 'chips', id: 'ex-learned' }, ...(existing?.learnedAliases || []).map((alias) => el('button', {
      class: 'chip', type: 'button', 'aria-label': `Forget “${alias}”`,
      onclick: (e) => {
        aliases.value = aliases.value.split(',').map((a) => a.trim()).filter((a) => a && a.toLowerCase() !== alias).join(', ');
        e.currentTarget.remove();
        if (!learnedList.children.length) learnedField.hidden = true;
      }
    }, `“${alias}”`, icon('close', { size: 16 }))));
    const learnedField = el('div', { class: 'field', hidden: !(existing?.learnedAliases || []).length },
      el('p', { class: 'small muted', style: 'margin:0 0 6px', text: 'Learned from your corrections — tap one to forget it:' }), learnedList);
    const picker = musclePicker({
      primary: existing?.primaryMuscles || (preselectMuscle ? [preselectMuscle] : []),
      secondary: existing?.secondaryMuscles || [],
      nameInput: name,
      figure: state.getState().settings.bodyFigure || 'neutral'
    });

    // Category is a suggestion list, not a fixed enum — the dropdown offers
    // CATEGORIES ∪ whatever is already in use, plus an explicit "type your own"
    // option. A real <select> (rather than a text input + <datalist>) is what
    // actually shows a visible list of choices consistently across browsers —
    // datalist suggestion UI is unreliable, especially on mobile.
    const CUSTOM = '__custom__';
    const inUse = [...new Set([...CATEGORIES, ...state.getState().exercises.map((ex) => ex.category || 'strength')])].sort();
    const existingCategory = existing?.category || 'strength';
    const isKnownCategory = inUse.includes(existingCategory);

    const customCategory = el('input', {
      type: 'text', id: 'ex-category-custom', placeholder: 'e.g. crossfit',
      value: isKnownCategory ? '' : existingCategory
    });
    const customCategoryField = el('div', { class: 'field', id: 'ex-category-custom-field', hidden: isKnownCategory },
      el('label', { for: 'ex-category-custom', text: 'Custom category name' }), customCategory
    );

    const category = el('select', {
      id: 'ex-category',
      onchange: (e) => {
        customCategoryField.hidden = e.target.value !== CUSTOM;
        if (e.target.value === CUSTOM) customCategory.focus();
      }
    },
      ...inUse.map((c) => el('option', { value: c, selected: isKnownCategory && c === existingCategory }, titleCase(c))),
      el('option', { value: CUSTOM, selected: !isKnownCategory }, 'Other (type your own)…')
    );

    const mode = el('select', { id: 'ex-mode' },
      el('option', { value: 'reps', selected: (existing?.mode || 'reps') !== 'hold' }, 'Reps (weight × reps × sets)'),
      el('option', { value: 'hold', selected: existing?.mode === 'hold' }, 'Hold (timed duration)')
    );

    const bodyweight = el('input', { type: 'checkbox', id: 'ex-bodyweight', style: 'width:auto;min-height:auto', checked: Boolean(existing?.isBodyweight) });
    const rest = el('input', {
      type: 'number', id: 'ex-rest', min: '0', step: '5', inputmode: 'numeric',
      value: existing?.restSec ? String(existing.restSec) : '',
      placeholder: `Default (${state.getState().settings.defaultRestSec || 90})`
    });

    return el('form', {
      method: 'dialog',
      onsubmit: (e) => {
        e.preventDefault();
        if (!name.value.trim()) { toast('Give the exercise a name.'); return; }
        const chosenCategory = category.value === CUSTOM ? customCategory.value : category.value;
        const aliasList = aliases.value.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean);
        ctx.close({
          name: name.value.trim(),
          aliases: aliasList,
          learnedAliases: (existing?.learnedAliases || []).filter((a) => aliasList.includes(a)),
          muscleGroup: existing?.muscleGroup || 'other',   // kept on the record; muscles below are what count
          category: (chosenCategory.trim() || 'strength').toLowerCase(),
          mode: mode.value,
          isBodyweight: bodyweight.checked,
          restSec: Number(rest.value) > 0 ? Math.round(Number(rest.value)) : null,   // blank: use the default
          ...picker.value()
        });
      }
    },
      el('h2', { id: titleId, text: existing ? 'Edit exercise' : 'Add exercise' }),
      el('div', { class: 'field' }, el('label', { for: 'ex-name', text: 'Name' }), name),
      el('div', { class: 'field' }, el('label', { for: 'ex-aliases', text: 'Aliases the voice parser should accept (comma separated)' }), aliases),
      learnedField,
      el('div', { class: 'field' }, el('label', { for: 'ex-category', text: 'Category' }), category),
      customCategoryField,
      picker.node,
      el('div', { class: 'field' },
        el('label', { for: 'ex-mode', text: 'How it’s logged' }), mode,
        el('p', { class: 'small muted', style: 'margin:4px 0 0', text: 'Reps covers strength and calisthenics (weight is optional). Hold covers yoga poses, pilates holds, and timed calisthenics like a plank.' })
      ),
      el('div', { class: 'field' },
        el('label', { for: 'ex-rest', text: 'Rest after a set (seconds)' }), rest,
        el('p', { class: 'small muted', style: 'margin:4px 0 0', text: 'Leave blank to use your default rest time.' })
      ),
      el('div', { class: 'field row' }, bodyweight, el('label', { for: 'ex-bodyweight', style: 'margin:0', text: 'Bodyweight exercise (a lone number means reps, in reps mode)' })),
      el('div', { class: 'sheet-actions' },
        el('button', { class: 'btn', type: 'button', onclick: () => ctx.close(null) }, 'Cancel'),
        el('button', { class: 'btn btn-primary', type: 'submit' }, 'Save')
      )
    );
  }, { labelledBy: titleId });
}

const setCount = (id) => state.getState().allSets.filter((x) => x.exerciseId === id).length;

function rowText(ex, count) {
  return el('div', { class: 'grow' },
    el('p', { style: 'margin:0;font-weight:600' },
      ex.name,
      ex.mode === 'hold' ? el('span', { class: 'small muted', text: ' · hold' }) : null,
      ex.isBodyweight ? el('span', { class: 'small muted', text: ' · bodyweight' }) : null
    ),
    el('p', { class: 'small muted', style: 'margin:0', text: `${isUnassigned(ex) ? 'Unassigned' : (ex.primaryMuscles.length ? ex.primaryMuscles : ex.secondaryMuscles).map((m) => MUSCLE_LABELS[m]).join(', ')} · ${count} logged${(ex.aliases || []).length ? ` · ${ex.aliases.join(', ')}` : ''}` })
  );
}

/** Pick which exercise to merge `ex` into. */
function mergeSheet(ex) {
  const titleId = 'confirm-sheet-title';
  return openSheet('confirm-sheet', (ctx) => {
    const target = el('select', { id: 'merge-target' },
      el('option', { value: '' }, 'Choose…'),
      ...state.activeExercises().filter((x) => x.id !== ex.id).map((x) => el('option', { value: x.id }, x.name)));
    return el('form', { method: 'dialog', onsubmit: (e) => { e.preventDefault(); if (!target.value) { toast('Choose an exercise to merge into.'); return; } ctx.close(target.value); } },
      el('h2', { id: titleId, text: `Merge ${ex.name} into…` }),
      el('p', { class: 'small muted', text: `Its ${setCount(ex.id)} logged sets move across, and “${ex.name}” becomes a name the voice parser hears as the exercise you choose.` }),
      el('div', { class: 'field' }, el('label', { for: 'merge-target', text: 'Exercise' }), target),
      el('div', { class: 'sheet-actions' },
        el('button', { class: 'btn', type: 'button', onclick: () => ctx.close(null) }, 'Cancel'),
        el('button', { class: 'btn btn-primary', type: 'submit', id: 'merge-confirm' }, 'Merge')));
  }, { labelledBy: titleId });
}

export async function mergeFlow(ex) {
  const targetId = await mergeSheet(ex);
  if (!targetId) return;
  const snapshot = await state.mergeExercise(ex.id, targetId);
  const target = state.exerciseById(targetId);
  undoToast(`Merged into ${target.name}: ${snapshot.sets.length} set${snapshot.sets.length === 1 ? '' : 's'} moved.`, () => state.undoMerge(snapshot));
}

/** What to do with an exercise that has history: merge, archive, or delete it
 *  with its sets (which asks a second time). One with no sets just goes. */
function deleteOptionsSheet(ex, count) {
  const titleId = 'confirm-sheet-title';
  return openSheet('confirm-sheet', (ctx) => el('div', { class: 'stack' },
    el('h2', { id: titleId, text: `Remove ${ex.name}?` }),
    el('p', { class: 'small muted', text: `It has ${count} logged set${count === 1 ? '' : 's'}.` }),
    el('button', { class: 'btn btn-block', type: 'button', id: 'remove-merge', onclick: () => ctx.close('merge') }, icon('merge'), ' Merge into another exercise…'),
    el('button', { class: 'btn btn-block', type: 'button', id: 'remove-archive', onclick: () => ctx.close('archive') }, icon('archive'), ' Archive — hide it, keep its history'),
    el('button', { class: 'btn btn-danger btn-block', type: 'button', id: 'remove-delete', onclick: () => ctx.close('delete') }, icon('trash'), ` Delete it and its ${count} set${count === 1 ? '' : 's'}`),
    el('button', { class: 'btn btn-block', type: 'button', 'data-autofocus': '', onclick: () => ctx.close(null) }, 'Cancel')
  ), { labelledBy: titleId });
}

async function deleteWithUndo(exercises) {
  const snapshots = [];
  for (const ex of exercises) snapshots.push(await state.removeExercise(ex.id));
  const sets = snapshots.reduce((n, x) => n + x.sets.length, 0);
  const what = exercises.length === 1 ? exercises[0].name : `${exercises.length} exercises`;
  undoToast(`Deleted ${what}${sets ? ` and ${sets} set${sets === 1 ? '' : 's'}` : ''}.`, () => state.restoreExercises(snapshots));
}

export async function deleteFlow(ex) {
  const count = setCount(ex.id);
  if (!count) { await deleteWithUndo([ex]); return; }
  const choice = await deleteOptionsSheet(ex, count);
  if (choice === 'merge') await mergeFlow(ex);
  else if (choice === 'archive') {
    await state.setArchived([ex.id], true);
    undoToast(`Archived ${ex.name}. Its history is kept.`, () => state.setArchived([ex.id], false));
  } else if (choice === 'delete') {
    const sure = await confirmSheet({
      title: `Delete ${count} set${count === 1 ? '' : 's'} too?`,
      message: `${ex.name} and every set logged against it go. You can undo for a few seconds afterwards.`,
      confirmLabel: 'Delete them',
      danger: true
    });
    if (sure) await deleteWithUndo([ex]);
  }
}

function exerciseRow(ex, rerender) {
  const count = setCount(ex.id);
  if (selecting) {
    return el('li', {},
      el('label', { class: 'toggle-row grow', for: `select-${ex.id}` },
        el('input', {
          type: 'checkbox', id: `select-${ex.id}`, checked: selecting.has(ex.id),
          onchange: (e) => { if (e.target.checked) selecting.add(ex.id); else selecting.delete(ex.id); updateBulkBar(); }
        }),
        exerciseIcon(ex, { size: 40 }),
        rowText(ex, count)));
  }
  return el('li', {},
    exerciseIcon(ex, { size: 40 }),
    rowText(ex, count),
    el('button', {
      class: 'btn btn-sm', type: 'button', 'aria-label': `Edit ${ex.name}`,
      onclick: async () => {
        const input = await exerciseSheet(ex);
        if (!input) return;
        await state.updateExercise({ ...ex, ...input });
        toast('Exercise updated.');
        rerender();
      }
    }, 'Edit'),
    el('button', { class: 'btn btn-sm btn-ghost', type: 'button', 'aria-label': `Delete ${ex.name}`, onclick: () => deleteFlow(ex) }, icon('trash'))
  );
}

function updateBulkBar() {
  const n = selecting ? selecting.size : 0;
  for (const id of ['bulk-archive', 'bulk-delete']) {
    const b = document.getElementById(id);
    if (b) { b.disabled = !n; b.textContent = `${id === 'bulk-archive' ? 'Archive' : 'Delete'} (${n})`; }
  }
}

function bulkBar(rerender) {
  const chosen = () => [...selecting].map((id) => state.exerciseById(id)).filter(Boolean);
  const done = () => { selecting = null; rerender(); };
  return el('div', { class: 'card row bulk-bar', id: 'bulk-bar', role: 'region', 'aria-label': 'Selected exercises' },
    el('button', {
      class: 'btn grow', type: 'button', id: 'bulk-archive', disabled: true,
      onclick: async () => {
        const list = chosen();
        await state.setArchived(list.map((x) => x.id), true);
        done();
        undoToast(`Archived ${list.length} exercise${list.length === 1 ? '' : 's'}. Their history is kept.`, () => state.setArchived(list.map((x) => x.id), false));
      }
    }, 'Archive (0)'),
    el('button', {
      class: 'btn btn-danger grow', type: 'button', id: 'bulk-delete', disabled: true,
      onclick: async () => {
        const list = chosen();
        const sets = list.reduce((n, x) => n + setCount(x.id), 0);
        if (sets) {
          const sure = await confirmSheet({
            title: `Delete ${list.length} exercise${list.length === 1 ? '' : 's'} and ${sets} set${sets === 1 ? '' : 's'}?`,
            message: 'Every set logged against them goes too. You can undo for a few seconds afterwards. To keep the history, archive them instead.',
            confirmLabel: 'Delete them',
            danger: true
          });
          if (!sure) return;
        }
        done();
        await deleteWithUndo(list);
      }
    }, 'Delete (0)'),
    el('button', { class: 'btn', type: 'button', id: 'bulk-done', onclick: done }, 'Done'));
}

/** Recently created from a spoken name: likely mishearings, so easy to merge or remove. */
function voiceReview(s, rerender) {
  const since = Date.now() - VOICE_REVIEW_DAYS * 86400000;
  const recent = s.exercises.filter((ex) => ex.createdBy === 'voice' && !ex.archived && (ex.createdAt || 0) >= since);
  if (!recent.length) return null;
  return el('div', { class: 'card stack', id: 'voice-review' },
    el('h3', { text: 'Created by voice — review' }),
    el('p', { class: 'small muted', style: 'margin:0', text: 'Made from a spoken name in the last two weeks. If one was misheard, merge it into the right exercise.' }),
    el('ul', { class: 'list' }, ...recent.map((ex) => el('li', {},
      exerciseIcon(ex, { size: 40 }),
      el('div', { class: 'grow' }, el('p', { style: 'margin:0;font-weight:600', text: ex.name }), el('p', { class: 'small muted', style: 'margin:0', text: `${setCount(ex.id)} logged` })),
      el('button', { class: 'btn btn-sm', type: 'button', 'aria-label': `Merge ${ex.name} into another exercise`, onclick: () => mergeFlow(ex) }, icon('merge'), ' Merge'),
      el('button', { class: 'btn btn-sm btn-ghost', type: 'button', 'aria-label': `Delete ${ex.name}`, onclick: () => deleteFlow(ex) }, icon('trash'))))));
}

function archivedSection(s, rerender) {
  const archived = s.exercises.filter((ex) => ex.archived);
  if (!archived.length) return null;
  return el('div', { class: 'card' }, disclosure({
    id: 'exercises-archived',
    summary: `Archived (${archived.length})`,
    expanded: state.isPanelExpanded('exercises', '__archived', false),
    onToggle: async (next) => { await state.setPanelExpanded('exercises', '__archived', next); rerender(); },
    content: el('ul', { class: 'list' }, ...archived.map((ex) => el('li', {},
      exerciseIcon(ex, { size: 40 }),
      rowText(ex, setCount(ex.id)),
      el('button', {
        class: 'btn btn-sm', type: 'button', 'aria-label': `Restore ${ex.name}`,
        onclick: async () => { await state.setArchived([ex.id], false); toast(`${ex.name} is back.`); }
      }, icon('restore'), ' Restore'))))
  }));
}

/** Canonical categories first (in CATEGORIES order), then any custom ones alphabetically. */
function orderedCategories(rows) {
  const present = new Set(rows.map((r) => r.category || 'strength'));
  const known = CATEGORIES.filter((c) => present.has(c));
  const extra = [...present].filter((c) => !CATEGORIES.includes(c)).sort();
  return [...known, ...extra];
}

/* ---------- plans ---------- */

/** Create / edit a plan: a name and an ordered list of exercises with targets.
 *  The target fields follow the chosen exercise's mode, as the set sheet does. */
export function planSheet(existing = null, { preselect = null } = {}) {
  const titleId = 'confirm-sheet-title';
  const exercises = state.getState().exercises;
  return openSheet('confirm-sheet', (ctx) => {
    const name = el('input', { type: 'text', id: 'plan-name', value: existing?.name || '', required: true, 'data-autofocus': '' });
    let items = (existing?.items || []).map((i) => ({ ...i }));
    if (!items.length) items.push(blankItem(preselect || exercises[0]?.id));
    const wrap = el('div', { class: 'stack' });

    function blankItem(exerciseId) {
      return { exerciseId, targetSets: 3, targetReps: 8, targetWeight: null, unit: state.getState().settings.unit, targetHoldSec: null, note: '' };
    }
    const isHold = (id) => state.exerciseById(id)?.mode === 'hold';

    const renderItems = () => {
      clear(wrap);
      items.forEach((item, i) => {
        const num = (key, attrs = {}) => el('input', {
          type: 'number', min: '0', inputmode: 'decimal', id: `plan-${key}-${i}`,
          value: item[key] == null ? '' : String(item[key]), ...attrs,
          oninput: (e) => { item[key] = e.target.value === '' ? null : Number(e.target.value); }
        });
        const exSelect = el('select', {
          id: `plan-ex-${i}`,
          onchange: (e) => { item.exerciseId = e.target.value; if (isHold(item.exerciseId)) item.targetHoldSec = item.targetHoldSec ?? 30; renderItems(); }
        }, ...exercises.filter((ex) => !ex.archived || ex.id === item.exerciseId).map((ex) => el('option', { value: ex.id, selected: ex.id === item.exerciseId }, ex.name)));
        const move = (dir) => { const j = i + dir; if (j < 0 || j >= items.length) return; [items[i], items[j]] = [items[j], items[i]]; renderItems(); };
        const label = state.exerciseById(item.exerciseId)?.name || `item ${i + 1}`;
        wrap.append(el('div', { class: 'card stack plan-item' },
          el('div', { class: 'field' }, el('label', { for: `plan-ex-${i}`, text: `Exercise ${i + 1}` }), exSelect),
          el('div', { class: 'field-row' },
            el('div', {}, el('label', { for: `plan-targetSets-${i}`, text: 'Sets' }), num('targetSets', { min: '1', step: '1' })),
            ...(isHold(item.exerciseId)
              ? [el('div', {}, el('label', { for: `plan-targetHoldSec-${i}`, text: 'Hold (seconds)' }), num('targetHoldSec', { step: '5' }))]
              : [
                el('div', {}, el('label', { for: `plan-targetReps-${i}`, text: 'Reps' }), num('targetReps', { step: '1' })),
                el('div', {}, el('label', { for: `plan-targetWeight-${i}`, text: `Weight (${item.unit || 'kg'})` }), num('targetWeight', { step: '0.5' }))
              ])
          ),
          el('div', { class: 'field' }, el('label', { for: `plan-note-${i}`, text: 'Note (optional)' }),
            el('input', { type: 'text', id: `plan-note-${i}`, value: item.note || '', oninput: (e) => { item.note = e.target.value; } })),
          el('div', { class: 'row' },
            el('button', { class: 'btn btn-sm', type: 'button', 'aria-label': `Move ${label} up`, disabled: i === 0, onclick: () => move(-1) }, '↑'),
            el('button', { class: 'btn btn-sm', type: 'button', 'aria-label': `Move ${label} down`, disabled: i === items.length - 1, onclick: () => move(1) }, '↓'),
            el('button', { class: 'btn btn-sm btn-ghost', type: 'button', 'aria-label': `Remove ${label} from the plan`, onclick: () => { items.splice(i, 1); renderItems(); } }, 'Remove')
          )
        ));
      });
    };
    renderItems();

    return el('form', {
      method: 'dialog',
      onsubmit: (e) => {
        e.preventDefault();
        if (!name.value.trim()) { toast('Give the plan a name.'); return; }
        if (!items.length) { toast('Add at least one exercise.'); return; }
        // Keep only the fields that fit each exercise's mode.
        ctx.close({
          name: name.value.trim(),
          items: items.map((i) => ({
            ...i,
            targetSets: Math.max(1, Math.round(Number(i.targetSets) || 1)),
            ...(isHold(i.exerciseId) ? { targetReps: null, targetWeight: null } : { targetHoldSec: null })
          }))
        });
      }
    },
      el('h2', { id: titleId, text: existing ? 'Edit plan' : 'New plan' }),
      el('div', { class: 'field' }, el('label', { for: 'plan-name', text: 'Plan name' }), name),
      wrap,
      el('button', { class: 'btn btn-sm', type: 'button', id: 'plan-add-item', onclick: () => { items.push(blankItem(items.at(-1)?.exerciseId || exercises[0]?.id)); renderItems(); } }, '+ Add exercise to plan'),
      el('div', { class: 'sheet-actions' },
        el('button', { class: 'btn', type: 'button', onclick: () => ctx.close(null) }, 'Cancel'),
        el('button', { class: 'btn btn-primary', type: 'submit' }, 'Save plan')
      )
    );
  }, { labelledBy: titleId });
}

function plansSection(rerender) {
  const { plans } = state.getState();
  const rows = plans.map((plan, i) => el('li', {},
    el('div', { class: 'grow' },
      el('strong', { text: plan.name }),
      el('p', { class: 'small muted', style: 'margin:0', text: plan.items.map((it) => `${state.exerciseById(it.exerciseId)?.name || '?'} ${describeTarget(it)}`).join(' · ') || 'No exercises yet' })
    ),
    el('button', { class: 'btn btn-sm', type: 'button', 'aria-label': `Move plan ${plan.name} up`, disabled: i === 0, onclick: () => state.movePlan(plan.id, -1) }, '↑'),
    el('button', { class: 'btn btn-sm', type: 'button', 'aria-label': `Move plan ${plan.name} down`, disabled: i === plans.length - 1, onclick: () => state.movePlan(plan.id, 1) }, '↓'),
    el('button', {
      class: 'btn btn-sm', type: 'button', 'aria-label': `Edit plan ${plan.name}`,
      onclick: async () => { const next = await planSheet(plan); if (next) { await state.savePlan({ ...plan, ...next }); toast(`Saved ${next.name}.`); } }
    }, 'Edit'),
    el('button', {
      class: 'btn btn-sm btn-ghost', type: 'button', 'aria-label': `Delete plan ${plan.name}`,
      onclick: async () => {
        const yes = await confirmSheet({ title: 'Delete plan?', message: `“${plan.name}” will be removed. Sessions already logged from it are kept.`, confirmLabel: 'Delete', danger: true });
        if (yes) { await state.deletePlan(plan.id); toast('Plan deleted.'); }
      }
    }, '✕')
  ));
  return disclosure({
    id: 'exercises-plans',
    summary: `Plans (${plans.length})`,
    expanded: state.isPanelExpanded('exercises', '__plans'),
    onToggle: async (next) => { await state.setPanelExpanded('exercises', '__plans', next); rerender(); },
    content: el('div', { class: 'stack' },
      plans.length ? el('ul', { class: 'list', id: 'plan-list' }, ...rows) : emptyState({ iconName: 'diary', text: 'No plans yet. Build one, or save a finished session as a plan from the Diary.' }),
      el('button', {
        class: 'btn btn-block', type: 'button', id: 'new-plan',
        onclick: async () => { const next = await planSheet(null); if (next) { await state.savePlan(next); toast(`Saved ${next.name}.`); } }
      }, '+ New plan')
    )
  });
}

export function render(container) {
  containerRef = container || containerRef;
  if (!containerRef) return;
  const s = state.getState();
  const rerender = () => render(containerRef);

  clear(containerRef);
  containerRef.append(el('h2', { class: 'visually-hidden', text: 'Exercises' }));

  const search = el('input', {
    type: 'search', id: 'ex-search', value: filter, placeholder: 'Search exercises',
    oninput: (e) => {
      filter = e.target.value;
      const list = document.getElementById('exercise-list');
      if (list) renderList(list);
    }
  });

  containerRef.append(el('div', { class: 'card stack' },
    el('div', { class: 'field' }, el('label', { for: 'ex-search', text: 'Search' }), search),
    el('button', {
      class: 'btn btn-primary btn-block', type: 'button',
      onclick: async () => {
        const input = await exerciseSheet(null);
        if (!input) return;
        await state.addExercise({ ...input, isCustom: true });
        toast(`Added ${input.name}.`);
        rerender();
      }
    }, '+ Add exercise')
  ));

  const review = voiceReview(s, rerender);
  if (review) containerRef.append(review);

  containerRef.append(el('div', { class: 'card' }, plansSection(rerender)));

  containerRef.append(el('div', { class: 'row', style: 'justify-content:flex-end' },
    el('button', {
      class: 'btn', type: 'button', id: 'ex-select', 'aria-pressed': selecting ? 'true' : 'false',
      onclick: () => { selecting = selecting ? null : new Set(); rerender(); }
    }, icon('select'), selecting ? ' Selecting…' : ' Select')));
  if (selecting) containerRef.append(bulkBar(rerender));

  const listCard = el('div', { class: 'card' });
  const list = el('div', { id: 'exercise-list' });
  listCard.append(list);
  containerRef.append(listCard);

  function renderList(node) {
    clear(node);
    const needle = filter.trim().toLowerCase();
    const rows = s.exercises.filter((ex) => !ex.archived).filter((ex) =>
      !needle || ex.name.toLowerCase().includes(needle) || (ex.aliases || []).some((a) => a.includes(needle)));

    if (!rows.length) {
      node.append(emptyState({ iconName: 'exercises', text: 'No exercises match that search.' }));
      return;
    }

    for (const cat of orderedCategories(rows)) {
      const catRows = rows.filter((r) => (r.category || 'strength') === cat);
      const expanded = state.isPanelExpanded('exercises', cat);
      node.append(disclosure({
        id: `exercises-cat-${cat}`,
        summary: `${titleCase(cat)} (${catRows.length})`,
        expanded,
        onToggle: async (next) => { await state.setPanelExpanded('exercises', cat, next); rerender(); },
        content: el('ul', { class: 'list' }, ...catRows.map((ex) => exerciseRow(ex, rerender)))
      }));
    }
  }

  renderList(list);
  const archived = archivedSection(s, rerender);
  if (archived) containerRef.append(archived);
  updateBulkBar();
}
