/* The 3D muscle map — pure geometry. One figure builder at Vitruvian
 * proportions (about eight heads tall, arm span equal to height, the navel at
 * the centre of the circle), with male, female and neutral as parameter sets
 * on it. Each muscle group is one or a mirrored pair of sculpted forms
 * (tapered superellipsoids, overlapping), plus plain "body" pieces (head,
 * neck, torso, joints, hands, feet) that carry no muscle. Generated in code at
 * load: no model file, no library, no voxels or marching cubes.
 *
 * Two poses share the builder: 'square' (arms level, feet together, the pose
 * the muscle map shows) and 'circle' (arms raised, legs apart: the Ink style's
 * ghosted second pose).
 *
 * Coordinates: metres-ish, y up, the figure faces +z, feet at y = 0.
 * The camera orbits the figure (yaw about y, pitch about x), so a picking ray
 * is built straight in world space and the parts never move.
 *
 * Covered by tests/mannequin.test.js. Rendered by js/mannequin-gl.js.
 */

import { MUSCLES } from './exercises-seed.js';

export const HEIGHT = 1.8;

/** The canon every figure shares. Heights in metres from the soles. */
export const VITRUVIAN = Object.freeze({
  heads: 8,                    // head (chin to crown) = height / 8
  navelY: 1.08,                // the circle's centre
  shoulderY: 1.47,
  hipY: 0.92,
  kneeY: 0.5,
  ankleY: 0.08,
  spreadDeg: 14,               // the circle pose's legs apart, as in the drawing
  arm: [0.42, 0.33, 0.25]      // upper arm, forearm, hand: shares of shoulder → fingertip
});

/** Proportions only: the three figures are the same builder with different widths. */
export const MANNEQUIN_FIGURES = Object.freeze({
  neutral: { shoulder: 0.2, chest: 1, waist: 0.135, hip: 0.1, pelvis: 0.155, limb: 1 },
  male: { shoulder: 0.215, chest: 1.08, waist: 0.14, hip: 0.095, pelvis: 0.148, limb: 1.08 },
  female: { shoulder: 0.185, chest: 0.94, waist: 0.12, hip: 0.11, pelvis: 0.17, limb: 0.92 }
});

export const POSES = Object.freeze(['square', 'circle']);

/* ---------- vectors ---------- */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const along = (p, ...terms) => terms.reduce((acc, [v, k]) => add(acc, scale(v, k)), p);
const DEG = Math.PI / 180;
const IDENTITY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const FWD = [0, 0, 1];

/* ---------- skeleton ---------- */

const figureOf = (figure) => MANNEQUIN_FIGURES[figure] || MANNEQUIN_FIGURES.neutral;

/** The joints of the right-hand side (+x) for a figure and pose, plus the
 *  points the canon is checked against. */
export function skeleton(figure = 'neutral', pose = 'square') {
  const f = figureOf(figure);
  const armLen = HEIGHT / 2 - f.shoulder;                    // span = height, by construction
  const [ua, fa, ha] = VITRUVIAN.arm.map((k) => k * armLen);
  const shoulder = [f.shoulder, VITRUVIAN.shoulderY, 0];
  const hip = [f.hip, VITRUVIAN.hipY, 0];
  const legLen = VITRUVIAN.hipY;                             // hip → sole
  const navel = [0, VITRUVIAN.navelY, 0];

  const spread = pose === 'circle' ? VITRUVIAN.spreadDeg * DEG : 0;
  const legDir = [Math.sin(spread), -Math.cos(spread), 0];
  const sole = along(hip, [legDir, legLen]);
  const radius = Math.hypot(sole[0] - navel[0], sole[1] - navel[1]);
  // Circle pose: raise the arm until the fingertip touches the same circle.
  let raise = 0;
  if (pose === 'circle') {
    let lo = 0; let hi = 80 * DEG;
    const reach = (a) => Math.hypot(shoulder[0] + armLen * Math.cos(a) - navel[0], shoulder[1] + armLen * Math.sin(a) - navel[1]);
    for (let i = 0; i < 40; i += 1) { const mid = (lo + hi) / 2; if (reach(mid) < radius) lo = mid; else hi = mid; }
    raise = (lo + hi) / 2;
  }
  const armDir = [Math.cos(raise), Math.sin(raise), 0];
  const elbow = along(shoulder, [armDir, ua]);
  const wrist = along(elbow, [armDir, fa]);
  const fingertip = along(wrist, [armDir, ha]);
  const knee = along(hip, [legDir, (VITRUVIAN.hipY - VITRUVIAN.kneeY)]);
  const ankle = along(hip, [legDir, (VITRUVIAN.hipY - VITRUVIAN.ankleY)]);
  return {
    shoulder, elbow, wrist, fingertip, armDir, lengths: { upper: ua, fore: fa, hand: ha, thigh: VITRUVIAN.hipY - VITRUVIAN.kneeY, shin: VITRUVIAN.kneeY - VITRUVIAN.ankleY },
    hip, knee, ankle, sole, legDir, navel,
    crown: HEIGHT, chin: HEIGHT - HEIGHT / VITRUVIAN.heads, radius, raise, spread
  };
}

