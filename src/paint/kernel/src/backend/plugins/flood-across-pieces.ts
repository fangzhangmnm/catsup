// flood-across-pieces —— 漫延，画布由几块拼成、块和块之间谁挨着谁由叫的人答（照插件的标准写）。
// created 2026-12-17 by Claude Opus 5.5（三维绘制工单第 72 刀；user 12-17「你可以开始做了」；只在 catsup-version 分支）。
//
// 插件的标准（家族根 CLAUDE.md「画画内核是画画和三维共用的」第 3 条）：画画自己现在还没有用它的地方，src/ 下面别的文件不 import 它
//   （守卫 = test/kernel-boundary.test.mjs，名单 = test/kernel-tests.json "plugins"）。画画自己可以拿它做跨画布边缘的无缝平铺漫延。
//
// 做什么：从一个 texel 出发，颜色和它差不过容差的 texel 连着一片，交回一张蒙版（0 / 1 的区号图，直接能递给 fill-by-regions）。只读，不写画的真相。
//   判颜色 = common/color-dist.ts，和 algorithms/magic-wand.ts 同一份。图层上没有像素的地方、画布外面 = 透明。
//   pieces 不给 = 整张画布是一块，结果和 floodRegionFrom 逐 texel 一样（有没有容隙都一样；守卫 = 本插件的测试）。
//   pieces 给了 = 一块里面照上下左右走；一个 texel 周围八格里有别的块（或者不属于任何块的）= 叫一次 next，由叫的人答它另外还挨着谁。
//     一步可以挨着好几个 texel。两头要答得一样：甲答乙，乙也得答甲。
//     过去时坐标的变换可以转、翻，也可以放大缩小（两块的 texel 不一样大）；往回换算一律用它的逆，不拿转置当逆。
//
// 容隙（gapPx > 0；0 = 关）：规矩照 magic-wand.ts 的 _gapFloodMask（离墙 ≥ r 的 E，E 往外 < r 的 O，O 里自由走、窄处只进不出；r = gapPx / 2；种子附近没有 O = 当普通漫延）。
//   换掉的只有量距离：每个 texel 记着到最近那一格墙的向量，一格一格传；过到另一块时照 next 答的那个变换转过去。宽度 = 当地的 texel 数。
//   两块大小不一样（pieces.stretch > 1）：一处的墙在这一块里还远过 r、换到小的那一块里可能就不到 r 了，所以向量传到 r × stretch 才停；算「离墙不到 r」只看当地的长度。
//   （2026-12-17 Claude Opus 5.5，三维绘制工单第 73 刀重新打开的第 1 处：之前只转不缩、传到 r 就停，密度不一样的接缝上绕几圈向量就短到 0，整条接缝成了窄处。）
//   每格留两个候选：只留一个，随机线稿里有百分之一二和精确的距离差几格（三维仓 experiments/20261217-flood-gap-across-seams）。
//   容隙的结果一定在普通漫延的那一片里面，所以只在那一片里量。
//
// 扩张（expandPx > 0；0 = 关）：漫延（和容隙）做完之后，这一片往外长几圈，不看颜色；盖住线边上半透明的 texel 用。一圈 = 上下左右加四个斜的，和 Selection.morphed 一样。
//   过到另一块照 next 答的走；next 说过不去的地方长不过去。斜的一格 = 先走一步、再拐直角走一步。
//
// 临时的内存：走过没有 = 每格 1 字节，按 256 见方的块、走到才开（交回去的蒙版就是它）。容隙开着才有：到墙的向量 = 每格 12 字节（两个候选，各带半径），按 64 见方的块、只在离墙不到 r × stretch 的地方开，同一时刻只有一张。
//   栈、队列用完就丢。图层的像素按图块读，不拼成整张。
import type { WeebPaintBackend } from "../weebpaint-backend.ts";
import { makeSeedDist, type ColorMetric } from "../../common/color-dist.ts";
import { checkRegionMap, regionAt, type RegionMap, type RegionRect } from "../../common/region-map.ts";
import { TILE_SIZE } from "../../common/tile-geometry.ts";

