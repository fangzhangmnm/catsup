// 照区号图搬 texel（src/backend/plugins/warp-by-regions.ts）和区号图（src/common/region-map.ts）。created 2026-12-17 by Claude Opus 5.5（三维绘制返工工单第 16 刀）
// 内核自己的测试（test/kernel-tests.json）：不读仓里的文件。
//   A 整格平移逐字节、清空、不动的不动；每个图层都做；源和目的重叠；一次 = 一步，撤销 / 重做逐字节；和原来一样 = 什么也没记
//   B 随机的区号图和变换对一份笨办法（整张读出来、照文件头一个一个算），nearest / linear；区号图交成一个矩形、两个矩形、一张大图里的一截 = 一样
//   C bicubic、spline：= 画画现成的取样函数；一块的边上不掺空白、不掺别的块
//   D 源是另一份画：画布大小不一样、只写配对的图层、同一步里新建、源不动、现在的那个图层不换
//   E 样子不对 = 抛，一个字节都没写
import "./kernel-shim.mjs";
import { describe, it, assert, eq } from "./runner.mjs";
import { WeebPaintBackend } from "../src/backend/weebpaint-backend.ts";
import { warpByRegions, REGION_WARP_KIND as K } from "../src/backend/plugins/warp-by-regions.ts";
import { regionAt } from "../src/common/region-map.ts";
import { bicubicSamplePremult } from "../src/backend/algorithms/resample-bytes.ts";
import { prefilterToSplinePlane, sampleSplinePremult } from "../src/backend/algorithms/bspline.ts";

const W = 300, H = 280;   // 跨图块（一格 256）
/** 确定的伪随机（mulberry32）。 */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** 一张噪声图：alpha 有 0、半透明、不透明三种；alpha 是 0 的 texel 四个字节全 0。 */
function noise(seed, w = W, h = H) {
  const r = rng(seed), b = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const k = r(), a = k < 0.2 ? 0 : k < 0.6 ? 255 : 1 + Math.floor(r() * 254);
    if (a) { b[4 * i] = r() * 256; b[4 * i + 1] = r() * 256; b[4 * i + 2] = r() * 256; b[4 * i + 3] = a; }
  }
  return b;
}
/** 一份画，图层 = 给的几张整幅的图；grouped = 组里再放一张。 */
function mk(images, { w = W, h = H, grouped = null, maxLayers } = {}) {
  let id = 0;
  const leaf = (bytes) => ({ id: ++id, name: `L${id}`, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels: bytes ? { rect: { x: 0, y: 0, w, h }, bytes } : null });
  const nodes = images.map(leaf);
  if (grouped) nodes.push({ id: ++id, name: "G", isGroup: true, visible: true, opacity: 1, mode: "source-over", clippingMask: false, children: [leaf(grouped)] });
  const be = WeebPaintBackend.fromData({ width: w, height: h, activeId: 1, referenceLayerId: null, nodes }, maxLayers ? { maxLayers } : {});
  const ids = [];
  be.wp2.layerTree.eachLeaf((l) => ids.push(l.id));
  return { be, ids, read: (i) => be.wp2.layerTiles.getRegion(i, 0, 0, w, h), depth: () => be.history.steps.depth() };
}
const same = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
const throws = (fn, re, msg) => { try { fn(); } catch (e) { assert(re.test(String(e?.message)), `${msg}: wrong error: ${e?.message}`); return; } throw new Error(`${msg}: should throw`); };
const whole = (ids, w = W, h = H) => ({ ids, rects: [{ x: 0, y: 0, w, h, offset: 0, stride: w }] });
/** rows = [[种类, 读哪个区, ...几个数]] */
const rowsOf = (list) => ({ kind: Uint8Array.from(list, (r) => r[0]), read: Int32Array.from(list, (r) => r[1] ?? -1), by: Float64Array.from(list.flatMap((r) => Array.from({ length: 6 }, (_, i) => r[2 + i] ?? 0))) });
const ids40 = (w, h) => Int32Array.from({ length: w * h }, (_, i) => Math.floor((i % w) / 40) + 10 * Math.floor(Math.floor(i / w) / 40));   // 40×40 的格子当区
const ok = (r) => { assert(r.ok, r.msg); return r; };

