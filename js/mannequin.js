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

/** The three builds are one builder with different proportions (DECISIONS #125).
 *  shoulder, waist, hip (joint), pelvis: half-widths in metres. chest: chest
 *  breadth. limb: limb girth. mass: muscle volume. stature: overall scale.
 *  bust: 0–1, a soft contour on the lower chest, as on anatomy charts.
 *  Male: broad shoulders over narrow hips, little waist, more muscle, taller.
 *  Female: narrower shoulders over wider hips, a defined waist, a little less
 *  muscle and height. Neutral is exactly midway. */
const MALE = { shoulder: 0.235, chest: 1.12, waist: 0.138, hip: 0.09, pelvis: 0.142, limb: 1.14, mass: 1.16, stature: 1.04, bust: 0 };
const FEMALE = { shoulder: 0.17, chest: 0.9, waist: 0.1, hip: 0.118, pelvis: 0.192, limb: 0.88, mass: 0.88, stature: 0.95, bust: 1 };
const midway = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, (a[k] + b[k]) / 2]));
export const MANNEQUIN_FIGURES = Object.freeze({ neutral: Object.freeze(midway(MALE, FEMALE)), male: Object.freeze(MALE), female: Object.freeze(FEMALE) });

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
  const k = figureOf(figure).stature;
  return { circle: { c: [0, VITRUVIAN.navelY * k], r: sk.radius * k }, square: { x0: (-HEIGHT / 2) * k, x1: (HEIGHT / 2) * k, y0: 0, y1: HEIGHT * k } };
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
  const { chest: K, waist: W, pelvis: P, limb: L, shoulder: SH, mass: Q, bust: BU } = f;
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
    S(null, [0, 1.24, -0.004], [W + 0.06, 0.27, 0.112], { e: [0.7, 0.85], taper: 0.2 + (SH - 0.2) * 3 }), // torso: a V over a defined waist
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
    S('upper-chest', [0.088 * K, 1.392, 0.08], [0.09 * K, 0.044, 0.04], { e: [0.55, 0.85], taper: -0.1 }),
    S('lower-chest', [0.086 * K, 1.326 - 0.012 * BU, 0.084 + 0.012 * BU], [0.088 * K, 0.042 + 0.012 * BU, 0.042 + 0.022 * BU], { e: [0.6 + 0.3 * BU, 0.85], taper: 0.15 }),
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
    S('adductors', at(leg, thigh * 0.28, 0.04 * L, -0.045 * L * Q), [0.034, thigh * 0.34, 0.04], { ...ab(leg), taper: -0.4 }),
    S('calves', at(shinF, shin * 0.3, -0.034 * L), [0.046 * L, shin * 0.3, 0.046 * L], { ...ab(shinF), taper: -0.35 })
  ];
  const all = [...centre, ...side.flatMap((p) => [p, mirror(p)])];
  return all.map((p) => sized(p, Q, f.stature));
}

/** Muscle volume thickens a muscle form across (not along) its long axis;
 *  stature scales the whole figure from the soles. */
