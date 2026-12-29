/* Part A evidence: checks the items the consolidated UX brief singles out
 * against a deployed site (the live one by default), with screenshots saved
 * to docs/screenshots/reconcile/ and every measured value printed, so the
 * status table in ACCEPTANCE.md cites what the live build actually does.
 *
 *   node scripts/reconcile-live.mjs [--url https://…/reptrack/]
 *
 * The full browser suites can also be pointed at a deployed copy with
 * REPTRACK_SITE=<url> (tests/helpers/site.mjs); this script adds the
 * screenshots and the handful of checks that are about what is on screen.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { launch } from '../tests/helpers/browser.mjs';
import { maxInWindow, FLASH, platesForLevel } from '../js/theme-engine.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const urlArg = process.argv.indexOf('--url');
const SITE = (urlArg > -1 ? process.argv[urlArg + 1] : 'https://artyg-dev.github.io/reptrack/').replace(/\/?$/, '/');
const OUT = join(ROOT, 'docs/screenshots/reconcile');
mkdirSync(OUT, { recursive: true });
const VIEWPORT = { width: 393, height: 852 };

const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: Boolean(ok), detail: String(detail) }); console.log(`${ok ? '✅' : '❌'} [${id}] ${name}${detail ? ` — ${detail}` : ''}`); };

const browser = await launch(chromium);

async function open(theme, { reduced = false, init = null } = {}) {
  const context = await browser.newContext({ viewport: VIEWPORT, ...(reduced ? { reducedMotion: 'reduce' } : {}) });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  await page.goto(`${SITE}index.html?theme=${theme}`, { waitUntil: 'load' });
  await page.waitForFunction((t) => window.__backdrop?.getDiagnostics().skin === t, theme, { timeout: 20000 });
  return { context, page };
}
const diag = (page) => page.evaluate(() => window.__backdrop.getDiagnostics());
const setLevel = (page, lv, mp) => page.evaluate(([l, m]) => window.__backdrop.setActivity({ glow: l / 10, streakLevel: l, streakFraction: l / 10, monthPercent: m }), [lv, mp]);
const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.jpg`), type: 'jpeg', quality: 85 });

try {
  /* Kemet: the base and its inscription, seen from below. */
  {
    const { context, page } = await open('kemet', { reduced: true });
    await setLevel(page, 6, 0.4);
    await page.click('#view-graphic');
    await page.click('#graphic-level-toggle');
    await page.mouse.move(196, 300);
    await page.mouse.down();
    await page.mouse.move(196, 300 + 420, { steps: 12 });   // tilt the underside toward the camera
    await page.mouse.up();
    await page.evaluate(() => window.__backdrop.readPixels());
    const ins = (await diag(page)).scene.kemet.inscription;
    check('kemet-base', 'Kemet base faces the camera from below', ins.facing, JSON.stringify({ start: ins.start.map((v) => v.toFixed(2)), end: ins.end.map((v) => v.toFixed(2)) }));
    check('kemet-not-mirrored', 'the inscription runs left → right on screen (not mirrored)', ins.end[0] > ins.start[0], `start x ${ins.start[0].toFixed(2)} → end x ${ins.end[0].toFixed(2)}`);
    const source = await (await fetch(`${SITE}js/backdrop-gl.js`)).text();
    const text = source.match(/const INSCRIPTION = '([^']+)'/)?.[1]?.replace('\\u00a9', '©');
    check('kemet-text', 'the live inscription text is exactly "RepTrack © ArtyG-Dev"', text === 'RepTrack © ArtyG-Dev', text);
    await shot(page, 'kemet-underside');
    await context.close();
  }

  /* Forge vs Kemet: turntable spin, opposite directions. */
  const heading = async (theme) => {
    const { context, page } = await open(theme);
    await setLevel(page, 5, 0.5);
    await page.waitForTimeout(1500);
    const a = await diag(page);
    await page.waitForTimeout(1000);
    const b = await diag(page);
    const h = (d) => (theme === 'forge' ? d.scene.forge?.heading : d.scene.kemet?.heading);
    await shot(page, `${theme}-spin`);
    await context.close();
    return { from: h(a), to: h(b), spinFrom: a.spin, spinTo: b.spin };
  };
  const kemet = await heading('kemet');
  const forge = await heading('forge');
  const dk = kemet.to - kemet.from;
  const df = forge.to - forge.from;
  check('forge-spin', 'Forge turns in the horizontal plane, opposite to Kemet', Number.isFinite(dk) && Number.isFinite(df) && Math.sign(dk) === -Math.sign(df) && dk !== 0, `Kemet Δheading ${dk?.toFixed(3)} rad/s, Forge ${df?.toFixed(3)} rad/s`);

  /* Forge plates by streak level. */
  {
    const { context, page } = await open('forge', { reduced: true });
    await page.click('#view-graphic');
    await page.click('#graphic-level-toggle');
    const seen = [];
    for (const lv of [0, 3, 6, 10]) {
      await setLevel(page, lv, 0.3);
      await page.waitForTimeout(200);
      const d = await diag(page);
      const want = platesForLevel(lv);
      seen.push(`L${lv}: ${JSON.stringify(d.plates.seated)}${JSON.stringify(d.plates.seated) === JSON.stringify(want) ? '' : ` (want ${JSON.stringify(want)})`}`);
      await shot(page, `forge-plates-L${lv}`);
    }
    check('forge-plates', 'Forge carries the plates for each streak level', seen.every((s) => !s.includes('want')), seen.join('; '));
    await context.close();
  }

  /* Terminal: katakana where the device can draw them, Latin where it cannot. */
  for (const [name, init] of [['katakana', null], ['latin-fallback', () => {
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, ...r) { return fill.call(this, String(t).replace(/[\uFF66-\uFF9D]/g, '\uFFFF'), ...r); };
  }]]) {
    const { context, page } = await open('terminal', { init });
    await setLevel(page, 5, 0.5);
    await page.waitForTimeout(1500);
    const set = (await diag(page)).scene.terminal?.glyphSet;
    check(`terminal-${name}`, name === 'katakana' ? 'Terminal draws katakana (this browser has a CJK font)' : 'Terminal falls back to Latin when katakana would be boxes', set === (name === 'katakana' ? 'katakana' : 'latin'), set);
    await shot(page, `terminal-${name}`);
    await context.close();
  }

  /* Terminal clamp, Fractal colours: drag in the full-screen view. */
  {
    const { context, page } = await open('terminal', { reduced: true });
    await page.click('#view-graphic');
    await page.mouse.move(196, 426);
    await page.mouse.down();
    await page.mouse.move(196 + 900, 426 - 800, { steps: 12 });
    const o = (await diag(page)).orbit;
    const deg = (r) => Math.round((r * 180) / Math.PI * 10) / 10;
    check('terminal-clamp', 'Terminal look-around clamps at ±40° yaw / ±25° pitch', Math.abs(Math.abs(deg(o.yaw)) - 40) < 0.1 && Math.abs(Math.abs(deg(o.pitch)) - 25) < 0.1, `${deg(o.yaw)}°, ${deg(o.pitch)}°`);
    await page.mouse.up();
    check('terminal-snap', 'under reduced motion it snaps home on release', JSON.stringify((await diag(page)).orbit) === JSON.stringify({ yaw: 0, pitch: 0 }));
    await context.close();
  }
  {
    const { context, page } = await open('fractal');
    await page.click('#view-graphic');
    const before = await diag(page);
    await page.mouse.move(100, 500);
    await page.mouse.down();
    await page.mouse.move(100 + 98, 500 - 200, { steps: 8 });
    await page.mouse.up();
    const after = await diag(page);
    check('fractal-drag', 'Fractal drag changes hue and warmth, and nothing rotates or zooms', after.tint.hue !== before.tint.hue && after.tint.warmth > before.tint.warmth && JSON.stringify(after.orbit) === JSON.stringify({ yaw: 0, pitch: 0 }), `hue ${before.tint.hue.toFixed(2)} → ${after.tint.hue.toFixed(2)}, warmth ${before.tint.warmth.toFixed(2)} → ${after.tint.warmth.toFixed(2)}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__backdrop?.getDiagnostics().skin === 'fractal');
    await page.waitForTimeout(500);
    const kept = (await diag(page)).tint;
    check('fractal-remembered', 'Fractal colours are remembered across closing and a reload', Math.abs(kept.hue - after.tint.hue) < 1e-6 && Math.abs(kept.warmth - after.tint.warmth) < 1e-6, `hue ${kept.hue.toFixed(2)}, warmth ${kept.warmth.toFixed(2)}`);
    await shot(page, 'fractal-recoloured-today');
    await context.close();
  }

  /* The flash limiter, every lightning skin at maximum intensity, 10 s each. */
  await Promise.all(['kemet', 'fractal'].map(async (theme) => {
    const { context, page } = await open(theme);
    await setLevel(page, 10, 1);
    await page.waitForTimeout(10500);
    const d = await diag(page);
    check(`flash-${theme}`, `${theme}: at most ${FLASH.maxFlashes} flashes in any 1 s at maximum intensity`, maxInWindow(d.flashLog) <= FLASH.maxFlashes, `${d.flashLog.length} flashes, worst window ${maxInWindow(d.flashLog)}`);
    await context.close();
  }));

  /* Muscle map: the 3D figure, the flat fallback, the toggle. */
  for (const reduced of [false, true]) {
    const context = await browser.newContext({ viewport: { width: 393, height: 1400 }, ...(reduced ? { reducedMotion: 'reduce' } : {}) });
    await context.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
    const page = await context.newPage();
    await page.goto(`${SITE}index.html`, { waitUntil: 'load' });
    await page.waitForSelector('#start-session');
    await page.click('#start-session');
    for (const p of ['squat 100 kilos for 5', 'push ups 20']) {
      await page.click('#mic-button'); await page.fill('#prompt-input', p); await page.click('#prompt-sheet button[type="submit"]');
      await page.click('#confirm-sheet button[type="submit"]'); await page.waitForSelector('#confirm-sheet', { state: 'hidden' });
    }
    await page.click('#tab-progress');
    await page.waitForSelector('#muscle-map');
    const mode = (await page.evaluate(() => window.__muscleMap.get())).mode;
    check(reduced ? 'musclemap-flat' : 'musclemap-3d', reduced ? 'reduced motion shows the flat figures' : 'the 3D mannequin shows by default', mode === (reduced ? 'flat' : '3d'), mode);
    if (!reduced) {
      await page.click('#muscle-map [aria-label="Count by"] button:has-text("Weight")');
      await page.waitForSelector('#mm-weight-note');
      const chest = await page.textContent('#mm-rank button[data-muscle="chest"]');
      check('musclemap-weight', 'Weight mode: push-ups excluded with a note, never 0', /bodyweight \/ timed only/.test(chest), chest.replace(/\s+/g, ' ').trim());
    }
    await (await page.$('#muscle-map')).screenshot({ path: join(OUT, `musclemap-${reduced ? 'flat' : '3d'}.jpg`), type: 'jpeg', quality: 85 });
    await context.close();
  }
} finally {
  await browser.close();
}

writeFileSync(join(OUT, 'results.json'), JSON.stringify({ site: SITE, checkedAt: new Date().toISOString(), results }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `\n❌ ${failed.length} of ${results.length} failed` : `\n✅ all ${results.length} passed against ${SITE}`);
process.exit(failed.length ? 1 : 0);