/** 笨办法：sb = 源整张（sw×sh），db = 目的整张，照文件头一个 texel 一个 texel 算。 */
function oracle(sb, sw, sh, db, dw, dh, idAt, rows, readAt, filter) {
  const out = new Uint8ClampedArray(db), at = (t) => [...sb.subarray(4 * (t.y * sw + t.x), 4 * (t.y * sw + t.x) + 4)];
  const cells = new Map();   // 区号 → 可读的 texel（找最近的用）
  const cellsOf = (id) => { let c = cells.get(id); if (!c) { c = []; for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (id < 0 || readAt(x, y) === id) c.push({ x, y }); cells.set(id, c); } return c; };
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    const k = idAt(x, y);
    if (k < 0 || rows.kind[k] === K.keep) continue;
    let v = [0, 0, 0, 0];
    const [a, b, c, d, e, f] = rows.by.subarray(6 * k, 6 * k + 6), id = rows.read[k];
    if (rows.kind[k] === K.shift) { const s = { x: x - a, y: y - b }; if (s.x >= 0 && s.y >= 0 && s.x < sw && s.y < sh) v = at(s); }
    if (rows.kind[k] === K.affine && cellsOf(id).length) {
      const sx = a * (x + 0.5) + b * (y + 0.5) + c, sy = d * (x + 0.5) + e * (y + 0.5) + f, ix = Math.floor(sx - 0.5), iy = Math.floor(sy - 0.5), tx = sx - 0.5 - ix, ty = sy - 0.5 - iy;
      const can = (p, q) => p >= 0 && q >= 0 && p < sw && q < sh && (id < 0 || readAt(p, q) === id), taps = [];
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (can(ix + i, iy + j)) taps.push({ x: ix + i, y: iy + j, w: (i ? tx : 1 - tx) * (j ? ty : 1 - ty) });
      const nearest = (list) => { let best = null, bd = Infinity; for (const t of list) { const q = (t.x + 0.5 - sx) ** 2 + (t.y + 0.5 - sy) ** 2; if (q < bd) { bd = q; best = t; } } return best; };
      const live = filter === "linear" ? taps.filter((t) => t.w > 0) : taps;
      if (filter === "nearest" && can(Math.floor(sx), Math.floor(sy))) v = at({ x: Math.floor(sx), y: Math.floor(sy) });
      else if (!live.length) v = null;   // 两个一样近时先后不钉：下面只查是不是最近的之一
      else if (filter === "nearest" || live.length === 1) v = at(filter === "nearest" ? nearest(live) : live[0]);
      else {
        let cr = 0, cg = 0, cb = 0, ca = 0, ws = 0;
        for (const t of live) { const q = at(t), w = q[3] * t.w; cr += q[0] * w; cg += q[1] * w; cb += q[2] * w; ca += w; ws += t.w; }
        if (ca >= 1e-4) v = [Math.round(cr / ca), Math.round(cg / ca), Math.round(cb / ca), Math.round(ca / ws)];
      }
      if (v === null) { const t = nearest(cellsOf(id)), bd = (t.x + 0.5 - sx) ** 2 + (t.y + 0.5 - sy) ** 2; v = { any: cellsOf(id).filter((q) => (q.x + 0.5 - sx) ** 2 + (q.y + 0.5 - sy) ** 2 === bd).map(at) }; }
    }
    if (v.any) oracle.ties.push({ o: 4 * (y * dw + x), any: v.any }); else out.set(v, 4 * (y * dw + x));
  }
  return out;
}
/** 和笨办法比；落在「这一区最近的那个」的 texel 单独查。交回那种 texel 有几个。 */
function matches(got, ...args) {
  oracle.ties = [];
  const want = oracle(...args);
  for (const { o, any } of oracle.ties) { const g = [...got.subarray(o, o + 4)]; assert(any.some((v) => v.every((n, i) => n === g[i])), `texel ${o / 4}: ${g} 不是这一区里最近的`); want.set(g, o); }
  assert(same(got, want), "和笨办法不一样");
  return oracle.ties.length;
}

