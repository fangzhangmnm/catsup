// src/freeform/snap-shape.ts —— 自由建模的一份几何 → 能吸的样子（形状 = src/snap/shape.ts 定的 SnapShape），照戳留一份进 document 的名单（名单上叫 SnapShape）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十七刀「几何引擎收窄·下」）。算法从 src/snap/shape.ts 原样搬来（大刀第三十六刀写的，规矩见那个文件头），
// 登记从 src/snap/cache.ts 的 openSnapShapes 原样搬来（大刀第四十三刀）。吸附只拿把手（freeformModule().open(doc).snap），不 import 这里。
// 第六十一刀丙（edited 2026-11-27 by Claude Opus 5.5）：不再读切好的那一份（删了），改从公共服务出——名单上的 MeshRead（每张面的一圈角）+ 底座的读 + 中层的
//   faceTriangles / faceNormal（和显示同一个函数：吸得到的 = 画出来的）；位置、藏没藏当场读表。样子自己的形状这一回不改。
// 第 62 刀第 5 步（退场，edited 2026-11-27 by Claude Opus 5.5）：MeshRead 退了——直接开底座（meshViewOrWhy，只查三圈的列在不在）；每张面的一圈角问底座。
import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Json } from "../../lib/undo/index.ts";
import { meshTablesOf } from "../../lib/mesh/index.ts";
import { COPLANAR_TOL_DEFAULT } from "../../lib/exact-math/vec3.ts";
import type { SnapShape } from "../snap/shape.ts";
import type { SnapShapes } from "../snap/cache.ts";
import { markerOf } from "./display-geometry.ts";
import { meshViewOrWhy } from "./kernel/edit-mesh-on-asset.ts";
import { faceTriangles } from "./kernel/face-geometry.ts";

/** 读不出来（不是认识的种类、几何读不懂）= null。 */
export function snapShapeOf(reader: AssetReader, asset: Guid): SnapShape | null {
  switch (reader.find(asset, ["definition_type"])) {   // 照路读（大刀第四十三刀：照戳留着的时候拿到的是窄的读法，整份 JSON 不给读）
    case "mesh": return meshShape(reader, asset);
    default: return null;
  }
}

