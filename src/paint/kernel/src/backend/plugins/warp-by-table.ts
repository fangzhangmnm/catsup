// warp-by-table —— 照一张「目的 texel → 源坐标」的表搬 texel（内核的动词；照插件的标准写）。
// created 2026-12-12 by Claude Fable 5.2（总账 #105；便条 ai-docs/inbox/20261212-from-catsup-warp-by-table.md；user 12-12 批）
//
// 插件的标准（家族根 CLAUDE.md「画画内核是画画和三维共用的」第 3 条）：画画自己现在还没有用它的地方，所以它自己一个文件，
//   内核和画画的别的文件都不 import 它（守卫 = test/kernel-boundary.test.mjs 的 plugins 那一条，名单 = test/kernel-tests.json "plugins"）。
//   它只经内核已有的公开接口干活（PaintingWorkpiece 的树、LayerTiles 的注册表、LayerPixels 的 tile 读写），已有的文件一行没改。
//   画画自己开始用它的那一天（液化、网格变形是同一个底，总账 #25），把它从 plugins 名单里拿掉。
//
// 做什么：画里的每个图层（树上的每一叶；内核现在没有单独的图层蒙版，剪贴蒙版图层本身就是一叶）各做一遍——
//   表里的每一行 = 一个目的 texel + 一个源坐标；目的 texel 的新值 = 这个图层**做之前**在源坐标上取样的结果。
//   只写表里列的目的 texel，别的一个不动。读的全是做之前的样子，所以源和目的可以重叠。
//   调的人先开令牌（wp.begin），这里只写；一个令牌 = 一步撤销（写时扣押照常记账，只记真变了的 tile）。
//
// 坐标：连续坐标，texel (i, j) 盖着 [i, i+1) × [j, j+1)，中心 = (i + 0.5, j + 0.5)；(0, 0) = 画布左上角。
//   源坐标的 x 或 y 是 NaN = 这个目的 texel 清成空白（透明）。
//
// 取样（filter 必须给，没有默认）：
//   · "nearest"：源坐标落在哪个 texel 里就抄哪个 texel 的四个字节。那个 texel 不可读时，在围着源坐标的 2×2 个 texel 里
//     抄中心离源坐标最近的那个可读的（一样近：行在前、列在前的先）；一个可读的都没有 = 空白。
//   · "linear"：围着源坐标的 2×2 个 texel 照双线性的权重混（按 alpha 加权，同 algorithms/resample-bytes.ts 的口径）；
//     不可读的 texel 不参加混合，权重在可读的里面重新归一；只剩一个参加 = 抄它的四个字节；一个都没有 = 空白。
//   · "bicubic"、"spline"（added 2026-12-17 by Claude Opus 5.5，三维绘制第 89 刀，user 12-17 批；只在 catsup-version 分支）：双三次、预滤波三次 B 样条。
//     算式不在这里：bicubicSamplePremult（algorithms/resample-bytes.ts）、prefilterToSplinePlane + sampleSplinePremult（algorithms/bspline.ts），和液化、自由变换同一份。
//     它们只认一整块长方形，所以这里先把一个区号的 texel 连同一圈边距取成一块，不可读的填成离它最近的可读 texel（defringeAlphaZero 的填法，颜色和 alpha 各一次），
//     再交给它们——块的边上不掺进空白，也不掺进别的块。源坐标超出画布 = 照画布边上算。这个区号一个可读的 texel 都没有 = 空白。
//   · 哪一种方式下，源坐标正好在一个可读 texel 的中心 = 逐字节抄那个 texel（alpha 是 0 的 texel 的 rgb 也原样）。
//
// 哪些 texel 可读：画布外面的一律不可读。表里可以再交一张分区（regions）：画布上每个 texel 一个区号、表里每一行一个区号，
//   一行只读区号和它一样的 texel。没交分区 = 画布里面的都可读。
//   （用途：一块画和另一块画挨着的时候，混合不越过边界。区怎么分是调的人的事，这里只比号。）
//
// 源是另一份画（source，可以省；added 2026-12-13 by Claude Fable 5.2，三维绘制第 27 刀，user 12-13 批）：
//   给了 source = 读的是 source.painting，写的是 wp；哪一层读哪一层照 source.layers 这张配对表（源的叶 id → 目的的叶 id）。
//   · 只写配对表里列的目的图层，别的图层一个 texel 不动（表里列的目的 texel 也不动）。配对表是空的 = 什么都不做。
//   · 一个目的图层只许出现一次（抛）；一个源图层可以配给几个目的图层。叶 id 找不到 = 抛。
//   · 目的图层要新建 = 调的人在同一个令牌里先用图层树现成的动词（layerTree.addLayer / addLayerTop）建好，把新叶的 id 写进配对表；
//     这里不建图层、不改图层的属性（名字、混合模式、不透明度都不看）。
//   · 目的 texel 的新值 = 源图层在源坐标上取样的结果，**换掉**目的图层原来的值（不是叠上去）。
//   · 源坐标、分区的 ofTexel 都照**源那一份画**的画布（两份画的画布大小可以不一样）；dst 照 wp 的画布。
//   · 整数位移（源坐标正好在源 texel 的中心）= 逐字节等于源那个 texel，和同一份画里一样。
//   · source.painting 可以就是 wp（同一份画里从一层搬到另一层）：这时所有图层先读完、再写。
//   · 源那一份画只读，不用开它的令牌。
//
// 不做的：选区、浮层（floatLayer）、锁透明度都不看——这是几何搬运，和调整画布大小同一类；浮层开着时先落定再调。

