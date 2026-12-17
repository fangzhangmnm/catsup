// 照表搬 texel（src/backend/plugins/warp-by-table.ts；总账 #105）。created 2026-12-12 by Claude Fable 5.2
// 内核自己的测试（test/kernel-tests.json）：不读仓里的文件。
//   A 整数平移：两种取样方式都逐字节等于原来的 texel；每个图层都做；表外的 texel 不动；源和目的重叠；一个令牌 = 一步，撤销 / 重做逐字节
//   B NaN = 清成空白   C linear 的混合（按 alpha 加权、四舍五入）   D 分区：不可读的不参加；nearest 找最近的可读的；画布外面不可读
//   E 和原来一样 = 一个图层都没变、这一步什么也没记   F 样子不对 = 抛，一个字节都没写
//   G 随机的表（带分区）对一份笨办法的对照，两种取样方式
//   H 源是另一份画（added 2026-12-13 by Claude Fable 5.2，三维绘制第 27 刀）：整数位移逐字节等于源；只写配对表里的目的图层；
//     目的图层在同一个令牌里新建；两份画的画布大小不一样；源不动；一步撤销；同一份画里两层对调（先读完再写）；
//     配对表不对 = 抛；随机的表对笨办法
//   I bicubic、spline（added 2026-12-17 by Claude Opus 5.5，三维绘制第 89 刀）：= 画画现成的取样函数在整张图上取的值；一块的边上不掺空白、不掺别的块；
//     平的颜色取出来还是那个颜色；没有可读的 = 空白；画布外面 = 照边上算
import { describe, it, assert, eq } from "./runner.mjs";
import { UndoStack } from "../src/backend/workpiece/undo-stack.ts";
import { PaintingWorkpiece } from "../src/backend/workpiece/painting-workpiece.ts";
import { warpByTable } from "../src/backend/plugins/warp-by-table.ts";
import { bicubicSamplePremult } from "../src/backend/algorithms/resample-bytes.ts";
import { prefilterToSplinePlane, sampleSplinePremult } from "../src/backend/algorithms/bspline.ts";

const W = 300, H = 280;   // 跨 tile（一格 256）
const leaf = (name, pixels) => ({ name, visible: true, opacity: 1, mode: "source-over", clippingMask: false, lockAlpha: false, pixels });
const BLANK = { width: 1, height: 1, nodes: [leaf("x", null)] };

/** 确定的伪随机（mulberry32）。 */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** 一张噪声图：alpha 有 0、半透明、不透明三种；alpha 是 0 的 texel 四个字节全 0。 */
function noise(seed, w = W, h = H) {
  const r = rng(seed), b = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const k = r(), a = k < 0.2 ? 0 : k < 0.6 ? 255 : 1 + Math.floor(r() * 254);
    if (a) { b[i * 4] = Math.floor(r() * 256); b[i * 4 + 1] = Math.floor(r() * 256); b[i * 4 + 2] = Math.floor(r() * 256); b[i * 4 + 3] = a; }
  }
  return b;
}
/** 一件树模式的作品：图层 = 给的几张整幅的图（外加一个组，组里再放一张）。 */
function mk(images, grouped = null) {
  const undo = new UndoStack({ maxQuotaBytes: 1 << 30 });
  const wp = new PaintingWorkpiece({ undo, tree: { width: 1, height: 1 }, onTokenLeak: () => {} });
  const full = (bytes) => ({ rect: { x: 0, y: 0, w: W, h: H }, bytes });
  const nodes = images.map((b, i) => leaf(`L${i}`, b ? full(b) : null));
  if (grouped) nodes.push({ name: "G", visible: true, opacity: 1, mode: "source-over", clippingMask: false, children: [leaf("in", full(grouped))] });
  wp.load({ width: W, height: H, nodes });
  const ids = [];
  wp.layerTree.eachLeaf((l) => ids.push(l.id));
  const read = (id) => wp.layerTiles.getRegion(id, 0, 0, W, H);
  const done = () => { wp.load(BLANK); undo.clear(); };   // 换成空画 → 旧图块全释放（泄漏门）
  return { undo, wp, ids, read, done };
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const px = (buf, x, y) => [...buf.subarray((y * W + x) * 4, (y * W + x) * 4 + 4)];
const throws = (fn, re, msg) => { try { fn(); } catch (e) { assert(re.test(String(e?.message)), `${msg}: wrong error: ${e?.message}`); return; } throw new Error(`${msg}: should throw`); };

/** 把矩形 [x0, x0+w) × [y0, y0+h) 里的 texel 整体挪 (dx, dy) 的表：目的 = 挪之后的位置，源 = 原来那个 texel 的中心。 */
function shiftTable(x0, y0, w, h, dx, dy) {
  const dst = new Int32Array(w * h), src = new Float64Array(w * h * 2);
  let r = 0;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++, r++) { dst[r] = (y + dy) * W + (x + dx); src[r * 2] = x + 0.5; src[r * 2 + 1] = y + 0.5; }
  return { dst, src };
}