const MAX_CELLS = 2 ** 27;   // 同显示几何：太大 = 读不懂
function meshShape(reader: AssetReader, asset: Guid): SnapShape | null {
  const geo = meshTablesOf(reader, asset), view = meshViewOrWhy(reader, asset);
  if (typeof view === "string" || !geo.domains().includes("point")) return null;   // 显示读不懂的，这里也不出（和改之前一样）
  const nP = geo.rows("point"), nC = geo.rows("corner"), nF = geo.rows("face"), nE = geo.rows("edge");
  if (nC > MAX_CELLS / 9 || nE + nC > MAX_CELLS / 6 || nP > MAX_CELLS / 3) return null;
  const q = geo.column("point", "position");
  for (let p = 0; p < nP; p++) if (geo.alive("point", p)) for (let k = 0; k < 3; k++) if (!Number.isFinite(q[3 * p + k])) return null;
  const P = new Float64Array(3 * nP);
  // 换成米只在底座一处（第 62 刀顺手的一处：不再自己乘 1e-6）：活着的点成批问 pointsAt，死了的行留 0（不被读）
  { const liveP: number[] = []; for (let p = 0; p < nP; p++) if (view.pointAlive(p)) liveP.push(p);
    const m = new Float64Array(3 * liveP.length); view.pointsAt(liveP, m);
    for (let i = 0; i < liveP.length; i++) { const o = 3 * liveP[i]; P[o] = m[3 * i]; P[o + 1] = m[3 * i + 1]; P[o + 2] = m[3 * i + 2]; } }
  // 每张面的一圈角（照先后，从第一个角起）：问底座
  const start = new Int32Array(nF + 1), ring: number[] = [];
  for (let f = 0; f < nF; f++) { if (view.faceAlive(f)) for (const c of view.ringCorners(f)) ring.push(c); start[f + 1] = ring.length; }
  const rc = Int32Array.from(ring), cp = nC ? geo.column("corner", "point") : new Int32Array(0);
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
  // 面：画出来的（活着、至少三个角、没藏、中层切得出三角形的）；三角形和法向问中层，和显示同一个函数
  const triStart = new Int32Array(nF + 1), N = new Float64Array(3 * nF);
  let tri = new Int32Array(Math.max(16, 3 * rc.length)), nTri = 0, buf = new Int32Array(48), nf = 0, nl = 0;
  const nrm = new Float64Array(3);
  for (let f = 0; f < nF; f++) {
    triStart[f] = nTri;
    const m = start[f + 1] - start[f];
    if (m < 3 || !geo.alive("face", f) || hf(f)) continue;
    if (buf.length < 3 * m) buf = new Int32Array(3 * m);
    const t = faceTriangles(view, f, buf, nrm);   // 顺手交法向（同一次读进来的点）
    if (!t) continue;
    const n = nrm;
    if (3 * (nTri + t) > tri.length) { const g = new Int32Array(Math.max(2 * tri.length, 3 * (nTri + t))); g.set(tri); tri = g; }
    tri.set(buf.subarray(0, 3 * t), 3 * nTri); nTri += t;
    N[3 * f] = n[0]; N[3 * f + 1] = n[1]; N[3 * f + 2] = n[2];
    nf++; nl += m;
  }
  triStart[nF] = nTri;
  const triCount = nTri;
  const loopStart = new Int32Array(nf + 1), loop = new Int32Array(nl), plane = new Float64Array(4 * nf), planar = new Uint8Array(nf), frow = new Int32Array(nf);
  const corners = new Int32Array(3 * triCount), tface = new Int32Array(triCount);
  const tol = COPLANAR_TOL_DEFAULT;
  for (let f = 0, i = 0, at = 0, t = 0; f < nF; f++) {
    if (triStart[f + 1] === triStart[f]) continue;
    const s0 = start[f], m = start[f + 1] - s0, pt = (j: number): number => cp[rc[s0 + j]];
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < m; j++) { const p = 3 * pt(j); loop[at + j] = idx[pt(j)]; cx += P[p]; cy += P[p + 1]; cz += P[p + 2]; }
    const nx = N[3 * f], ny = N[3 * f + 1], nz = N[3 * f + 2], d = (nx * cx + ny * cy + nz * cz) / m;
    let flat = 1;
    for (let j = 0; j < m && flat; j++) { const p = 3 * pt(j); if (Math.abs(nx * P[p] + ny * P[p + 1] + nz * P[p + 2] - d) > tol) flat = 0; }
    plane[4 * i] = nx; plane[4 * i + 1] = ny; plane[4 * i + 2] = nz; plane[4 * i + 3] = d; planar[i] = flat; frow[i] = f;
    for (let k = triStart[f]; k < triStart[f + 1]; k++) { corners[3 * t] = idx[pt(tri[3 * k])]; corners[3 * t + 1] = idx[pt(tri[3 * k + 1])]; corners[3 * t + 2] = idx[pt(tri[3 * k + 2])]; tface[t++] = i; }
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
/** 开这份 document 的样子：一份 document 只开一次（名字重了 = 抛）。不承重：规矩和写之前都不问它。 */
export function openSnapShapes(src: { readonly reader: AssetReader; readonly addPerAsset: AddPerAsset }): SnapShapes {
  const kept = src.addPerAsset<SnapShape | null>("SnapShape", { compute: (r, g) => snapShapeOf(r, g), photo: shapePhoto, loadBearing: false });
  return { get: (g) => kept.get(g), close: () => kept.close(), fresh: (g) => snapShapeOf(src.reader, g) };
}
