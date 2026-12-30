import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIGURE_STYLES, DEFAULT_FIGURE_STYLE, normaliseFigureStyle, FRAME_FADE, frameTarget, stepFrameFade,
  restHeading, nearestFront, createReturn, stepReturn, FRONT_RETURN_S, volumeAmount, VOLUME_FLOOR, scribbleMarks
} from '../js/figure-style.js';
import { THREE_QUARTER_YAW } from '../js/mannequin.js';

const DEG = Math.PI / 180;

test('two styles, Ink by default; anything unknown falls back to Ink', () => {
  assert.deepEqual([...FIGURE_STYLES], ['ink', 'marble']);
  assert.equal(DEFAULT_FIGURE_STYLE, 'ink');
  for (const v of [undefined, null, 'bronze', 3]) assert.equal(normaliseFigureStyle(v), 'ink');
  assert.equal(normaliseFigureStyle('marble'), 'marble');
});

test('the Ink frame is fully shown within ±10° of the front and gone by ±25°, either way round', () => {
  assert.deepEqual([FRAME_FADE.fullDeg, FRAME_FADE.goneDeg, FRAME_FADE.fadeInS], [10, 25, 0.4]);
  for (const d of [0, 5, 10, -10, 360, -350]) assert.equal(frameTarget(d * DEG), 1, `${d}°`);
  for (const d of [25, -25, 30, 90, 180, -90, 385]) assert.equal(frameTarget(d * DEG), 0, `${d}°`);
  const mid = frameTarget(15 * DEG);
  assert.ok(mid > 0 && mid < 1, `15° is part-way (${mid})`);
  assert.ok(frameTarget(12 * DEG) > frameTarget(20 * DEG), 'fades as it turns away');
});

test('the fade follows the heading out at once, and comes back over 0.4 s (instantly under reduced motion)', () => {
  assert.equal(stepFrameFade(1, 0, 0.033), 0, 'out: at once');
  let shown = 0; let t = 0;
  while (shown < 1) { shown = stepFrameFade(shown, 1, 1 / 30); t += 1 / 30; }
  assert.ok(Math.abs(t - 0.4) < 1 / 30 + 1e-9, `back in over ${t.toFixed(3)} s`);
  assert.equal(stepFrameFade(0, 1, 0.01, { reduced: true }), 1, 'reduced motion: instant');
});

test('Ink rests facing front, Marble at three-quarter; reduced motion is a front view for both', () => {
  assert.equal(restHeading('ink'), 0);
  assert.equal(restHeading('marble'), THREE_QUARTER_YAW);
  assert.equal(restHeading('marble', { reduced: true }), 0);
  assert.equal(nearestFront(2 * Math.PI + 0.4), 2 * Math.PI);
  assert.equal(nearestFront(-3.5), -2 * Math.PI);
  const ret = createReturn(1.2, 0);
  let step = stepReturn(ret, FRONT_RETURN_S / 2);
  assert.ok(step.heading > 0 && step.heading < 1.2 && !step.done);
  step = stepReturn(ret, FRONT_RETURN_S);
  assert.equal(step.heading, 0);
  assert.ok(step.done);
});

test('volume shows from a floor and deepens with work, in both counting modes; none is none', () => {
  assert.equal(volumeAmount(0), 0);
  assert.equal(volumeAmount(undefined), 0);
  assert.equal(volumeAmount(1, { mode: 'sets', days: 7 }) > VOLUME_FLOOR, true);
  assert.ok(volumeAmount(4) < volumeAmount(8), 'more sets, deeper');
  assert.equal(volumeAmount(10), 1, 'full at the top heat threshold per week');
  assert.equal(volumeAmount(30, { days: 30 }), volumeAmount(7, { days: 7 }), 'a 30-day total is scaled to a week');
  assert.equal(volumeAmount(500, { mode: 'weight', max: 1000 }), VOLUME_FLOOR + (1 - VOLUME_FLOOR) * 0.5);
  assert.equal(volumeAmount(1000, { mode: 'weight', max: 1000 }), 1);
});

test('margin scribbles are invented curves, stable for a seed, and never text', () => {
  const a = scribbleMarks(11, { rows: 4 });
  assert.equal(a.length, 4);
  assert.deepEqual(a, scribbleMarks(11, { rows: 4 }), 'stable');
  assert.notDeepEqual(a, scribbleMarks(12, { rows: 4 }));
  for (const d of a) assert.match(d, /^M[\d. -]+( (q|m)[\d. -]+)+$/, 'path data: moves and curves only');
});