describe("warpByRegions · 整格平移、清空", () => {
  it("每个图层都做，逐字节；别的不动；重叠；一步撤销", () => {
    const { be, ids, read, depth } = mk([noise(1), noise(2), null], { grouped: noise(3) });
    const before = ids.map(read), map = new Int32Array(W * H).fill(-1);
    for (let y = 205; y < 265; y++) for (let x = 217; x < 297; x++) map[y * W + x] = x < 290 ? 0 : 1;
    map[0] = 2; map[1] = 3;   // 2 = 不动；3 = 源在画布外面
    const rows = rowsOf([[K.shift, -1, 37, 5], [K.clear], [K.keep], [K.shift, -1, 5, 0]]);
    const res = ok(warpByRegions(be, { to: whole(map), rows, filter: "nearest" }));
    eq(res.changedLayers, 3); eq(depth(), 1); eq(JSON.stringify(res.rect), JSON.stringify({ x: 1, y: 0, w: 296, h: 265 }));
    const after = ids.map(read);
    ids.forEach((_, i) => matches(after[i], before[i], W, H, before[i], W, H, (x, y) => map[y * W + x], rows, null, "nearest"));
    eq([...after[0].subarray(4, 8)].join(), "0,0,0,0", "源在画布外面 = 空白");
    be.undo(); ids.forEach((id, i) => assert(same(read(id), before[i]), `撤销 ${i}`));
    be.redo(); ids.forEach((id, i) => assert(same(read(id), after[i]), `重做 ${i}`));
    be.dispose();
  });
  it("和原来一样、没有要动的 = 什么也没记", () => {
    const { be, depth } = mk([noise(5)]), map = new Int32Array(W * H);
    eq(ok(warpByRegions(be, { to: whole(map), rows: rowsOf([[K.shift, -1, 0, 0]]), filter: "linear" })).changedLayers, 0);
    eq(ok(warpByRegions(be, { to: whole(map), rows: rowsOf([[K.keep]]), filter: "linear" })).rect, null);
    eq(depth(), 0);
    be.dispose();
  });
});

