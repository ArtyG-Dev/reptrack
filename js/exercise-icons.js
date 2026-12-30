/* Animated exercise icons: a small figure on the shared skeleton rig
 * (js/icon-rig.js) moving through a short list of keyframes.
 *
 * Original drawings, generated in code: no image files, no library. Each
 * starter has its own keyframes; a custom exercise whose name matches a
 * starter's name or alias gets that starter's icon, and any other gets its
 * category's. A keyframe gives the pelvis's place and direction, the spine's
 * four bends and, for each limb, either joint angles or where its hand or
 * foot goes (solved by two-link IK on the side the joint can bend). Every
 * angle is clamped to the rig's joint ranges (DECISIONS #123, CLAUDE.md).
 *
 * Motion uses the Web Animations API on the rig's joint groups, never a CSS
 * @keyframes: the stylesheet keeps exactly one (the mic pulse), and every
 * animation here can be stopped dead in one call, which voice input and a
 * hidden tab need (DECISIONS #112). The rig is sampled up front (IK at every
 * sample, so a held bar or rail stays held) and played forwards then back.
 * Reduced motion shows one key pose, still.
 *
 * Angles: an absolute direction φ is measured from straight down, positive
 * towards the figure's front (+x), so its vector is (sin φ, cos φ). The
 * viewBox is 48 × 48 with the floor at y = 44.
 */

import { BONES, SAMPLES_PER_STEP, groupRotations, sampleMotion } from './icon-rig.js';
import { SEED_EXERCISES } from './exercises-seed.js';

const SVG = 'http://www.w3.org/2000/svg';
const REP_MS = 1600;
const STEP_MS = 800;          // per keyframe step, when an exercise has more than two
const HOLD_MS = 3200;
const RAD = Math.PI / 180;

/* --- keyframe helpers ------------------------------------------------------ */

const FLOOR = 44;
const ANKLE_Y = 43.2;               // a standing ankle; the foot reaches the floor
const plus = (p, phi, len) => [p[0] + Math.sin(phi * RAD) * len, p[1] + Math.cos(phi * RAD) * len];
const dirTo = (dx, dy) => Math.atan2(dx, dy) / RAD;
const SPINE_LEN = BONES.spine.reduce((a, b) => a + b, 0);
const LEG_LEN = BONES.thigh + BONES.shin;

/** Standing upright on both feet at x, feet planted. */
const stand = (x = 24, extra = {}) => ({ root: [x, ANKLE_Y - LEG_LEN], t: 180, leg: { to: [x, ANKLE_Y], foot: 80 }, ...extra });
/** The pelvis that puts a straight body (legs + spine) from an ankle to a shoulder. */
function bodyLine(ankle, shoulder) {
  const t = dirTo(shoulder[0] - ankle[0], shoulder[1] - ankle[1]);
  return { root: plus(ankle, t, LEG_LEN), t };
}
/** The pelvis whose straight spine ends at a shoulder point. */
const fromShoulder = (shoulder, t) => ({ root: plus(shoulder, t + 180, SPINE_LEN), t });
/** A point on a pelvis's straight spine `d` along, then `n` out to the front. */
const onChest = (root, t, d, n) => plus(plus(root, t, d), t - 90, n);

/* --- bench geometry: flat, incline (~35°, head up), decline (~20°, head down) */
const BENCH = {
  flat: { root: [30, 36.6], t: -90 },
  incline: { root: [30, 37], t: -125 },
  decline: { root: [32, 33], t: -70 }
};
const pad = (b, back = 1.9) => plus(b.root, b.t + 90, back);      // the bench surface under the body
const benchPath = (b, from, to) => {
  const a = plus(pad(b), b.t, from); const z = plus(pad(b), b.t, to);
  return `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${z[0].toFixed(1)} ${z[1].toFixed(1)}`;
};
/** A small pulley wheel, as path data. */
const pulley = (x, y) => `M${x - 1.5} ${y}a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0`;
const shoulderOf = (b) => plus(b.root, b.t, SPINE_LEN);
/** Bench press: bar above the shoulders (arms nearly straight) → down to `chestAt` along the spine. */
function benchPress(b, chestAt, feet, legs = {}) {
  const sh = shoulderOf(b);
  const top = [sh[0] + 0.6, sh[1] - 13.4];
  const bottom = onChest(b.root, b.t, chestAt, 2.2);
  bottom[0] += 1.2;
  return {
    kit: 'barbell',
    keys: [
      { ...b, arm: { to: top }, leg: { to: feet, foot: 90, ...legs } },
      { ...b, arm: { to: [bottom[0], bottom[1] - 1.4] }, leg: { to: feet, foot: 90, ...legs } }
    ],
    contacts: [{ point: 'hip', at: b.root }, { point: 'shoulder', at: sh }, { point: 'ankle', at: feet }],
    bar: { top, chest: chestAt }
  };
}