/** 挨着 texel (x, y)。v = 这一格的坐标里从格中心出发的向量；同一处从那一格的中心看 = [a b; c d]·v − (sx, sy)。平的一步 = 1 0 0 1、走的方向。[a b; c d] 可以带缩放，不许退化。 */
export type FloodTo = (x: number, y: number, a: number, b: number, c: number, d: number, sx: number, sy: number) => void;
/** 从格中心出发 (vx, vy) 那里当成有一格墙（只有容隙用得到）。 */
export type FloodWall = (vx: number, vy: number) => void;
export interface FloodPieces {
  /** 每个 texel 是哪一块；< 0、等于 nobody、没有矩形盖到 = 不属于任何块，走不进去。 */
  readonly map: RegionMap;
  readonly nobody: number;
  /** 过块时 [a b; c d] 把长度放大、缩小最多几倍（≥ 1；同一片里绕着走，几步叠起来的也算）。不给 = 1 = 只转不缩。 */
  readonly stretch?: number;
  /** 这一格另外挨着谁：同一块里上下左右的不用答。 */
  next(x: number, y: number, to: FloodTo, wall: FloodWall): void;
}
export interface PieceFlood {
  /** 照哪个图层的像素判。 */
  readonly layerId: number;
  readonly start: { readonly x: number; readonly y: number };
  /** 0–100，和魔棒的容差同一个单位。 */
  readonly tolerance: number;
  readonly metric: ColorMetric;
  /** 0–FLOOD_MAX_GAP 的整数；0 = 不开容隙。 */
  readonly gapPx: number;
  /** 0–FLOOD_MAX_EXPAND 的整数；不给 = 0 = 不扩张。 */
  readonly expandPx?: number;
  readonly pieces: FloodPieces | null;
}
/** map = 蒙版（1 = 在这一片里）；texels = 几个；blankPasses = 空白的 texel 走不走得过去；distanceBytes = 容隙量距离最多同时开了多少字节。 */
export interface PieceFloodResult { readonly map: RegionMap; readonly texels: number; readonly blankPasses: boolean; readonly distanceBytes: number }
export const FLOOD_MAX_GAP = 64;
export const FLOOD_MAX_EXPAND = 32;

const CELL = 1, OPEN = 2, OUT = 4;   // 走过没有的那一格上的三位：普通漫延到了、离墙够远（E）、最后的结果
const DT = 64, UNIT = 64, NONE = -32768;   // 向量按 64 见方开；一个 texel = 64 个单位
/** [a b; c d] 的逆乘 (x, y)：从那一格的坐标换回这一格的。 */
const back = (a: number, b: number, c: number, d: number, x: number, y: number): readonly [number, number] => { const det = a * d - b * c; return [(d * x - b * y) / det, (a * y - c * x) / det]; };

/** 能长大的先进先出的队列，四个数一条。 */
class Queue {
  private data = new Float64Array(4 * 1024); private head = 0; private count = 0;
  get size(): number { return this.count; }
  push(p: number, x: number, y: number, r: number): void {
    const cap = this.data.length / 4;
    if (this.count === cap) { const more = new Float64Array(8 * cap); more.set(this.data.subarray(4 * this.head)); more.set(this.data.subarray(0, 4 * this.head), 4 * (cap - this.head)); this.data = more; this.head = 0; }
    const i = 4 * ((this.head + this.count++) % (this.data.length / 4)); this.data[i] = p; this.data[i + 1] = x; this.data[i + 2] = y; this.data[i + 3] = r;
  }
  take(): readonly [number, number, number, number] { const i = 4 * this.head; this.head = (this.head + 1) % (this.data.length / 4); this.count--; return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]]; }
}
class Stack {
  private data = new Int32Array(1024); size = 0;
  push(p: number): void { if (this.size === this.data.length) { const more = new Int32Array(2 * this.size); more.set(this.data); this.data = more; } this.data[this.size++] = p; }
  pop(): number { return this.data[--this.size]; }
}

