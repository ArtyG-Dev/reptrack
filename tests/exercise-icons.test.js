import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POSES, motionFor, poseKeyFor } from '../js/exercise-icons.js';
import { LIMITS, forwardKinematics, jointsWithin, poseAtLoop, resolveKey, groupRotations } from '../js/icon-rig.js';
import { SEED_EXERCISES } from '../js/exercises-seed.js';

const FRAMES = 60;
const loop = (key) => Array.from({ length: FRAMES }, (_, i) => poseAtLoop(motionFor(key).frames, i / FRAMES));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const fk = (key, p) => forwardKinematics(p, POSES[key].view || 'side');

test('every starter exercise has its own drawing on the rig', () => {
  for (const seed of SEED_EXERCISES) assert.ok(POSES[seed.name.toLowerCase()], seed.name);
});

test('a custom exercise named like a starter, or one of its aliases, gets that drawing', () => {
  assert.equal(poseKeyFor({ name: 'Sit ups', category: 'calisthenics' }), 'sit-up');
  assert.equal(poseKeyFor({ name: 'Decline sit-up' }), 'incline bench sit-up');
  assert.equal(poseKeyFor({ name: 'Bench' }), 'bench press (flat)');
  assert.equal(poseKeyFor({ name: 'Something New', category: 'pilates' }), 'roll up');
});

test('the rig clamps a joint asked to go past its range, and says so', () => {
  const { pose, clamped } = resolveKey({ root: [24, 27], t: 180, arm: { shoulder: 0, elbow: -40 }, leg: { hip: 0, knee: 30 } });
  assert.equal(pose.arm.elbow, LIMITS.side.elbow[0], 'an elbow never bends backwards');
  assert.equal(pose.leg.knee, LIMITS.side.knee[1], 'a knee never bends forwards');
  assert.deepEqual(clamped.map((c) => c.joint).sort(), ['elbow', 'elbow', 'knee', 'knee'], 'near and far sides');
});

test('a group rotation is its joint angle plus a constant, so the animation moves joints linearly', () => {
  const a = resolveKey({ root: [24, 27], t: 180, arm: { shoulder: 10, elbow: 20 } }).pose;
  const b = resolveKey({ root: [24, 27], t: 180, arm: { shoulder: 50, elbow: 120 } }).pose;
  const ga = groupRotations(a); const gb = groupRotations(b);
  assert.equal(gb.arm.u - ga.arm.u, -(50 - 10));
  assert.equal(gb.arm.f - ga.arm.f, -(120 - 20));
});

for (const key of Object.keys(POSES)) {
  const def = POSES[key];
  test(`${key}: no keyframe asks for a joint past its range`, () => {
    assert.deepEqual(motionFor(key).clamped, []);
  });
  test(`${key}: all ${FRAMES} sampled frames keep every joint inside its limits`, () => {
    loop(key).forEach((p, i) => assert.deepEqual(jointsWithin(p, { view: def.view || 'side', turnedOut: !!def.armTurnedOut }), [], `frame ${i}`));
  });
  if (def.contacts?.length) {
    test(`${key}: hands, feet and back stay on their props in every frame`, () => {
      loop(key).forEach((p, i) => {
        const pts = fk(key, p);
        for (const c of def.contacts) {
          const at = c.from ? [pts[c.from][0] + c.at[0], pts[c.from][1] + c.at[1]] : c.at;
          const d = dist(pts[c.point], at);
          assert.ok(d <= (c.tol ?? 0.6), `${c.point} ${d.toFixed(2)} from its contact (frame ${i})`);
        }
      });
    });
  }
}

/* The movement table: what each flagged exercise must do, and must never do. */

const ends = (key) => { const f = motionFor(key).frames; return [f[0], f.at(-1)].map((p) => ({ p, pts: fk(key, p) })); };

test('dip: elbows bend backwards, shoulders never drop below the elbows', () => {
  for (const p of loop('dip')) {
    const pts = fk('dip', p);
    assert.ok(pts.shoulder[1] <= pts.elbow[1] + 0.3, 'shoulder above elbow');
    assert.ok(p.arm.elbow >= 0);
  }
  const [, low] = ends('dip');
  assert.ok(low.pts.elbow[0] < low.pts.shoulder[0] - 4, 'at the bottom the elbow points behind the body');
  assert.ok(Math.abs(low.pts.elbow[1] - low.pts.shoulder[1]) < 1.5, 'upper arm about parallel to the floor');
});

