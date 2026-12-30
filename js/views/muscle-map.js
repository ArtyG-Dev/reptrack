/* The muscle map on Progress: a rotatable 3D figure (js/mannequin*.js) in one
 * of two styles, Ink or Marble (js/figure-style.js), or the flat front/back
 * figures (js/bodymap.js) only where WebGL2 is unavailable, always beside a
 * ranked list of every muscle group so nothing depends on colour alone.
 * Reduced motion keeps the 3D figure as a static front view.
 *
 * Period (7 / 30 / 90 days) and counting mode (Sets / Weight) are settings;
 * switching them changes nothing that's stored. All counting is
 * muscles.muscleTotals(), the same numbers in every view.
 *
 * The 3D view draws on demand: on Progress nothing runs between frames,
 * except while Ink eases back to the front after a drag. The
 * full-screen view turns slowly by itself at up to 30 fps, pausing whenever
 * the page is hidden, and the drag goes through the shared orbit handler in
 * theme-engine.js, as Kemet and Forge do.
 */

import * as state from '../state.js';
import { el, clear } from '../ui.js';
import { MUSCLES, MUSCLE_LABELS } from '../exercises-seed.js';

/** Shown together in the ranked list, under one heading. */
const CHEST_GROUP = ['upper-chest', 'lower-chest'];
import { PERIODS, periodRange, muscleTotals, rankMuscles, heatLevelFor, definitionLevel, HEAT_THRESHOLDS } from '../muscles.js';
import { renderBody } from '../bodymap.js';
import { mannequinParts, cameraPose, rayThrough, pickMuscle, projectToNDC, partCentre } from '../mannequin.js';
import { normaliseFigureStyle, FIGURE_STYLES, FIGURE_STYLE_LABELS, frameTarget, stepFrameFade, restHeading, nearestFront, createReturn, stepReturn, volumeAmount, scribbleMarks } from '../figure-style.js';
import { createMannequinRenderer } from '../mannequin-gl.js';
import { createOrbit, orbitGrab, orbitDrag, orbitRelease, orbitSettle, ROTATION } from '../theme-engine.js';
import { formatWeight } from '../progression.js';
import { todayISO } from '../store.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const DEG = Math.PI / 180;
const LIMITS = Object.freeze({ yaw: null, pitch: 30 * DEG });   // turn freely, tilt at most ±30°
const FRAME_MS = 1000 / 30;
const AUTO_SPEED = ROTATION.minRadPerS;                        // the slowest speed any scene turns at
const TAP_SLOP_PX = 6;

const reducedMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false, addEventListener() {} };

/* One canvas and one WebGL context for the life of the page. The Progress
 * view is rebuilt on every state change, so the canvas is moved, never
 * recreated: a context per render would be dropped by the browser. */
const mm = {
  canvas: null,
  renderer: null,
  failed: false,
  host: null,                  // the canvas and Ink's margin marks, moved together
  orbit: createOrbit(),
  heading: 0,
  selected: -1,
  levels: new Array(MUSCLES.length).fill(0),
  volume: new Array(MUSCLES.length).fill(0),
  figure: 'neutral',
  style: null,                 // set by the first render; a change re-rests the heading
  fade: 1,                     // Ink's circle, square and ghost pose, as shown
  ret: null,                   // Ink's eased return to the front after a drag
  settleRaf: 0,
  settleLast: 0,
  colours: null,
  full: null,                  // the full-screen overlay while open
  raf: 0,
  lastFrame: 0,
  frames: 0,
  flatSide: 'front',
  onPick: () => {},
  rerender: () => {}
};

/** Ink's margin notes: invented marks, decoration only. */
function scribbles() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'mm-scribbles');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const blocks = [[11, { x0: 3, x1: 27, y0: 6, rows: 4, rowGap: 4 }], [23, { x0: 74, x1: 97, y0: 78, rows: 5, rowGap: 4 }], [37, { x0: 76, x1: 97, y0: 8, rows: 2, rowGap: 4 }]];
  for (const [seed, box] of blocks) {
    for (const d of scribbleMarks(seed, box)) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
  }
  return svg;
}

