// src/systems/paint/base/tips-on-surface.ts —— 一段笔尖 × 现在的表面 → 每个 texel 吃多少，写进一块笔迹缓冲。
// created 2026-12-16 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 2 刀）：从 ../commands.ts 第 ④ 段原样搬来的算法（第 11、59、86 刀写的），
//   只有进出换了——原来交回一串总数，现在照着一块缓冲读、写（TexelCoverage）。
// 算「一段笔尖吃到哪些 texel、各吃多少」全仓只有这一份：整笔一次算、一段一段接着算、尾巴、从头重算，都叫 coverTips。
// 一颗笔尖一颗笔尖来，不拼「一批格」的单子（绘制返工工单第 27 刀，2026-12-17 Claude Opus 5.5）：这颗笔尖够得着的每张面，照它在画布上的方框一格一格走，当场算这一格吃多少（小库 tip-coverage 的 tipEats），
//   放进这颗笔尖自己的暂存里取大的（OneTip）；这颗走完再并进缓冲（max 或者 over）。所以分几段算和一次算逐位一样：一颗的结果只看它自己和已经攒了多少。
//   1 格宽的像素笔没有球：落着的那一格直接并进缓冲，不经暂存。
// 像素笔（texel 的映射第 6 刀，2026-12-16 Claude Opus 5.5；ai-docs/20261216-render-correctness-and-precision.md「第 6 刀的工单」）：
//   · 笔尖落在哪一格，那一格一定画上：离笔尖最近的那个三角形上最近的一点取的格（texelInTriangle，和画面上取的是同一格）。不经过空间里的球。
//   · pixelSize = 笔几格宽。1 格 = 只有那一格。比 1 格大 = 再加空间里的一个球，半径 = 格数的一半 × 落点那里一个 texel 实际多长（texelLengthInTriangle）；单子里写的半径只用来找落点。
//     没给 pixelSize（脚本直接给球）= 那一格，加单子里写的那个球。
//   · 一颗一颗各算各的：一笔拆成几条命令和放在一条里一样。
// 够得着就画（绘制返工工单第 13 刀，2026-12-16 Claude Opus 5.5；user 12-17：「同意」）：一张面够得着、又在笔里面的格就画，几张面够得着同一格 = 取大的。不问「每一格归谁」，和显卡的那一份同一条规矩。
//   够不够得着、取样点在哪 = src/derived-data/texel-owners 文件头 ②③，叫它导出的纯函数。这之前只画归这张面的格：两张面共用一格时，不是主人的那张面上看得到、画不进。
// 纯函数：不认识一笔的开和收、命令、画、图层。表面由叫的人递，只在这一次调用里用。
import { TIP_STRIDE, accumulate, prepareTips, tipEats, type TipShape } from "../../../utilities/tip-coverage/index.ts";
import { ringHasPlace } from "../../../utilities/place-on-canvas/index.ts";
import type { DerivedTriMesh } from "../../../derived-data/tri-mesh/index.ts";
import { positionOnFace, sampleOnPolygon } from "../../../derived-data/texel-owners/index.ts";
import { texelInTriangle, texelLengthInTriangle, type PaintFinalSurface } from "../reads.ts";

/** 一块笔迹缓冲给算的人看的两样：一个 texel 攒到现在多少（0–32768 的整数，小库的 COVERAGE_ONE = 吃满）、换成新的总数。 */
export interface TexelCoverage { at(x: number, y: number): number; put(x: number, y: number, units: number): void }

/** 一支笔在表面上的样子：小库的那几样，加上像素笔几格宽（不是像素笔、没给 = null）。 */
export interface StrokeTipShape extends TipShape { readonly pixelSize: number | null }

