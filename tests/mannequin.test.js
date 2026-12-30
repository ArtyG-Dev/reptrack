import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { MUSCLES } from '../js/exercises-seed.js';
import {
  MANNEQUIN_FIGURES, VITRUVIAN, HEIGHT, MESH, PLINTH, mannequinParts, mannequinMesh, skeleton, vitruvianFrame,
  cameraPose, rayThrough, pickMuscle, projectToNDC, partCentre, inside, THREE_QUARTER_YAW
} from '../js/mannequin.js';

const FIGURES = Object.keys(MANNEQUIN_FIGURES);
const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

test('three figures, neutral included: parameter sets on one builder, differing only in proportions', () => {
  assert.deepEqual([...FIGURES].sort(), ['female', 'male', 'neutral']);
  const shape = (f, pose) => mannequinParts(f, pose).map((p) => `${p.kind}:${p.muscle}:${p.limb}`);
  for (const pose of ['square', 'circle']) {
    assert.deepEqual(shape('male', pose), shape('neutral', pose));
    assert.deepEqual(shape('female', pose), shape('neutral', pose));
  }
  assert.notDeepEqual(mannequinParts('male'), mannequinParts('female'));
});

test('the builds read differently: male broad over narrow hips and taller, female narrower over wider hips with a waist, neutral midway', () => {
  const M = MANNEQUIN_FIGURES.male; const F = MANNEQUIN_FIGURES.female; const N = MANNEQUIN_FIGURES.neutral;
  for (const k of Object.keys(M)) assert.ok(close(N[k], (M[k] + F[k]) / 2), `neutral ${k} is midway`);
  const ratio = (f) => f.shoulder / f.pelvis;
  assert.ok(ratio(M) > 1.5 && ratio(F) < 1, `shoulder-to-hip ${ratio(M).toFixed(2)} vs ${ratio(F).toFixed(2)}`);
  assert.ok(F.waist / F.pelvis < M.waist / M.pelvis - 0.3, 'a more defined waist');
  assert.ok(M.stature > N.stature && N.stature > F.stature && M.mass > F.mass);
  const top = (f) => Math.max(...mannequinParts(f).map((p) => (p.kind === 'super' ? p.c[1] + p.r[1] : 0)));
  assert.ok(top('male') > top('neutral') && top('neutral') > top('female'), 'heights differ');
  const lowerChest = (f) => mannequinParts(f).find((p) => p.muscle === 'lower-chest');
  assert.ok(lowerChest('female').r[2] > lowerChest('male').r[2], 'a soft chest contour on the female build');
});

test('Vitruvian canon: eight heads tall, arm span equals height, the navel centres the circle', () => {
  for (const f of FIGURES) {
    const sq = skeleton(f, 'square');
    assert.ok(close(sq.crown - sq.chin, HEIGHT / 8), `${f}: head is an eighth of the height`);
    assert.ok(close(2 * sq.fingertip[0], HEIGHT), `${f}: arm span ${2 * sq.fingertip[0]} = height`);
    assert.ok(close(sq.sole[1], 0), `${f}: soles on the ground, on the square's base`);
    assert.ok(close(sq.fingertip[1], VITRUVIAN.shoulderY), `${f}: arms level in the square pose`);

    // The frame scales with the figure's stature, like its parts.
    const k = MANNEQUIN_FIGURES[f].stature;
    const { circle, square } = vitruvianFrame(f);
    assert.deepEqual(circle.c, [0, VITRUVIAN.navelY * k], 'the circle is centred on the navel');
    assert.ok(close(square.x1 - square.x0, HEIGHT * k) && close(square.y1 - square.y0, HEIGHT * k), 'the square is height × span');
    const ci = skeleton(f, 'circle');
    const r = (p) => Math.hypot(p[0] * k - circle.c[0], p[1] * k - circle.c[1]);
    assert.ok(close(r(ci.sole), circle.r, 1e-9), `${f}: the circle pose's soles touch the circle`);
    assert.ok(close(r(ci.fingertip), circle.r, 1e-6), `${f}: and so do its fingertips`);
    assert.ok(ci.raise > 0.4 && ci.raise < 0.8, 'arms raised');
    assert.ok(ci.spread > 0, 'legs apart');
  }
});

test('one selectable piece (or a mirrored pair) per muscle group, only canonical groups, sculpted forms', () => {
  for (const f of FIGURES) {
    const parts = mannequinParts(f);
    const groups = new Set(parts.map((p) => p.muscle).filter(Boolean));
    assert.deepEqual([...groups].sort(), [...MUSCLES].sort(), f);
    for (const m of MUSCLES) {
      const pieces = parts.filter((p) => p.muscle === m);
      assert.ok(pieces.length >= 1 && pieces.length <= 4, `${m}: ${pieces.length} pieces`);
      assert.ok(pieces.every((p) => p.kind === 'super'), `${m} is a sculpted superellipsoid form`);
    }
    assert.ok(parts.some((p) => p.muscle === null), 'plus plain body pieces');
    assert.ok(parts.some((p) => p.kind === 'super' && (p.e[0] < 1 || p.taper !== 0)), 'superellipsoids and tapers, not plain ellipsoids');
    assert.ok(parts.some((p) => p.kind === 'cone' && p.ra !== p.rb), 'tapered capsules');
  }
});