function wants3D() {
  if (mm.failed) return false;
  if (!mm.canvas) {
    mm.canvas = el('canvas', { class: 'mm-canvas', role: 'img', 'aria-label': '3D muscle map. Drag to turn it; the list below gives every muscle group.' });
    mm.renderer = createMannequinRenderer(mm.canvas);
    if (!mm.renderer) { mm.failed = true; mm.canvas = null; return false; }
    mm.host = el('div', { class: 'mm-host' }, mm.canvas, scribbles());
    wireCanvas(mm.canvas);
    // A lost context hands over to the flat figures for good, never a blank card.
    mm.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); mm.failed = true; closeFull(); mm.rerender(); });
  }
  return true;
}

/* ---------- drawing ---------- */

function readColours() {
  const cs = getComputedStyle(document.documentElement);
  const rgb = (name) => {
    const h = cs.getPropertyValue(name).trim().replace('#', '');
    const n = Number.parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h, 16);
    return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [128, 128, 128];
  };
  const keys = { paper: '--fig-paper', paper2: '--fig-paper-2', ink: '--fig-ink', ghost: '--fig-ink-ghost', chalk: '--fig-chalk', select: '--fig-select',
    stone: '--fig-stone', shade: '--fig-stone-shade', vein: '--fig-vein', glow: '--fig-glow', plinth: '--fig-plinth', gallery: '--fig-gallery', gallery2: '--fig-gallery-2', selectStone: '--fig-select-stone' };
  return Object.fromEntries(Object.entries(keys).map(([k, name]) => [k, rgb(name)]));
}

function sizeCanvas() {
  const rect = mm.canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (mm.canvas.width !== w || mm.canvas.height !== h) { mm.canvas.width = w; mm.canvas.height = h; }
}

/** Heading as the camera sees it: the resting angle plus the drag. Dragging
 *  right turns the figure's front to the right. */
const viewYaw = () => mm.heading - mm.orbit.yaw;

function draw() {
  if (!mm.renderer || !mm.canvas?.isConnected) return;
  sizeCanvas();
  mm.colours ??= readColours();
  mm.renderer.render({ style: mm.style, figure: mm.figure, yaw: viewYaw(), pitch: mm.orbit.pitch, volume: mm.volume, selected: mm.selected, frame: mm.style === 'ink' ? mm.fade : 0, colours: mm.colours });
  mm.frames += 1;
}

/** Advance the fade and Ink's return to the front by dt; true while still moving. */
function settle(dt) {
  let moving = false;
  if (mm.ret) {
    const step = stepReturn(mm.ret, dt);
    mm.heading = step.heading;
    mm.orbit.pitch = mm.ret.pitchFrom * (1 - step.t);
    if (step.done) mm.ret = null; else moving = true;
  }
  const target = frameTarget(viewYaw());
  mm.fade = stepFrameFade(mm.fade, target, dt, { reduced: reducedMotion.matches });
  return moving || mm.fade !== target;
}

/* On Progress: a short loop that runs only until the figure has settled. */
function settleLoop(now) {
  mm.settleRaf = 0;
  if (mm.full || !mm.canvas?.isConnected) return;
  const dt = Math.min((now - mm.settleLast) / 1000, 0.1);
  mm.settleLast = now;
  const moving = settle(dt);
  draw();
  if (moving && !document.hidden) mm.settleRaf = requestAnimationFrame(settleLoop);
}
function startSettle() {
  if (mm.settleRaf || mm.full) return;
  mm.settleLast = performance.now();
  mm.settleRaf = requestAnimationFrame(settleLoop);
}

let drawQueued = false;
function requestDraw() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; draw(); });
}

/* ---------- touch and pointer ---------- */

function pickAt(clientX, clientY) {
  const rect = mm.canvas.getBoundingClientRect();
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = 1 - ((clientY - rect.top) / rect.height) * 2;
  const aspect = rect.width / Math.max(rect.height, 1);
  return pickMuscle(mannequinParts(mm.figure), rayThrough(cameraPose(viewYaw(), mm.orbit.pitch, aspect), x, y, aspect));
}

