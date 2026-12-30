/* Animated exercise icons: a small stick figure moving between two poses.
 *
 * Original drawings, generated in code: no image files, no library. Each
 * seeded exercise has its own pair of poses (start → end); a custom exercise
 * gets its category's icon. A pose names where the hip is, which way the torso
 * points, and where the hands and feet go; the elbows and knees are solved
 * (two-link IK), so a pose reads like a description of the movement.
 *
 * Motion uses the Web Animations API on the figure's joints, never a CSS
 * @keyframes: the stylesheet keeps exactly one (the mic pulse), and every
 * animation here can be stopped dead in one call, which voice input and a
 * hidden tab need (DECISIONS #112). Reduced motion shows the start pose, still.
 *
 * Angles: a limb's direction φ is measured from straight down, positive
 * towards the figure's front (+x), so its vector is (sin φ, cos φ).
 */

const SVG = 'http://www.w3.org/2000/svg';
export const BODY = Object.freeze({ torso: 11, head: 14, headR: 3, upper: 6, fore: 6, thigh: 8, shin: 8 });
const REP_MS = 1600;
const HOLD_MS = 3200;

/* --- poses ---------------------------------------------------------------
 * hip [x, y]; t torso direction; h / hf near / far hand target; f / ff near /
 * far foot target; eb / kb elbow / knee bend (+1 or −1); view 'front' mirrors
 * the far side. Missing far targets copy the near ones. */
const P = (hip, t, h, f, more = {}) => ({ hip, t, h, f, ...more });