import type { PaintingWorkpiece } from "../workpiece/painting-workpiece.ts";
import type { LayerPixels } from "../tiles/tile-layer.ts";
import { bicubicSamplePremult } from "../algorithms/resample-bytes.ts";
import { BSPLINE_PAD, prefilterToSplinePlane, sampleSplinePremult } from "../algorithms/bspline.ts";
import { defringeAlphaZero } from "../algorithms/defringe.ts";
import { TILE_SIZE, tilesAcross, tilesDown } from "../../common/tile-geometry.ts";

/** 取样方式（前两个的名字照 glTF 的 filter mode，后两个照自由变换的采样方式）。 */
export type WarpFilter = "nearest" | "linear" | "bicubic" | "spline";

/** 整数的数组（区号、texel 序号用）。 */
export type WarpIntArray = Int32Array | Uint32Array | Uint16Array | Uint8Array;

/** 读的分区：一行只读区号和它一样的 texel。 */
export interface WarpRegions {
  /** 画布上每个 texel 的区号，照行排（序号 = y × 画布宽 + x），长度 = 画布宽 × 画布高。 */
  readonly ofTexel: WarpIntArray;
  /** 表里每一行的区号，长度 = 行数。 */
  readonly ofRow: WarpIntArray;
}

/** 「目的 texel → 源坐标」的表。行数 = dst.length。 */
export interface WarpTable {
  /** 每一行的目的 texel：画布上的序号 y × 画布宽 + x。不许重复、不许在画布外面（抛）。 */
  readonly dst: Int32Array | Uint32Array;
  /** 每一行的源坐标，两个数一行 (x, y)，长度 = 行数 × 2。连续坐标（texel 中心 = 整数 + 0.5）；x 或 y 是 NaN = 清成空白。 */
  readonly src: Float32Array | Float64Array;
  /** 读的分区。没给 = 画布里面的 texel 都可读。 */
  readonly regions?: WarpRegions;
}

/** 图层配对表的一行：源那一份画的叶 id → 目的这一份画的叶 id。 */
export interface WarpLayerPair {
  readonly from: number;
  readonly to: number;
}

/** 源是另一份画（也可以就是目的这一份）。 */
export interface WarpSource {
  /** 读的那一份画（树模式）。只读。 */
  readonly painting: PaintingWorkpiece;
  /** 哪一层读哪一层。只写这里列的目的图层。 */
  readonly layers: readonly WarpLayerPair[];
}

export interface WarpResult {
  /** 像素真的变了的图层有几个（一个都没变 = 这一步什么也没记）。 */
  readonly changedLayers: number;
}

