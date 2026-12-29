/* Celebrations: a short burst for a personal record, a new streak level on
 * Kemet or Forge, a finished session, and a weekly goal reached.
 *
 * One canvas, created on first use, over everything and never interactive.
 * 1.35 s, in the theme's own colours (read from CSS custom properties, like
 * the backdrop). Every bright core asks the page's flash gate first
 * (backdrop.requestPageFlash, the WCAG 2.3.1 cap shared with the skins' lightning),
 * and no frame lights more than a quarter of the screen at full brightness.
 * Reduced motion shows a still badge instead; voice recognition and a hidden
 * tab skip it; the Settings toggle turns it off. Each one is announced once,
 * politely, and gives a short buzz where the device can.
 */

import { requestPageFlash } from './backdrop.js';

export const CELEBRATION = Object.freeze({
  ms: 1350,                 // inside the brief's 1.2–1.5 s
  maxBrightFraction: 0.25,  // of the screen, at full brightness, in any frame
  confetti: 90,
  bursts: 3,
  sparksPerBurst: 36,
  buzz: [20, 40, 20]
});

const KIND = {
  pr: { style: 'confetti', badge: 'Personal record' },
  session: { style: 'confetti', badge: 'Session done' },
  goal: { style: 'fireworks', badge: 'Weekly goal reached' },
  level: { style: 'fireworks', badge: 'New level' }
};

let canvas = null;
let raf = 0;
let queue = [];             // celebrations waiting for the one on screen to finish
const MAX_QUEUED = 2;
let voiceActive = false;
let diag = { runs: 0, kinds: [], lastKind: null, maxBright: 0, flashesGranted: 0, flashesRefused: 0, flashTimes: [], frames: 0, badge: 0 };

export function setVoiceActive(on) {
  voiceActive = on;
  if (on) stop();
}

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function palette() {
  const css = getComputedStyle(document.documentElement);
  const read = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  return [read('--accent', '#0b5fca'), read('--ok', '#1f7a44'), read('--warn', '#b86e00'), read('--heat-2', '#d77a2b')];
}

function announce(text) {
  let live = document.getElementById('celebrate-live');
  if (!live) {
    live = Object.assign(document.createElement('div'), { id: 'celebrate-live', className: 'visually-hidden' });
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('role', 'status');
    document.body.append(live);
  }
  live.textContent = '';
  setTimeout(() => { live.textContent = text; }, 50);
}

function showBadge(text) {
  let badge = document.getElementById('celebrate-badge');
  if (!badge) {
    badge = Object.assign(document.createElement('div'), { id: 'celebrate-badge', className: 'celebrate-badge' });
    badge.setAttribute('aria-hidden', 'true');      // the live region speaks; this is for the eyes
    document.body.append(badge);
  }
  badge.textContent = text;
  badge.hidden = false;
  diag.badge += 1;
  setTimeout(() => { badge.hidden = true; }, CELEBRATION.ms + 300);
}

function stop() {
  cancelAnimationFrame(raf);
  raf = 0;
  queue = [];
  if (canvas) { canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height); canvas.hidden = true; }
}

function ensureCanvas() {
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'celebrate';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  canvas.hidden = false;
  return { ctx: canvas.getContext('2d'), dpr };
}

function makeParticles(style, w, h, colours, rand = Math.random) {
  if (style === 'confetti') {
    return Array.from({ length: CELEBRATION.confetti }, (_, i) => ({
      x: w * (0.15 + 0.7 * rand()), y: -h * 0.05 - rand() * h * 0.25,
      vx: (rand() - 0.5) * w * 0.25, vy: h * (0.35 + rand() * 0.45),
      spin: (rand() - 0.5) * 12, size: 4 + rand() * 5, colour: colours[i % colours.length], start: 0
    }));
  }
  const out = [];
  for (let b = 0; b < CELEBRATION.bursts; b += 1) {
    const cx = w * (0.25 + 0.5 * rand());
    const cy = h * (0.2 + 0.25 * rand());
    const start = b * 0.22;
    for (let i = 0; i < CELEBRATION.sparksPerBurst; i += 1) {
      const a = (i / CELEBRATION.sparksPerBurst) * Math.PI * 2;
      const speed = Math.min(w, h) * (0.18 + rand() * 0.12);
      out.push({ x: cx, y: cy, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, size: 4.5, colour: colours[(b + i) % colours.length], start, burst: b });
    }
  }
  return out;
}

