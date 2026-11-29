// src/freeform/snap-shape.ts —— 自由建模的一份几何 → 能吸的样子（形状 = src/snap/shape.ts 定的 SnapShape），照戳留一份进 document 的名单（名单上叫 SnapShape）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十七刀「几何引擎收窄·下」）。算法从 src/snap/shape.ts 原样搬来（大刀第三十六刀写的，规矩见那个文件头），
// 登记从 src/snap/cache.ts 的 openSnapShapes 原样搬来（大刀第四十三刀）。吸附只拿把手（freeformModule().open(doc).snap），不 import 这里。
// 第六十一刀丙（edited 2026-11-27 by Claude Opus 5.5）：不再读切好的那一份（删了），改从公共服务出——名单上的 MeshRead（每张面的一圈角）+ 底座的读 + 中层的
//   faceTriangles / faceNormal（和显示同一个函数：吸得到的 = 画出来的）；位置、藏没藏当场读表。样子自己的形状这一回不改。
// 第 62 刀第 5 步（退场，edited 2026-11-27 by Claude Opus 5.5）：MeshRead 退了——直接开底座（meshViewOrWhy，只查三圈的列在不在）；每张面的一圈角问底座。
// 上岸表第 10 件（edited 2026-11-28 by Claude Fable 5.2）：点在哪、每张面的一圈、法向、三角形读三角形的缓存（src/derived-data/tri-mesh，和显示同一份），不再自己开底座、自己切；
//   这里只剩样子自己的事：藏没藏、线段、每张面的平面和平不平、把行号换成样子里的号。
import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Json } from "../../lib/undo/index.ts";
import { meshTablesOf } from "../../lib/mesh/index.ts";
import { COPLANAR_TOL_DEFAULT } from "../../lib/exact-math/vec3.ts";
import type { SnapShape } from "../snap/shape.ts";
import type { SnapShapes } from "../snap/cache.ts";
import { markerOf } from "./display-geometry.ts";
import type { DerivedTriMesh, DerivedTriMeshes } from "../derived-data/tri-mesh/index.ts";

/** 读不出来（不是认识的种类、几何读不懂）= null。tris = 这样东西的三角形（src/derived-data/tri-mesh：留着的那一份，或者从头算的一份）。 */
export function snapShapeOf(reader: AssetReader, asset: Guid, tris: (g: Guid) => DerivedTriMesh | string): SnapShape | null {
  switch (reader.find(asset, ["definition_type"])) {   // 照路读（大刀第四十三刀：照戳留着的时候拿到的是窄的读法，整份 JSON 不给读）
    case "mesh": return meshShape(reader, asset, tris(asset));
    default: return null;
  }
}