/** 在一块长方形上取样的方式：margin = 源坐标四周要多取几个 texel；open = 拿一块（straight RGBA），交回「在 (x, y) 取样、写四个字节」（x、y 的整数在 texel 中心）。 */
interface PatchFilter { readonly margin: number; open(bytes: Uint8ClampedArray, w: number, h: number): (x: number, y: number, out: Uint8ClampedArray, o: number) => void }
const PATCH_FILTERS: Readonly<Partial<Record<WarpFilter, PatchFilter>>> = {
  bicubic: { margin: 3, open: (bytes, w, h) => (x, y, out, o) => bicubicSamplePremult(bytes, w, h, x, y, out, o) },
  // 样条的预滤波会从块的边往里传，传过 BSPLINE_PAD 个 texel 就看不见了
  spline: { margin: 3 + BSPLINE_PAD, open: (bytes, w, h) => { const plane = prefilterToSplinePlane(bytes, w, h); return (x, y, out, o) => sampleSplinePremult(plane, x, y, out, o); } },
};
/** 一个区号要取的一块：源的画布上的矩形（可以伸到画布外面）、里面哪些 texel 可读、哪几行读它。 */
interface Patch { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly readable: Uint8Array; readonly rows: readonly number[] }

const TILE_TEXELS = TILE_SIZE * TILE_SIZE;
const TILE_BYTES = TILE_TEXELS * 4;

/** 照表搬 texel。调之前先开令牌；树模式的画才行（内建图层树）。表、filter、配对表的样子不对 = 抛，这时一个字节都还没写。
 *  source 没给 = 每个图层读自己；给了 = 读 source.painting，照 source.layers 配对（见文件头）。 */
