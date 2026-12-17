// node experiments/20261217-flood-gap-across-seams/run.mjs —— created 2026-12-17 by Claude Opus 5.5
import { floodRegionFrom } from "../../src/paint/kernel/src/backend/algorithms/magic-wand.ts";
import { flood, plainStep, DIRS } from "./flood.mjs";
let s = 7; const rnd = (n) => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return Math.floor((s / 0x80000000) * n); };
const line = (b, W, x0, y0, x1, y1, t) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) for (let j = 0; j < t; j++) for (let k = 0; k < t; k++) { const x = Math.round(x0 + (x1 - x0) * i / n) + j, y = Math.round(y0 + (y1 - y0) * i / n) + k; if (x >= 0 && y >= 0 && x < W && y < W) b[y * W + x] = 1; } };
const art = (W) => { const b = new Uint8Array(W * W); for (let i = 0; i < 9; i++) { const x0 = rnd(W), y0 = rnd(W), x1 = rnd(W), y1 = rnd(W), g = rnd(9) / W, m = 0.2 + rnd(60) / 100, t = 1 + rnd(3), at = (u) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]; line(b, W, ...at(0), ...at(m - g), t); line(b, W, ...at(m + g), ...at(1), t); } return b; };
const kernel = (b, W, p, gap) => { const data = new Uint8ClampedArray(W * W * 4); b.forEach((v, i) => { if (v) data[i * 4 + 3] = 255; });
  const r = floodRegionFrom({ width: W, height: W }, { x: p % W, y: Math.floor(p / W) }, { bboxX: 0, bboxY: 0, bboxW: W, bboxH: W, getImageData: () => ({ data }) }, 10, "rgb", null, gap), m = new Uint8Array(W * W);
  if (r) for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (r.gray8[y * r.w + x]) m[(y + r.y) * W + x + r.x] = 1; return m; };
const diff = (m, cells, map = (p) => p) => { const a = new Uint8Array(m.length); for (const p of cells) a[map(p)] = 1; let n = 0; for (let i = 0; i < m.length; i++) if (a[i] !== m[i]) n++; return n; };
/** 平图切成 N 见方的小块，各转 0–3 个直角（有的再翻过来），隔着空当摆开。 */
const cut = (W, N) => { const k = W / N, P = N + 3, A = k * P, turn = Array.from({ length: k * k }, () => rnd(8)), order = turn.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = rnd(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  const mats = (t) => { let m = [1, 0, 0, 1]; for (let i = 0; i < (t & 3); i++) m = [-m[2], -m[3], m[0], m[1]]; return t & 4 ? [-m[0], -m[1], m[2], m[3]] : m; };   // 平图 → 图集的方向
  const to = new Int32Array(W * W), back = new Int32Array(A * A).fill(-1), c = (N - 1) / 2, M = turn.map(mats);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = Math.floor(y / N) * k + Math.floor(x / N), [a, b, d, e] = M[i], u = x % N - c, v = y % N - c, o = order[i], q = ((Math.floor(o / k)) * P + Math.round(d * u + e * v + c)) * A + (o % k) * P + Math.round(a * u + b * v + c); to[y * W + x] = q; back[q] = y * W + x; }
  const ofCell = (f) => M[Math.floor(Math.floor(f / W) / N) * k + Math.floor((f % W) / N)];
  const step = (p, d, visit) => { const f = back[p], m = ofCell(f), [dx, dy] = DIRS[d], fx = m[0] * dx + m[2] * dy, fy = m[1] * dx + m[3] * dy, x = f % W + fx, y = Math.floor(f / W) + fy; if (x < 0 || y < 0 || x >= W || y >= W) return true;
    const g = y * W + x, n = ofCell(g), R = [n[0] * m[0] + n[1] * m[1], n[0] * m[2] + n[1] * m[3], n[2] * m[0] + n[3] * m[1], n[2] * m[2] + n[3] * m[3]]; visit(to[g], ...R, R[0] * dx + R[1] * dy, R[2] * dx + R[3] * dy); return true; };
  return { A, to, back, step }; };
const W = 128;
for (const keep of [1, 2, 3]) { const bad = {}, cells = {}; let runs = 0; s = 7;
  for (let i = 0; i < 120; i++) { const b = art(W); let p; do p = rnd(W * W); while (b[p]); const gap = [0, 2, 3, 5, 8, 12, 20][i % 7], m = kernel(b, W, p, gap); runs++;
    const tell = (name, n) => { bad[name] = (bad[name] ?? 0) + (n > 0); cells[name] = Math.max(cells[name] ?? 0, n); };
    tell("flat", diff(m, flood({ w: W, h: W, start: p, isBarrier: (q) => b[q] === 1, step: plainStep(W, W), gap, keep })));
    for (const N of [32, 8, 4]) { const c = cut(W, N); tell("cut" + N, diff(m, flood({ w: c.A, h: c.A, start: c.to[p], isBarrier: (q) => b[c.back[q]] === 1, step: c.step, gap, keep }), (q) => c.back[q])); } }
  console.log(`keep ${keep}: ${runs} drawings; drawings that differ / worst texels`, JSON.stringify(bad), JSON.stringify(cells)); }

