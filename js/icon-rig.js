/* The exercise icons' skeleton rig — pure, no DOM. Covered by
 * tests/exercise-icons.test.js.
 *
 * One small 2D skeleton drives every icon. Bones: pelvis (the root, at the hip
 * joint), a spine of four segments, neck, head, and on each side upper arm,
 * forearm, hand, thigh, shin and foot. Each bone turns about a pivot at its
 * own joint and is the child of the bone it hangs from, so turning the pelvis
 * carries the whole spine and the legs, and a curl of the spine is four small
 * bends.
 *
 * A pose is a set of JOINT ANGLES, never free part rotations. In profile
 * (view 'side', the figure facing +x) they are measured in the body's own
 * frame: 0 is the standing position, + is towards the front (flexion):
 *   spine[k], neck — flexion of each segment on the one below
 *   shoulder       — upper arm on the torso: 0 hanging, 90 forward, 180 overhead
 *   elbow          — forearm on the upper arm: 0 straight, + folds to the front
 *   wrist          — hand on the forearm
 *   hip            — thigh on the pelvis: 0 standing, + forward (flexion)
 *   knee           — shin on the thigh: 0 straight, − folds to the back
 *   ankle          — foot on the shin: 0 square, − points the toes (plantar)
 * In a front view the same joints measure sideways: + is away from the body's
 * midline (abduction), and the far side is drawn mirrored.
 *
 * LIMITS holds each joint's range. resolvePose() clamps every angle into it,
 * and reports what it clamped, so a pose that asks for an impossible joint
 * fails the tests rather than being drawn (DECISIONS #123).
 *
 * Every pose's angle is also an exact affine function of the group rotation
 * the SVG uses (groupRotations()), so the animation, which interpolates those
 * rotations, moves each joint linearly between two in-range values and can't
 * leave its range on the way.
 */

export const BONES = Object.freeze({
  spine: Object.freeze([2.5, 2.5, 2.5, 2.5]), neck: 1.2, headR: 3,
  upper: 6, fore: 6, hand: 1.6, thigh: 8, shin: 8, foot: 3.4
});

/** Joint ranges in degrees, [min, max], in the convention above. */
export const LIMITS = Object.freeze({
  side: Object.freeze({
    spine: [-8, 26],        // per segment: a little extension, a curl made of four
    neck: [-35, 45],
    shoulder: [-65, 185],   // ~60° extension (a dip's bottom needs it all), full overhead
    elbow: [0, 155],        // folds forward only, never hyperextends
    wrist: [-70, 70],
    hip: [-30, 140],        // ~30° extension; deep flexion (child's pose, a roll-up's reach)
    knee: [-160, 0],        // folds backward only (to sitting on the heels), never hyperextends
    ankle: [-75, 25]        // toes pointed to kneeling on the feet's tops; ~25° of lift
  }),
  front: Object.freeze({
    spine: [-6, 6], neck: [-20, 20],
    shoulder: [-15, 185],   // abduction, to overhead
    elbow: [-40, 150],
    wrist: [-70, 70],
    hip: [-20, 75],         // abduction
    knee: [-130, 5],        // a turned-out leg bending, seen from the front
    ankle: [-45, 45]
  })
});

/** Hands holding a bar behind the neck turn the upper arm out: seen in profile
 *  the forearm then points back from the elbow. Only a pose that says so (the
 *  back squat) gets this wider elbow range. */
export const ARM_TURNED_OUT = Object.freeze([-155, 155]);

const RAD = Math.PI / 180;
const dirTo = (dx, dy) => Math.atan2(dx, dy) / RAD;          // φ: from straight down, + towards +x
const unit = (phi) => [Math.sin(phi * RAD), Math.cos(phi * RAD)];
const lerp = (a, b, k) => a + (b - a) * k;
const wrapFrom = (deg, lo) => lo + ((((deg - lo) % 360) + 360) % 360);
export const smooth = (k) => k * k * (3 - 2 * k);

/* --- the skeleton ---------------------------------------------------------
 * A pose:
 *   { root: [x, y], t, spine: [4], neck,
 *     arm: { shoulder, elbow, wrist }, armF, leg: { hip, knee, ankle }, legF }
 * t is the pelvis's absolute direction (the way the spine leaves it), as φ.
 * In profile, absolute directions use φ: 0 straight down, + towards +x. */

/** Each group's SVG rotation (degrees) for a pose. Children nest, so each is
 *  relative to its parent; every one is a joint angle plus a constant. */
