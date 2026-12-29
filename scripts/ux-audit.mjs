/* UX audit: taps and time for the six core tasks, in real Chromium.
 *
 *   node scripts/ux-audit.mjs <label> [--url <site>]   → .reports/ux-audit-<label>.json
 *
 * Every tap goes through tap(), which counts it. Speech is a stubbed
 * recogniser (saying a phrase is not a tap). Time runs from the first tap of a
 * task to the moment its result is visible in the app's own data, so it
 * measures the interface, not a person's typing. Each task takes the shortest
 * path the UI on screen offers, so the same script measures before and after.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { openSite } from '../tests/helpers/site.mjs';
import { launch } from '../tests/helpers/browser.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const label = process.argv[2] || 'run';
const urlArg = process.argv.indexOf('--url');
if (urlArg > -1) process.env.REPTRACK_SITE = process.argv[urlArg + 1];

const site = await openSite();
const browser = await launch(chromium);
const context = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: false });
await context.addInitScript(() => {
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
});
const page = await context.newPage();
await page.goto(`${site.root}index.html`, { waitUntil: 'load' });
await page.waitForSelector('#start-session');

let taps = 0;
const tap = async (selector) => { taps += 1; await page.click(selector); };
const say = (phrase) => page.evaluate((p) => { window.__say = p; }, phrase);
const has = async (selector) => (await page.$(selector)) !== null && page.isVisible(selector);
const sets = () => page.evaluate(() => new Promise((resolve) => {
  const req = indexedDB.open('reptrack');
  req.onsuccess = () => { const g = req.result.transaction('sets').objectStore('sets').getAll(); g.onsuccess = () => { req.result.close(); resolve(g.result.sort((a, b) => a.order - b.order)); }; };
}));
const exercises = () => page.evaluate(() => new Promise((resolve) => {
  const req = indexedDB.open('reptrack');
  req.onsuccess = () => { const g = req.result.transaction('exercises').objectStore('exercises').getAll(); g.onsuccess = () => { req.result.close(); resolve(g.result); }; };
}));
const until = async (fn) => { for (let i = 0; i < 200; i += 1) { if (await fn()) return; await page.waitForTimeout(25); } throw new Error('timed out'); };

async function task(name, target, run) {
  taps = 0;
  const t0 = Date.now();
  const path = await run();
  const ms = Date.now() - t0;
  console.log(`${name.padEnd(34)} ${String(taps).padStart(2)} taps  ${String(ms).padStart(5)} ms  (${path})`);
  return { name, taps, ms, target, met: target == null ? null : taps <= target, path };
}

const results = [];

results.push(await task('1. Start a session', null, async () => {
  await tap('#start-session');
  await page.waitForSelector('#mic-button');
  return 'Start session';
}));

results.push(await task('2. Log one set of a known exercise', 2, async () => {
  await say('bench press 60 kilos for 8');
  await tap('#mic-button');
  await page.waitForSelector('#confirm-sheet button[type="submit"]');
  await tap('#confirm-sheet button[type="submit"]');
  await until(async () => (await sets()).length === 1);
  return 'mic → confirm';
}));

results.push(await task('3. Repeat the last set', 1, async () => {
  if (await has('#repeat-last')) {
    await tap('#repeat-last');
    await until(async () => (await sets()).length === 2);
    return 'Repeat button (Undo toast)';
  }
  await say('same again');
  await tap('#mic-button');
  await page.waitForSelector('#confirm-sheet button[type="submit"]');
  await tap('#confirm-sheet button[type="submit"]');
  await until(async () => (await sets()).length === 2);
  return 'mic “same again” → confirm';
}));

results.push(await task('4. Correct a wrongly parsed set', 2, async () => {
  // The last set was heard as 8 reps; it was 9.
  const last = (await sets()).at(-1);
  await tap(`button[aria-label^="Edit set 2 of Bench Press"]`);
  if (await has('#inline-reps-up')) {
    await tap('#inline-reps-up');
    await until(async () => (await sets()).find((s) => s.id === last.id).reps === 9);
    return 'tap set → reps +';
  }
  await tap('#confirm-sheet button[aria-label="Set 1 reps up"]');
  await tap('#confirm-sheet button[type="submit"]');
  await until(async () => (await sets()).find((s) => s.id === last.id).reps === 9);
  return 'tap set → reps + → Save';
}));

// A wrongly created exercise, from a misheard phrase, for task 5.
await say('zercher hold 60 kilos for 8');
await page.click('#mic-button');
await page.waitForSelector('#create-exercise');
await page.click('#create-assign-later');
await page.waitForSelector('#confirm-sheet h2:has-text("Confirm sets")');
await page.click('#confirm-sheet button:has-text("Cancel")');
await until(async () => (await exercises()).some((e) => e.name === 'Zercher Hold'));

results.push(await task('5. Delete a wrongly created exercise', 2, async () => {
  await tap('#tab-exercises');
  if (await has('#voice-review button[aria-label="Delete Zercher Hold"]')) {
    await tap('#voice-review button[aria-label="Delete Zercher Hold"]');
    await until(async () => !(await exercises()).some((e) => e.name === 'Zercher Hold'));
    return 'Exercises → review row ✕ (Undo toast)';
  }
  const trigger = page.locator('#view-exercises button.disclosure-trigger:has-text("Strength")');
  if (await trigger.getAttribute('aria-expanded') !== 'true') await tap('#view-exercises button.disclosure-trigger:has-text("Strength")');
  await tap('button[aria-label="Delete Zercher Hold"]');
  await tap('#confirm-sheet button:has-text("Delete")');
  await until(async () => !(await exercises()).some((e) => e.name === 'Zercher Hold'));
  return 'Exercises → open Strength → ✕ → confirm';
}));

results.push(await task('6. End the session', null, async () => {
  await tap('#tab-today');
  await tap('#view-today button:has-text("End session")');
  await tap('#confirm-sheet button:has-text("End session")');
  await page.waitForSelector('#start-session');
  return 'Today → End session → confirm';
}));

await browser.close();
await site.close();
mkdirSync(join(ROOT, '.reports'), { recursive: true });
writeFileSync(join(ROOT, '.reports', `ux-audit-${label}.json`), JSON.stringify({ label, at: new Date().toISOString(), results }, null, 2));