// 方块：六张面 N 见方；线绕顶上一角画一圈封住，缺口在面中间、在接缝上；另一种 = 三张面交的角
const N = 32, frame = [ [[0,0,0],[1,0,0],[0,1,0]], [[0,0,1],[0,1,0],[1,0,0]], [[0,0,0],[0,0,1],[1,0,0]], [[0,1,0],[1,0,0],[0,0,1]], [[0,0,0],[0,1,0],[0,0,1]], [[1,0,0],[0,0,1],[0,1,0]] ];   // 原点、u、v
const P = N + 2, CW = 6 * P, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], idx = (f, u, v) => v * CW + f * P + u;
const pos = (f, u, v) => frame[f][0].map((o, i) => o * N + frame[f][1][i] * u + frame[f][2][i] * v);
const cross = (p, d, stop = () => false) => { const f = Math.floor((p % CW) / P), u = (p % CW) % P, v = Math.floor(p / CW), [dx, dy] = DIRS[d], U = u + dx, V = v + dy; if (U >= 0 && V >= 0 && U < N && V < N) return [idx(f, U, V), 1, 0, 0, 1, dx, dy];
  const e = pos(f, u + 0.5 + dx / 2, v + 0.5 + dy / 2), g = frame.findIndex((F, i) => i !== f && Math.abs(dot(e.map((c, k) => c - F[0][k] * N), [0, 1, 2].map((k) => 1 - Math.abs(F[1][k]) - Math.abs(F[2][k])))) < 1e-6);
  if (stop(f, g)) return null;
  const G = frame[g], gu = dot(e.map((c, k) => c - G[0][k] * N), G[1]), gv = dot(e.map((c, k) => c - G[0][k] * N), G[2]), inn = gu < 1e-6 ? [1, 0] : gu > N - 1e-6 ? [-1, 0] : gv < 1e-6 ? [0, 1] : [0, -1], F = frame[f], side = [dy === 0 ? 0 : 1, dy === 0 ? 1 : 0], s3 = [0, 1, 2].map((k) => F[1][k] * side[0] + F[2][k] * side[1]), t = [dot(s3, G[1]), dot(s3, G[2])];
  const R = [inn[0] * dx + t[0] * side[0], inn[0] * dy + t[0] * side[1], inn[1] * dx + t[1] * side[0], inn[1] * dy + t[1] * side[1]];
  return [idx(g, Math.min(N - 1, Math.floor(gu + inn[0] / 2)), Math.min(N - 1, Math.floor(gv + inn[1] / 2))), ...R, inn[0], inn[1]]; };
const cube = (stop) => (p, d, visit) => { const r = cross(p, d, stop); if (!r) return false; visit(...r); return true; };
const all = []; for (let f = 0; f < 6; f++) for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) all.push({ f, p: idx(f, u, v), c: pos(f, u + 0.5, v + 0.5) });
const at = new Map(all.map((c) => [c.p, c]));
const test = (name, wall, start, far, gaps, stop) => { const B = new Set(all.filter((c) => wall(c.c, c.f)).map((c) => c.p)), S = all.find((c) => start(c.c, c.f)).p; for (const gap of gaps) { const stats = {}, out = flood({ w: CW, h: N, start: S, isBarrier: (q) => B.has(q), step: cube(stop), gap, stats }); console.log(name, "gap", gap, "filled", out.length, "leaked", out.filter((p) => far(at.get(p).c, at.get(p).f)).length, "bytes", JSON.stringify(stats)); } };
const band = (c, f) => (f > 1) && Math.abs(c[2] - 20) < 1.1;   // 绕侧面一圈、2 格厚的线
const below = (c) => c[2] < 18, top = (c, f) => f === 1 && Math.abs(c[0] - 16.5) < 0.1 && Math.abs(c[1] - 16.5) < 0.1;
test("cube, gap of 4 mid-face", (c, f) => band(c, f) && !(f === 2 && Math.abs(c[0] - 16) < 2), top, below, [0, 4, 8]);
test("cube, gap of 4 across a seam", (c, f) => band(c, f) && !(c[0] < 2 && c[1] < 2), top, below, [0, 4, 8]);
const tri = (c) => { const q = c[0] + c[1] + c[2]; return Math.abs(q - 14) < 1.6; };   // 绕三面交的角一圈
test("cube corner, ring with a gap across a seam", (c) => tri(c) && !(c[0] < 2 && c[1] < 2), (c) => c[0] + c[1] + c[2] > 90, (c) => c[0] + c[1] + c[2] < 11, [0, 5, 8]);
test("cube corner, two lines that miss each other by 4 right at the corner", (c, f) => { const near = Math.max(...c) < 2.1; return !near && ((f === 0 && Math.abs(c[0] - c[1]) < 1.1) || (c[2] > 0 && f === 2 && Math.abs(c[0] - c[2]) < 1.1)) || band(c, f) || (c[0] > 30 && c[1] > 30 && c[2] < 22); }, (c, f) => f === 0 && Math.abs(c[0] - 20.5) < 0.1 && Math.abs(c[1] - 4.5) < 0.1, (c, f) => f === 4 && c[2] < 18, [0, 4, 6, 8, 12]);
const stopTop = (f, g) => f === 1 || g === 1;
test("cube, the top's four edges stop", () => false, top, (c, f) => f !== 1, [0, 8], stopTop);
test("cube, line ends 3 short of a stopping edge", (c, f) => f === 1 && Math.abs(c[0] - 16) < 1.1 && c[1] < 29, (c, f) => f === 1 && Math.abs(c[0] - 4.5) < 0.1 && Math.abs(c[1] - 4.5) < 0.1, (c) => c[0] > 18, [0, 8], stopTop);
