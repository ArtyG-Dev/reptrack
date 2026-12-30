/* The 3D muscle map brief, driven in real Chromium: the mannequin, its
 * fallbacks, the ranked list, counting modes, custom-exercise muscles, the
 * reminder and voice "create". Skips without Chromium.
 */

import test, { before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { openSite } from './helpers/site.mjs';
import { findChromium, launch } from './helpers/browser.mjs';
import { THREE_QUARTER_YAW, vitruvianFrame } from '../js/mannequin.js';

describe('muscle map', { skip: findChromium() ? false : 'no Chromium build available' }, () => {
  let site;
  let base;
  let browser;

  before(async () => {
    site = await openSite();                       // local server, or REPTRACK_SITE
    base = `${site.root}index.html`;
    browser = await launch(chromium);
  });

  after(async () => {
    await browser?.close();
    await site.close();
  });

  async function fresh({ context: options = {}, init } = {}) {
    const context = await browser.newContext({ viewport: { width: 393, height: 1400 }, ...options });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
    if (init) await page.addInitScript(init);
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('#start-session');
    return { context, page, errors };
  }

  async function say(page, phrase) {
    await page.click('#mic-button');
    await page.fill('#prompt-input', phrase);
    await page.click('#prompt-sheet button[type="submit"]');
  }
  async function log(page, phrase) {
    await say(page, phrase);
    await page.click('#confirm-sheet button[type="submit"]');
    await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
  }
  async function trainSome(page) {
    await page.click('#start-session');
    for (let i = 0; i < 3; i += 1) await log(page, 'squat 100 kilos for 5');
    await log(page, 'bench press 60 kilos for 8');
    await log(page, 'push ups 20');
  }
  const diag = (page) => page.evaluate(() => window.__muscleMap.get());
  const rowText = (page, muscle) => page.textContent(`#mm-rank button[data-muscle="${muscle}"]`);
  const NO_WEBGL2 = () => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type === 'webgl2' ? null : original.call(this, type, ...rest); };
  };

  test('Progress shows the 3D figure in Ink, facing front with its frame, held still, beside a ranked list of all groups', async () => {
    const { context, page, errors } = await fresh();
    await trainSome(page);
    await page.click('#tab-progress');
    await page.waitForSelector('#muscle-map canvas.mm-canvas');
    await page.waitForFunction(() => window.__muscleMap.get().frames > 0);
    const d = await diag(page);
    assert.equal(d.mode, '3d');
    assert.equal(d.style, 'ink', 'Ink by default');
    assert.ok(Math.abs(d.viewYaw) < 1e-9, 'Ink rests facing front');
    assert.equal(d.fade, 1, 'so its circle, square and ghost pose show');
    assert.equal(d.running, false, 'no loop on the Progress screen');
    assert.equal(await page.getAttribute('#mm-stage .mm-scribbles', 'aria-hidden'), 'true', 'margin marks are decoration only');
    assert.equal(await page.locator('#mm-stage .mm-scribbles text').count(), 0, 'and not text');
    const frames = d.frames;
    await page.waitForTimeout(600);
    assert.equal((await diag(page)).frames, frames, 'nothing redraws until it is touched');
    assert.equal(await page.locator('#mm-rank button.mm-row').count(), 19, 'every muscle group is listed');
    assert.match(await rowText(page, 'quads'), /Quads.*3 sets/);
    const order = await page.$$eval('#mm-rank button.mm-row', (b) => b.map((x) => x.dataset.muscle));
    assert.deepEqual(order.slice(0, 2), ['glutes', 'quads'], 'most trained first; a tie keeps the list order');
    assert.deepEqual(errors, []);
    await context.close();
  });

  test('drag turns it all the way round, tilt stops at ±30°; Ink eases back to the front, Marble stays; a tap ray-picks', async () => {
    const { context, page } = await fresh();
    await trainSome(page);
    await page.click('#tab-progress');
    const box = await (await page.$('#mm-stage')).boundingBox();
    const cx = box.x + box.width / 2; const cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 1400, cy - 900, { steps: 20 });
    const held = await diag(page);
    assert.ok(Math.abs(held.viewYaw) > 2 * Math.PI, `turns past a full revolution (${held.viewYaw.toFixed(2)} rad)`);
    assert.ok(Math.abs(Math.abs(held.pitch) - Math.PI / 6) < 1e-9, `tilt clamped at 30° (${(held.pitch * 180 / Math.PI).toFixed(1)}°)`);
    await page.mouse.up();
    await page.waitForFunction(() => { const d = window.__muscleMap.get(); return !d.settling && d.fade === 1; }, null, { timeout: 4000 });
    const back = await diag(page);
    assert.ok(Math.abs(Math.sin(back.viewYaw)) < 1e-9 && Math.cos(back.viewYaw) > 0.999 && back.pitch === 0, 'Ink: back at the front, frame shown');
    const settled = back.frames;
    await page.waitForTimeout(400);
    assert.equal((await diag(page)).frames, settled, 'and then nothing redraws');

    await page.click('#muscle-map [aria-label="Figure style"] button[data-value="marble"]');
    await page.waitForFunction(() => window.__muscleMap.get().style === 'marble');
    assert.ok(Math.abs((await diag(page)).viewYaw - THREE_QUARTER_YAW) < 1e-9, 'Marble rests at three-quarter front');
    const box2 = await (await page.$('#mm-stage')).boundingBox();
    await page.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
    await page.mouse.down();
    await page.mouse.move(box2.x + box2.width / 2 + 200, box2.y + box2.height / 2 - 400, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    assert.ok(Math.abs((await diag(page)).pitch) > 0.4, 'Marble on Progress stays where it was left');

    await page.evaluate((y) => window.__muscleMap.setView(y, 0), 0);
    const at = await page.evaluate(() => window.__muscleMap.screenPointOf('quads'));
    await page.mouse.click(at.x, at.y);
    await page.waitForSelector('#muscle-sheet');
    assert.equal(await page.textContent('#muscle-sheet h2'), 'Quads');
    assert.match(await page.textContent('#muscle-total'), /3 sets in the last 7 days/);
    assert.ok(await page.$('#muscle-trend svg.chart'), 'a trend chart');
    assert.equal((await diag(page)).selected, 15, 'ringed in the figure while its panel is open');
    await page.click('#muscle-sheet button:has-text("Close")');
    await page.waitForFunction(() => window.__muscleMap.get().selected === -1);
    await context.close();
  });

  test('full screen turns slowly by itself, waits while held, resumes after release, and closes with Esc', async () => {
    const { context, page } = await fresh();
    await trainSome(page);
    await page.click('#tab-progress');
    await page.waitForSelector('#mm-open-full');
    await page.click('#mm-open-full');
    await page.waitForFunction(() => window.__muscleMap.get().running);
    const a = (await diag(page)).heading;
    await page.waitForTimeout(800);
    const b = (await diag(page)).heading;
    assert.ok(b > a, 'auto-rotation');
    assert.ok((b - a) / 0.8 <= (2 * Math.PI) / 8 + 1e-6, 'slow, within the shared cap');
    await page.mouse.move(196, 500);
    await page.mouse.down();
    const h1 = (await diag(page)).viewYaw;
    await page.waitForTimeout(500);
    assert.ok(Math.abs((await diag(page)).viewYaw - h1) < 1e-6, 'held: it waits');
    await page.mouse.up();
    await page.waitForTimeout(500);
    assert.ok((await diag(page)).viewYaw > h1, 'released: it carries on');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__muscleMap.get().full);
    assert.equal((await diag(page)).running, false);
    assert.ok(await page.$('#mm-stage canvas'), 'back in the card');
    await context.close();
  });

  test('reduced motion keeps the 3D figure as a static front view, frame shown, nothing turning by itself', async () => {
    for (const style of ['ink', 'marble']) {
      const { context, page, errors } = await fresh({ context: { reducedMotion: 'reduce' } });
      await trainSome(page);
      await page.click('#tab-progress');
      await page.waitForSelector('#muscle-map canvas.mm-canvas');
      if (style === 'marble') {
        await page.click('#muscle-map [aria-label="Figure style"] button[data-value="marble"]');
        await page.waitForFunction(() => window.__muscleMap.get().style === 'marble');
      }
      const d = await diag(page);
      assert.equal(d.mode, '3d', `${style}: still 3D`);
      assert.ok(Math.abs(d.viewYaw) < 1e-9, `${style}: front view`);
      if (style === 'ink') {
        assert.equal(d.fade, 1, 'Ink frame shown');
        // A drag away and back: fades apply instantly, and it returns at once.
        const box = await (await page.$('#mm-stage')).boundingBox();
        await page.mouse.move(box.x + 100, box.y + 100);
        await page.mouse.down();
        await page.mouse.move(box.x + 260, box.y + 100, { steps: 4 });
        assert.equal((await diag(page)).fade, 0, 'turned away: gone at once');
        await page.mouse.up();
        const after = await diag(page);
        assert.ok(Math.cos(after.viewYaw) > 0.9999 && after.fade === 1, 'released: front again, frame back at once');
      }
      await page.click('#mm-open-full');
      await page.waitForFunction(() => window.__muscleMap.get().running);
      const a = (await diag(page)).heading;
      await page.waitForTimeout(600);
      assert.equal((await diag(page)).heading, a, `${style}: no auto-rotation under reduced motion`);
      await page.keyboard.press('Escape');
      assert.deepEqual(errors, []);
      await context.close();
    }
  });

  test('only without WebGL2 does the map use the flat figures, with the same counts and colours', async () => {
    for (const options of [{ init: NO_WEBGL2 }]) {
      const { context, page, errors } = await fresh(options);
      await trainSome(page);
      await page.click('#tab-progress');
      await page.waitForSelector('#muscle-map svg.body-map');
      assert.equal(await page.$('#muscle-map canvas'), null);
      assert.equal((await diag(page)).mode, 'flat');
      assert.equal(await page.locator('#muscle-map path.muscle[role="button"]').count(), 19);
      const level = (await diag(page)).levels[15];
      assert.match(await page.getAttribute('#muscle-map path.muscle[data-muscle="quads"][role="button"]', 'class'), new RegExp(`heat-${level}`));
      assert.match(await page.getAttribute('#mm-rank button[data-muscle="quads"] .mm-dot', 'class'), new RegExp(`heat-${level}`));
      assert.match(await page.getAttribute('#muscle-map path.muscle[data-muscle="quads"][role="button"]', 'aria-label'), /Quads: 3 sets in the last 7 days/);
      assert.equal(await page.locator('#mm-rank button.mm-row').count(), 19, 'the ranked list is there too');
      assert.deepEqual(errors, []);
      await context.close();
    }
  });

  test('counting mode and period persist; Weight mode counts weight × reps and says what it leaves out', async () => {
    const { context, page } = await fresh();
    await trainSome(page);
    await page.click('#tab-progress');
    await page.click('#muscle-map [aria-label="Count by"] button:has-text("Weight")');
    await page.waitForSelector('#mm-weight-note');
    assert.match(await page.textContent('#mm-weight-note'), /excludes bodyweight and timed exercises \(e\.g\. push-ups, planks\)/);
    assert.match(await rowText(page, 'quads'), /1,?500 kg/);
    assert.match(await rowText(page, 'upper-chest'), /480 kg/, 'bench only: the push-ups are left out, not zero');
    await page.click('#muscle-map [aria-label="Period"] button:has-text("30 days")');
    await page.waitForSelector('#muscle-map [aria-label="Period"] button[data-value="30"][aria-pressed="true"]');
    await page.reload();
    await page.click('#tab-progress');
    await page.waitForSelector('#mm-weight-note');
    assert.equal(await page.getAttribute('#muscle-map [aria-label="Count by"] button[data-value="weight"]', 'aria-pressed'), 'true');
    assert.equal(await page.getAttribute('#muscle-map [aria-label="Period"] button[data-value="30"]', 'aria-pressed'), 'true');
    await page.click('#muscle-map [aria-label="Count by"] button:has-text("Sets")');
    await page.waitForFunction(() => !document.getElementById('mm-weight-note'));
    assert.match(await rowText(page, 'upper-chest'), /2 sets/, 'Sets mode counts the push-ups');
    await context.close();
  });

  test('a custom exercise without muscles is Unassigned; editing its muscles later re-counts its history', async () => {
    const { context, page } = await fresh();
    await page.click('#tab-exercises');
    await page.click('#view-exercises button:has-text("Add exercise")');
    await page.fill('#ex-name', 'Hammer Curl');
    await page.waitForSelector('#ex-suggestion:not([hidden])');
    assert.match(await page.textContent('#ex-suggestion'), /Biceps \(main\)/);
    assert.equal(await page.locator('#ex-primary-muscles button[aria-pressed="true"]').count(), 0, 'a suggestion is never applied on its own');
    await page.fill('#ex-name', 'Cable Fly Machine');
    await page.click('#confirm-sheet button[type="submit"]');
    await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
    await page.click('#tab-today');
    await page.click('#start-session');
    await log(page, 'cable fly machine 20 kilos 3 sets of 10');
    await page.click('#tab-progress');
    await page.waitForSelector('#mm-unassigned');
    assert.match(await page.textContent('#mm-unassigned'), /Unassigned.*3 sets/);
    assert.match(await rowText(page, 'upper-chest'), /—/, 'not spread over the body or guessed');

    await page.click('#tab-exercises');
    await page.fill('#ex-search', 'cable');
    await page.click('button[aria-label="Edit Cable Fly Machine"]');
    // The figure, by keyboard: chest → main.
    await page.focus('.picker-figures path.muscle[data-muscle="upper-chest"][role="button"]');
    await page.keyboard.press('Enter');
    assert.equal(await page.getAttribute('#ex-primary-muscles button[data-muscle="upper-chest"]', 'aria-pressed'), 'true');
    await page.click('#confirm-sheet button[type="submit"]');
    await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
    await page.click('#tab-progress');
    await page.waitForFunction(() => !document.getElementById('mm-unassigned'));
    assert.match(await rowText(page, 'upper-chest'), /3 sets/, 'its whole history now counts for chest');
    await context.close();
  });

  test('the reminder: after 3 logged sets, once more 10 sets after "Not now", then never', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await say(page, 'cable fly 20 kilos 2 sets of 10');
    await page.click('#create-assign-later');
    await page.click('#confirm-sheet button[type="submit"]');
    await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
    assert.equal(await page.$('#muscle-reminder'), null, '2 sets: not yet');
    await log(page, 'cable fly 20 kilos for 10');
    await page.waitForSelector('#muscle-reminder');
    assert.match(await page.textContent('#muscle-reminder'), /Want to set which muscles Cable Fly works\?/);
    await page.click('#reminder-not-now');
    await page.waitForSelector('#muscle-reminder', { state: 'detached' });
    await log(page, 'cable fly 20 kilos 9 sets of 10');
    assert.equal(await page.$('#muscle-reminder'), null, '12 sets: not yet');
    await log(page, 'cable fly 20 kilos for 10');
    await page.waitForSelector('#muscle-reminder');
    await page.click('#reminder-not-now');
    await log(page, 'cable fly 20 kilos 20 sets of 10');
    await log(page, 'cable fly 20 kilos for 10');
    assert.equal(await page.$('#muscle-reminder'), null, 'never a third time');
    const state = await page.evaluate(() => new Promise((resolve) => {
      const req = indexedDB.open('reptrack');
      req.onsuccess = () => { const g = req.result.transaction('exercises').objectStore('exercises').getAll(); g.onsuccess = () => resolve(g.result.find((e) => e.name === 'Cable Fly').muscleReminder); };
    }));
    assert.deepEqual(state, { prompts: 2, lastAt: 13 }, 'stored on the exercise');
    await context.close();
  });

  test('saying an unknown exercise offers to create it, muscles optional with a suggestion, then the normal confirm sheet', async () => {
    const { context, page, errors } = await fresh();
    await page.click('#start-session');
    await say(page, 'pec deck fly 12 kilos for 10');
    await page.waitForSelector('#create-exercise');
    assert.match(await page.textContent('#confirm-sheet h2'), /Create “Pec Deck Fly” as a new exercise\?/);
    assert.match(await page.textContent('#ex-suggestion'), /Upper chest.*Lower chest \(main\)/);
    assert.equal(await page.locator('#ex-primary-muscles button[aria-pressed="true"]').count(), 0, 'shown, not applied');
    await page.click('#ex-use-suggestion');
    assert.equal(await page.getAttribute('#ex-primary-muscles button[data-muscle="upper-chest"]', 'aria-pressed'), 'true');
    await page.click('#create-exercise button[type="submit"]');
    await page.waitForSelector('#confirm-sheet h2:has-text("Confirm sets")');
    assert.equal(await page.inputValue('#row-weight-0'), '12');
    await page.click('#confirm-sheet button[type="submit"]');
    await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
    const ex = await page.evaluate(() => new Promise((resolve) => {
      const req = indexedDB.open('reptrack');
      req.onsuccess = () => { const g = req.result.transaction('exercises').objectStore('exercises').getAll(); g.onsuccess = () => resolve(g.result.find((e) => e.name === 'Pec Deck Fly')); };
    }));
    assert.deepEqual([ex.isCustom, ex.primaryMuscles], [true, ['upper-chest', 'lower-chest']]);
    assert.deepEqual(errors, []);
    await context.close();
  });

  /* ---------- the three builds ---------- */

  /** The share of canvas pixels that must differ clearly between two builds (male to female: more).
   *  Before the builds were reworked, male and female differed in under 1% side on. */
  const BUILD_DIFF = { near: 0.015, far: 0.024 };
  async function renderBuild(page, figure, style, heading) {
    await page.evaluate(async ([figure, style]) => {
      const state = await import('./js/state.js');
      await state.updateSettings({ bodyFigure: figure, figureStyle: style });
    }, [figure, style]);
    await page.waitForFunction((f) => window.__muscleMap?.get().figure === f, figure);
    return page.evaluate((h) => {
      const mm = window.__muscleMap;
      mm.setView(h, 0);
      const px = mm.readPixels();
      return { width: px.width, height: px.height, data: Array.from(px.data) };
    }, heading);
  }
  const differing = (a, b) => {
    let n = 0;
    for (let i = 0; i < a.data.length; i += 4) {
      if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > 40) n += 1;
    }
    return n / (a.data.length / 4);
  };

  test('male, female and neutral read clearly differently, front and side, in both styles', async () => {
    const { context, page, errors } = await fresh();
    await trainSome(page);
    await page.click('#tab-progress');
    await page.waitForSelector('#muscle-map canvas.mm-canvas');
    await page.waitForFunction(() => window.__muscleMap.get().frames > 0);
    const report = [];
    for (const style of ['ink', 'marble']) {
      for (const [view, heading] of [['front', 0], ['side', Math.PI / 2]]) {
        const r = {};
        for (const f of ['male', 'neutral', 'female']) r[f] = await renderBuild(page, f, style, heading);
        for (const [a, b] of [['male', 'female'], ['male', 'neutral'], ['neutral', 'female']]) {
          const d = differing(r[a], r[b]);
          report.push({ text: `${style} ${view} ${a}/${b} ${(d * 100).toFixed(1)}%`, ok: d > (a === 'male' && b === 'female' ? BUILD_DIFF.far : BUILD_DIFF.near) });
        }
      }
    }
    console.log(`# build differences: ${report.map((r) => r.text).join('; ')}`);
    assert.deepEqual(report.filter((r) => !r.ok).map((r) => r.text), [], 'every pair of builds differs clearly');
    assert.deepEqual(errors, []);
    await context.close();
  });

  /* ---------- Ink's frame fade ---------- */

  /** The darkest luminance in a small box round a world point on the frame. */
  async function inkAt(page, world) {
    return page.evaluate(([w]) => {
      const mm = window.__muscleMap;
      const px = mm.readPixels();
      const at = mm.worldToPixel(w);
      let min = 255;
      for (let dy = -3; dy <= 3; dy += 1) {
        for (let dx = -3; dx <= 3; dx += 1) {
          const x = Math.round(at.x) + dx; const y = px.height - 1 - (Math.round(at.y) + dy);
          const i = (y * px.width + x) * 4;
          min = Math.min(min, 0.2126 * px.data[i] + 0.7152 * px.data[i + 1] + 0.0722 * px.data[i + 2]);
        }
      }
      return min;
    }, [world]);
  }

  test('Ink: the circle, square and ghost pose show within ±10° of the front, fade by ±25°, and return over ~0.4 s', async () => {
    const { context, page, errors } = await fresh();
    await trainSome(page);
    await page.click('#tab-progress');
    await page.waitForSelector('#muscle-map canvas.mm-canvas');
    const { circle } = vitruvianFrame('neutral');
    const top = [0, circle.c[1] + circle.r, -0.02];               // on the axis: on screen at any heading
    const DEG = Math.PI / 180;
    const fadeAt = {};
    const lum = {};
    for (const deg of [0, 10, 15, 25, 30, 90]) {
      await page.evaluate((y) => window.__muscleMap.setView(y, 0), deg * DEG);
      fadeAt[deg] = (await diag(page)).fade;
      lum[deg] = await inkAt(page, top);
    }
    assert.equal(fadeAt[0], 1); assert.equal(fadeAt[10], 1);
    assert.ok(fadeAt[15] > 0 && fadeAt[15] < 1, `15°: part-way (${fadeAt[15]})`);
    assert.equal(fadeAt[25], 0); assert.equal(fadeAt[30], 0); assert.equal(fadeAt[90], 0);
    assert.ok(lum[0] < lum[30] - 30, `the circle's ink is on the page at 0° (${lum[0].toFixed(0)}) and gone at 30° (${lum[30].toFixed(0)})`);
    assert.ok(lum[15] < lum[30] - 10, 'still drawn, part-faded, at 15°');
    assert.ok(Math.abs(lum[90] - lum[30]) < 12, 'parchment only at 90°');

    // Let go away from the front: it eases back, and the frame comes back over ~0.4 s.
    await page.evaluate(() => window.__muscleMap.setView(0.9, 0));
    const box = await (await page.$('#mm-stage')).boundingBox();
    await page.mouse.move(box.x + 60, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 64, box.y + 60, { steps: 2 });
    await page.mouse.move(box.x + 70, box.y + 60, { steps: 2 });
    await page.mouse.up();
    const t0 = Date.now();
    const samples = [];
    while (Date.now() - t0 < 2000) { samples.push([Date.now() - t0, (await diag(page)).fade]); await page.waitForTimeout(40); }
    const firstUp = samples.find(([, f]) => f > 0);
    const full = samples.find(([, f]) => f === 1);
    assert.ok(firstUp && full, 'it came back');
    assert.ok(full[0] - firstUp[0] >= 250, `faded in over ${full[0] - firstUp[0]} ms, not snapped`);
    assert.deepEqual(errors, []);
    await context.close();
  });

  test('the style selector is on the map and in Settings, and both agree after a reload', async () => {
    const { context, page } = await fresh();
    await trainSome(page);
    await page.click('#tab-progress');
    await page.click('#muscle-map [aria-label="Figure style"] button[data-value="marble"]');
    await page.waitForFunction(() => window.__muscleMap.get().style === 'marble');
    await page.reload();
    await page.click('#tab-settings');
    assert.equal(await page.inputValue('#set-figure-style'), 'marble');
    await page.selectOption('#set-figure-style', 'ink');
    await page.click('#tab-progress');
    await page.waitForFunction(() => window.__muscleMap.get().style === 'ink');
    assert.equal(await page.getAttribute('#muscle-map [aria-label="Figure style"] button[data-value="ink"]', 'aria-pressed'), 'true');
    await context.close();
  });

  test('the figure style never touches panel or list colours, in any theme (so their 4.5:1 checks hold for both)', async () => {
    const { context, page } = await fresh();
    await trainSome(page);
    await page.click('#tab-progress');
    await page.waitForSelector('#mm-rank');
    const read = () => page.evaluate(() => {
      const pick = (sel, props) => { const n = document.querySelector(sel); const cs = getComputedStyle(n); return props.map((p) => cs[p]); };
      return [pick('#mm-rank .mm-row', ['color', 'backgroundColor']), pick('#muscle-map', ['color', 'backgroundColor']), pick('#muscle-map .body-legend', ['color'])];
    });
    for (const theme of ['light', 'neon', 'terminal', 'fractal', 'forge', 'kemet', 'monolith', 'constellation', 'orrery']) {
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      const seen = [];
      for (const style of ['ink', 'marble']) {
        await page.click(`#muscle-map [aria-label="Figure style"] button[data-value="${style}"]`);
        await page.waitForFunction((s) => window.__muscleMap.get().style === s, style);
        await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
        seen.push(await read());
      }
      assert.deepEqual(seen[0], seen[1], `${theme}: the same text colours under Ink and Marble`);
    }
    // The one text over the figure (full screen) sits on the theme's own surface.
    await page.click('#mm-open-full');
    const [bg, surface] = await page.evaluate(() => [getComputedStyle(document.querySelector('.mm-full-hint')).backgroundColor, getComputedStyle(document.querySelector('.card')).getPropertyValue('--surface')]);
    assert.notEqual(bg, 'rgba(0, 0, 0, 0)', 'the hint has a solid backing');
    assert.ok(surface);
    await page.keyboard.press('Escape');
    await context.close();
  });

  /* ---------- the muscle panel and planned exercises ---------- */

  const sessionSets = (page) => page.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('reptrack');
    req.onsuccess = () => { const g = req.result.transaction('sets').objectStore('sets').getAll(); g.onsuccess = () => resolve(g.result); };
  }));

  test('a tap on the figure or a list row opens the panel: total, main and supporting exercises, gentle note only when warranted', async () => {
    const { context, page, errors } = await fresh();
    await page.click('#start-session');
    for (const p of ['squat 100 kilos 3 sets of 5', 'bench press 60 kilos 3 sets of 8', 'pull ups 3 sets of 8', 'overhead press 40 kilos 3 sets of 6', 'barbell row 60 kilos 3 sets of 8']) await log(page, p);
    await page.click('#tab-progress');
    await page.waitForSelector('#muscle-map canvas.mm-canvas');
    await page.waitForSelector('#toast', { state: 'hidden' });
    await page.evaluate(() => window.__muscleMap.setView(Math.PI, 0));
    const at = await page.evaluate(() => window.__muscleMap.screenPointOf('calves'));
    await page.mouse.click(at.x, at.y);
    await page.waitForSelector('#muscle-sheet');
    assert.equal(await page.textContent('#muscle-sheet h2'), 'Calves');
    assert.match(await page.textContent('#muscle-total'), /0 sets in the last 7 days/);
    assert.equal(await page.textContent('#under-trained-note'), 'Not much calf work this week.');
    assert.ok(await page.$('#muscle-main li svg.ex-icon'), 'each row has its animated icon');
    const main = await page.$$eval('#muscle-main li strong', (els) => els.map((e) => e.textContent));
    assert.deepEqual(main, [...main].sort((a, b) => a.localeCompare(b)), 'none used yet: alphabetical');
    assert.ok(main.includes('Calf Raise'));
    assert.ok(await page.$('#muscle-supporting'), 'and the ones it only supports');
    await page.click('#muscle-sheet button:has-text("Close")');

    // The ranked list is the keyboard route to the same panel; a trained muscle gets no note.
    await page.focus('#mm-rank button[data-muscle="quads"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#muscle-sheet');
    assert.equal(await page.textContent('#muscle-sheet h2'), 'Quads');
    assert.equal(await page.$('#under-trained-note'), null);
    const quads = await page.$$eval('#muscle-main li strong', (els) => els.map((e) => e.textContent));
    assert.equal(quads[0], 'Back Squat', 'recently used first');
    assert.deepEqual(errors, []);
    await context.close();
  });

  test('Add during a session plans the exercises with no sets, never twice, with Undo; one tap removes one; ending drops the rest', async () => {
    const { context, page, errors } = await fresh();
    await trainSome(page);
    await page.click('#tab-progress');
    const rankBefore = await rowText(page, 'hamstrings');
    await page.click('#mm-rank button[data-muscle="hamstrings"]');
    await page.click('#muscle-sheet button[aria-label="Add Leg Curl"]');
    await page.click('#muscle-sheet button[aria-label="Add Romanian Deadlift"]');
    assert.equal(await page.textContent('#muscle-go'), 'Add to session (2)');
    await page.click('#muscle-go');
    await page.waitForFunction(() => /Added 2 exercises to session/.test(document.getElementById('toast').textContent));
    assert.equal((await sessionSets(page)).length, 5, 'no sets created');
    assert.equal(await rowText(page, 'hamstrings'), rankBefore, 'planned exercises count toward nothing on the map');

    // Again: already planned, so greyed out, and nothing is duplicated.
    await page.click('#mm-rank button[data-muscle="hamstrings"]');
    assert.equal(await page.isDisabled('#muscle-sheet button[aria-label="Add Leg Curl"]'), true);
    await page.click('#muscle-sheet button:has-text("Close")');

    await page.click('#tab-today');
    assert.deepEqual(await page.$$eval('#planned-exercises li strong', (els) => els.map((e) => e.textContent)), ['Leg Curl', 'Romanian Deadlift']);
    await page.click('#planned-exercises button[aria-label="Remove Leg Curl from this session"]');
    await page.waitForFunction(() => document.querySelectorAll('#planned-exercises li').length === 1);

    // Undo on a fresh add takes it back.
    await page.click('#tab-progress');
    await page.click('#mm-rank button[data-muscle="calves"]');
    await page.click('#muscle-sheet button[aria-label="Add Calf Raise"]');
    await page.click('#muscle-go');
    await page.click('#toast .toast-action');
    await page.click('#tab-today');
    assert.deepEqual(await page.$$eval('#planned-exercises li strong', (els) => els.map((e) => e.textContent)), ['Romanian Deadlift']);

    await page.click('#view-today button:has-text("End session")');
    await page.click('#confirm-sheet button:has-text("End session")');
    await page.waitForSelector('#start-session');
    const sessions = await page.evaluate(() => new Promise((resolve) => {
      const req = indexedDB.open('reptrack');
      req.onsuccess = () => { const g = req.result.transaction('sessions').objectStore('sessions').getAll(); g.onsuccess = () => resolve(g.result); };
    }));
    assert.deepEqual(sessions.map((x) => x.plannedExerciseIds || []), [[]], 'planned with no sets: dropped on end');
    assert.equal((await sessionSets(page)).length, 5);
    assert.deepEqual(errors, []);
    await context.close();
  });

  test('with no session, "Start session with these" starts one with them planned; Undo cancels it while nothing is logged', async () => {
    const { context, page, errors } = await fresh();
    await page.click('#start-session');
    await log(page, 'squat 100 kilos for 5');
    await page.click('#view-today button:has-text("End session")');
    await page.click('#confirm-sheet button:has-text("End session")');
    await page.waitForSelector('#start-session');
    await page.click('#tab-progress');
    await page.click('#mm-rank button[data-muscle="upper-chest"]');
    await page.click('#muscle-sheet button[aria-label="Add Bench press (flat)"]');
    await page.click('#muscle-sheet button[aria-label="Add Push Up"]');
    assert.equal(await page.textContent('#muscle-go'), 'Start session with these (2)');
    await page.click('#muscle-go');
    await page.waitForFunction(() => /Started a session with 2 exercises/.test(document.getElementById('toast').textContent));
    await page.click('#tab-today');
    assert.deepEqual(await page.$$eval('#planned-exercises li strong', (els) => els.map((e) => e.textContent)), ['Bench press (flat)', 'Push Up']);
    await page.click('#toast .toast-action');
    await page.waitForSelector('#start-session');

    // Once a set is logged, Undo leaves the session alone.
    await page.click('#tab-progress');
    await page.click('#mm-rank button[data-muscle="upper-chest"]');
    await page.click('#muscle-sheet button[aria-label="Add Bench press (flat)"]');
    await page.click('#muscle-go');
    await page.click('#tab-today');
    await page.click('#planned-exercises button[aria-label="Log Bench press (flat)"]');
    await page.fill('#row-weight-0', '60');
    await page.fill('#row-reps-0', '8');
    await page.click('#confirm-sheet button[type="submit"]');
    await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
    await page.waitForSelector('#planned-exercises', { state: 'detached', timeout: 5000 });   // logged: no longer planned
    assert.equal((await sessionSets(page)).length, 2, 'the earlier squat and this bench set');
    await page.click('#tab-progress');
    await page.click('#tab-today');
    assert.ok(await page.$('#session-timer'), 'the session is still running');
    assert.deepEqual(errors, []);
    await context.close();
  });
});
