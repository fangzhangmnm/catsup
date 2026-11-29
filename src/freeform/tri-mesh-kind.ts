// src/freeform/tri-mesh-kind.ts —— 自由建模交给三角形缓存（src/derived-tri-mesh）的那一份：一样自由建模的网格怎么切成三角形、账上写过的算哪一种、只挪了点怎么补。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 10 件；同日 user：「搬，是一个独立的模块」——服务那一半搬去 src/derived-tri-mesh，这里只留自由建模自己的知识）。
// 这里知道的：真相五列（lib/mesh 的 MESH_COLUMNS）、表的说明（点的单位写在那里）、底座的读（MeshView）、切面的函数（kernel/face-geometry.ts）。
//   藏没藏、材质、平滑、选中这些列这里不认识——那是读三角形的人（显示、能吸的样子）自己往上叠的。
// 这里不知道的：留不留、什么时候问、名单、对账——那是服务的事。
// 怎么分三种（touched）：四张表有加行 / 删行 / 列有增删、位置之外的真相列被写过、说明被写过 = 整份重算；只有 point.position 被写过 = 能补；别的列 = 没关系。
// 怎么补（patch）：拿算的时候留下的那一列位置和现在的逐格比，真变了的点才算动过；只重算用到这些点的面（法向、三角形）和这些点的位置。
//   比的是数、不是账，所以账多报、拖动每一帧退回再写、撤销重做，补出来的都和从头算的一样。
//   找用到这些点的面：自己数一份「点 → 面」（第一次补的时候数，随角数；整份重算就没有了）。不问元婴的反查——那只在编辑态有，这里不用知道编辑态。
//   代价（指导意见）：一趟比位置（随点数，只是比数）+ 动过的点挨着的面。
import type { AssetReader, AssetTouched, Guid } from "../../lib/asset-workpiece/index.ts";
import { MESH_COLUMNS, meshTablesOf } from "../../lib/mesh/index.ts";
import type { DerivedTriMesh, TriMeshDirt, TriMeshKind } from "../derived-tri-mesh/index.ts";
import { meshViewOrWhy } from "./kernel/edit-mesh-on-asset.ts";
import { faceTriangles } from "./kernel/face-geometry.ts";

/** 算的时候顺手留下的、只有补的时候用的东西。 */
interface State {
  /** 算的时候 point.position 那一列原样的数（只用来比哪几个点动过）。 */
  readonly raw: Float64Array;
  /** 点 → 用到它的面（第一次补的时候数）。 */
  faces: { readonly start: Int32Array; readonly face: Int32Array } | null;
}

/** 一份几何的数组最多这么多格（同显示：超了 = 太大，读不懂）。 */
const MAX_CELLS = 1 << 27;
const DOMAINS: ReadonlySet<string> = new Set(["point", "corner", "face", "edge"]);
const TRUTH: ReadonlySet<string> = new Set(MESH_COLUMNS);