/* --- the poses ------------------------------------------------------------
 * keys: keyframes (see icon-rig.js). still: which key reduced motion shows.
 * contacts: points the tests hold to within a small distance in every frame
 * (hands on a bar or rail, feet on the floor or platform, back on the bench).
 * props: static shapes (path data); kit: what the hands hold; footKit: what
 * the feet push. */

const flat = benchPress(BENCH.flat, 8, [38.5, ANKLE_Y]);
const incline = benchPress(BENCH.incline, 9.3, [37, ANKLE_Y]);
const decline = benchPress(BENCH.decline, 7.2, [40.5, 36.6], {});

const PULL_BAR = [26, 8];
const PULL_HANG = [PULL_BAR[0] - 0.5, PULL_BAR[1] + 13.5];     // shoulder, arms long
const PULL_TOP = [PULL_BAR[0] - 3.33, PULL_BAR[1] + 0.9];      // shoulder, chin over the bar, elbows down
const RAIL = [25, 35.5];
const DIP_TOP = [RAIL[0] + 0.2, RAIL[1] - 13.3];
const DIP_LOW = [RAIL[0] + 6, RAIL[1] - 8];
const PUSH_TOES = [6.5, 40.8];
const PUSH_HAND = [31.5, 43.8];
const SITUP_HIP = [22, 41.2];
const DECL_HIP = [24, 32.5];
const LP_HIP = [16, 36];
const LP_DIR = 115;                                            // the sled's line of travel
const HT_SHOULDER = [15.5, 34.5];
const ROLL_HIP = [27, 41.5];

