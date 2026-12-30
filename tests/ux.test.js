/* The consolidated usability pass, driven through the real UI in Chromium:
 * B1 layout, B2 exercise icons, B3 fast correction and clean-up, B4 speed,
 * B5 the one-more-rep nudge and B6 celebrations. Skips without Chromium.
 */

import test, { before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { openSite } from './helpers/site.mjs';
import { findChromium, launch } from './helpers/browser.mjs';

describe('ux', { skip: findChromium() ? false : 'no Chromium build available' }, () => {
  let site;
  let base;
  let browser;

  before(async () => {
    site = await openSite();
    base = `${site.root}index.html`;
    browser = await launch(chromium);
  });

  after(async () => {
    await browser?.close();
    await site.close();
  });

  /* A recogniser that says whatever window.__say holds, and a vibrate that records. */
  const STUBS = () => {
    window.__vibrations = [];
    navigator.vibrate = (pattern) => { window.__vibrations.push(pattern); return true; };
    class FakeRecognition {
      constructor() { this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; }
      start() {
        setTimeout(() => {
          this.onstart?.();
          const alternative = { transcript: window.__say || '', confidence: 0.94 };
          const result = Object.assign([alternative], { length: 1, isFinal: true });
          this.onresult?.({ results: Object.assign([result], { length: 1 }) });
          this.onend?.();
        }, 20);
      }
      abort() {}
      stop() {}
    }
    window.SpeechRecognition = FakeRecognition;
    window.webkitSpeechRecognition = FakeRecognition;
  };

  async function fresh({ init, viewport = { width: 393, height: 852 }, reducedMotion = 'no-preference', hasTouch = false } = {}) {
    const context = await browser.newContext({ viewport, reducedMotion, hasTouch });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(STUBS);
    if (init) await page.addInitScript(init);
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('#start-session');
    return { context, page, errors };
  }

  const say = (page, phrase) => page.evaluate((p) => { window.__say = p; }, phrase);
  async function voice(page, phrase) {
    await say(page, phrase);
    await page.click('#mic-button');
  }
  async function voiceLog(page, phrase) {
    await voice(page, phrase);
    await page.waitForSelector('#confirm-sheet button[type="submit"]', { state: 'visible' });
    await page.click('#confirm-sheet button[type="submit"]');
    await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
  }
  const db = (page, storeName) => page.evaluate((name) => new Promise((resolve) => {
    const req = indexedDB.open('reptrack');
    req.onsuccess = () => {
      const g = req.result.transaction(name).objectStore(name).getAll();
      g.onsuccess = () => { req.result.close(); resolve(g.result); };
    };
  }), storeName);
  const sets = async (page) => (await db(page, 'sets')).sort((a, b) => a.order - b.order);

  /* ---------------- B1 ---------------- */

  test('B1: every control on every tab is at least 48 × 48 px', async () => {
    const { context, page, errors } = await fresh();
    await page.click('#start-session');
    await voiceLog(page, 'bench press 60 kilos for 8');
    const small = [];
    for (const tab of ['today', 'diary', 'progress', 'exercises', 'settings']) {
      await page.click(`#tab-${tab}`);
      await page.waitForTimeout(150);
      // Open every closed section so nothing is measured hidden.
      for (let i = 0; i < 20; i += 1) {
        const closed = page.locator(`#view-${tab} .disclosure-trigger[aria-expanded="false"]`).first();
        if (!(await closed.count())) break;
        await closed.click();
        await page.waitForTimeout(60);
      }
      await page.waitForTimeout(100);
      small.push(...await page.evaluate((name) => {
        const out = [];
        const nodes = document.querySelectorAll(`#view-${name} button, #view-${name} select, #view-${name} input:not([type=checkbox]):not([type=radio]):not([type=file]), #view-${name} [role=button]:not(path), #view-${name} a[href], #view-${name} .toggle-row, .tab`);
        for (const n of nodes) {
          const r = n.getBoundingClientRect();
          if (!r.width || !r.height || n.closest('[hidden]')) continue;
          if (r.height < 47.5 || r.width < 47.5) out.push(`${name}: ${n.tagName.toLowerCase()} “${(n.getAttribute('aria-label') || n.textContent || n.id).trim().slice(0, 40)}” ${Math.round(r.width)}×${Math.round(r.height)}`);
        }
        return out;
      }, tab));
    }
    assert.deepEqual(small, [], 'controls under 48 px');
    assert.deepEqual(errors, []);
    await context.close();
  });

  test('B1: the tab bar has an SVG icon over a visible label on each tab', async () => {
    const { context, page } = await fresh();
    const tabs = await page.$$eval('.tab', (ts) => ts.map((t) => ({
      svg: Boolean(t.querySelector('svg.tab-icon[aria-hidden="true"]')),
      label: t.querySelector('.tab-label')?.textContent,
      below: t.querySelector('.tab-label').getBoundingClientRect().top >= t.querySelector('svg').getBoundingClientRect().bottom - 1
    })));
    assert.equal(tabs.length, 5);
    for (const t of tabs) { assert.ok(t.svg && t.below, JSON.stringify(t)); }
    assert.deepEqual(tabs.map((t) => t.label), ['Today', 'Diary', 'Progress', 'Exercises', 'Settings']);
    await context.close();
  });

  test('B1: Settings is five collapsible sections; only Appearance starts open, and the choice is remembered', async () => {
    const { context, page } = await fresh();
    await page.click('#tab-settings');
    const read = () => page.$$eval('#view-settings .disclosure-trigger', (ts) => ts.map((t) => [t.textContent.replace(/[▾▸]/g, '').trim(), t.getAttribute('aria-expanded')]));
    assert.deepEqual(await read(), [['Appearance', 'true'], ['Logging', 'false'], ['Effects and rewards', 'false'], ['Data and privacy', 'false'], ['Security', 'false']]);
    await page.focus('#settings-data-trigger');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#export-json', { state: 'visible' });
    await page.reload({ waitUntil: 'load' });
    await page.click('#tab-settings');
    assert.equal(await page.getAttribute('#settings-data-trigger', 'aria-expanded'), 'true');
    await context.close();
  });

  test('B1: empty states are an icon, one line and an action', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await page.waitForSelector('#view-today .empty');
    const today = await page.$eval('#view-today .empty', (n) => ({ svg: Boolean(n.querySelector('svg')), lines: n.querySelectorAll('p').length, action: n.querySelector('button')?.textContent }));
    assert.deepEqual(today, { svg: true, lines: 1, action: 'Add a set by hand' });
    await page.click('#tab-progress');
    await page.click('#empty-go-today');
    await page.waitForFunction(() => location.hash === '#today');
    await context.close();
  });

  /* ---------------- B2 ---------------- */

  test('B2: every starter has its own animated icon, each under 2 KB, named for screen readers; custom ones get their category', async () => {
    const { context, page, errors } = await fresh();
    const report = await page.evaluate(async () => {
      const { exerciseIcon, poseKeyFor } = await import('./js/exercise-icons.js');
      const { SEED_EXERCISES } = await import('./js/exercises-seed.js');
      return {
        seeds: SEED_EXERCISES.map((ex) => {
          const svg = exerciseIcon(ex);
          document.body.append(svg);
          const out = { name: ex.name, key: poseKeyFor(ex), bytes: new Blob([svg.outerHTML]).size, label: svg.getAttribute('aria-label'), role: svg.getAttribute('role') };
          svg.remove();
          return out;
        }),
        custom: ['strength', 'yoga', 'pilates', 'calisthenics', 'cardio', 'mobility'].map((category) => poseKeyFor({ name: 'Something New', category }))
      };
    });
    const keys = report.seeds.map((x) => x.key);
    assert.equal(new Set(keys).size, report.seeds.length, `one drawing per starter: ${keys.join(', ')}`);
    for (const x of report.seeds) {
      assert.ok(x.bytes <= 2048, `${x.name}: ${x.bytes} bytes`);
      assert.equal(x.role, 'img');
      assert.equal(x.label, `${x.name} movement`);
    }
    assert.deepEqual(report.custom, ['dumbbell curl', 'warrior ii', 'roll up', 'pull up', '@cardio', '@other']);
    console.log(`# icon sizes: ${Math.min(...report.seeds.map((x) => x.bytes))}–${Math.max(...report.seeds.map((x) => x.bytes))} bytes`);
    assert.deepEqual(errors, []);
    await context.close();
  });

  test('B2: the icon moves when its exercise is selected or being logged, and holds still otherwise', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await voice(page, 'bench press 60 kilos for 8');
    await page.waitForSelector('#sheet-exercise-icon svg');
    assert.equal(await page.$eval('#sheet-exercise-icon svg', (s) => s.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length > 0), true, 'selected → moving');
    await page.selectOption('#sheet-exercise', { label: 'Deadlift' });
    assert.equal(await page.getAttribute('#sheet-exercise-icon svg', 'data-pose'), 'deadlift', 'changing the exercise changes the icon');
    await page.click('#confirm-sheet button:has-text("Cancel")');
    await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
    await voiceLog(page, 'bench press 60 kilos for 8');
    const moving = () => page.$$eval('#view-today .ex-icon', (all) => all.map((s) => s.getAnimations({ subtree: true }).some((a) => a.playState === 'running')));
    await page.waitForFunction(() => document.querySelector('#view-today .ex-icon')?.getAnimations({ subtree: true }).some((a) => a.playState === 'running'));
    assert.deepEqual(await moving(), [true], 'the exercise being logged moves');

    await page.click('#tab-exercises');
    const idle = await page.$$eval('#view-exercises .ex-icon', (all) => all.filter((s) => s.getAnimations({ subtree: true }).length).length);
    assert.equal(idle, 0, 'list icons hold still until hovered');
    const first = page.locator('#view-exercises .ex-icon').first();
    await first.hover();
    assert.equal(await first.evaluate((s) => s.getAnimations({ subtree: true }).length > 0), true, 'hover plays it');
    await context.close();
  });

  test('B2: icons pause during voice recognition and in a hidden tab, and never move under reduced motion', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await voiceLog(page, 'bench press 60 kilos for 8');
    await page.waitForFunction(() => document.querySelector('#view-today .ex-icon')?.getAnimations({ subtree: true }).some((a) => a.playState === 'running'));
    const states = await page.evaluate(async () => {
      const icons = await import('./js/exercise-icons.js');
      const read = () => [...document.querySelectorAll('.ex-icon')].flatMap((s) => s.getAnimations({ subtree: true }).map((a) => a.playState));
      icons.setPaused(true);
      const voice = read();
      icons.setPaused(false);
      const resumed = read();
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      const hidden = read();
      return { voice: [...new Set(voice)], resumed: [...new Set(resumed)], hidden: [...new Set(hidden)] };
    });
    assert.deepEqual(states, { voice: ['paused'], resumed: ['running'], hidden: ['paused'] });
    await context.close();

    const reduced = await fresh({ reducedMotion: 'reduce' });
    await reduced.page.click('#start-session');
    await voiceLog(reduced.page, 'bench press 60 kilos for 8');
    await reduced.page.waitForSelector('#view-today .ex-icon');
    await reduced.page.locator('#view-today .ex-icon').hover();
    assert.equal(await reduced.page.$$eval('.ex-icon', (all) => all.flatMap((s) => s.getAnimations({ subtree: true })).length), 0, 'reduced motion: static');
    await reduced.context.close();
  });

  test('B2: voice input pauses the icons for as long as the mic is listening', async () => {
    const { context, page } = await fresh({ init: () => {
      // A recogniser that never answers, so the mic stays open.
      window.SpeechRecognition = class { start() { this.onstart?.(); } abort() {} stop() {} };
      window.webkitSpeechRecognition = window.SpeechRecognition;
    } });
    await page.click('#start-session');
    await page.evaluate(async () => {
      const { exerciseIcon, keepPlaying } = await import('./js/exercise-icons.js');
      const svg = keepPlaying(exerciseIcon({ name: 'Deadlift' }));
      svg.id = 'probe'; document.body.append(svg);
    });
    await page.waitForFunction(() => document.getElementById('probe').getAnimations({ subtree: true }).some((a) => a.playState === 'running'));
    await page.click('#mic-button');
    await page.waitForFunction(() => document.getElementById('probe').getAnimations({ subtree: true }).every((a) => a.playState === 'paused'));
    await context.close();
  });

  /* ---------------- B3 ---------------- */

  test('B3: swipe a set left to delete it, and Undo brings it back; the visible delete button does the same', async () => {
    const { context, page, errors } = await fresh({ hasTouch: true });
    await page.click('#start-session');
    await voiceLog(page, 'bench press 60 kilos for 8');
    await voiceLog(page, 'bench press 60 kilos for 6');
    await page.waitForFunction(() => document.querySelectorAll('.set-swipe').length === 2);
    // A real touch swipe, as a phone sends it.
    const cdp = await context.newCDPSession(page);
    const swipe = async (index, distance) => {
      await page.locator('.set-swipe').nth(index).evaluate((n) => n.scrollIntoView({ block: 'center' }));   // clear of the tab bar
      const box = await page.locator('.set-swipe').nth(index).boundingBox();
      const x0 = box.x + box.width - 20;
      const y = box.y + box.height / 2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
      for (let i = 1; i <= 10; i += 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 - (distance * i) / 10, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await swipe(1, 160);
    await page.waitForFunction(() => document.querySelectorAll('.set-swipe').length === 1);
    assert.equal((await sets(page)).length, 1);
    assert.match(await page.textContent('#toast'), /Deleted Bench press \(flat\) — 60 kg × 6/);
    await page.click('#toast button:has-text("Undo")');
    await page.waitForFunction(() => document.querySelectorAll('.set-swipe').length === 2);
    assert.deepEqual((await sets(page)).map((s) => s.reps), [8, 6]);

    // A short drag is not a delete.
    await swipe(0, 40);
    await page.waitForTimeout(200);
    assert.equal((await sets(page)).length, 2);

    await page.click('button[aria-label="Delete set 1 of Bench press (flat)"]');
    await page.waitForFunction(() => document.querySelectorAll('.set-swipe').length === 1);
    assert.match(await page.textContent('#toast'), /Undo/, 'no confirm sheet: Undo instead');
    await page.waitForTimeout(4500);
    assert.equal(await page.isVisible('#toast'), true, 'the Undo toast stays up for about 6 s');
    await page.click('#toast button:has-text("Undo")');
    await page.waitForFunction(() => document.querySelectorAll('.set-swipe').length === 2);
    assert.deepEqual(errors, []);
    await context.close();
  });

  test('B3: tap a set, then − / + corrects it at once (2 taps); steps are 2.5 kg and 5 lb; Undo reverts', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await voiceLog(page, 'bench press 60 kilos for 8');
    await page.click('button[aria-label^="Edit set 1 of Bench press (flat)"]');
    assert.equal(await page.getAttribute('button[aria-label^="Edit set 1 of Bench press (flat)"]', 'aria-expanded'), 'true');
    await page.click('#inline-reps-up');
    await page.waitForFunction(() => document.querySelector('.set-edit')?.textContent.includes('× 9'));
    assert.equal((await sets(page))[0].reps, 9);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'inline-reps-up', 'focus stays on the button for the next tap');
    await page.click('#inline-weight-up');
    await page.waitForFunction(() => document.querySelector('.set-edit')?.textContent.includes('62.5'));
    await page.click('#toast button:has-text("Undo")');
    await page.waitForFunction(() => document.querySelector('.set-edit')?.textContent.startsWith('60 kg'));
    assert.equal((await sets(page))[0].weight, 60);

    await voiceLog(page, 'bench press 135 pounds for 5');
    await page.click('button[aria-label^="Edit set 2 of Bench press (flat)"]');
    await page.click('#inline-weight-down');
    await page.waitForFunction(async () => document.querySelectorAll('.set-edit')[1]?.textContent.startsWith('130 lb'));
    await context.close();
  });

  test('B3: voice “scratch that”, “undo” and “delete last set” remove the last set with Undo; “that was 60 kilos” and “make that 8 reps” correct it', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await voiceLog(page, 'bench press 50 kilos for 10');
    await voiceLog(page, 'bench press 50 kilos for 10');
    for (const phrase of ['scratch that', 'undo', 'delete last set']) {
      if ((await sets(page)).length === 0) await voiceLog(page, 'bench press 50 kilos for 10');
      const before = (await sets(page)).length;
      await voice(page, phrase);
      await page.waitForFunction((n) => document.querySelectorAll('.set-swipe').length === n - 1, before);
      assert.match(await page.textContent('#toast'), /Deleted/, phrase);
    }
    await page.click('#toast button:has-text("Undo")');
    await page.waitForFunction(() => document.querySelectorAll('.set-swipe').length === 1);

    await voice(page, 'that was 60 kilos');
    await page.waitForSelector('#confirm-sheet[open]');
    assert.equal(await page.inputValue('#row-weight-0'), '60');
    await page.click('#confirm-sheet button[type="submit"]');
    await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
    await voice(page, 'make that 8 reps');
    await page.waitForSelector('#confirm-sheet[open]');
    assert.equal(await page.inputValue('#row-reps-0'), '8');
    await page.click('#confirm-sheet button[type="submit"]');
    await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
    const [only] = await sets(page);
    assert.deepEqual([only.weight, only.reps], [60, 8]);
    await context.close();
  });

  test('B3: a misheard exercise shows under “Created by voice — review”; Merge moves its sets, learns the name, and Undo reverts', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await voice(page, 'sled push 60 kilos for 8');
    await page.waitForSelector('#create-exercise');
    await page.click('#create-assign-later');
    await page.waitForSelector('#confirm-sheet h2:has-text("Confirm sets")');
    await page.click('#confirm-sheet button[type="submit"]');
    await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
    await page.click('#tab-exercises');
    await page.waitForSelector('#voice-review');
    assert.match(await page.textContent('#voice-review'), /Sled Push/);
    await page.click('#voice-review button[aria-label="Merge Sled Push into another exercise"]');
    await page.selectOption('#merge-target', { label: 'Bench press (flat)' });
    await page.click('#merge-confirm');
    await page.waitForFunction(() => !document.getElementById('voice-review'));
    assert.match(await page.textContent('#toast'), /Merged into Bench press \(flat\): 1 set moved/);
    const ex = await db(page, 'exercises');
    assert.equal(ex.some((e) => e.name === 'Sled Push'), false);
    const bench = ex.find((e) => e.name === 'Bench press (flat)');
    assert.equal((await sets(page)).every((s) => s.exerciseId === bench.id), true);

    // Saying the misheard name again now finds Bench press (flat).
    await page.click('#tab-today');
    await voice(page, 'sled push 60 kilos for 8');
    await page.waitForSelector('#confirm-sheet h2:has-text("Confirm sets")');
    assert.equal(await page.$eval('#sheet-exercise', (s) => s.selectedOptions[0].textContent), 'Bench press (flat)');
    await page.click('#confirm-sheet button:has-text("Cancel")');

    // And the editor shows what it learned, removable.
    await page.click('#tab-exercises');
    await page.click('button[aria-label="Edit Bench press (flat)"]');
    await page.waitForSelector('#ex-learned button[aria-label="Forget “sled push”"]');
    await page.click('#confirm-sheet button:has-text("Cancel")');
    await context.close();
  });

  test('B3: removing an exercise with history offers merge, archive or delete-with-sets (asked twice); bulk select archives and deletes, with Undo', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await voiceLog(page, 'deadlift 140 kilos for 5');
    await page.click('#tab-exercises');
    await page.click('button[aria-label="Delete Deadlift"]');
    await page.waitForSelector('#remove-archive');
    await page.click('#remove-archive');
    await page.waitForSelector('#exercises-archived-trigger');
    assert.equal(await page.isVisible('button[aria-label="Delete Deadlift"]'), false, 'archived: out of the list');
    assert.equal((await sets(page)).length, 1, 'history kept');
    await page.click('#toast button:has-text("Undo")');
    await page.waitForSelector('button[aria-label="Delete Deadlift"]');

    await page.click('button[aria-label="Delete Deadlift"]');
    await page.click('#remove-delete');
    await page.waitForSelector('#confirm-sheet h2:has-text("Delete 1 set too?")');
    await page.click('#confirm-sheet button:has-text("Delete them")');
    await page.waitForFunction(() => !document.querySelector('button[aria-label="Delete Deadlift"]'));
    assert.equal((await sets(page)).length, 0);
    await page.click('#toast button:has-text("Undo")');
    await page.waitForSelector('button[aria-label="Delete Deadlift"]');
    assert.equal((await sets(page)).length, 1);

    await page.click('#ex-select');
    await page.check('#select-' + (await db(page, 'exercises')).find((e) => e.name === 'Leg Curl').id);
    await page.check('#select-' + (await db(page, 'exercises')).find((e) => e.name === 'Leg Extension').id);
    assert.equal(await page.textContent('#bulk-delete'), 'Delete (2)');
    await page.click('#bulk-archive');
    await page.waitForSelector('#exercises-archived-trigger');
    const archived = (await db(page, 'exercises')).filter((e) => e.archived).map((e) => e.name).sort();
    assert.deepEqual(archived, ['Leg Curl', 'Leg Extension']);
    await page.click('#ex-select');
    await page.check('#select-' + (await db(page, 'exercises')).find((e) => e.name === 'Deadlift').id);
    await page.click('#bulk-delete');
    await page.waitForSelector('#confirm-sheet h2:has-text("Delete 1 exercise and 1 set?")');
    await page.click('#confirm-sheet button:has-text("Delete them")');
    await page.waitForFunction(() => /Deleted Deadlift and 1 set/.test(document.getElementById('toast').textContent));
    await context.close();
  });

  test('B3: correcting the exercise in the sheet teaches the heard name; “Or was it one you already have?” does too', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await voice(page, 'incline 60 kilos for 8');            // matches Bench press (incline) by alias…
    await page.waitForSelector('#confirm-sheet[open]');
    await page.selectOption('#sheet-exercise', { label: 'Overhead Press' });   // …but it was this
    await page.fill('#row-weight-0', '40');
    await page.fill('#row-reps-0', '8');
    await page.click('#confirm-sheet button[type="submit"]');
    await page.waitForFunction(() => /Next time “incline” means Overhead Press/.test(document.getElementById('toast').textContent));
    const ohp = (await db(page, 'exercises')).find((e) => e.name === 'Overhead Press');
    assert.ok(ohp.learnedAliases.includes('incline'));

    await voice(page, 'kettlebell windmill 60 kilos for 5');
    await page.waitForSelector('#create-exercise');
    await page.selectOption('#existing-ex', { label: 'Front Squat' });
    await page.click('#create-use-existing');
    await page.waitForSelector('#confirm-sheet h2:has-text("Confirm sets")');
    assert.equal(await page.$eval('#sheet-exercise', (s) => s.selectedOptions[0].textContent), 'Front Squat');
    const fs = (await db(page, 'exercises')).find((e) => e.name === 'Front Squat');
    assert.ok(fs.learnedAliases.includes('kettlebell windmill'));
    await context.close();
  });

  const putSetting = (page, key, value) => page.evaluate(([k, v]) => new Promise((resolve) => {
    const req = indexedDB.open('reptrack');
    req.onsuccess = () => { const tx = req.result.transaction('settings', 'readwrite'); tx.objectStore('settings').put({ key: k, value: v }); tx.oncomplete = () => { req.result.close(); resolve(); }; };
  }), [key, value]);
  const celebrations = (page) => page.evaluate(() => window.__celebrate.getDiagnostics());

  /* ---------------- B4 ---------------- */

  test('B4: “Same again” logs the last set in one tap, with Undo; a save gives a short buzz', async () => {
    const { context, page, errors } = await fresh();
    await page.click('#start-session');
    assert.equal(await page.$('#repeat-last'), null, 'nothing to repeat yet');
    await voiceLog(page, 'bench press 60 kilos for 8');
    await page.waitForFunction(() => window.__vibrations.includes(15), null, { timeout: 3000 });   // a short tap on save
    await page.click('#repeat-last');
    await page.waitForFunction(() => document.querySelectorAll('.set-swipe').length === 2);
    const [a, b] = await sets(page);
    assert.deepEqual([b.exerciseId, b.weight, b.unit, b.reps], [a.exerciseId, 60, 'kg', 8]);
    assert.match(await page.textContent('#toast'), /Logged Bench press \(flat\) — 60 kg × 8 again/);
    await page.click('#toast button:has-text("Undo")');
    await page.waitForFunction(() => document.querySelectorAll('.set-swipe').length === 1);
    assert.equal((await sets(page)).length, 1);
    assert.deepEqual(errors, []);
    await context.close();
  });

  test('B4: rest can be skipped or changed by 15 s; the session buttons sit within thumb reach at any scroll', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await voiceLog(page, 'bench press 60 kilos for 8');
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForFunction(() => document.getElementById('rest-timer')?.textContent, null, { timeout: 900 });   // before the 1 s tick
    assert.match(await page.textContent('#rest-timer'), /Rest 01:(2\d|30)/, 'the countdown shows at once');
    await page.click('#rest-plus');
    assert.match(await page.textContent('#rest-timer'), /Rest 01:(4\d)/);
    await page.click('#rest-minus');
    await page.click('#rest-minus');
    assert.match(await page.textContent('#rest-timer'), /Rest 01:(1\d)/);
    await page.click('#rest-skip');
    assert.equal(await page.textContent('#rest-timer'), '');

    for (let i = 0; i < 5; i += 1) await page.click('#repeat-last');
    const viewport = page.viewportSize();
    for (const where of ['top', 'bottom']) {
      await page.evaluate((w) => scrollTo(0, w === 'top' ? 0 : document.body.scrollHeight), where);
      await page.waitForTimeout(100);
      const bar = await page.$eval('.action-bar', (n) => n.getBoundingClientRect().toJSON());
      const tabs = await page.$eval('.tabbar', (n) => n.getBoundingClientRect().top);
      assert.ok(bar.bottom <= tabs + 0.5, `${where}: the bar clears the tab bar`);
      assert.ok(bar.top >= viewport.height * 0.6, `${where}: in the bottom of the screen (${Math.round(bar.top)})`);
    }
    await context.close();
  });

  test('B4: the last session’s sets show as a hint under the exercise', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await voiceLog(page, 'bench press 60 kilos for 8');
    await page.click('#repeat-last');
    await page.click('#view-today button:has-text("End session")');
    await page.click('#confirm-sheet button:has-text("End session")');
    await page.click('#start-session');
    await voiceLog(page, 'bench press 62.5 kilos for 6');
    const id = (await db(page, 'exercises')).find((e) => e.name === 'Bench press (flat)').id;
    assert.match(await page.textContent(`#last-time-${id}`), /^Last time \(\d{4}-\d\d-\d\d\): 60 kg × 8, 8$/);
    await context.close();
  });

  /* ---------------- B5 ---------------- */

  test('B5: matching your best reps at a weight suggests one more rep, with the form qualifier; the toggle and a deload silence it', async () => {
    const { context, page } = await fresh();
    await page.click('#start-session');
    await voiceLog(page, 'bench press 60 kilos for 8');
    assert.equal(await page.$('#one-more-rep'), null, 'a first set is a record, not a nudge');
    await page.click('#repeat-last');
    await page.waitForSelector('#one-more-rep');
    assert.match(await page.textContent('#one-more-rep'), /matches your best at 60 kg × 8.*one more rep.*only if your form stays clean/);
    await page.click('#view-today button:has-text("End session")');
    await page.click('#confirm-sheet button:has-text("End session")');

    // A deload session: nothing.
    await page.click('#start-session');
    await page.fill('#session-notes', 'Deload week');
    await page.dispatchEvent('#session-notes', 'change');
    await voiceLog(page, 'bench press 60 kilos for 8');
    await page.waitForTimeout(200);
    assert.equal(await page.$('#one-more-rep'), null, 'deload');
    await page.click('#view-today button:has-text("Discard session")');
    await page.click('#confirm-sheet button:has-text("Discard")');

    // Switched off in Settings → Logging: nothing.
    await page.click('#tab-settings');
    await page.click('#settings-logging-trigger');
    await page.uncheck('#set-one-more-rep');
    await page.click('#tab-today');
    await page.click('#start-session');
    await voiceLog(page, 'bench press 60 kilos for 8');
    await page.waitForTimeout(200);
    assert.equal(await page.$('#one-more-rep'), null, 'toggle off');
    await context.close();
  });

  /* ---------------- B6 ---------------- */

  test('B6: a record celebrates in 1.2–1.5 s, announced politely, with a buzz; the weekly goal follows it, never over it', async () => {
    const { context, page, errors } = await fresh();
    await putSetting(page, 'weeklyGoalDays', 1);
    await page.reload({ waitUntil: 'load' });
    await page.click('#start-session');
    const t0 = Date.now();
    await voiceLog(page, 'bench press 60 kilos for 8');
    await page.waitForFunction(() => window.__celebrate.getDiagnostics().running);
    assert.equal(await page.getAttribute('#celebrate-live', 'aria-live'), 'polite');
    await page.waitForFunction(() => /Personal record on Bench press \(flat\)/.test(document.getElementById('celebrate-live')?.textContent));
    assert.ok((await page.evaluate(() => window.__vibrations)).some((p) => Array.isArray(p) && p.join() === '20,40,20'));
    await page.waitForFunction(() => window.__celebrate.getDiagnostics().kinds.includes('goal'), null, { timeout: 5000 });
    const firstEnded = Date.now() - t0;
    assert.ok(firstEnded >= 1100, `the record played out first (${firstEnded} ms)`);
    await page.waitForFunction(() => !window.__celebrate.getDiagnostics().running, null, { timeout: 5000 });
    const d = await celebrations(page);
    assert.deepEqual(d.kinds, ['pr', 'goal']);
    assert.ok(d.maxBright <= 0.25, `at most a quarter of the screen at full brightness (${d.maxBright})`);
    assert.equal(await page.$eval('#celebrate', (c) => getComputedStyle(c).pointerEvents), 'none');
    // The goal is celebrated once a week.
    await page.click('#repeat-last');
    await voiceLog(page, 'bench press 65 kilos for 8');
    await page.waitForFunction(() => !window.__celebrate.getDiagnostics().running && window.__celebrate.getDiagnostics().kinds.length === 3, null, { timeout: 5000 });
    assert.deepEqual((await celebrations(page)).kinds, ['pr', 'goal', 'pr']);
    assert.deepEqual(errors, []);
    await context.close();
  });

  test('B6: fireworks never put more than 3 flashes in any second, however many are asked for', async () => {
    const { context, page } = await fresh();
    for (let round = 0; round < 6; round += 1) {
      await page.evaluate(() => window.__celebrate.celebrate('goal', 'Weekly goal reached.'));
      await page.waitForTimeout(200);
    }
    await page.waitForFunction(() => !window.__celebrate.getDiagnostics().running, null, { timeout: 10000 });
    const { flashTimes, flashesRefused } = await celebrations(page);
    const { maxInWindow } = await import('../js/theme-engine.js');
    assert.ok(flashTimes.length >= 1, 'fireworks did flash');
    assert.ok(maxInWindow(flashTimes) <= 3, `${maxInWindow(flashTimes)} flashes in one second`);
    assert.ok(flashTimes.length + flashesRefused >= 3);
    await context.close();
  });

  test('B6: reduced motion shows a still badge; Settings can turn celebrations off; ending a session celebrates', async () => {
    const reducedRun = await fresh({ reducedMotion: 'reduce' });
    await reducedRun.page.click('#start-session');
    await voiceLog(reducedRun.page, 'bench press 60 kilos for 8');
    await reducedRun.page.waitForSelector('#celebrate-badge:not([hidden])');
    assert.equal(await reducedRun.page.textContent('#celebrate-badge'), 'Personal record');
    const rd = await celebrations(reducedRun.page);
    assert.equal(rd.frames, 0, 'no animation frames under reduced motion');
    assert.equal(await reducedRun.page.$('canvas#celebrate'), null);
    await reducedRun.context.close();

    const { context, page } = await fresh();
    await page.click('#start-session');
    await voiceLog(page, 'bench press 60 kilos for 8');
    await page.waitForFunction(() => !window.__celebrate.getDiagnostics().running, null, { timeout: 5000 });
    await page.click('#view-today button:has-text("End session")');
    await page.click('#confirm-sheet button:has-text("End session")');
    await page.waitForFunction(() => window.__celebrate.getDiagnostics().lastKind === 'session');
    await page.waitForFunction(() => !window.__celebrate.getDiagnostics().running, null, { timeout: 5000 });

    await page.click('#tab-settings');
    await page.click('#settings-effects-trigger');
    await page.uncheck('#set-celebrations');
    await page.click('#tab-today');
    await page.click('#start-session');
    await voiceLog(page, 'squat 100 kilos for 5');
    await page.waitForTimeout(300);
    assert.deepEqual((await celebrations(page)).kinds, ['pr', 'session'], 'off: nothing more');
    await context.close();
  });

  test('B6: a new Kemet tier celebrates once, without a number; a first reading only records the level', async () => {
    const { context, page } = await fresh();
    await putSetting(page, 'theme', 'kemet');
    await putSetting(page, 'celebratedLevel', 0);
    await putSetting(page, 'celebrations', true);
    await page.reload({ waitUntil: 'load' });
    await page.click('#start-session');
    await voiceLog(page, 'bench press 60 kilos for 8');
    await page.waitForFunction(() => window.__celebrate.getDiagnostics().kinds.includes('level'), null, { timeout: 6000 });
    const text = await page.textContent('#celebrate-live');
    assert.doesNotMatch(text || '', /\d/, 'the activity visuals never speak a number');
    const level = (await db(page, 'settings')).find((x) => x.key === 'celebratedLevel').value;
    assert.ok(level >= 1);
    await context.close();
  });
});