/** distance2ToTriangle 上一次的最近点 = a + v·(b − a) + w·(c − a)。 */
let nearV = 0, nearW = 0;
/** 点 p 到三角形 abc 上最近的一点有多远的平方（Ericson, Real-Time Collision Detection 5.1.5）。 */
function distance2ToTriangle(px: number, py: number, pz: number, P: Float64Array, a: number, b: number, c: number): number {
  const ax = P[a], ay = P[a + 1], az = P[a + 2], abx = P[b] - ax, aby = P[b + 1] - ay, abz = P[b + 2] - az, acx = P[c] - ax, acy = P[c + 1] - ay, acz = P[c + 2] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let qx: number, qy: number, qz: number;
  const at = (v: number, w: number): void => { nearV = v; nearW = w; qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w; };
  at(0, 0);
  if (!(d1 <= 0 && d2 <= 0)) {
    const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) at(1, 0);
    else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) at(d1 / (d1 - d3), 0);
      else {
        const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) at(0, 1);
        else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) at(0, d2 / (d2 - d6));
          else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); at(1 - w, w); }
            else { const den = 1 / (va + vb + vc); at(vb * den, vc * den); }
          }
        }
      }
    }
  }
  const dx = px - qx!, dy = py - qy!, dz = pz - qz!;
  return dx * dx + dy * dy + dz * dz;
}

/** 算数的笔尖：球心、半径都是有限的数，半径和浓度是正的（小库的定义里别的笔尖不吃任何格）。 */
export function liveTips(tips: Float64Array): number[] {
  const out: number[] = [];
  for (let i = 0; i + TIP_STRIDE <= tips.length; i += TIP_STRIDE) if (Number.isFinite(tips[i]) && Number.isFinite(tips[i + 1]) && Number.isFinite(tips[i + 2]) && tips[i + 3] > 0 && Number.isFinite(tips[i + 3]) && tips[i + 4] > 0) out.push(i);
  return out;
}

/** 笔尖碰到的面（最后那一份的面的行号 → 碰到它的「笔尖、三角形」一对一对）。碰到 = 笔尖的球心到三角形最近的一点不到半径。 */
export function touchedFaces(mesh: DerivedTriMesh, tips: Float64Array, live: readonly number[]): Map<number, number[]> {
  const out = new Map<number, number[]>(), P = mesh.position;
  // 全部笔尖的外框：先筛掉离得远的面
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const i of live) { const r = tips[i + 3]; x0 = Math.min(x0, tips[i] - r); y0 = Math.min(y0, tips[i + 1] - r); z0 = Math.min(z0, tips[i + 2] - r); x1 = Math.max(x1, tips[i] + r); y1 = Math.max(y1, tips[i + 1] + r); z1 = Math.max(z1, tips[i + 2] + r); }
  // 剩下的：笔尖照 x 排好，一张面只和外框碰得到它的那几颗笔尖量距离，不是每张面 × 每颗笔尖
  const byX = [...live].sort((a, b) => tips[a] - tips[b]), widest = live.reduce((r, i) => Math.max(r, tips[i + 3]), 0), close: number[] = [];
  /** 头一颗 x 不小于 v 的笔尖在 byX 里的位置。 */
  const firstFrom = (v: number): number => { let lo = 0, hi = byX.length; while (lo < hi) { const mid = (lo + hi) >>> 1; if (tips[byX[mid]] < v) lo = mid + 1; else hi = mid; } return lo; };
  for (let f = 0; f < mesh.faceRows; f++) {
    const s = mesh.ringStart[f], e = mesh.ringStart[f + 1];
    if (e - s < 3 || mesh.triCount[f] === 0) continue;
    let fx0 = Infinity, fy0 = Infinity, fz0 = Infinity, fx1 = -Infinity, fy1 = -Infinity, fz1 = -Infinity;
    for (let j = s; j < e; j++) { const p = 3 * mesh.ringPoint[j]; fx0 = Math.min(fx0, P[p]); fy0 = Math.min(fy0, P[p + 1]); fz0 = Math.min(fz0, P[p + 2]); fx1 = Math.max(fx1, P[p]); fy1 = Math.max(fy1, P[p + 1]); fz1 = Math.max(fz1, P[p + 2]); }
    if (fx0 > x1 || fx1 < x0 || fy0 > y1 || fy1 < y0 || fz0 > z1 || fz1 < z0) continue;
    close.length = 0;
    for (let q = firstFrom(fx0 - widest); q < byX.length && tips[byX[q]] - widest <= fx1; q++) {
      const i = byX[q], r = tips[i + 3], x = tips[i], y = tips[i + 1], z = tips[i + 2];
      if (!(fx0 > x + r || fx1 < x - r || fy0 > y + r || fy1 < y - r || fz0 > z + r || fz1 < z - r)) close.push(i);
    }
    if (!close.length) continue;
    close.sort((a, b) => a - b);   // 交出去的先后 = 单子的先后
    let pairs: number[] | undefined;
    for (let k = mesh.triStart[f], ke = k + mesh.triCount[f]; k < ke; k++) {
      const a = 3 * mesh.ringPoint[s + mesh.tri[3 * k]], b = 3 * mesh.ringPoint[s + mesh.tri[3 * k + 1]], c = 3 * mesh.ringPoint[s + mesh.tri[3 * k + 2]];
      for (const i of close) {
        const r = tips[i + 3];
        if (distance2ToTriangle(tips[i], tips[i + 1], tips[i + 2], P, a, b, c) < r * r) (pairs ??= []).push(i, k);
      }
    }
    if (pairs) out.set(f, pairs);
  }
  return out;
}