describe("warpByRegions · 重采样对笨办法", () => {
  for (const filter of ["nearest", "linear"]) it(`${filter}：随机的区和变换，有整格平移、清空、读不到自己那一区的`, () => {
    const r = rng(filter === "nearest" ? 11 : 12), { be, ids, read } = mk([noise(21)]), before = ids.map(read);
    const map = ids40(W, H), n = 80, list = Array.from({ length: n }, (_, k) => {
      const t = r(), ang = r() * 6.3, s = 0.3 + r() * 2, cx = 20 + 40 * (k % 10), cy = 20 + 40 * Math.floor(k / 10), to = Math.floor(r() * n);
      if (t < 0.1) return [K.keep]; if (t < 0.2) return [K.clear]; if (t < 0.35) return [K.shift, -1, Math.floor(r() * 90) - 45, Math.floor(r() * 90) - 45];
      const a = s * Math.cos(ang), b = -s * Math.sin(ang), tx = 20 + 40 * (to % 10), ty = 20 + 40 * Math.floor(to / 10);
      return [K.affine, t < 0.4 ? -1 : t < 0.45 ? 999 : to, a, b, tx - a * cx - b * cy, -b, a, ty + b * cx - a * cy];
    });
    const rows = rowsOf(list), readable = whole(ids40(W, H));
    // 同一张图的三种交法：整张；从一张更大的图里指一截；切成两个矩形
    const big = new Int32Array((W + 7) * (H + 3)).fill(5); for (let y = 0; y < H; y++) big.set(map.subarray(y * W, (y + 1) * W), (y + 2) * (W + 7) + 4);
    const ways = [whole(map), { ids: big, rects: [{ x: 0, y: 0, w: W, h: H, offset: 2 * (W + 7) + 4, stride: W + 7 }] }, { ids: map, rects: [{ x: 0, y: 0, w: 130, h: H, offset: 0, stride: W }, { x: 130, y: 0, w: W - 130, h: H, offset: 130, stride: W }] }];
    let first = null, far = 0;
    for (const to of ways) {
      ok(warpByRegions(be, { to, rows, filter, readable }));
      const after = ids.map(read);
      if (!first) { first = after; ids.forEach((_, i) => { far += matches(after[i], before[i], W, H, before[i], W, H, (x, y) => regionAt(to, x, y), rows, (x, y) => regionAt(readable, x, y), filter); }); }
      else ids.forEach((_, i) => assert(same(after[i], first[i]), "换一种交法，结果一样"));
      be.undo();
    }
    assert(far > 1000, `走到过「这一区里最近的」：${far}`);
    ids.forEach((id, i) => assert(same(read(id), before[i]), `撤销 ${i}`));
    be.dispose();
  });
  it("bicubic、spline：离边远的地方 = 现成的取样函数在整张图上取的值（样条差不过 1）", () => {
    const img = noise(41), plane = prefilterToSplinePlane(img, W, H), a = 0.8, b = 0.13, c = 22.4, d = -0.11, e = 0.77, f = 51.3;
    for (const filter of ["bicubic", "spline"]) {
      const { be, ids, read } = mk([img]);
      ok(warpByRegions(be, { to: whole(new Int32Array(W * H)), rows: rowsOf([[K.affine, -1, a, b, c, d, e, f]]), filter }));
      const got = read(ids[0]), v = new Uint8ClampedArray(4), k = filter === "bicubic" ? 0 : 1;
      let n = 0;
      for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) {
        const sx = a * (x + 0.5) + b * (y + 0.5) + c, sy = d * (x + 0.5) + e * (y + 0.5) + f;
        if (sx < 20 || sy < 20 || sx > W - 20 || sy > H - 20) continue;
        if (k) sampleSplinePremult(plane, sx - 0.5, sy - 0.5, v, 0); else bicubicSamplePremult(img, W, H, sx - 0.5, sy - 0.5, v, 0);
        const g = got.subarray(4 * (y * W + x), 4 * (y * W + x) + 4); n++;
        assert(Math.abs(g[3] - v[3]) <= k && [0, 1, 2].every((i) => Math.abs(g[i] * g[3] - v[i] * v[3]) <= k * 510), `${filter} (${x}, ${y})：${[...g]} ≠ ${[...v]}`);
      }
      assert(n > 2000); be.dispose();
    }
  });
  it("四种取样：两块挨着，各自的颜色一点不变；变换伸到块外面也是自己的颜色；没有可读的 = 空白", () => {
    const img = new Uint8ClampedArray(W * H * 4), map = new Int32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = x < 30 ? 0 : x < 60 ? 1 : 2; map[y * W + x] = k; if (k < 2) img.set(k ? [10, 60, 220, 128] : [200, 40, 10, 255], 4 * (y * W + x)); }
    const to = Int32Array.from({ length: W * H }, (_, i) => Math.floor((i % W) / 100));
    for (const filter of ["nearest", "linear", "bicubic", "spline"]) {
      const { be, ids, read } = mk([img]);
      ok(warpByRegions(be, { to: whole(to), rows: rowsOf([[K.affine, 0, 0.5, 0, -8, 0, 1.1, -9], [K.affine, 1, 0.4, 0, -14, 0, 1.1, -9], [K.affine, 7, 1, 0, 0, 0, 1, 0]]), filter, readable: whole(map) }));
      const got = read(ids[0]), want = [[200, 40, 10, 255], [10, 60, 220, 128], [0, 0, 0, 0]];
      for (let i = 0; i < W * H; i++) { const w = want[to[i]]; for (let c = 0; c < 4; c++) if (Math.abs(got[4 * i + c] - w[c]) > (filter === "spline" ? 1 : 0)) throw new Error(`${filter} texel ${i % W}, ${Math.floor(i / W)}：${[...got.subarray(4 * i, 4 * i + 4)]}`); }
      be.dispose();
    }
  });
});

