/* App shell: boots state, wires the tab router, registers the service worker. */

import * as state from './state.js';
import * as store from './store.js';
import * as backdrop from './backdrop.js';
import { muscleMapDiagnostics } from './views/muscle-map.js';
import * as wake from './wake.js';
import { toast } from './ui.js';
import { celebrate } from './celebrate.js';
import * as todayView from './views/today.js';
import * as diaryView from './views/diary.js';
import * as progressView from './views/progress.js';
import * as exercisesView from './views/exercises.js';
import * as settingsView from './views/settings.js';

const VIEWS = {
  today: { module: todayView, section: 'view-today', tab: 'tab-today' },
  diary: { module: diaryView, section: 'view-diary', tab: 'tab-diary' },
  progress: { module: progressView, section: 'view-progress', tab: 'tab-progress' },
  exercises: { module: exercisesView, section: 'view-exercises', tab: 'tab-exercises' },
  settings: { module: settingsView, section: 'view-settings', tab: 'tab-settings' }
};

const ORDER = Object.keys(VIEWS);
let active = 'today';

// Read-only diagnostics hook for tests and scripts/measure-skins.mjs. Assigned
// at module scope rather than inside boot() so it exists even if the database
// fails to open — otherwise a diagnostic tool races the thing it inspects.
window.__backdrop = backdrop;
window.__muscleMap = muscleMapDiagnostics;

async function renderActive() {
  const entry = VIEWS[active];
  if (!entry) return;
  entry.module.render(document.getElementById(entry.section));
}

async function activate(name, { focus = false } = {}) {
  if (!VIEWS[name]) name = 'today';
  active = name;

  for (const [key, entry] of Object.entries(VIEWS)) {
    const isActive = key === name;
    const section = document.getElementById(entry.section);
    const tab = document.getElementById(entry.tab);
    if (section) section.hidden = !isActive;
    if (tab) {
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
      tab.tabIndex = isActive ? 0 : -1;
      if (isActive && focus) tab.focus();
    }
  }

  if (location.hash.slice(1) !== name) history.replaceState(null, '', `#${name}`);
  await renderActive();
}

function wireTabs() {
  const tabs = [...document.querySelectorAll('.tab')];
  for (const tab of tabs) {
    tab.addEventListener('click', () => activate(tab.dataset.view));
    tab.addEventListener('keydown', (event) => {
      const index = ORDER.indexOf(tab.dataset.view);
      let next = null;
      if (event.key === 'ArrowRight') next = ORDER[(index + 1) % ORDER.length];
      else if (event.key === 'ArrowLeft') next = ORDER[(index - 1 + ORDER.length) % ORDER.length];
      else if (event.key === 'Home') next = ORDER[0];
      else if (event.key === 'End') next = ORDER.at(-1);
      if (!next) return;
      event.preventDefault();
      activate(next, { focus: true });
    });
  }
}

function wireStatus() {
  const status = document.getElementById('app-status');
  const paint = () => {
    if (!status) return;
    status.textContent = navigator.onLine ? 'Offline ready' : 'Offline — everything still works';
  };
  addEventListener('online', paint);
  addEventListener('offline', paint);
  paint();
}

/** `?theme=<id>` previews a scheme without changing the saved setting — used by
 * scripts/run-lighthouse.mjs and scripts/measure-skins.mjs to exercise each one.
 * `?static=1` forces the reduced-effects path so the static render can be
 * verified without needing to fake a media query. */
function wireTheme() {
  const params = new URLSearchParams(location.search);
  const settings = state.getState().settings;

  backdrop.mount(document.getElementById('backdrop'), document.getElementById('backdrop-gl'));
  // Forge plates: remember the level whose plates were last seen settle, so a
  // level gained between visits goes on in front of the user next time.
  backdrop.setPlatesMemory(settings.forgePlatesSeenLevel ?? null, (level) => {
    state.rememberSetting({ forgePlatesSeenLevel: level }).catch(() => {});
  });
  backdrop.setReduceEffects(Boolean(settings.reduceBackgroundEffects) || params.get('static') === '1');

  const override = params.get('theme');
  const themes = new Set(settingsView.THEMES.map(([id]) => id));
  settingsView.applyTheme(themes.has(override) ? override : settings.theme);
  pushActivity();
}