/** 漫延。起点不在任何一块里 = null。样子不对 = 抛。 */
export function floodAcrossPieces(root: WeebPaintBackend, o: PieceFlood): PieceFloodResult | null {
  const C = "floodAcrossPieces", { pieces, gapPx, tolerance, expandPx = 0 } = o, CW = root.view.width, CH = root.view.height;
  if (!(tolerance >= 0 && tolerance <= 100)) throw new Error(`${C}: tolerance is from 0 to 100`);
  if (!Number.isInteger(gapPx) || gapPx < 0 || gapPx > FLOOD_MAX_GAP) throw new Error(`${C}: gapPx is a whole number from 0 to ${FLOOD_MAX_GAP}`);
  if (!Number.isInteger(expandPx) || expandPx < 0 || expandPx > FLOOD_MAX_EXPAND) throw new Error(`${C}: expandPx is a whole number from 0 to ${FLOOD_MAX_EXPAND}`);
  const leaf = root.wp2.layerTree!.leafById(o.layerId), pixels = leaf ? root.wp2.layerTiles.tilesetPixels(leaf.pixelsRef) : null;
  if (!leaf || !pixels) throw new Error(`${C}: there is no layer with id ${o.layerId}`);
  // 走的范围：一块 = 画布；给了块 = 矩形盖到的（可以比画布大：还没长大的画布外面是透明的）
  let W = CW, H = CH;
  if (pieces) { checkRegionMap(pieces.map, `${C}: pieces.map`); W = 1; H = 1; for (const r of pieces.map.rects) { W = Math.max(W, r.x + r.w); H = Math.max(H, r.y + r.h); } }
  const one = pieces?.map.rects.length === 1 ? pieces.map.rects[0] : null, ids = pieces?.map.ids;
  const pieceAt = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= W || y >= H) return -1;
    if (!pieces) return 0;
    const id = one ? (x < one.x || y < one.y || x >= one.x + one.w || y >= one.y + one.h ? -1 : ids![one.offset + (y - one.y) * one.stride + x - one.x]) : regionAt(pieces.map, x, y);
    return id === pieces.nobody || id < 0 ? -1 : id;
  };
  const sx = Math.floor(o.start.x), sy = Math.floor(o.start.y);
  if (pieceAt(sx, sy) < 0) return null;

  // 颜色：图块读到才拿，记着手上这一块
  let tileX = -1, tileY = -1, tile: ArrayLike<number> | null = null;
  const at = (x: number, y: number): number => {   // 在 tile 里的位置；透明 = −1
    if (x >= CW || y >= CH) return -1;
    const tx = (x / TILE_SIZE) | 0, ty = (y / TILE_SIZE) | 0;
    if (tx !== tileX || ty !== tileY) { tileX = tx; tileY = ty; tile = pixels.getTile(tx, ty); }
    return tile ? 4 * ((y - ty * TILE_SIZE) * TILE_SIZE + x - tx * TILE_SIZE) : -1;
  };
  const s = at(sx, sy), seed = s < 0 ? [0, 0, 0, 0] : [tile![s], tile![s + 1], tile![s + 2], tile![s + 3]];
  const dist = makeSeedDist(o.metric, seed[0], seed[1], seed[2], seed[3]), most = tolerance / 100, blankIsWall = dist(0, 0, 0, 0) > most;
  const isWall = (x: number, y: number): boolean => { const i = at(x, y); return i < 0 ? blankIsWall : dist(tile![i], tile![i + 1], tile![i + 2], tile![i + 3]) > most; };

  // 走过没有
  const across = Math.ceil(W / TILE_SIZE), marks = new Map<number, Uint8Array>();
  let markKey = -1, mark: Uint8Array | undefined;
  const markOf = (p: number): number => {   // 交回在 mark 里的位置；没开 = mark 是 undefined
    const x = p % W, y = (p - x) / W, k = ((y / TILE_SIZE) | 0) * across + ((x / TILE_SIZE) | 0);
    if (k !== markKey) { markKey = k; mark = marks.get(k); }
    return (y % TILE_SIZE) * TILE_SIZE + x % TILE_SIZE;
  };
  const has = (p: number, bit: number): boolean => { const i = markOf(p); return mark !== undefined && (mark[i] & bit) !== 0; };
  const put = (p: number, bit: number): void => { const i = markOf(p); if (!mark) { mark = new Uint8Array(TILE_SIZE * TILE_SIZE); marks.set(markKey, mark); } mark[i] |= bit; };
  const eachCell = (fn: (p: number) => void): void => { for (const [k, m] of marks) { const x0 = (k % across) * TILE_SIZE, y0 = Math.floor(k / across) * TILE_SIZE; for (let i = 0; i < m.length; i++) if (m[i] & CELL) fn((y0 + ((i / TILE_SIZE) | 0)) * W + x0 + i % TILE_SIZE); } };

  // 一格挨着的每一格
  type Visit = (q: number, a: number, b: number, c: number, d: number, sx: number, sy: number) => void;
  const noWall: FloodWall = () => {};
  const around = (p: number, visit: Visit, wall: FloodWall): void => {
    const x = p % W, y = (p - x) / W, id = pieceAt(x, y), l = pieceAt(x - 1, y) === id, r = pieceAt(x + 1, y) === id, u = pieceAt(x, y - 1) === id, n = pieceAt(x, y + 1) === id;
    if (l) visit(p - 1, 1, 0, 0, 1, -1, 0);
    if (r) visit(p + 1, 1, 0, 0, 1, 1, 0);
    if (u) visit(p - W, 1, 0, 0, 1, 0, -1);
    if (n) visit(p + W, 1, 0, 0, 1, 0, 1);
    if (!pieces || (l && r && u && n && pieceAt(x - 1, y - 1) === id && pieceAt(x + 1, y - 1) === id && pieceAt(x - 1, y + 1) === id && pieceAt(x + 1, y + 1) === id)) return;
    pieces.next(x, y, (qx, qy, a, b, c, d, tx, ty) => { if (pieceAt(qx, qy) >= 0) visit(qy * W + qx, a, b, c, d, tx, ty); }, wall);
  };

  // 到墙（到 E）的向量。每个候选带着自己的半径 R（同一个单位）：
  //   ② 到墙：R = 当地的 r，不跟着走；传到 r × stretch 才停（存得进 16 位，容隙最宽时最多 16 倍），「离墙不到 r」只比当地的长度。
  //   ③ 到 E：R = 出发的那一格 E 的 r，过块时和向量一起放大缩小；「离 E 不到 r」= 长度 < 带着的 R。先缩再胀的那个圈照 E 自己的大小画，
  //      不照被判的那一格的：不然密的一侧的 E 更贴着线，疏的一侧拿自己更长的 r 去够，缺口在密度不一样的接缝上时就够过去了（第 73 刀重新打开，2026-12-17）。
  //   一格留两个候选，照 长度 ÷ R 挑小的。
  const r = (gapPx / 2) * UNIT, r2 = r * r, reach2 = gapPx ? Math.min(r2 * Math.max(1, pieces?.stretch ?? 1) ** 2, 32767 ** 2) : 0, dAcross = Math.ceil(W / DT), queue = new Queue();
  let field = new Map<number, Int16Array>(), distanceBytes = 0, toE = false;
  const slot = (p: number, make: boolean): { readonly t: Int16Array; readonly i: number } | null => {
    const x = p % W, y = (p - x) / W, k = ((y / DT) | 0) * dAcross + ((x / DT) | 0);
    let t = field.get(k);
    if (!t) { if (!make) return null; t = new Int16Array(6 * DT * DT).fill(NONE); field.set(k, t); distanceBytes = Math.max(distanceBytes, field.size * t.byteLength); }
    return { t, i: 6 * ((y % DT) * DT + x % DT) };
  };
  const offer = (p: number, vx: number, vy: number, R: number): void => {   // 单位 = UNIT 分之一格
    const x = Math.round(vx), y = Math.round(vy), d = x * x + y * y, rr = Math.min(Math.round(R), 32767);
    if (rr <= 0 || d >= (toE ? rr * rr : reach2)) return;
    const { t, i } = slot(p, true)!, key = d / (rr * rr);
    for (let k = i; k < i + 6; k += 3) {
      if (t[k] === x && t[k + 1] === y && t[k + 2] === rr) return;
      if (t[k] !== NONE && (t[k] * t[k] + t[k + 1] * t[k + 1]) / (t[k + 2] * t[k + 2]) <= key) continue;
      if (k === i) { t[i + 3] = t[i]; t[i + 4] = t[i + 1]; t[i + 5] = t[i + 2]; }
      t[k] = x; t[k + 1] = y; t[k + 2] = rr; queue.push(p, x, y, rr);
      return;
    }
  };
  /** 第一个候选最近：② 比当地的 r，③ 比它带着的 R。 */
  const near = (p: number): boolean => { const got = slot(p, false); if (got === null) return false; const { t, i } = got, d = t[i] * t[i] + t[i + 1] * t[i + 1]; return t[i] !== NONE && d < (toE ? t[i + 2] * t[i + 2] : r2); };
  const spread = (inside: (q: number) => boolean): void => {
    while (queue.size) { const [p, x, y, R] = queue.take(); around(p, (q, a, b, c, d, tx, ty) => { if (inside(q)) offer(q, a * x + b * y - tx * UNIT, c * x + d * y - ty * UNIT, toE ? R * Math.sqrt(Math.abs(a * d - b * c)) : R); }, noWall); }
  };

  // ① 普通漫延
  const stack = new Stack(), start = sy * W + sx;
  let here = 0, texels = 1;
  const wall: FloodWall = gapPx ? (vx, vy) => offer(here, vx * UNIT, vy * UNIT, r) : noWall;
  stack.push(start); put(start, CELL);
  while (stack.size) {
    here = stack.pop();
    around(here, (q, a, b, c, d, tx, ty) => {
      if (has(q, CELL)) return;
      const x = q % W;
      if (isWall(x, (q - x) / W)) { if (gapPx) { const [vx, vy] = back(a, b, c, d, tx, ty); offer(here, vx * UNIT, vy * UNIT, r); } return; }
      put(q, CELL); texels++; stack.push(q);
    }, wall);
  }
  if (gapPx) gap();
  const keep = gapPx ? OUT : CELL;
  if (expandPx) expand();
  // 交出去：手上的标记就是蒙版
  const rects: RegionRect[] = [], all = new Uint8Array(marks.size * TILE_SIZE * TILE_SIZE);
  let offset = 0;
  for (const [k, m] of marks) {
    const x = (k % across) * TILE_SIZE, y = Math.floor(k / across) * TILE_SIZE;
    for (let i = 0; i < m.length; i++) if (m[i] & keep) all[offset + i] = 1;
    marks.delete(k);
    rects.push({ x, y, w: Math.min(TILE_SIZE, W - x), h: Math.min(TILE_SIZE, H - y), offset, stride: TILE_SIZE });
    offset += TILE_SIZE * TILE_SIZE;
  }
  return { map: { ids: all, rects }, texels, blankPasses: !blankIsWall, distanceBytes };

  function expand(): void {
    let edge = new Stack(), grown = new Stack();
    /** 这一格挨着的（连斜的）、还不在这一片里的，放进 grown。 */
    const reach = (p: number): void => around(p, (q, _a, _b, _c, _d, ux, uy) => {
      if (!has(q, keep)) grown.push(q);
      around(q, (r, a, b, c, d, vx, vy) => { const [wx, wy] = back(a, b, c, d, vx, vy); if (4 * (ux * wx + uy * wy) ** 2 < (ux * ux + uy * uy) * (wx * wx + wy * wy) && !has(r, keep)) grown.push(r); }, noWall);   // 和上一步的夹角在 60°–120° = 拐弯
    }, noWall);
    for (const [k, m] of marks) {   // 先找边上的：周围八格不全在这一片里
      const x0 = (k % across) * TILE_SIZE, y0 = Math.floor(k / across) * TILE_SIZE;
      for (let i = 0; i < m.length; i++) { if (!(m[i] & keep)) continue;
        const x = x0 + i % TILE_SIZE, y = y0 + ((i / TILE_SIZE) | 0); let whole = x > 0 && y > 0 && x < W - 1 && y < H - 1;
        for (let dy = -1; dy <= 1 && whole; dy++) for (let dx = -1; dx <= 1; dx++) if (!has((y + dy) * W + x + dx, keep)) { whole = false; break; }
        if (!whole) edge.push(y * W + x); }
    }
    for (let n = 0; n < expandPx && edge.size; n++) {   // 先收齐一圈再放进去：一圈正好长一格
      while (edge.size) reach(edge.pop());
      while (grown.size) { const q = grown.pop(); if (!has(q, keep)) { put(q, keep); texels++; edge.push(q); } }
    }
  }
  function gap(): void {
    const plain = (): void => eachCell((p) => put(p, OUT));   // 附近没有开阔的地方：当普通漫延
    // ② E：离墙 ≥ r
    spread((q) => has(q, CELL));
    let any = false;
    eachCell((p) => { if (!near(p)) { put(p, OPEN); any = true; } });
    if (!any) return plain();
    // ③ O：E，和离 E 不到 E 的 r 的（半径照那一格 E 的大小，换算到这一格）
    const tight: Map<number, Int16Array> = field; field = new Map(); toE = true;
    for (const [k, t] of tight) { const x0 = (k % dAcross) * DT, y0 = Math.floor(k / dAcross) * DT; for (let i = 0; i < DT * DT; i++) { if (t[6 * i] === NONE) continue;
      const p = (y0 + ((i / DT) | 0)) * W + x0 + i % DT; around(p, (q, a, b, c, d, tx, ty) => { if (has(q, OPEN)) { const [vx, vy] = back(a, b, c, d, tx, ty); offer(p, vx * UNIT, vy * UNIT, r / Math.sqrt(Math.abs(a * d - b * c))); } }, noWall); } tight.delete(k); }
    spread((q) => has(q, CELL) && !has(q, OPEN));
    const isO = (p: number): boolean => has(p, OPEN) || near(p);
    // ④ 种子：在 O 里直接走；在窄处 = r 步内找 O
    let seeds = isO(start) ? [start] : [];
    const seen = new Set([start]);
    for (let k = 0, front = [start]; k < Math.ceil(gapPx / 2) && front.length && !seeds.length; k++) {
      const next: number[] = [];
      for (const p of front) around(p, (q) => { if (seen.has(q) || !has(q, CELL)) return; seen.add(q); if (isO(q)) seeds.push(q); next.push(q); }, noWall);
      front = next;
    }
    if (!seeds.length) return plain();
    // ⑤ O 里自由走，窄处只进不出
    texels = 0;
    for (const p of seeds) if (!has(p, OUT)) { put(p, OUT); texels++; stack.push(p); }
    while (stack.size) { const p = stack.pop(), free = isO(p); around(p, (q) => { if (has(q, OUT) || !has(q, CELL) || (!free && isO(q))) return; put(q, OUT); texels++; stack.push(q); }, noWall); }
  }
}