describe("warpByTable · 整数平移 = 逐字节", () => {
  for (const filter of ["nearest", "linear", "bicubic", "spline"]) {
    it(`${filter}：每个图层都搬、表外不动、源和目的重叠、一步撤销`, () => {
      const imgs = [noise(1), noise(2), null];
      const { undo, wp, ids, read, done } = mk(imgs, noise(3));
      eq(ids.length, 4, "三叶 + 组里一叶");
      const before = ids.map(read);
      // 一块 120×90 的矩形挪 (+37, +5)：源和目的大面积重叠，跨 tile 边界
      const table = shiftTable(180, 200, 80, 60, 37, 5);
      const t = wp.begin("warp");
      const res = warpByTable(wp, table, filter);
      t.commit();
      eq(res.changedLayers, 3, "有内容的三个图层变了，空图层没变");
      eq(undo.depth(), 1, "一个令牌 = 一步");
      ids.forEach((id, li) => {
        const after = read(id), b = before[li];
        const want = new Uint8ClampedArray(b);
        for (let y = 200; y < 260; y++) for (let x = 180; x < 260; x++) want.set(b.subarray((y * W + x) * 4, (y * W + x) * 4 + 4), ((y + 5) * W + x + 37) * 4);
        assert(same(after, want), `图层 ${li}：目的 = 原来的 texel 逐字节，表外的不动`);
      });
      undo.undo();
      ids.forEach((id, li) => assert(same(read(id), before[li]), `撤销：图层 ${li} 回到原样`));
      undo.redo();
      eq(px(read(ids[0]), 180 + 37, 205).join(), px(before[0], 180, 200).join(), "重做");
      done();
    });
  }
});

