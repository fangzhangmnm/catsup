// experiments/20261215-paint-86-sampling/run.mjs —— 填满的面边上漏不漏（绘制工单第 86 刀）。created 2026-12-15 by Claude Opus 5.5。
// edited 2026-12-16 by Claude Opus 5.5（texel 的映射第 1 刀）：选格换成整数夹，范围由小库 texel-range 算；够得着 = 重叠的面积大于零（那一页第四节戊）。
// 用产品 face-base.ts 里的那几段 GLSL 和小库 texel-range，画随机的三角形、四边形（含正好压在采样点上、uv 翻着的），贴图 = 只有这张面够得着的格
//   （重叠的面积大于零）不透明。数：该画而被当成洞丢掉的屏幕像素。应当是 0。对照 = 不夹范围、不写 centroid 的老写法。
// 另量：加了 centroid 之后，里面（整个像素都在面里）选的格和不加时不一样的有多少（四边形的对角线）。
// 用法：node experiments/20261215-paint-86-sampling/run.mjs      无头、软件显卡。
import { LAUNCH } from "../../scripts/headless-launch.mjs";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FACE_BASE_GLSL, FACE_UV_VERT_DECL, FACE_UV_VERT_MAIN, HOLE_FRAG_MAIN } from "../../src/minccino/providers/three/face-base.ts";
import { triangleTexelRange } from "../../src/utilities/texel-range/index.ts";
let require = null;
for (let d = path.dirname(fileURLToPath(import.meta.url)); d !== path.dirname(d); d = path.dirname(d)) { const p = path.join(d, "20260524 WeebPaint", "package.json"); if (existsSync(p)) { require = createRequire(p); break; } }
const { chromium } = require("playwright");
const N = 40, C = 32, O = 4;   // 图 40 × 40，chart 从 (4, 4) 起占 32 格：四边都留空格，跑出去才看得见
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** 这块凸多边形够得着的格。 */
function owned(P) {
  const a = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {   // 拿这一格的方块去裁多边形，剩下的面积大于零 = 够得着
    let R = P; const box = [[0, x, 1], [0, x + 1, -1], [1, y, 1], [1, y + 1, -1]];
    for (const [k, v, s] of box) { const o = []; for (let i = 0; i < R.length; i++) { const A = R[i], B = R[(i + 1) % R.length], da = s * (A[k] - v), db = s * (B[k] - v); if (da >= 0) o.push(A); if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); o.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]); } } R = o; }
    let area = 0; for (let i = 0; i < R.length; i++) { const A = R[i], B = R[(i + 1) % R.length]; area += (A[0] - x) * (B[1] - y) - (B[0] - x) * (A[1] - y); }
    a[y * N + x] = area !== 0 ? 1 : 0;
  }
  return a;
}
const tilt = () => { const a = rnd() * 6.28, t = rnd() * 1.2; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const X = x * Math.cos(a) - y * Math.sin(a), Y = x * Math.sin(a) + y * Math.cos(a); return [X * 2, Y * Math.cos(t) * 2, 0, 3 + Y * Math.sin(t)]; }); };
const scenes = [];
const add = (kind, quad, uv, tris) => { const d = []; const U = []; for (const i of tris) U.push(uv[i][0], uv[i][1], 1); const box = [0, 0, 0, 0]; tris.forEach((i, n) => { if (n % 3 === 0) triangleTexelRange(uv.flat(), tris[n], tris[n + 1], tris[n + 2], box); d.push(...quad[i], U[3 * n], U[3 * n + 1], 1, ...box); }); scenes.push({ kind, verts: d, own: [...owned(tris.length === 3 ? tris.map((i) => uv[i]) : uv)] }); };
const R = [[O, O], [O + C, O], [O + C, O + C], [O, O + C]], px = (x, y) => [2 * x / 128 - 1, 2 * y / 128 - 1, 0, 1];
for (let i = 0; i < 16; i++) for (const w of [64, 80.5]) for (const f of [0, 1, 2, 3]) { const x = 10 + i / 16, y = 12 + ((i * 5) % 16) / 16; add("正对着", [px(x, y), px(x + w, y), px(x + w, y + w), px(x, y + w)], R.map(([a, b]) => [f & 1 ? N - a : a, f & 2 ? N - b : b]), [0, 1, 2, 0, 2, 3]); }
for (let i = 0; i < 300; i++) add("斜着看，边在整格上", tilt(), R, [0, 1, 2, 0, 2, 3]);
for (let i = 0; i < 300; i++) add("斜着看，边不在整格上", tilt(), R.map(([a, b]) => [O + (a - O) * 0.83, O + (b - O) * 0.83]), [0, 1, 2, 0, 2, 3]);
for (let i = 0; i < 300; i++) { const q = tilt(); let T; do T = [0, 1, 2].map(() => [O + rnd() * C, O + rnd() * C]); while ((T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][0] - T[0][0]) < 100); if (i & 1) T = T.map((p) => p.map(Math.round)); add("斜边的三角形", q, T, [0, 1, 2]); }
const b = await chromium.launch(LAUNCH);
const page = await b.newPage();
const out = await page.evaluate(({ scenes, N, DECL, MAIN, BASE, HOLE }) => {
  const S = 128, gl = document.createElement("canvas").getContext("webgl2");
  const prog = (old) => {
    const strip = (s) => old ? s.replace(/centroid /g, "").replace("clamp(floor(vUv.xy), vTexels.xy, vTexels.zw)", "floor(vUv.xy)") : s;
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, "#version 300 es\nprecision highp float;\n#define texture2D texture\n" + strip(s)); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; };
    const q = gl.createProgram(); gl.attachShader(q, mk(gl.VERTEX_SHADER, `in vec4 p; ${DECL} void main() { ${MAIN} gl_Position = p; }`));
    gl.attachShader(q, mk(gl.FRAGMENT_SHADER, `${BASE} out vec4 o; void main() { ${HOLE} vec2 f = floor(faceTexel() * uMapSize); o = uShowTexture ? vec4(f / 255.0, 1.0, 1.0) : vec4(1.0); }`));
    ["p", "aUv", "aTexels"].forEach((n, i) => gl.bindAttribLocation(q, i, n)); gl.linkProgram(q); if (!gl.getProgramParameter(q, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(q)); return q; };
  const P = { old: prog(true), now: prog(false) };
  const fbo = (n) => { const f = gl.createFramebuffer(), r = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, S, S); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, r); return f; };
  const F = { 0: fbo(0), 4: fbo(4) }, out1 = fbo(0), buf = gl.createBuffer(), tex = gl.createTexture();
  gl.viewport(0, 0, S, S); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bindTexture(gl.TEXTURE_2D, tex); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  [[4, 0], [3, 16], [4, 28]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o); });
  const draw = (pr, ms, show, n) => { gl.useProgram(P[pr]); gl.uniform2f(gl.getUniformLocation(P[pr], "uMapSize"), N, N); gl.uniform1i(gl.getUniformLocation(P[pr], "uShowTexture"), show ? 1 : 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, F[ms]); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, n);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F[ms]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, out1); gl.blitFramebuffer(0, 0, S, S, 0, 0, S, S, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, out1);
    const a = new Uint8Array(S * S * 4); gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
  const res = {}, inner = { inside: 0, changed: 0 };
  for (const s of scenes) {
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(s.verts), gl.STREAM_DRAW); const t = new Uint8Array(N * N * 4); s.own.forEach((v, i) => { if (v) t.fill(255, 4 * i, 4 * i + 4); }); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, t);
    const n = s.verts.length / 11;
    for (const ms of [0, 4]) { const full = draw("now", ms, false, n), got = {};
      for (const pr of ["old", "now"]) { const a = got[pr] = draw(pr, ms, true, n), k = `${s.kind} · ${ms ? "抗锯齿" : "没有抗锯齿"}`, r = (res[k] ??= { pictures: 0, old: 0, now: 0 }); let c = 0; for (let i = 3; i < a.length; i += 4) if (a[i] !== full[i]) c++; r[pr] += c; if (pr === "now") r.pictures++; }
      if (ms) for (let i = 0; i < full.length; i += 4) if (full[i + 3] === 255 && got.old[i + 3] === 255) { inner.inside++; if (got.old[i] !== got.now[i] || got.old[i + 1] !== got.now[i + 1]) inner.changed++; } }
  }
  return { res, inner, err: gl.getError() };
}, { scenes, N, DECL: FACE_UV_VERT_DECL, MAIN: FACE_UV_VERT_MAIN, BASE: FACE_BASE_GLSL, HOLE: HOLE_FRAG_MAIN });
console.table(out.res); console.log(out.inner, "gl error", out.err); await b.close();