/** The Ink style's circle and square, in the figure's plane (z = 0). The
 *  circle is centred on the navel and passes through the circle pose's
 *  fingertips and soles; the square is height × span, on the soles. */
export function vitruvianFrame(figure = 'neutral') {
  const sk = skeleton(figure, 'circle');
  return { circle: { c: [0, VITRUVIAN.navelY], r: sk.radius }, square: { x0: -HEIGHT / 2, x1: HEIGHT / 2, y0: 0, y1: HEIGHT } };
}

/* ---------- parts ---------- */

/** A sculpted form: a superellipsoid (radii r along its basis X, Y, Z; Y is
 *  its long axis; exponents e = [north–south, east–west], 1 = round, lower =
 *  boxier) whose cross-section tapers along Y by `taper`. */
const S = (muscle, c, r, { basis = IDENTITY, e = [1, 1], taper = 0, limb = false } = {}) => ({ kind: 'super', muscle, c, r, basis, e, taper, limb });
/** A tapered capsule (round cone) from a (radius ra) to b (radius rb). */
const T = (muscle, a, b, ra, rb, { limb = false } = {}) => ({ kind: 'cone', muscle, a, b, ra, rb, limb });

/** A limb segment's frame: Y along the bone, Z forward, X the third axis. */
function frame(origin, dir) {
  const u = norm(dir);
  const x = norm(cross(FWD, u));
  return { origin, u, x, f: cross(u, x), basis: [x, u, cross(x, u)] };
}
/** A point in a segment's frame: `t` metres along the bone, `df` forward, `dx` across. */
const at = (fr, t, df = 0, dx = 0) => along(fr.origin, [fr.u, t], [fr.f, df], [fr.x, dx]);

function mirror(part) {
  const m = (v) => [-v[0], v[1], v[2]];
  return part.kind === 'super'
    ? { ...part, c: m(part.c), basis: part.basis.map(m) }
    : { ...part, a: m(part.a), b: m(part.b) };
}

/** Every part of a figure in a pose. `muscle` is a MUSCLES id, or null for a
 *  body piece; `limb` marks the parts the two poses move (the ghost draws only those). */
