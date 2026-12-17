// 漫延，块和块之间谁挨着谁由叫的人答（src/backend/plugins/flood-across-pieces.ts）。created 2026-12-17 by Claude Opus 5.5（三维绘制工单第 72 刀）
// 内核自己的测试（test/kernel-tests.json）：不读仓里的文件。对照 = 现成的 floodRegionFrom：不给块一样；把平图切成小块、转、翻、隔开摆、再接回去，也一样。
import "./kernel-shim.mjs";
import { describe, it, assert, eq } from "./runner.mjs";
import { WeebPaintBackend } from "../src/backend/weebpaint-backend.ts";
import { floodRegionFrom } from "../src/backend/algorithms/magic-wand.ts";
import { Selection } from "../src/backend/selection.ts";
import { floodAcrossPieces, FLOOD_MAX_GAP, FLOOD_MAX_EXPAND } from "../src/backend/plugins/flood-across-pieces.ts";

const W = 64, GAPS = [0, 2, 3, 5, 8, 12], DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** 随机的线，每条中间断一小截。 */
function art(r, w = W) {
  const px = new Uint8ClampedArray(w * w * 4), n = (k) => Math.floor(r() * k);
  const seg = (x0, y0, x1, y1, t) => { const m = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= m; i++) for (let j = 0; j < t; j++) for (let k = 0; k < t; k++) { const x = Math.round(x0 + (x1 - x0) * i / m) + j, y = Math.round(y0 + (y1 - y0) * i / m) + k; if (x >= 0 && y >= 0 && x < w && y < w) px.set([20, 20, 20, 255], 4 * (y * w + x)); } };
  for (let i = 0; i < 7; i++) { const a = [n(w), n(w)], b = [n(w), n(w)], m = 0.2 + r() * 0.6, g = n(7) / w, t = 1 + n(3), at = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; seg(...a, ...at(m - g), t); seg(...at(m + g), ...b, t); }
  return px;
}
function backend(px, w, h) { const be = WeebPaintBackend.fromData({ width: w, height: h, activeId: 1, referenceLayerId: null, nodes: [{ id: 1, name: "L", visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: px ? { rect: { x: 0, y: 0, w, h }, bytes: px } : null }] }, {}); let id; be.wp2.layerTree.eachLeaf((l) => { id = l.id; }); return { be, id }; }
const flat = (res, w, h) => { const m = new Uint8Array(w * h); for (const r of res.map.rects) for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (res.map.ids[r.offset + y * r.stride + x]) m[(y + r.y) * w + x + r.x] = 1; return m; };
const oracle = (px, w, p, tol, gap, metric = "rgb") => { const r = floodRegionFrom({ width: w, height: w }, { x: p % w, y: Math.floor(p / w) }, { bboxX: 0, bboxY: 0, bboxW: w, bboxH: w, getImageData: () => ({ data: px }) }, tol, metric, null, gap), m = new Uint8Array(w * w); for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (r.gray8[y * r.w + x]) m[(y + r.y) * w + x + r.x] = 1; return m; };
const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
/** 切成 N 见方的小块，各转几个直角、有的翻过来，隔着 2 格摆开。 */
function cut(r, N) {
  const k = W / N, P = N + 2, A = k * P, c = (N - 1) / 2, order = Array.from({ length: k * k }, (_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const M = order.map(() => { let m = [1, 0, 0, 1]; for (let i = Math.floor(r() * 4); i > 0; i--) m = [-m[2], -m[3], m[0], m[1]]; return r() < 0.5 ? [-m[0], -m[1], m[2], m[3]] : m; });
  const to = new Int32Array(W * W), back = new Int32Array(A * A).fill(-1), ids = new Int32Array(A * A).fill(-1);
  for (let f = 0; f < W * W; f++) { const x = f % W, y = Math.floor(f / W), i = Math.floor(y / N) * k + Math.floor(x / N), m = M[i], u = x % N - c, v = y % N - c, q = (Math.floor(order[i] / k) * P + Math.round(m[2] * u + m[3] * v + c)) * A + (order[i] % k) * P + Math.round(m[0] * u + m[1] * v + c); to[f] = q; back[q] = f; ids[q] = i; }
  const next = (x, y, visit) => { const p = y * A + x, f = back[p], i = ids[p], m = M[i]; for (const [dx, dy] of DIRS) { const X = f % W + m[0] * dx + m[2] * dy, Y = Math.floor(f / W) + m[1] * dx + m[3] * dy; if (X < 0 || Y < 0 || X >= W || Y >= W) continue; const q = to[Y * W + X]; if (ids[q] === i) continue; const n = M[ids[q]], R = [n[0] * m[0] + n[1] * m[1], n[0] * m[2] + n[1] * m[3], n[2] * m[0] + n[3] * m[1], n[2] * m[2] + n[3] * m[3]]; visit(q % A, Math.floor(q / A), ...R, R[0] * dx + R[1] * dy, R[2] * dx + R[3] * dy); } };
  return { A, to, back, pieces: { map: { ids, rects: [{ x: 0, y: 0, w: A, h: A, offset: 0, stride: A }] }, nobody: -1, next } };
}

describe("floodAcrossPieces", () => {
  it("不给块 = floodRegionFrom，逐 texel 一样；容差、两种度量、开不开容隙；跨图块", () => {
    for (let i = 0; i < 48; i++) { const r = rng(i + 1), w = i % 8 === 0 ? 300 : W, px = art(r, w), p = Math.floor(r() * w * w), gap = GAPS[i % 6], tol = [0, 20, 60][i % 3], metric = i % 2 ? "rgb" : "oklab", { be, id } = backend(px, w, w);
      const got = floodAcrossPieces(be, { layerId: id, start: { x: p % w, y: Math.floor(p / w) }, tolerance: tol, metric, gapPx: gap, pieces: null }), want = oracle(px, w, p, tol, gap, metric);
      assert(same(flat(got, w, w), want), `第 ${i} 张，容隙 ${gap}`); eq(got.texels, want.reduce((a, b) => a + b, 0)); }
  });
  it("切开、转、翻、隔开摆，再由叫的人接回去 = 在原来那张平图上跑", () => {
    for (let i = 0; i < 48; i++) { const r = rng(100 + i), px = art(r), gap = GAPS[i % 6], c = cut(r, [32, 8, 4][i % 3]), moved = new Uint8ClampedArray(c.A * c.A * 4); let p; do p = Math.floor(r() * W * W); while (px[4 * p + 3]);
      for (let f = 0; f < W * W; f++) moved.set(px.subarray(4 * f, 4 * f + 4), 4 * c.to[f]);
      const { be, id } = backend(moved, c.A, c.A), q = c.to[p], got = flat(floodAcrossPieces(be, { layerId: id, start: { x: q % c.A, y: Math.floor(q / c.A) }, tolerance: 20, metric: "rgb", gapPx: gap, pieces: c.pieces }), c.A, c.A), want = oracle(px, W, p, 20, gap), m = new Uint8Array(W * W);
      got.forEach((v, k) => { if (v) m[c.back[k]] = 1; });
      assert(same(m, want), `第 ${i} 张，容隙 ${gap}`); }
  });
  it("扩张 = Selection.morphed，逐 texel 一样，开不开容隙都一样；切开再接回去也一样", () => {
    for (let i = 0; i < 36; i++) { const r = rng(300 + i), px = art(r), gap = [0, 5][i % 2], expandPx = [1, 2, 5][i % 3]; let p; do p = Math.floor(r() * W * W); while (px[4 * p + 3]);
      const base = oracle(px, W, p, 20, gap), sel = Selection.fromGray8Region(0, 0, W, W, base.map((v) => 255 * v)), fat = sel.morphed(expandPx, W, W), want = Uint8Array.from({ length: W * W }, (_, k) => (fat.sampleAt(k % W, Math.floor(k / W)) > 0 ? 1 : 0)); sel.dispose(); fat.dispose();
      { const { be, id } = backend(px, W, W), got = floodAcrossPieces(be, { layerId: id, start: { x: p % W, y: Math.floor(p / W) }, tolerance: 20, metric: "rgb", gapPx: gap, expandPx, pieces: null }); assert(same(flat(got, W, W), want), `第 ${i} 张`); eq(got.texels, want.reduce((a, b) => a + b, 0)); }
      const c = cut(r, [32, 8, 4][i % 3]), moved = new Uint8ClampedArray(c.A * c.A * 4); for (let f = 0; f < W * W; f++) moved.set(px.subarray(4 * f, 4 * f + 4), 4 * c.to[f]);
      const { be, id } = backend(moved, c.A, c.A), q = c.to[p], got = flat(floodAcrossPieces(be, { layerId: id, start: { x: q % c.A, y: Math.floor(q / c.A) }, tolerance: 20, metric: "rgb", gapPx: gap, expandPx, pieces: c.pieces }), c.A, c.A), m = new Uint8Array(W * W);
      got.forEach((v, k) => { if (v) m[c.back[k]] = 1; }); assert(same(m, want), `切开，第 ${i} 张`); }
  });
  it("两块隔开、谁也不答谁 = 过不去；块比画布大 = 外面当透明；一步可以到好几格", () => {
    const ids = new Uint8Array(20 * 10).fill(9); for (let y = 0; y < 10; y++) for (let x = 0; x < 20; x++) if (x < 8 || x > 11) ids[y * 20 + x] = x < 8 ? 0 : 1;
    const { be, id } = backend(null, 16, 10), map = { ids, rects: [{ x: 0, y: 0, w: 20, h: 10, offset: 0, stride: 20 }] }, run = (next) => floodAcrossPieces(be, { layerId: id, start: { x: 2, y: 2 }, tolerance: 0, metric: "rgb", gapPx: 0, pieces: { map, nobody: 9, next } });
    eq(run(() => {}).texels, 80); eq(run((x, y, to) => { if (x === 7 && y === 3) { to(12, 3, 1, 0, 0, 1, 1, 0); to(12, 4, 1, 0, 0, 1, 1, 1); } }).texels, 160);
    eq(floodAcrossPieces(be, { layerId: id, start: { x: 9, y: 2 }, tolerance: 0, metric: "rgb", gapPx: 0, pieces: { map, nobody: 9, next() {} } }), null);
  });
  it("叫的人说这里有墙：容隙照着挡；没开容隙 = 量距离的内存一个字节都不开；只在线的附近开", () => {
    const px = new Uint8ClampedArray(512 * 512 * 4); for (let y = 0; y < 509; y++) px.set([0, 0, 0, 255], 4 * (y * 512 + 300));   // 一条线，离下边 3 格停住
    const { be, id } = backend(px, 512, 512), ids = new Uint8Array(512 * 512), pieces = (says) => ({ map: { ids, rects: [{ x: 0, y: 0, w: 512, h: 512, offset: 0, stride: 512 }] }, nobody: 9, next(x, y, _to, wall) { if (says && y === 511) wall(0, 1); } });
    const run = (gapPx, says) => floodAcrossPieces(be, { layerId: id, start: { x: 10, y: 10 }, tolerance: 0, metric: "rgb", gapPx, pieces: pieces(says) });
    eq(run(0, true).distanceBytes, 0); eq(run(0, true).blankPasses, true); eq(run(0, true).texels, 512 * 512 - 509);
    eq(run(8, false).texels, 512 * 512 - 509, "画布的边不是墙"); const got = run(8, true); assert(got.texels < 301 * 512, "漏过去了");
    assert(got.distanceBytes < 8 * 512 * 512 / 2, `${got.distanceBytes}`);
  });
  it("样子不对 = 抛", () => {
    const { be, id } = backend(null, 8, 8), bad = (o) => { let threw = false; try { floodAcrossPieces(be, { layerId: id, start: { x: 1, y: 1 }, tolerance: 0, metric: "rgb", gapPx: 0, pieces: null, ...o }); } catch { threw = true; } assert(threw, JSON.stringify(o)); };
    bad({ layerId: 999 }); bad({ gapPx: -1 }); bad({ gapPx: 1.5 }); bad({ gapPx: FLOOD_MAX_GAP + 1 }); bad({ tolerance: 101 }); bad({ expandPx: -1 }); bad({ expandPx: FLOOD_MAX_EXPAND + 1 });
  });
});