describe("warpByTable · 取样", () => {
  /** 一张 W×H 的图，只在给的几个 texel 上有值。 */
  const sparse = (cells) => { const b = new Uint8ClampedArray(W * H * 4); for (const [x, y, c] of cells) b.set(c, (y * W + x) * 4); return b; };
  const run = (img, rows, filter, regions) => {
    const m = mk([img]);
    const dst = Int32Array.from(rows.map((r) => r[1] * W + r[0])), src = Float64Array.from(rows.flatMap((r) => [r[2], r[3]]));
    const t = m.wp.begin("warp");
    const res = warpByTable(m.wp, { dst, src, regions }, filter);
    t.commit();
    const out = m.read(m.ids[0]);
    m.done();
    return { out, res };
  };
  const RED = [255, 0, 0, 255], BLUE = [0, 0, 255, 255], HALF = [10, 200, 30, 100];

  it("NaN = 清成空白（两种取样方式）", () => {
    for (const f of ["nearest", "linear"]) {
      const { out } = run(sparse([[5, 5, RED], [6, 5, BLUE]]), [[5, 5, NaN, 3.5], [6, 5, 3.5, NaN]], f);
      eq(px(out, 5, 5).join(), "0,0,0,0"); eq(px(out, 6, 5).join(), "0,0,0,0");
    }
  });
  it("linear：两个不透明的 texel 正中间 = 各一半（四舍五入）；不透明和空白之间 = 颜色不变、alpha 一半", () => {
    const img = sparse([[10, 10, RED], [11, 10, BLUE], [20, 20, HALF]]);
    const { out } = run(img, [[100, 100, 11, 10.5], [101, 100, 12, 10.5], [102, 100, 20.75, 20.5]], "linear");
    eq(px(out, 100, 100).join(), "128,0,128,255", "红蓝各半");
    eq(px(out, 101, 100).join(), "0,0,255,128", "蓝和空白各半：颜色是蓝，alpha 128");
    eq(px(out, 102, 100).join(), "10,200,30,75", "0.75 的 HALF + 0.25 的空白");
  });
  it("nearest：落在哪个 texel 里抄哪个", () => {
    const img = sparse([[10, 10, RED], [11, 10, BLUE]]);
    const { out } = run(img, [[100, 100, 10.99, 10.01], [101, 100, 11.0, 10.99], [102, 100, 9.99, 10.5]], "nearest");
    eq(px(out, 100, 100).join(), RED.join()); eq(px(out, 101, 100).join(), BLUE.join()); eq(px(out, 102, 100).join(), "0,0,0,0");
  });
  it("源坐标在画布外面：外面的 texel 不参加（linear 贴边 = 抄边上那个；整个在外面 = 空白）", () => {
    const img = sparse([[0, 0, HALF], [W - 1, H - 1, RED]]);
    for (const f of ["nearest", "linear"]) {
      const { out } = run(img, [[50, 50, 0.25, 0.25], [51, 50, W - 0.1, H - 0.1], [52, 50, -3, -3], [53, 50, Infinity, 2]], f);
      eq(px(out, 50, 50).join(), HALF.join(), `${f} 左上角`);
      eq(px(out, 51, 50).join(), RED.join(), `${f} 右下角`);
      eq(px(out, 52, 50).join(), "0,0,0,0", `${f} 整个在外面`);
      eq(px(out, 53, 50).join(), "0,0,0,0", `${f} 无穷`);
    }
  });
  it("分区：不可读的不参加混合；只剩一个 = 逐字节抄；nearest 抄最近的可读的；一个都不可读 = 空白", () => {
    const img = sparse([[10, 10, RED], [11, 10, BLUE], [10, 11, HALF]]);
    const ofTexel = new Uint8Array(W * H);
    ofTexel[10 * W + 10] = 1; ofTexel[11 * W + 10] = 1; ofTexel[10 * W + 11] = 2;   // 红、HALF = 1 区；蓝 = 2 区
    const rows = [[100, 100, 11, 10.5], [101, 100, 11, 10.5], [102, 100, 11.2, 10.5], [103, 100, 10.5, 11], [104, 100, 11, 10.5], [105, 100, 10.5, 10.5]];
    const ofRow = Uint8Array.from([1, 2, 1, 1, 7, 2]);
    const lin = run(img, rows, "linear", { ofTexel, ofRow }).out;
    eq(px(lin, 100, 100).join(), RED.join(), "1 区的行在红蓝中间：蓝不参加 → 抄红");
    eq(px(lin, 101, 100).join(), BLUE.join(), "2 区的行：抄蓝");
    eq(px(lin, 103, 100).join(), [Math.round((255 * 255 + 10 * 100) / 355), Math.round((200 * 100) / 355), Math.round((30 * 100) / 355), Math.round(355 / 2)].join(), "同区的两个照常混");
    eq(px(lin, 104, 100).join(), "0,0,0,0", "没有这个区 = 空白");
    eq(px(lin, 105, 100).join(), "0,0,0,0", "正好在中心但那个 texel 不可读 = 空白");
    const near = run(img, rows, "nearest", { ofTexel, ofRow }).out;
    eq(px(near, 102, 100).join(), RED.join(), "落在蓝里但蓝不可读 → 最近的可读的 = 红");
    eq(px(near, 101, 100).join(), BLUE.join());
    eq(px(near, 104, 100).join(), "0,0,0,0");
    eq(px(near, 105, 100).join(), BLUE.join(), "正好在红的中心但红不可读：围着源坐标的 2×2（列 10..11、行 10..11）里可读的只有蓝");
  });
});

describe("warpByTable · 账和拒绝", () => {
  it("搬完和原来一样 = 一个图层都没变，这一步什么也没记", () => {
    const { undo, wp, ids, read, done } = mk([noise(5)]);
    const before = read(ids[0]);
    const t = wp.begin("warp");
    eq(warpByTable(wp, shiftTable(0, 0, W, H, 0, 0), "linear").changedLayers, 0);
    t.commit();
    eq(undo.depth(), 0);
    assert(same(read(ids[0]), before));
    done();
  });
  it("样子不对 = 抛，一个字节都没写", () => {
    const { undo, wp, ids, read, done } = mk([noise(6)]);
    const before = read(ids[0]);
    const ok = shiftTable(10, 10, 4, 4, 1, 0);
    throws(() => warpByTable(wp, ok, "nearest"), /no open write token/, "没开令牌");
    const t = wp.begin("warp");
    throws(() => warpByTable(wp, ok, undefined), /filter must be/, "没给 filter");
    throws(() => warpByTable(wp, ok, "lanczos"), /filter must be/, "不认识的 filter");
    throws(() => warpByTable(wp, { dst: ok.dst, src: ok.src.subarray(2) }, "nearest"), /2 numbers per row/, "src 长度");
    throws(() => warpByTable(wp, { dst: Int32Array.of(5, 9, 5), src: new Float64Array(6) }, "nearest"), /listed twice/, "重复的目的");
    throws(() => warpByTable(wp, { dst: Int32Array.of(W * H), src: new Float64Array(2) }, "nearest"), /outside the canvas/, "画布外的目的");
    throws(() => warpByTable(wp, { dst: Int32Array.of(-1), src: new Float64Array(2) }, "nearest"), /outside the canvas/, "负的目的");
    throws(() => warpByTable(wp, { ...ok, regions: { ofTexel: new Uint8Array(3), ofRow: new Uint8Array(16) } }, "nearest"), /regions\.ofTexel/, "分区长度");
    throws(() => warpByTable(wp, { ...ok, regions: { ofTexel: new Uint8Array(W * H), ofRow: new Uint8Array(3) } }, "nearest"), /regions\.ofRow/, "行区号长度");
    t.commit();
    eq(undo.depth(), 0, "什么也没记");
    assert(same(read(ids[0]), before));
    done();
  });
});

