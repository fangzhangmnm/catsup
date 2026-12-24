// 面由外圈和零到多圈洞组成的几何，共用这套三角形缓存的构建与补算。
// GPT-6.2 Sol（Codex，型号由用户在本次会话确认）· 2026-12-21
// edited 2026-12-24 by Claude Code（BRep 第 27 刀）：递进来的从「全部真相列」改成「切三角形要读的列」，planar_brep 有几列真相和切三角形不相干。
import { pointPositionPerMeter, type FaceRings } from "../../../lib/mesh/index.ts";
import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import type { TruthColumn } from "../../document-model/geometry-type/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { DerivedTriMesh, TriMeshDirt, TriMeshKind } from "./index.ts";

/** 算的时候顺手留下的、只有补的时候用的东西。 */
export interface State {
  /** 算的时候 point.position 那一列原样的数（比哪几个点真的动过；格数的那一种切面也读它）。 */
  readonly raw: Float64Array;
  /** 点的位置那一列一米是多少格。 */
  readonly perMeter: number;
  /** 点 → 用到它的面（第一次补的时候数）。 */
  faces: { readonly start: Int32Array; readonly face: Int32Array } | null;
}

type CutFace = (face: number, points: Float64Array, count: number, holes: readonly number[], out: Int32Array, normal: Float64Array) => number;

/** 几何类型提供读圈、切三角形要读的真相列和切法。坐标换算、缓存容量和补算都从这里走。
 *  columnsRead 之外的列、表被写到都不算（不重切）；漏写一列 = 那一列改了缓存还是旧的。 */
export function boundaryTriMesh(
  columnsRead: readonly TruthColumn[],
  readRings: (geo: AttributeTables) => FaceRings,
  cutterOf: (geo: AttributeTables) => CutFace,
  positionUnit: "meters" | "grid",
): TriMeshKind<State> {
  const domains = new Set(columnsRead.map((c) => c.domain));
  const read = new Set(columnsRead.map((c) => `${c.domain}.${c.column}`));

  /** 从递进来的表从头算一份。 */
  function build(geo: AttributeTables): { readonly mesh: DerivedTriMesh; readonly state: State } {
    const rings = readRings(geo), perMeter = pointPositionPerMeter(geo);
    const nP = geo.rows("point"), nF = geo.rows("face");
    // 点：原样的数留一份（补的时候比）；换成米只在这里一处。死着的行 = 0
    const q = geo.column("point", "position"), raw = new Float64Array(3 * nP), position = new Float64Array(3 * nP);
    for (let p = 0; p < nP; p++) {
      const o = 3 * p;
      raw[o] = q[o]; raw[o + 1] = q[o + 1]; raw[o + 2] = q[o + 2];
      if (!geo.alive("point", p)) continue;
      position[o] = q[o] / perMeter; position[o + 1] = q[o + 1] / perMeter; position[o + 2] = q[o + 2] / perMeter;
    }
    // 每张面的外圈和洞
    const ringStart = rings.start, ringCorner = rings.corners, triStart = new Int32Array(nF + 1);
    const { firstHole, holeAt } = rings;
    for (let f = 0; f < nF; f++) {
      const m = ringStart[f + 1] - ringStart[f];
      const h = firstHole ? firstHole[f + 1] - firstHole[f] : 0;
      const end = triStart[f] + (m >= 3 ? m + 2 * h - 2 : 0);
      if (end > 0x7fffffff) throw new RangeError("too many triangles");
      triStart[f + 1] = end;
    }
    const ringPoint = new Int32Array(ringCorner.length);
    if (ringCorner.length) { const cp = geo.column("corner", "point"); for (let k = 0; k < ringCorner.length; k++) ringPoint[k] = cp[ringCorner[k]]; }
    // 每张面的法向和三角形
    const normal = new Float64Array(3 * nF), triCount = new Int32Array(nF), tri = new Int32Array(3 * triStart[nF]);
    const mesh: DerivedTriMesh = { pointRows: nP, faceRows: nF, position, ringStart, ringCorner, ringPoint, normal, triStart, triCount, tri,
      ...(firstHole ? { firstHole, holeAt } : {}) };
    const cut = cutter(mesh, positionUnit === "grid" ? raw : position, cutterOf(geo));
    for (let f = 0; f < nF; f++) cut(f);
    return { mesh, state: { raw, perMeter, faces: null } };
  }

  /** 只挪了点（账上只有 point.position 被写过，所以行数、死活、单位都没变）：照现在的位置原地补。
   *  points = 账报来的点，只看它们；null = 说不出是哪几个，全部比一遍。报来的可能没真动、可能超出点表。 */
  function patch(geo: AttributeTables, mesh: DerivedTriMesh, state: State, points: Int32Array | null): boolean {
    const raw = state.raw, perMeter = state.perMeter;
    const q = geo.column("point", "position"), moved: number[] = [];
    for (let i = 0, n = points ? points.length : mesh.pointRows; i < n; i++) {
      const p = points ? points[i] : i, o = 3 * p;
      if (p >= mesh.pointRows) break;   // 升序：后面的都超出
      if (q[o] === raw[o] && q[o + 1] === raw[o + 1] && q[o + 2] === raw[o + 2]) continue;
      raw[o] = q[o]; raw[o + 1] = q[o + 1]; raw[o + 2] = q[o + 2];
      if (!geo.alive("point", p)) continue;
      mesh.position[o] = q[o] / perMeter; mesh.position[o + 1] = q[o + 1] / perMeter; mesh.position[o + 2] = q[o + 2] / perMeter;
      moved.push(p);
    }
    if (!moved.length) return true;
    const pf = (state.faces ??= facesOfPoints(mesh)), cut = cutter(mesh, positionUnit === "grid" ? raw : mesh.position, cutterOf(geo)), done = new Set<number>();
    for (const p of moved) for (let i = pf.start[p]; i < pf.start[p + 1]; i++) {
      const f = pf.face[i];
      if (done.has(f)) continue;
      done.add(f); cut(f);
    }
    return true;
  }

  /** 账上这样东西写过的 → 没关系 / 能补 / 得重来。 */
  function touched(a: AssetTouched): TriMeshDirt {
    if (a.notes) return "rebuild";
    let d: TriMeshDirt = "clean";
    for (const [domain, t] of a.tables) {
      if (!domains.has(domain)) continue;
      if (t.whole || t.rows || t.columnsChanged) return "rebuild";
      for (const c of t.columns) {
        if (domain === "point" && c === "position") d = "patch";
        else if (read.has(`${domain}.${c}`)) return "rebuild";
      }
    }
    return d;
  }

  const movedPoints = (a: AssetTouched): Int32Array | null => a.tables.get("point")?.rowsTouched?.cells("position") ?? null;

  return Object.freeze({ build, touched, movedPoints, patch });
}

