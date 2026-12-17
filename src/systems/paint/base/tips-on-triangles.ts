// src/systems/paint/base/tips-on-triangles.ts —— 一段笔尖 × 现在的表面 → 一份一份「一颗笔尖 × 一个三角形」，各带画布上要画的矩形：显卡上算笔迹缓冲的那一份吃的。
// created 2026-12-16 by Claude Opus 5.5（绘制返工工单 ai-docs/20261216-paint-rework-workorder.md 第 4 刀；做法 = 那一页 15.3、15.4）。
// 纯函数，Node 里能跑：不碰显卡，不认识一笔的开和收、命令、画。笔尖碰到哪些三角形、够得着多大的方框 = ./tips-on-surface.ts 那两个函数。
//
// 每个三角形自己判、自己算（不问「每一格归谁」，user 12-17）：一张面够得着的格它都画，几张面够得着同一格 = 取大的（叫的人用 MAX 攒）。
// 一张面够不够得着一格、取样点在哪 = src/derived-data/texel-owners 文件头 ②③ 的定义；片元里照一个三角形算，所以要多交两样：
//   · uv 减去这张面的整数原点（origin）：32 位小数里离 0 近，格的整数线、半格照样准；同一张面的几个三角形用同一个原点，公共的那条边两边算出来一模一样，正中压在边上的格不会两边都不要。
//   · outline = 三条边里哪几条是这张面的边（不是切三角形切出来的对角线）。正中在面外面的格只照面的边算；正中在对角线另一边的格归另一边那个三角形，这一边不画（不然斜着的笔会在对角线上多画出一道）。
//     挨着的那个三角形在画布上没有面积（它不画）= 那条边当成面的边。
//   · across = 不是面的边的那几条，隔壁那个三角形剩下的那个角：正中在隔壁三角形里 = 归它，这一边连面的边也不照；正中在面外面、隔壁那个三角形上面的边更近 = 也归它
//     （定义里一张面在一格只有一个取样点：离正中最近的那一个）。只看隔一条边的：三角形、四边形和定义一字不差；角更多的面挤在一格里时，那一格会按两处里大的算。
// 位置减去这颗笔尖的球心：在这里用 64 位小数减，显卡上只剩小的数。
import { TIP_STRIDE } from "../../../utilities/tip-coverage/index.ts";
import { ringHasPlace } from "../../../utilities/place-on-canvas/index.ts";
import { triangleTexelRange } from "../../../utilities/texel-range/index.ts";
import type { PaintFinalSurface } from "../reads.ts";
import { liveTips, reachOnCanvas, touchedFaces } from "./tips-on-surface.ts";

/** 一颗笔尖 × 一个三角形。 */
export interface TipOnTriangle {
  /** 单子里的第几颗（从 0 起）。 */
  readonly tip: number;
  /** 画布上要画的矩形（格，含两头，裁在画布里）。 */
  readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number;
  /** 三个角的位置减去球心（米，x、y、z 三个一组）。 */
  readonly position: readonly number[];
  /** 三个角的 uv 减去 origin（格，u、v 两个一组）。 */
  readonly uv: readonly number[];
  readonly originX: number; readonly originY: number;
  /** 第 i 位 = 角 i → 角 i + 1 那条边是这张面的边。第 3 + 2i、4 + 2i 位 = 隔着第 i 条边的那个三角形的另两条边（角 i → across i、across i → 角 i + 1）是这张面的边。 */
  readonly outline: number;
  /** 第 i 条边隔壁那个三角形剩下的角的 uv 减去 origin（三条边，u、v 两个一组）；是面的边 = 0 0（不用看）。 */
  readonly across: readonly number[];
  readonly radius: number; readonly alpha: number;
}

/** 一个三角形的三条边：across = 隔壁那个三角形剩下的那个角在圈上的位置，是面的边 = −1；outline = 同名的那一栏。 */
interface Edges { readonly across: readonly number[]; readonly outline: number }
/** 一张面的每个三角形（照先后）；画布上没有面积的 = null。 */
function edgesOf({ mesh, uv }: PaintFinalSurface, f: number): (Edges | null)[] {
  const s = mesh.ringStart[f], t0 = mesh.triStart[f], n = mesh.triCount[f], out: (readonly number[] | null)[] = [], across = new Map<string, { readonly tri: number; readonly apex: number }[]>();
  const corners = (k: number): number[] => [mesh.tri[3 * k], mesh.tri[3 * k + 1], mesh.tri[3 * k + 2]], key = (i: number, j: number): string => (i < j ? `${i},${j}` : `${j},${i}`);
  for (let k = t0; k < t0 + n; k++) {
    const r = corners(k), [ca, cb, cc] = r.map((j) => 2 * mesh.ringCorner[s + j]);
    const area = (uv![cb] - uv![ca]) * (uv![cc + 1] - uv![ca + 1]) - (uv![cb + 1] - uv![ca + 1]) * (uv![cc] - uv![ca]);
    const flat = area === 0 || !Number.isFinite(area);
    out.push(flat ? null : r);
    if (!flat) for (let e = 0; e < 3; e++) { const at = key(r[e], r[(e + 1) % 3]), one = { tri: k - t0, apex: r[(e + 2) % 3] }, had = across.get(at); if (had) had.push(one); else across.set(at, [one]); }
  }
  const rim = (i: number, j: number): boolean => across.get(key(i, j))!.length === 1;
  return out.map((r, i) => {
    if (!r) return null;
    const over = [0, 1, 2].map((e) => across.get(key(r[e], r[(e + 1) % 3]))!.find((x) => x.tri !== i)?.apex ?? -1);
    let outline = 0;
    over.forEach((apex, e) => {
      if (apex < 0) outline |= 1 << e;
      else { if (rim(r[e], apex)) outline |= 1 << (3 + 2 * e); if (rim(apex, r[(e + 1) % 3])) outline |= 1 << (4 + 2 * e); }
    });
    return { across: over, outline };
  });
}