/** 一颗笔尖落在哪：离它最近的那个三角形（最后那一份的面 f）；最近的那一点取的格 at、那里一个 texel 实际多长（这张面在这一列上没有位置 = 都是 null）。 */
interface Landing { readonly f: number; readonly at: readonly [number, number] | null; readonly texel: number | null }
/** 每颗碰到了面的笔尖（单子里的下标）落在哪。touched = touchedFaces 交的。 */
function landingsOf(surface: PaintFinalSurface, tips: Float64Array, touched: ReadonlyMap<number, readonly number[]>): Map<number, Landing> {
  const { mesh } = surface, uv = surface.uv!, P = mesh.position, near = new Map<number, Landing & { readonly d: number }>();
  for (const [f, pairs] of touched) {
    const s = mesh.ringStart[f], placed = ringHasPlace(uv, mesh.ringCorner, s, mesh.ringStart[f + 1] - s);
    for (let q = 0; q < pairs.length; q += 2) {
      const i = pairs[q], k = pairs[q + 1], j0 = s + mesh.tri[3 * k], j1 = s + mesh.tri[3 * k + 1], j2 = s + mesh.tri[3 * k + 2], p0 = mesh.ringPoint[j0], p1 = mesh.ringPoint[j1], p2 = mesh.ringPoint[j2];
      const d = distance2ToTriangle(tips[i], tips[i + 1], tips[i + 2], P, 3 * p0, 3 * p1, 3 * p2), had = near.get(i);
      if (had && (had.d < d || (had.d === d && (had.at !== null || !placed)))) continue;   // 一样近（正好在两张面共用的边上）= 先碰到的；有位置的优先
      const c0 = mesh.ringCorner[j0], c1 = mesh.ringCorner[j1], c2 = mesh.ringCorner[j2];
      near.set(i, placed ? { d, f, at: texelInTriangle(uv, c0, c1, c2, nearV, nearW), texel: texelLengthInTriangle(P, p0, p1, p2, uv, c0, c1, c2) } : { d, f, at: null, texel: null });
    }
  }
  return near;
}
type PixelShape = Pick<StrokeTipShape, "pixel" | "pixelSize">;
/** 一格宽的像素笔：只有落着的那一格，没有球。 */
const onlyLandings = (shape: PixelShape): boolean => shape.pixel && shape.pixelSize !== null && shape.pixelSize <= 1;
/** 这一段笔尖真正要算的样子：半径换好的单子（不用换 = 原样）、球碰到的面、像素笔每颗落在哪（不是像素笔 = 空）。 */
function reachOf(surface: PaintFinalSurface, tips: Float64Array, shape: PixelShape): { readonly tips: Float64Array; readonly touched: ReadonlyMap<number, readonly number[]>; readonly landings: ReadonlyMap<number, Landing> } {
  const touched = touchedFaces(surface.mesh, tips, liveTips(tips));
  if (!shape.pixel) return { tips, touched, landings: new Map() };
  const landings = landingsOf(surface, tips, touched);
  if (onlyLandings(shape)) return { tips, touched: new Map(), landings };
  if (shape.pixelSize === null) return { tips, touched, landings };
  const sized = tips.slice();
  for (const [i, l] of landings) if (l.texel !== null) sized[i + 3] = (shape.pixelSize / 2) * l.texel;
  return { tips: sized, touched: touchedFaces(surface.mesh, sized, liveTips(sized)), landings };
}
/** 这一段笔尖会画到哪几张面（最后那一份的行号；没有位置的也算，由叫的人去铺）：球碰到的，加上像素笔落着的。 */
export function facesUnderTips(surface: PaintFinalSurface, tips: Float64Array, shape: PixelShape): Set<number> {
  const r = reachOf(surface, tips, shape);
  return new Set([...r.touched.keys(), ...[...r.landings.values()].map((l) => l.f)]);
}

