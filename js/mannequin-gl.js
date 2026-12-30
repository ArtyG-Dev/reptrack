/* WebGL2 renderer for the 3D muscle map (js/mannequin.js has the geometry,
 * js/figure-style.js the style rules). Its own small context on its own
 * canvas, drawn on demand: on the Progress screen nothing runs between frames
 * unless the figure is settling after a drag. The full-screen view drives it
 * at up to 30 fps (js/views/muscle-map.js).
 *
 * Two styles, both procedural, no image files:
 *  - Ink: aged parchment (noise), sepia ink outlines (an inverted hull),
 *    cross-hatching whose density follows the light, a red-chalk wash that
 *    deepens with training volume, and the Vitruvian circle, square and
 *    ghosted second pose, faded by the heading.
 *  - Marble: white stone with noise veining, soft studio light and crease
 *    shading, a stone plinth on a dark gallery ground, and a warm glow from
 *    within that strengthens with training volume.
 *
 * Colours come only from CSS custom properties (--fig-*, and the selection
 * colour), read by the caller. No literal colour lives here.
 */

import { compile, perspective, multiply, project, strokeNDC, target } from './gl.js';
import { MUSCLES } from './exercises-seed.js';
import { mannequinParts, mannequinMesh, cameraPose, vitruvianFrame, PLINTH, FOV, MESH } from './mannequin.js';
import { normaliseFigureStyle } from './figure-style.js';

const N = MUSCLES.length;

const NOISE = `
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise3(p); p *= 2.03; a *= 0.5; } return s; }
`;

const HEAD = `#version 300 es
precision highp float;
out vec4 o;
${NOISE}`;

/* ---------- backgrounds: a full-screen triangle ---------- */

