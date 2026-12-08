// src/derived-data/tri-mesh/from-mesh.ts —— 多边形网格（自由建模的那一种表）怎么变成三角形的缓存：怎么切、账上写过的算哪一种、只挪了点怎么补。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 10 件，原来在 src/freeform/tri-mesh-kind.ts）；
// 2026-11-28 edited by Claude Fable 5.2（上岸表第 63 件，user：「三角形的缓存是地基里的派生数据，怎么算它不该由编辑引擎说，也不该靠编辑引擎的底座才读得了表」）：
//   搬出编辑引擎，和缓存本身（./index.ts）住同一个目录（user 同日：按产出的东西分，src/derived-data/tri-mesh/ 里放缓存本身 +「从多边形网格怎么切」这份做法）。
//   不再开编辑引擎的底座：直接读元婴的真相（src/document-model/asset-workpiece 的读的面），每张面的圈问网格小库（lib/mesh），切面问几何算法小库（src/utilities/geometry），单位问度量衡小库（src/utilities/units）。
//   不 import src/freeform。
// 这里知道的：真相六列（问几何类型的登记 MESH_GEOMETRY_TYPE.truthColumns）、点的位置那一列写的单位。藏没藏、材质、平滑、选中这些列这里不认识——那是读三角形的人（显示、吸附对象）自己往上叠的。
// 这里不知道的：留不留、什么时候问、名单、对账——那是缓存本身（./index.ts）的事；它也不 import 这个文件（它不认识任何一种几何）。
// 上岸表第 100 件（edited 2026-11-29 by Claude Opus 5.5；user 11-29：「都拿掉」）：不再查。只对几何类型是 mesh 的定义开（../of-document.ts），
//   真相六列、单位、圈、角的边由几何类型在落定前和打开文件时查过；坐标是有限的数由表自己保证（存双精度的列写不进非有限的数）。这里只读、只切。
// 怎么分三种（touched）：四张表有加行 / 删行 / 列有增删、位置之外的真相列被写过、说明被写过 = 整份重算；只有 point.position 被写过 = 能补；别的列 = 没关系。
// 怎么补（patch）：拿算的时候留下的那一列位置和现在的逐格比，真变了的点才算动过；只重算用到这些点的面（法向、三角形）和这些点的位置。
//   比的是数、不是账，所以账多报、拖动每一帧退回再写、撤销重做，补出来的都和从头算的一样。
//   圈不重读：能补 = 只有位置被写过，圈还是算的时候那一份（缓存里的 ringPoint）。
//   找用到这些点的面：自己数一份「点 → 面」（第一次补的时候数，随角数；整份重算就没有了）。不问元婴的反查——问了它就给这样东西建一份留着，这里只是偶尔补一次，用不着。
//   代价（指导意见）：一趟比位置（随点数，只是比数）+ 动过的点挨着的面。整份重算 = 认一遍圈（随角数）+ 每张面切一次。
// edited 2026-12-07 by Claude Fable 5.2（修改器工单第 1 刀）：不再拿读的面自己去读元婴，吃一份递进来的只读的表（derived attributes 交的；这里不知道它是存着的还是算出来的）。
import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { pointPositionPerMeter, readMesh } from "../../../lib/mesh/index.ts";
import { MESH_GEOMETRY_TYPE } from "../../document-model/geometry-type/index.ts";
import { ringTriangles } from "../../utilities/geometry/index.ts";
import type { DerivedTriMesh, TriMeshDirt, TriMeshKind } from "./index.ts";

/** 算的时候顺手留下的、只有补的时候用的东西。 */
interface State {
  /** 算的时候 point.position 那一列原样的数（只用来比哪几个点动过）。 */
  readonly raw: Float64Array;
  /** 点的位置那一列一米是多少格。 */
  readonly perMeter: number;
  /** 点 → 用到它的面（第一次补的时候数）。 */
  faces: { readonly start: Int32Array; readonly face: Int32Array } | null;
}

const DOMAINS: ReadonlySet<string> = new Set(["point", "corner", "face", "edge"]);
const TRUTH: ReadonlySet<string> = new Set(MESH_GEOMETRY_TYPE.truthColumns.map((c) => `${c.domain}.${c.column}`));