export const POSES = Object.freeze({
  'bench press (flat)': { ...flat, props: ['M8 38.5h28M11 38.5V44M33 38.5V44'] },
  'bench press (incline)': { ...incline, props: [benchPath(BENCH.incline, -2, 12.5), 'M31 39V44'] },
  'bench press (decline)': { ...decline, props: [benchPath(BENCH.decline, -3, 13), 'M33 35V44M18 39V44', 'M40.5 36.6h0.1'] },
  'overhead press': {
    kit: 'barbell',
    // The bar travels up in front of the face, then over the head.
    keys: [stand(24, { arm: { from: 'shoulder', to: [3.6, 0.2] } }), stand(24, { arm: { from: 'shoulder', to: [6, -6.4] } }), stand(24, { arm: { from: 'shoulder', to: [0.7, -12.9] } })],
    contacts: [{ point: 'ankle', at: [24, ANKLE_Y] }]
  },
  'back squat': {
    kit: 'barbell', armTurnedOut: true,
    keys: [
      stand(24, { arm: { from: 'shoulder', to: [-3.4, -0.6] } }),
      { root: [16.5, 35.5], t: 148, leg: { to: [24, ANKLE_Y], foot: 80 }, arm: { from: 'shoulder', to: [-3.4, -0.6] } }
    ],
    contacts: [{ point: 'ankle', at: [24, ANKLE_Y] }]
  },
  'front squat': {
    kit: 'barbell',
    keys: [
      stand(24, { arm: { from: 'shoulder', to: [3.5, -0.6] } }),
      { root: [18, 35.5], t: 163, leg: { to: [24, ANKLE_Y], foot: 80 }, arm: { from: 'shoulder', to: [3.5, -0.6] } }
    ],
    contacts: [{ point: 'ankle', at: [24, ANKLE_Y] }]
  },
  deadlift: {
    kit: 'barbell',
    keys: [
      { root: [18.5, 33.5], t: 125, leg: { to: [23.5, ANKLE_Y], foot: 90 }, arm: { to: [25.5, 40.8] } },
      { root: [23.5, ANKLE_Y - LEG_LEN], t: 180, leg: { to: [23.5, ANKLE_Y], foot: 90 }, arm: { to: [24.9, 30.6] } }
    ],
    contacts: [{ point: 'ankle', at: [23.5, ANKLE_Y] }]
  },
  'romanian deadlift': {
    kit: 'barbell',
    keys: [
      { root: [23.5, ANKLE_Y - LEG_LEN], t: 178, leg: { to: [23.5, ANKLE_Y], foot: 90 }, arm: { to: [24.9, 30.6] } },
      { root: [19.5, 28.6], t: 102, leg: { to: [23.5, ANKLE_Y], foot: 90 }, arm: { to: [26.6, 37.5] } }
    ],
    contacts: [{ point: 'ankle', at: [23.5, ANKLE_Y] }]
  },
  'barbell row': {
    kit: 'barbell',
    keys: [
      { root: [19.5, 31.5], t: 113, leg: { to: [24.5, ANKLE_Y], foot: 90 }, arm: { to: [28, 39.8] } },
      { root: [19.5, 31.5], t: 113, leg: { to: [24.5, ANKLE_Y], foot: 90 }, arm: { to: onChest([19.5, 31.5], 113, 5.5, 3.1) } }
    ],
    contacts: [{ point: 'hip', at: [19.5, 31.5] }, { point: 'ankle', at: [24.5, ANKLE_Y] }]
  },
  'lat pulldown': {
    kit: 'bar', props: ['M12 35.3h12M18 35.3V44', pulley(22.5, 3)],
    keys: [
      { root: [20, 33.6], t: 176, leg: { to: [30, ANKLE_Y], foot: 90 }, arm: { to: [22.2, 10] } },
      { root: [20, 33.6], t: 176, leg: { to: [30, ANKLE_Y], foot: 90 }, arm: { to: [24.6, 21.8] } }
    ],
    contacts: [{ point: 'hip', at: [20, 33.6] }, { point: 'ankle', at: [30, ANKLE_Y] }]
  },
  'leg press': {
    footKit: 'platform', props: ['M19.5 38.5 7 26M9 38.5h11M14 38.5V44'],
    keys: [
      { root: LP_HIP, t: -135, arm: { shoulder: -15, elbow: 30 }, leg: { to: plus(LP_HIP, LP_DIR, 15.2), foot: LP_DIR + 62 } },
      { root: LP_HIP, t: -135, arm: { shoulder: -15, elbow: 30 }, leg: { to: plus(LP_HIP, LP_DIR, 11), foot: LP_DIR + 62 } }
    ],
    contacts: [{ point: 'hip', at: LP_HIP }]
  },
  'leg curl': {
    props: ['M8 38.5h30M11 38.5V44M35 38.5V44'],
    keys: [
      { root: [22, 36.4], t: 90, arm: { to: [35.8, 41.8] }, leg: { hip: -2, knee: -6, ankle: -30 } },
      { root: [22, 36.4], t: 90, arm: { to: [35.8, 41.8] }, leg: { hip: -2, knee: -118, ankle: -10 } }
    ],
    contacts: [{ point: 'hip', at: [22, 36.4] }]
  },
  'leg extension': {
    props: ['M10 33.8h11M16 33.8V44M11 33.8V22'],
    keys: [
      { root: [17.5, 32.2], t: 178, arm: { shoulder: 8, elbow: 25 }, leg: { hip: 88, knee: -90, ankle: 0 } },
      { root: [17.5, 32.2], t: 178, arm: { shoulder: 8, elbow: 25 }, leg: { hip: 86, knee: -10, ankle: -10 } }
    ],
    contacts: [{ point: 'hip', at: [17.5, 32.2] }]
  },
  'dumbbell curl': {
    kit: 'dumbbell',
    keys: [stand(24, { arm: { shoulder: 0, elbow: 6 } }), stand(24, { arm: { shoulder: 0, elbow: 140 } })],
    contacts: [{ point: 'ankle', at: [24, ANKLE_Y] }, { point: 'elbow', from: 'shoulder', at: [0, BONES.upper] }]
  },
  'tricep pushdown': {
    kit: 'bar', props: [pulley(40, 8)],
    keys: [
      stand(24, { t: 172, arm: { shoulder: 6, elbow: 138 } }),
      stand(24, { t: 172, arm: { shoulder: 6, elbow: 8 } })
    ],
    contacts: [{ point: 'ankle', at: [24, ANKLE_Y] }]
  },
  'lateral raise': {
    kit: 'dumbbell', view: 'front',
    keys: [
      { root: [24, 27.4], t: 180, arm: { shoulder: 8, elbow: 12 }, leg: { hip: 6, knee: 0, ankle: 0 } },
      { root: [24, 27.4], t: 180, arm: { shoulder: 82, elbow: 18 }, leg: { hip: 6, knee: 0, ankle: 0 } }
    ]
  },
  'face pull': {
    // Seen from the front: the rope comes to the face, elbows high and out,
    // hands by the ears (the arms turn out, which a profile can't show).
    kit: 'bar', view: 'front',
    keys: [
      { root: [24, 27.4], t: 180, arm: { shoulder: 28, elbow: 30 }, leg: { hip: 6, knee: 0, ankle: 0 } },
      { root: [24, 27.4], t: 180, arm: { shoulder: 88, elbow: 95 }, leg: { hip: 6, knee: 0, ankle: 0 } }
    ]
  },
  'hip thrust': {
    kit: 'barbell', props: ['M6 36.4h10.5v7.6'],
    keys: [
      { root: [24.6, 39.1], t: dirTo(HT_SHOULDER[0] - 24.6, HT_SHOULDER[1] - 39.1), leg: { to: [33.5, ANKLE_Y], foot: 90 }, arm: { from: 'hip', to: [0.4, -3.2] } },
      { root: [25.4, 33.2], t: dirTo(HT_SHOULDER[0] - 25.4, HT_SHOULDER[1] - 33.2), leg: { to: [33.5, ANKLE_Y], foot: 90 }, arm: { from: 'hip', to: [0.4, -3.2] } }
    ],
    contacts: [{ point: 'shoulder', at: HT_SHOULDER, tol: 1.2 }, { point: 'ankle', at: [33.5, ANKLE_Y] }]
  },
  'calf raise': {
    kit: 'dumbbell', props: ['M20 44.4h12'],
    keys: [
      { root: [23.2, ANKLE_Y - LEG_LEN], t: 180, arm: { shoulder: 0, elbow: 4 }, leg: { hip: 0, knee: 0, ankle: 0 } },
      { root: [23.2 + 3.4 * (1 - Math.sin(50 * RAD)), ANKLE_Y - LEG_LEN - 3.4 * Math.cos(50 * RAD)], t: 180, arm: { shoulder: 0, elbow: 4 }, leg: { hip: 0, knee: 0, ankle: -40 } }
    ],
    contacts: [{ point: 'toe', at: [23.2 + BONES.foot, ANKLE_Y] }]
  },
  'pull up': {
    props: [`M14 ${PULL_BAR[1]}h24`],
    keys: [
      { ...fromShoulder(PULL_HANG, 180), arm: { to: PULL_BAR }, leg: { hip: -6, knee: -45, ankle: -25 } },
      { ...fromShoulder(PULL_TOP, 181), arm: { to: PULL_BAR }, leg: { hip: -6, knee: -45, ankle: -25 } }
    ],
    contacts: [{ point: 'grip', at: PULL_BAR }]
  },
  'push up': {
    keys: [
      { ...bodyLine(PUSH_TOES, [31.4, 30.6]), arm: { to: PUSH_HAND }, leg: { to: PUSH_TOES, foot: 10 } },
      { ...bodyLine(PUSH_TOES, [32.4, 38.6]), arm: { to: PUSH_HAND }, leg: { to: PUSH_TOES, foot: 10 } }
    ],
    contacts: [{ point: 'grip', at: PUSH_HAND }, { point: 'toe', at: plus(PUSH_TOES, 10, BONES.foot) }]
  },
  dip: {
    props: [`M15 ${RAIL[1]}h20`],
    keys: [
      { ...fromShoulder(DIP_TOP, 175), arm: { to: RAIL }, leg: { hip: 18, knee: -95, ankle: -20 } },
      { ...fromShoulder(DIP_LOW, 152), arm: { to: RAIL }, leg: { hip: 18, knee: -95, ankle: -20 } }
    ],
    contacts: [{ point: 'grip', at: RAIL }]
  },
  'pistol squat': {
    keys: [
      stand(24, { arm: { shoulder: 70, elbow: 10 }, legF: { hip: 40, knee: -40, ankle: 0 } }),
      { root: [19.5, 36.5], t: 152, leg: { to: [24, ANKLE_Y], foot: 80 }, arm: { shoulder: 88, elbow: 5 }, legF: { hip: 100, knee: -4, ankle: 0 } }
    ],
    contacts: [{ point: 'ankle', at: [24, ANKLE_Y] }]
  },
  plank: {
    hold: true, props: ['M3 44.5h42'],
    keys: [
      { ...bodyLine(PUSH_TOES, [32, 35.7]), arm: { to: [39.6, 41.7] }, leg: { to: PUSH_TOES, foot: 10 } },
      { ...bodyLine(PUSH_TOES, [32, 35.3]), arm: { to: [39.6, 41.7] }, leg: { to: PUSH_TOES, foot: 10 } }
    ],
    contacts: [{ point: 'grip', at: [39.6, 41.7] }, { point: 'elbow', at: [32, 41.5], tol: 1.6 }]
  },
  'downward dog': {
    hold: true, props: ['M3 44.5h42'],
    keys: [
      { root: [23, 29.5], t: 52, arm: { to: [40.5, 43.8] }, leg: { to: [17, ANKLE_Y], foot: 68 } },
      { root: [23.1, 29.1], t: 51, arm: { to: [40.5, 43.8] }, leg: { to: [17, ANKLE_Y], foot: 68 } }
    ],
    contacts: [{ point: 'grip', at: [40.5, 43.8] }, { point: 'ankle', at: [17, ANKLE_Y] }]
  },
  'warrior ii': {
    hold: true, view: 'front', props: ['M3 44.5h42'],
    keys: [
      { root: [24, 32], t: 180, arm: { shoulder: 90, elbow: 0 }, leg: { hip: 52, knee: -52, ankle: 0 }, legF: { hip: 36, knee: 0, ankle: 0 } },
      { root: [24, 32.6], t: 180, arm: { shoulder: 91, elbow: 0 }, leg: { hip: 56, knee: -58, ankle: 0 }, legF: { hip: 34, knee: 0, ankle: 0 } }
    ]
  },
  "child's pose": {
    hold: true, props: ['M3 44.5h42'],
    keys: [
      { root: [18.5, 40.6], t: 112, spine: [12, 12, 10, 8], neck: 10, arm: { to: [39.5, 43.6] }, leg: { hip: 140, knee: -160, ankle: -75 } },
      { root: [18.5, 40.3], t: 112, spine: [11, 11, 9, 8], neck: 10, arm: { to: [39.5, 43.6] }, leg: { hip: 140, knee: -160, ankle: -75 } }
    ]
  },
  'the hundred': {
    props: ['M3 44.5h42'],
    keys: [
      { root: [24, 41.5], t: -90, spine: [0, 0, 14, 20], neck: 25, arm: { shoulder: 30, elbow: 0 }, leg: { hip: 48, knee: 0, ankle: -20 } },
      { root: [24, 41.5], t: -90, spine: [0, 0, 14, 20], neck: 25, arm: { shoulder: 42, elbow: 0 }, leg: { hip: 48, knee: 0, ankle: -20 } }
    ]
  },
  'roll up': {
    props: ['M3 44.5h42'], still: 4,
    keys: [
      { root: ROLL_HIP, t: -90, arm: { shoulder: 172, elbow: 4 }, leg: { to: [ROLL_HIP[0] + 15.8, ROLL_HIP[1]], foot: 180 } },
      { root: ROLL_HIP, t: -90, neck: 30, arm: { shoulder: 95, elbow: 4 }, leg: { to: [ROLL_HIP[0] + 15.8, ROLL_HIP[1]], foot: 180 } },
      { root: ROLL_HIP, t: -90, spine: [0, 0, 12, 24], neck: 40, arm: { shoulder: 75, elbow: 4 }, leg: { to: [ROLL_HIP[0] + 15.8, ROLL_HIP[1]], foot: 180 } },
      { root: ROLL_HIP, t: -108, spine: [6, 22, 24, 22], neck: 35, arm: { shoulder: 70, elbow: 4 }, leg: { to: [ROLL_HIP[0] + 15.8, ROLL_HIP[1]], foot: 180 } },
      { root: ROLL_HIP, t: -168, spine: [14, 14, 12, 10], neck: 20, arm: { shoulder: 85, elbow: 4 }, leg: { to: [ROLL_HIP[0] + 15.8, ROLL_HIP[1]], foot: 180 } },
      { root: ROLL_HIP, t: -200, spine: [20, 20, 18, 16], neck: 22, arm: { shoulder: 60, elbow: 4 }, leg: { to: [ROLL_HIP[0] + 15.8, ROLL_HIP[1]], foot: 180 } }
    ],
    contacts: [{ point: 'ankle', at: [ROLL_HIP[0] + 15.8, ROLL_HIP[1]] }, { point: 'hip', at: ROLL_HIP }]
  },
  'plank series': {
    hold: true, props: ['M3 44.5h42'],
    keys: [
      { ...bodyLine(PUSH_TOES, [32, 35.7]), arm: { to: [39.6, 41.7] }, leg: { to: PUSH_TOES, foot: 10 } },
      { ...bodyLine(PUSH_TOES, [32, 35.5]), arm: { to: [39.6, 41.7] }, leg: { to: PUSH_TOES, foot: 10 }, legF: { hip: -16, knee: -4, ankle: -30 } }
    ],
    contacts: [{ point: 'grip', at: [39.6, 41.7] }, { point: 'ankle', at: PUSH_TOES }]
  },
  'sit-up': {
    props: ['M3 44.5h42'], still: 1,
    keys: [
      { root: SITUP_HIP, t: -90, arm: { shoulder: 35, elbow: 145 }, leg: { to: [33.5, ANKLE_Y], foot: 90 } },
      { root: SITUP_HIP, t: -100, spine: [2, 10, 20, 22], neck: 32, arm: { shoulder: 35, elbow: 145 }, leg: { to: [33.5, ANKLE_Y], foot: 90 } },
      { root: SITUP_HIP, t: -176, spine: [4, 4, 4, 4], neck: 8, arm: { shoulder: 35, elbow: 145 }, leg: { to: [33.5, ANKLE_Y], foot: 90 } }
    ],
    contacts: [{ point: 'ankle', at: [33.5, ANKLE_Y] }, { point: 'hip', at: SITUP_HIP }]
  },
  'incline bench sit-up': {
    props: ['M7 40.3 36.5 29.6', 'M12 38.5V44M33 31V44', 'M36.2 31.2h3'], still: 1,
    keys: [
      { root: DECL_HIP, t: -70, arm: { shoulder: 35, elbow: 145 }, leg: { to: [37.5, 33.4], foot: 90 } },
      { root: DECL_HIP, t: -82, spine: [2, 10, 20, 22], neck: 32, arm: { shoulder: 35, elbow: 145 }, leg: { to: [37.5, 33.4], foot: 90 } },
      { root: DECL_HIP, t: -172, spine: [4, 4, 4, 4], neck: 8, arm: { shoulder: 35, elbow: 145 }, leg: { to: [37.5, 33.4], foot: 90 } }
    ],
    contacts: [{ point: 'ankle', at: [37.5, 33.4] }, { point: 'hip', at: DECL_HIP }]
  },
  // Category icons, for custom exercises.
  '@cardio': {
    keys: [
      { root: [24, 27], t: 172, arm: { shoulder: -35, elbow: 85 }, armF: { shoulder: 35, elbow: 85 }, leg: { hip: 35, knee: -25, ankle: 0 }, legF: { hip: -22, knee: -70, ankle: -20 } },
      { root: [24, 26.4], t: 172, arm: { shoulder: 35, elbow: 85 }, armF: { shoulder: -35, elbow: 85 }, leg: { hip: -22, knee: -70, ankle: -20 }, legF: { hip: 35, knee: -25, ankle: 0 } }
    ]
  },
  '@other': {
    view: 'front',
    keys: [
      { root: [24, 27.4], t: 180, arm: { shoulder: 12, elbow: 0 }, leg: { hip: 5, knee: 0, ankle: 0 } },
      { root: [24, 26.6], t: 180, arm: { shoulder: 160, elbow: 0 }, leg: { hip: 18, knee: 0, ankle: 0 } }
    ]
  }
});