export function groupRotations(p) {
  const limb = (a) => ({ u: 180 - a.shoulder, f: -a.elbow, h: -a.wrist });
  const leg = (l) => ({ u: 180 - l.hip, f: -l.knee, h: -(90 + l.ankle) });
  return {
    root: p.root, pelvis: -p.t, spine: p.spine.slice(), neck: p.neck,
    arm: limb(p.arm), armF: limb(p.armF), leg: leg(p.leg), legF: leg(p.legF)
  };
}

/* 2D affine maths for forward kinematics, matching SVG's transforms. */
const M = {
  id: () => [1, 0, 0, 1, 0, 0],
  mul: (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]],
  rot: (deg) => { const c = Math.cos(deg * RAD); const s = Math.sin(deg * RAD); return [c, s, -s, c, 0, 0]; },
  tr: (x, y) => [1, 0, 0, 1, x, y],
  flipX: () => [-1, 0, 0, 1, 0, 0],
  apply: (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
};
const dirOf = (m) => dirTo(m[2], m[3]);   // the world direction of a frame's +y axis

/**
 * Every joint's world position for a pose: what the tests check contacts and
 * limits against, and what the IK below starts from.
 */
export function forwardKinematics(p, view = 'side') {
  const g = groupRotations(p);
  const B = BONES;
  const pts = {};
  const root = M.tr(p.root[0], p.root[1]);
  const pelvis = M.mul(root, M.rot(g.pelvis));
  pts.hip = M.apply(pelvis, [0, 0]);
  let s = pelvis;
  const spine = [];
  for (let k = 0; k < 4; k += 1) {
    s = M.mul(s, M.mul(k ? M.tr(0, B.spine[k - 1]) : M.id(), M.rot(g.spine[k])));
    spine.push(s);
  }
  pts.spine = spine.map((m) => M.apply(m, [0, 0]));
  const top = M.mul(s, M.tr(0, B.spine[3]));
  pts.shoulder = M.apply(top, [0, 0]);
  const neck = M.mul(top, M.rot(g.neck));
  pts.headC = M.apply(neck, [0, B.neck + B.headR]);
  pts.chin = M.apply(neck, [0, B.neck]);
  const mirror = view === 'front' ? M.flipX() : M.id();
  const chain = (base, r, l1, l2, l3, far, names) => {
    const b = far ? M.mul(base, mirror) : base;
    const u = M.mul(b, M.rot(r.u));
    const f = M.mul(u, M.mul(M.tr(0, l1), M.rot(r.f)));
    const h = M.mul(f, M.mul(M.tr(0, l2), M.rot(r.h)));
    pts[names[0]] = M.apply(f, [0, 0]);
    pts[names[1]] = M.apply(h, [0, 0]);
    pts[names[2]] = M.apply(h, [0, l3]);
    pts[names[3]] = { u: dirOf(u), f: dirOf(f), h: dirOf(h) };
    return { u, f, h };
  };
  chain(top, g.arm, B.upper, B.fore, B.hand, false, ['elbow', 'wrist', 'grip', 'armDir']);
  chain(top, g.armF, B.upper, B.fore, B.hand, true, ['elbowF', 'wristF', 'gripF', 'armFDir']);
  chain(pelvis, g.leg, B.thigh, B.shin, B.foot, false, ['knee', 'ankle', 'toe', 'legDir']);
  chain(pelvis, g.legF, B.thigh, B.shin, B.foot, true, ['kneeF', 'ankleF', 'toeF', 'legFDir']);
  pts.spineDir = dirOf(s);
  return pts;
}

/* --- IK -------------------------------------------------------------------
 * A limb can be posed by angles, or by where its end goes. A hand's end is the
 * grip (the hand bone's tip, where a bar sits); a leg's end is the ankle. The
 * elbow and knee are solved by two-link IK, always on the side the joint can
 * bend (elbow forward, knee back) unless a pose turns the arm out. */

function twoLink(from, to, l1, l2, bend) {
  const dx = to[0] - from[0]; const dy = to[1] - from[1];
  const d = Math.max(Math.abs(l1 - l2) + 1e-6, Math.min(Math.hypot(dx, dy), l1 + l2 - 1e-6));
  const base = dirTo(dx, dy);
  const a1 = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))) / RAD;
  const a2 = Math.acos(Math.max(-1, Math.min(1, (l2 * l2 + d * d - l1 * l1) / (2 * l2 * d)))) / RAD;
  return [base + bend * a1, base - bend * a2];
}