/** 从递进来的表从头算一份。 */
function build(geo: AttributeTables): { readonly mesh: DerivedTriMesh; readonly state: State } {
  const rings = readMesh(geo), perMeter = pointPositionPerMeter(geo);
  const nP = geo.rows("point"), nF = geo.rows("face");
  // 点：原样的数留一份（补的时候比）；换成米只在这里一处。死着的行 = 0
  const q = geo.column("point", "position"), raw = new Float64Array(3 * nP), position = new Float64Array(3 * nP);
  for (let p = 0; p < nP; p++) {
    const o = 3 * p;
    raw[o] = q[o]; raw[o + 1] = q[o + 1]; raw[o + 2] = q[o + 2];
    if (!geo.alive("point", p)) continue;
    position[o] = q[o] / perMeter; position[o + 1] = q[o + 1] / perMeter; position[o + 2] = q[o + 2] / perMeter;
  }
  // 每张面的一圈
  const ringStart = rings.start, ringCorner = rings.corners, triStart = new Int32Array(nF + 1);
  for (let f = 0; f < nF; f++) { const m = ringStart[f + 1] - ringStart[f]; triStart[f + 1] = triStart[f] + (m >= 3 ? m - 2 : 0); }
  const ringPoint = new Int32Array(ringCorner.length);
  if (ringCorner.length) { const cp = geo.column("corner", "point"); for (let k = 0; k < ringCorner.length; k++) ringPoint[k] = cp[ringCorner[k]]; }
  // 每张面的法向和三角形
  const normal = new Float64Array(3 * nF), triCount = new Int32Array(nF), tri = new Int32Array(3 * triStart[nF]);
  const mesh: DerivedTriMesh = { pointRows: nP, faceRows: nF, position, ringStart, ringCorner, ringPoint, normal, triStart, triCount, tri };
  const cut = cutter(mesh);
  for (let f = 0; f < nF; f++) cut(f);
  return { mesh, state: { raw, perMeter, faces: null } };
}

/** 交回「把面 f 重切一遍、写进 mesh」的函数（整份算和只补几张面用同一个）：圈上的点的位置（米）从 mesh 里读进草稿，交给几何算法小库。 */
function cutter(mesh: DerivedTriMesh): (f: number) => void {
  let buf = new Int32Array(48), P = new Float64Array(48);
  const n = new Float64Array(3), pos = mesh.position;
  return (f) => {
    const s = mesh.ringStart[f], m = mesh.ringStart[f + 1] - s;
    if (m < 3) return;   // 没有圈（死着的面）、不到三个角：法向 0、没有三角形
    if (buf.length < 3 * m) { buf = new Int32Array(3 * m); P = new Float64Array(3 * m); }
    for (let j = 0; j < m; j++) { const o = 3 * mesh.ringPoint[s + j]; P[3 * j] = pos[o]; P[3 * j + 1] = pos[o + 1]; P[3 * j + 2] = pos[o + 2]; }
    const t = ringTriangles(P, m, buf, n);
    if (t > m - 2) throw new Error(`face ${f} with ${m} corners was cut into ${t} triangles`);   // 位子按角数 − 2 留的；切法不加点，到不了这里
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

/** 只挪了点（账上只有 point.position 被写过，所以行数、死活、单位都没变）：照现在的位置原地补。 */
function patch(geo: AttributeTables, mesh: DerivedTriMesh, state: State): boolean {
  const raw = state.raw, perMeter = state.perMeter;
  const q = geo.column("point", "position"), moved: number[] = [];
  for (let p = 0, o = 0; p < mesh.pointRows; p++, o += 3) {
    if (q[o] === raw[o] && q[o + 1] === raw[o + 1] && q[o + 2] === raw[o + 2]) continue;
    raw[o] = q[o]; raw[o + 1] = q[o + 1]; raw[o + 2] = q[o + 2];
    mesh.position[o] = q[o] / perMeter; mesh.position[o + 1] = q[o + 1] / perMeter; mesh.position[o + 2] = q[o + 2] / perMeter;
    moved.push(p);
  }
  if (!moved.length) return true;
  const pf = (state.faces ??= facesOfPoints(mesh)), cut = cutter(mesh), done = new Set<number>();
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
    if (!DOMAINS.has(domain)) continue;
    if (t.whole || t.rows || t.columnsChanged) return "rebuild";
    for (const c of t.columns) {
      if (domain === "point" && c === "position") d = "patch";
      else if (TRUTH.has(`${domain}.${c}`)) return "rebuild";
    }
  }
  return d;
}

/** 多边形网格（geometry_type = "mesh"）交给三角形缓存的那一份做法。 */
export const MESH_TRI_MESH: TriMeshKind<State> = Object.freeze({ build, touched, patch });