/** 从真相从头算一份。读不懂 = 原因。 */
function build(r: AssetReader, g: Guid): { readonly mesh: DerivedTriMesh; readonly state: State } | string {
  const view = meshViewOrWhy(r, g);
  if (typeof view === "string") return view;
  const geo = meshTablesOf(r, g);
  if (!geo.domains().includes("point")) return "there are no points";
  const nP = geo.rows("point"), nC = geo.rows("corner"), nF = geo.rows("face"), nE = geo.rows("edge");
  if (nC > MAX_CELLS / 9 || nE + nC > MAX_CELLS / 6 || nP > MAX_CELLS / 3) return "too large";
  const q = geo.column("point", "position"), raw = new Float64Array(3 * nP);
  for (let p = 0; p < nP; p++) {
    const o = 3 * p;
    raw[o] = q[o]; raw[o + 1] = q[o + 1]; raw[o + 2] = q[o + 2];
    if (geo.alive("point", p) && !(Number.isFinite(q[o]) && Number.isFinite(q[o + 1]) && Number.isFinite(q[o + 2]))) return `point ${p} has a coordinate that is not a finite number`;
  }
  // 点：换成米只在底座一处（pointsAt）
  const position = new Float64Array(3 * nP);
  { const live: number[] = []; for (let p = 0; p < nP; p++) if (view.pointAlive(p)) live.push(p);
    const m = new Float64Array(3 * live.length); view.pointsAt(live, m);
    for (let i = 0; i < live.length; i++) { const o = 3 * live[i]; position[o] = m[3 * i]; position[o + 1] = m[3 * i + 1]; position[o + 2] = m[3 * i + 2]; } }
  // 每张面的一圈
  const ringStart = new Int32Array(nF + 1), triStart = new Int32Array(nF + 1);
  let ring: number[] = [];
  for (let f = 0; f < nF; f++) {
    if (view.faceAlive(f)) for (const c of view.ringCorners(f)) ring.push(c);
    ringStart[f + 1] = ring.length;
    const m = ringStart[f + 1] - ringStart[f];
    triStart[f + 1] = triStart[f] + (m >= 3 ? m - 2 : 0);
  }
  const ringCorner = Int32Array.from(ring); ring = [];
  const ringPoint = new Int32Array(ringCorner.length);
  for (let k = 0; k < ringCorner.length; k++) ringPoint[k] = view.cornerPoint(ringCorner[k]);
  // 每张面的法向和三角形
  const normal = new Float64Array(3 * nF), triCount = new Int32Array(nF), tri = new Int32Array(3 * triStart[nF]);
  const mesh: DerivedTriMesh = { pointRows: nP, faceRows: nF, position, ringStart, ringCorner, ringPoint, normal, triStart, triCount, tri };
  const cut = cutter(view, mesh);
  for (let f = 0; f < nF; f++) cut(f);
  return { mesh, state: { raw, faces: null } };
}

/** 交回「把面 f 重切一遍、写进 mesh」的函数（整份算和只补几张面用同一个）。 */
function cutter(view: Exclude<ReturnType<typeof meshViewOrWhy>, string>, mesh: DerivedTriMesh): (f: number) => void {
  let buf = new Int32Array(48);
  const n = new Float64Array(3);
  return (f) => {
    const m = mesh.ringStart[f + 1] - mesh.ringStart[f];
    if (m < 3) return;   // 没有圈（死着的面）、不到三个角：法向 0、没有三角形
    if (buf.length < 3 * m) buf = new Int32Array(3 * m);
    const t = faceTriangles(view, f, buf, n);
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

/** 只挪了点：照现在的位置原地补。补成了 = true；有对不上的（行数变了、动的点不是活的、坐标不是有限的数、读不懂……）= false，服务会整份重算。 */
function patch(r: AssetReader, g: Guid, mesh: DerivedTriMesh, state: State): boolean {
  const raw = state.raw;
  const view = meshViewOrWhy(r, g);
  if (typeof view === "string") return false;
  const geo = meshTablesOf(r, g);
  if (geo.rows("point") !== mesh.pointRows || geo.rows("face") !== mesh.faceRows) return false;
  const q = geo.column("point", "position"), moved: number[] = [];
  for (let p = 0, o = 0; p < mesh.pointRows; p++, o += 3) {
    if (q[o] === raw[o] && q[o + 1] === raw[o + 1] && q[o + 2] === raw[o + 2]) continue;
    if (!view.pointAlive(p) || !(Number.isFinite(q[o]) && Number.isFinite(q[o + 1]) && Number.isFinite(q[o + 2]))) return false;
    raw[o] = q[o]; raw[o + 1] = q[o + 1]; raw[o + 2] = q[o + 2];
    moved.push(p);
  }
  if (!moved.length) return true;
  const at = new Float64Array(3 * moved.length);
  view.pointsAt(moved, at);
  for (let i = 0; i < moved.length; i++) { const o = 3 * moved[i]; mesh.position[o] = at[3 * i]; mesh.position[o + 1] = at[3 * i + 1]; mesh.position[o + 2] = at[3 * i + 2]; }
  const pf = (state.faces ??= facesOfPoints(mesh)), cut = cutter(view, mesh), done = new Set<number>();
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

/** 自由建模的网格（definition_type = "mesh"）交给三角形缓存的那一份。 */
export const FREEFORM_TRI_MESH: TriMeshKind<State> = Object.freeze({ build, touched, patch });
