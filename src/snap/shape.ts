// src/snap/shape.ts —— 能吸的样子：一样东西一份，本地坐标，很平（大刀第三十六刀，施工单 ai-docs/20261121-big-knife-workorder.md「第三十六刀」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 两个对齐的系统（自由建模 freeform.ts、硬表面 align/）都只读这一份；它不知道谁在读。
// 现算、不留：每次问现切一次，交回之后一样都不留（没有缓存、没有屏幕索引）。
// 规矩（施工单「能吸的样子」那一节）：
//   · 藏着的图元不进：藏着的面（face.hide_poly）没有三角形、不进面；藏着的边（edge.hide_edge）不进线段。点：活着的都进（同拾取 src/pick）。
//   · 补出来的边（面的环上有、边那张表里没有的）不进线段：没有行号。
//   · 三角形和显示、拾取同一份切法：src/workpiece-view/display-geometry.ts 的 meshCut（切三角形只许那一处，吸得到的 = 画出来的）。
//     大刀第四十四刀：留着的那一份（cache.ts openSnapShapes）不自己切，读 document 名单上切好的那一份（src/workpiece-view/mesh-cuts.ts），同一样东西、同一个戳。
//   · 下标只在这一份里有意思；往外交的是 ElementRef（asset + domain + 行号）。
//   · 面的平面 = 老的 mesh-view 那条规矩：法向 = 环的绕向（Newell），过形心；planar = 环上每个点离这个平面都在 coplanarTol 之内。
//   · 没有洞、没有圆心这两列（新的几何里还没有）。
// 只按 definition_type 分派；现在只有 mesh。
import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import { meshTablesOf } from "../../lib/mesh/index.ts";
import { meshCut, type CutResult } from "../workpiece-view/display-geometry.ts";
import { COPLANAR_TOL_DEFAULT } from "../../lib/exact-math/vec3.ts";

export interface ElementRef { readonly asset: Guid; readonly domain: "point" | "edge" | "face"; readonly row: number }
export interface SnapShape {
  readonly asset: Guid;
  /** 点：position = 米，xyz；row = 点那张表的行号。 */
  readonly points: { readonly count: number; readonly position: Float64Array; readonly row: Int32Array };
  /** 线段：ends = 两头在 points 里的下标；row = 边那张表的行号。 */
  readonly segments: { readonly count: number; readonly ends: Int32Array; readonly row: Int32Array };
  /** 面：第 i 张的环 = loop[loopStart[i] .. loopStart[i + 1])，points 里的下标；plane = nx ny nz d（n·p = d）；planar = 1 / 0；row = 面那张表的行号。 */
  readonly faces: { readonly count: number; readonly loopStart: Int32Array; readonly loop: Int32Array;
                    readonly plane: Float64Array; readonly planar: Uint8Array; readonly row: Int32Array };
  /** 三角形：corners = 三个角在 points 里的下标；face = 在 faces 里的下标（按面的先后排，同一张面的挨着）。 */
  readonly tris: { readonly count: number; readonly corners: Int32Array; readonly face: Int32Array };
  /** 共面容差，米。 */
  readonly coplanarTol: number;
}

/** 读不出来（不是认识的种类、几何读不懂）= null。cut = 这一样东西切好的那一份（大刀第四十四刀：照戳留着的那一份，同一样东西、同一个戳）；
 *  不给 = 现切（从头算的那一份用）。 */
export function snapShapeOf(reader: AssetReader, asset: Guid, cut?: CutResult | null): SnapShape | null {
  switch (reader.find(asset, ["definition_type"])) {   // 照路读（大刀第四十三刀：照戳留着的时候拿到的是窄的读法，整份 JSON 不给读）
    case "mesh": return meshShape(reader, asset, cut ?? undefined);
    default: return null;
  }
}

function meshShape(reader: AssetReader, asset: Guid, cut: CutResult | undefined): SnapShape | null {
  const geo = meshTablesOf(reader, asset), c = cut ?? meshCut(geo);
  if ("kind" in c) return null;
  const { nP, nF, nE, P, start, cpr, faceTris, triCount, hideEdge } = c;
  // 点：活着的
  const idx = new Int32Array(nP).fill(-1);
  let np = 0;
  for (let p = 0; p < nP; p++) if (geo.alive("point", p)) idx[p] = np++;
  const position = new Float64Array(3 * np), prow = new Int32Array(np);
  for (let p = 0; p < nP; p++) { const i = idx[p]; if (i < 0) continue; prow[i] = p; position[3 * i] = P[3 * p]; position[3 * i + 1] = P[3 * p + 1]; position[3 * i + 2] = P[3 * p + 2]; }
  // 线段：活着的、没藏的、两头不是同一个点的边（同显示那一层画出来的线；补出来的不进）
  const ep = geo.column("edge", "point");
  let ns = 0;
  for (let e = 0; e < nE; e++) if (geo.alive("edge", e) && !hideEdge[e] && ep[2 * e] !== ep[2 * e + 1]) ns++;
  const ends = new Int32Array(2 * ns), srow = new Int32Array(ns);
  for (let e = 0, s = 0; e < nE; e++) {
    if (!geo.alive("edge", e) || hideEdge[e] || ep[2 * e] === ep[2 * e + 1]) continue;
    ends[2 * s] = idx[ep[2 * e]]; ends[2 * s + 1] = idx[ep[2 * e + 1]]; srow[s++] = e;
  }
  // 面：画出来的（有三角形的）
  let nf = 0, nl = 0;
  for (let f = 0; f < nF; f++) if (faceTris[f]) { nf++; nl += start[f + 1] - start[f]; }
  const loopStart = new Int32Array(nf + 1), loop = new Int32Array(nl), plane = new Float64Array(4 * nf), planar = new Uint8Array(nf), frow = new Int32Array(nf);
  const corners = new Int32Array(3 * triCount), tface = new Int32Array(triCount);
  const tol = COPLANAR_TOL_DEFAULT, N = c.N;
  for (let f = 0, i = 0, at = 0, t = 0; f < nF; f++) {
    const ft = faceTris[f];
    if (!ft) continue;
    const s0 = start[f], m = start[f + 1] - s0;
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < m; j++) { const p = 3 * cpr[s0 + j]; loop[at + j] = idx[cpr[s0 + j]]; cx += P[p]; cy += P[p + 1]; cz += P[p + 2]; }
    const nx = N[3 * f], ny = N[3 * f + 1], nz = N[3 * f + 2], d = (nx * cx + ny * cy + nz * cz) / m;
    let flat = 1;
    for (let j = 0; j < m && flat; j++) { const p = 3 * cpr[s0 + j]; if (Math.abs(nx * P[p] + ny * P[p + 1] + nz * P[p + 2] - d) > tol) flat = 0; }
    plane[4 * i] = nx; plane[4 * i + 1] = ny; plane[4 * i + 2] = nz; plane[4 * i + 3] = d; planar[i] = flat; frow[i] = f;
    for (const [a, b, q] of ft) { corners[3 * t] = idx[cpr[s0 + a]]; corners[3 * t + 1] = idx[cpr[s0 + b]]; corners[3 * t + 2] = idx[cpr[s0 + q]]; tface[t++] = i; }
    at += m; loopStart[++i] = at;
  }
  return {
    asset, coplanarTol: tol,
    points: { count: np, position, row: prow },
    segments: { count: ns, ends, row: srow },
    faces: { count: nf, loopStart, loop, plane, planar, row: frow },
    tris: { count: triCount, corners, face: tface },
  };
}