export function mannequinParts(figure = 'neutral', pose = 'square') {
  const f = figureOf(figure);
  const sk = skeleton(figure, pose);
  const { chest: K, waist: W, pelvis: P, limb: L, shoulder: SH } = f;
  const { upper, fore, hand, thigh, shin } = sk.lengths;
  const arm = frame(sk.shoulder, sk.armDir);
  const fore_ = frame(sk.elbow, sk.armDir);
  const handF = frame(sk.wrist, sk.armDir);
  const leg = frame(sk.hip, sk.legDir);
  const shinF = frame(sk.knee, sk.legDir);
  const limb = { limb: true };
  const ab = (fr) => ({ basis: fr.basis, limb: true });

  // The right-hand side; centre pieces are listed once, the rest mirrored.
  const centre = [
    S(null, [0, HEIGHT - HEIGHT / 16, 0.005], [0.083, HEIGHT / 16, 0.1], { e: [0.9, 1] }),          // head: H/8 tall
    T(null, [0, 1.48, -0.012], [0, 1.6, 0], 0.06, 0.05),                                           // neck
    S(null, [0, 1.24, -0.004], [W + 0.06, 0.27, 0.112], { e: [0.7, 0.85], taper: 0.2 }),           // torso
    S(null, [0, 0.96, 0], [P + 0.012, 0.11, 0.108], { e: [0.7, 0.85], taper: -0.12 }),                        // pelvis
    S('abs', [0, 1.12, 0.087], [0.07, 0.15, 0.034], { e: [0.45, 0.75], taper: 0.12 }),
    S('lower-back', [0, 1.045, -0.083], [0.088, 0.085, 0.034], { e: [0.55, 0.85] })
  ];
  const side = [
    // Body pieces of a limb.
    S(null, sk.shoulder, [0.052, 0.052, 0.052], ab(arm)),                                           // shoulder ball
    T(null, sk.shoulder, sk.elbow, 0.045 * L, 0.036 * L, limb),                                    // upper-arm core
    S(null, sk.elbow, [0.036 * L, 0.04, 0.036 * L], ab(fore_)),                                    // elbow
    S(null, at(handF, hand * 0.5), [0.046, hand * 0.5, 0.019], { ...ab(handF), e: [0.7, 0.8] }),   // hand, palm forward
    T(null, sk.hip, sk.knee, 0.078 * L, 0.055 * L, limb),                                            // thigh core
    S(null, sk.knee, [0.05 * L, 0.05, 0.052 * L], ab(shinF)),                                      // knee
    T(null, sk.knee, sk.ankle, 0.05 * L, 0.032 * L, limb),                                         // shin
    S(null, along(sk.ankle, [sk.legDir, 0.035], [FWD, 0.06]), [0.04, 0.035, 0.11], { e: [0.7, 0.9], limb: true, basis: [shinF.x, shinF.u, shinF.f] }), // foot

    // Torso muscle groups.
    S('chest', [0.088 * K, 1.36, 0.083], [0.09 * K, 0.072, 0.042], { e: [0.55, 0.85], taper: -0.15 }),
    S('obliques', [W + 0.018, 1.12, 0.035], [0.034, 0.115, 0.062], { e: [0.8, 0.9], taper: 0.2 }),
    S('upper-back-lats', [0.098, 1.27, -0.075], [0.092 + (SH - 0.2) * 0.4, 0.165, 0.045], { e: [0.7, 0.9], taper: 0.38 }),
    S('traps', [0.085, 1.5, -0.03], [0.04, 0.085 + (SH - 0.2) * 0.4, 0.04], { basis: frame([0, 0, 0], [SH - 0.03, -0.07, 0]).basis, e: [0.8, 0.9], taper: -0.3 }),
    S('traps', [0.035, 1.37, -0.088], [0.045, 0.1, 0.026], { e: [0.7, 0.9], taper: 0.4 }),
    S('glutes', [P * 0.5, 0.885, -0.087], [0.082, 0.088, 0.062], { e: [0.9, 1] }),
    S('hip-flexors', [f.hip * 0.8, 0.905, 0.083], [0.042, 0.055, 0.032], { e: [0.9, 1], taper: 0.2 }),

    // Shoulders, carried by the upper arm.
    S('front-delts', at(arm, 0.025, 0.045, 0.012), [0.05, 0.062, 0.034], ab(arm)),
    S('side-delts', at(arm, 0.03, 0, 0.048), [0.04, 0.07, 0.055], ab(arm)),
    S('rear-delts', at(arm, 0.025, -0.045, 0.012), [0.05, 0.062, 0.034], ab(arm)),

    // Arms.
    S('biceps', at(arm, upper * 0.55, 0.026 * L), [0.034 * L, upper * 0.36, 0.032 * L], { ...ab(arm), taper: -0.1 }),
    S('triceps', at(arm, upper * 0.5, -0.028 * L), [0.037 * L, upper * 0.42, 0.034 * L], { ...ab(arm), taper: -0.25 }),
    S('forearms', at(fore_, fore * 0.47), [0.037 * L, fore * 0.52, 0.035 * L], { ...ab(fore_), taper: -0.35 }),

    // Legs.
    S('quads', at(leg, thigh * 0.5, 0.034 * L, 0.006), [0.066 * L, thigh * 0.52, 0.057 * L], { ...ab(leg), taper: -0.22 }),
    S('hamstrings', at(leg, thigh * 0.52, -0.036 * L), [0.06 * L, thigh * 0.47, 0.052 * L], { ...ab(leg), taper: -0.18 }),
    S('adductors', at(leg, thigh * 0.28, 0.04, -0.045), [0.034, thigh * 0.34, 0.04], { ...ab(leg), taper: -0.4 }),
    S('calves', at(shinF, shin * 0.3, -0.034 * L), [0.046 * L, shin * 0.3, 0.046 * L], { ...ab(shinF), taper: -0.35 })
  ];
  return [...centre, ...side.flatMap((p) => [p, mirror(p)])];
}

