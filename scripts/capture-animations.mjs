/* Start / mid / end strips of every exercise animation → docs/screenshots/animations/.
 *   node scripts/capture-animations.mjs
 * Each strip is the icon's own drawing posed from the rig at loop times 0, ¼ and ½
 * (the far end of the pass), so it shows exactly what the animation plays.
 * ANIMATION_REVIEW.md links one strip per exercise. */

import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { openSite } from '../tests/helpers/site.mjs';
import { launch } from '../tests/helpers/browser.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'docs/screenshots/animations');
mkdirSync(OUT, { recursive: true });

const site = await openSite();
const browser = await launch(chromium);
const page = await browser.newPage({ viewport: { width: 520, height: 200 }, deviceScaleFactor: 1 });
await page.goto(`${site.root}index.html`, { waitUntil: 'load' });

const names = await page.evaluate(async () => {
  const { exerciseIcon, poseKeyFor, motionFor, jointTransforms } = await import('./js/exercise-icons.js');
  const { poseAtLoop } = await import('./js/icon-rig.js');
  const { SEED_EXERCISES } = await import('./js/exercises-seed.js');
  document.body.replaceChildren();
  document.body.style.cssText = 'margin:0;background:#fff;color:#1b1b1b;font:14px system-ui';
  const out = [];
  for (const ex of SEED_EXERCISES) {
    const row = document.createElement('div');
    row.className = 'strip';
    row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 12px;width:max-content';
    const label = document.createElement('div');
    label.textContent = ex.name;
    label.style.cssText = 'width:150px';
    row.append(label);
    const { frames } = motionFor(poseKeyFor(ex));
    for (const [u, caption] of [[0, 'start'], [0.25, 'mid'], [0.5, 'end']]) {
      const cell = document.createElement('figure');
      cell.style.cssText = 'margin:0;text-align:center;font-size:11px';
      const svg = exerciseIcon(ex, { size: 96 });
      const t = jointTransforms(poseAtLoop(frames, u));
      for (const g of svg.querySelectorAll('[data-j]')) g.style.transform = t[g.dataset.j];
      svg.style.border = '1px solid #ddd';
      const cap = document.createElement('figcaption');
      cap.textContent = caption;
      cell.append(svg, cap);
      row.append(cell);
    }
    document.body.append(row);
    out.push(ex.name);
  }
  return out;
});

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const rows = await page.$$('.strip');
for (let i = 0; i < rows.length; i += 1) await rows[i].screenshot({ path: join(OUT, `${slug(names[i])}.jpg`), type: 'jpeg', quality: 90 });
console.log(`${rows.length} strips → docs/screenshots/animations/`);
await browser.close();
await site.close();