function sized(part, mass, k) {
  const m = part.muscle && part.kind === 'super' ? [part.r[0] * mass, part.r[1], part.r[2] * mass] : part.r;
  if (part.kind === 'super') return { ...part, c: scale(part.c, k), r: scale(m, k) };
  return { ...part, a: scale(part.a, k), b: scale(part.b, k), ra: part.ra * k, rb: part.rb * k };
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
const BOUNDS = new WeakMap();
function bounds(part) {
  if (BOUNDS.has(part)) return BOUNDS.get(part);
  let b;
  if (part.kind === 'super') {
    const s = 1 + Math.abs(part.taper);
    b = { c: part.c, r: Math.hypot(part.r[0] * s, part.r[1], part.r[2] * s) * 1.01 };
  } else {
    b = { c: scale(add(part.a, part.b), 0.5), r: Math.hypot(...sub(part.b, part.a)) / 2 + Math.max(part.ra, part.rb) + 1e-3 };
  }
  BOUNDS.set(part, b);
  return b;
}

/* ---------- mesh ---------- */

export const MESH = Object.freeze({ maxLat: 14, minLat: 8, stride: 8 });

/** Grid density for a part: big forms get more rows than a hand or a delt. */
function density(part) {
  const size = part.kind === 'super' ? Math.max(...part.r) : Math.hypot(...sub(part.b, part.a)) / 2 + Math.max(part.ra, part.rb);
  const lat = Math.max(MESH.minLat, Math.min(MESH.maxLat, 2 * Math.round(size * 32)));
  return { lat, lon: Math.round(lat * 1.5) };
}

/** Surface points and normals of one part, as a rows × (lon + 1) grid, flat arrays. */
function partGrid(part) {
  const { lat, lon } = density(part);
  const pts = []; const nrm = [];
  if (part.kind === 'super') {
    const [X, Y, Z] = part.basis;
    const [rx, ry, rz] = part.r; const [e1, e2] = part.e;
    const h = 1e-4;
    const l = [0, 0, 0];
    for (let i = 0; i <= lat; i += 1) {
      const v = Math.PI / 2 - (i / lat) * Math.PI;
      const cv = spow(Math.cos(v), e1); const sv = spow(Math.sin(v), e1);
      for (let j = 0; j <= lon; j += 1) {
        const u = -Math.PI + (j / lon) * Math.PI * 2;
        const ly = ry * sv;
        const s = taperAt(part, ly);
        const lx = rx * s * cv * spow(Math.cos(u), e2);
        const lz = rz * s * cv * spow(Math.sin(u), e2);
        // The normal is the inside–outside function's gradient: smooth everywhere, poles included.
        l[0] = lx; l[1] = ly; l[2] = lz;
        const f0 = superF(part, l);
        l[0] = lx + h; const gx = superF(part, l) - f0; l[0] = lx;
        l[1] = ly + h; const gy = superF(part, l) - f0; l[1] = ly;
        l[2] = lz + h; const gz = superF(part, l) - f0;
        let nx = X[0] * gx + Y[0] * gy + Z[0] * gz;
        let ny = X[1] * gx + Y[1] * gy + Z[1] * gz;
        let nz = X[2] * gx + Y[2] * gy + Z[2] * gz;
        let len = Math.hypot(nx, ny, nz);
        if (len < 1e-12) { const sg = Math.sign(ly) || 1; nx = Y[0] * sg; ny = Y[1] * sg; nz = Y[2] * sg; len = 1; }
        pts.push(part.c[0] + X[0] * lx + Y[0] * ly + Z[0] * lz, part.c[1] + X[1] * lx + Y[1] * ly + Z[1] * lz, part.c[2] + X[2] * lx + Y[2] * ly + Z[2] * lz);
        nrm.push(nx / len, ny / len, nz / len);
      }
    }
    return { pts, nrm, rows: lat + 1, lon };
  }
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
      const a = Math.cos(v) * Math.cos(u); const b = Math.sin(v); const c = Math.cos(v) * Math.sin(u);
      const d = [fr.x[0] * a + fr.u[0] * b + fr.f[0] * c, fr.x[1] * a + fr.u[1] * b + fr.f[1] * c, fr.x[2] * a + fr.u[2] * b + fr.f[2] * c];
      pts.push(end[0] + d[0] * r, end[1] + d[1] * r, end[2] + d[2] * r);
      nrm.push(d[0], d[1], d[2]);
    }
  }
  return { pts, nrm, rows: lat + 2, lon };
}

const OCCLUSION = Object.freeze({ probe: 0.018, shade: 0.62 });

/** Crease shading: whether the space just off a vertex is inside another part. */
function occlusion(q, self, near) {
  for (const other of near) {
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
 * 1 (into MUSCLES, or −1 for a body piece), crease shading 1 (OCCLUSION.shade
 * or 1). Winding is counter-clockwise seen from outside, for every part.
 */
export function mannequinMesh(parts) {
  const { stride } = MESH;
  const verts = []; const index = [];
  const q = [0, 0, 0];
  for (const part of parts) {
    const m = part.muscle ? MUSCLES.indexOf(part.muscle) : -1;
    const base = verts.length / stride;
    const { pts, nrm, rows, lon } = partGrid(part);
    // Only parts whose bounds touch this one's can shade its creases.
    const pb = bounds(part);
    const near = parts.filter((o) => o !== part && Math.hypot(...sub(bounds(o).c, pb.c)) < bounds(o).r + pb.r + OCCLUSION.probe);
    for (let k = 0; k < pts.length; k += 3) {
      q[0] = pts[k] + nrm[k] * OCCLUSION.probe; q[1] = pts[k + 1] + nrm[k + 1] * OCCLUSION.probe; q[2] = pts[k + 2] + nrm[k + 2] * OCCLUSION.probe;
      verts.push(pts[k], pts[k + 1], pts[k + 2], nrm[k], nrm[k + 1], nrm[k + 2], m, occlusion(q, part, near));
    }
    const P = (k) => [pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]];
    // Orient every part the same way: check one well-shaped triangle on the side.
    const i0 = Math.floor(rows / 2) * (lon + 1) + 1;
    const [p0, p1, p2] = [P(i0), P(i0 + lon + 2), P(i0 + 1)];
    const flip = dot(cross(sub(p1, p0), sub(p2, p0)), [nrm[i0 * 3], nrm[i0 * 3 + 1], nrm[i0 * 3 + 2]]) < 0;
    for (let i = 0; i < rows - 1; i += 1) {
      for (let j = 0; j < lon; j += 1) {
        const a = base + i * (lon + 1) + j; const b2 = a + lon + 1;
        if (flip) index.push(a, b2 + 1, b2, a, a + 1, b2 + 1);
        else index.push(a, b2, b2 + 1, a, b2 + 1, a + 1);
      }
    }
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