test('the mesh is indexed, finite, wound outward, and tags every vertex with its group and crease shading', () => {
  const { data, index } = mannequinMesh(mannequinParts('neutral'));
  const S = MESH.stride;
  assert.equal(data.length % S, 0);
  assert.ok(data.every(Number.isFinite));
  assert.ok(index.every((i) => i < data.length / S));
  const tags = new Set();
  const ao = new Set();
  for (let i = 0; i < data.length; i += S) { tags.add(data[i + 6]); ao.add(data[i + 7]); }
  assert.deepEqual([...tags].sort((a, b) => a - b), [-1, ...MUSCLES.map((_, i) => i)]);
  assert.ok(ao.size > 1 && [...ao].every((v) => v > 0 && v <= 1), 'crease shading present');
  // Outward winding: the summed signed volume of every part is positive.
  const v = (k) => [data[k * S], data[k * S + 1], data[k * S + 2]];
  let vol = 0;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [v(index[t]), v(index[t + 1]), v(index[t + 2])];
    vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  assert.ok(vol > 0, `outward (${vol})`);
  // The plinth is its own mesh, never part of the figure.
  assert.ok(!mannequinParts('neutral').includes(PLINTH));
  assert.ok(mannequinMesh([PLINTH]).index.length > 0, 'and it meshes on its own');
  assert.ok(inside(PLINTH, [0, -0.1, 0]) && !inside(PLINTH, [0, 0.05, 0]), 'the plinth sits under the soles');
});

test('generating a figure takes well under the 200 ms phone budget on this machine', () => {
  mannequinMesh(mannequinParts('neutral'));                    // warm up
  const t0 = performance.now();
  for (const f of FIGURES) mannequinMesh(mannequinParts(f));
  const each = (performance.now() - t0) / FIGURES.length;
  assert.ok(each < 120, `${each.toFixed(1)} ms per figure`);
});

/** Aim a ray from a pose at the surface of a group's piece facing the camera. */
function pickAt(figure, yaw, muscle, pitch = 0) {
  const parts = mannequinParts(figure);
  const pose = cameraPose(yaw, pitch, 1);
  return parts.filter((p) => p.muscle === muscle).some((part) => {
    const [x, y] = projectToNDC(pose, partCentre(part, pose.eye.map((e, i) => e - part.c[i])), 1);
    return pickMuscle(parts, rayThrough(pose, x, y, 1)) === muscle;
  });
}

test('ray-picking finds the muscle under the finger, from the front, the back and the side', () => {
  for (const f of FIGURES) {
    for (const m of ['upper-chest', 'lower-chest', 'abs', 'quads', 'biceps', 'front-delts', 'forearms', 'obliques', 'hip-flexors', 'adductors']) assert.ok(pickAt(f, 0, m), `${f} front: ${m}`);
    for (const m of ['glutes', 'hamstrings', 'calves', 'lower-back', 'triceps', 'upper-back-lats', 'traps', 'rear-delts']) assert.ok(pickAt(f, Math.PI, m), `${f} back: ${m}`);
    assert.ok(pickAt(f, Math.PI / 2, 'side-delts', 0.5), `${f} side, from above`);
  }
});

test('every muscle group can be reached by a tap from the front or the back', () => {
  for (const f of FIGURES) {
    const parts = mannequinParts(f);
    const seen = new Set();
    for (const yaw of [0, Math.PI]) {
      const pose = cameraPose(yaw, 0, 1);
      for (let i = 0; i < 70; i += 1) {
        for (let j = 0; j < 70; j += 1) seen.add(pickMuscle(parts, rayThrough(pose, -1 + (2 * i + 1) / 70, -1 + (2 * j + 1) / 70, 1)));
      }
    }
    assert.deepEqual(MUSCLES.filter((m) => !seen.has(m)), [], f);
  }
});

test('a ray that misses the figure picks nothing; Marble rests at three-quarter front', () => {
  const parts = mannequinParts('neutral');
  const pose = cameraPose(0, 0, 1);
  assert.equal(pickMuscle(parts, rayThrough(pose, 0.95, 0.95, 1)), null);
  assert.ok(THREE_QUARTER_YAW < -0.4 && THREE_QUARTER_YAW > -1.1, 'roughly 35° round from the front');
});

test('no model files and no libraries: the figure is generated in code', () => {
  const src = readFileSync(new URL('../js/mannequin.js', import.meta.url), 'utf8') + readFileSync(new URL('../js/mannequin-gl.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /\bfetch\(|\.(glb|gltf|obj|stl|fbx)\b|import\(.*https?:/i);
  assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), /marching|voxel/i, 'no runtime voxels or marching cubes');
  const shipped = readdirSync(new URL('../', import.meta.url)).concat(readdirSync(new URL('../js/', import.meta.url)));
  assert.ok(!shipped.some((n) => /\.(glb|gltf|obj|stl|fbx)$/i.test(n)), 'no model files shipped');
});