test('bench press: back on the bench, bar from straight arms to the right part of the chest', () => {
  const chest = { 'bench press (flat)': [6, 9], 'bench press (incline)': [8.5, 10], 'bench press (decline)': [5, 8] };
  for (const [key, [lo, hi]] of Object.entries(chest)) {
    const [top, bottom] = ends(key);
    assert.ok(top.p.arm.elbow < 25, `${key}: arms nearly straight at the top`);
    assert.ok(bottom.p.arm.elbow > 60, `${key}: elbows bend at the bottom`);
    // Where along the spine (from the hip) the bar comes down.
    const t = POSES[key].keys[0].t;
    const u = [Math.sin((t * Math.PI) / 180), Math.cos((t * Math.PI) / 180)];
    const along = (bottom.pts.grip[0] - bottom.pts.hip[0]) * u[0] + (bottom.pts.grip[1] - bottom.pts.hip[1]) * u[1];
    assert.ok(along >= lo && along <= hi, `${key}: bar ends ${along.toFixed(1)} along the spine`);
  }
  const head = (key) => { const [{ pts }] = ends(key); return pts.shoulder[1] - pts.hip[1]; };
  assert.ok(Math.abs(head('bench press (flat)')) < 0.5, 'flat');
  assert.ok(head('bench press (incline)') < -4, 'incline: head higher');
  assert.ok(head('bench press (decline)') > 2, 'decline: head lower');
});

test('leg press: knees fold toward the chest and never lock out', () => {
  const frames = loop('leg press');
  for (const p of frames) assert.ok(p.leg.knee <= -15, `knee ${p.leg.knee.toFixed(0)}`);
  const [top, bottom] = ends('leg press');
  assert.ok(bottom.p.leg.hip > top.p.leg.hip + 20, 'hips flex as the platform comes down');
  assert.ok(top.p.leg.knee > -45, 'nearly straight at the top');
});

test('dumbbell curl: only the elbow moves, forward and up', () => {
  const frames = loop('dumbbell curl');
  for (const p of frames) assert.equal(p.arm.shoulder, frames[0].arm.shoulder, 'upper arm still');
  for (const p of frames) assert.equal(p.t, 180, 'torso still');
  const [low, high] = ends('dumbbell curl');
  assert.ok(low.p.arm.elbow < 15 && high.p.arm.elbow > 130);
  assert.ok(high.pts.grip[0] > high.pts.shoulder[0] && high.pts.grip[1] < high.pts.elbow[1], 'hand forward and up');
});

test('pull-up: chin above the bar, elbows down, legs still', () => {
  const bar = POSES['pull up'].contacts[0].at;
  const [hang, top] = ends('pull up');
  assert.ok(hang.p.arm.elbow < 20, 'hanging on straight arms');
  assert.ok(top.pts.chin[1] < bar[1], 'chin over the bar');
  assert.ok(top.pts.elbow[1] > top.pts.shoulder[1] + 4, 'elbows pulled down');
  const frames = loop('pull up');
  for (const p of frames) assert.deepEqual(p.leg, frames[0].leg, 'no kicking');
});

test('roll-up: the spine curls up one segment at a time from the head, legs stay down', () => {
  const frames = motionFor('roll up').frames;
  const firstBent = (k) => frames.findIndex((p) => p.spine[k] > 5);
  const order = [3, 2, 1, 0].map(firstBent);
  for (let i = 1; i < order.length; i += 1) assert.ok(order[i] > order[i - 1], `segment order ${order}`);
  for (const p of frames) assert.ok(p.spine.every((s) => s >= 0), 'never arches backwards');
  for (const p of loop('roll up')) assert.ok(dist(fk('roll up', p).ankle, POSES['roll up'].contacts[0].at) < 0.6, 'legs stay on the floor');
  const sitting = fk('roll up', frames.at(-1));
  assert.ok(sitting.shoulder[0] > POSES['roll up'].contacts[1].at[0], 'ends reaching forward over the legs');
});

for (const key of ['sit-up', 'incline bench sit-up']) {
  test(`${key}: from bent knees, the torso curls and hinges up to upright; the legs don't move`, () => {
    const [lying, up] = ends(key);
    assert.ok(lying.p.leg.knee < -60 && lying.p.leg.knee > -120, `knees bent (${lying.p.leg.knee.toFixed(0)})`);
    const top = up.pts.spineDir;
    assert.ok(Math.abs((((top % 360) + 360) % 360) - 180) < 25, 'upright at the top');
    for (const p of motionFor(key).frames) assert.ok(p.spine.every((s) => s >= 0), 'never arches backwards');
    const frames = loop(key);
    const ankle0 = fk(key, frames[0]).ankle;
    for (const p of frames) assert.ok(dist(fk(key, p).ankle, ankle0) < 0.6, 'feet stay put');
  });
}
