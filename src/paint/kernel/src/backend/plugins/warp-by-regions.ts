// warp-by-regions —— 照区号图搬 texel：一张图里每个区照自己的变换搬，重采样时只读自己那一区（照插件的标准写）。
// created 2026-12-17 by Claude Opus 5.5（三维绘制返工工单第 16 刀，34.17；user 12-17 定了方向；只在 catsup-version 分支）。
// 替掉 warp-by-table.ts（每个 texel 一行的表，2026-12-12 起）：同一块里每个 texel 写的都是同一个变换，一行一行列出来是重复的。
//
// 插件的标准（家族根 CLAUDE.md「画画内核是画画和三维共用的」第 3 条）：画画自己现在还没有用它的地方，src/ 下面别的文件不 import 它
//   （守卫 = test/kernel-boundary.test.mjs，名单 = test/kernel-tests.json "plugins"）。画画自己开始用它的那一天（液化、网格变形，总账 #25），从名单里拿掉。
//
// 做什么：每个图层（树上的每一叶）各做一遍——目的的区号图里，区号是 k 的 texel 照第 k 行办：
//   keep   —— 不动。
//   clear  —— 清成空白（透明）。
//   shift  —— 整格平移 (dx, dy)：新值 = 做之前 (x − dx, y − dy) 那个 texel 的四个字节，逐字节；不看源的区号图；那一格在画布外面 = 空白。
//   affine —— 新值 = 做之前在 (a·X + b·Y + c, d·X + e·Y + f) 上取样，(X, Y) = 这个 texel 的中心；只读区号是 read 的 texel（read = −1：画布里面都可读）。
// 怎么走：一行里连着同一个区号的一段一起办。清、整格平移 = 照源的图块切开整段抄；源的那个图块没有像素、目的的图块也没有 = 这一段跳过（三维绘制返工工单第 22 刀，2026-12-17；结果和一格一格抄逐字节一样）。
//   仿射照旧一格一格取样；一个区在源里碰到的图块全没有像素 = 按清办，不取样。
//   区号 < 0、没有矩形盖到的 texel 一个不动。读的全是做之前的样子，所以源和目的可以重叠。一次 = 一步撤销；和原来一样的图块不换、不记。
//
// 坐标：连续坐标，texel (i, j) 盖着 [i, i+1) × [j, j+1)，中心 = (i + 0.5, j + 0.5)；(0, 0) = 画布左上角。
//
// 取样（filter 必须给；只有 affine 用它）：
//   · "nearest"：落在哪个 texel 里抄哪个；那个不可读 = 在围着源坐标的 2×2 个里抄中心最近的那个可读的（一样近：行在前、列在前的先）。
//   · "linear"：围着源坐标的 2×2 个照双线性的权重混（按 alpha 加权）；不可读的不参加，权重在可读的里重新归一；只剩一个参加 = 逐字节抄它。
//     上面两种，2×2 里一个可读的都没有 = 抄这一区里离源坐标最近的那个 texel（一块的边上，texel 的中心可能在块外面，变换往外延，源坐标就落在块外面）。
//   · "bicubic"、"spline"：算式是 algorithms/resample-bytes.ts、algorithms/bspline.ts 的，和液化、自由变换同一份。它们只认一整块长方形，所以把一个区连同一圈边距取成一块，
//     不可读的填成离它最近的可读 texel（defringeAlphaZero 的填法，颜色和 alpha 各一次）——块的边上不掺进空白，也不掺进别的块。源坐标在这一区的外框外面 = 照外框的边上算。
//   · 哪一种，源坐标正好在一个可读 texel 的中心 = 逐字节抄它。这一区一个可读的 texel 都没有 = 空白。
//
// 源是另一份画（source，可以省）：读的是 source.root，写的是 root；图层照 source.layers 配：
//   { from, to } = 进现成的图层；{ from, create } = 在最上面新建一个再搬进去（同一步；现在的那个图层不换）。只写配对表里列的目的图层；新值换掉原来的，不是叠上去。
//   readable 照源的画布（两份的大小可以不一样）。源只读。
//
// 不看选区、浮层、锁定不透明度：这是几何搬运，和调整画布大小同一类；浮层开着时先落定再叫。
//
// 临时的内存：每个区号几个数；写的时候一个图块的缓冲；bicubic、spline 另加正在用的那几块（过了它最后一个目的图块就放掉）。没有一个 texel 一行的东西。

