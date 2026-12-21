// src/derived-data/snap-target/from-mesh.ts —— 多边形网格（自由建模的那一种表）怎么变成吸附对象（样子的定义和规矩 = ./index.ts）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十七刀；原来是 src/freeform/snap-shape.ts，算法是大刀第三十六刀写的）。
// 上岸表第 10 件（edited 2026-11-28 by Claude Fable 5.2）：点在哪、每张面的一圈、法向、三角形读三角形的缓存（../tri-mesh，和显示同一份），不自己切；
//   这里只剩样子自己的事：藏没藏、线段、每张面的平面和平不平、把行号换成样子里的号。
// 上岸表第 64 件（edited 2026-11-28 by Claude Fable 5.2）：搬出编辑引擎，和样子本身住同一个目录。算法一个字没改。
//   只读递进来的那份表（2026-12-07 之前：元婴的真相，经网格小库 lib/mesh 的 meshTablesOf）和三角形的缓存；不 import src/freeform，不开编辑引擎的底座。
//   「某一列标没标」原来向显示借（src/freeform/display-geometry.ts 的 markerOf），现在两边都从网格小库拿。
// 这里知道的：点、边两张表的活不活、边的两头（edge.point）、藏着的面 / 边那两列（face.hidden、edge.hidden）。
// edited 2026-12-07 by Claude Fable 5.2（修改器工单第 1 刀）：不再拿读的面自己去读元婴，吃一份递进来的只读的表（derived attributes 交的）；是哪样东西由缓存本身盖上。
import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { markerOf } from "../../../lib/mesh/index.ts";
import { COPLANAR_TOL_DEFAULT } from "../../utilities/exact-math/vec3.ts";
import { forEachFaceRing, type DerivedTriMesh } from "../tri-mesh/index.ts";
import { PLANAR_BREP_GRID } from "../../document-model/geometry-type/planar-brep.ts";
import { ownFaces, type SnapTarget, type SnapTargetFrom } from "./index.ts";

/** 这份做法自己直接读真相的地方（别的经三角形的缓存读，那边自己报）：点、边两张表的行（活不活）、边的两头、藏着的面 / 边那两列。 */
const READS: ReadonlySet<string> = new Set(["edge.point", "face.hidden", "edge.hidden"]);
const DOMAINS: ReadonlySet<string> = new Set(["point", "edge", "face"]);
/** 账上这样东西写过的地方，这份做法读的有没有被写到（上岸表第 78 件，2026-11-29 Claude Fable 5.2）。表的说明写过、三张表整张换 / 加删行 / 列有增删也算。 */
function meshTouched(a: AssetTouched, planarBrep = false): boolean {
  if (a.notes) return true;
  for (const [domain, t] of a.tables) {
    if (!DOMAINS.has(domain)) continue;
    if (t.whole || t.rows || t.columnsChanged) return true;
    for (const c of t.columns) if (READS.has(`${domain}.${c}`) || (planarBrep && domain === "edge" && c === "sharp_edge")) return true;
  }
  return false;
}

