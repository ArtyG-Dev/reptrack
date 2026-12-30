/* Re-verifies the deployed site after a push, the same way each time:
 *   1. the service worker serves the expected cache version;
 *   2. after one visit, the app reloads with the network cut off;
 *   3. a backup made by the build before this work (schema 1) imports complete;
 *   4. the features of each stage shipped so far work on the live build.
 *
 *   node scripts/verify-live.mjs <expected cache name> [--url <site>]
 */

import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { launch } from '../tests/helpers/browser.mjs';

const expectCache = process.argv[2];
const expect = expectCache;
const urlArg = process.argv.indexOf('--url');
const SITE = (urlArg > -1 ? process.argv[urlArg + 1] : 'https://artyg-dev.github.io/reptrack/').replace(/\/?$/, '/');
const BACKUP = JSON.parse(readFileSync(new URL('../tests/fixtures/backup-live-schema1.json', import.meta.url), 'utf8'));

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok), detail }); };

const browser = await launch(chromium);
try {
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 393, height: 852 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });

  // 1. Cache version.
  await page.goto(`${SITE}index.html`, { waitUntil: 'load' });
  await page.waitForSelector('#start-session');
  const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return { scope: r.scope, keys: await caches.keys() }; });
  check('service worker scope', sw.scope === SITE, sw.scope);
  check(`cache is ${expectCache}`, sw.keys.length === 1 && sw.keys[0] === expectCache, sw.keys.join(', '));

  // 2. Offline reload.
  await page.reload({ waitUntil: 'load' });                  // let the worker take control
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  check('offline reload', await page.waitForSelector('#start-session', { timeout: 10000 }).then(() => true, () => false));
  await context.setOffline(false);

  // 3. Import the pre-work backup (Replace).
  await page.click('#tab-settings');
  await page.setInputFiles('#import-file', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(BACKUP)) });
  await page.click('#confirm-sheet button:has-text("Replace")');
  await page.waitForFunction(() => /Imported/.test(document.getElementById('toast')?.textContent || ''), null, { timeout: 10000 });
  const counts = await page.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('reptrack');
    req.onsuccess = () => {
      const out = {};
      const names = ['sessions', 'sets', 'runs', 'exercises'];
      const tx = req.result.transaction(names);
      names.forEach((n) => { const g = tx.objectStore(n).count(); g.onsuccess = () => { out[n] = g.result; }; });
      tx.oncomplete = () => resolve(out);
    };
  }));
  for (const n of ['sessions', 'sets', 'runs', 'exercises']) check(`old backup: ${n}`, counts[n] === BACKUP[n].length, `${counts[n]} of ${BACKUP[n].length}`);

  // 4. Stage features.
  await page.click('#tab-today');
  // Stage 1: edit a logged set with a quick-adjust button.
  const active = await page.$('#start-session');
  if (active) await page.click('#start-session');
  await page.click('#mic-button');
  await page.fill('#prompt-input', 'bench press 60 kilos for 10');
  await page.click('#prompt-sheet button[type="submit"]');
  await page.click('#confirm-sheet button[type="submit"]');
  await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
  // The bench's name: "Bench press (flat)" since the variants, or as an imported old backup named it.
  const BENCH = await page.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('reptrack');
    req.onsuccess = () => { const g = req.result.transaction('exercises').objectStore('exercises').getAll(); g.onsuccess = () => resolve(g.result.find((e) => /^bench press( \(flat\))?$/i.test(e.name))?.name); };
  }));
  const edit = page.locator(`button[aria-label^="Edit set"][aria-label*="${BENCH}"]`).last();
  check('stage 1: a logged set is tappable to edit', await edit.count() > 0);
  await edit.click();
  if (await page.$('#inline-more')) await page.click('#inline-more');   // after the UX pass, a tap opens −/+ first
  await page.click('#confirm-sheet button[aria-label="Set 1 reps up"]');
  check('stage 1: quick adjust nudges reps', await page.inputValue('#row-reps-0') === '11');
  await page.click('#confirm-sheet button[type="submit"]');
  await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
  await page.click('#tab-settings');
  check('stage 1: settings show the new controls', await page.$('#set-vibrate-rest') && await page.$('#set-keep-screen-on') && /back(ed )?up/i.test(await page.textContent('#last-backup')));

  // Stage 1b: earlier sessions, RPE + warm-up fields, the storage line.
  await page.click('#tab-today');
  const endBtn = page.locator('#view-today button:has-text("End session")');
  if (await endBtn.count()) { await endBtn.click(); await page.click('#confirm-sheet button:has-text("End session")'); }
  check('stage 1b: "Log an earlier session" is offered', await page.waitForSelector('#start-earlier-session', { timeout: 8000 }).then(() => true, () => false));
  await page.click('#start-session');
  await page.click('#mic-button');
  await page.fill('#prompt-input', 'warm up bench press 40 kilos for 10');
  await page.click('#prompt-sheet button[type="submit"]');
  await page.waitForSelector('#row-rpe-0');
  check('stage 1b: spoken warm-up pre-ticks the box, RPE field present', await page.isChecked('#row-warmup-0'));
  await page.click('#confirm-sheet button:has-text("Cancel")');
  check('stage 1b: an open session can change date', await page.$('#change-session-date'));
  await page.click('#tab-settings');
  check('stage 1b: Settings states the storage protection', await page.waitForFunction(() => /protected|does not say/i.test(document.getElementById('persist-line')?.textContent || ''), null, { timeout: 8000 }).then(() => true, () => false));

  // Stage 2: build a plan, start from it, log an item from the checklist, decline the update.
  await page.click('#tab-today');
  const endOpen = page.locator('#view-today button:has-text("End session")');
  if (await endOpen.count()) { await endOpen.click(); await page.click('#confirm-sheet button:has-text("End session")'); await page.waitForSelector('#start-session'); }
  await page.click('#tab-exercises');
  if (await page.getAttribute('#exercises-plans-trigger', 'aria-expanded') !== 'true') await page.click('#exercises-plans-trigger');
  await page.click('#new-plan');
  await page.fill('#plan-name', 'Live check');
  await page.selectOption('#plan-ex-0', { label: BENCH });
  await page.fill('#plan-targetSets-0', '2');
  await page.fill('#plan-targetWeight-0', '60');
  await page.click('#confirm-sheet button:has-text("Save plan")');
  check('stage 2: a plan saves and is listed', await page.waitForFunction(() => /Live check/.test(document.getElementById('plan-list')?.textContent || ''), null, { timeout: 8000 }).then(() => true, () => false));
  await page.click('#tab-today');
  await page.click('#start-from-plan');
  await page.click('#confirm-sheet button[aria-label="Start Live check"]');
  await page.click(`#plan-checklist button[aria-label^="Log ${BENCH}"]`);
  check('stage 2: tapping an item prefills its target', await page.inputValue('#row-weight-1') === '60');
  await page.click('#confirm-sheet button[type="submit"]');
  check('stage 2: the item ticks at its target', await page.waitForSelector(`#plan-checklist button[aria-label="${BENCH} done"][aria-pressed="true"]`, { timeout: 8000 }).then(() => true, () => false));
  await page.click('#view-today button:has-text("End session")');
  await page.click('#confirm-sheet button:has-text("End session")');
  check('stage 2: "Update plan to what I did?" offered', await page.waitForSelector('#confirm-sheet h2:has-text("Update plan")', { timeout: 8000 }).then(() => true, () => false));
  await page.click('#confirm-sheet button:has-text("No")');

  // Stage 3: muscles on the exercises, the weekly bars, the new metrics.
  await page.click('#tab-progress');
  check('stage 3: weekly sets by muscle shows this week', await page.waitForSelector('#muscle-card svg.bars', { timeout: 8000 }).then(() => true, () => false));
  check('stage 3: volume and total reps metrics offered', await page.locator('[aria-label="Chart metric"] button:has-text("Volume per session")').count() === 1);
  const pullUp = await page.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('reptrack');
    req.onsuccess = () => { const g = req.result.transaction('exercises').objectStore('exercises').getAll(); g.onsuccess = () => resolve(g.result.find((e) => e.name === 'Pull Up')); };
  }));
  check('stage 3: the imported old backup’s exercises have muscles', pullUp?.primaryMuscles?.includes('upper-back-lats'), JSON.stringify(pullUp?.primaryMuscles));

  // Stage 4: the body map and its sheet.
  // (Since the 3D muscle map, the ranked list is the keyboard route to a muscle.)
  await page.waitForSelector('#mm-rank button[data-muscle="upper-chest"]', { timeout: 10000 });
  check('stage 4: every muscle group is one control', await page.locator('#mm-rank button.mm-row').count() === 19);
  await page.focus('#mm-rank button[data-muscle="upper-chest"]');
  await page.keyboard.press('Enter');
  check('stage 4: a muscle opens its exercise suggestions', await page.waitForSelector('#muscle-sheet li', { timeout: 8000 }).then(() => true, () => false));
  await page.click('#muscle-sheet button:has-text("Close")');

  // Stage 5: each new skin is offered and draws.
  for (const theme of ['monolith', 'constellation', 'orrery']) {
    await page.click('#tab-settings');
    await page.selectOption('#set-theme', theme);
    const drawn = await page.waitForFunction((t) => { const d = window.__backdrop?.getDiagnostics(); return d?.skin === t && d.frames > 0; }, theme, { timeout: 15000 }).then(() => true, () => false);
    check(`stage 5: ${theme} draws`, drawn);
  }
  await page.click('#tab-today');
  await page.click('#view-graphic');
  check('stage 5: the Orrery has eight tappable planets', await page.waitForFunction(() => window.__backdrop.getDiagnostics().planets.length === 8, null, { timeout: 8000 }).then(() => true, () => false));
  await page.keyboard.press('Escape');
  await page.click('#tab-settings');
  await page.selectOption('#set-theme', 'light');

  // 3D muscle map brief: the map on Progress, the toggles, the legacy copy.
  await page.click('#tab-progress');
  check('muscle map: "Your muscles" with a figure and all 19 groups listed', await page.waitForFunction(() => document.querySelectorAll('#mm-rank button.mm-row').length === 19 && (document.querySelector('#muscle-map canvas') || document.querySelector('#muscle-map svg.body-map')), null, { timeout: 10000 }).then(() => true, () => false));
  await page.click('#muscle-map [aria-label="Count by"] button:has-text("Weight")');
  check('muscle map: Weight mode with its note', await page.waitForSelector('#mm-weight-note', { timeout: 8000 }).then(() => true, () => false));
  await page.click('#muscle-map [aria-label="Count by"] button:has-text("Sets")');

  const mainSets = await page.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('reptrack');
    req.onsuccess = () => { const g = req.result.transaction('sets').objectStore('sets').count(); g.onsuccess = () => { req.result.close(); resolve(g.result); }; };
  }));
  const legacy = await context.newPage();
  await legacy.goto(`${SITE}legacy/index.html`, { waitUntil: 'load' });
  check('legacy: the old version loads at /legacy/', await legacy.title() === 'RepTrack (legacy)', await legacy.title());
  check('legacy: the separate-data banner shows', await legacy.waitForSelector('#legacy-banner', { timeout: 10000 }).then(() => true, () => false));
  check('legacy: noindex', /noindex/.test(await legacy.getAttribute('meta[name="robots"]', 'content') || ''));
  const legacyDb = await legacy.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  check('legacy: its own database, next to the main one', legacyDb.includes('reptrack-legacy') && legacyDb.includes('reptrack'), legacyDb.join(', '));
  for (let i = 0; i < 100; i += 1) {
    const ok = await legacy.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).some((r) => r.scope.endsWith('/legacy/') && r.active));
    if (ok) break;
    await legacy.waitForTimeout(100);
  }
  await legacy.reload({ waitUntil: 'load' });
  check('legacy: controlled by its own service worker', /\/legacy\/sw\.js$/.test(await legacy.evaluate(() => navigator.serviceWorker.controller?.scriptURL || '')));
  const keys = await legacy.evaluate(() => caches.keys());
  check('legacy: its own cache, and the main one kept', keys.some((k) => k.startsWith('reptrack-legacy-shell-')) && keys.includes(expect), keys.join(', '));
  await legacy.close();
  const mainAfter = await page.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open('reptrack');
    req.onsuccess = () => { const g = req.result.transaction('sets').objectStore('sets').count(); g.onsuccess = () => { req.result.close(); resolve(g.result); }; };
  }));
  check('legacy: opening it left the main data unchanged', mainAfter === mainSets, `${mainSets} → ${mainAfter}`);

  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
} finally {
  await browser.close();
}

for (const r of results) console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