export const POSES = Object.freeze({
  'bench press': { kit: 'barbell', props: ['bench'], a: P([31, 36], -90, [23, 32.5], [40, 44]), b: P([31, 36], -90, [22, 24.5], [40, 44]) },
  'incline bench press': { kit: 'barbell', props: ['incline'], a: P([30, 37], -120, [23, 28.5], [39, 44]), b: P([30, 37], -120, [21, 20], [39, 44]) },
  'overhead press': { kit: 'barbell', a: P([24, 28], 180, [29, 16.5], [24, 44]), b: P([24, 28], 180, [25.5, 5.5], [24, 44]) },
  'back squat': { kit: 'barbell', a: P([24, 28], 180, [20, 18.5], [24, 44], { eb: 1 }), b: P([18, 36], 145, [21, 28.5], [24, 44], { eb: 1 }) },
  'front squat': { kit: 'barbell', a: P([24, 28], 180, [27, 17], [24, 44], { eb: -1 }), b: P([19, 36], 160, [25.5, 25.5], [24, 44], { eb: -1 }) },
  deadlift: { kit: 'barbell', a: P([19, 34], 125, [27.5, 40], [25, 44]), b: P([24, 28], 180, [24.5, 29], [25, 44]) },
  'romanian deadlift': { kit: 'barbell', a: P([24, 28], 175, [25, 29], [25, 44]), b: P([20, 29], 105, [30.5, 37], [25, 44]) },
  'barbell row': { kit: 'barbell', a: P([20, 31], 115, [30, 38], [25, 44]), b: P([20, 31], 115, [26, 32], [25, 44]) },
  'lat pulldown': { kit: 'bar', props: ['seat', 'pulley-top'], a: P([20, 34], 175, [22, 11], [30, 44]), b: P([20, 34], 175, [23.5, 22.5], [30, 44]) },
  'leg press': { kit: 'sled', props: ['recline'], a: P([16, 36], -135, [15, 37], [27, 30]), b: P([16, 36], -135, [15, 37], [32, 22]) },
  'leg curl': { props: ['bench'], a: P([22, 36], 90, [38, 41], [6, 36.5]), b: P([22, 36], 90, [38, 41], [17, 28.5]) },
  'leg extension': { props: ['seat'], a: P([18, 32], 180, [20, 33], [25.5, 42], { kb: 1 }), b: P([18, 32], 180, [20, 33], [33.5, 32], { kb: 1 }) },
  'dumbbell curl': { kit: 'dumbbell', a: P([24, 28], 180, [24.5, 29], [24, 44]), b: P([24, 28], 180, [27.5, 18.5], [24, 44]) },
  'tricep pushdown': { kit: 'bar', props: ['pulley-front'], a: P([24, 28], 172, [29.5, 18.5], [24, 44], { eb: -1 }), b: P([24, 28], 172, [27, 29], [24, 44], { eb: -1 }) },
  'lateral raise': { kit: 'dumbbell', view: 'front', a: P([24, 28], 180, [26.5, 29], [26, 44]), b: P([24, 28], 180, [35.5, 17.5], [26, 44]) },
  'face pull': { kit: 'bar', props: ['pulley-front'], a: P([24, 28], 180, [35.5, 17], [24, 44]), b: P([24, 28], 180, [27.5, 13], [24, 44]) },
  'hip thrust': { kit: 'barbell', props: ['bench-low'], a: P([25, 40], -110, [25, 39], [34, 44], { kb: 1 }), b: P([25, 33], -88, [25, 32], [34, 44], { kb: 1 }) },
  'calf raise': { kit: 'dumbbell', props: ['step'], a: P([24, 28], 180, [24, 29], [24, 44]), b: P([24, 25.5], 180, [24, 26.5], [24.5, 41.5]) },
  'pull up': { props: ['pullbar'], a: P([24, 27], 180, [24, 4.5], [22, 42.5]), b: P([23, 19], 180, [24, 4.5], [20.5, 34.5]) },
  'push up': { a: P([21, 37], 115, [33, 44], [6, 44]), b: P([21.5, 40.5], 100, [33, 44], [6, 44], { eb: -1 }) },
  dip: { props: ['rails'], a: P([24, 30], 175, [25, 31], [19.5, 43]), b: P([24, 35], 172, [25, 31], [19.5, 47], { eb: -1 }) },
  'pistol squat': { a: P([24, 28], 180, [33, 21], [24, 44], { ff: [29, 42] }), b: P([20, 38], 150, [36, 30], [24, 44], { ff: [37, 37], kb: 1 }) },
  plank: { hold: true, props: ['mat'], a: P([21, 38], 105, [37, 44], [6, 44], { eb: -1 }), b: P([21, 37.4], 104, [37, 44], [6, 44], { eb: -1 }) },
  'downward dog': { hold: true, props: ['mat'], a: P([22, 30], 45, [38, 44], [13, 44]), b: P([22, 29], 46, [38, 44], [13, 44]) },
  'warrior ii': { hold: true, view: 'front', props: ['mat'], a: P([24, 32], 180, [36, 21], [33, 44], { hf: [12, 21], ff: [13, 44], kb: 1 }), b: P([24, 32.6], 180, [36, 21.4], [33, 44], { hf: [12, 21.4], ff: [13, 44], kb: 1 }) },
  "child's pose": { hold: true, props: ['mat'], a: P([20, 38], 75, [42, 43], [12, 44], { kb: 1 }), b: P([20, 37.4], 76, [42, 43], [12, 44], { kb: 1 }) },
  'the hundred': { props: ['mat'], a: P([24, 40], -105, [22, 38], [38.5, 30]), b: P([24, 40], -105, [22, 35.5], [38.5, 30]) },
  'roll up': { props: ['mat'], a: P([26, 41], -90, [5, 40], [42, 41]), b: P([26, 41], -230, [41.5, 39], [42, 41]) },
  'plank series': { hold: true, props: ['mat'], a: P([21, 38], 105, [37, 44], [6, 44], { eb: -1 }), b: P([21, 37.5], 104, [37, 44], [6, 44], { eb: -1, ff: [7, 37] }) },
  // Category icons, for custom exercises.
  '@cardio': { a: P([24, 27], 175, [29, 28], [30, 43], { hf: [19, 26], ff: [17, 41] }), b: P([24, 26.5], 175, [19, 26], [17, 41], { hf: [29, 28], ff: [30, 43] }) },
  '@other': { view: 'front', a: P([24, 28], 180, [27, 29], [26, 44]), b: P([24, 27], 180, [33, 8], [30, 43]) }
});

const CATEGORY_POSE = { strength: 'dumbbell curl', calisthenics: 'pull up', yoga: 'warrior ii', pilates: 'roll up', cardio: '@cardio' };

/** Which drawing an exercise gets: its own if it is a starter, else its category's. */
export function poseKeyFor(exercise) {
  const name = String(exercise?.name || '').toLowerCase().trim();
  if (POSES[name]) return name;
  return CATEGORY_POSE[String(exercise?.category || '').toLowerCase()] || '@other';
}

/* --- geometry (pure) ---------------------------------------------------- */

const RAD = Math.PI / 180;
const dirTo = (dx, dy) => Math.atan2(dx, dy) / RAD;          // φ of a vector
const add = ([x, y], phi, len) => [x + Math.sin(phi * RAD) * len, y + Math.cos(phi * RAD) * len];

/** Two-link IK: the directions of the upper and lower segment reaching `to`. */
export function solveLimb(from, to, l1, l2, bend = 1) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 1e-6);
  const base = dirTo(dx, dy);
  const a1 = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d || 1)))) / RAD;
  const a2 = Math.acos(Math.max(-1, Math.min(1, (l2 * l2 + d * d - l1 * l1) / (2 * l2 * d || 1)))) / RAD;
  return [base + bend * a1, base - bend * a2];
}