const CATEGORY_POSE = { strength: 'dumbbell curl', calisthenics: 'pull up', yoga: 'warrior ii', pilates: 'roll up', cardio: '@cardio' };

/** Every starter name and alias → its drawing, so a custom "Sit ups" gets the sit-up. */
const BY_WORDS = new Map();
for (const seed of SEED_EXERCISES) {
  const key = seed.name.toLowerCase();
  if (!POSES[key]) continue;
  for (const w of [seed.name, ...(seed.aliases || [])]) BY_WORDS.set(w.toLowerCase().trim(), key);
}

/** Which drawing an exercise gets: a starter's (by name or alias), else its category's. */
export function poseKeyFor(exercise) {
  const words = [exercise?.name, ...(exercise?.aliases || [])].map((w) => String(w || '').toLowerCase().trim());
  for (const w of words) if (POSES[w]) return w;
  for (const w of words) if (BY_WORDS.has(w)) return BY_WORDS.get(w);
  return CATEGORY_POSE[String(exercise?.category || '').toLowerCase()] || '@other';
}

/* --- sampling (cached per drawing) ----------------------------------------- */

const MOTION = new Map();
/** The sampled frames of a drawing (see icon-rig.js sampleMotion). */
const DEV = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export function motionFor(key) {
  if (!MOTION.has(key)) {
    const motion = sampleMotion(POSES[key]);
    // The test fails on any clamp; while developing, say so in the console too.
    if (DEV && motion.clamped.length) console.warn(`exercise icon "${key}": joint angles clamped`, motion.clamped);
    MOTION.set(key, motion);
  }
  return MOTION.get(key);
}