describe("warpByTable · 随机的表对笨办法", () => {
  /** 笨办法：整张读出来，照文件头写的规矩一行一行算。 */
  function oracle(b, table, filter) {
    const out = new Uint8ClampedArray(b), { dst, src, regions } = table;
    const readable = (x, y, reg) => x >= 0 && x < W && y >= 0 && y < H && (!regions || regions.ofTexel[y * W + x] === reg);
    for (let r = 0; r < dst.length; r++) {
      const sx = src[r * 2], sy = src[r * 2 + 1], reg = regions ? regions.ofRow[r] : 0, o = dst[r] * 4;
      let v = [0, 0, 0, 0];
      if (!Number.isNaN(sx) && !Number.isNaN(sy)) {
        const ix = Math.floor(sx - 0.5), iy = Math.floor(sy - 0.5), tx = sx - 0.5 - ix, ty = sy - 0.5 - iy;
        const taps = [];
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (readable(ix + i, iy + j, reg)) taps.push({ x: ix + i, y: iy + j, w: (i ? tx : 1 - tx) * (j ? ty : 1 - ty) });
        const at = (t) => [...b.subarray((t.y * W + t.x) * 4, (t.y * W + t.x) * 4 + 4)];
        if (filter === "nearest") {
          const nx = Math.floor(sx), ny = Math.floor(sy);
          if (readable(nx, ny, reg)) v = at({ x: nx, y: ny });
          else if (taps.length) { let best = taps[0], bd = Infinity; for (const t of taps) { const d = (t.x + 0.5 - sx) ** 2 + (t.y + 0.5 - sy) ** 2; if (d < bd) { bd = d; best = t; } } v = at(best); }
        } else {
          const live = taps.filter((t) => t.w > 0);
          if (live.length === 1) v = at(live[0]);
          else if (live.length) {
            let cr = 0, cg = 0, cb = 0, ca = 0, ws = 0;
            for (const t of live) { const c = at(t), a = c[3] * t.w; cr += c[0] * a; cg += c[1] * a; cb += c[2] * a; ca += a; ws += t.w; }
            if (ca >= 1e-4) v = [Math.round(cr / ca), Math.round(cg / ca), Math.round(cb / ca), Math.round(ca / ws)];
          }
        }
      }
      out.set(v, o);
    }
    return out;
  }
  for (const filter of ["nearest", "linear"]) {
    it(`${filter}：三个图层、带分区、有 NaN、有中心、有画布外`, () => {
      const r = rng(filter === "nearest" ? 11 : 12);
      const imgs = [noise(21), noise(22), noise(23)];
      const { undo, wp, ids, read, done } = mk(imgs);
      const before = ids.map(read);
      // 目的：随机挑 6000 个不重复的 texel；源：随机（四分之一正好在中心，少数 NaN、少数在外面）
      const pick = new Set();
      while (pick.size < 6000) pick.add(Math.floor(r() * W * H));
      const dst = Int32Array.from(pick), src = new Float32Array(dst.length * 2);
      const ofTexel = new Uint16Array(W * H), ofRow = new Uint16Array(dst.length);
      for (let i = 0; i < W * H; i++) ofTexel[i] = Math.floor(((i % W) / 40)) + 10 * Math.floor(Math.floor(i / W) / 40);   // 40×40 的格子当区
      for (let k = 0; k < dst.length; k++) {
        const kind = r();
        let sx = r() * (W + 8) - 4, sy = r() * (H + 8) - 4;
        if (kind < 0.25) { sx = Math.floor(r() * W) + 0.5; sy = Math.floor(r() * H) + 0.5; }
        else if (kind < 0.3) sx = NaN;
        src[k * 2] = sx; src[k * 2 + 1] = sy;
        const cx = Math.min(W - 1, Math.max(0, Math.floor(src[k * 2]) || 0)), cy = Math.min(H - 1, Math.max(0, Math.floor(src[k * 2 + 1]) || 0));
        ofRow[k] = r() < 0.9 ? ofTexel[cy * W + cx] : 999;
      }
      const table = { dst, src, regions: { ofTexel, ofRow } };
      const t = wp.begin("warp");
      warpByTable(wp, table, filter);
      t.commit();
      ids.forEach((id, li) => assert(same(read(id), oracle(before[li], table, filter)), `图层 ${li} 和笨办法一样`));
      undo.undo();
      ids.forEach((id, li) => assert(same(read(id), before[li]), `撤销：图层 ${li}`));
      done();
    });
  }
});