/** A pose's joint angles: every segment's absolute direction. */
export function resolvePose(pose, view) {
  const shoulder = add(pose.hip, pose.t, BODY.torso);
  const mirror = (p) => [2 * pose.hip[0] - p[0], p[1]];
  const hf = pose.hf || (view === 'front' ? mirror(pose.h) : pose.h);
  const ff = pose.ff || (view === 'front' ? mirror(pose.f) : pose.f);
  const eb = pose.eb ?? -1;
  const kb = pose.kb ?? 1;
  return {
    view,
    hip: pose.hip,
    t: pose.t,
    arm: solveLimb(shoulder, pose.h, BODY.upper, BODY.fore, eb),
    armF: solveLimb(shoulder, hf, BODY.upper, BODY.fore, view === 'front' && !pose.hf ? -eb : eb),
    leg: solveLimb(pose.hip, pose.f, BODY.thigh, BODY.shin, kb),
    legF: solveLimb(pose.hip, ff, BODY.thigh, BODY.shin, view === 'front' && !pose.ff ? -kb : kb)
  };
}

/* Each joint angle is written in one fixed window, so the animation between two
 * poses turns the way a body can (rotate() interpolates the numbers as written):
 * a shoulder from 100° behind to 260° (overhead and past), a hip from 120°
 * behind to 240°, an elbow or knee within ±180°. The far side of a front view
 * is mirrored, so its windows are too. Angles relative to the torso use the
 * standing frame: 0 = hanging down, + = towards the front. */
const wrap = (deg, lo) => lo + ((((deg - lo) % 360) + 360) % 360);
export const JOINT_WINDOW = Object.freeze({ shoulder: -100, hip: -120, bend: -180 });

/** The CSS transform of each joint group for a resolved pose. Children are
 *  nested, so each rotation is relative to its parent's direction. */
export function jointTransforms(r) {
  const rot = (deg) => `rotate(${Math.round(deg * 10) / 10}deg)`;
  const mirrorLo = (lo) => (r.view === 'front' ? -lo - 360 : lo);
  const shoulder = (a, far) => r.t - 180 + wrap(a - r.t + 180, far ? mirrorLo(JOINT_WINDOW.shoulder) : JOINT_WINDOW.shoulder);
  const hip = (a, far) => r.t - 180 + wrap(a - r.t + 180, far ? mirrorLo(JOINT_WINDOW.hip) : JOINT_WINDOW.hip);
  const bend = ([a, b]) => wrap(b - a, JOINT_WINDOW.bend);
  return {
    root: `translate(${r.hip[0]}px, ${r.hip[1]}px)`,
    torso: rot(-r.t),
    arm: rot(-(shoulder(r.arm[0]) - r.t)), fore: rot(-bend(r.arm)),
    armF: rot(-(shoulder(r.armF[0], true) - r.t)), foreF: rot(-bend(r.armF)),
    leg: rot(-hip(r.leg[0])), shin: rot(-bend(r.leg)),
    legF: rot(-hip(r.legF[0], true)), shinF: rot(-bend(r.legF))
  };
}

/* --- drawing ------------------------------------------------------------- */

function node(tag, attrs = {}, ...children) {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  n.append(...children);
  return n;
}
const seg = (len) => node('line', { x1: 0, y1: 0, x2: 0, y2: len });
const joint = (name, ...children) => node('g', { 'data-j': name }, ...children);
const at = (y, ...children) => node('g', { transform: `translate(0 ${y})` }, ...children);

const KIT = {
  barbell: () => node('circle', { r: 3, class: 'xi-kit' }),
  dumbbell: () => node('rect', { x: -2.5, y: -1.5, width: 5, height: 3, rx: 1, class: 'xi-kit' }),
  bar: () => node('line', { x1: -3, y1: 0, x2: 3, y2: 0 }),
  sled: () => node('line', { x1: -4, y1: 2, x2: 4, y2: -2 })
};

const PROPS = {
  bench: () => node('path', { d: 'M8 38.5h28M11 38.5V44M33 38.5V44', class: 'xi-prop' }),
  'bench-low': () => node('path', { d: 'M7 37h9v7', class: 'xi-prop' }),
  incline: () => node('path', { d: 'M33 39.5 18 30.5M31 39.5V44', class: 'xi-prop' }),
  recline: () => node('path', { d: 'M20 38.5 6 26M14 38.5V44', class: 'xi-prop' }),
  seat: () => node('path', { d: 'M12 34.5h12M18 34.5V44', class: 'xi-prop' }),
  step: () => node('path', { d: 'M18 44h12', class: 'xi-prop' }),
  pullbar: () => node('path', { d: 'M12 4.5h24', class: 'xi-prop' }),
  rails: () => node('path', { d: 'M15 31h20', class: 'xi-prop' }),
  mat: () => node('path', { d: 'M3 44.5h42', class: 'xi-prop' }),
  'pulley-top': () => node('circle', { cx: 22, cy: 3, r: 1.5, class: 'xi-prop' }),
  'pulley-front': () => node('circle', { cx: 42, cy: 14, r: 1.5, class: 'xi-prop' })
};