/** How long one pass takes, start to end (it then plays back). */
export function passMs(def) {
  if (def.hold) return HOLD_MS;
  return def.keys.length > 2 ? STEP_MS * (def.keys.length - 1) : REP_MS;
}

/* --- drawing --------------------------------------------------------------- */

function node(tag, attrs = {}, ...children) {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  n.append(...children.filter(Boolean));
  return n;
}
const seg = (len) => node('line', { y2: len });

// Held at the end of the hand or foot bone, `y` along it.
const KIT = {
  barbell: (y) => node('circle', { cy: y, r: 3, class: 'xi-kit' }),
  dumbbell: (y) => node('rect', { x: -2.5, y: y - 1.5, width: 5, height: 3, rx: 1, class: 'xi-kit' }),
  bar: (y) => node('line', { x1: -3, y1: y, x2: 3, y2: y }),
  platform: (y) => node('line', { x1: -1.6, y1: y - 2, x2: -1.6, y2: y + 6 })
};

/* Each joint group's CSS transform: the bone's offset along its parent, then
 * its rotation. The rig's group rotations are joint angles plus constants. */
const f1 = (n) => Math.round(n * 10) / 10;
// A zero turn is left out (it interpolates as one), which keeps each icon under 2 KB.
const rot = (deg) => (f1(deg) ? `rotate(${f1(deg)}deg)` : '');
const at = (len, deg) => `translateY(${len}px) ${rot(deg)}`.trim();
export function jointTransforms(pose) {
  const g = groupRotations(pose);
  const B = BONES;
  // Arms hang from the top of the spine, the end of the last segment.
  const limb = (r, l1, l2, top) => ({ u: top ? at(B.spine[3], r.u) : rot(r.u), f: at(l1, r.f), h: at(l2, r.h) });
  const out = {
    r: `translate(${f1(g.root[0])}px, ${f1(g.root[1])}px) ${rot(g.pelvis)}`.trim(),
    s0: rot(g.spine[0]), s1: at(B.spine[0], g.spine[1]), s2: at(B.spine[1], g.spine[2]), s3: at(B.spine[2], g.spine[3]),
    n: at(B.spine[3], g.neck)
  };
  for (const [k, r, l1, l2, top] of [['a', g.arm, B.upper, B.fore, true], ['b', g.armF, B.upper, B.fore, true], ['l', g.leg, B.thigh, B.shin], ['m', g.legF, B.thigh, B.shin]]) {
    const t = limb(r, l1, l2, top);
    out[`${k}u`] = t.u; out[`${k}f`] = t.f; out[`${k}h`] = t.h;
  }
  return out;
}