function meshShape(geo: AttributeTables, tm: DerivedTriMesh, planarBrep = false): Omit<SnapTarget, "asset" | "motion"> {
  const nP = tm.pointRows, nF = tm.faceRows, nE = geo.rows("edge"), P = tm.position, start = tm.ringStart, rp = tm.ringPoint, N = tm.normal;
  const hf = markerOf(geo, "face", "hidden", nF), he = markerOf(geo, "edge", "hidden", nE);
  // 点：活着的
  const idx = new Int32Array(nP).fill(-1);
  let np = 0;
  for (let p = 0; p < nP; p++) if (geo.alive("point", p)) idx[p] = np++;
  const position = new Float64Array(3 * np), prow = new Int32Array(np);
  for (let p = 0; p < nP; p++) { const i = idx[p]; if (i < 0) continue; prow[i] = p; position[3 * i] = P[3 * p]; position[3 * i + 1] = P[3 * p + 1]; position[3 * i + 2] = P[3 * p + 2]; }
  // 线段：活着的、没藏的边（同显示那一层画出来的线；两头是两个不同的点由几何类型保证，上岸表第 100 件）
  const ep = nE ? geo.column("edge", "point") : new Int32Array(0);
  let ns = 0;
  for (let e = 0; e < nE; e++) if (geo.alive("edge", e) && !he(e)) ns++;
  const ends = new Int32Array(2 * ns), srow = new Int32Array(ns);
  const soft = planarBrep ? new Uint8Array(ns) : undefined;
  const pointKinds = planarBrep ? new Uint8Array(np) : undefined, softEnds: number[] = [];
  const sharp = planarBrep ? markerOf(geo, "edge", "sharp_edge", nE) : null;
  for (let e = 0, s = 0; e < nE; e++) {
    if (!geo.alive("edge", e)) continue;
    const a = idx[ep[2 * e]], b = idx[ep[2 * e + 1]], isSoft = sharp !== null && !sharp(e);
    if (pointKinds) {
      pointKinds[a] |= isSoft ? 1 : 2;
      pointKinds[b] |= isSoft ? 1 : 2;
      if (isSoft) softEnds.push(a, b);
    }
    if (he(e)) continue;
    ends[2 * s] = a; ends[2 * s + 1] = b; srow[s] = e;
    if (soft) soft[s] = Number(isSoft);
    s++;
  }
  // 面：画出来的（切出了三角形、没藏的）；藏不藏是这里自己读的列，三角形的缓存不认识
  const shown = (f: number): boolean => tm.triCount[f] > 0 && !hf(f);
  let nf = 0, nl = 0, triCount = 0;
  for (let f = 0; f < nF; f++) if (shown(f)) { nf++; nl += start[f + 1] - start[f]; triCount += tm.triCount[f]; }
  const loopStart = new Int32Array(nf + 1), loop = new Int32Array(nl), plane = new Float64Array(4 * nf), planar = new Uint8Array(nf), frow = new Int32Array(nf);
  const corners = new Int32Array(3 * triCount), tface = new Int32Array(triCount);
  const tol = planarBrep ? PLANAR_BREP_GRID.planeTolerance * PLANAR_BREP_GRID.metersPerGrid : COPLANAR_TOL_DEFAULT;
  const storedPlanes = planarBrep && nf > 0 ? geo.column("face", "plane") : null;
  const planeOrigin = storedPlanes ? new Float64Array(3 * nf) : undefined;
  const firstHole = tm.firstHole ? new Int32Array(nf + 1) : undefined, holeAt: number[] = [];
  for (let f = 0, i = 0, at = 0, t = 0; f < nF; f++) {
    if (!shown(f)) continue;
    const s0 = start[f], m = start[f + 1] - s0, pt = (j: number): number => rp[s0 + j];
    const nx = N[3 * f], ny = N[3 * f + 1], nz = N[3 * f + 2];
    plane[4 * i] = nx; plane[4 * i + 1] = ny; plane[4 * i + 2] = nz;
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < m; j++) {
      const row = pt(j), p = 3 * row;
      loop[at + j] = idx[row];
      if (!storedPlanes) { cx += P[p]; cy += P[p + 1]; cz += P[p + 2]; }
    }
    if (storedPlanes) {
      const o = 9 * f;
      const unit = PLANAR_BREP_GRID.metersPerGrid;
      const px = planeOrigin![3 * i] = storedPlanes[o] * unit;
      const py = planeOrigin![3 * i + 1] = storedPlanes[o + 1] * unit;
      const pz = planeOrigin![3 * i + 2] = storedPlanes[o + 2] * unit;
      plane[4 * i + 3] = nx * px + ny * py + nz * pz;
      planar[i] = 1;
    } else {
      const d = (nx * cx + ny * cy + nz * cz) / m;
      let flat = 1;
      for (let j = 0; j < m && flat; j++) {
        const p = 3 * pt(j);
        if (Math.abs(nx * P[p] + ny * P[p + 1] + nz * P[p + 2] - d) > tol) flat = 0;
      }
      plane[4 * i + 3] = d;
      planar[i] = flat;
    }
    frow[i] = f;
    if (firstHole) {
      forEachFaceRing(tm, f, (s) => { if (s !== s0) holeAt.push(at + s - s0); });
      firstHole[i + 1] = holeAt.length;
    }
    for (let k = 3 * tm.triStart[f], e = k + 3 * tm.triCount[f]; k < e; k += 3) { corners[3 * t] = idx[pt(tm.tri[k])]; corners[3 * t + 1] = idx[pt(tm.tri[k + 1])]; corners[3 * t + 2] = idx[pt(tm.tri[k + 2])]; tface[t++] = i; }
    at += m; loopStart[++i] = at;
  }
  const holes = firstHole && holeAt.length ? { firstHole, holeAt: Int32Array.from(holeAt) } : {};
  const own = ownFaces(np, ends, loopStart, loop, holes);
  const softPairs = Int32Array.from(softEnds);
  const softBoundaries = softPairs.length
    ? { ends: softPairs, ...ownFaces(np, softPairs, loopStart, loop, holes).segments }
    : undefined;
  return {
    coplanarTol: tol,
    ...(planarBrep ? { planarBrep: true } : {}),
    ...(softBoundaries ? { softBoundaries } : {}),
    points: { count: np, position, row: prow, ...own.points,
      ...(pointKinds && softPairs.length ? { snapExcluded: pointKinds.map((k) => Number(k === 1)) } : {}) },
    segments: { count: ns, ends, row: srow, ...own.segments, ...(soft?.includes(1) ? { soft } : {}) },
    faces: { count: nf, loopStart, loop, plane, planar, row: frow, ...(planeOrigin ? { planeOrigin } : {}), ...holes },
    tris: { count: triCount, corners, face: tface },
  };
}

/** 多边形网格的那一份做法（登记时和它的三角形缓存一起交给 openSnapTargets）。 */
export const MESH_SNAP_TARGET: SnapTargetFrom = meshShape;
/** 多边形网格的那一份「写过的算不算数」（同上，一起交）。 */
export const MESH_SNAP_TARGET_TOUCHED: (a: AssetTouched) => boolean = meshTouched;

export const PLANAR_BREP_SNAP_TARGET: SnapTargetFrom = (geo, tris) => meshShape(geo, tris, true);
export const PLANAR_BREP_SNAP_TARGET_TOUCHED = (a: AssetTouched): boolean => meshTouched(a, true);
