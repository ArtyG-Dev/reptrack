/* The muscle map's two figure styles, Ink and Marble — the pure parts: which
 * styles exist, how the Ink frame and ghost pose fade with the heading, where
 * each style rests, how strongly a muscle's training volume shows, and the
 * decorative scribble marks in Ink's margins. No clock and no DOM; covered by
 * tests/figure-style.test.js. Drawn by js/mannequin-gl.js.
 */

import { HEAT_THRESHOLDS } from './muscles.js';
import { THREE_QUARTER_YAW } from './mannequin.js';

export const FIGURE_STYLES = Object.freeze(['ink', 'marble']);
export const DEFAULT_FIGURE_STYLE = 'ink';
export const FIGURE_STYLE_LABELS = Object.freeze({ ink: 'Ink', marble: 'Marble' });

export function normaliseFigureStyle(value) {
  return FIGURE_STYLES.includes(value) ? value : DEFAULT_FIGURE_STYLE;
}

/** Ink's circle, square and ghost pose: fully shown within ±10° of the front,
 *  gone by ±25°, and back in over 0.4 s once the figure returns to the front. */
export const FRAME_FADE = Object.freeze({ fullDeg: 10, goneDeg: 25, fadeInS: 0.4 });

/** After a drag on Progress, Ink eases back to the front over this long. */
export const FRONT_RETURN_S = 0.6;

const TAU = Math.PI * 2;
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** How visible the frame should be at a heading (radians, 0 = facing front). */
export function frameTarget(yaw) {
  const deg = Math.abs(wrapPi(yaw)) * (180 / Math.PI);
  const { fullDeg, goneDeg } = FRAME_FADE;
  if (deg <= fullDeg) return 1;
  if (deg >= goneDeg) return 0;
  const t = (goneDeg - deg) / (goneDeg - fullDeg);
  return t * t * (3 - 2 * t);
}

/** One step of the shown fade toward its target: it follows the heading down
 *  at once, and comes back no faster than FRAME_FADE.fadeInS. Reduced motion
 *  applies it instantly. */
export function stepFrameFade(shown, target, dt, { reduced = false } = {}) {
  if (reduced || target <= shown) return target;
  return Math.min(target, shown + Math.max(dt, 0) / FRAME_FADE.fadeInS);
}

/** Where a style rests on Progress. Ink faces front, so its frame shows;
 *  Marble keeps the three-quarter view a sculpture is seen from. Reduced
 *  motion is a static front view for both. */
export function restHeading(style, { reduced = false } = {}) {
  return reduced || normaliseFigureStyle(style) === 'ink' ? 0 : THREE_QUARTER_YAW;
}

/** The front-facing heading nearest to this one (a whole number of turns). */
export function nearestFront(heading) {
  return Math.round(heading / TAU) * TAU;
}

/** An eased return from one heading to another over FRONT_RETURN_S. */
export function createReturn(from, to) {
  return { from, to, elapsed: 0 };
}
export function stepReturn(ret, dt) {
  ret.elapsed = Math.min(ret.elapsed + Math.max(dt, 0), FRONT_RETURN_S);
  const t = ret.elapsed / FRONT_RETURN_S;
  const eased = t * t * (3 - 2 * t);
  return { heading: ret.from + (ret.to - ret.from) * eased, t: eased, done: t >= 1 };
}

/**
 * How strongly a muscle shows its training (0…1): Ink's red-chalk wash and
 * Marble's inner glow. Sets mode reaches full at the top heat threshold per
 * week; Weight mode is relative to the most-trained group in view, as the
 * heat levels are. Any trained muscle starts at VOLUME_FLOOR, so a little
 * work is visible rather than a near-invisible tint.
 */
export const VOLUME_FLOOR = 0.25;
export function volumeAmount(value, { mode = 'sets', days = 7, max = 0 } = {}) {
  if (!(value > 0)) return 0;
  const share = mode === 'weight'
    ? (max > 0 ? Math.min(value / max, 1) : 1)
    : Math.min((value * 7) / days / HEAT_THRESHOLDS[1], 1);
  return VOLUME_FLOOR + (1 - VOLUME_FLOOR) * share;
}

/* ---------- Ink's margin scribbles ---------- */

function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Invented marks that read as notes in a margin and say nothing: rows of
 * loops and hooks on a baseline, as SVG path data in a 0…100 × 0…100 box.
 * Not text, never letters: they're curves, and they're aria-hidden.
 */
export function scribbleMarks(seed = 1, { rows = 5, x0 = 0, x1 = 100, y0 = 0, rowGap = 7 } = {}) {
  const rnd = prng(seed);
  const paths = [];
  for (let r = 0; r < rows; r += 1) {
    const y = y0 + r * rowGap + rnd() * 1.5;
    const end = x1 - rnd() * (x1 - x0) * 0.35;
    let x = x0 + rnd() * 2;
    let d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
    while (x < end) {
      const w = 1.2 + rnd() * 2.2;
      const h = (rnd() < 0.2 ? 3.2 : 1.6) * (rnd() < 0.5 ? -1 : 1);
      d += ` q${(w / 2).toFixed(1)} ${h.toFixed(1)} ${w.toFixed(1)} 0`;
      x += w;
      if (rnd() < 0.14) { const gap = 2 + rnd() * 2; x += gap; d += ` m${gap.toFixed(1)} 0`; }
    }
    paths.push(d);
  }
  return paths;
}