describe("warpByTable · 源是另一份画", () => {
  const SW = 270, SH = 300;   // 源的画布，和目的（W×H = 300×280）不一样，也跨 tile
  /** 一件树模式的作品，画布 w×h，图层 = 给的几张整幅的图。 */
  function mkAt(w, h, images) {
    const undo = new UndoStack({ maxQuotaBytes: 1 << 30 });
    const wp = new PaintingWorkpiece({ undo, tree: { width: 1, height: 1 }, onTokenLeak: () => {} });
    wp.load({ width: w, height: h, nodes: images.map((b, i) => leaf(`L${i}`, b ? { rect: { x: 0, y: 0, w, h }, bytes: b } : null)) });
    const ids = [];
    wp.layerTree.eachLeaf((l) => ids.push(l.id));
    const read = (id) => wp.layerTiles.getRegion(id, 0, 0, w, h);
    const done = () => { wp.load(BLANK); undo.clear(); };
    return { undo, wp, ids, read, done };
  }
  /** 源的矩形 [x0, x0+w) × [y0, y0+h) 搬到目的的 (x0+dx, y0+dy)：源坐标 = 源 texel 的中心。 */
  function crossShift(x0, y0, w, h, dx, dy) {
    const dst = new Int32Array(w * h), src = new Float64Array(w * h * 2);
    let r = 0;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++, r++) { dst[r] = (y + dy) * W + (x + dx); src[r * 2] = x + 0.5; src[r * 2 + 1] = y + 0.5; }
    return { dst, src };
  }
  /** 整数位移之后目的图层该有的样子：base 上把源的那一块逐字节盖过去。 */
  function shifted(base, sb, x0, y0, w, h, dx, dy) {
    const want = new Uint8ClampedArray(base);
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) want.set(sb.subarray((y * SW + x) * 4, (y * SW + x) * 4 + 4), ((y + dy) * W + x + dx) * 4);
    return want;
  }

  for (const filter of ["nearest", "linear"]) {
    it(`${filter}：整数位移逐字节等于源；只写配对的目的图层；新建的图层同一步；源不动；一步撤销`, () => {
      const S = mkAt(SW, SH, [noise(31, SW, SH), noise(32, SW, SH), noise(33, SW, SH)]);
      const D = mkAt(W, H, [noise(41), noise(42), noise(43)]);
      const sBefore = S.ids.map(S.read), dBefore = D.ids.map(D.read);
      // 源的 [150, 262) × [230, 292)（跨源的 tile 边界）→ 目的挪 (+30, -20)（跨目的的 tile 边界）
      const box = [150, 230, 112, 62, 30, -20], table = crossShift(...box);
      const t = D.wp.begin("warp");
      const made = D.wp.layerTree.addLayerTop("new");
      // 源 0 → 目的 1；源 1 → 新建的图层；源 1 再配给目的 0（一个源配两个目的）；源 2、目的 2 不在配对表里
      const res = warpByTable(D.wp, table, filter, { painting: S.wp, layers: [{ from: S.ids[0], to: D.ids[1] }, { from: S.ids[1], to: made.id }, { from: S.ids[1], to: D.ids[0] }] });
      t.commit();
      eq(res.changedLayers, 3, "三个配对的目的图层变了");
      eq(D.undo.depth(), 1, "建图层 + 搬 = 一个令牌 = 一步");
      assert(same(D.read(D.ids[1]), shifted(dBefore[1], sBefore[0], ...box)), "目的 1 = 源 0 的那一块逐字节，别处不动");
      assert(same(D.read(D.ids[0]), shifted(dBefore[0], sBefore[1], ...box)), "目的 0 = 源 1 的那一块逐字节，别处不动");
      assert(same(D.read(made.id), shifted(new Uint8ClampedArray(W * H * 4), sBefore[1], ...box)), "新建的图层 = 源 1 的那一块，别处空白");
      assert(same(D.read(D.ids[2]), dBefore[2]), "没配对的目的图层一个 texel 不动");
      S.ids.forEach((id, i) => assert(same(S.read(id), sBefore[i]), `源的图层 ${i} 不动`));
      eq(S.undo.depth(), 0, "源那一份画什么也没记");
      D.undo.undo();
      eq(D.wp.layerTree.leafById(made.id), null, "撤销：新建的图层没了");
      D.ids.forEach((id, i) => assert(same(D.read(id), dBefore[i]), `撤销：目的的图层 ${i} 回到原样`));
      D.undo.redo();
      assert(same(D.read(made.id), shifted(new Uint8ClampedArray(W * H * 4), sBefore[1], ...box)), "重做：新建的图层回来");
      S.done(); D.done();
    });
  }

  it("源的图层是空的 = 目的 texel 清成空白；配对表是空的 = 什么都不做", () => {
    const S = mkAt(SW, SH, [null]);
    const D = mkAt(W, H, [noise(51)]);
    const before = D.read(D.ids[0]), table = crossShift(0, 0, 40, 40, 5, 5);
    let t = D.wp.begin("warp");
    eq(warpByTable(D.wp, table, "nearest", { painting: S.wp, layers: [] }).changedLayers, 0, "空的配对表");
    t.commit();
    eq(D.undo.depth(), 0, "什么也没记");
    t = D.wp.begin("warp");
    warpByTable(D.wp, table, "linear", { painting: S.wp, layers: [{ from: S.ids[0], to: D.ids[0] }] });
    t.commit();
    const want = new Uint8ClampedArray(before);
    for (let y = 5; y < 45; y++) want.fill(0, (y * W + 5) * 4, (y * W + 45) * 4);
    assert(same(D.read(D.ids[0]), want), "那一块清成空白，别处不动");
    S.done(); D.done();
  });

  it("同一份画里两层对调：全部读完再写", () => {
    const D = mkAt(W, H, [noise(61), noise(62), noise(63)]);
    const before = D.ids.map(D.read);
    // 目的 = 源往右下挪 (+3, +2) 的一块，源和目的重叠
    const dst = [], src = [];
    for (let y = 100; y < 160; y++) for (let x = 230; x < 290; x++) { dst.push((y + 2) * W + x + 3); src.push(x + 0.5, y + 0.5); }
    const table = { dst: Int32Array.from(dst), src: Float64Array.from(src) };
    const t = D.wp.begin("warp");
    warpByTable(D.wp, table, "linear", { painting: D.wp, layers: [{ from: D.ids[0], to: D.ids[1] }, { from: D.ids[1], to: D.ids[0] }] });
    t.commit();
    const want = (base, from) => { const o = new Uint8ClampedArray(base); for (let y = 100; y < 160; y++) for (let x = 230; x < 290; x++) o.set(from.subarray((y * W + x) * 4, (y * W + x) * 4 + 4), ((y + 2) * W + x + 3) * 4); return o; };
    assert(same(D.read(D.ids[1]), want(before[1], before[0])), "图层 1 拿到图层 0 做之前的那一块");
    assert(same(D.read(D.ids[0]), want(before[0], before[1])), "图层 0 拿到图层 1 做之前的那一块");
    assert(same(D.read(D.ids[2]), before[2]), "没配对的不动");
    D.undo.undo();
    D.ids.forEach((id, i) => assert(same(D.read(id), before[i]), `撤销：图层 ${i}`));
    D.done();
  });

  it("配对表、分区的样子不对 = 抛，一个字节都没写", () => {
    const S = mkAt(SW, SH, [noise(71, SW, SH)]);
    const D = mkAt(W, H, [noise(72), noise(73)]);
    const before = D.ids.map(D.read), table = crossShift(0, 0, 8, 8, 1, 1);
    const t = D.wp.begin("warp");
    const go = (layers, tb = table) => () => warpByTable(D.wp, tb, "nearest", { painting: S.wp, layers });
    throws(go([{ from: 9999, to: D.ids[0] }]), /source painting/, "源的叶 id 找不到");
    throws(go([{ from: S.ids[0], to: 9999 }]), /destination painting/, "目的的叶 id 找不到");
    throws(go([{ from: S.ids[0], to: D.ids[0] }, { from: S.ids[0], to: D.ids[0] }]), /listed twice/, "一个目的图层出现两次");
    const reg = (len) => ({ ...table, regions: { ofTexel: new Uint8Array(len), ofRow: new Uint8Array(table.dst.length) } });
    throws(go([{ from: S.ids[0], to: D.ids[0] }], reg(W * H)), /source canvas texel/, "分区照目的的画布交 = 不对");
    D.ids.forEach((id, i) => assert(same(D.read(id), before[i]), `抛了之后图层 ${i} 一个字节没变`));
    warpByTable(D.wp, reg(SW * SH), "nearest", { painting: S.wp, layers: [{ from: S.ids[0], to: D.ids[0] }] });   // 照源的画布交 = 对
    t.commit();
    S.done(); D.done();
  });

  /** 笨办法：源整张 sb（SW×SH）、目的整张 db（W×H），照文件头写的规矩一行一行算。 */
  function oracle(sb, db, table, filter) {
    const out = new Uint8ClampedArray(db), { dst, src, regions } = table;
    const readable = (x, y, reg) => x >= 0 && x < SW && y >= 0 && y < SH && (!regions || regions.ofTexel[y * SW + x] === reg);
    const at = (t) => [...sb.subarray((t.y * SW + t.x) * 4, (t.y * SW + t.x) * 4 + 4)];
    for (let r = 0; r < dst.length; r++) {
      const sx = src[r * 2], sy = src[r * 2 + 1], reg = regions ? regions.ofRow[r] : 0;
      let v = [0, 0, 0, 0];
      if (!Number.isNaN(sx) && !Number.isNaN(sy)) {
        const ix = Math.floor(sx - 0.5), iy = Math.floor(sy - 0.5), tx = sx - 0.5 - ix, ty = sy - 0.5 - iy;
        const taps = [];
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (readable(ix + i, iy + j, reg)) taps.push({ x: ix + i, y: iy + j, w: (i ? tx : 1 - tx) * (j ? ty : 1 - ty) });
        if (filter === "nearest") {
          const nx = Math.floor(sx), ny = Math.floor(sy);
          if (readable(nx, ny, reg)) v = at({ x: nx, y: ny });
          else if (taps.length) { let best = taps[0], bd = Infinity; for (const t of taps) { const d = (t.x + 0.5 - sx) ** 2 + (t.y + 0.5 - sy) ** 2; if (d < bd) { bd = d; best = t; } } v = at(best); }
        } else {
          const live = taps.filter((t) => t.w > 0);
          if (live.length === 1) v = at(live[0]);
          else if (live.length) {
            let cr = 0, cg = 0, cb = 0, ca = 0, ws = 0;
            for (const t of live) { const c = at(t), a = c[3] * t.w; cr += c[0] * a; cg += c[1] * a; cb += c[2] * a; ca += a; ws += t.w; }
            if (ca >= 1e-4) v = [Math.round(cr / ca), Math.round(cg / ca), Math.round(cb / ca), Math.round(ca / ws)];
          }
        }
      }
      out.set(v, dst[r] * 4);
    }
    return out;
  }
  for (const filter of ["nearest", "linear"]) {
    it(`${filter}：随机的表（带分区、NaN、中心、画布外）对笨办法`, () => {
      const r = rng(filter === "nearest" ? 81 : 82);
      const S = mkAt(SW, SH, [noise(91, SW, SH), noise(92, SW, SH)]);
      const D = mkAt(W, H, [noise(93), noise(94)]);
      const sBefore = S.ids.map(S.read), dBefore = D.ids.map(D.read);
      const pick = new Set();
      while (pick.size < 6000) pick.add(Math.floor(r() * W * H));
      const dst = Int32Array.from(pick), src = new Float32Array(dst.length * 2);
      const ofTexel = new Uint16Array(SW * SH), ofRow = new Uint16Array(dst.length);
      for (let i = 0; i < SW * SH; i++) ofTexel[i] = Math.floor((i % SW) / 40) + 10 * Math.floor(Math.floor(i / SW) / 40);
      for (let k = 0; k < dst.length; k++) {
        const kind = r();
        let sx = r() * (SW + 8) - 4, sy = r() * (SH + 8) - 4;
        if (kind < 0.25) { sx = Math.floor(r() * SW) + 0.5; sy = Math.floor(r() * SH) + 0.5; }
        else if (kind < 0.3) sx = NaN;
        src[k * 2] = sx; src[k * 2 + 1] = sy;
        const cx = Math.min(SW - 1, Math.max(0, Math.floor(src[k * 2]) || 0)), cy = Math.min(SH - 1, Math.max(0, Math.floor(src[k * 2 + 1]) || 0));
        ofRow[k] = r() < 0.9 ? ofTexel[cy * SW + cx] : 999;
      }
      const table = { dst, src, regions: { ofTexel, ofRow } };
      const t = D.wp.begin("warp");
      warpByTable(D.wp, table, filter, { painting: S.wp, layers: [{ from: S.ids[0], to: D.ids[1] }, { from: S.ids[1], to: D.ids[0] }] });
      t.commit();
      assert(same(D.read(D.ids[1]), oracle(sBefore[0], dBefore[1], table, filter)), "目的 1 和笨办法一样");
      assert(same(D.read(D.ids[0]), oracle(sBefore[1], dBefore[0], table, filter)), "目的 0 和笨办法一样");
      D.undo.undo();
      D.ids.forEach((id, i) => assert(same(D.read(id), dBefore[i]), `撤销：图层 ${i}`));
      S.done(); D.done();
    });
  }
});