import type { WeebPaintBackend } from "../weebpaint-backend.ts";
import { LayerPixels, disposePixelsSnapshot } from "../tiles/tile-layer.ts";
import { bicubicSamplePremult } from "../algorithms/resample-bytes.ts";
import { BSPLINE_PAD, prefilterToSplinePlane, sampleSplinePremult } from "../algorithms/bspline.ts";
import { defringeAlphaZero } from "../algorithms/defringe.ts";
import { TILE_SIZE, tilesAcross, tilesDown } from "../../common/tile-geometry.ts";
import { checkRegionMap, regionAt, type RegionMap } from "../../common/region-map.ts";

/** 取样方式（前两个的名字照 glTF 的 filter mode，后两个照自由变换的采样方式）。 */
export const REGION_WARP_FILTERS = ["nearest", "linear", "bicubic", "spline"] as const;
export type RegionWarpFilter = (typeof REGION_WARP_FILTERS)[number];

/** 一行是哪一种（rows.kind 里的数）。 */
export const REGION_WARP_KIND = Object.freeze({ keep: 0, clear: 1, shift: 2, affine: 3 });

/** 每个区号一行：第 k 行管目的的区号图里区号是 k 的 texel。 */
export interface RegionWarpRows {
  readonly kind: Uint8Array;
  /** affine 读源的哪个区号；−1 = 画布里面都可读。别的种类不看。 */
  readonly read: Int32Array;
  /** 六个数一行：shift = dx, dy, 0, 0, 0, 0；affine = a, b, c, d, e, f。别的种类不看。 */
  readonly by: Float64Array;
}
/** 新建的图层的设置。 */
export interface RegionWarpNewLayer { readonly name: string; readonly mode: string; readonly opacity: number; readonly visible: boolean; readonly clippingMask: boolean; readonly lockAlpha: boolean }
export type RegionWarpLayer = { readonly from: number; readonly to: number } | { readonly from: number; readonly create: RegionWarpNewLayer };
export interface RegionWarp {
  /** 目的的区号图，照 root 的画布，矩形不许伸到画布外面。 */
  readonly to: RegionMap;
  readonly rows: RegionWarpRows;
  readonly filter: RegionWarpFilter;
  /** 源的区号图，照源的画布（伸到画布外面的不可读）；有 affine 的行 read ≥ 0 才要。 */
  readonly readable?: RegionMap;
  readonly source?: { readonly root: WeebPaintBackend; readonly layers: readonly RegionWarpLayer[] };
}
export type RegionWarpResult =
  /** changedLayers = 像素真的变了的图层有几个；rect = 要动的 texel 的外框（null = 一个都没有）。 */
  | { readonly ok: true; readonly changedLayers: number; readonly rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null }
  | { readonly ok: false; readonly msg: string };

interface PatchFilter { readonly margin: number; open(bytes: Uint8ClampedArray, w: number, h: number): (x: number, y: number, out: Uint8ClampedArray, o: number) => void }
const PATCH_FILTERS: Readonly<Partial<Record<RegionWarpFilter, PatchFilter>>> = {
  bicubic: { margin: 3, open: (bytes, w, h) => (x, y, out, o) => bicubicSamplePremult(bytes, w, h, x, y, out, o) },
  // 样条的预滤波会从块的边往里传，传过 BSPLINE_PAD 个 texel 就看不见了
  spline: { margin: 3 + BSPLINE_PAD, open: (bytes, w, h) => { const plane = prefilterToSplinePlane(bytes, w, h); return (x, y, out, o) => sampleSplinePremult(plane, x, y, out, o); } },
};
/** 外框 [x0, x1) × [y0, y1)。 */
interface Box { x0: number; y0: number; x1: number; y1: number }
const grow = (b: Box, x: number, y: number): void => { if (x < b.x0) b.x0 = x; if (x >= b.x1) b.x1 = x + 1; if (y < b.y0) b.y0 = y; if (y >= b.y1) b.y1 = y + 1; };
const emptyBox = (): Box => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });

