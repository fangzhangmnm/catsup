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
//   · 两种方式下，源坐标正好在一个可读 texel 的中心 = 逐字节抄那个 texel（alpha 是 0 的 texel 的 rgb 也原样）。
//
// 哪些 texel 可读：画布外面的一律不可读。表里可以再交一张分区（regions）：画布上每个 texel 一个区号、表里每一行一个区号，
//   一行只读区号和它一样的 texel。没交分区 = 画布里面的都可读。
//   （用途：一块画和另一块画挨着的时候，混合不越过边界。区怎么分是调的人的事，这里只比号。）
//
// 不做的：选区、浮层（floatLayer）、锁透明度都不看——这是几何搬运，和调整画布大小同一类；浮层开着时先落定再调。

import type { PaintingWorkpiece } from "../workpiece/painting-workpiece.ts";
import type { LayerPixels } from "../tiles/tile-layer.ts";
import { TILE_SIZE, tilesAcross, tilesDown } from "../../common/tile-geometry.ts";

/** 取样方式（名字照 glTF 的 filter mode）。 */
export type WarpFilter = "nearest" | "linear";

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

export interface WarpResult {
  /** 像素真的变了的图层有几个（一个都没变 = 这一步什么也没记）。 */
  readonly changedLayers: number;
}

const TILE_TEXELS = TILE_SIZE * TILE_SIZE;
const TILE_BYTES = TILE_TEXELS * 4;

/** 照表搬 texel。调之前先开令牌；树模式的画才行（内建图层树）。表、filter 的样子不对 = 抛，这时一个字节都还没写。 */
export function warpByTable(wp: PaintingWorkpiece, table: WarpTable, filter: WarpFilter): WarpResult {
  if (filter !== "nearest" && filter !== "linear") throw new Error(`warpByTable: filter must be "nearest" or "linear" (got ${String(filter)})`);
  const tree = wp.layerTree;
  if (!tree) throw new Error("warpByTable: needs a tree-mode workpiece (built-in layer tree)");
  if (!wp.tokenOpen) throw new Error("warpByTable: no open write token (call wp.begin() first; one token = one undo step)");

  // 图层：树上的每一叶，各自的像素实例（同一个实例只做一次）。
  const layers: LayerPixels[] = [];
  tree.eachLeaf((leaf) => {
    const lp = wp.layerTiles.tilesetPixels(leaf.pixelsRef);
    if (lp && !layers.includes(lp)) layers.push(lp);
  });
  if (layers.length === 0) return { changedLayers: 0 };
  const W = layers[0].docW, H = layers[0].docH;
  for (const lp of layers) if (lp.docW !== W || lp.docH !== H) throw new Error("warpByTable: layers disagree on the canvas size");

  const { dst, src, regions } = table;
  const n = dst.length;
  if (src.length !== n * 2) throw new Error(`warpByTable: src must hold 2 numbers per row (rows=${n}, src.length=${src.length})`);
  const regTexel = regions ? regions.ofTexel : null, regRow = regions ? regions.ofRow : null;
  if (regions) {
    if (regions.ofTexel.length !== W * H) throw new Error(`warpByTable: regions.ofTexel must have one number per canvas texel (${W}×${H}=${W * H}, got ${regions.ofTexel.length})`);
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
  let changedLayers = 0;
  const out = new Uint8ClampedArray(n * 4);
  // 一个图层的 tile 视图（做之前的样子）：undefined = 还没取，null = 这一格是空的。
  const views: (Uint8ClampedArray | null | undefined)[] = new Array(tileN);

  for (const lp of layers) {
    if (lp.isEmpty()) continue;   // 空图层：读到的全是空白，目的也全是空白
    views.fill(undefined);
    const viewOf = (t: number): Uint8ClampedArray | null => {
      let v = views[t];
      if (v === undefined) { v = lp.getTile(t % across, (t / across) | 0); views[t] = v; }
      return v;
    };
    /** 把 texel (x, y) 的四个字节抄到 out[o..]（空的格 = 0）。调的人保证 (x, y) 在画布里。 */
    const copyTexel = (x: number, y: number, o: number): void => {
      const v = viewOf(((y / TILE_SIZE) | 0) * across + ((x / TILE_SIZE) | 0));
      if (!v) { out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0; return; }
      const p = ((y % TILE_SIZE) * TILE_SIZE + (x % TILE_SIZE)) * 4;
      out[o] = v[p]; out[o + 1] = v[p + 1]; out[o + 2] = v[p + 2]; out[o + 3] = v[p + 3];
    };

    // ① 读：每一行在这个图层做之前的样子上取样，结果先放 out。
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
          if (yy < 0 || yy >= H) continue;
          for (let i = 0; i < 2; i++) {
            const w = (i ? tx : 1 - tx) * wy;
            if (w === 0) continue;
            const xx = ix + i;
            if (xx < 0 || xx >= W) continue;
            if (regTexel && regTexel[yy * W + xx] !== reg) continue;
            taps++; lastX = xx; lastY = yy; wsum += w;
            const v = viewOf(((yy / TILE_SIZE) | 0) * across + ((xx / TILE_SIZE) | 0));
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
        if (nx >= 0 && nx < W && ny >= 0 && ny < H && (!regTexel || regTexel[ny * W + nx] === reg)) { copyTexel(nx, ny, o); continue; }
        let best = Infinity, bx = 0, by = 0;
        for (let j = 0; j < 2; j++) {
          const yy = iy + j;
          if (yy < 0 || yy >= H) continue;
          for (let i = 0; i < 2; i++) {
            const xx = ix + i;
            if (xx < 0 || xx >= W) continue;
            if (regTexel && regTexel[yy * W + xx] !== reg) continue;
            const dx = xx + 0.5 - sx, dy = yy + 0.5 - sy, d2 = dx * dx + dy * dy;
            if (d2 < best) { best = d2; bx = xx; by = yy; }
          }
        }
        if (best === Infinity) out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0;
        else copyTexel(bx, by, o);
      }
    }

    // ② 写：照目的 tile 一格一格换；和原来一样的格不换（不进撤销的账）。
    let changed = false;
    for (let t = 0; t < tileN; t++) {
      const k0 = tileStart[t], k1 = tileStart[t + 1];
      if (k0 === k1) continue;
      const old = viewOf(t);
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
    if (changed) changedLayers++;
  }
  return { changedLayers };
}
