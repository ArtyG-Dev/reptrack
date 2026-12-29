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
});