function limb(prefix, upperLen, lowerLen, kit, far) {
  return joint(prefix[0], seg(upperLen), at(upperLen, joint(prefix[1], seg(lowerLen), kit ? at(lowerLen, kit()) : null)));
}

const prefersReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const live = new Set();          // icons with a running animation
let paused = false;

/**
 * The icon for an exercise: an inline SVG with an accessible name. It starts
 * still, in its start pose; play() moves it, stop() puts it back.
 */
export function exerciseIcon(exercise, { size = 40 } = {}) {
  const key = poseKeyFor(exercise);
  const def = POSES[key];
  const view = def.view || 'side';
  const kit = def.kit ? KIT[def.kit] : null;
  const name = exercise?.name || 'Exercise';

  const far = node('g', { class: view === 'front' ? 'xi-limb' : 'xi-far' },
    limb(['armF', 'foreF'], BODY.upper, BODY.fore, view === 'front' || def.kit === 'barbell' ? null : kit),
  );
  const farLeg = node('g', { class: view === 'front' ? 'xi-limb' : 'xi-far' }, limb(['legF', 'shinF'], BODY.thigh, BODY.shin));
  if (view === 'front' && kit) far.querySelector('[data-j="foreF"]').append(at(BODY.fore, kit()));

  const svg = node('svg', {
    viewBox: '0 0 48 48', width: size, height: size, class: 'ex-icon', role: 'img',
    'aria-label': `${name} movement`, 'data-pose': key,
    fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
  },
  ...(def.props || []).map((p) => PROPS[p]()),
  joint('root',
    farLeg,
    joint('torso', far, seg(BODY.torso), node('circle', { cy: BODY.head, r: BODY.headR }),
      at(BODY.torso, limb(['arm', 'fore'], BODY.upper, BODY.fore, kit))),
    limb(['leg', 'shin'], BODY.thigh, BODY.shin)));

  // Shoulders sit at the top of the torso segment: the arm groups hang there.
  const shoulderLift = (g) => g.setAttribute('transform', `translate(0 ${BODY.torso})`);
  shoulderLift(far);

  const a = jointTransforms(resolvePose(def.a, view));
  const b = jointTransforms(resolvePose(def.b, view));
  const groups = [...svg.querySelectorAll('[data-j]')];
  for (const g of groups) { g.style.transformOrigin = '0 0'; g.style.transform = a[g.dataset.j]; }

  let animations = [];
  svg.play = (tries = 0) => {
    if (animations.length || prefersReduced()) return;
    // An animation started on a detached element never applies: wait until
    // the icon is in the page (a render builds it before attaching it).
    if (!svg.isConnected) { if (tries < 20) requestAnimationFrame(() => svg.play(tries + 1)); return; }
    const duration = def.hold ? HOLD_MS : REP_MS;
    animations = groups.map((g) => g.animate(
      [{ transform: a[g.dataset.j] }, { transform: b[g.dataset.j] }],
      { duration, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
    live.add(svg);
    if (paused || document.hidden) animations.forEach((x) => x.pause());
  };
  svg.stop = () => {
    animations.forEach((x) => x.cancel());
    animations = [];
    live.delete(svg);
  };
  svg.isPlaying = () => animations.length > 0 && animations[0].playState === 'running';
  svg._pause = (yes) => animations.forEach((x) => (yes ? x.pause() : x.play()));

  // Hover plays it; on touch, a long press plays it for a few seconds.
  svg.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') svg.play(); });
  svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !svg.dataset.keep) svg.stop(); });
  let press = null;
  svg.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    press = setTimeout(() => { svg.play(); setTimeout(() => { if (!svg.dataset.keep) svg.stop(); }, 3 * REP_MS); }, 450);
  });
  const cancelPress = () => clearTimeout(press);
  svg.addEventListener('pointerup', cancelPress);
  svg.addEventListener('pointercancel', cancelPress);
  return svg;
}

/** Keeps an icon moving while it stands for the active choice (the selected
 *  exercise, the set being logged), rather than only while hovered. */
export function keepPlaying(svg) {
  svg.dataset.keep = '1';
  svg.play();
  return svg;
}

/** Stops every icon where it is (voice recognition, a hidden tab), or resumes. */
export function setPaused(yes) {
  paused = yes;
  for (const svg of live) {
    if (!svg.isConnected) { live.delete(svg); continue; }
    svg._pause(yes || document.hidden);
  }
}

export function liveCount() {
  for (const svg of live) if (!svg.isConnected) live.delete(svg);
  return live.size;
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => setPaused(paused));
}