/** Feed the consistency-driven values to the backdrop. Cheap, and only the
 * glass skins read them. Three independent signals: `glow` drives continuous
 * warmth/brightness, `streakLevel`/`streakFraction` drive the rolling-window
 * progression graphics (pyramid tiers, barbell clarity, Mandelbrot detail), and
 * `monthPercent` drives the month-to-date layer (Kemet halo, Forge white-hot
 * bars). They are layered, never combined — see CLAUDE.md. */
/** A new Kemet tier or Forge plate: celebrated once, when the level rises past
 *  the last one seen. The first reading only records the level, and a drop just
 *  records the lower one. The announcement never says a number. */
const LEVEL_SKINS = { kemet: 'A new tier is lit.', forge: 'A new plate is on the bar.' };
function celebrateLevelUp(level) {
  const settings = state.getState().settings;
  const seen = settings.celebratedLevel;
  if (seen === level) return;
  state.rememberSetting({ celebratedLevel: level }).catch(() => {});
  const line = LEVEL_SKINS[document.documentElement.dataset.theme];
  if (seen == null || level <= seen || !line) return;
  celebrate('level', line, { enabled: settings.celebrations !== false, haptics: settings.haptics !== false });
}

function pushActivity() {
  const { glow, frostHint, streakLevel, streakFraction, monthPercent } = state.activityVisual();
  backdrop.setActivity({ glow, frostHint, streakLevel, streakFraction, monthPercent });
  celebrateLevelUp(streakLevel);
  const data = state.skinData();
  backdrop.setSkinData(data);
  // The Constellation's lines are kept at the highest level ever reached, so a
  // later drop dims them instead of deleting them. Bookkeeping only: no re-render.
  if (data.constellation.peakLevel > (Number(state.getState().settings.constellationPeakLevel) || 0)) {
    state.rememberSetting({ constellationPeakLevel: data.constellation.peakLevel }).catch(() => {});
  }
  // The saved Fractal colours — applied on boot, after Reset colours in Settings
  // and after a JSON import. Not while the full-screen view is open: there the
  // user's live drag is the truth, saved when they leave.
  if (!backdrop.getDiagnostics().fullView) backdrop.setTint(state.getState().settings.fractalColour);
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!location.protocol.startsWith('http')) return;   // file:// has no SW
  try {
    await navigator.serviceWorker.register('sw.js', { scope: './' });
  } catch (error) {
    console.warn('Service worker registration failed — the app still runs, just without offline caching.', error);
  }
}

async function boot() {
  wireTabs();
  wireStatus();

  try {
    await state.init();
  } catch (error) {
    const main = document.getElementById('main');
    if (main) main.textContent = `RepTrack could not open its database: ${error.message}`;
    return;
  }

  wireTheme();
  // Everything lives on this device: ask the browser not to clear it under
  // storage pressure. Asked once there is something worth keeping; Chrome on
  // Android decides without a prompt (an installed app is granted).
  if (state.getState().allSessions.length) store.requestPersistence();
  todayView.startTicker();

  // Keep the screen on while a session is running (if the setting allows).
  const syncWake = () => { const s = state.getState(); wake.keepAwake(Boolean(s.session) && s.settings.keepScreenOn !== false); };
  syncWake();
  state.subscribe(() => { pushActivity(); renderActive(); syncWake(); });

  const initial = location.hash.slice(1);
  await activate(VIEWS[initial] ? initial : 'today');

  addEventListener('hashchange', () => {
    const name = location.hash.slice(1);
    if (VIEWS[name] && name !== active) activate(name);
  });

  await registerServiceWorker();
}

boot().catch((error) => {
  console.error(error);
  toast('Something went wrong starting RepTrack.');
});
