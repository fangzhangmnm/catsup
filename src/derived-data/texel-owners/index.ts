// src/derived-data/texel-owners/index.ts —— 每一格归谁（texel owners）：一个定义的一列一份。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 6 刀；接口 = 内核架构提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第 3.1 节）。
//
// 这是什么：角上一列宽 2 的小数，当成平面上的位置（单位 = 格；整数在格的角上，原点左上，x 往右、y 往下）。每张面的一圈角在平面上围出一块多边形；
//   这里回答：平面上的每一格归哪一块、这一格的取样点在哪、平面上的一点在一张面上的空间位置是哪里。
//   读的是 derived attributes 的「最后那一份」（和显示的三角形同一份：镜出来的、细分出来的面都在里面）。
//   从真相算出来，不进文件、不进撤销记录；名单上叫 TexelOwners，随时能扔。
// 不认识：image_mapping、图、像素、笔、修改器、谁在问。哪一列由问的人给（绘制系统从 image_mapping 读了列名来问）。
//   「角上的一列在不在、是不是宽 2 的小数」「账上写过的哪些地方会让这一列的这一份不对」由每种几何的做法答（./from-mesh.ts）；这个文件不 import 做法。
//
// ───── 定义（写死；标准答案、显卡版、落点都用这一份。「画要什么数据」第八节第 1、2 条）
// ① 一块多边形 = 一张面的一圈角在这一列上的值，照这一圈的先后。没有位置的面、切不出三角形的面 = 没有多边形，不占任何格。
//    有没有位置只问小库 src/utilities/place-on-canvas（绘制工单第 8 刀，2026-12-10）：有角是 NaN、或者平面上围着的面积不到门槛 = 没有位置；这个文件里不另写判法。
//    数完全一样的面并成一块（mirror 的两半：镜出来的面一圈的先后是反的、起点可能不同，所以先摆成同一种写法再比——从 (u, v) 最小的那个角起、照面积为正的方向）。
//    多边形的先后 = 它的头一张面的行号从小到大。
// ② 归属按多边形认，不按三角形认（一张面切成哪几个三角形会变）。格 (x, y) 盖着 [x, x+1] × [y, y+1]，中心 c = (x + 0.5, y + 0.5)。
//    一块多边形 P「够得着」这一格 = 两个重叠的面积大于零（texel 的映射第 2 刀，2026-12-16，Claude Opus 5.5；
//    ai-docs/20261216-render-correctness-and-precision.md 第四节戊）。判法只用比较，没有容差的数，满足一条就是：
//      · c 在 P 里面（奇偶规则）；
//      · P 有一条边落在闭的方块里的那一段不是一个点，并且这一段的中点严格在方块里面。
//    边正好躺在整数线上（中点的 u 或者 v 等于格的边）、只在格的角上碰一下的，不算。所以画面上取得到的格（小库 texel-range）都在够得着的里面。
// ③ P 在这一格的取样点：c 在 P 里面 = c；不在 = P 的边落在这一格（含边）里的那些点当中离 c 最近的一点。然后两个坐标各取整到 1/1024 格。
//    取整之后的那一点就是定义本身（取整之后可能落在 P 外面不到 1/1024 格，positionOn 照样答）。
// ④ 一格归谁：够得着它的多边形里，c 在里面的优先；都不在里面 = 取样点（取整之前）离 c 近的优先；一样 = 先后在前的那一块。没有 = −1。
// ⑤ 范围：width = 所有多边形的 u 的最大值往上取整，height 同（不到 0 = 0）。落在 x < 0、y < 0 的部分不占格。
// ⑥ 平面上一点 (u, v) 在一张面上的空间位置：照这张面在三角形的缓存里的那几个三角形（和显示画的是同一份切法），找在平面上盖着这一点的三角形，
//    照它三个角各占多少混三个点的位置。没有一个盖着（点在这张面的外面一点点）= 取最接近盖着的那一个往外延。平面上没有面积的三角形不用。
//    （归属不看三角形；位置看：显示把图贴上去用的就是这几个三角形，画上去的地方和看到的地方因此是同一处。）
//
// 听谁、怎么补：
//   · derived attributes 的账：这一列被写过、面和角加删过行、圈变了（做法的 touched 说了算）= 从头算。
//   · 照最后那一份切的三角形的缓存：这样东西的那一份动过（只挪了点也算）= 补：格子不重算，只把手里的三角形和这一列换成现在的（positionOn 读的就是这两样）。
//   · 东西不在了 = 放掉。
// 代价（指导意见，没量）：从头算 = 每块多边形过一遍它的外框里的格（随画布上占着的面积）；补 = 不随大小；问一格 = 这一块多边形的边数。
import type { AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { ringHasPlace } from "../../utilities/place-on-canvas/index.ts";
import { DerivedData, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import type { DerivedAttributes } from "../derived-attributes/index.ts";
import type { DerivedTriMesh, DerivedTriMeshes } from "../tri-mesh/index.ts";

/** 取样点取整到几分之一格。 */
export const TEXEL_SAMPLE_STEPS = 1024;
/** 一份最多多少格（宽 × 高）；再大 = 不算，说原因。 */
export const TEXEL_OWNERS_MAX_CELLS = 1 << 26;

/** 一个定义的一列的那一份。只读；下一次输入变了之后可能被原地补：拿到就用，不留着。 */
export interface TexelOwnersOf {
  /** 这一列占着的范围（从这一列的数算的；不是画布多大）。 */
  readonly width: number; readonly height: number;
  /** 平面上的多边形：每张面在这一列上的那一块（u、v 两个一组）；数完全一样的面并成一块（mirror 的两半）。 */
  readonly polygons: readonly Float64Array[];
  /** 每一块的主人：最后那一份的面的行号，从小到大。可以有几个。 */
  readonly polygonFaces: readonly (readonly number[])[];
  /** 每一格归哪一块（第 y 行第 x 格 = owner[y * width + x]）；−1 = 没人。 */
  readonly owner: Int32Array;
  /** 这一格的取样点（平面上的位置）；没人、不在范围里 = null。 */
  samplePoint(x: number, y: number): readonly [number, number] | null;
  /** 平面上这一点在这张面上的空间位置（定义自己的坐标，米）；这张面没有多边形 = null。 */
  positionOn(face: number, u: number, v: number): readonly [number, number, number] | null;
}

/** 一种几何交的做法：递进来的表上，角上的那一列（照角的行号排，两个一组）；不在、不是宽 2 的小数 = null。
 *  touched：账上这样东西写过的这些地方，这一列的那一份的格子还对不对（true = 得从头算）。只挪了点不用报（三角形的缓存会报，这里只补）。可以多报，不许漏。 */
export interface TexelOwnersKind {
  column(tables: AttributeTables, name: string): ArrayLike<number> | null;
  touched(a: AssetTouched, name: string): boolean;
}

// ───── 一格和一块多边形（纯函数；定义 ②③）
/** 上一次 reach 的结果：取样点（取整之后）、它离中心多远的平方（取整之前；中心在里面 = −1）。 */
let reachX = 0, reachY = 0, reachD = 0;
/** 上一次 clip 的结果：线段落在方块里的那一段的两头（0–1）。 */
let clipA = 0, clipB = 0;
/** 线段 (ax, ay) → (bx, by) 落在方块 [x0, x1] × [y0, y1]（含边）里的那一段。没有 = false。 */
function clip(ax: number, ay: number, bx: number, by: number, x0: number, y0: number, x1: number, y1: number): boolean {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  // 四条边：p·t ≤ q
  for (let k = 0; k < 4; k++) {
    const p = k === 0 ? -dx : k === 1 ? dx : k === 2 ? -dy : dy, q = k === 0 ? ax - x0 : k === 1 ? x1 - ax : k === 2 ? ay - y0 : y1 - ay;
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  clipA = t0; clipB = t1;
  return true;
}
/** 多边形 P 够不够得着格 (x, y)。够得着 = true，取样点和远近放在 reachX / reachY / reachD。 */
function reach(P: Float64Array, x: number, y: number): boolean {
  const n = P.length >> 1, cx = x + 0.5, cy = y + 0.5;
  let inside = false, near = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = P[2 * j], ay = P[2 * j + 1], bx = P[2 * i], by = P[2 * i + 1];
    if ((ay > cy) !== (by > cy) && cx < ax + ((cy - ay) / (by - ay)) * (bx - ax)) inside = !inside;
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    let t = l > 0 ? ((cx - ax) * dx + (cy - ay) * dy) / l : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax + t * dx - cx, ey = ay + t * dy - cy, d = ex * ex + ey * ey;
    if (d < near) near = d;
  }
  if (inside) { reachX = cx; reachY = cy; reachD = -1; return true; }
  if (near > 1) return false;   // 最近的边离中心比 1 格还远：一定碰不到这一格（只为少算；外接圆的半径是 √0.5）
  let enters = false, best = Infinity, sx = 0, sy = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = P[2 * j], ay = P[2 * j + 1], bx = P[2 * i], by = P[2 * i + 1];
    if (!clip(ax, ay, bx, by, x, y, x + 1, y + 1)) continue;
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    let t = l > 0 ? ((cx - ax) * dx + (cy - ay) * dy) / l : clipA;
    t = t < clipA ? clipA : t > clipB ? clipB : t;
    const px = ax + t * dx, py = ay + t * dy, d = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    if (d < best) { best = d; sx = px; sy = py; }
    if (!enters && clipA < clipB) { const m = (clipA + clipB) / 2, mx = ax + m * dx, my = ay + m * dy; if (mx > x && mx < x + 1 && my > y && my < y + 1) enters = true; }
  }
  if (!enters) return false;
  reachX = Math.round(sx * TEXEL_SAMPLE_STEPS) / TEXEL_SAMPLE_STEPS; reachY = Math.round(sy * TEXEL_SAMPLE_STEPS) / TEXEL_SAMPLE_STEPS; reachD = best;
  return true;
}

/** 一张面的一圈在这一列上的值，摆成同一种写法（从 (u, v) 最小的角起、面积为正的方向）。没有多边形 = null。 */
function polygonOf(tri: DerivedTriMesh, uv: ArrayLike<number>, f: number): Float64Array | null {
  const s = tri.ringStart[f], m = tri.ringStart[f + 1] - s;
  if (tri.triCount[f] === 0 || !ringHasPlace(uv, tri.ringCorner, s, m)) return null;
  const raw = new Float64Array(2 * m);
  let first = 0;
  for (let i = 0; i < m; i++) {
    const c = tri.ringCorner[s + i], u = uv[2 * c], v = uv[2 * c + 1];
    raw[2 * i] = u; raw[2 * i + 1] = v;
    if (u < raw[2 * first] || (u === raw[2 * first] && v < raw[2 * first + 1])) first = i;
  }
  let area = 0;
  for (let i = 0, j = m - 1; i < m; j = i++) area += raw[2 * j] * raw[2 * i + 1] - raw[2 * i] * raw[2 * j + 1];
  const out = new Float64Array(2 * m), step = area > 0 ? 1 : m - 1;
  for (let i = 0, k = first; i < m; i++, k = (k + step) % m) { out[2 * i] = raw[2 * k]; out[2 * i + 1] = raw[2 * k + 1]; }
  return out;
}

/** 一份（基类留着的东西）。格子是算的时候定的；手里的三角形和这一列在补的时候换成现在的。 */
class Owners implements TexelOwnersOf {
  readonly width: number; readonly height: number;
  readonly polygons: readonly Float64Array[];
  readonly polygonFaces: readonly (readonly number[])[];
  readonly owner: Int32Array;
  /** 最后那一份的面的行号 → 它的多边形；没有 = −1。 */
  readonly #polygonOfFace: Int32Array;
  #tri: DerivedTriMesh;
  #uv: ArrayLike<number>;
  constructor(tri: DerivedTriMesh, uv: ArrayLike<number>) {
    const polygons: Float64Array[] = [], faces: number[][] = [], byShape = new Map<string, number>(), ofFace = new Int32Array(tri.faceRows).fill(-1);
    let maxU = 0, maxV = 0;
    for (let f = 0; f < tri.faceRows; f++) {
      const P = polygonOf(tri, uv, f);
      if (!P) continue;
      const shape = P.join(",");
      let i = byShape.get(shape);
      if (i === undefined) {
        i = polygons.length; byShape.set(shape, i); polygons.push(P); faces.push([]);
        for (let k = 0; k < P.length; k += 2) { if (P[k] > maxU) maxU = P[k]; if (P[k + 1] > maxV) maxV = P[k + 1]; }
      }
      faces[i].push(f); ofFace[f] = i;
    }
    const width = Math.ceil(maxU), height = Math.ceil(maxV);
    if (width * height > TEXEL_OWNERS_MAX_CELLS) throw new RangeError(`texel owners: this column spans ${width} × ${height} cells (more than ${TEXEL_OWNERS_MAX_CELLS})`);
    const owner = new Int32Array(width * height).fill(-1), score = new Float64Array(width * height);
    for (let i = 0; i < polygons.length; i++) {
      const P = polygons[i];
      let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
      for (let k = 0; k < P.length; k += 2) { u0 = Math.min(u0, P[k]); u1 = Math.max(u1, P[k]); v0 = Math.min(v0, P[k + 1]); v1 = Math.max(v1, P[k + 1]); }
      const x0 = Math.max(0, Math.floor(u0)), x1 = Math.min(width, Math.ceil(u1)), y0 = Math.max(0, Math.floor(v0)), y1 = Math.min(height, Math.ceil(v1));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        if (!reach(P, x, y)) continue;
        const at = y * width + x;
        if (owner[at] === -1 || reachD < score[at]) { owner[at] = i; score[at] = reachD; }
      }
    }
    this.width = width; this.height = height;
    this.polygons = Object.freeze(polygons); this.polygonFaces = Object.freeze(faces.map((x) => Object.freeze(x)));
    this.owner = owner; this.#polygonOfFace = ofFace; this.#tri = tri; this.#uv = uv;
  }
  /** 补：三角形的缓存里这一份动过（挪了点）。面数对不上 = 补不了。 */
  refresh(tri: DerivedTriMesh, uv: ArrayLike<number>): boolean {
    if (tri.faceRows !== this.#polygonOfFace.length) return false;
    this.#tri = tri; this.#uv = uv;
    return true;
  }
  samplePoint(x: number, y: number): readonly [number, number] | null {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= this.width || y >= this.height) return null;
    const i = this.owner[y * this.width + x];
    if (i < 0 || !reach(this.polygons[i], x, y)) return null;
    return [reachX, reachY];
  }
  positionOn(face: number, u: number, v: number): readonly [number, number, number] | null {
    if (!Number.isInteger(face) || face < 0 || face >= this.#polygonOfFace.length || this.#polygonOfFace[face] < 0) return null;
    const t = this.#tri, uv = this.#uv, s = t.ringStart[face];
    let best = -Infinity, b0 = 0, b1 = 0, b2 = 0, r0 = 0, r1 = 0, r2 = 0;
    for (let k = t.triStart[face], e = k + t.triCount[face]; k < e; k++) {
      const j0 = s + t.tri[3 * k], j1 = s + t.tri[3 * k + 1], j2 = s + t.tri[3 * k + 2];
      const c0 = t.ringCorner[j0], c1 = t.ringCorner[j1], c2 = t.ringCorner[j2];
      const ax = uv[2 * c0], ay = uv[2 * c0 + 1], bx = uv[2 * c1] - ax, by = uv[2 * c1 + 1] - ay, cx = uv[2 * c2] - ax, cy = uv[2 * c2 + 1] - ay;
      const det = bx * cy - by * cx;
      if (det === 0 || !Number.isFinite(det)) continue;
      const px = u - ax, py = v - ay, w1 = (px * cy - py * cx) / det, w2 = (bx * py - by * px) / det, w0 = 1 - w1 - w2, low = Math.min(w0, w1, w2);
      if (low > best) { best = low; b0 = w0; b1 = w1; b2 = w2; r0 = t.ringPoint[j0]; r1 = t.ringPoint[j1]; r2 = t.ringPoint[j2]; }
      if (low >= 0) break;
    }
    if (best === -Infinity) return null;
    const p = t.position;
    return [b0 * p[3 * r0] + b1 * p[3 * r1] + b2 * p[3 * r2], b0 * p[3 * r0 + 1] + b1 * p[3 * r1 + 1] + b2 * p[3 * r2 + 1], b0 * p[3 * r0 + 2] + b1 * p[3 * r1 + 2] + b2 * p[3 * r2 + 2]];
  }
}

/** 拍成普通 JSON（名单对账用）：范围、多边形、主人、每一格归谁（连着一样的并成一段）、每块多边形的每个角和正中在它每张面上的空间位置（补的那一半照这个比）。
 *  取样点不拍：它是多边形和格的纯函数。 */
function photoOf(v: TexelOwnersOf | string | null): Json {
  if (v === null || typeof v === "string") return v;
  const runs: number[] = [];
  for (let i = 0, n = v.owner.length; i < n; ) { let j = i; while (j < n && v.owner[j] === v.owner[i]) j++; runs.push(v.owner[i], j - i); i = j; }
  const positions: Json[] = v.polygons.map((P, i) => {
    let mu = 0, mv = 0;
    const m = P.length >> 1;
    for (let k = 0; k < m; k++) { mu += P[2 * k] / m; mv += P[2 * k + 1] / m; }
    return v.polygonFaces[i].map((f) => { const out: number[] = []; for (let k = 0; k <= m; k++) { const q = k < m ? v.positionOn(f, P[2 * k], P[2 * k + 1]) : v.positionOn(f, mu, mv); if (q) out.push(q[0], q[1], q[2]); } return out; });
  });
  return { width: v.width, height: v.height, polygons: v.polygons.map((P) => Array.from(P)), polygonFaces: v.polygonFaces.map((x) => [...x]), owner: runs, positions };
}

type Src = { readonly reader: AssetReader; readonly derived: DerivedDataList };
const SEP = "/";   // GUID 里没有这个字；列名里可以有，所以拆键只拆第一个
const keyOf = (asset: Guid, column: string): string => `${asset}${SEP}${column}`;
const assetOf = (key: string): Guid => key.slice(0, key.indexOf(SEP));
/** 一份的键是哪个定义的（「照问法放」的问法收的是基类的键；of-document 拿它翻成定义）。 */
export const texelOwnersKeyAsset = assetOf;
const columnOf = (key: string): string => key.slice(key.indexOf(SEP) + 1);
const whyOf = (e: unknown): string => `internal: ${e instanceof RangeError ? "too large" : e instanceof Error ? e.message : String(e)}`;

/** 一份文档上的「每一格归谁」= 一样派生数据（名单上叫 TexelOwners）。一个定义的一列一份（键 = 定义 + 列名）。
 *  值的三种：一份；一句话（算不了的原因：三角形读不懂、范围太大）；null（这样东西不是登记了的种类、这一列不在、不是角上宽 2 的小数）。 */
export class TexelOwners extends DerivedData<string, TexelOwnersOf | string | null> {
  readonly #r: AssetReader;
  readonly #attributes: DerivedAttributes;
  readonly #kinds: Readonly<Record<string, { readonly tris: DerivedTriMeshes; readonly kind: TexelOwnersKind }>>;
  /** 问过的：定义 → 列名。只用来把「这样东西动过」翻到键上；东西不在了才拿掉。 */
  readonly #asked = new Map<Guid, Set<string>>();
  constructor(src: Src, attributes: DerivedAttributes, kinds: Readonly<Record<string, { readonly tris: DerivedTriMeshes; readonly kind: TexelOwnersKind }>>) {
    if (!src || !src.reader || !src.derived) throw new Error("TexelOwners: src is the document (reader, derived)");
    super("TexelOwners", src.derived);
    const r = this.#r = src.reader;
    this.#attributes = attributes;
    this.#kinds = kinds;
    const all = Object.values(kinds), asked = this.#asked;
    this.listen(attributes.tablesTouched, (touched: ReadonlyMap<Guid, AssetTouched>, mark) => {
      for (const [g, a] of touched) {
        const columns = asked.get(g);
        if (!columns) continue;
        if (!r.has(g)) { for (const c of columns) mark(keyOf(g, c), "gone"); asked.delete(g); continue; }
        for (const c of columns) if (all.some((k) => k.kind.touched(a, c))) mark(keyOf(g, c), "rebuild");
      }
    });
    for (const tris of new Set(all.map((k) => k.tris))) {
      this.listen(tris, (keys, mark) => {
        if (keys === "all") { mark.all("rebuild"); return; }
        for (const g of keys) {
          const columns = asked.get(g);
          if (!columns) continue;
          if (!r.has(g)) { for (const c of columns) mark(keyOf(g, c), "gone"); asked.delete(g); continue; }
          for (const c of columns) mark(keyOf(g, c), "patch");
        }
      });
    }
  }
  /** 这个定义的这一列现在的那一份；不是形状、列不在、算不了 = null。 */
  of(asset: Guid, column: string): TexelOwnersOf | null {
    if (typeof asset !== "string" || !asset || asset.includes(SEP)) throw new Error("TexelOwners.of: asset is a guid");
    if (typeof column !== "string" || !column) throw new Error("TexelOwners.of: column is a non-empty column name");
    const v = this.get(keyOf(asset, column));
    return v !== null && typeof v === "object" ? v : null;
  }
  #inputs(key: string, read: DerivedDataRead): { readonly tri: DerivedTriMesh | string; readonly uv: ArrayLike<number> } | null {
    const asset = assetOf(key), type = this.#r.has(asset) ? geometryTypeName(this.#r, asset) : null;
    if (type === null || !Object.hasOwn(this.#kinds, type)) return null;
    const k = this.#kinds[type], uv = k.kind.column(read(this.#attributes, asset).final, columnOf(key));
    return uv ? { tri: read(k.tris, asset), uv } : null;
  }
  protected compute(key: string, read: DerivedDataRead): TexelOwnersOf | string | null {
    const asset = assetOf(key);
    if (this.#r.has(asset)) { let s = this.#asked.get(asset); if (!s) this.#asked.set(asset, s = new Set()); s.add(columnOf(key)); }
    const i = this.#inputs(key, read);
    if (!i) return null;
    if (typeof i.tri === "string") return i.tri;
    try { return new Owners(i.tri, i.uv); } catch (e) { return whyOf(e); }
  }
  protected patch(key: string, value: TexelOwnersOf | string | null, read: DerivedDataRead): boolean {
    if (!(value instanceof Owners)) return false;
    const i = this.#inputs(key, read);
    return !!i && typeof i.tri !== "string" && value.refresh(i.tri, i.uv);
  }
  protected photo(v: TexelOwnersOf | string | null): Json { return photoOf(v); }
}