/** 整份算和只补几张面共用这份草稿和写回流程。 */
function cutter(mesh: DerivedTriMesh, positions: Float64Array, triangles: CutFace): (f: number) => void {
  let buf = new Int32Array(48), P = new Float64Array(48);
  const n = new Float64Array(3), holes: number[] = [];
  const { firstHole, holeAt } = mesh;
  return (f) => {
    const s = mesh.ringStart[f], m = mesh.ringStart[f + 1] - s;
    if (m < 3) return;
    const capacity = mesh.triStart[f + 1] - mesh.triStart[f];
    if (buf.length < 3 * capacity) buf = new Int32Array(3 * capacity);
    if (P.length < 3 * m) P = new Float64Array(3 * m);
    for (let j = 0; j < m; j++) {
      const o = 3 * mesh.ringPoint[s + j];
      P[3 * j] = positions[o]; P[3 * j + 1] = positions[o + 1]; P[3 * j + 2] = positions[o + 2];
    }
    holes.length = 0;
    if (firstHole && holeAt) {
      for (let i = firstHole[f]; i < firstHole[f + 1]; i++) holes.push(holeAt[i] - s);
    }
    const t = triangles(f, P, m, holes, buf, n);
    if (!Number.isInteger(t) || t < 0 || t > capacity) throw new Error(`face ${f}: ${t} triangles for capacity ${capacity}`);
    mesh.normal[3 * f] = n[0]; mesh.normal[3 * f + 1] = n[1]; mesh.normal[3 * f + 2] = n[2];
    mesh.triCount[f] = t;
    mesh.tri.set(buf.subarray(0, 3 * t), 3 * mesh.triStart[f]);
  };
}

/** 点 → 用到它的面（照圈数一遍；一张面用同一个点两次就记两次，重切时自己去重）。 */
function facesOfPoints(m: DerivedTriMesh): { readonly start: Int32Array; readonly face: Int32Array } {
  const start = new Int32Array(m.pointRows + 1);
  for (let k = 0; k < m.ringPoint.length; k++) start[m.ringPoint[k] + 1]++;
  for (let p = 0; p < m.pointRows; p++) start[p + 1] += start[p];
  const face = new Int32Array(m.ringPoint.length), at = start.slice(0, m.pointRows);
  for (let f = 0; f < m.faceRows; f++) for (let k = m.ringStart[f]; k < m.ringStart[f + 1]; k++) face[at[m.ringPoint[k]]++] = f;
  return { start, face };
}
