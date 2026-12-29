// src/derived-data/texel-owners/index.ts —— 每一格归谁（texel owners）：一个定义的一列一份。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 6 刀；接口 = 内核架构提案 ai-docs/20261209-paint-kernel-architecture-proposal.md 第 3.1 节）。
//
// 这是什么：角上一列宽 2 的小数，当成平面上的位置（单位 = 格；整数在格的角上，原点左上，x 往右、y 往下）。每张面的一圈角在平面上围出一块多边形；
//   这里回答：平面上的每一格归哪一块（一块 = 存着的一张面的全部小面）、这一格的取样点在哪、平面上的一点在一张面上的空间位置是哪里。
//   读的是 derived attributes 的「最后那一份」（和显示的三角形同一份：镜出来的、细分出来的面都在里面）。
//   从真相算出来，不进文件、不进撤销记录；名单上叫 TexelOwners，随时能扔。
// 不认识：image_mapping、图、像素、笔、修改器、谁在问。哪一列由问的人给（绘制系统从 image_mapping 读了列名来问）。
//   「角上的一列在不在、是不是宽 2 的小数」「账上写过的哪些地方会让这一列的这一份不对」由每种几何的做法答（./from-mesh.ts）；这个文件不 import 做法。
//
// ───── 定义（写死；标准答案、显卡版、落点都用这一份。「画要什么数据」第八节第 1、2 条）
// ① 一块 = 最后那一份里回到同一张存着的面的全部小面（照来历认：细分出来的、镜出来的都回到同一块）；回不到存着的面的小面各自一块。
//    不照这一列的数比（texel 的映射第 7 刀，2026-12-16 Claude Opus 5.5；之前是「数完全一样的面并成一块」）：两张存着的面的数完全一样 = 两块，叠着的格归在前的那一块。
//    一张小面的多边形 = 它的一圈角在这一列上的值。没有位置的面、切不出三角形的面 = 没有多边形，不占任何格。
//    有没有位置只问小库 src/utilities/place-on-canvas（绘制工单第 8 刀，2026-12-10）：有角是 NaN、或者平面上围着的面积不到门槛 = 没有位置；这个文件里不另写判法。
//    块的号 = 照它的头一张小面的行号从小到大数，没有位置的小面也数进去（绘制返工工单第 12 刀，2026-12-16 Claude Opus 5.5）：一张面得到或者丢掉位置，别的块的号不变，表上别的格不用改。
//    一张有位置的小面都没有的块 = 有号、没有小面（blockFaces 是空的一串）。块的先后（④ 里用）= 它的头一张有位置的小面的行号。
// ② 归属按块认，不按小面、三角形认（一张面切成哪几个会变）。一块够得着一格 = 它的小面里有一张够得着；c 在一块里面 = 在其中一张里面。格 (x, y) 盖着 [x, x+1] × [y, y+1]，中心 c = (x + 0.5, y + 0.5)。
//    一块多边形 P「够得着」这一格 = 两个重叠的面积大于零（texel 的映射第 2 刀，2026-12-16，Claude Opus 5.5；
//    ai-docs/20261216-render-correctness-and-precision.md 第四节戊）。判法只用比较，没有容差的数，满足一条就是：
//      · c 在 P 里面（奇偶规则）；
//      · P 有一条边落在闭的方块里的那一段不是一个点，并且这一段的中点严格在方块里面。
//    边正好躺在整数线上（中点的 u 或者 v 等于格的边）、只在格的角上碰一下的，不算。所以画面上取得到的格（小库 texel-range）都在够得着的里面。
// ③ 一张小面 P 在这一格的取样点：c 在 P 里面 = c；不在 = P 的边落在这一格（含边）里的那些点当中离 c 最近的一点。不取整（2026-12-16 第 6 刀拿掉了取整到 1/1024 格）。
//    一块在这一格的取样点只有一个 = 它的小面里离 c 最近的那一张的取样点；一样近 = 行号在前的那一张（一格在空间里有几处归笔自己算，这里不分「份」；第 12 刀拿掉的）。
// ④ 一格归谁：够得着它的块里，c 在里面的优先；都不在里面 = 离 c 近的优先；一样 = 先后在前的那一块。没有 = 没人（blockAt 答 −1；整张的图里写的是块数那个数，这样 16 位也写得下）。
// ⑤ 范围：width = 所有多边形的 u 的最大值往上取整，height 同（不到 0 = 0）。落在 x < 0、y < 0 的部分不占格。
// ⑥ 平面上一点 (u, v) 在一张面上的空间位置：照这张面在三角形的缓存里的那几个三角形（和显示画的是同一份切法），找在平面上盖着这一点的三角形，
//    照它三个角各占多少混三个点的位置。没有一个盖着（点在这张面的外面一点点）= 取最接近盖着的那一个往外延。平面上没有面积的三角形不用。
//    （归属不看三角形；位置看：显示把图贴上去用的就是这几个三角形，画上去的地方和看到的地方因此是同一处。）
//
// 听谁、怎么补（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 12 刀，2026-12-16 Claude Opus 5.5：只重算变了的；之前这一列一被写就整张从头算）：
//   · derived attributes 的账（这一列被写过、面和角动过）、照最后那一份切的三角形的缓存（只挪了点也算）= 补。
//   · 补 = 每张小面的新多边形和手上的比；变了的小面所在的块新旧两个外框里的格重算，表原地改；别的格不碰。手里的三角形和这一列换成现在的（positionOn 读的就是这两样）。
//     一格还有谁够得着，问一张粗格子的索引（BUCKET 见方一桶，记着哪些小面的外框碰到这一桶）。占着的范围变了 = 表换一张，拷一次。
//   · 面的行数变了、小面回到的存着的面变了、要重算的格比整张还多 = 从头算。
//   · 东西不在了 = 放掉。
// 代价（指导意见，没量）：从头算 = 每张小面的多边形过一遍它的外框里的格（随画布上占着的面积），临时的只开一行桶那么大；补 = 每个角比一次 + 变了的那几块的外框里的格；问一格 = 这一块里盖着这一格的小面的边数。
import type { AssetReader, AssetTouched, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { ringTwiceArea } from "../../utilities/place-on-canvas/index.ts";
import { DerivedData, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import type { DerivedAttributes } from "../derived-attributes/index.ts";
import { faceHasCanvasPlace, forEachFaceRing, type DerivedTriMesh, type DerivedTriMeshes } from "../tri-mesh/index.ts";

/** 一份最多多少格（宽 × 高）；再大 = 不算，说原因。 */
export const TEXEL_OWNERS_MAX_CELLS = 1 << 26;

/** 一格的取样点：在最后那一份的哪张面上、平面上的位置。 */
export interface TexelSample { readonly face: number; readonly u: number; readonly v: number }

/** 一个定义的一列的那一份。只读；下一次输入变了之后可能被原地补：拿到就用，不留着。 */
export interface TexelOwnersOf {
  /** 这一列占着的范围（从这一列的数算的；不是画布多大）。 */
  readonly width: number; readonly height: number;
  /** 每一块有哪几张有位置的小面（最后那一份的面的行号，从小到大；一张都没有 = 空的）。一块 = 存着的一张面的全部小面（定义 ①）。 */
  readonly blockFaces: readonly (readonly number[])[];
  /** 每一格归哪一块（第 y 行第 x 格 = owner[y * width + x]）；没人 = nobody。块数装得下时是 16 位的。整张递给别人用的；问一格用 blockAt。 */
  readonly owner: Uint16Array | Int32Array;
  /** owner 里「没人」写的那个数 = 一共几块（块的号从 0 数到它减一）。 */
  readonly nobody: number;
  /** 这一格归哪一块；没人、不在范围里 = −1。 */
  blockAt(x: number, y: number): number;
  /** 最后那一份的这张面在哪一块里；没有位置 = −1。 */
  blockOf(face: number): number;
  /** 一块在平面上的外框：[u0, v0, u1, v1]。没有小面的块 = [0, 0, 0, 0]。 */
  boundsOf(block: number): readonly [number, number, number, number];
  /** 各圈依次排列（u、v 两个一组，每圈从最小的角起、面积为正的方向）；没有位置 = null。 */
  polygonOn(face: number): CanvasPolygon | null;
  /** 这一格的取样点（定义 ③）；没人、不在范围里 = null。 */
  sample(x: number, y: number): TexelSample | null;
  /** 平面上这一点在这张面上的空间位置（定义自己的坐标，米）；这张面没有多边形 = null。 */
  positionOn(face: number, u: number, v: number): readonly [number, number, number] | null;
}

/** 一种几何交的做法：递进来的表上，角上的那一列（照角的行号排，两个一组）；不在、不是宽 2 的小数 = null。
 *  touched：账上这样东西写过的这些地方，这一列的那一份的格子还对不对（true = 要补）。只挪了点不用报（三角形的缓存会报）。可以多报，不许漏。 */
export interface TexelOwnersKind {
  column(tables: AttributeTables, name: string): ArrayLike<number> | null;
  touched(a: AssetTouched, name: string): boolean;
}

/** 首圈从 0 开始，有洞时 holeAt 给每个洞的首角下标。 */
export type CanvasPolygon = Float64Array & { readonly holeAt?: Int32Array };

// ───── 一格和一块多边形（纯函数；定义 ②③）
/** 上一次 reach 的结果：取样点、它离中心多远的平方（中心在里面 = −1）。 */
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
function reach(P: CanvasPolygon, x: number, y: number): boolean {
  const n = P.length >> 1, cx = x + 0.5, cy = y + 0.5;
  let inside = false, near = Infinity;
  const holes = P.holeAt, rings = (holes?.length ?? 0) + 1;
  for (let r = 0, a = 0; r < rings; r++) {
    const b = holes?.[r] ?? n;
    for (let i = a, j = b - 1; i < b; j = i++) {
      const ax = P[2 * j], ay = P[2 * j + 1], bx = P[2 * i], by = P[2 * i + 1];
      if ((ay > cy) !== (by > cy) && cx < ax + ((cy - ay) / (by - ay)) * (bx - ax)) inside = !inside;
      const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      let t = l > 0 ? ((cx - ax) * dx + (cy - ay) * dy) / l : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + t * dx - cx, ey = ay + t * dy - cy, d = ex * ex + ey * ey;
      if (d < near) near = d;
    }
    a = b;
  }
  if (inside) { reachX = cx; reachY = cy; reachD = -1; return true; }
  if (near > 1) return false;   // 最近的边离中心比 1 格还远：一定碰不到这一格（只为少算；外接圆的半径是 √0.5）
  let enters = false, best = Infinity, sx = 0, sy = 0;
  for (let r = 0, a = 0; r < rings; r++) {
    const b = holes?.[r] ?? n;
    for (let i = a, j = b - 1; i < b; j = i++) {
      const ax = P[2 * j], ay = P[2 * j + 1], bx = P[2 * i], by = P[2 * i + 1];
      if (!clip(ax, ay, bx, by, x, y, x + 1, y + 1)) continue;
      const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      let t = l > 0 ? ((cx - ax) * dx + (cy - ay) * dy) / l : clipA;
      t = t < clipA ? clipA : t > clipB ? clipB : t;
      const px = ax + t * dx, py = ay + t * dy, d = (px - cx) * (px - cx) + (py - cy) * (py - cy);
      if (d < best) { best = d; sx = px; sy = py; }
      if (!enters && clipA < clipB) { const m = (clipA + clipB) / 2, mx = ax + m * dx, my = ay + m * dy; if (mx > x && mx < x + 1 && my > y && my < y + 1) enters = true; }
    }
    a = b;
  }
  if (!enters) return false;
  reachX = sx; reachY = sy; reachD = best;
  return true;
}

/** 一块多边形（一圈角，u、v 两个一组）和格 (x, y)：格的中心在里面 = "inside"，中心不在、但够得着 = "edge"，够不着 = null（定义 ②）。纯函数，不看归谁。 */
export function polygonReachesCell(ring: ArrayLike<number>, x: number, y: number): "inside" | "edge" | null {
  return reach(ring as CanvasPolygon, x, y) ? (reachD < 0 ? "inside" : "edge") : null;
}
/** 平面上的一点 (u, v) 在这张面上的空间位置（定义 ⑥）。这张面的三角形在平面上都没有面积 = null。纯函数：有没有位置由叫的人先问。 */
export function positionOnFace(t: DerivedTriMesh, uv: ArrayLike<number>, face: number, u: number, v: number): readonly [number, number, number] | null {
  const s = t.ringStart[face];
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
/** 一张小面的多边形（u、v 两个一组）够不够得着格 (x, y)（定义 ②）：够得着 = 取样点 [u, v]（定义 ③）；够不着 = null。纯函数，笔也叫它（绘制返工工单第 13 刀，2026-12-16）。 */
export function sampleOnPolygon(polygon: CanvasPolygon, x: number, y: number): readonly [number, number] | null { return reach(polygon, x, y) ? [reachX, reachY] : null; }

/** 记录每圈在原角序中的起点和方向，补算时可直接比值。 */
interface RingOrder { readonly first: number; readonly step: number }
interface Piece {
  readonly polygon: CanvasPolygon;
  readonly outer: RingOrder;
  readonly holes?: readonly RingOrder[];
  readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number;
}
function pieceOf(tri: DerivedTriMesh, uv: ArrayLike<number>, f: number): Piece | null {
  if (!tri.triCount[f] || !faceHasCanvasPlace(tri, uv, f)) return null;
  const start = tri.ringStart[f], m = tri.ringStart[f + 1] - start, values = new Float64Array(2 * m);
  const order: RingOrder[] = [], holeAt: number[] = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  forEachFaceRing(tri, f, (a, b) => {
    if (a !== start) holeAt.push(a - start);
    let first = a, uMin = Infinity, vMin = Infinity;
    for (let k = a; k < b; k++) {
      const c = 2 * tri.ringCorner[k], u = uv[c], v = uv[c + 1];
      if (u < uMin || (u === uMin && v < vMin)) { first = k; uMin = u; vMin = v; }
      if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v;
    }
    const count = b - a, step = ringTwiceArea(uv, tri.ringCorner, a, count) > 0 ? 1 : count - 1;
    order.push({ first: first - a, step });
    for (let i = a, k = first - a; i < b; i++, k = (k + step) % count) {
      const c = 2 * tri.ringCorner[a + k], o = 2 * (i - start);
      values[o] = uv[c]; values[o + 1] = uv[c + 1];
    }
  });
  const polygon = holeAt.length ? Object.assign(values, { holeAt: Int32Array.from(holeAt) }) : values;
  return { polygon, outer: order[0], ...(holeAt.length ? { holes: order.slice(1) } : {}), x0, y0, x1, y1 };
}

/** 比较圈界和角的值，无需重排数组。 */
function samePiece(P: Piece | null, tri: DerivedTriMesh, uv: ArrayLike<number>, f: number): boolean {
  if (!P) return !tri.triCount[f] || !faceHasCanvasPlace(tri, uv, f);
  const start = tri.ringStart[f], m = tri.ringStart[f + 1] - start;
  if (!tri.triCount[f] || P.polygon.length !== 2 * m) return false;
  const holes = tri.firstHole ? tri.firstHole[f + 1] - tri.firstHole[f] : 0;
  if (holes !== (P.holes?.length ?? 0)) return false;
  let same = true, ring = 0;
  forEachFaceRing(tri, f, (a, b) => {
    if (!same) return;
    if (ring > 0 && a - start !== P.polygon.holeAt![ring - 1]) { same = false; return; }
    const { first, step } = ring === 0 ? P.outer : P.holes![ring - 1];
    ring++;
    const count = b - a;
    for (let i = a, k = first; i < b; i++, k = (k + step) % count) {
      const c = 2 * tri.ringCorner[a + k], o = 2 * (i - start);
      if (uv[c] !== P.polygon[o] || uv[c + 1] !== P.polygon[o + 1]) { same = false; return; }
    }
  });
  return same;
}

type Box = [number, number, number, number];
const NO_BOX: Box = [0, 0, 0, 0];
/** 索引的一桶多大（格）；一行桶最多几个。 */
const BUCKET = 64, BUCKETS_ACROSS = 1 << 21;

/** 哪些小面的外框碰到哪一桶。 */
class Buckets {
  readonly #faces = new Map<number, number[]>();
  #each(P: Piece, fn: (key: number) => void): void {
    const x0 = Math.max(0, Math.floor(P.x0 / BUCKET)), x1 = Math.floor(P.x1 / BUCKET), y0 = Math.max(0, Math.floor(P.y0 / BUCKET)), y1 = Math.floor(P.y1 / BUCKET);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) fn(y * BUCKETS_ACROSS + x);
  }
  add(f: number, P: Piece): void { this.#each(P, (key) => { const had = this.#faces.get(key); if (had) had.push(f); else this.#faces.set(key, [f]); }); }
  remove(f: number, P: Piece): void {
    this.#each(P, (key) => {
      const had = this.#faces.get(key)!;
      had[had.indexOf(f)] = had[had.length - 1]; had.pop();
      if (!had.length) this.#faces.delete(key);
    });
  }
  at(bx: number, by: number): readonly number[] { return this.#faces.get(by * BUCKETS_ACROSS + bx) ?? NONE; }
}
const NONE: readonly number[] = Object.freeze([]);

/** 一份（基类留着的东西）。补的时候原地改。 */
class Owners implements TexelOwnersOf {
  width = 0; height = 0;
  owner: Uint16Array | Int32Array;
  readonly nobody: number;
  readonly blockFaces: (readonly number[])[];
  readonly #bounds: Box[];
  /** 最后那一份的面的行号 → 它的多边形（没有 = null）、它的块的号（没有位置的也有）、它回到哪张存着的面。 */
  readonly #pieces: (Piece | null)[] = [];
  readonly #blockOfFace: Int32Array;
  readonly #stored: Int32Array;
  readonly #buckets = new Buckets();
  /** 重算一个矩形时，一张小面看过没有（每个矩形换一个数）。 */
  readonly #seen: Int32Array;
  #look = 0;
  #tri: DerivedTriMesh;
  #uv: ArrayLike<number>;
  constructor(tri: DerivedTriMesh, uv: ArrayLike<number>, stored: (face: number) => number) {
    const n = tri.faceRows, ofStored = new Map<number, number>(), faces: number[][] = [];
    this.#tri = tri; this.#uv = uv;
    this.#stored = new Int32Array(n); this.#blockOfFace = new Int32Array(n); this.#seen = new Int32Array(n);
    for (let f = 0; f < n; f++) {
      const from = this.#stored[f] = stored(f);
      let b = from < 0 ? undefined : ofStored.get(from);
      if (b === undefined) { b = faces.length; faces.push([]); if (from >= 0) ofStored.set(from, b); }
      this.#blockOfFace[f] = b;
      const P = pieceOf(tri, uv, f);
      this.#pieces.push(P);
      if (P) { faces[b].push(f); this.#buckets.add(f, P); }
    }
    this.blockFaces = faces.map((x) => Object.freeze(x));
    this.nobody = faces.length;
    this.#bounds = faces.map((x) => this.#boxOf(x));
    const [width, height] = this.#extent();
    if (width * height > TEXEL_OWNERS_MAX_CELLS) throw new RangeError(`texel owners: this column spans ${width} × ${height} cells (more than ${TEXEL_OWNERS_MAX_CELLS})`);
    this.width = width; this.height = height; this.owner = this.#blank(width * height);
    for (let y = 0; y < height; y += BUCKET) this.#fill(0, y, width, Math.min(height, y + BUCKET));
  }
  /** 一张没填的图：号（连「没人」在内）装得进 16 位就用 16 位。补的时候块数不变，所以一份从头到尾是同一种。 */
  #blank(cells: number): Uint16Array | Int32Array { return this.nobody <= 0xffff ? new Uint16Array(cells) : new Int32Array(cells); }
  /** 占着的范围（定义 ⑤）。 */
  #extent(): [number, number] {
    let u = 0, v = 0;
    for (const P of this.#pieces) if (P) { if (P.x1 > u) u = P.x1; if (P.y1 > v) v = P.y1; }
    return [Math.ceil(u), Math.ceil(v)];
  }
  #boxOf(faces: readonly number[]): Box {
    if (!faces.length) return NO_BOX;
    const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const f of faces) { const P = this.#pieces[f]!; b[0] = Math.min(b[0], P.x0); b[1] = Math.min(b[1], P.y0); b[2] = Math.max(b[2], P.x1); b[3] = Math.max(b[3], P.y1); }
    return b;
  }
  /** [x0, x1) × [y0, y1) 里的格照手上的多边形从头算（定义 ④）。 */
  #fill(x0: number, y0: number, x1: number, y1: number): void {
    const { owner, width, nobody } = this, w = x1 - x0, score = new Float64Array(w * (y1 - y0)), look = ++this.#look;
    for (let y = y0; y < y1; y++) owner.fill(nobody, y * width + x0, y * width + x1);
    for (let by = Math.floor(y0 / BUCKET); by * BUCKET < y1; by++) for (let bx = Math.floor(x0 / BUCKET); bx * BUCKET < x1; bx++) for (const f of this.#buckets.at(bx, by)) {
      if (this.#seen[f] === look) continue;
      this.#seen[f] = look;
      const P = this.#pieces[f]!, b = this.#blockOfFace[f], first = this.blockFaces[b][0];
      const u0 = Math.max(x0, Math.floor(P.x0)), u1 = Math.min(x1, Math.ceil(P.x1)), v0 = Math.max(y0, Math.floor(P.y0)), v1 = Math.min(y1, Math.ceil(P.y1));
      for (let y = v0; y < v1; y++) for (let x = u0; x < u1; x++) {
        if (!reach(P.polygon, x, y)) continue;
        const at = y * width + x, s = (y - y0) * w + x - x0, had = owner[at];
        if (had === nobody || reachD < score[s] || (reachD === score[s] && first < this.blockFaces[had][0])) { owner[at] = b; score[s] = reachD; }
      }
    }
  }
  /** 补（文件头「听谁、怎么补」）。补不了 = false，这一份从此不作数，基类从头算。 */
  update(tri: DerivedTriMesh, uv: ArrayLike<number>, stored: (face: number) => number): boolean {
    const n = this.#stored.length, changed: number[] = [], blocks = new Set<number>();
    if (tri.faceRows !== n) return false;
    for (let f = 0; f < n; f++) {
      if (stored(f) !== this.#stored[f]) return false;
      if (!samePiece(this.#pieces[f], tri, uv, f)) { changed.push(f); blocks.add(this.#blockOfFace[f]); }
    }
    this.#tri = tri; this.#uv = uv;
    if (!changed.length) return true;
    const boxes = [...blocks].map((b) => this.#bounds[b]);   // 旧的外框
    for (const f of changed) {
      const was = this.#pieces[f], now = this.#pieces[f] = pieceOf(tri, uv, f);
      if (was) this.#buckets.remove(f, was);
      if (now) this.#buckets.add(f, now);
    }
    const faces = new Map<number, number[]>([...blocks].map((b) => [b, []]));
    for (let f = 0; f < n; f++) if (this.#pieces[f]) faces.get(this.#blockOfFace[f])?.push(f);
    for (const [b, fs] of faces) { this.blockFaces[b] = Object.freeze(fs); boxes.push(this.#bounds[b] = this.#boxOf(fs)); }
    const [width, height] = this.#extent();
    if (width * height > TEXEL_OWNERS_MAX_CELLS) return false;
    const rects = boxes.map((b): Box => [Math.max(0, Math.floor(b[0])), Math.max(0, Math.floor(b[1])), Math.min(width, Math.ceil(b[2])), Math.min(height, Math.ceil(b[3]))]).filter((r) => r[0] < r[2] && r[1] < r[3]);
    if (rects.reduce((sum, r) => sum + (r[2] - r[0]) * (r[3] - r[1]), 0) > width * height) return false;
    if (width !== this.width || height !== this.height) {
      const owner = this.#blank(width * height), w = Math.min(width, this.width), h = Math.min(height, this.height);
      for (let y = 0; y < h; y++) { owner.set(this.owner.subarray(y * this.width, y * this.width + w), y * width); owner.fill(this.nobody, y * width + w, (y + 1) * width); }
      owner.fill(this.nobody, h * width);
      this.owner = owner; this.width = width; this.height = height;
    }
    for (const r of rects) this.#fill(...r);
    return true;
  }
  blockOf(face: number): number { return this.#pieces[face] ? this.#blockOfFace[face] : -1; }
  boundsOf(block: number): readonly [number, number, number, number] { return this.#bounds[block]; }
  polygonOn(face: number): CanvasPolygon | null { return this.#pieces[face]?.polygon ?? null; }
  blockAt(x: number, y: number): number {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= this.width || y >= this.height) return -1;
    const b = this.owner[y * this.width + x];
    return b === this.nobody ? -1 : b;
  }
  sample(x: number, y: number): TexelSample | null {
    const b = this.blockAt(x, y);
    if (b < 0) return null;
    let best = Infinity, face = -1, u = 0, v = 0;
    for (const f of this.blockFaces[b]) {
      const P = this.#pieces[f]!;
      if (P.x0 >= x + 1 || P.x1 <= x || P.y0 >= y + 1 || P.y1 <= y || !reach(P.polygon, x, y) || reachD >= best) continue;
      best = reachD; face = f; u = reachX; v = reachY;
      if (best < 0) break;
    }
    return { face, u, v };
  }
  positionOn(face: number, u: number, v: number): readonly [number, number, number] | null { return this.blockOf(face) < 0 ? null : positionOnFace(this.#tri, this.#uv, face, u, v); }
}

/** 拍成普通 JSON（名单对账用）：范围、每一块的小面和它们的多边形、每一格归谁（连着一样的并成一段）、每张小面的每个角和正中的空间位置（补的那一半照这个比）。
 *  取样点不拍：它是多边形和格的纯函数。 */
function photoOf(v: TexelOwnersOf | string | null): Json {
  if (v === null || typeof v === "string") return v;
  const runs: number[] = [];
  for (let i = 0, n = v.owner.length; i < n; ) { let j = i; while (j < n && v.owner[j] === v.owner[i]) j++; runs.push(v.owner[i], j - i); i = j; }
  const positions: Json[] = v.blockFaces.map((faces) => faces.map((f) => {
    const P = v.polygonOn(f)!, m = P.length >> 1, out: number[] = [];
    let mu = 0, mv = 0;
    for (let k = 0; k < m; k++) { mu += P[2 * k] / m; mv += P[2 * k + 1] / m; }
    for (let k = 0; k <= m; k++) { const q = k < m ? v.positionOn(f, P[2 * k], P[2 * k + 1]) : v.positionOn(f, mu, mv); if (q) out.push(q[0], q[1], q[2]); }
    return out;
  }));
  return { width: v.width, height: v.height, polygons: v.blockFaces.map((x) => x.map((f) => { const p = v.polygonOn(f)!; return p.holeAt ? { points: Array.from(p), holeAt: Array.from(p.holeAt) } : Array.from(p); })), blockFaces: v.blockFaces.map((x) => [...x]), owner: runs, positions };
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
        for (const c of columns) if (all.some((k) => k.kind.touched(a, c))) mark(keyOf(g, c), "patch");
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
  #inputs(key: string, read: DerivedDataRead): { readonly tri: DerivedTriMesh | string; readonly uv: ArrayLike<number>; stored(face: number): number } | null {
    const asset = assetOf(key), type = this.#r.has(asset) ? geometryTypeName(this.#r, asset) : null;
    if (type === null || !Object.hasOwn(this.#kinds, type)) return null;
    const k = this.#kinds[type], d = read(this.#attributes, asset), uv = k.kind.column(d.final, columnOf(key));
    return uv ? { tri: read(k.tris, asset), uv, stored: (f) => { const origin = d.origin("final", "face"); return origin ? (f < origin.length ? origin[f] : -1) : f; } } : null;
  }
  protected compute(key: string, read: DerivedDataRead): TexelOwnersOf | string | null {
    const asset = assetOf(key);
    if (this.#r.has(asset)) { let s = this.#asked.get(asset); if (!s) this.#asked.set(asset, s = new Set()); s.add(columnOf(key)); }
    const i = this.#inputs(key, read);
    if (!i) return null;
    if (typeof i.tri === "string") return i.tri;
    try { return new Owners(i.tri, i.uv, i.stored); } catch (e) { return whyOf(e); }
  }
  protected patch(key: string, value: TexelOwnersOf | string | null, read: DerivedDataRead): boolean {
    if (!(value instanceof Owners)) return false;
    const i = this.#inputs(key, read);
    return !!i && typeof i.tri !== "string" && value.update(i.tri, i.uv, i.stored);
  }
  protected photo(v: TexelOwnersOf | string | null): Json { return photoOf(v); }
}