/** Joint angles that put an arm's grip (or a leg's ankle) on `target`. */
function solveLimb(kind, pts, p, target, { wrist = 0, turnedOut = false } = {}) {
  const B = BONES;
  if (kind === 'arm') {
    // Forearm + hand at a fixed wrist angle act as one link.
    const hx = B.hand * Math.sin(-wrist * RAD); const hy = B.fore + B.hand * Math.cos(wrist * RAD);
    const l2 = Math.hypot(hx, hy); const delta = dirTo(hx, hy);
    const [u, link] = twoLink(pts.shoulder, target, B.upper, l2, turnedOut ? 1 : -1);
    const fore = link + delta;
    const parent = pts.spineDir;
    return {
      shoulder: wrapFrom(u - (parent - 180), -100),
      elbow: wrapFrom(fore - u, -180),
      wrist
    };
  }
  const [u, s] = twoLink(pts.hip, target, B.thigh, B.shin, 1);
  return { hip: wrapFrom(u - (p.t - 180), -120), knee: wrapFrom(s - u, -180), ankle: 0 };
}

/* --- poses and keyframes ----------------------------------------------------
 * A keyframe is a pose description: root, t, spine (four angles, or one
 * number spread evenly), neck, and for each limb either angles
 * ({ shoulder, elbow, wrist } / { hip, knee, ankle }) or a target
 * ({ to: [x, y], wrist } / { to: [x, y], foot }) where `foot` is the foot's
 * absolute direction (90 = flat, toes forward). With `from: 'shoulder'` or
 * `from: 'hip'` the target is an offset from that joint instead. Missing far limbs copy the
 * near ones. */

const SPINE0 = [0, 0, 0, 0];
const spineOf = (s) => (Array.isArray(s) ? s : s == null ? SPINE0 : [s / 4, s / 4, s / 4, s / 4]);

function blendLimb(a, b, k) {
  if (!a || !b) return a || b;
  const out = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const va = a[key] ?? b[key]; const vb = b[key] ?? a[key];
    out[key] = Array.isArray(va) ? [lerp(va[0], vb[0], k), lerp(va[1], vb[1], k)] : typeof va === 'number' ? lerp(va, vb, k) : va;
  }
  return out;
}

/** The pose description between two keyframes (k = 0…1). Targets blend in
 *  world space, so a bar moves in a straight line and a held rail stays held. */
export function blendKey(a, b, k) {
  const sa = spineOf(a.spine); const sb = spineOf(b.spine);
  const out = {
    root: [lerp(a.root[0], b.root[0], k), lerp(a.root[1], b.root[1], k)],
    t: lerp(a.t, b.t, k),
    spine: sa.map((v, i) => lerp(v, sb[i], k)),
    neck: lerp(a.neck || 0, b.neck || 0, k)
  };
  for (const limb of ['arm', 'armF', 'leg', 'legF']) {
    const la = a[limb] || (limb.endsWith('F') ? a[limb.slice(0, -1)] : null);
    const lb = b[limb] || (limb.endsWith('F') ? b[limb.slice(0, -1)] : null);
    // A limb posed by angles in one keyframe and by a target in the other is
    // resolved to angles first; the caller does that through resolveKey().
    out[limb] = (la?.to && lb?.to) || (!la?.to && !lb?.to) ? blendLimb(la, lb, k) : { mixed: [la, lb, k] };
  }
  return out;
}

const NEUTRAL_ARM = { shoulder: 0, elbow: 0, wrist: 0 };
const NEUTRAL_LEG = { hip: 0, knee: 0, ankle: 0 };

/**
 * A key (or a blend of keys) turned into joint angles, clamped to LIMITS.
 * @returns { pose, clamped: [{ joint, asked, given }] }
 */
