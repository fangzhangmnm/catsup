// src/freeform/snap-shape.ts —— 自由建模的一份几何 → 能吸的样子（形状 = src/snap/shape.ts 定的 SnapShape），照戳留一份进 document 的名单（名单上叫 SnapShape）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十七刀「几何引擎收窄·下」）。算法从 src/snap/shape.ts 原样搬来（大刀第三十六刀写的，规矩见那个文件头），
// 登记从 src/snap/cache.ts 的 openSnapShapes 原样搬来（大刀第四十三刀）。吸附只拿把手（freeformModule().open(doc).snap），不 import 这里。
import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Json } from "../../lib/undo/index.ts";
import { meshTablesOf } from "../../lib/mesh/index.ts";
import { COPLANAR_TOL_DEFAULT } from "../../lib/exact-math/vec3.ts";
import type { SnapShape } from "../snap/shape.ts";
import type { SnapShapes } from "../snap/cache.ts";
import { meshCut, type CutResult } from "./display-geometry.ts";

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

type AddPerAsset = <V>(name: string, spec: { compute(reader: AssetReader, guid: Guid): V; photo(value: V): Json; readonly loadBearing: boolean }) => { get(guid: Guid): V; forgetExcept(keep: ReadonlySet<Guid>): void; close(): void };
/** 样子拍成普通 JSON（名单拍照用）：数组照原样一个一个数。 */
function shapePhoto(s: SnapShape | null): Json {
  if (!s) return null;
  const a = (x: ArrayLike<number>): number[] => Array.from(x);
  return { asset: s.asset, coplanarTol: s.coplanarTol,
    points: { count: s.points.count, position: a(s.points.position), row: a(s.points.row) },
    segments: { count: s.segments.count, ends: a(s.segments.ends), row: a(s.segments.row) },
    faces: { count: s.faces.count, loopStart: a(s.faces.loopStart), loop: a(s.faces.loop), plane: a(s.faces.plane), planar: a(s.faces.planar), row: a(s.faces.row) },
    tris: { count: s.tris.count, corners: a(s.tris.corners), face: a(s.tris.face) } };
}
/** 开这份 document 的样子：一份 document 只开一次（名字重了 = 抛）。不承重：规矩和写之前都不问它。
 *  cuts = 同一份 document 的切好的网格（src/workpiece-view/mesh-cuts.ts openMeshCuts；大刀第四十四刀）：算样子时读它那一份，只问同一样东西（同一个戳），不自己切。 */
export function openSnapShapes(src: { readonly reader: AssetReader; readonly addPerAsset: AddPerAsset }, cuts: { get(guid: Guid): CutResult | null }): SnapShapes {
  if (!cuts || typeof cuts.get !== "function") throw new Error("openSnapShapes: cuts is openMeshCuts(doc) of the same document");
  const kept = src.addPerAsset<SnapShape | null>("SnapShape", { compute: (r, g) => snapShapeOf(r, g, cuts.get(g)), photo: shapePhoto, loadBearing: false });
  return { get: (g) => kept.get(g), forgetExcept: (k) => kept.forgetExcept(k), close: () => kept.close(), fresh: (g) => snapShapeOf(src.reader, g) };
}