/**
 * Celebrate. `kind` is 'pr' | 'session' | 'goal' | 'level'; `message` is what a
 * screen reader hears. Returns how it was shown: 'animation', 'badge' or null.
 */
export function celebrate(kind, message, { enabled = true, haptics = true } = {}) {
  const k = KIND[kind];
  if (!k || !enabled) return null;
  if (voiceActive || document.hidden) return null;
  if (raf && !reduced()) {
    // One at a time: a record and the weekly goal on the same set play in turn.
    if (queue.length < MAX_QUEUED) queue.push([kind, message, { enabled, haptics }]);
    return 'queued';
  }
  announce(message || k.badge);
  if (haptics) { try { navigator.vibrate?.(CELEBRATION.buzz); } catch { /* not supported */ } }
  diag.runs += 1;
  diag.lastKind = kind;
  diag.kinds.push(kind);
  if (reduced()) { showBadge(k.badge); return 'badge'; }

  const { ctx, dpr } = ensureCanvas();
  const w = canvas.width;
  const h = canvas.height;
  const colours = palette();
  const particles = makeParticles(k.style, w, h, colours);
  const flashed = new Set();
  const t0 = performance.now();

  const frame = (now) => {
    if (document.hidden || voiceActive) { stop(); return; }
    const t = (now - t0) / 1000;
    if (t * 1000 >= CELEBRATION.ms) {
      const next = queue.shift();
      const rest = queue;
      stop();
      if (next) { queue = rest; celebrate(...next); }
      return;
    }
    const fade = Math.min(1, (CELEBRATION.ms / 1000 - t) / 0.35);
    ctx.clearRect(0, 0, w, h);
    let bright = 0;
    for (const p of particles) {
      const age = t - p.start;
      if (age < 0) continue;
      // A firework's core flashes once as it opens, only if the page gate allows.
      if (p.burst != null && !flashed.has(p.burst)) {
        flashed.add(p.burst);
        if (requestPageFlash()) {
          diag.flashesGranted += 1;
          diag.flashTimes.push(now);
          const r = Math.min(w, h) * 0.06;
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = p.colour;
          ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
          bright += Math.PI * r * r;
        } else diag.flashesRefused += 1;
      }
      const x = p.x + p.vx * age;
      const y = p.y + p.vy * age + (k.style === 'fireworks' ? 0.5 * h * 0.35 * age * age : 0);
      const alpha = k.style === 'fireworks' ? Math.max(0, 1 - age / 1.0) * fade : fade;
      if (alpha <= 0) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.colour;
      const s = p.size * dpr;
      if (k.style === 'confetti') {
        ctx.save(); ctx.translate(x, y); ctx.rotate(p.spin * age); ctx.fillRect(-s / 2, -s / 4, s, s / 2); ctx.restore();
        if (alpha >= 0.9) bright += s * s / 2;
      } else {
        ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill();
        if (alpha >= 0.9) bright += Math.PI * (s / 2) ** 2;
      }
    }
    ctx.globalAlpha = 1;
    diag.maxBright = Math.max(diag.maxBright, bright / (w * h));
    diag.frames += 1;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return 'animation';
}

export function getDiagnostics() {
  return { ...diag, kinds: diag.kinds.slice(), flashTimes: diag.flashTimes.slice(), running: raf !== 0, queued: queue.length };
}

if (typeof window !== 'undefined') {
  window.__celebrate = { getDiagnostics, celebrate };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
}