/** 这一段笔尖的每一份，照笔尖的先后（同一颗的挨在一起）。没有位置的面、画布上没有面积的三角形、画布外面的不在里面。width、height = 画布多大。 */
export function tipsOnTriangles(surface: PaintFinalSurface, tips: Float64Array, width: number, height: number): TipOnTriangle[] {
  const { mesh, uv } = surface, live = liveTips(tips), P = mesh.position, range = [0, 0, 0, 0], byTip = new Map<number, TipOnTriangle[]>();
  if (!uv || !live.length) return [];
  for (const i of live) byTip.set(i, []);
  for (const [f, pairs] of touchedFaces(mesh, tips, live)) {
    const s = mesh.ringStart[f], e = mesh.ringStart[f + 1];
    if (!ringHasPlace(uv, mesh.ringCorner, s, e - s)) continue;
    const edges = edgesOf(surface, f);
    let originX = Infinity, originY = Infinity;
    for (let j = s; j < e; j++) { const c = 2 * mesh.ringCorner[j]; originX = Math.min(originX, uv[c]); originY = Math.min(originY, uv[c + 1]); }
    originX = Math.floor(originX); originY = Math.floor(originY);
    for (let q = 0; q < pairs.length; q += 2) {
      const i = pairs[q], k = pairs[q + 1], edge = edges[k - mesh.triStart[f]];
      if (!edge) continue;
      const box = reachOnCanvas(mesh, uv, f, k, tips[i], tips[i + 1], tips[i + 2], tips[i + 3]), js = [s + mesh.tri[3 * k], s + mesh.tri[3 * k + 1], s + mesh.tri[3 * k + 2]], cs = js.map((j) => mesh.ringCorner[j]);
      if (!box || !triangleTexelRange(uv, cs[0], cs[1], cs[2], range)) continue;
      const x0 = Math.max(0, box[0], range[0]), y0 = Math.max(0, box[1], range[1]), x1 = Math.min(width - 1, box[2], range[2]), y1 = Math.min(height - 1, box[3], range[3]);
      if (x0 > x1 || y0 > y1) continue;
      byTip.get(i)!.push({
        tip: i / TIP_STRIDE, x0, y0, x1, y1, originX, originY, outline: edge.outline, radius: tips[i + 3], alpha: Math.min(1, tips[i + 4]),
        position: js.flatMap((j) => { const p = 3 * mesh.ringPoint[j]; return [P[p] - tips[i], P[p + 1] - tips[i + 1], P[p + 2] - tips[i + 2]]; }),
        uv: cs.flatMap((c) => [uv[2 * c] - originX, uv[2 * c + 1] - originY]),
        across: edge.across.flatMap((apex) => { if (apex < 0) return [0, 0]; const c = 2 * mesh.ringCorner[s + apex]; return [uv[c] - originX, uv[c + 1] - originY]; }),
      });
    }
  }
  return [...byTip.values()].flat();
}

/** 点了名的存着的面里，有位置、而占着的格里没有一个画上的几张（从小到大）。mirror、细分出来的画上了也算存着的那一张画上了。
 *  占着的格 = 它的每个三角形在小库 texel-range 里的范围：斜边的面旁边挨着别的面的笔迹时会算成画上了（多留，不错删；绘制返工工单 15.3）。 */
export function facesNotPainted(surface: PaintFinalSurface, stored: ReadonlySet<number>, painted: (x: number, y: number) => boolean): number[] {
  const { mesh, uv } = surface, placed = new Set<number>(), done = new Set<number>(), range = [0, 0, 0, 0];
  if (!uv || !stored.size) return [];
  const any = (f: number): boolean => {
    const s = mesh.ringStart[f];
    for (let k = mesh.triStart[f], e = k + mesh.triCount[f]; k < e; k++) {
      if (!triangleTexelRange(uv, mesh.ringCorner[s + mesh.tri[3 * k]], mesh.ringCorner[s + mesh.tri[3 * k + 1]], mesh.ringCorner[s + mesh.tri[3 * k + 2]], range)) continue;
      for (let y = range[1]; y <= range[3]; y++) for (let x = range[0]; x <= range[2]; x++) if (painted(x, y)) return true;
    }
    return false;
  };
  for (let f = 0; f < mesh.faceRows; f++) {
    const from = surface.storedFace(f);
    if (!stored.has(from) || mesh.triCount[f] === 0 || !ringHasPlace(uv, mesh.ringCorner, mesh.ringStart[f], mesh.ringStart[f + 1] - mesh.ringStart[f])) continue;
    placed.add(from);
    if (!done.has(from) && any(f)) done.add(from);
  }
  return [...placed].filter((f) => !done.has(f)).sort((a, b) => a - b);
}