/** 照区号图搬。样子不对 = 抛，这时一个字节都还没写；写到一半失败 = 整步退回，交 ok: false。 */
export function warpByRegions(root: WeebPaintBackend, warp: RegionWarp): RegionWarpResult {
  const C = "warpByRegions", { to, rows, filter, readable, source } = warp, { kind, read, by } = rows, n = kind.length, K = REGION_WARP_KIND;
  if (!(REGION_WARP_FILTERS as readonly string[]).includes(filter)) throw new Error(`${C}: filter is one of ${REGION_WARP_FILTERS.join(", ")} (got ${String(filter)})`);
  const from = source ? source.root : root;
  if (source && from === root) throw new Error(`${C}: source.root is the painting being written; leave source out`);
  if (from.wp2.tokenOpen) throw new Error(`${C}: the painting to read from is being written`);
  const W = root.view.width, H = root.view.height, SW = from.view.width, SH = from.view.height;
  checkRegionMap(to, `${C}: to`);
  for (const r of to.rects) if (r.x + r.w > W || r.y + r.h > H) throw new Error(`${C}: to reaches outside the canvas (${W} x ${H})`);
  if (readable) checkRegionMap(readable, `${C}: readable`);
  if (read.length !== n || by.length !== 6 * n) throw new Error(`${C}: rows hold one read and six numbers per region (${n} regions, got ${read.length} and ${by.length})`);
  /** 重采样要读的源的区号 → 它的外框（画布里面的）。 */
  const srcBox = new Map<number, Box>();
  for (let k = 0; k < n; k++) {
    if (kind[k] > K.affine) throw new Error(`${C}: region ${k}: there is no kind ${kind[k]}`);
    for (let i = 0; i < 6 && kind[k] >= K.shift; i++) if (!Number.isFinite(by[6 * k + i])) throw new Error(`${C}: region ${k}: by is not six finite numbers`);
    if (kind[k] === K.shift && !(Number.isInteger(by[6 * k]) && Number.isInteger(by[6 * k + 1]))) throw new Error(`${C}: region ${k}: a shift is two whole numbers`);
    if (kind[k] !== K.affine) continue;
    if (read[k] >= 0 && !readable) throw new Error(`${C}: region ${k} reads region ${read[k]}, but there is no readable map`);
    srcBox.set(read[k], read[k] < 0 ? { x0: 0, y0: 0, x1: SW, y1: SH } : emptyBox());
  }
  if (readable && srcBox.size) for (const r of readable.rects) for (let y = r.y, y1 = Math.min(SH, r.y + r.h); y < y1; y++) for (let x = r.x, x1 = Math.min(SW, r.x + r.w), p = r.offset + (y - r.y) * r.stride; x < x1; x++, p++) {
    const id = readable.ids[p];
    if (id >= 0) { const b = srcBox.get(id); if (b) grow(b, x, y); }
  }
  for (const [id, b] of srcBox) if (b.x0 > b.x1) srcBox.delete(id);   // 一个可读的 texel 都没有

  // 要动的 texel 的外框、哪几个目的图块要过、每个源的区最后一次用在哪个图块
  const patchFilter = PATCH_FILTERS[filter], across = tilesAcross(W), tileN = across * tilesDown(H), tileHit = new Uint8Array(tileN), lastTile = new Map<number, number>(), all = emptyBox();
  for (const r of to.rects) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x, p = r.offset + (y - r.y) * r.stride; x < r.x + r.w; x++, p++) {
    const id = to.ids[p];
    if (id < 0) continue;
    if (id >= n) throw new Error(`${C}: to: texel (${x}, ${y}) is in region ${id}, but there are ${n} rows`);
    if (kind[id] === K.keep) continue;
    const t = ((y / TILE_SIZE) | 0) * across + ((x / TILE_SIZE) | 0);
    tileHit[t] = 1; grow(all, x, y);
    if (patchFilter && kind[id] === K.affine) { const had = lastTile.get(read[id]); if (had === undefined || had < t) lastTile.set(read[id], t); }
  }
  if (all.x0 > all.x1) return { ok: true, changedLayers: 0, rect: null };
  const rect = { x: all.x0, y: all.y0, w: all.x1 - all.x0, h: all.y1 - all.y0 };

  // 图层的配对：抛的都在开写之前抛完
  const pixelsOf = (r: WeebPaintBackend, id: number, what: string): LayerPixels => {
    const leaf = r.wp2.layerTree!.leafById(id), lp = leaf ? r.wp2.layerTiles.tilesetPixels(leaf.pixelsRef) : null;
    if (!lp) throw new Error(`${C}: ${what} has no layer with id ${id}`);
    return lp;
  };
  const jobs: { readonly from: LayerPixels; readonly to: LayerPixels | RegionWarpNewLayer }[] = [];
  if (source) for (const pair of source.layers) {
    const a = pixelsOf(from, pair.from, "the source painting"), b = "to" in pair ? pixelsOf(root, pair.to, "the destination painting") : pair.create;
    if (jobs.some((j) => j.to === b)) throw new Error(`${C}: source.layers: a destination layer is listed twice`);
    jobs.push({ from: a, to: b });
  } else root.wp2.layerTree!.eachLeaf((leaf) => { const lp = root.wp2.layerTiles.tilesetPixels(leaf.pixelsRef); if (lp && !jobs.some((j) => j.to === lp)) jobs.push({ from: lp, to: lp }); });
  if (!jobs.length) return { ok: true, changedLayers: 0, rect: null };

  const inRegion = (x: number, y: number, id: number): boolean => x >= 0 && y >= 0 && x < SW && y < SH && (id < 0 || regionAt(readable!, x, y) === id);
  /** 一个区里中心离 (sx, sy) 最近的可读的 texel：从外框里最近的那一格起一圈一圈往外找。这一区有外框 = 一定找得到。 */
  let foundX = 0, foundY = 0;
  const findNearest = (id: number, b: Box, sx: number, sy: number): void => {
    const cx = Math.max(b.x0, Math.min(b.x1 - 1, Math.floor(sx))), cy = Math.max(b.y0, Math.min(b.y1 - 1, Math.floor(sy)));
    let best = Infinity;
    for (let k = 0; best === Infinity || (k - 0.5) * (k - 0.5) <= best; k++) {
      for (let y = Math.max(b.y0, cy - k), y1 = Math.min(b.y1 - 1, cy + k); y <= y1; y++) for (let x = cx - k, step = y === cy - k || y === cy + k || k === 0 ? 1 : 2 * k; x <= cx + k; x += step) {
        if (x < b.x0 || x >= b.x1 || !inRegion(x, y, id)) continue;
        const dx = x + 0.5 - sx, dy = y + 0.5 - sy, d = dx * dx + dy * dy;
        if (d < best) { best = d; foundX = x; foundY = y; }
      }
      if (k > b.x1 - b.x0 && k > b.y1 - b.y0) break;
    }
  };

  const sAcross = tilesAcross(SW), buf = new Uint8ClampedArray(4 * TILE_SIZE * TILE_SIZE), px = new Uint8ClampedArray(4);
  const warpLayer = (src: LayerPixels, dst: LayerPixels): boolean => {
    if (src.isEmpty() && dst.isEmpty()) return false;
    // 做之前的样子：图块的句柄共享，不拷像素
    const before = new LayerPixels(SW, SH), snap = src.snapshot();
    before.restore(snap); disposePixelsSnapshot(snap);
    const views = new Map<number, Uint8ClampedArray | null>();
    const viewAt = (x: number, y: number): Uint8ClampedArray | null => {
      const tx = (x / TILE_SIZE) | 0, ty = (y / TILE_SIZE) | 0, t = ty * sAcross + tx;
      let v = views.get(t);
      if (v === undefined) views.set(t, v = before.getTile(tx, ty));
      return v;
    };
    /** 抄一个 texel 到 px（调的人保证在源的画布里）。 */
    const copy = (x: number, y: number): void => {
      const v = viewAt(x, y);
      if (!v) { px[0] = px[1] = px[2] = px[3] = 0; return; }
      const p = 4 * ((y % TILE_SIZE) * TILE_SIZE + x % TILE_SIZE);
      px[0] = v[p]; px[1] = v[p + 1]; px[2] = v[p + 2]; px[3] = v[p + 3];
    };
    /** 2×2 取样（nearest、linear）。 */
    const sample = (id: number, b: Box, sx: number, sy: number): void => {
      const fx = sx - 0.5, fy = sy - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy;
      if (filter === "linear") {
        let cr = 0, cg = 0, cb = 0, ca = 0, sum = 0, taps = 0, lastX = 0, lastY = 0;
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
          const w = (i ? u : 1 - u) * (j ? v : 1 - v), x = ix + i, y = iy + j;
          if (w === 0 || !inRegion(x, y, id)) continue;
          taps++; lastX = x; lastY = y; sum += w;
          const t = viewAt(x, y);
          if (!t) continue;
          const p = 4 * ((y % TILE_SIZE) * TILE_SIZE + x % TILE_SIZE), a = t[p + 3] * w;
          cr += t[p] * a; cg += t[p + 1] * a; cb += t[p + 2] * a; ca += a;
        }
        if (taps === 1) { copy(lastX, lastY); return; }
        if (taps) { if (ca < 1e-4) px[0] = px[1] = px[2] = px[3] = 0; else { px[0] = Math.round(cr / ca); px[1] = Math.round(cg / ca); px[2] = Math.round(cb / ca); px[3] = Math.round(ca / sum); } return; }
      } else {
        const nx = Math.floor(sx), ny = Math.floor(sy);
        if (inRegion(nx, ny, id)) { copy(nx, ny); return; }
        let best = Infinity, bx = 0, by = 0;
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
          if (!inRegion(ix + i, iy + j, id)) continue;
          const dx = ix + i + 0.5 - sx, dy = iy + j + 0.5 - sy, d = dx * dx + dy * dy;
          if (d < best) { best = d; bx = ix + i; by = iy + j; }
        }
        if (best < Infinity) { copy(bx, by); return; }
      }
      findNearest(id, b, sx, sy);
      copy(foundX, foundY);
    };
    /** 一个区取成的一块（bicubic、spline）。 */
    const patches = new Map<number, (sx: number, sy: number) => void>();
    const openPatch = (id: number, b: Box): ((sx: number, sy: number) => void) => {
      const m = patchFilter!.margin, x0 = b.x0 - m, y0 = b.y0 - m, w = b.x1 - b.x0 + 2 * m, h = b.y1 - b.y0 + 2 * m;
      const color = before.getRegion(x0, y0, w, h), alpha = new Uint8ClampedArray(color.length);
      for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) { alpha[o] = color[o + 3]; alpha[o + 3] = color[o + 3] = inRegion(x0 + i, y0 + j, id) ? 255 : 0; }
      defringeAlphaZero(color, w, h); defringeAlphaZero(alpha, w, h);   // 借它的填法：第四个字节在这里是「可读」，不是 alpha
      for (let o = 0; o < color.length; o += 4) color[o + 3] = alpha[o];
      const at = patchFilter!.open(color, w, h);
      return (sx, sy) => {
        const x = Math.floor(sx), y = Math.floor(sy);
        if (sx === x + 0.5 && sy === y + 0.5 && inRegion(x, y, id)) copy(x, y);
        else at(Math.max(b.x0, Math.min(b.x1, sx)) - 0.5 - x0, Math.max(b.y0, Math.min(b.y1, sy)) - 0.5 - y0, px, 0);
      };
    };
    /** 一个区在源里的外框碰到的图块是不是全没有像素：是 = 取出来的一定是空白。 */
    const blanks = new Map<number, boolean>();
    const isBlank = (id: number, b: Box): boolean => {
      let blank = blanks.get(id);
      if (blank === undefined) {
        blank = true;
        for (let ty = (b.y0 / TILE_SIZE) | 0; blank && ty * TILE_SIZE < b.y1; ty++) for (let tx = (b.x0 / TILE_SIZE) | 0; blank && tx * TILE_SIZE < b.x1; tx++) if (before.getTile(tx, ty)) blank = false;
        blanks.set(id, blank);
      }
      return blank;
    };
    let changed = false;
    try {
      for (let t = 0; t < tileN; t++) {
        if (!tileHit[t]) continue;
        const tx = t % across, ty = (t / across) | 0, ox = tx * TILE_SIZE, oy = ty * TILE_SIZE, old = dst.getTile(tx, ty);
        let dirty = false;
        views.clear();
        /** 目的图块里从字节 o 起的 count 个 texel = v 里从字节 p 起的那一段（v = null：空白）。和原来一样 = 不写。 */
        const put = (o: number, count: number, v: Uint8ClampedArray | null, p: number): void => {
          const end = 4 * count;
          if (!dirty) {
            if (!old && !v) return;
            let i = 0;
            while (i < end && (old ? old[o + i] : 0) === (v ? v[p + i] : 0)) i++;
            if (i === end) return;
            dirty = true;
            if (old) buf.set(old); else buf.fill(0);
          }
          if (v) buf.set(v.subarray(p, p + end), o); else buf.fill(0, o, o + end);
        };
        for (const r of to.rects) for (let y = Math.max(oy, r.y), y1 = Math.min(oy + TILE_SIZE, r.y + r.h); y < y1; y++) for (let x = Math.max(ox, r.x), x1 = Math.min(ox + TILE_SIZE, r.x + r.w), p = r.offset + (y - r.y) * r.stride + x - r.x; x < x1;) {
          const id = to.ids[p], how = id < 0 ? K.keep : kind[id], k = 6 * id, start = x;
          do { x++; p++; } while (x < x1 && to.ids[p] === id);   // [start, x) 是同一个区
          if (how === K.keep) continue;
          const o = 4 * ((y - oy) * TILE_SIZE + start - ox);
          if (how === K.shift) {
            const dx = by[k], sy = y - by[k + 1], rowIn = sy >= 0 && sy < SH;
            for (let i = start; i < x;) {
              const sx = i - dx;
              // 这一截到哪为止：画布外面的到画布边，里面的到源的图块边
              const inside = rowIn && sx >= 0 && sx < SW, end = Math.min(x, !rowIn || sx >= SW ? x : sx < 0 ? dx : dx + Math.min(SW, (((sx / TILE_SIZE) | 0) + 1) * TILE_SIZE));
              put(o + 4 * (i - start), end - i, inside ? viewAt(sx, sy) : null, inside ? 4 * ((sy % TILE_SIZE) * TILE_SIZE + sx % TILE_SIZE) : 0);
              i = end;
            }
            continue;
          }
          const from = how === K.affine ? read[id] : 0, b = how === K.affine ? srcBox.get(from) : undefined;
          if (!b || isBlank(from, b)) { put(o, x - start, null, 0); continue; }
          let at = patchFilter ? patches.get(from) : undefined;
          if (patchFilter && !at) patches.set(from, at = openPatch(from, b));
          for (let i = start; i < x; i++) {
            const X = i + 0.5, Y = y + 0.5, sx = by[k] * X + by[k + 1] * Y + by[k + 2], sy = by[k + 3] * X + by[k + 4] * Y + by[k + 5];
            if (at) at(sx, sy); else sample(from, b, sx, sy);
            const q = o + 4 * (i - start);
            if (!dirty) put(q, 1, px, 0);
            else { buf[q] = px[0]; buf[q + 1] = px[1]; buf[q + 2] = px[2]; buf[q + 3] = px[3]; }
          }
        }
        if (dirty) { dst.putTile(tx, ty, buf); changed = true; }
        for (const id of patches.keys()) if (lastTile.get(id)! <= t) patches.delete(id);
      }
    } finally { before.dispose(); }
    return changed;
  };

  let changedLayers = 0;
  const tree = root.wp2.layerTree!, active = root.view.activeId;
  const done = root.history.withPoint("warp", {}, () => {
    for (const j of jobs) {
      let dst: LayerPixels;
      if (j.to instanceof LayerPixels) dst = j.to;
      else {
        const leaf = tree.addLayerTop(j.to.name);
        if (!leaf) throw new Error("this painting cannot hold another layer");
        for (const prop of ["mode", "opacity", "visible", "clippingMask", "lockAlpha"] as const) if (leaf[prop] !== j.to[prop]) tree.setLayerProp(leaf.id, prop, j.to[prop]);
        dst = root.wp2.layerTiles.tilesetPixels(leaf.pixelsRef)!;
      }
      if (warpLayer(j.from, dst)) changedLayers++;
    }
    if (active !== null && tree.view().activeId !== active) tree.setActive(active);   // 新建图层会换掉「现在的那个图层」：换回去
  });
  return done.ok ? { ok: true, changedLayers, rect } : { ok: false, msg: done.msg ?? "no reason given" };
}
