/* Settings — units, rest timer, theme, and the backup path (there is no cloud). */

import { FIGURE_STYLES, FIGURE_STYLE_LABELS, normaliseFigureStyle } from '../figure-style.js';
import * as state from '../state.js';
import * as store from '../store.js';
import * as backdrop from '../backdrop.js';
import { isGlassSkin } from '../backdrop.js';
import { el, clear, toast, confirmSheet, disclosure } from '../ui.js';

let containerRef = null;
let storageInfo = null;

function bytesToMB(bytes) {
  return Math.round((bytes / (1024 * 1024)) * 100) / 100;
}

/** Whether the browser has promised not to clear RepTrack's data under
 *  storage pressure. Everything lives on this device, so this matters. */
async function showPersistence() {
  const kept = await store.isPersisted();
  const line = document.getElementById('persist-line');
  const ask = document.getElementById('persist-request');
  if (!line) return;
  line.textContent = kept === true
    ? 'Protected: this browser will keep your data even when the device is low on space.'
    : kept === false
      ? 'Not yet protected: if the device runs very low on space, the browser may clear site data. Exporting backups keeps you safe either way.'
      : 'This browser does not say whether it will keep your data. Exporting backups keeps you safe.';
  if (ask) ask.hidden = kept !== false;
}

function lastBackupText(at) {
  if (!at) return 'Never backed up';
  return `Last backup: ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

export async function doExport() {
  const data = await store.exportAll();
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: `reptrack-backup-${store.todayISO()}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Exported ${data.sessions.length} sessions and ${data.sets.length} sets.`);
  await state.updateSettings({ lastExportAt: Date.now() });
}

async function doImport(file, mode) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const { ok, errors } = store.validateBackup(data);
    if (!ok) { toast(errors[0]); return; }
    const counts = await store.importAll(data, { mode });
    await state.reloadAll();
    toast(`Imported ${counts.sessions} sessions, ${counts.sets} sets, ${counts.exercises} exercises.`);
    render(containerRef);
  } catch (error) {
    toast(`Import failed: ${error.message}`);
  }
}

export const THEMES = [
  ['light', 'Light'],
  ['neon', 'High-Contrast Neon'],
  ['terminal', 'Terminal (frosted glass)'],
  ['fractal', 'Fractal (frosted glass)'],
  ['forge', 'Forge (frosted glass)'],
  ['kemet', 'Kemet (frosted glass)'],
  ['monolith', 'Monolith (frosted glass)'],
  ['constellation', 'Constellation (frosted glass)'],
  ['orrery', 'Orrery (frosted glass)']
];

const THEME_IDS = new Set(THEMES.map(([id]) => id));

/** Anything unrecognised — including an old saved 'auto'/'dark' from before the
 *  picker changed — falls back to light rather than leaving a broken theme. */
export function normaliseTheme(theme) {
  return THEME_IDS.has(theme) ? theme : 'light';
}

/** Sets the palette, and flags whether panels should use the glass treatment.
 *  `data-glass` is what css/styles.css keys the frosted panels and the backdrop
 *  canvas off, so the two never disagree about which mode we are in. */
export function applyTheme(theme) {
  const resolved = normaliseTheme(theme);
  const root = document.documentElement;
  root.setAttribute('data-theme', resolved);
  if (isGlassSkin(resolved)) root.setAttribute('data-glass', '1');
  else root.removeAttribute('data-glass');
  backdrop.setSkin(isGlassSkin(resolved) ? resolved : null);
}

/** A checkbox with its label as one 48px row: the whole row is the target. */
function toggleRow(id, label, checked, onChange) {
  return el('label', { class: 'toggle-row', for: id },
    el('input', { type: 'checkbox', id, checked, onchange: (e) => onChange(e.target.checked) }),
    el('span', { text: label }));
}

/** The five sections. Appearance starts open; the rest remember their own
 *  state through the same panel store as every other disclosure. */
export const SECTIONS = [
  ['appearance', 'Appearance', true],
  ['logging', 'Logging', false],
  ['effects', 'Effects and rewards', false],
  ['data', 'Data and privacy', false],
  ['security', 'Security', false]
];

export function render(container) {
  containerRef = container || containerRef;
  if (!containerRef) return;
  const s = state.getState();

  clear(containerRef);
  containerRef.append(el('h2', { class: 'visually-hidden', text: 'Settings' }));
  const save = (patch, message) => async () => { await state.updateSettings(patch); if (message) toast(message); };

  /* --- Appearance --- */
  const currentTheme = normaliseTheme(s.settings.theme);
  const themeSelect = el('select', {
    id: 'set-theme',
    onchange: async (e) => { await state.updateSettings({ theme: e.target.value }); applyTheme(e.target.value); render(containerRef); }
  }, ...THEMES.map(([value, label]) => el('option', { value, selected: currentTheme === value }, label)));

  const figureSelect = el('select', {
    id: 'set-body-figure',
    onchange: async (e) => { await state.updateSettings({ bodyFigure: e.target.value }); toast('Body map figure changed.'); }
  }, ...[['neutral', 'Neutral'], ['male', 'Male'], ['female', 'Female']]
    .map(([value, label]) => el('option', { value, selected: (s.settings.bodyFigure || 'neutral') === value }, label)));

  const styleSelect = el('select', {
    id: 'set-figure-style',
    onchange: async (e) => { await state.updateSettings({ figureStyle: e.target.value }); toast('Muscle map style changed.'); }
  }, ...FIGURE_STYLES.map((value) => el('option', { value, selected: normaliseFigureStyle(s.settings.figureStyle) === value }, FIGURE_STYLE_LABELS[value])));

  const appearance = [
    el('div', { class: 'field' },
      el('label', { for: 'set-theme', text: 'Theme' }), themeSelect,
      isGlassSkin(currentTheme)
        ? el('p', { class: 'small muted', style: 'margin:4px 0 0', text: 'Frosted glass over a slow background animation. It pauses when the app is in the background and while the mic is listening.' })
        : null),
    el('div', { class: 'field' }, el('label', { for: 'set-body-figure', text: 'Body map figure' }), figureSelect),
    el('div', { class: 'field' }, el('label', { for: 'set-figure-style', text: 'Muscle map style' }), styleSelect,
      el('p', { class: 'small muted', style: 'margin:4px 0 0', text: 'Ink is a pen-and-chalk drawing on parchment; Marble is a stone figure on a plinth. Either works with any theme.' })),
    toggleRow('set-reduce-effects', 'Reduce background effects — keep the colours, hold the animation still', Boolean(s.settings.reduceBackgroundEffects), async (on) => {
      await state.updateSettings({ reduceBackgroundEffects: on });
      backdrop.setReduceEffects(on);
      toast(on ? 'Background animation off.' : 'Background animation on.');
    }),
    el('p', { class: 'small muted', style: 'margin:0', text: 'Also applied automatically if your device asks for reduced motion.' }),
    el('button', {
      class: 'btn', id: 'set-reset-fractal-colours', type: 'button',
      onclick: save({ fractalColour: { hue: 0, warmth: 0 } }, 'Fractal colours reset.')
    }, 'Reset Fractal colours'),
    el('p', { class: 'small muted', style: 'margin:0', text: 'In the Fractal theme’s full-screen view, dragging changes its colours. This puts them back to the theme’s own.' })
  ];

  /* --- Logging --- */
  const unitSelect = el('select', {
    id: 'set-unit',
    onchange: async (e) => { await state.updateSettings({ unit: e.target.value }); toast(`Default unit is now ${e.target.value}.`); }
  },
    el('option', { value: 'kg', selected: s.settings.unit === 'kg' }, 'Kilograms (kg)'),
    el('option', { value: 'lb', selected: s.settings.unit === 'lb' }, 'Pounds (lb)'));
  const restInput = el('input', {
    type: 'number', id: 'set-rest', min: '0', max: '600', step: '15', value: String(s.settings.defaultRestSec),
    onchange: async (e) => { await state.updateSettings({ defaultRestSec: Number(e.target.value) || 0 }); toast('Rest timer updated.'); }
  });
  const logging = [
    el('div', { class: 'field' }, el('label', { for: 'set-unit', text: 'Default unit' }), unitSelect),
    el('div', { class: 'field' }, el('label', { for: 'set-rest', text: 'Rest timer (seconds)' }), restInput),
    toggleRow('set-vibrate-rest', 'Vibrate when rest ends', s.settings.vibrateOnRest !== false, (on) => state.updateSettings({ vibrateOnRest: on })),
    toggleRow('set-haptics', 'A short buzz when a set is saved', s.settings.haptics !== false, (on) => state.updateSettings({ haptics: on })),
    toggleRow('set-keep-screen-on', 'Keep screen on during a session', s.settings.keepScreenOn !== false, (on) => state.updateSettings({ keepScreenOn: on })),
    toggleRow('set-one-more-rep', 'Suggest one more rep when I match my best', s.settings.oneMoreRep !== false, (on) => state.updateSettings({ oneMoreRep: on }))
  ];

  /* --- Effects and rewards --- */
  const goalInput = el('input', {
    type: 'number', id: 'set-weekly-goal', min: '1', max: '7', step: '1', value: String(s.settings.weeklyGoalDays ?? 3),
    onchange: async (e) => { await state.updateSettings({ weeklyGoalDays: Math.min(7, Math.max(1, Math.round(Number(e.target.value) || 3))) }); toast('Weekly goal updated.'); }
  });
  const effects = [
    toggleRow('set-celebrations', 'Celebrate personal records, new levels, finished sessions and weekly goals', s.settings.celebrations !== false, (on) => state.updateSettings({ celebrations: on })),
    el('div', { class: 'field' }, el('label', { for: 'set-weekly-goal', text: 'Weekly goal (training days)' }), goalInput),
    toggleRow('set-pause-activity', 'Pause activity effects', Boolean(s.settings.pauseActivityEffects), async (on) => {
      // Stamp the pause date so the visuals freeze exactly where they are;
      // clearing it resumes from the real clock. Training history is untouched.
      await state.updateSettings({ pauseActivityEffects: on, activityPausedAt: on ? store.todayISO() : null });
      toast(on ? 'Activity effects paused.' : 'Activity effects resumed.');
      render(containerRef);
    }),
    el('p', { class: 'small muted', style: 'margin:0', text: 'Holds the animated skins where they are — for illness, injury, holidays, or a planned deload. It also quiets the one-more-rep suggestion. Your training history is kept exactly as it is.' })
  ];

  /* --- Data and privacy --- */
  const fileInput = el('input', {
    type: 'file', id: 'import-file', accept: 'application/json,.json',
    onchange: async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const replace = await confirmSheet({
        title: 'Replace or merge?',
        message: 'Replace wipes what is here and restores the backup. Merge keeps existing data and overwrites only matching entries.',
        confirmLabel: 'Replace',
        cancelLabel: 'Merge',
        danger: true
      });
      await doImport(file, replace ? 'replace' : 'merge');
      e.target.value = '';
    }
  });
  const data = [
    el('p', { class: 'small muted', text: 'Everything lives in this browser on this device. There is no account and nothing is uploaded, so an export is your only backup.' }),
    el('p', { class: 'small muted', id: 'last-backup', style: 'margin:0', text: lastBackupText(s.settings.lastExportAt) }),
    el('button', { class: 'btn btn-primary btn-block', id: 'export-json', type: 'button', onclick: doExport }, 'Export backup (JSON)'),
    el('div', { class: 'field' }, el('label', { for: 'import-file', text: 'Import a backup' }), fileInput),
    el('p', { class: 'small muted', id: 'storage-line', text: storageInfo
      ? `Using ${bytesToMB(storageInfo.usage)} MB of an available ${bytesToMB(storageInfo.quota)} MB.`
      : 'Checking…' }),
    el('p', { class: 'small muted', text: `${s.allSets.length} sets and ${s.exercises.length} exercises stored. Voice input runs one phrase at a time on a tap; only the text is kept, and no audio is ever captured or stored.` }),
    el('button', {
      class: 'btn btn-danger btn-block', type: 'button', id: 'wipe-all',
      onclick: async () => {
        const yes = await confirmSheet({
          title: 'Wipe all data?',
          message: 'Every session, set and custom exercise is deleted from this device. Export a backup first if you want to keep it.',
          confirmLabel: 'Wipe everything',
          danger: true
        });
        if (!yes) return;
        await store.wipeAll();
        await state.init();
        toast('All data wiped.');
        render(containerRef);
      }
    }, 'Wipe all data')
  ];

  /* --- Security --- */
  const security = [
    el('p', { class: 'small', id: 'persist-line', text: 'Checking whether this browser will keep your data…' }),
    el('button', {
      class: 'btn btn-block', id: 'persist-request', type: 'button', hidden: true,
      onclick: async () => { await store.requestPersistence(); showPersistence(); }
    }, 'Ask the browser to keep my data'),
    el('p', { class: 'small muted', text: 'RepTrack has no account and no server: nothing you log leaves this device unless you export it. Anyone who can open this browser can open your data, so use your phone’s own screen lock.' }),
    el('p', { class: 'small muted', text: 'RepTrack — voice-first, offline gym tracker. No framework, no build step, no network calls at runtime.' })
  ];

  const parts = { appearance, logging, effects, data, security };
  for (const [key, title, openByDefault] of SECTIONS) {
    containerRef.append(el('div', { class: 'card' }, disclosure({
      id: `settings-${key}`,
      summary: title,
      expanded: state.isPanelExpanded('settings', key, openByDefault),
      onToggle: async (next) => { await state.setPanelExpanded('settings', key, next); render(containerRef); },
      content: el('div', { class: 'stack' }, ...parts[key])
    })));
  }
  showPersistence();

  store.estimateUsage().then((info) => {
    storageInfo = info;
    const line = document.getElementById('storage-line');
    if (!line) return;
    line.textContent = info
      ? `Using ${bytesToMB(info.usage)} MB of an available ${bytesToMB(info.quota)} MB.`
      : 'Storage estimate is unavailable in this browser.';
  });
}