/** Marble's plinth: a stone block under the soles. Not a body part and never picked. */
export const PLINTH = Object.freeze(S(null, [0, -0.11, 0], [0.46, 0.11, 0.34], { e: [0.18, 0.25] }));

/* ---------- implicit tests (inside / outside) ---------- */

const spow = (w, e) => Math.sign(w) * Math.abs(w) ** e;

function toLocal(part, p) {
  const q = sub(p, part.c);
  return [dot(q, part.basis[0]), dot(q, part.basis[1]), dot(q, part.basis[2])];
}

const taperAt = (part, y) => Math.max(0.15, 1 + part.taper * Math.min(Math.max(y / part.r[1], -1), 1));

/** The superellipsoid's inside–outside function in local coordinates (< 1 inside). */
function superF(part, [lx, ly, lz]) {
  const s = taperAt(part, ly);
  const [rx, ry, rz] = part.r;
  const [e1, e2] = part.e;
  const x = Math.abs(lx / (rx * s)); const y = Math.abs(ly / ry); const z = Math.abs(lz / (rz * s));
  return (x ** (2 / e2) + z ** (2 / e2)) ** (e2 / e1) + y ** (2 / e1);
}

/* Round-cone signed distance (I. Quilez). */
function roundCone(p, a, b, r1, r2) {
  const ba = sub(b, a); const l2 = dot(ba, ba); const rr = r1 - r2; const a2 = l2 - rr * rr; const il2 = 1 / l2;
  const pa = sub(p, a); const y = dot(pa, ba); const z = y - l2;
  const xv = sub(scale(pa, l2), scale(ba, y)); const x2 = dot(xv, xv); const y2 = y * y * l2; const z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

export function inside(part, p) {
  return part.kind === 'super' ? superF(part, toLocal(part, p)) < 1 : roundCone(p, part.a, part.b, part.ra, part.rb) < 0;
}

/** A sphere that holds the whole part, for quick rejection. */
function bounds(part) {
  if (part.bounds) return part.bounds;
  let b;
  if (part.kind === 'super') {
    const s = 1 + Math.abs(part.taper);
    b = { c: part.c, r: Math.hypot(part.r[0] * s, part.r[1], part.r[2] * s) * 1.01 };
  } else {
    b = { c: scale(add(part.a, part.b), 0.5), r: Math.hypot(...sub(part.b, part.a)) / 2 + Math.max(part.ra, part.rb) + 1e-3 };
  }
  Object.defineProperty(part, 'bounds', { value: b, enumerable: false });
  return b;
}

/* ---------- mesh ---------- */

export const MESH = Object.freeze({ lat: 14, lon: 22, stride: 8 });

/** Surface points and normals of one part, as a (lat + 1) × (lon + 1) grid. */
function partGrid(part) {
  const { lat, lon } = MESH;
  const pts = []; const nrm = [];
  if (part.kind === 'super') {
    const [X, Y, Z] = part.basis;
    const [rx, ry, rz] = part.r; const [e1, e2] = part.e;
    const h = 1e-4;
    for (let i = 0; i <= lat; i += 1) {
      const v = Math.PI / 2 - (i / lat) * Math.PI;
      for (let j = 0; j <= lon; j += 1) {
        const u = -Math.PI + (j / lon) * Math.PI * 2;
        const ly = ry * spow(Math.sin(v), e1);
        const s = taperAt(part, ly);
        const lx = rx * s * spow(Math.cos(v), e1) * spow(Math.cos(u), e2);
        const lz = rz * s * spow(Math.cos(v), e1) * spow(Math.sin(u), e2);
        const l = [lx, ly, lz];
        // The normal is the inside–outside function's gradient: smooth everywhere, poles included.
        const f0 = superF(part, l);
        const g = [0, 1, 2].map((k) => { const a = [...l]; a[k] += h; return superF(part, a) - f0; });
        let n = along([0, 0, 0], [X, g[0]], [Y, g[1]], [Z, g[2]]);
        if (Math.hypot(...n) < 1e-12) n = along([0, 0, 0], [Y, Math.sign(ly) || 1]);
        pts.push(along(part.c, [X, lx], [Y, ly], [Z, lz]));
        nrm.push(norm(n));
      }
    }
  } else {
    // A tapered capsule: the top hemisphere round b, the bottom round a, the
    // equator row repeated so the side is one clean cone.
    const fr = frame(part.a, sub(part.b, part.a));
    const half = lat / 2;
    for (let i = 0; i <= lat + 1; i += 1) {
      const top = i <= half;
      const v = top ? Math.PI / 2 - (i / half) * (Math.PI / 2) : -((i - half - 1) / half) * (Math.PI / 2);
      const end = top ? part.b : part.a; const r = top ? part.rb : part.ra;
      for (let j = 0; j <= lon; j += 1) {
        const u = -Math.PI + (j / lon) * Math.PI * 2;
        const d = along([0, 0, 0], [fr.x, Math.cos(v) * Math.cos(u)], [fr.u, Math.sin(v)], [fr.f, Math.cos(v) * Math.sin(u)]);
        pts.push(along(end, [d, r]));
        nrm.push(d);
      }
    }
  }
  return { pts, nrm, rows: part.kind === 'super' ? lat + 1 : lat + 2 };
}

const OCCLUSION = Object.freeze({ probe: 0.018, shade: 0.62 });

/** Crease shading: how much of the space just off a vertex is inside another part. */
function occlusion(p, n, self, parts) {
  const q = [p[0] + n[0] * OCCLUSION.probe, p[1] + n[1] * OCCLUSION.probe, p[2] + n[2] * OCCLUSION.probe];
  for (const other of parts) {
    if (other === self) continue;
    const b = bounds(other);
    const dx = q[0] - b.c[0]; const dy = q[1] - b.c[1]; const dz = q[2] - b.c[2];
    if (dx * dx + dy * dy + dz * dz > b.r * b.r) continue;
    if (inside(other, q)) return OCCLUSION.shade;
  }
  return 1;
}

/**
 * Indexed triangles for every part. Vertex: position 3, normal 3, muscle index
 * 1 (into MUSCLES, or −1 for a body piece), ambient occlusion 1 (OCCLUSION.shade or 1).
 * Winding is counter-clockwise seen from outside, for every part.
 */
export function mannequinMesh(parts) {
  const { lon, stride } = MESH;
  const verts = []; const index = [];
  for (const part of parts) {
    const m = part.muscle ? MUSCLES.indexOf(part.muscle) : -1;
    const base = verts.length / stride;
    const { pts, nrm, rows } = partGrid(part);
    pts.forEach((p, k) => verts.push(p[0], p[1], p[2], nrm[k][0], nrm[k][1], nrm[k][2], m, occlusion(p, nrm[k], part, parts)));
    const tris = [];
    for (let i = 0; i < rows - 1; i += 1) {
      for (let j = 0; j < lon; j += 1) {
        const a = i * (lon + 1) + j; const b = a + lon + 1;
        tris.push([a, b, b + 1], [a, b + 1, a + 1]);
      }
    }
    // Orient every part the same way: check one well-shaped triangle on the side.
    const probe = tris[Math.floor(rows / 2) * lon * 2 + 1] || tris[0];
    const [p0, p1, p2] = probe.map((k) => pts[k]);
    const flip = dot(cross(sub(p1, p0), sub(p2, p0)), nrm[probe[0]]) < 0;
    for (const [a, b, c] of tris) index.push(base + a, base + (flip ? c : b), base + (flip ? b : c));
  }
  return { data: new Float32Array(verts), index: new Uint32Array(index) };
}

/* ---------- camera and picking ---------- */

export const FOV = (32 * Math.PI) / 180;
/** Marble's resting view on Progress: three-quarter front. Ink rests facing front. */
export const THREE_QUARTER_YAW = -0.62;
/** What the camera keeps in view: the Ink circle and square, or the Marble plinth. */
export const FRAMING = Object.freeze({ centreY: 1.0, halfH: 1.24, halfW: 1.18 });
export const CENTRE_Y = FRAMING.centreY;

/** Where the camera sits for a heading (yaw) and tilt (pitch), looking at the figure's middle. */
export function cameraPose(yaw, pitch, aspect = 1) {
  const t = Math.tan(FOV / 2);
  const dist = Math.max(FRAMING.halfH / t, FRAMING.halfW / (t * Math.max(aspect, 0.2)));
  const target = [0, FRAMING.centreY, 0];
  const eye = add(target, [Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist]);
  const forward = norm(sub(target, eye));
  const right = norm(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  return { eye, target, forward, right, up, dist };
}

/** The world-space ray through a point given in normalised device coordinates (−1…1, y up). */
export function rayThrough(pose, ndcX, ndcY, aspect) {
  const t = Math.tan(FOV / 2);
  const dir = norm(add(pose.forward, add(scale(pose.right, ndcX * t * aspect), scale(pose.up, ndcY * t))));
  return { origin: pose.eye, dir };
}

const PICK_STEPS = 48;

/** The nearest distance along a ray at which it enters a part, or Infinity. */
function hitPart(part, { origin, dir }) {
  const b = bounds(part);
  const oc = sub(origin, b.c);
  const bb = dot(oc, dir); const cc = dot(oc, oc) - b.r * b.r;
  const disc = bb * bb - cc;
  if (disc < 0) return Infinity;
  const t0 = Math.max(-bb - Math.sqrt(disc), 0); const t1 = -bb + Math.sqrt(disc);
  if (t1 <= 0) return Infinity;
  const dt = (t1 - t0) / PICK_STEPS;
  let prev = t0;
  for (let k = 0; k <= PICK_STEPS; k += 1) {
    const t = t0 + k * dt;
    if (inside(part, along(origin, [dir, t]))) {
      let lo = prev; let hi = t;
      for (let i = 0; i < 12; i += 1) { const mid = (lo + hi) / 2; if (inside(part, along(origin, [dir, mid]))) hi = mid; else lo = mid; }
      return hi;
    }
    prev = t;
  }
  return Infinity;
}

/** The muscle group under a ray, or null (a body piece in front, or nothing). */
export function pickMuscle(parts, ray) {
  let best = Infinity; let muscle = null;
  for (const part of parts) {
    const t = hitPart(part, ray);
    if (t < best) { best = t; muscle = part.muscle; }
  }
  return muscle;
}

/** Where a world point sits on screen, for tests and screenshots. */
export function projectToNDC(pose, point, aspect) {
  const v = sub(point, pose.eye);
  const z = dot(v, pose.forward);
  const t = Math.tan(FOV / 2);
  return [dot(v, pose.right) / (z * t * aspect), dot(v, pose.up) / (z * t)];
}

/** A point on the part's surface facing a view direction (from the figure
 *  toward the camera): for a test's tap, aimed at what a person would touch. */
export function partCentre(part, toward = null) {
  const c = part.kind === 'super' ? part.c : scale(add(part.a, part.b), 0.5);
  if (!toward) return c;
  const d = norm(toward);
  let lo = 0; let hi = 0.5;
  for (let i = 0; i < 30; i += 1) { const mid = (lo + hi) / 2; if (inside(part, along(c, [d, mid]))) lo = mid; else hi = mid; }
  return along(c, [d, lo * 0.85]);
}