/** A limb: upper bone, lower bone, end bone, with something held at the end. */
function limbNode(p, lens, end) {
  const [l1, l2, l3] = lens;
  return node('g', { 'data-j': `${p}u` }, seg(l1),
    node('g', { 'data-j': `${p}f` }, seg(l2),
      node('g', { 'data-j': `${p}h` }, seg(l3), end ? end(l3) : null)));
}

const prefersReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const live = new Set();          // icons with a running animation
let paused = false;

/**
 * The icon for an exercise: an inline SVG with an accessible name. It starts
 * still, in its key pose; play() moves it, stop() puts it back.
 */
export function exerciseIcon(exercise, { size = 40 } = {}) {
  const key = poseKeyFor(exercise);
  const def = POSES[key];
  const view = def.view || 'side';
  const kit = def.kit ? KIT[def.kit] : null;
  const footKit = def.footKit ? KIT[def.footKit] : null;
  const name = exercise?.name || 'Exercise';
  const B = BONES;
  const arm = [B.upper, B.fore, B.hand];
  const leg = [B.thigh, B.shin, B.foot];
  // The far limbs: behind the body in profile, mirrored in a front view.
  const far = (child) => node('g', view === 'front' ? { transform: 'scale(-1 1)' } : { class: 'xi-far' }, child);
  const farKit = view === 'front' || def.kit !== 'barbell' ? kit : null;

  const svg = node('svg', {
    viewBox: '0 0 48 48', width: size, height: size, class: 'ex-icon', role: 'img',
    'aria-label': `${name} movement`, 'data-pose': key,
    fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
  },
  def.props?.length ? node('path', { d: def.props.join(''), class: 'xi-prop' }) : null,
  node('g', { 'data-j': 'r' },
    far(limbNode('m', leg, footKit)),
    node('g', { 'data-j': 's0' }, seg(B.spine[0]),
      node('g', { 'data-j': 's1' }, seg(B.spine[1]),
        node('g', { 'data-j': 's2' }, seg(B.spine[2]),
          node('g', { 'data-j': 's3' }, seg(B.spine[3]),
            far(limbNode('b', arm, farKit)),
            node('g', { 'data-j': 'n' }, seg(B.neck), node('circle', { cy: B.neck + B.headR, r: B.headR })),
            limbNode('a', arm, kit))))),
    limbNode('l', leg, footKit)));

  const frames = motionFor(key).frames.map(jointTransforms);
  const still = frames[Math.min(frames.length - 1, (def.still ?? 0) * SAMPLES_PER_STEP)];
  const groups = [...svg.querySelectorAll('[data-j]')];
  for (const g of groups) g.style.transform = still[g.dataset.j];

  let animations = [];
  svg.play = (tries = 0) => {
    if (animations.length || prefersReduced()) return;
    // An animation started on a detached element never applies: wait until
    // the icon is in the page (a render builds it before attaching it).
    if (!svg.isConnected) { if (tries < 20) requestAnimationFrame(() => svg.play(tries + 1)); return; }
    const duration = passMs(def);
    animations = groups.map((g) => g.animate(
      frames.map((f) => ({ transform: f[g.dataset.j] })),
      { duration, iterations: Infinity, direction: 'alternate', easing: 'linear' }));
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
    press = setTimeout(() => { svg.play(); setTimeout(() => { if (!svg.dataset.keep) svg.stop(); }, 2 * passMs(def)); }, 450);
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
