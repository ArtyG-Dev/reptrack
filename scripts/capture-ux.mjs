/* Screenshots of the usability pass for VISUALS.md → docs/screenshots/ux/.
 *   node scripts/capture-ux.mjs
 * Phone-sized (393 × 852) at 2× so they read on a high-density screen. */

import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { openSite } from '../tests/helpers/site.mjs';
import { launch } from '../tests/helpers/browser.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'docs/screenshots/ux');
mkdirSync(OUT, { recursive: true });

const site = await openSite();
const browser = await launch(chromium);

async function open({ theme = 'light', reducedMotion = 'no-preference' } = {}) {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, reducedMotion, hasTouch: true });
  await context.addInitScript(() => {
    navigator.vibrate = () => true;
    class FakeRecognition {
      start() { setTimeout(() => { const r = Object.assign([{ transcript: window.__say || '', confidence: 0.94 }], { length: 1, isFinal: true }); this.onresult?.({ results: Object.assign([r], { length: 1 }) }); this.onend?.(); }, 20); }
      abort() {} stop() {}
    }
    window.SpeechRecognition = FakeRecognition;
    window.webkitSpeechRecognition = FakeRecognition;
  });
  const page = await context.newPage();
  await page.goto(`${site.root}index.html`, { waitUntil: 'load' });
  await page.waitForSelector('#start-session');
  if (theme !== 'light') {
    await page.evaluate((t) => new Promise((resolve) => {
      const req = indexedDB.open('reptrack');
      req.onsuccess = () => { const tx = req.result.transaction('settings', 'readwrite'); tx.objectStore('settings').put({ key: 'theme', value: t }); tx.oncomplete = () => { req.result.close(); resolve(); }; };
    }), theme);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#start-session');
  }
  return { context, page };
}

async function voiceLog(page, phrase) {
  await page.evaluate((p) => { window.__say = p; }, phrase);
  await page.click('#mic-button');
  await page.waitForSelector('#confirm-sheet button[type="submit"]', { state: 'visible' });
  await page.click('#confirm-sheet button[type="submit"]');
  await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
}
const settle = (page) => page.waitForFunction(() => !window.__celebrate?.getDiagnostics().running, null, { timeout: 8000 });
const shot = async (page, name) => { await page.screenshot({ path: join(OUT, `${name}.jpg`), type: 'jpeg', quality: 85 }); console.log(`  ${name}.jpg`); };

/* 1. Today: the action bar, steppers, last-time hint, one-more-rep. */
{
  const { context, page } = await open();
  await page.click('#start-session');
  await voiceLog(page, 'bench press 60 kilos for 8');
  await page.click('#repeat-last');
  await page.click('#view-today button:has-text("End session")');
  await page.click('#confirm-sheet button:has-text("End session")');
  await settle(page);
  await page.click('#start-session');
  await voiceLog(page, 'bench press 60 kilos for 8');
  await settle(page);
  await page.click('#repeat-last');
  await page.waitForSelector('#one-more-rep');
  await page.click('button[aria-label^="Edit set 2 of Bench Press"]');
  await page.locator('.set-row').nth(1).evaluate((n) => n.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(1600);
  await shot(page, 'today-bar-steppers-hint');

  // Mid-swipe: the row shows it will delete.
  const cdp = await context.newCDPSession(page);
  await page.locator('.set-swipe').nth(0).evaluate((n) => n.scrollIntoView({ block: 'center' }));
  const box = await page.locator('.set-swipe').nth(0).boundingBox();
  const x0 = box.x + box.width - 20; const y = box.y + box.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= 6; i += 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 - i * 12, y }] });
  await shot(page, 'today-swipe-to-delete');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 - 160, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForSelector('#toast:not([hidden])');
  await shot(page, 'today-deleted-undo');
  await context.close();
}

/* 2. Exercises: voice review, merge sheet, delete options, archived, bulk select. */
{
  const { context, page } = await open();
  await page.click('#start-session');
  await page.evaluate(() => { window.__say = 'sled push 60 kilos for 8'; });
  await page.click('#mic-button');
  await page.waitForSelector('#create-exercise');
  await shot(page, 'create-or-use-existing');
  await page.click('#create-assign-later');
  await page.waitForSelector('#confirm-sheet h2:has-text("Confirm sets")');
  await page.click('#confirm-sheet button[type="submit"]');
  await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
  await settle(page);
  await page.click('#tab-exercises');
  await page.waitForSelector('#voice-review');
  await shot(page, 'exercises-voice-review');
  await page.click('#voice-review button[aria-label="Merge Sled Push into another exercise"]');
  await page.selectOption('#merge-target', { label: 'Leg Press' });
  await shot(page, 'exercises-merge-sheet');
  await page.click('#confirm-sheet button:has-text("Cancel")');
  await page.click('#voice-review button[aria-label="Delete Sled Push"]');
  await page.waitForSelector('#remove-archive');
  await shot(page, 'exercises-delete-options');
  await page.click('#remove-archive');
  await page.click('#ex-select');
  await page.locator('#view-exercises input[type=checkbox][id^="select-"]').nth(0).check();
  await page.locator('#view-exercises input[type=checkbox][id^="select-"]').nth(1).check();
  await shot(page, 'exercises-bulk-select');
  await context.close();
}

/* 3. Settings sections. */
{
  const { context, page } = await open();
  await page.click('#tab-settings');
  await page.waitForTimeout(200);
  await shot(page, 'settings-sections');
  await context.close();
}

/* 4. Celebrations mid-burst on three themes, and the reduced-motion badge. */
for (const [theme, kind] of [['light', 'pr'], ['kemet', 'level'], ['forge', 'goal']]) {
  const { context, page } = await open({ theme });
  await page.evaluate((k) => window.__celebrate.celebrate(k, 'Screenshot'), kind);
  await page.waitForTimeout(kind === 'pr' ? 450 : 650);
  await shot(page, `celebrate-${kind}-${theme}`);
  await context.close();
}
{
  const { context, page } = await open({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.__celebrate.celebrate('pr', 'Personal record.'));
  await page.waitForSelector('#celebrate-badge:not([hidden])');
  await shot(page, 'celebrate-reduced-motion-badge');
  await context.close();
}

/* 5. Exercise icons in the set sheet, on a dark skin. */
{
  const { context, page } = await open({ theme: 'terminal' });
  await page.click('#start-session');
  await page.evaluate(() => { window.__say = 'deadlift 140 kilos for 5'; });
  await page.click('#mic-button');
  await page.waitForSelector('#confirm-sheet[open]');
  await page.waitForTimeout(700);
  await shot(page, 'sheet-exercise-icon-terminal');
  await context.close();
}

await browser.close();
await site.close();
console.log(`→ ${OUT}`);
