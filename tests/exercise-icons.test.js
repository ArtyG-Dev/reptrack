import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POSES, resolvePose, jointTransforms } from '../js/exercise-icons.js';

// Joint angles in the standing frame (0 = limb hanging, + = towards the front),
// read back from the transforms the animation interpolates between.
const deg = (s) => parseFloat(s.match(/rotate\((-?[\d.]+)deg\)/)[1]);
function anglesAt(A, B, k) {
  const v = (j) => deg(A[j]) + (deg(B[j]) - deg(A[j])) * k;
  const torso = v('torso');
  const side = (arm, fore, leg, shin) => ({
    shoulder: 180 - v(arm), elbow: -v(fore), hip: torso + 180 - v(leg), knee: -v(shin)
  });
  return [side('arm', 'fore', 'leg', 'shin'), side('armF', 'foreF', 'legF', 'shinF')];
}

// What a body can do, seen from the side. Generous, but excludes a joint bent
// the wrong way and a limb swung through the body.
const RANGE = { shoulder: [-95, 200], elbow: [0, 165], hip: [-50, 150], knee: [-165, 0] };
// Hands behind the neck on a back squat: the arm turns out, so in profile the
// forearm points back from the elbow.
const ELBOW_BACK = new Set(['back squat']);

for (const [key, def] of Object.entries(POSES)) {
  if (def.view === 'front') continue;
  test(`${key}: every frame stays within what a body can do`, () => {
    const A = jointTransforms(resolvePose(def.a, 'side'));
    const B = jointTransforms(resolvePose(def.b, 'side'));
    for (let i = 0; i <= 10; i++) {
      for (const limbs of anglesAt(A, B, i / 10)) {
        for (const [joint, [lo, hi]] of Object.entries(RANGE)) {
          if (joint === 'elbow' && ELBOW_BACK.has(key)) continue;
          const a = limbs[joint];
          assert.ok(a >= lo - 0.5 && a <= hi + 0.5, `${joint} at ${Math.round(a)}° (frame ${i}/10)`);
        }
      }
    }
  });
}

test('the roll up curls the torso up through sitting, never through the floor', () => {
  const A = jointTransforms(resolvePose(POSES['roll up'].a, 'side'));
  const B = jointTransforms(resolvePose(POSES['roll up'].b, 'side'));
  const t = (k) => -(deg(A.torso) + (deg(B.torso) - deg(A.torso)) * k);   // torso direction
  // Halfway, the torso points up (≈180°), not down (0°).
  const mid = ((t(0.5) % 360) + 360) % 360;
  assert.ok(Math.abs(mid - 180) < 45, `torso at ${Math.round(mid)}° halfway`);
});

test('front-view arms and legs move without a turn of more than 180°', () => {
  for (const [key, def] of Object.entries(POSES)) {
    if (def.view !== 'front') continue;
    const A = jointTransforms(resolvePose(def.a, 'front'));
    const B = jointTransforms(resolvePose(def.b, 'front'));
    for (const j of Object.keys(A)) if (j !== 'root') assert.ok(Math.abs(deg(B[j]) - deg(A[j])) < 180, `${key} ${j}`);
  }
});