/** 一颗笔尖在一个三角形上，在画布上最多够得着的方框（格；[x0, y0, x1, y1]，含两头）。三角形在画布上没有面积 = null。
 *  三角形所在的平面上，空间里的位置 → 画布上的位置是一个仿射的对应；球和平面相交的那个圆盘（半径不超过笔尖的半径）在画布上落在
 *  「球心投到平面上的那一点在画布上的位置 ± 半径 × 这个对应每一行的长度」这个方框里。再往外放一格。 */
export function reachOnCanvas(mesh: DerivedTriMesh, uv: ArrayLike<number>, f: number, k: number, cx: number, cy: number, cz: number, radius: number): [number, number, number, number] | null {
  const s = mesh.ringStart[f], P = mesh.position;
  const j0 = s + mesh.tri[3 * k], j1 = s + mesh.tri[3 * k + 1], j2 = s + mesh.tri[3 * k + 2];
  const a = 3 * mesh.ringPoint[j0], b = 3 * mesh.ringPoint[j1], c = 3 * mesh.ringPoint[j2];
  const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
  const u0 = uv[2 * mesh.ringCorner[j0]], v0 = uv[2 * mesh.ringCorner[j0] + 1], du1 = uv[2 * mesh.ringCorner[j1]] - u0, dv1 = uv[2 * mesh.ringCorner[j1] + 1] - v0, du2 = uv[2 * mesh.ringCorner[j2]] - u0, dv2 = uv[2 * mesh.ringCorner[j2] + 1] - v0;
  // 平面上的一点 = a + s·e1 + t·e2；(s, t) = G⁻¹ · (e1·d, e2·d)，d = 这一点 − a
  const g11 = e1x * e1x + e1y * e1y + e1z * e1z, g12 = e1x * e2x + e1y * e2y + e1z * e2z, g22 = e2x * e2x + e2y * e2y + e2z * e2z, det = g11 * g22 - g12 * g12;
  if (!(det > 0) || !Number.isFinite(u0 + v0 + du1 + dv1 + du2 + dv2)) return null;
  // s 对 d 的那一行 = (g22·e1 − g12·e2) / det，t 的那一行 = (g11·e2 − g12·e1) / det
  const sx = (g22 * e1x - g12 * e2x) / det, sy = (g22 * e1y - g12 * e2y) / det, sz = (g22 * e1z - g12 * e2z) / det;
  const tx = (g11 * e2x - g12 * e1x) / det, ty = (g11 * e2y - g12 * e1y) / det, tz = (g11 * e2z - g12 * e1z) / det;
  // 画布上的位置对 d 的两行
  const ux = du1 * sx + du2 * tx, uy = du1 * sy + du2 * ty, uz = du1 * sz + du2 * tz, vx = dv1 * sx + dv2 * tx, vy = dv1 * sy + dv2 * ty, vz = dv1 * sz + dv2 * tz;
  const dx = cx - P[a], dy = cy - P[a + 1], dz = cz - P[a + 2];
  const cu = u0 + ux * dx + uy * dy + uz * dz, cv = v0 + vx * dx + vy * dy + vz * dz;
  const ru = radius * Math.sqrt(ux * ux + uy * uy + uz * uz), rv = radius * Math.sqrt(vx * vx + vy * vy + vz * vz);
  return [Math.floor(cu - ru) - 1, Math.floor(cv - rv) - 1, Math.floor(cu + ru) + 1, Math.floor(cv + rv) + 1];
}