export function warpByTable(wp: PaintingWorkpiece, table: WarpTable, filter: WarpFilter, source?: WarpSource): WarpResult {
  const patchFilter = PATCH_FILTERS[filter];
  if (filter !== "nearest" && filter !== "linear" && !patchFilter) throw new Error(`warpByTable: filter must be "nearest", "linear", "bicubic" or "spline" (got ${String(filter)})`);
  const tree = wp.layerTree;
  if (!tree) throw new Error("warpByTable: needs a tree-mode workpiece (built-in layer tree)");
  if (!wp.tokenOpen) throw new Error("warpByTable: no open write token (call wp.begin() first; one token = one undo step)");

  // 活：一对（读哪个像素实例、写哪个像素实例）。
  const jobs: { from: LayerPixels; to: LayerPixels }[] = [];
  if (source) {
    const srcTree = source.painting.layerTree;
    if (!srcTree) throw new Error("warpByTable: source.painting needs to be a tree-mode workpiece (built-in layer tree)");
    for (const pair of source.layers) {
      const a = srcTree.leafById(pair.from), b = tree.leafById(pair.to);
      if (!a) throw new Error(`warpByTable: source.layers: no leaf with id ${pair.from} in the source painting`);
      if (!b) throw new Error(`warpByTable: source.layers: no leaf with id ${pair.to} in the destination painting`);
      const from = source.painting.layerTiles.tilesetPixels(a.pixelsRef), to = wp.layerTiles.tilesetPixels(b.pixelsRef);
      if (!from || !to) throw new Error(`warpByTable: source.layers: leaf ${!from ? pair.from : pair.to} has no pixels`);
      if (jobs.some((j) => j.to === to)) throw new Error(`warpByTable: source.layers: destination leaf ${pair.to} is listed twice`);
      jobs.push({ from, to });
    }
  } else {
    // 树上的每一叶，各自的像素实例（同一个实例只做一次），读自己、写自己。
    tree.eachLeaf((leaf) => {
      const lp = wp.layerTiles.tilesetPixels(leaf.pixelsRef);
      if (lp && !jobs.some((j) => j.to === lp)) jobs.push({ from: lp, to: lp });
    });
  }
  if (jobs.length === 0) return { changedLayers: 0 };
  const W = jobs[0].to.docW, H = jobs[0].to.docH;         // 目的的画布
  const SW = jobs[0].from.docW, SH = jobs[0].from.docH;   // 源的画布
  for (const j of jobs) {
    if (j.to.docW !== W || j.to.docH !== H) throw new Error("warpByTable: layers disagree on the canvas size");
    if (j.from.docW !== SW || j.from.docH !== SH) throw new Error("warpByTable: source layers disagree on the canvas size");
  }

  const { dst, src, regions } = table;
  const n = dst.length;
  if (src.length !== n * 2) throw new Error(`warpByTable: src must hold 2 numbers per row (rows=${n}, src.length=${src.length})`);
  const regTexel = regions ? regions.ofTexel : null, regRow = regions ? regions.ofRow : null;
  if (regions) {
    if (regions.ofTexel.length !== SW * SH) throw new Error(`warpByTable: regions.ofTexel must have one number per ${source ? "source " : ""}canvas texel (${SW}×${SH}=${SW * SH}, got ${regions.ofTexel.length})`);
    if (regions.ofRow.length !== n) throw new Error(`warpByTable: regions.ofRow must have one number per row (rows=${n}, got ${regions.ofRow.length})`);
  }
  if (n === 0) return { changedLayers: 0 };

  // 行照目的 tile 分组（计数排序）：order = 行号，同一个 tile 的挨在一起；tileStart[t] .. tileStart[t+1] = tile t 的那一段。
  const across = tilesAcross(W), down = tilesDown(H), tileN = across * down;
  const tileStart = new Uint32Array(tileN + 1);
  const total = W * H;
  for (let r = 0; r < n; r++) {
    const d = dst[r];
    if (!(d >= 0 && d < total)) throw new Error(`warpByTable: row ${r}: destination texel ${d} is outside the canvas (${W}×${H})`);
    const x = d % W, y = (d - x) / W;
    tileStart[((y / TILE_SIZE) | 0) * across + ((x / TILE_SIZE) | 0) + 1]++;
  }
  for (let t = 0; t < tileN; t++) tileStart[t + 1] += tileStart[t];
  const order = new Uint32Array(n);
  {
    const fill = tileStart.slice(0, tileN);
    for (let r = 0; r < n; r++) {
      const d = dst[r], x = d % W, y = (d - x) / W;
      order[fill[((y / TILE_SIZE) | 0) * across + ((x / TILE_SIZE) | 0)]++] = r;
    }
  }
  // 每一行在自己那个 tile 里的位置（行 × 256 + 列）；顺手查重复的目的 texel。
  const inTile = new Uint16Array(n);
  {
    const stamp = new Int32Array(TILE_TEXELS).fill(-1);
    for (let t = 0; t < tileN; t++) {
      for (let k = tileStart[t]; k < tileStart[t + 1]; k++) {
        const r = order[k], d = dst[r], x = d % W, y = (d - x) / W;
        const p = (y % TILE_SIZE) * TILE_SIZE + (x % TILE_SIZE);
        if (stamp[p] === t) throw new Error(`warpByTable: destination texel (${x}, ${y}) is listed twice (second time at row ${r})`);
        stamp[p] = t;
        inTile[r] = p;
      }
    }
  }

  const linear = filter === "linear";
  const clampX = (v: number): number => Math.max(0, Math.min(SW, v)), clampY = (v: number): number => Math.max(0, Math.min(SH, v));
  /** 照区号分好的块（bicubic、spline 用；几个图层共用）。 */
  const patches: readonly Patch[] = patchFilter ? patchesOf(patchFilter.margin) : [];
  function patchesOf(margin: number): Patch[] {
    const rowsOf = new Map<number, number[]>();
    for (let r = 0; r < n; r++) {
      if (src[r * 2] !== src[r * 2] || src[r * 2 + 1] !== src[r * 2 + 1]) continue;
      const reg = regRow ? regRow[r] : 0, rows = rowsOf.get(reg);
      if (rows) rows.push(r); else rowsOf.set(reg, [r]);
    }
    return [...rowsOf].map(([reg, rows]) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const r of rows) { const sx = clampX(src[r * 2]), sy = clampY(src[r * 2 + 1]); if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy; }
      const x = Math.floor(x0) - margin, y = Math.floor(y0) - margin, w = Math.ceil(x1) + margin - x, h = Math.ceil(y1) + margin - y, readable = new Uint8Array(w * h);
      for (let j = Math.max(0, -y); j < h && y + j < SH; j++) for (let i = Math.max(0, -x); i < w && x + i < SW; i++) if (!regTexel || regTexel[(y + j) * SW + x + i] === reg) readable[j * w + i] = 1;
      return { x, y, w, h, readable, rows };
    });
  }
  /** 一块的像素：可读的照抄，不可读的 = 离它最近的可读 texel 的颜色和 alpha。一个可读的都没有 = null。 */
  const patchBytes = (lp: LayerPixels, p: Patch): Uint8ClampedArray | null => {
    if (!p.readable.includes(1)) return null;
    const color = lp.getRegion(p.x, p.y, p.w, p.h), alpha = new Uint8ClampedArray(color.length);
    for (let i = 0, o = 0; i < p.readable.length; i++, o += 4) { alpha[o] = color[o + 3]; alpha[o + 3] = color[o + 3] = p.readable[i] ? 255 : 0; }
    defringeAlphaZero(color, p.w, p.h); defringeAlphaZero(alpha, p.w, p.h);   // 借它的填法：第四个字节在这里是「可读」，不是 alpha
    for (let o = 0; o < color.length; o += 4) color[o + 3] = alpha[o];
    return color;
  };
  const sAcross = tilesAcross(SW), sTileN = sAcross * tilesDown(SH);
  // 源一个图层的 tile 视图（做之前的样子）：undefined = 还没取，null = 这一格是空的。
  const views: (Uint8ClampedArray | null | undefined)[] = new Array(sTileN);

  /** ① 读：每一行在 lp（源的一个图层）上取样，结果放 out（每行四个字节）。 */
  const sample = (lp: LayerPixels, out: Uint8ClampedArray): void => {
    if (lp.isEmpty()) { out.fill(0); return; }   // 空图层：读到的全是空白
    views.fill(undefined);
    const viewOf = (t: number): Uint8ClampedArray | null => {
      let v = views[t];
      if (v === undefined) { v = lp.getTile(t % sAcross, (t / sAcross) | 0); views[t] = v; }
      return v;
    };
    /** 把源的 texel (x, y) 的四个字节抄到 out[o..]（空的格 = 0）。调的人保证 (x, y) 在源的画布里。 */
    const copyTexel = (x: number, y: number, o: number): void => {
      const v = viewOf(((y / TILE_SIZE) | 0) * sAcross + ((x / TILE_SIZE) | 0));
      if (!v) { out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0; return; }
      const p = ((y % TILE_SIZE) * TILE_SIZE + (x % TILE_SIZE)) * 4;
      out[o] = v[p]; out[o + 1] = v[p + 1]; out[o + 2] = v[p + 2]; out[o + 3] = v[p + 3];
    };

    if (patchFilter) {
      out.fill(0);   // NaN 的行、没有可读 texel 的区号 = 空白
      for (const p of patches) {
        const bytes = patchBytes(lp, p);
        if (!bytes) continue;
        const at = patchFilter.open(bytes, p.w, p.h);
        for (const r of p.rows) {
          const sx = src[r * 2], sy = src[r * 2 + 1], x = Math.floor(sx), y = Math.floor(sy);
          if (sx === x + 0.5 && sy === y + 0.5 && x >= 0 && x < SW && y >= 0 && y < SH && p.readable[(y - p.y) * p.w + x - p.x]) copyTexel(x, y, r * 4);   // 正好在中心 = 逐字节抄
          else at(clampX(sx) - 0.5 - p.x, clampY(sy) - 0.5 - p.y, out, r * 4);
        }
      }
      return;
    }
    for (let r = 0; r < n; r++) {
      const o = r * 4;
      const sx = src[r * 2], sy = src[r * 2 + 1];
      if (sx !== sx || sy !== sy) { out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0; continue; }   // NaN = 清成空白
      const reg = regRow ? regRow[r] : 0;
      const fx = sx - 0.5, fy = sy - 0.5;
      const ix = Math.floor(fx), iy = Math.floor(fy);   // 围着源坐标的 2×2：列 ix、ix+1，行 iy、iy+1
      const tx = fx - ix, ty = fy - iy;
      if (linear) {
        let cr = 0, cg = 0, cb = 0, ca = 0, wsum = 0, taps = 0, lastX = 0, lastY = 0;
        for (let j = 0; j < 2; j++) {
          const wy = j ? ty : 1 - ty;
          if (wy === 0) continue;
          const yy = iy + j;
          if (yy < 0 || yy >= SH) continue;
          for (let i = 0; i < 2; i++) {
            const w = (i ? tx : 1 - tx) * wy;
            if (w === 0) continue;
            const xx = ix + i;
            if (xx < 0 || xx >= SW) continue;
            if (regTexel && regTexel[yy * SW + xx] !== reg) continue;
            taps++; lastX = xx; lastY = yy; wsum += w;
            const v = viewOf(((yy / TILE_SIZE) | 0) * sAcross + ((xx / TILE_SIZE) | 0));
            if (!v) continue;
            const p = ((yy % TILE_SIZE) * TILE_SIZE + (xx % TILE_SIZE)) * 4, a = v[p + 3] * w;
            cr += v[p] * a; cg += v[p + 1] * a; cb += v[p + 2] * a; ca += a;
          }
        }
        if (taps === 1) copyTexel(lastX, lastY, o);   // 只有一个参加（含正好在中心）= 逐字节抄
        else if (taps === 0 || ca < 1e-4) out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0;
        else { out[o] = Math.round(cr / ca); out[o + 1] = Math.round(cg / ca); out[o + 2] = Math.round(cb / ca); out[o + 3] = Math.round(ca / wsum); }
      } else {
        const nx = Math.floor(sx), ny = Math.floor(sy);
        if (nx >= 0 && nx < SW && ny >= 0 && ny < SH && (!regTexel || regTexel[ny * SW + nx] === reg)) { copyTexel(nx, ny, o); continue; }
        let best = Infinity, bx = 0, by = 0;
        for (let j = 0; j < 2; j++) {
          const yy = iy + j;
          if (yy < 0 || yy >= SH) continue;
          for (let i = 0; i < 2; i++) {
            const xx = ix + i;
            if (xx < 0 || xx >= SW) continue;
            if (regTexel && regTexel[yy * SW + xx] !== reg) continue;
            const dx = xx + 0.5 - sx, dy = yy + 0.5 - sy, d2 = dx * dx + dy * dy;
            if (d2 < best) { best = d2; bx = xx; by = yy; }
          }
        }
        if (best === Infinity) out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0;
        else copyTexel(bx, by, o);
      }
    }
  };

  /** ② 写：照目的 tile 一格一格换；和原来一样的格不换（不进撤销的账）。交回这个图层变没变。 */
  const write = (lp: LayerPixels, out: Uint8ClampedArray): boolean => {
    let changed = false;
    for (let t = 0; t < tileN; t++) {
      const k0 = tileStart[t], k1 = tileStart[t + 1];
      if (k0 === k1) continue;
      const old = lp.getTile(t % across, (t / across) | 0);
      let buf: Uint8ClampedArray | null = null;
      for (let k = k0; k < k1; k++) {
        const r = order[k], o = r * 4, p = inTile[r] * 4;
        const r0 = out[o], g0 = out[o + 1], b0 = out[o + 2], a0 = out[o + 3];
        if (!buf) {
          if (old ? (old[p] === r0 && old[p + 1] === g0 && old[p + 2] === b0 && old[p + 3] === a0) : ((r0 | g0 | b0 | a0) === 0)) continue;
          buf = new Uint8ClampedArray(TILE_BYTES);
          if (old) buf.set(old);
        }
        buf[p] = r0; buf[p + 1] = g0; buf[p + 2] = b0; buf[p + 3] = a0;
      }
      if (buf) { lp.putTile(t % across, (t / across) | 0, buf); changed = true; }
    }
    return changed;
  };

  let changedLayers = 0;
  if (source && source.painting === wp) {
    // 同一份画里从一层搬到另一层：一个图层可能既被读又被写，所以全部读完再写。
    const outs = jobs.map((j) => { const out = new Uint8ClampedArray(n * 4); sample(j.from, out); return out; });
    jobs.forEach((j, i) => { if (write(j.to, outs[i])) changedLayers++; });
  } else {
    const out = new Uint8ClampedArray(n * 4);
    for (const j of jobs) {
      if (j.from.isEmpty() && j.to.isEmpty()) continue;   // 读到的全是空白，目的也全是空白
      sample(j.from, out);
      if (write(j.to, out)) changedLayers++;
    }
  }
  return { changedLayers };
}
