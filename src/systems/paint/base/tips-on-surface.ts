// src/systems/paint/base/tips-on-surface.ts —— 一段笔尖 × 现在的表面 → 每个 texel 吃多少，写进一块笔迹缓冲。
// created 2026-12-16 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 2 刀）：从 ../commands.ts 第 ④ 段原样搬来的算法（第 11、59、86 刀写的），
//   只有进出换了——原来交回一串总数，现在照着一块缓冲读、写（TexelCoverage）。
// 算「一段笔尖吃到哪些 texel、各吃多少」全仓只有这一份：整笔一次算、一段一段接着算、尾巴、从头重算，都叫 coverTips。
// 分几段算和一次算逐位一样：一段只看自己的笔尖碰到的 texel，已经攒了多少从缓冲里读出来当小库 tip-coverage 的 from。
// 像素笔（texel 的映射第 6 刀，2026-12-16 Claude Opus 5.5；ai-docs/20261216-render-correctness-and-precision.md「第 6 刀的工单」）：
//   · 笔尖落在哪一格，那一格一定画上：离笔尖最近的那个三角形上最近的一点取的格（texelInTriangle，和画面上取的是同一格）。不经过空间里的球。
//   · pixelSize = 笔几格宽。1 格 = 只有那一格。比 1 格大 = 再加空间里的一个球，半径 = 格数的一半 × 落点那里一个 texel 实际多长（texelLengthInTriangle）；单子里写的半径只用来找落点。
//     没给 pixelSize（脚本直接给球）= 那一格，加单子里写的那个球。
//   · 一颗一颗各算各的：一笔拆成几条命令和放在一条里一样。
// 纯函数：不认识一笔的开和收、命令、画、图层。表面和「每一格归谁」由叫的人递，只在这一次调用里用。
import { TIP_STRIDE, coverageUnits, groupCells, prepareTips, type TipShape } from "../../../utilities/tip-coverage/index.ts";
import { ringHasPlace } from "../../../utilities/place-on-canvas/index.ts";
import type { DerivedTriMesh } from "../../../derived-data/tri-mesh/index.ts";
import type { TexelOwnersOf } from "../../../derived-data/texel-owners/index.ts";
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
  for (let f = 0; f < mesh.faceRows; f++) {
    const s = mesh.ringStart[f], e = mesh.ringStart[f + 1];
    if (e - s < 3 || mesh.triCount[f] === 0) continue;
    let fx0 = Infinity, fy0 = Infinity, fz0 = Infinity, fx1 = -Infinity, fy1 = -Infinity, fz1 = -Infinity;
    for (let j = s; j < e; j++) { const p = 3 * mesh.ringPoint[j]; fx0 = Math.min(fx0, P[p]); fy0 = Math.min(fy0, P[p + 1]); fz0 = Math.min(fz0, P[p + 2]); fx1 = Math.max(fx1, P[p]); fy1 = Math.max(fy1, P[p + 1]); fz1 = Math.max(fz1, P[p + 2]); }
    if (fx0 > x1 || fx1 < x0 || fy0 > y1 || fy1 < y0 || fz0 > z1 || fz1 < z0) continue;
    let pairs: number[] | undefined;
    for (let k = mesh.triStart[f], ke = k + mesh.triCount[f]; k < ke; k++) {
      const a = 3 * mesh.ringPoint[s + mesh.tri[3 * k]], b = 3 * mesh.ringPoint[s + mesh.tri[3 * k + 1]], c = 3 * mesh.ringPoint[s + mesh.tri[3 * k + 2]];
      for (const i of live) {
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
function reachOnCanvas(mesh: DerivedTriMesh, uv: ArrayLike<number>, f: number, k: number, cx: number, cy: number, cz: number, radius: number): [number, number, number, number] | null {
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

/** 第 p 块多边形自己的 texel 里，落在这些方框（x0、y0、x1、y1 四个一组，含两头）里的，每个交一次（绘制工单第 59 刀）。
 *  方框有整支笔那么大，一张 face 一个 chart 时里面绝大部分是别的 face 的 texel，所以先裁到这块多边形占着的范围；
 *  几个方框叠在一起的地方只扫一遍：先在一张和它们的外框一样大的标记上并起来。（不拿外框当方框用：一条斜的长线在一张大 face 上，外框里绝大部分是空的。） */
function texelsNear(owners: TexelOwnersOf, p: number, boxes: readonly number[], each: (x: number, y: number) => void): void {
  const P = owners.polygons[p], W = owners.width;
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (let k = 0; k < P.length; k += 2) { u0 = Math.min(u0, P[k]); u1 = Math.max(u1, P[k]); v0 = Math.min(v0, P[k + 1]); v1 = Math.max(v1, P[k + 1]); }
  const cx0 = Math.max(0, Math.floor(u0)), cy0 = Math.max(0, Math.floor(v0)), cx1 = Math.min(W, Math.ceil(u1)) - 1, cy1 = Math.min(owners.height, Math.ceil(v1)) - 1;
  const clipped: number[] = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < boxes.length; i += 4) {
    const ax = Math.max(cx0, boxes[i]), ay = Math.max(cy0, boxes[i + 1]), bx = Math.min(cx1, boxes[i + 2]), by = Math.min(cy1, boxes[i + 3]);
    if (ax > bx || ay > by) continue;
    clipped.push(ax, ay, bx, by);
    x0 = Math.min(x0, ax); y0 = Math.min(y0, ay); x1 = Math.max(x1, bx); y1 = Math.max(y1, by);
  }
  if (!clipped.length) return;
  const w = x1 - x0 + 1, marked = new Uint8Array(w * (y1 - y0 + 1));
  for (let i = 0; i < clipped.length; i += 4) for (let y = clipped[i + 1]; y <= clipped[i + 3]; y++) marked.fill(1, (y - y0) * w + clipped[i] - x0, (y - y0) * w + clipped[i + 2] - x0 + 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (marked[(y - y0) * w + x - x0] && owners.owner[y * W + x] === p) each(x, y);
}

/** 这一段笔尖接着 from 攒，攒出来的总数写进 into（from 和 into 可以是同一块）。吃到的每个 texel 写一次，没吃到的不碰。 */
export function coverTips(surface: PaintFinalSurface, owners: TexelOwnersOf, given: Float64Array, shape: StrokeTipShape, from: Pick<TexelCoverage, "at">, into: Pick<TexelCoverage, "put">): void {
  if (!surface.uv || !liveTips(given).length) return;
  const { tips, touched, landings } = reachOf(surface, given, shape);
  const polygonOf = new Map<number, number>();   // 最后那一份的面 → 它的那一块多边形
  owners.polygonFaces.forEach((faces, p) => { for (const f of faces) polygonOf.set(f, p); });
  // 笔尖附近的格：每一格的取样点在每个主人面上的空间位置（先归拢到多边形再扫，见 texelsNear）
  const boxesOf = new Map<number, number[]>();   // 多边形 → 一个一个方框（x0、y0、x1、y1 四个一组）
  for (const [f, pairs] of touched) {
    const p = polygonOf.get(f);
    if (p === undefined) continue;   // 没有位置的面（没铺成的、回不到存着的面的）
    let boxes = boxesOf.get(p);
    if (!boxes) boxesOf.set(p, boxes = []);
    for (let q = 0; q < pairs.length; q += 2) {
      const i = pairs[q], box = reachOnCanvas(surface.mesh, surface.uv, f, pairs[q + 1], tips[i], tips[i + 1], tips[i + 2], tips[i + 3]);
      if (box) boxes.push(...box);
    }
  }
  const cell: number[] = [], position: number[] = [];
  for (const [p, boxes] of boxesOf) texelsNear(owners, p, boxes, (x, y) => {
    const at = owners.samplePoint(x, y);
    if (!at) return;
    for (const face of owners.polygonFaces[p]) {   // 一格有几个主人（mirror 的两半共用一格）= 小库对每个主人各算一次、取吃得多的
      const where = owners.positionOn(face, at[0], at[1]);
      if (where) { cell.push(x, y); position.push(where[0], where[1], where[2]); }
    }
  });
  // 像素笔落着的那一格：不带位置（球照不到它也算），由 sits 点名。归别的面的格不写
  const sitsAt = new Map<number, number>();   // 第几颗笔尖 → 格的序号
  for (const [i, { f, at }] of landings) {
    if (!at || at[0] < 0 || at[1] < 0 || at[0] >= owners.width || at[1] >= owners.height) continue;
    const id = at[1] * owners.width + at[0], p = polygonOf.get(f);
    if (p === undefined || owners.owner[id] !== p) continue;
    cell.push(at[0], at[1]); position.push(NaN, NaN, NaN); sitsAt.set(i / TIP_STRIDE, id);
  }
  if (!cell.length) return;
  const grouped = groupCells({ count: cell.length / 2, cell: Int32Array.from(cell), position: Float64Array.from(position) }), had = new Uint16Array(grouped.count);
  for (let g = 0; g < grouped.count; g++) had[g] = from.at(grouped.cell[2 * g], grouped.cell[2 * g + 1]);
  let sits: Int32Array | undefined;
  if (sitsAt.size) {
    const index = new Map<number, number>();
    for (let g = 0; g < grouped.count; g++) index.set(grouped.cell[2 * g + 1] * owners.width + grouped.cell[2 * g], g);
    sits = new Int32Array(tips.length / TIP_STRIDE).fill(-1);
    for (const [i, id] of sitsAt) sits[i] = index.get(id)!;
  }
  const units = coverageUnits(grouped, prepareTips(tips, shape), shape, had, sits);
  for (let g = 0; g < grouped.count; g++) if (units[g] > had[g]) into.put(grouped.cell[2 * g], grouped.cell[2 * g + 1], units[g]);
}

/** 归这批存着的面的每个 texel 写成 units。一个 texel 归几张最后的面（mirror 的两半共用）= 有一张的来历在名单里就写：两半本来就是同一块画。
 *  写的是整个 texel：盖到 face 边上的 texel 只要归这张 face 也写满，没有软边。 */
export function coverFaces(surface: PaintFinalSurface, owners: TexelOwnersOf, faces: ReadonlySet<number>, units: number, into: Pick<TexelCoverage, "put">): void {
  const mine = owners.polygonFaces.map((fs) => fs.some((f) => faces.has(surface.storedFace(f)))), W = owners.width;
  for (let id = 0; id < owners.owner.length; id++) { const p = owners.owner[id]; if (p >= 0 && mine[p]) into.put(id % W, Math.floor(id / W), units); }
}