const BG_VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.999, 1.0);
}`;

const PARCHMENT_FS = `${HEAD}
in vec2 vUv;
uniform vec2 uRes;
uniform vec3 uPaper, uPaper2;
void main() {
  vec2 p = vUv * vec2(uRes.x / uRes.y, 1.0);
  float cloud = fbm(vec3(p * 3.0, 1.7));
  float fibre = fbm(vec3(p.x * 2.0, p.y * 38.0, 4.2));
  float stain = smoothstep(0.55, 0.85, fbm(vec3(p * 1.4 + 9.0, 2.3)));
  vec2 e = abs(vUv - 0.5) * 2.0;
  float edge = smoothstep(0.55, 1.0, max(e.x, e.y));
  float t = clamp(0.45 * cloud + 0.12 * fibre + 0.3 * stain + 0.4 * edge - 0.15, 0.0, 1.0);
  o = vec4(mix(uPaper, uPaper2, t), 1.0);
}`;

const GALLERY_FS = `${HEAD}
in vec2 vUv;
uniform vec2 uRes;
uniform vec3 uDark, uDark2;
void main() {
  vec2 p = (vUv - vec2(0.5, 0.58)) * vec2(uRes.x / uRes.y, 1.0);
  float spot = 1.0 - smoothstep(0.0, 0.75, length(p));
  float grain = noise3(vec3(vUv * uRes * 0.35, 0.0)) * 0.04;
  o = vec4(mix(uDark, uDark2, clamp(spot * 0.9 + grain, 0.0, 1.0)), 1.0);
}`;

/* The parchment only changes with the canvas size, so it is painted once into
 * a texture and copied each frame. */
const COPY_FS = `${HEAD}
in vec2 vUv;
uniform sampler2D uTex;
void main() { o = vec4(texture(uTex, vUv).rgb, 1.0); }`;

/* ---------- the figure ---------- */

const FIG_VS = `#version 300 es
layout(location = 0) in vec3 aP;
layout(location = 1) in vec3 aN;
layout(location = 2) in float aM;
layout(location = 3) in float aAO;
uniform mat4 uVP;
uniform float uVol[${N}];
uniform float uSel;
uniform float uGrow;
out vec3 vN;
out vec3 vW;
out float vAO;
flat out float vVol;
flat out float vSel;
void main() {
  int m = int(aM + 0.5);
  vVol = aM < -0.5 ? 0.0 : uVol[m];
  vSel = (aM > -0.5 && abs(aM - uSel) < 0.5) ? 1.0 : 0.0;
  vN = aN; vW = aP; vAO = aAO;
  gl_Position = uVP * vec4(aP + aN * uGrow, 1.0);
}`;

const INK_FS = `${HEAD}
in vec3 vN;
in vec3 vW;
in float vAO;
flat in float vVol;
flat in float vSel;
uniform vec3 uPaper, uInk, uChalk, uSelect, uLight, uView;
uniform float uHatch;
float lines(vec2 q, float w) { float d = abs(fract(q.x) - 0.5) * 2.0; return 1.0 - smoothstep(w, w + 0.35, d); }
void main() {
  vec3 n = normalize(vN);
  float lit = clamp(dot(n, normalize(uLight)) * 0.5 + 0.5, 0.0, 1.0) * mix(1.0, vAO, 0.9);
  float tone = 1.0 - lit;
  vec2 q = gl_FragCoord.xy / uHatch;
  float h = lines(vec2((q.x + q.y) * 0.7071, 0.0), 0.18) * smoothstep(0.28, 0.4, tone)
          + lines(vec2((q.x - q.y) * 0.7071, 0.0), 0.16) * smoothstep(0.5, 0.62, tone)
          + lines(vec2(q.y * 0.9, 0.0), 0.14) * smoothstep(0.7, 0.8, tone);
  vec3 fill = mix(uPaper, uChalk, vVol * 0.72);
  vec3 c = mix(fill, uInk, clamp(h, 0.0, 1.0) * 0.8);
  float rim = pow(1.0 - max(dot(n, normalize(uView)), 0.0), 2.0);
  c = mix(c, uSelect, vSel * (0.3 + 0.6 * rim));
  o = vec4(c, 1.0);
}`;

const MARBLE_FS = `${HEAD}
in vec3 vN;
in vec3 vW;
in float vAO;
flat in float vVol;
flat in float vSel;
uniform vec3 uStone, uShade, uVein, uGlow, uSelect, uLight, uView;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(uView);
  vec3 l = normalize(uLight);
  vec3 fill = normalize(vec3(-l.x, 0.3, l.z));
  // A stronger key over less ambient, so the build's silhouette and forms read
  // in white stone (DECISIONS #125); a soft rim light then separates the
  // figure from the gallery. Both come before the glow, which stays as bright.
  float diff = 0.8 * max(dot(n, l), 0.0) + 0.14 * max(dot(n, fill), 0.0) + 0.2;
  diff *= mix(1.0, vAO, 0.5);
  float warp = fbm(vW * 5.0 + 3.0);
  float band = abs(sin((vW.x * 2.6 + vW.y * 4.1 + vW.z * 1.3 + warp * 3.4) * 3.14159));
  float vein = (1.0 - smoothstep(0.0, 0.07, band)) * smoothstep(0.35, 0.7, fbm(vW * 2.0 + 11.0));
  vec3 stone = mix(uStone, uVein, vein * 0.6);
  vec3 c = mix(uShade, stone, clamp(diff, 0.0, 1.0));
  float spec = pow(max(dot(reflect(-l, n), v), 0.0), 24.0) * 0.12;
  c = mix(c, uStone, spec);
  float facing = max(dot(n, v), 0.0);
  float rim = pow(1.0 - facing, 2.0);
  c = mix(c, uStone, 0.35 * rim * rim);
  c = mix(c, uGlow, vVol * (0.4 + 0.45 * facing * facing));
  c = mix(c, uSelect, vSel * (0.3 + 0.6 * rim));
  o = vec4(c, 1.0);
}`;

/* An outline (the inverted hull) or a flat translucent fill: one colour. */
const FLAT_FS = `${HEAD}
uniform vec3 uColor;
uniform float uAlpha;
void main() { o = vec4(uColor, uAlpha); }`;

/* ---------- the circle and square ---------- */

const LINE_VS = `#version 300 es
layout(location = 0) in vec3 aP;
out float vAlong;
void main() { vAlong = aP.z; gl_Position = vec4(aP.xy, 0.0, 1.0); }`;
const LINE_FS = `${HEAD}
in float vAlong;
uniform vec3 uColor;
uniform float uAlpha;
void main() { o = vec4(uColor, uAlpha * (1.0 - vAlong * vAlong)); }`;

/** A view matrix (column-major) for a camera pose from mannequin.cameraPose(). */
function viewMatrix({ eye, forward: f, right: r, up: u }) {
  const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -d(r, eye), -d(u, eye), d(f, eye), 1]);
}

/** An indexed mesh on the GPU. */
function upload(gl, { data, index }) {
  const va = gl.createVertexArray();
  gl.bindVertexArray(va);
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const stride = MESH.stride * 4;
  [[0, 3, 0], [1, 3, 3], [2, 1, 6], [3, 1, 7]].forEach(([loc, size, off]) => {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off * 4);
  });
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { va, count: index.length };
}

const CIRCLE_SEGMENTS = 128;
const OUTLINE_PX = 1.4;
const FRAME_PX = 1.3;
const HATCH_PX = 4.2;

/** How long the last mesh took to generate, in ms (see measure-musclemap). */
export const meshTimings = [];

/** null when WebGL2 is unavailable or a program fails to build. */
export function createMannequinRenderer(canvas) {
  let gl = null;
  try { gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' }); } catch { gl = null; }
  if (!gl) return null;
  let progs;
  try {
    progs = {
      parchment: compile(gl, BG_VS, PARCHMENT_FS),
      copy: compile(gl, BG_VS, COPY_FS),
      gallery: compile(gl, BG_VS, GALLERY_FS),
      ink: compile(gl, FIG_VS, INK_FS),
      marble: compile(gl, FIG_VS, MARBLE_FS),
      flat: compile(gl, FIG_VS, FLAT_FS),
      line: compile(gl, LINE_VS, LINE_FS)
    };
  } catch (error) { console.warn('3D muscle map failed to build; using the flat figures.', error); return null; }

  const meshes = new Map();
  const meshFor = (key, build) => {
    if (!meshes.has(key)) {
      const t0 = performance.now();
      const mesh = mannequinMesh(build());
      meshTimings.push({ key, ms: performance.now() - t0 });
      meshes.set(key, upload(gl, mesh));
    }
    return meshes.get(key);
  };
  const lineVa = gl.createVertexArray();
  const lineBuf = gl.createBuffer();
  gl.bindVertexArray(lineVa);
  gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
  gl.bindVertexArray(null);
  const emptyVa = gl.createVertexArray();
  let paper = null;                     // { target, key }: the cached parchment

  const draw = (mesh) => { gl.bindVertexArray(mesh.va); gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0); };
  const blend = (on) => {
    if (on) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); } else gl.disable(gl.BLEND);
  };

  function frameLines(figure, vp, w, h) {
    const { circle, square } = vitruvianFrame(figure);
    const z = -0.02;
    const ring = [];
    for (let i = 0; i <= CIRCLE_SEGMENTS; i += 1) {
      const a = (i / CIRCLE_SEGMENTS) * Math.PI * 2;
      ring.push(project(vp, [circle.c[0] + Math.cos(a) * circle.r, circle.c[1] + Math.sin(a) * circle.r, z]));
    }
    const box = [[square.x0, square.y0], [square.x1, square.y0], [square.x1, square.y1], [square.x0, square.y1], [square.x0, square.y0]]
      .map(([x, y]) => project(vp, [x, y, z]));
    const px = FRAME_PX * Math.max(1, w / 400);
    const out = strokeNDC(ring, px, w, h);
    strokeNDC(box, px, w, h, out);
    return new Float32Array(out);
  }

  return {
    gl,
    /**
     * Draw one frame. `view`: { style, figure, yaw, pitch, volume: number[18]
     * (0…1), selected: index | −1, frame: 0…1 (Ink's circle, square and ghost),
     * colours }.
     */
    render({ style = 'ink', figure = 'neutral', yaw, pitch, volume, selected = -1, frame = 1, colours }) {
      if (gl.isContextLost()) return false;
      style = normaliseFigureStyle(style);
      const c = colours;
      const w = canvas.width; const h = canvas.height;
      const aspect = w / Math.max(h, 1);
      const pose = cameraPose(yaw, pitch, aspect);
      const vp = multiply(perspective(FOV, aspect, 0.1, 20), viewMatrix(pose));
      const back = pose.forward.map((v) => -v);
      const light = [back[0] - 0.35, back[1] + 0.7, back[2] + 0.1];
      // World units per pixel at the figure, for outlines that stay a pen's width.
      const unitPerPx = (2 * pose.dist * Math.tan(FOV / 2)) / Math.max(h, 1);
      const dpr = Math.max(1, h / Math.max(canvas.clientHeight || h, 1));

      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      blend(false);
      gl.bindVertexArray(emptyVa);
      if (style === 'ink') {
        const key = `${w}x${h}:${c.paper}:${c.paper2}`;
        if (paper?.key !== key) {
          paper?.target.free();
          paper = { key, target: target(gl, w, h) };
          gl.bindFramebuffer(gl.FRAMEBUFFER, paper.target.fbo);
          progs.parchment.use().f('uRes', w, h).rgb('uPaper', c.paper).rgb('uPaper2', c.paper2);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, paper.target.tex);
        progs.copy.use().i('uTex', 0);
      } else progs.gallery.use().f('uRes', w, h).rgb('uDark', c.gallery).rgb('uDark2', c.gallery2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const main = meshFor(`${figure}:square`, () => mannequinParts(figure, 'square'));
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);

      if (style === 'ink') {
        if (frame > 0.001) {
          blend(true);
          gl.disable(gl.DEPTH_TEST);
          gl.disable(gl.CULL_FACE);
          const lines = frameLines(figure, vp, w, h);
          gl.bindVertexArray(lineVa);
          gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
          gl.bufferData(gl.ARRAY_BUFFER, lines, gl.DYNAMIC_DRAW);
          progs.line.use().rgb('uColor', c.ink).f('uAlpha', 0.75 * frame);
          gl.drawArrays(gl.TRIANGLES, 0, lines.length / 3);
          gl.enable(gl.DEPTH_TEST);
          gl.enable(gl.CULL_FACE);
          blend(false);
        }
        // Outline: the back faces, pushed out along their normals.
        gl.cullFace(gl.FRONT);
        progs.flat.use().m4('uVP', vp).fv('uVol', volume).f('uSel', -1).f('uGrow', OUTLINE_PX * dpr * unitPerPx).rgb('uColor', c.ink).f('uAlpha', 1);
        draw(main);
        gl.cullFace(gl.BACK);
        progs.ink.use().m4('uVP', vp).fv('uVol', volume).f('uSel', selected).f('uGrow', 0)
          .rgb('uPaper', c.paper).rgb('uInk', c.ink).rgb('uChalk', c.chalk).rgb('uSelect', c.select)
          .f('uLight', ...light).f('uView', ...back).f('uHatch', HATCH_PX * dpr);
        draw(main);
        if (frame > 0.001) {
          // The ghosted second pose: only its limbs, only where the figure isn't.
          const ghost = meshFor(`${figure}:circle`, () => mannequinParts(figure, 'circle').filter((p) => p.limb));
          blend(true);
          progs.flat.use().m4('uVP', vp).fv('uVol', volume).f('uSel', -1).f('uGrow', 0).rgb('uColor', c.paper).f('uAlpha', 0.45 * frame);
          draw(ghost);
          gl.cullFace(gl.FRONT);
          progs.flat.f('uGrow', OUTLINE_PX * dpr * unitPerPx).rgb('uColor', c.ghost).f('uAlpha', 0.8 * frame);
          draw(ghost);
          gl.cullFace(gl.BACK);
          blend(false);
        }
      } else {
        gl.cullFace(gl.BACK);
        const plinth = meshFor('plinth', () => [PLINTH]);
        progs.marble.use().m4('uVP', vp).fv('uVol', new Array(N).fill(0)).f('uSel', -1).f('uGrow', 0)
          .rgb('uStone', c.plinth).rgb('uShade', c.shade).rgb('uVein', c.vein).rgb('uGlow', c.glow).rgb('uSelect', c.selectStone)
          .f('uLight', ...light).f('uView', ...back);
        draw(plinth);
        progs.marble.fv('uVol', volume).f('uSel', selected).rgb('uStone', c.stone);
        draw(main);
      }
      gl.bindVertexArray(null);
      gl.disable(gl.CULL_FACE);
      return true;
    },
    readPixels() {
      const out = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, out);
      return { width: canvas.width, height: canvas.height, data: out };
    }
  };
}