export function resolveKey(key, { view = 'side', turnedOut = false } = {}) {
  const lim = LIMITS[view];
  const clamped = [];
  const clamp = (joint, v, range = lim[joint]) => {
    const c = Math.min(range[1], Math.max(range[0], v));
    if (Math.abs(c - v) > 0.05) clamped.push({ joint, asked: Math.round(v * 10) / 10, given: c });
    return c;
  };
  const p = {
    root: key.root, t: key.t,
    spine: spineOf(key.spine).map((v) => clamp('spine', v)),
    neck: clamp('neck', key.neck || 0),
    arm: { ...NEUTRAL_ARM }, armF: { ...NEUTRAL_ARM }, leg: { ...NEUTRAL_LEG }, legF: { ...NEUTRAL_LEG }
  };
  const elbowRange = turnedOut ? ARM_TURNED_OUT : lim.elbow;
  const solve = (limb, spec, pts) => {
    const arm = limb.startsWith('arm');
    if (!spec) return arm ? { ...NEUTRAL_ARM } : { ...NEUTRAL_LEG };
    if (spec.mixed) {
      const [a, b, k] = spec.mixed;
      return blendLimb(solve(limb, a, pts), solve(limb, b, pts), k);
    }
    if (!spec.to) return arm ? { ...NEUTRAL_ARM, ...spec } : { ...NEUTRAL_LEG, ...spec };
    // `from` makes the target ride on the body (a bar on the back moves with the shoulders).
    const target = spec.from ? [pts[spec.from][0] + spec.to[0], pts[spec.from][1] + spec.to[1]] : spec.to;
    const angles = solveLimb(arm ? 'arm' : 'leg', pts, p, target, { wrist: spec.wrist || 0, turnedOut });
    if (!arm && spec.foot != null) {
      const fk = forwardKinematics({ ...p, leg: angles, legF: angles }, view);
      angles.ankle = spec.foot - fk.legDir.f - 90;
    }
    return angles;
  };
  const pts = forwardKinematics(p, view);
  for (const limb of ['arm', 'armF', 'leg', 'legF']) {
    const spec = key[limb] || (limb.endsWith('F') ? key[limb.slice(0, -1)] : null);
    const a = solve(limb, spec, pts);
    if (limb.startsWith('arm')) {
      p[limb] = { shoulder: clamp('shoulder', a.shoulder), elbow: clamp('elbow', a.elbow, elbowRange), wrist: clamp('wrist', a.wrist) };
    } else {
      p[limb] = { hip: clamp('hip', a.hip), knee: clamp('knee', a.knee), ankle: clamp('ankle', a.ankle) };
    }
  }
  return { pose: p, clamped };
}

export const SAMPLES_PER_STEP = 8;

/**
 * An exercise's whole forward pass, sampled: keyframe to keyframe, eased in
 * each step, IK solved at every sample so held contacts stay held.
 * The animation plays these frames forwards then backwards.
 * @returns { frames: [pose], clamped: [...] }
 */
export function sampleMotion(def) {
  const keys = def.keys;
  const opts = { view: def.view || 'side', turnedOut: !!def.armTurnedOut };
  const frames = []; const clamped = [];
  const push = (key) => { const r = resolveKey(key, opts); frames.push(r.pose); clamped.push(...r.clamped); };
  if (keys.length === 1) { push(keys[0]); return { frames, clamped }; }
  for (let i = 0; i < keys.length - 1; i += 1) {
    for (let s = 0; s < SAMPLES_PER_STEP; s += 1) push(blendKey(keys[i], keys[i + 1], smooth(s / SAMPLES_PER_STEP)));
  }
  push(keys.at(-1));
  return { frames, clamped };
}

/** The pose shown at loop time u (0…1, forward then back), interpolated
 *  between sampled frames exactly as the animation interpolates them. */
export function poseAtLoop(frames, u) {
  const n = frames.length - 1;
  if (!n) return frames[0];
  const x = u <= 0.5 ? u * 2 : (1 - u) * 2;    // alternate: forward then back
  const pos = x * n;
  const i = Math.min(n - 1, Math.floor(pos));
  const k = pos - i;
  const a = frames[i]; const b = frames[i + 1];
  const L = (la, lb) => Object.fromEntries(Object.keys(la).map((key) => [key, lerp(la[key], lb[key], k)]));
  return {
    root: [lerp(a.root[0], b.root[0], k), lerp(a.root[1], b.root[1], k)], t: lerp(a.t, b.t, k),
    spine: a.spine.map((v, j) => lerp(v, b.spine[j], k)), neck: lerp(a.neck, b.neck, k),
    arm: L(a.arm, b.arm), armF: L(a.armF, b.armF), leg: L(a.leg, b.leg), legF: L(a.legF, b.legF)
  };
}

/** Whether every joint of a pose is inside its range. */
export function jointsWithin(p, { view = 'side', turnedOut = false } = {}) {
  const lim = LIMITS[view];
  const out = [];
  const check = (joint, v, range = lim[joint]) => { if (v < range[0] - 0.01 || v > range[1] + 0.01) out.push({ joint, v }); };
  p.spine.forEach((v) => check('spine', v));
  check('neck', p.neck);
  for (const a of [p.arm, p.armF]) { check('shoulder', a.shoulder); check('elbow', a.elbow, turnedOut ? ARM_TURNED_OUT : lim.elbow); check('wrist', a.wrist); }
  for (const l of [p.leg, p.legF]) { check('hip', l.hip); check('knee', l.knee); check('ankle', l.ankle); }
  return out;
}