/** 一颗笔尖自己的暂存：它在每一格上吃多少（几张面够得着同一格 = 留大的）。一块一块按需要开，并走之后清成 0、留着给下一颗用。 */
export class OneTip {
  readonly #used = new Map<number, Patch>();
  readonly #spare: Patch[] = [];
  /** 这一格吃这么多（eaten > 0）。 */
  keep(x: number, y: number, eaten: number): void {
    const px = x >> PATCH_BITS, py = y >> PATCH_BITS, key = py * 65536 + px, cx = x & PATCH_MASK, cy = y & PATCH_MASK;
    let p = this.#used.get(key);
    if (!p) { this.#used.set(key, p = this.#spare.pop() ?? { units: new Uint16Array(PATCH * PATCH), x: 0, y: 0, x0: 0, y0: 0, x1: 0, y1: 0 }); p.x = px * PATCH; p.y = py * PATCH; p.x0 = p.x1 = cx; p.y0 = p.y1 = cy; }
    const o = (cy << PATCH_BITS) | cx;
    if (eaten > p.units[o]) p.units[o] = eaten;
    if (cx < p.x0) p.x0 = cx; else if (cx > p.x1) p.x1 = cx;
    if (cy < p.y0) p.y0 = cy; else if (cy > p.y1) p.y1 = cy;
  }
  /** 吃到的每一格交一次，交完是空的。 */
  drain(each: (x: number, y: number, eaten: number) => void): void {
    for (const p of this.#used.values()) {
      for (let cy = p.y0; cy <= p.y1; cy++) for (let cx = p.x0; cx <= p.x1; cx++) { const o = (cy << PATCH_BITS) | cx, v = p.units[o]; if (v) { p.units[o] = 0; each(p.x + cx, p.y + cy, v); } }
      this.#spare.push(p);
    }
    this.#used.clear();
  }
  get bytes(): number { return (this.#used.size + this.#spare.length) * PATCH * PATCH * 2; }
}
const PATCH_BITS = 6, PATCH = 1 << PATCH_BITS, PATCH_MASK = PATCH - 1;
/** 暂存的一块：左上角在画布上的哪一格，写过的格在块里的范围（含两头）。 */
interface Patch { readonly units: Uint16Array; x: number; y: number; x0: number; y0: number; x1: number; y1: number }

/** 一颗笔尖在一张面上要走的格：面的行号、它的一圈在画布上的位置（这张面的几颗笔尖共用）、方框（格，含两头，裁在这张面占着的范围里）。 */
interface TipOnFace { readonly f: number; readonly polygon: Float64Array; x0: number; y0: number; x1: number; y1: number }
/** 每颗笔尖（单子里的下标）够得着的、有位置的面。方框 = 它碰到的这张面的几个三角形各自的方框并起来。 */
function facesOfTips({ mesh, uv }: PaintFinalSurface, tips: Float64Array, touched: ReadonlyMap<number, readonly number[]>): Map<number, TipOnFace[]> {
  const out = new Map<number, TipOnFace[]>();
  for (const [f, pairs] of touched) {
    const s = mesh.ringStart[f], n = mesh.ringStart[f + 1] - s;
    if (!ringHasPlace(uv!, mesh.ringCorner, s, n)) continue;   // 没铺成的
    const polygon = new Float64Array(2 * n), mine = new Map<number, TipOnFace>();
    let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
    for (let j = 0; j < n; j++) { const c = 2 * mesh.ringCorner[s + j], u = polygon[2 * j] = uv![c], v = polygon[2 * j + 1] = uv![c + 1]; u0 = Math.min(u0, u); v0 = Math.min(v0, v); u1 = Math.max(u1, u); v1 = Math.max(v1, v); }
    const fx0 = Math.max(0, Math.floor(u0)), fy0 = Math.max(0, Math.floor(v0)), fx1 = Math.ceil(u1) - 1, fy1 = Math.ceil(v1) - 1;
    for (let q = 0; q < pairs.length; q += 2) {
      const i = pairs[q], box = reachOnCanvas(mesh, uv!, f, pairs[q + 1], tips[i], tips[i + 1], tips[i + 2], tips[i + 3]);
      if (!box) continue;
      const x0 = Math.max(fx0, box[0]), y0 = Math.max(fy0, box[1]), x1 = Math.min(fx1, box[2]), y1 = Math.min(fy1, box[3]), had = mine.get(i);
      if (x0 > x1 || y0 > y1) continue;
      if (had) { had.x0 = Math.min(had.x0, x0); had.y0 = Math.min(had.y0, y0); had.x1 = Math.max(had.x1, x1); had.y1 = Math.max(had.y1, y1); }
      else mine.set(i, { f, polygon, x0, y0, x1, y1 });
    }
    for (const [i, on] of mine) { const had = out.get(i); if (had) had.push(on); else out.set(i, [on]); }
  }
  return out;
}

/** 这一段笔尖接着攒进 into：at 答一格攒到现在多少，put 换成新的总数（只叫变多了的格）。scratch = 一颗笔尖的暂存（来回用；进来、出去都是空的）。 */
export function coverTips(surface: PaintFinalSurface, given: Float64Array, shape: StrokeTipShape, into: TexelCoverage, scratch: OneTip): void {
  if (!surface.uv || !liveTips(given).length) return;
  const { mesh, uv } = surface, { tips, touched, landings } = reachOf(surface, given, shape), faces = facesOfTips(surface, tips, touched), prepared = prepareTips(tips, shape);
  const add = (x: number, y: number, eaten: number): void => { const had = into.at(x, y), now = accumulate(had, eaten, shape.accumulate); if (now > had) into.put(x, y, now); };
  for (let k = 0; k < prepared.count; k++) {
    const i = prepared.source[k] * TIP_STRIDE, on = faces.get(i), at = landings.get(i)?.at, sits = at && at[0] >= 0 && at[1] >= 0 ? at : null;   // sits = 像素笔落着的那一格：球照不到它也算
    if (!on) { if (sits) add(sits[0], sits[1], prepared.alpha[k]); continue; }
    for (const { f, polygon, x0, y0, x1, y1 } of on) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const sample = sampleOnPolygon(polygon, x, y), where = sample && positionOnFace(mesh, uv, f, sample[0], sample[1]);
      if (!where) continue;
      const eaten = tipEats(prepared, k, shape.pixel, where[0], where[1], where[2]);
      if (eaten) scratch.keep(x, y, eaten);
    }
    if (sits) scratch.keep(sits[0], sits[1], prepared.alpha[k]);
    scratch.drain(add);
  }
}
