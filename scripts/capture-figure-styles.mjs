/* Screenshots for VISUALS.md → "Figure styles": Ink and Marble × neutral,
 * male and female at the front and three-quarter views, Ink's frame fade at
 * 0°, 15°, 30° and 90°, the muscle panel, and the session add flow.
 *
 *   node scripts/capture-figure-styles.mjs   → docs/screenshots/figure-styles/*.jpg
 *
 * Data is logged through the real UI, so every number on screen is one the
 * app computed itself.
 */

import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { listen } from './serve.mjs';
import { findChromium, launch } from '../tests/helpers/browser.mjs';
import { THREE_QUARTER_YAW } from '../js/mannequin.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'docs/screenshots/figure-styles');
mkdirSync(OUT, { recursive: true });
if (!findChromium()) { console.error('No Chromium available.'); process.exit(1); }

const { server, port } = await listen(0);
const origin = `http://127.0.0.1:${port}`;
const browser = await launch(chromium);
const shot = async (handle, name) => { await handle.evaluate((n) => n.scrollIntoView({ block: 'center' })); await handle.screenshot({ path: join(OUT, `${name}.jpg`), type: 'jpeg', quality: 85 }); console.log(`  ${name}`); };
const DEG = Math.PI / 180;

async function logPhrase(page, phrase) {
  await page.click('#mic-button');
  await page.fill('#prompt-input', phrase);
  await page.click('#prompt-sheet button[type="submit"]');
  await page.click('#confirm-sheet button[type="submit"]');
  await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
}
const quiet = (page) => page.waitForTimeout(3200);   // let a toast clear: it is not the subject

try {
  const context = await browser.newContext({ viewport: { width: 393, height: 900 }, deviceScaleFactor: 2 });
  await context.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  const page = await context.newPage();
  await page.goto(`${origin}/index.html`, { waitUntil: 'load' });
  await page.waitForSelector('#start-session');
  await page.click('#start-session');
  for (const p of [
    'squat 100 kilos 4 sets of 5', 'deadlift 140 kilos 3 sets of 3', 'bench press 60 kilos 3 sets of 8',
    'pull ups 3 sets of 8', 'overhead press 40 kilos 2 sets of 6', 'push ups 2 sets of 20', 'dumbbell curl 14 kilos 3 sets of 10'
  ]) await logPhrase(page, p);
  await page.click('#view-today button:has-text("End session")');
  await page.click('#confirm-sheet button:has-text("End session")');
  await page.waitForSelector('#start-session');
  await page.waitForTimeout(3500);                       // the celebration is not the subject

  const setFigure = async (figure) => {
    await page.click('#tab-settings');
    await page.selectOption('#set-body-figure', figure);
    await quiet(page);
    await page.click('#tab-progress');
    await page.waitForSelector('#mm-stage canvas');
  };
  const setStyle = async (style) => {
    await page.click(`#muscle-map [aria-label="Figure style"] button[data-value="${style}"]`);
    await page.waitForFunction((s) => window.__muscleMap.get().style === s, style);
  };

  // Both styles × three figures × front and three-quarter.
  for (const figure of ['neutral', 'male', 'female']) {
    await setFigure(figure);
    for (const style of ['ink', 'marble']) {
      await setStyle(style);
      for (const [name, yaw] of [['front', 0], ['3q', THREE_QUARTER_YAW]]) {
        await page.evaluate((y) => window.__muscleMap.setView(y, 0), yaw);
        await shot(await page.$('#mm-stage'), `${style}-${figure}-${name}`);
      }
    }
  }

  // Ink's frame fade.
  await setFigure('neutral');
  await setStyle('ink');
  for (const deg of [0, 15, 30, 90]) {
    await page.evaluate((y) => window.__muscleMap.setView(y, 0), deg * DEG);
    await shot(await page.$('#mm-stage'), `fade-${deg}`);
  }
  await page.evaluate(() => window.__muscleMap.setView(0, 0));
  await shot(await page.$('#muscle-map'), 'card-ink');
  await setStyle('marble');
  await shot(await page.$('#muscle-map'), 'card-marble');
  await setStyle('ink');

  // The panel, two exercises chosen, with no session running.
  await page.click('#mm-rank button[data-muscle="hamstrings"]');
  await page.waitForSelector('#muscle-sheet');
  await page.click('#muscle-sheet button[aria-label="Add Leg Curl"]');
  await page.click('#muscle-sheet button[aria-label="Add Romanian Deadlift"]');
  await shot(await page.$('#confirm-sheet'), 'panel-start');
  await page.click('#muscle-go');
  await page.click('#tab-today');
  await page.waitForSelector('#planned-exercises');
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(OUT, 'session-started.jpg'), type: 'jpeg', quality: 85 });
  console.log('  session-started');
  await quiet(page);

  // A running session: adding to it.
  await page.click('#tab-progress');
  await page.click('#mm-rank button[data-muscle="calves"]');
  await page.waitForSelector('#muscle-sheet');
  await page.click('#muscle-sheet button[aria-label="Add Calf Raise"]');
  await shot(await page.$('#confirm-sheet'), 'panel-add');
  await page.click('#muscle-go');
  await page.click('#tab-today');
  await page.waitForTimeout(300);
  await shot(await page.$('#planned-exercises'), 'planned');
  await context.close();
} finally {
  await browser.close();
  server.close();
}