describe("warpByTable · bicubic、spline", () => {
  /** 目的 = 头 k 个 texel；src = 每一行的源坐标。 */
  const table = (points, regions) => ({ dst: Int32Array.from(points, (_, i) => i), src: Float64Array.from(points.flat()), ...(regions ? { regions } : {}) });
  const warp = (wp, t, filter) => { const tok = wp.begin("warp"); warpByTable(wp, t, filter); tok.commit(); };
  it("离画布边远的地方 = 现成的取样函数在整张图上取的值（样条差不过 1：预滤波只从一块开始）", () => {
    const img = noise(41), r = rng(42), pts = Array.from({ length: 800 }, () => [20 + r() * (W - 40), 20 + r() * (H - 40)]), plane = prefilterToSplinePlane(img, W, H);
    for (const filter of ["bicubic", "spline"]) {
      const { wp, ids, read, done } = mk([img]);
      warp(wp, table(pts), filter);
      const got = read(ids[0]), v = new Uint8ClampedArray(4);
      pts.forEach(([x, y], i) => {
        if (filter === "bicubic") bicubicSamplePremult(img, W, H, x - 0.5, y - 0.5, v, 0); else sampleSplinePremult(plane, x - 0.5, y - 0.5, v, 0);
        const g = got.subarray(i % W * 4 + Math.floor(i / W) * W * 4, i % W * 4 + Math.floor(i / W) * W * 4 + 4), k = filter === "bicubic" ? 0 : 1;
        assert(Math.abs(g[3] - v[3]) <= k && [0, 1, 2].every((c) => Math.abs(g[c] * g[3] - v[c] * v[3]) <= k * 255 * 2), `${filter} (${x}, ${y})：${[...g]} ≠ ${[...v]}`);
      });
      done();
    }
  });
  it("两块挨着：各自的颜色一点不变；画布外面 = 边上的颜色；没有可读的 = 空白", () => {
    const img = new Uint8ClampedArray(W * H * 4), ofTexel = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = 4 * (y * W + x), k = x < 30 ? 1 : x < 60 ? 2 : 0; ofTexel[y * W + x] = k; if (k) img.set(k === 1 ? [200, 40, 10, 255] : [10, 60, 220, 128], o); }
    const r = rng(43), pts = [], ofRow = [];
    for (let i = 0; i < 400; i++) { const k = 1 + (i & 1); pts.push([(k === 1 ? -3 : 28) + r() * 34, r() * (H + 6) - 3]); ofRow.push(k); }
    pts.push([10.2, 10.2]); ofRow.push(7);
    for (const filter of ["bicubic", "spline"]) {
      const { wp, ids, read, done } = mk([img]);
      warp(wp, table(pts, { ofTexel, ofRow: Uint8Array.from(ofRow) }), filter);
      const got = read(ids[0]);
      ofRow.forEach((k, i) => { const x = i % W, y = Math.floor(i / W), g = px(got, x, y), want = k === 1 ? [200, 40, 10, 255] : k === 2 ? [10, 60, 220, 128] : [0, 0, 0, 0]; assert(g.every((v, c) => Math.abs(v - want[c]) <= (filter === "spline" ? 1 : 0)), `${filter} 行 ${i}（块 ${k}，${pts[i]}）：${g}`); });
      done();
    }
  });
});