describe("warpByRegions · 源是另一份画", () => {
  const SW = 270, SH = 300, fresh = { name: "new", mode: "multiply", opacity: 0.5, visible: false, clippingMask: true, lockAlpha: true };
  it("画布大小不一样；只写配对的；同一步里新建；源不动；现在的那个图层不换", () => {
    const S = mk([noise(31, SW, SH), noise(32, SW, SH), null], { w: SW, h: SH }), D = mk([noise(41), noise(42), noise(43)]);
    const sb = S.ids.map(S.read), db = D.ids.map(D.read), to = ids40(W, H), readAt = ids40(SW, SH), active = D.be.view.activeId;
    const rows = rowsOf(Array.from({ length: 80 }, (_, k) => k % 3 === 0 ? [K.shift, -1, 30, -20] : k % 3 === 1 ? [K.affine, k, 0.9, 0, 3, 0, 0.9, 4] : [K.keep]));
    const layers = [{ from: S.ids[0], to: D.ids[1] }, { from: S.ids[1], create: fresh }, { from: S.ids[2], to: D.ids[0] }];
    ok(warpByRegions(D.be, { to: whole(to), rows, filter: "linear", readable: whole(readAt, SW, SH), source: { root: S.be, layers } }));
    eq(D.depth(), 1);
    const all = []; D.be.wp2.layerTree.eachLeaf((l) => all.push(l));
    eq(all.length, 4); const made = all[3];
    eq(JSON.stringify(Object.keys(fresh).map((k) => made[k])), JSON.stringify(Object.values(fresh)));
    eq(D.be.view.activeId, active);
    const check = (got, s, base) => matches(got, s, SW, SH, base, W, H, (x, y) => to[y * W + x], rows, (x, y) => readAt[y * SW + x], "linear");
    check(D.read(D.ids[1]), sb[0], db[1]); check(D.read(made.id), sb[1], new Uint8ClampedArray(4 * W * H)); check(D.read(D.ids[0]), sb[2], db[0]);
    assert(same(D.read(D.ids[2]), db[2]), "没配对的不动");
    S.ids.forEach((id, i) => assert(same(S.read(id), sb[i]), "源不动")); eq(S.depth(), 0);
    D.be.undo();
    eq(D.be.wp2.layerTree.leafById(made.id), null); D.ids.forEach((id, i) => assert(same(D.read(id), db[i]), `撤销 ${i}`));
    S.be.dispose(); D.be.dispose();
  });
  it("装不下新图层 = ok: false，整步退回", () => {
    const S = mk([noise(51)]), D = mk([noise(52)], { maxLayers: 1 }), was = D.read(D.ids[0]);
    const r = warpByRegions(D.be, { to: whole(new Int32Array(W * H)), rows: rowsOf([[K.shift, -1, 1, 1]]), filter: "nearest", source: { root: S.be, layers: [{ from: S.ids[0], to: D.ids[0] }, { from: S.ids[0], create: fresh }] } });
    eq(r.ok, false); eq(D.depth(), 0); assert(same(D.read(D.ids[0]), was)); eq(D.be.wp2.tokenOpen, false);
    S.be.dispose(); D.be.dispose();
  });
});

describe("warpByRegions · 拒绝", () => {
  it("样子不对 = 抛，一个字节都没写", () => {
    const S = mk([noise(61)]), D = mk([noise(62), noise(63)]), was = D.ids.map(D.read), map = new Int32Array(W * H), rows = rowsOf([[K.shift, -1, 1, 0]]), base = { to: whole(map), rows, filter: "nearest" };
    const bad = (over, re, msg) => throws(() => warpByRegions(D.be, { ...base, ...over }), re, msg), rect = whole(map).rects[0];
    bad({ filter: "lanczos" }, /filter is one of/, "filter");
    bad({ to: { ids: map, rects: [{ ...rect, x: 1 }] } }, /outside the canvas/, "伸出画布");
    bad({ to: { ids: map, rects: [{ ...rect, offset: 1 }] } }, /past the end/, "指到外面");
    bad({ to: { ids: map, rects: [rect, { ...rect, x: 5, y: 5, w: 3, h: 3 }] } }, /overlap/, "叠着");
    bad({ to: { ids: map, rects: [{ ...rect, w: 0 }] } }, /not empty/, "空的");
    bad({ to: whole(new Int32Array(W * H).fill(1)) }, /there are 1 rows/, "没有这一行");
    bad({ rows: { ...rows, by: new Float64Array(5) } }, /six numbers/, "行的长度");
    bad({ rows: rowsOf([[K.shift, -1, 0.5, 0]]) }, /whole numbers/, "平移不是整格");
    bad({ rows: rowsOf([[K.affine, -1, NaN]]) }, /finite/, "不是有限的数");
    bad({ rows: rowsOf([[4]]) }, /no kind 4/, "种类");
    bad({ rows: rowsOf([[K.affine, 3, 1, 0, 0, 0, 1, 0]]) }, /no readable map/, "没交源的区号图");
    const layers = (l) => ({ source: { root: S.be, layers: l } }), p = { from: S.ids[0], to: D.ids[0] };
    bad(layers([{ ...p, from: 99 }]), /source painting/, "源的图层"); bad(layers([{ ...p, to: 99 }]), /destination painting/, "目的的图层"); bad(layers([p, p]), /twice/, "写两次");
    bad({ source: { root: D.be, layers: [] } }, /leave source out/, "源就是自己");
    D.ids.forEach((id, i) => assert(same(D.read(id), was[i]))); eq(D.depth(), 0);
    S.be.dispose(); D.be.dispose();
  });
});
