/* What the 3D muscle map costs, measured the way scripts/measure-skins.mjs
 * measures the skins: Chrome DevTools' Performance.getMetrics before and after
 * a sample, so ΔScriptDuration / Δwallclock is the share of one core spent in
 * the app's JavaScript (ΔTaskDuration, all main-thread work, is reported too).
 *
 *   1. baseline   — the Today screen in Light: no canvas, nothing animating
 *   2. progress   — Progress with the 3D figure on screen, untouched
 *                   (drawn on demand, so this should cost nothing)
 *   3. fullscreen — the full-screen view turning by itself at ≤ 30 fps
 *   Steps 2 and 3 run once per figure style (Ink, Marble).
 *   4. mesh       — generating each figure's mesh in the page, with the CPU
 *                   throttled 4× (DevTools' usual "mid-range phone" setting),
 *                   against the 200 ms target
 *
 * The same honest limits apply as for the skins: headless Chromium on a
 * desktop CPU, with WebGL on SwiftShader, so the per-pixel work lands on the
 * CPU in the GPU process and is not in these numbers. A proxy for a phone, not
 * a phone; the device check is in MANUAL_TEST.md.
 *
 * Run: node scripts/measure-musclemap.mjs   (writes .reports/musclemap.json)
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { listen } from './serve.mjs';
import { findChromium, launch } from '../tests/helpers/browser.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLE_MS = Number(process.env.SAMPLE_MS || 6000);
const BUDGET_PERCENT = 5;
const MESH_THROTTLE = 4;
const MESH_BUDGET_MS = 200;

if (!findChromium()) { console.error('No Chromium available.'); process.exit(1); }

const { server, port } = await listen(0);
const browser = await launch(chromium);

async function sample(page, cdp) {
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const frames0 = await page.evaluate(() => window.__muscleMap.get().frames);
  const before = await metrics();
  const t0 = Date.now();
  await page.waitForTimeout(SAMPLE_MS);
  const after = await metrics();
  const wallMs = Date.now() - t0;
  const frames = (await page.evaluate(() => window.__muscleMap.get().frames)) - frames0;
  const pct = (key) => Math.round((((after[key] - before[key]) * 1000) / wallMs) * 1000) / 10;
  return { script: pct('ScriptDuration'), task: pct('TaskDuration'), fps: Math.round((frames / wallMs) * 10000) / 10 };
}

const results = {};
try {
  const context = await browser.newContext({ viewport: { width: 412, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.goto(`http://127.0.0.1:${port}/index.html?theme=light`, { waitUntil: 'load' });
  await page.waitForSelector('#start-session');
  await page.click('#start-session');
  for (const p of ['squat 100 kilos for 5', 'bench press 60 kilos for 8', 'deadlift 140 kilos for 3']) {
    await page.click('#mic-button'); await page.fill('#prompt-input', p); await page.click('#prompt-sheet button[type="submit"]');
    await page.click('#confirm-sheet button[type="submit"]'); await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
  }
  await page.waitForTimeout(1500);
  results.baseline = await sample(page, cdp);

  await page.click('#tab-progress');
  await page.waitForSelector('#mm-stage canvas');
  for (const style of ['ink', 'marble']) {
    await page.click(`#muscle-map [aria-label="Figure style"] button[data-value="${style}"]`);
    await page.waitForFunction((s) => window.__muscleMap.get().style === s, style);
    await page.waitForTimeout(1500);
    results[`progress-${style}`] = await sample(page, cdp);
    await page.click('#mm-open-full');
    await page.waitForFunction(() => window.__muscleMap.get().running);
    await page.waitForTimeout(1500);
    results[`fullscreen-${style}`] = await sample(page, cdp);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__muscleMap.get().full);
  }
  results.mode = (await page.evaluate(() => window.__muscleMap.get())).mode;

  await cdp.send('Emulation.setCPUThrottlingRate', { rate: MESH_THROTTLE });
  results.mesh = await page.evaluate(async () => {
    const m = await import('./js/mannequin.js');
    const out = {};
    for (const figure of ['neutral', 'male', 'female']) {
      const t0 = performance.now();
      m.mannequinMesh(m.mannequinParts(figure, 'square'));
      out[figure] = Math.round(performance.now() - t0);
    }
    return out;
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await context.close();
} finally {
  await browser.close();
  server.close();
}

const over = (r) => Math.round((r.script - results.baseline.script) * 10) / 10;
const views = ['progress-ink', 'fullscreen-ink', 'progress-marble', 'fullscreen-marble'];
for (const v of views) results[v].overBaselinePercent = over(results[v]);
results.meshWithinBudget = Object.values(results.mesh).every((ms) => ms < MESH_BUDGET_MS);
results.withinBudget = views.every((v) => results[v].overBaselinePercent <= BUDGET_PERCENT) && results.meshWithinBudget;

console.log(`Muscle map — headless Chromium (WebGL on SwiftShader), ${SAMPLE_MS / 1000}s samples, renderer: ${results.mode}`);
console.log(`  baseline (Today, Light)        app JS ${results.baseline.script}%  main thread ${results.baseline.task}%`);
for (const style of ['ink', 'marble']) {
  const p = results[`progress-${style}`]; const f = results[`fullscreen-${style}`];
  console.log(`  ${style.padEnd(6)} Progress, untouched  app JS +${p.overBaselinePercent}%  ${p.fps} fps (drawn on demand)`);
  console.log(`  ${style.padEnd(6)} full screen, turning app JS +${f.overBaselinePercent}%  main thread ${f.task}%  ${f.fps} fps`);
}
console.log(`  mesh generation at ${MESH_THROTTLE}× CPU throttle: ${Object.entries(results.mesh).map(([k, v]) => `${k} ${v} ms`).join(', ')} (target < ${MESH_BUDGET_MS} ms)`);
console.log(results.withinBudget ? `✅ within the budget (+${BUDGET_PERCENT}% over baseline, mesh < ${MESH_BUDGET_MS} ms)` : '❌ over the budget');

mkdirSync(join(ROOT, '.reports'), { recursive: true });
writeFileSync(join(ROOT, '.reports', 'musclemap.json'), JSON.stringify(results, null, 2));
process.exit(results.withinBudget ? 0 : 1);