function wireCanvas(canvas) {
  let start = null;
  let last = null;
  canvas.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, y: e.clientY, moved: false };
    mm.ret = null;
    last = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture?.(e.pointerId);
    orbitGrab(mm.orbit);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!start) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP_PX) start.moved = true;
    if (start.moved) {
      orbitDrag(mm.orbit, e.clientX - last.x, e.clientY - last.y, LIMITS);
      mm.fade = stepFrameFade(mm.fade, frameTarget(viewYaw()), 0, { reduced: true });
      requestDraw();
    }
    last = { x: e.clientX, y: e.clientY };
  });
  const end = (e) => {
    if (!start) return;
    const tapped = !start.moved && e.type === 'pointerup';
    const moved = start.moved;
    start = null;
    // Fold the turn into the heading; tilt stays where it was left (Progress)
    // or eases back while the full-screen view turns by itself.
    mm.heading -= mm.orbit.yaw;
    mm.orbit.yaw = 0;
    orbitRelease(mm.orbit);
    if (tapped) {
      const muscle = pickAt(e.clientX, e.clientY);
      if (muscle) mm.onPick(muscle);
    }
    // Ink on Progress eases back to the front, where its frame shows again.
    if (moved && !mm.full && mm.style === 'ink') {
      const ret = createReturn(mm.heading, nearestFront(mm.heading));
      ret.pitchFrom = mm.orbit.pitch;
      if (reducedMotion.matches) { mm.heading = ret.to; mm.orbit.pitch = 0; } else mm.ret = ret;
      settle(0);
      startSettle();
    }
    requestDraw();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

/* ---------- full screen ---------- */

function loop(now) {
  if (!mm.full) { mm.raf = 0; return; }
  if (document.hidden) { mm.raf = 0; return; }
  mm.raf = requestAnimationFrame(loop);
  const elapsed = now - mm.lastFrame;
  if (elapsed < FRAME_MS - 1) return;                       // 30 fps cap
  const dt = Math.min(elapsed / 1000, 0.1);
  mm.lastFrame = now;
  if (!mm.orbit.dragging && !reducedMotion.matches) mm.heading += AUTO_SPEED * dt;
  orbitSettle(mm.orbit, dt);
  settle(dt);
  draw();
}

function startLoop() {
  if (mm.raf || !mm.full || document.hidden) return;
  mm.lastFrame = performance.now() - FRAME_MS;
  mm.raf = requestAnimationFrame(loop);
}

document.addEventListener?.('visibilitychange', () => { if (!document.hidden) startLoop(); });

const SHELL = ['.app-bar', '#main', '.tabbar', '.skip-link'];
let returnFocus = null;

function openFull() {
  if (mm.full || !mm.canvas) return;
  returnFocus = document.activeElement;
  const close = el('button', { class: 'btn graphic-btn', id: 'mm-full-close', type: 'button', 'aria-label': 'Close full-screen muscle map', onclick: () => closeFull() }, '✕');
  const overlay = el('div', { class: 'mm-full', id: 'mm-full', role: 'dialog', 'aria-modal': 'true', 'aria-label': '3D muscle map, full screen' },
    el('div', { class: 'graphic-bar' }, el('p', { class: 'small mm-full-hint', text: 'Drag to turn it · tap a muscle' }), close));
  overlay.prepend(mm.host);
  document.body.append(overlay);
  for (const sel of SHELL) document.querySelector(sel)?.setAttribute('inert', '');
  mm.full = overlay;
  // On the document, not the overlay: a drag moves focus to the page body,
  // and Esc must still close the view (as in the skins' graphic view).
  document.addEventListener('keydown', onFullKey);
  history.pushState({ muscleMap: true }, '', location.href);
  close.focus();
  startLoop();
}

addEventListener?.('popstate', () => { if (mm.full) closeFull({ fromHistory: true }); });

function onFullKey(e) {
  if (!mm.full || document.querySelector('dialog[open]')) return;   // a panel over the view handles its own keys
  if (e.key === 'Escape') { e.preventDefault(); closeFull(); }
  if (e.key === 'Tab') { e.preventDefault(); document.getElementById('mm-full-close')?.focus(); }
}

function closeFull({ fromHistory = false } = {}) {
  if (!mm.full) return;
  const overlay = mm.full;
  mm.full = null;
  document.removeEventListener('keydown', onFullKey);
  if (mm.raf) cancelAnimationFrame(mm.raf);
  mm.raf = 0;
  overlay.remove();
  for (const sel of SHELL) document.querySelector(sel)?.removeAttribute('inert');
  if (!fromHistory) history.back();
  mm.orbit.pitch = 0;
  mm.heading = restHeading(mm.style, { reduced: reducedMotion.matches }) + nearestFront(mm.heading);
  settle(1);
  document.getElementById('mm-stage')?.prepend(mm.host);
  requestDraw();
  (document.getElementById('mm-open-full') || returnFocus)?.focus?.();
}

/* ---------- the card ---------- */

function valueText(value, mode, unit) {
  if (mode === 'weight') return `${formatWeight(Math.round(value))} ${unit}`;
  const n = Math.round(value * 10) / 10;
  return `${n} set${n === 1 ? '' : 's'}`;
}

function segmented(label, options, current, onPick) {
  return el('div', { class: 'mm-seg', role: 'group', 'aria-label': label },
    ...options.map(([value, text]) => el('button', {
      class: `btn btn-sm ${value === current ? 'btn-primary' : ''}`, type: 'button',
      'aria-pressed': value === current ? 'true' : 'false', dataset: { value: String(value) },
      onclick: () => { if (value !== current) onPick(value); }
    }, text)));
}

function swatch(level, text) {
  const square = document.createElementNS(SVG_NS, 'svg');
  square.setAttribute('class', 'legend-swatch');
  square.setAttribute('viewBox', '0 0 12 12');
  square.setAttribute('aria-hidden', 'true');
  const rect = document.createElementNS(SVG_NS, 'rect');
  for (const [k, v] of Object.entries({ class: `muscle heat-${level}`, width: 12, height: 12, rx: 3 })) rect.setAttribute(k, String(v));
  square.append(rect);
  return el('span', { class: 'legend-item' }, square, text);
}

/**
 * The muscle map card. `openPanel(muscle)` shows a muscle's panel (name,
 * total and trend for the period, and the exercises that work it).
 */
export function muscleMapCard(s, { openPanel, rerender = () => {} }) {
  const days = PERIODS.includes(Number(s.settings.musclePeriodDays)) ? Number(s.settings.musclePeriodDays) : 7;
  const mode = s.settings.muscleCountMode === 'weight' ? 'weight' : 'sets';
  const unit = s.settings.unit || 'kg';
  const byId = new Map(s.exercises.map((ex) => [ex.id, ex]));
  const result = muscleTotals({ sets: s.allSets, exercisesById: byId, ...periodRange(todayISO(), days), mode, unit });
  const ranked = rankMuscles(result);
  const max = ranked[0]?.value || 0;
  const levelOf = (m) => heatLevelFor(result.totals[m], { mode, days, max });
  mm.levels = MUSCLES.map(levelOf);
  mm.volume = MUSCLES.map((m) => volumeAmount(result.totals[m], { mode, days, max }));
  mm.figure = s.settings.bodyFigure || 'neutral';
  const style = normaliseFigureStyle(s.settings.figureStyle);
  if (style !== mm.style) {
    mm.style = style;
    mm.ret = null;
    if (!mm.full) { mm.heading = restHeading(style, { reduced: reducedMotion.matches }); mm.orbit.pitch = 0; mm.orbit.yaw = 0; }
    mm.fade = frameTarget(viewYaw());
  }
  mm.colours = null;                                           // the theme may have changed
  mm.onPick = (muscle) => openPanel(muscle);
  mm.rerender = rerender;

  const period = days === 7 ? 'the last 7 days' : `the last ${days} days`;
  const describe = (m) => (result.excludedOnly.has(m)
    ? 'bodyweight or timed work only, not counted in the weight view'
    : result.totals[m] > 0 ? valueText(result.totals[m], mode, unit) : 'none');

  // The figure: 3D where it can run, otherwise the flat front and back.
  let figure;
  if (wants3D()) {
    const stage = el('div', { class: 'mm-stage', id: 'mm-stage', dataset: { style } });
    mm.host.dataset.style = style;
    if (!mm.full) stage.append(mm.host);
    figure = el('div', { class: 'stack' }, stage,
      el('div', { class: 'row-between' },
        el('p', { class: 'small muted', style: 'margin:0', text: 'Drag to turn it · tap a muscle' }),
        el('button', { class: 'btn btn-sm', type: 'button', id: 'mm-open-full', onclick: openFull }, 'Full screen')));
    requestDraw();
  } else {
    const definition = Object.fromEntries(MUSCLES.map((m) => [m, definitionLevel(m, s.allSets, byId)]));
    const { glow: rawGlow, frostHint } = state.activityVisual();
    const glow = rawGlow * (1 - 0.35 * frostHint);             // the outline glow, damped by frost as the Forge is
    const views = el('div', { class: 'body-views', 'data-show': mm.flatSide },
      ...['front', 'back'].map((side) => el('div', { class: 'body-view', 'data-side': side },
        el('p', { class: 'small muted', style: 'margin:0;text-align:center', text: side === 'front' ? 'Front' : 'Back' }),
        renderBody({ figure: mm.figure, view: side, definition, glow, onPick: (m) => openPanel(m), levelOf, labelOf: (m) => `${MUSCLE_LABELS[m]}: ${describe(m)} in ${period}` }))));
    figure = el('div', { class: 'stack' }, views,
      el('button', {
        class: 'btn btn-sm body-flip', type: 'button', id: 'body-flip',
        'aria-label': `Show the ${mm.flatSide === 'front' ? 'back' : 'front'} of the body`,
        onclick: (e) => {
          mm.flatSide = mm.flatSide === 'front' ? 'back' : 'front';
          views.dataset.show = mm.flatSide;
          e.currentTarget.setAttribute('aria-label', `Show the ${mm.flatSide === 'front' ? 'back' : 'front'} of the body`);
        }
      }, 'Flip'));
  }

  const [lo, hi] = HEAT_THRESHOLDS;
  const legend = el('div', { class: 'body-legend', role: 'group', 'aria-label': 'Colour key', dataset: { figureStyle: mm.failed ? 'flat' : style } },
    ...(mode === 'sets'
      ? [swatch(0, 'None'), swatch(1, `Under ${lo} a week`), swatch(2, `${lo}–${hi - 1} a week`), swatch(3, `${hi}+ a week`)]
      : [swatch(0, 'None'), swatch(1, 'Lighter'), swatch(2, 'More'), swatch(3, 'Most (vs your top group)')]));

  const row = ({ muscle, value, excludedOnly }) => el('button', {
    class: 'mm-row', type: 'button', dataset: { muscle },
    'aria-label': `${MUSCLE_LABELS[muscle]}: ${describe(muscle)} in ${period}`,
    onclick: () => openPanel(muscle)
  },
    el('span', { class: `mm-dot muscle heat-${levelOf(muscle)}`, 'aria-hidden': 'true' }),
    el('span', { class: 'grow', text: MUSCLE_LABELS[muscle] }),
    el('span', { class: 'mono small', text: excludedOnly ? 'bodyweight / timed only' : value > 0 ? valueText(value, mode, unit) : '—' }));
  // Upper and lower chest sit together under one Chest heading, each with its
  // own total, where the higher of the two ranks.
  const rows = [];
  for (const entry of ranked) {
    const group = CHEST_GROUP.includes(entry.muscle);
    if (!group) { rows.push(el('li', {}, row(entry))); continue; }
    if (rows.some((li) => li.id === 'mm-chest')) continue;
    const both = ranked.filter((x) => CHEST_GROUP.includes(x.muscle));
    rows.push(el('li', { class: 'mm-group', id: 'mm-chest' },
      el('span', { class: 'mm-group-title', id: 'mm-chest-title', text: 'Chest' }),
      el('ul', { class: 'mm-rank', 'aria-labelledby': 'mm-chest-title' }, ...both.map((x) => el('li', {}, row(x))))));
  }
  if (result.unassigned > 0) {
    rows.push(el('li', { class: 'mm-unassigned', id: 'mm-unassigned' },
      el('span', { class: 'grow', text: 'Unassigned' }),
      el('span', { class: 'mono small', text: valueText(result.unassigned, mode, unit) }),
      el('p', { class: 'small muted', style: 'margin:0;width:100%', text: 'Exercises with no muscles set. Set them under Exercises to see them on the map.' })));
  }

  return el('div', { class: 'card stack', id: 'muscle-map' },
    el('h3', { style: 'margin:0', text: 'Your muscles' }),
    segmented('Period', PERIODS.map((d) => [d, `${d} days`]), days, (v) => state.updateSettings({ musclePeriodDays: v })),
    segmented('Count by', [['sets', 'Sets'], ['weight', 'Weight']], mode, (v) => state.updateSettings({ muscleCountMode: v })),
    mm.failed ? null : segmented('Figure style', FIGURE_STYLES.map((v) => [v, FIGURE_STYLE_LABELS[v]]), style, (v) => state.updateSettings({ figureStyle: v })),
    figure,
    mode === 'weight' ? el('p', { class: 'small', id: 'mm-weight-note', style: 'margin:0', text: 'Weight view excludes bodyweight and timed exercises (e.g. push-ups, planks).' }) : null,
    legend,
    el('ol', { class: 'mm-rank', id: 'mm-rank', 'aria-label': `Muscle groups, most trained first, ${period}` }, ...rows)
  );
}

/** Highlight a group in the 3D view while its panel is open (−1: none). */
export function setSelected(muscle) {
  mm.selected = muscle ? MUSCLES.indexOf(muscle) : -1;
  requestDraw();
}

/** For tests and screenshots. */
export const muscleMapDiagnostics = {
  get() {
    return { mode: mm.canvas && !mm.failed ? '3d' : 'flat', style: mm.style, fade: mm.fade, settling: Boolean(mm.settleRaf || mm.ret), heading: mm.heading, viewYaw: viewYaw(), pitch: mm.orbit.pitch, frames: mm.frames, running: Boolean(mm.raf), full: Boolean(mm.full), levels: [...mm.levels], volume: [...mm.volume], selected: mm.selected, figure: mm.figure };
  },
  /** Where a muscle's first primitive is on screen, in client px (for a test's tap). */
  screenPointOf(muscle) {
    const rect = mm.canvas.getBoundingClientRect();
    const aspect = rect.width / Math.max(rect.height, 1);
    const pose = cameraPose(viewYaw(), mm.orbit.pitch, aspect);
    const parts = mannequinParts(mm.figure);
    const point = (part) => partCentre(part, pose.eye.map((v, i) => v - (part.c || part.a)[i]));
    const ndc = (part) => projectToNDC(pose, point(part), aspect);
    // The first of the group's pieces that a tap there would really reach.
    const pieces = parts.filter((p) => p.muscle === muscle);
    const part = pieces.find((p) => { const [x, y] = ndc(p); return pickMuscle(parts, rayThrough(pose, x, y, aspect)) === muscle; }) || pieces[0];
    const [nx, ny] = ndc(part);
    return { x: rect.left + ((nx + 1) / 2) * rect.width, y: rect.top + ((1 - ny) / 2) * rect.height };
  },
  /** A world point in canvas backing-store pixels (y down), for a test's pixel read. */
  worldToPixel(point) {
    const w = mm.canvas.width; const h = mm.canvas.height;
    const [nx, ny] = projectToNDC(cameraPose(viewYaw(), mm.orbit.pitch, w / h), point, w / h);
    return { x: ((nx + 1) / 2) * w, y: ((1 - ny) / 2) * h };
  },
  setView(heading, pitch = 0) { mm.ret = null; mm.heading = heading; mm.orbit.yaw = 0; mm.orbit.pitch = pitch; mm.fade = frameTarget(viewYaw()); draw(); },
  readPixels() { draw(); return mm.renderer ? mm.renderer.readPixels() : null; }
};