function meshShape(reader: AssetReader, asset: Guid, tm: DerivedTriMesh | string): SnapShape | null {
  if (typeof tm === "string") return null;   // 显示读不懂的，这里也不出（同一份三角形说的）
  const geo = meshTablesOf(reader, asset);
  const nP = tm.pointRows, nF = tm.faceRows, nE = geo.rows("edge"), P = tm.position, start = tm.ringStart, rp = tm.ringPoint, N = tm.normal;
  const hf = markerOf(geo, "face", "hide_poly", nF), he = markerOf(geo, "edge", "hide_edge", nE);
  // 点：活着的
  const idx = new Int32Array(nP).fill(-1);
  let np = 0;
  for (let p = 0; p < nP; p++) if (geo.alive("point", p)) idx[p] = np++;
  const position = new Float64Array(3 * np), prow = new Int32Array(np);
  for (let p = 0; p < nP; p++) { const i = idx[p]; if (i < 0) continue; prow[i] = p; position[3 * i] = P[3 * p]; position[3 * i + 1] = P[3 * p + 1]; position[3 * i + 2] = P[3 * p + 2]; }
  // 线段：活着的、没藏的、两头不是同一个点的边（同显示那一层画出来的线）
  const ep = nE ? geo.column("edge", "point") : new Int32Array(0);
  let ns = 0;
  for (let e = 0; e < nE; e++) if (geo.alive("edge", e) && !he(e) && ep[2 * e] !== ep[2 * e + 1]) ns++;
  const ends = new Int32Array(2 * ns), srow = new Int32Array(ns);
  for (let e = 0, s = 0; e < nE; e++) {
    if (!geo.alive("edge", e) || he(e) || ep[2 * e] === ep[2 * e + 1]) continue;
    ends[2 * s] = idx[ep[2 * e]]; ends[2 * s + 1] = idx[ep[2 * e + 1]]; srow[s++] = e;
  }
  // 面：画出来的（切出了三角形、没藏的）；藏不藏是这里自己读的列，三角形的缓存不认识
  const shown = (f: number): boolean => tm.triCount[f] > 0 && !hf(f);
  let nf = 0, nl = 0, triCount = 0;
  for (let f = 0; f < nF; f++) if (shown(f)) { nf++; nl += start[f + 1] - start[f]; triCount += tm.triCount[f]; }
  const loopStart = new Int32Array(nf + 1), loop = new Int32Array(nl), plane = new Float64Array(4 * nf), planar = new Uint8Array(nf), frow = new Int32Array(nf);
  const corners = new Int32Array(3 * triCount), tface = new Int32Array(triCount);
  const tol = COPLANAR_TOL_DEFAULT;
  for (let f = 0, i = 0, at = 0, t = 0; f < nF; f++) {
    if (!shown(f)) continue;
    const s0 = start[f], m = start[f + 1] - s0, pt = (j: number): number => rp[s0 + j];
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < m; j++) { const p = 3 * pt(j); loop[at + j] = idx[pt(j)]; cx += P[p]; cy += P[p + 1]; cz += P[p + 2]; }
    const nx = N[3 * f], ny = N[3 * f + 1], nz = N[3 * f + 2], d = (nx * cx + ny * cy + nz * cz) / m;
    let flat = 1;
    for (let j = 0; j < m && flat; j++) { const p = 3 * pt(j); if (Math.abs(nx * P[p] + ny * P[p + 1] + nz * P[p + 2] - d) > tol) flat = 0; }
    plane[4 * i] = nx; plane[4 * i + 1] = ny; plane[4 * i + 2] = nz; plane[4 * i + 3] = d; planar[i] = flat; frow[i] = f;
    for (let k = 3 * tm.triStart[f], e = k + 3 * tm.triCount[f]; k < e; k += 3) { corners[3 * t] = idx[pt(tm.tri[k])]; corners[3 * t + 1] = idx[pt(tm.tri[k + 1])]; corners[3 * t + 2] = idx[pt(tm.tri[k + 2])]; tface[t++] = i; }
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

type AddPerAsset = <V>(name: string, spec: { compute(reader: AssetReader, guid: Guid): V; photo(value: V): Json; readonly loadBearing: boolean }) => { get(guid: Guid): V; close(): void };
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
 *  tris = 这份 document 的三角形缓存。留着的样子（get）从留着的三角形出——显示也读那一份；fresh（别人拍「从头算的」照片用）从从头算的三角形出。
 *  名单上 SnapShape 这一行自己「从头算的」那张照片，三角形读的也是留着的那一份（照戳留一份的机制只收一个算法，分不出是哪一头在问）：
 *  三角形留着的对不对，由名单上 DerivedTriMesh:mesh 那一行自己对。 */
export function openSnapShapes(src: { readonly reader: AssetReader; readonly addPerAsset: AddPerAsset }, tris: DerivedTriMeshes): SnapShapes {
  const kept = src.addPerAsset<SnapShape | null>("SnapShape", { compute: (r, g) => snapShapeOf(r, g, tris.get), photo: shapePhoto, loadBearing: false });
  return { get: (g) => kept.get(g), close: () => kept.close(), fresh: (g) => snapShapeOf(src.reader, g, tris.fresh) };
}
