// src/pick/index.ts —— 拾取：屏幕上一个位置 → 哪一个摆放上的哪张面 / 哪条边 / 哪个点（大刀第三十四刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十四刀」。
// 重新做，照老规矩的意思、用新的东西（user：「拾取本身重新做可以参考老代码，但是用新的东西」「老的结构不要有任何 adapt」）：
//   读的是新的线自己的东西，不读、不适配老的合成视图和老内核的编号。
//   物体 = walk（lib/expansion）；一份几何的三角形和线 = displayGeometry（切三角形只许这一份：点得中的 = 画出来的）；
//   点 = 那一份 point.position 活着的行；点、边挨着哪几张面 = 每张面的角照先后（lib/mesh 的 readMesh，认网格只在那一处）+ 角指着的点。
// 规矩（施工单第三节那张表；意思照老的 src/editor/pick.ts、solver.ts 的 occludedBy，代码没抄）：
//   ① 量距离只经指针的度量（pf.distTo / distToSeg），不看屏幕坐标。
//   ② 点 > 边 > 面。点、边取容差之内度量上最近的；面取沿射线最近的（两面都算）。
//   ③ 点、边只在看得见的时候参赛：从它沿 pf.viewDir 往眼睛那边，碰到别的三角形 = 被挡住，不算。
//      贴在面上（沿视线 SURFACE 之内）不算挡。
//   ④ 一个点不被自己挨着的面挡；边上的点不被这条边两侧的面挡（按角的表判挨着，不按贴不贴在平面上判）。
//   ⑤ X 光 = 永远不挡；X 光时只拾点和边，不拾面。
//   ⑥ 点 / 边 / 面三个开关，关掉的那一级不参赛，下一级顶上。点自己的半径可以单给。
//   ⑦ 藏着的物体（走法的 hidden）不参赛、也不挡；指着不在的（missing）同样。转圈的摆放不往下走，它自己照算（同显示那一层）。
// 和显示那一层一样只认 definition_type = "mesh" 的；读不懂的几何（displayGeometry 交 unreadable）不参赛、也不挡。
// 这一刀不带：屏幕上的索引、框选、软边和折线的规矩（边一律可拾）、面心的小点、吸附、处境、层的开关（显示那一层的 eye 这里没有）。
// 补出来的边（显示几何里 lines.edge = -1 的，边那张表里没有这一行）：没有行号可交，不参赛。
// 每点一下现读现算，交回之后一样都不留（一次调用里同一份几何只算一次显示几何）。
// 代价（指导意见）：一次 = 每份摆着的网格体算一次显示几何 + 每个摆放的三角形变到世界一次 + 每个三角形和射线交一次；
//   每个比当前最好还近的点 / 边候选，再拿全场的三角形查一次挡没挡。没有空间索引：随全场的三角形数涨。
import type { AssetDoc, AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import { walk, type Answer } from "../../lib/expansion/index.ts";
import { meshTablesOf, readMesh } from "../../lib/mesh/index.ts";
import { displayGeometry } from "../workpiece-view/display-geometry.ts";
import type { PointerFrame, Ray, Viewport } from "../view/pointer-frame.ts";

type Vec3 = Ray["origin"];

export interface PickHit {
  readonly path: readonly string[];        // 从根下来的部件 GUID（和 placementOf 的路径同一种）
  readonly asset: Guid;                     // 哪一份几何
  readonly domain: "point" | "edge" | "face";
  readonly row: number;                     // 那一份几何自己表里的行号
  readonly at: Vec3;                        // 点中的地方，世界坐标，米
  readonly locked: boolean;                 // 这个物体一路传下来是不是锁着（选不选由上面定）
}
export interface PickOptions {
  readonly tolerance: number;               // 边的容差，本帧的量纲
  readonly pointTolerance?: number;         // 点自己的半径；不给 = tolerance
  readonly kinds?: { readonly points?: boolean; readonly edges?: boolean; readonly faces?: boolean };
  readonly xray?: boolean;
}

/** point.position 的单位：lib/mesh 认的网格写着 unit.point.position = "1e-6 m"（readMesh 查过，画得出来的才进 insts），读出来乘它 = 米（同 display-geometry.ts）。 */
const POS_TO_M = 1e-6;
/** 贴在面上：沿视线这么近（米）之内碰到的面不算挡（意思同老的 occludedBy 用的共面容差 10 微米）。 */
const SURFACE = 1e-5;

/** 一个摆着的、画得出来的网格体（这一次调用里的）。 */
interface Inst {
  readonly path: readonly string[];
  readonly asset: Guid;
  readonly locked: boolean;
  readonly m: Float64Array;                 // 世界矩阵 3×4 行优先
  readonly face: Int32Array;                // 每个三角形来自哪张面
  readonly w: Float64Array;                 // 三角形的顶点，世界坐标，每三角形 9 个数
  readonly la: ArrayLike<number>; readonly lb: ArrayLike<number>; readonly ledge: Int32Array; readonly nl: number;
}

export function pickAt(reader: AssetReader, root: Guid, pf: PointerFrame, vp: Viewport, x: number, y: number, opts: PickOptions): PickHit | null {
  const xray = !!opts.xray, kinds = opts.kinds ?? {};
  const insts = instances(reader, root);
  const r = pf.ray(x, y, vp);

  // ③④ 挡没挡：从 p 沿 viewDir 往眼睛那边，碰到别的三角形（自己挨着的面除外）= 挡住
  const occluded = (p: Vec3, self: Inst, own: ReadonlySet<number>): boolean => {
    if (xray) return false;
    const d = pf.viewDir(p);
    for (const it of insts) {
      const w = it.w;
      for (let t = 0, n = it.face.length; t < n; t++) {
        if (it === self && own.has(it.face[t])) continue;
        const s = hitTri(p.x, p.y, p.z, d.x, d.y, d.z, w, 9 * t);
        if (s > SURFACE) return true;
      }
    }
    return false;
  };

  // 点
  if (kinds.points !== false) {
    let best: PickHit | null = null, bd = opts.pointTolerance ?? opts.tolerance;
    for (const it of insts) {
      const pt = reader.table(it.asset, "point");
      if (!pt || !pt.columns().some((c) => c.name === "position")) continue;
      const pos = pt.column("position"), has = pt.has("position");
      let adj: Adjacency | null = null;
      for (let i = 0; i < pt.end; i++) {
        if (!pt.alive(i) || (has && !has[i])) continue;
        const p = apply(it.m, pos[3 * i] * POS_TO_M, pos[3 * i + 1] * POS_TO_M, pos[3 * i + 2] * POS_TO_M);
        const dd = pf.distTo(x, y, p, vp);
        if (!(dd <= bd)) continue;
        adj ??= adjacency(reader, it.asset);
        if (occluded(p, it, adj.facesOfPoint(i))) continue;
        bd = dd; best = { path: it.path, asset: it.asset, domain: "point", row: i, at: p, locked: it.locked };
      }
    }
    if (best) return best;
  }

  // 边：画出来的线（补出来的、没有行号的不参赛）
  if (kinds.edges !== false) {
    let best: PickHit | null = null, bd = opts.tolerance;
    for (const it of insts) {
      let adj: Adjacency | null = null;
      for (let i = 0; i < it.nl; i++) {
        const row = it.ledge[i];
        if (row < 0) continue;
        const a = apply(it.m, it.la[3 * i], it.la[3 * i + 1], it.la[3 * i + 2]), b = apply(it.m, it.lb[3 * i], it.lb[3 * i + 1], it.lb[3 * i + 2]);
        const { d, t } = pf.distToSeg(x, y, a, b, vp);
        if (!(d <= bd)) continue;
        const q = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: a.z + t * (b.z - a.z) };
        adj ??= adjacency(reader, it.asset);
        if (occluded(q, it, adj.facesOfEdge(row))) continue;
        bd = d; best = { path: it.path, asset: it.asset, domain: "edge", row, at: q, locked: it.locked };
      }
    }
    if (best) return best;
  }

  // ⑤ X 光只拾点和边
  if (xray || kinds.faces === false) return null;
  // 面：沿射线最近的三角形，交它的面
  let best: PickHit | null = null, bt = Infinity;
  const o = r.origin, dv = r.dir;
  for (const it of insts) {
    for (let t = 0, n = it.face.length; t < n; t++) {
      const s = hitTri(o.x, o.y, o.z, dv.x, dv.y, dv.z, it.w, 9 * t);
      if (s > 0 && s < bt) {
        bt = s;
        best = { path: it.path, asset: it.asset, domain: "face", row: it.face[t], at: { x: o.x + s * dv.x, y: o.y + s * dv.y, z: o.z + s * dv.z }, locked: it.locked };
      }
    }
  }
  return best;
}

/** 走一趟：摆着的、没藏、指着的在、画得出来的网格体，每个摆放一份（矩阵拷下来；三角形变到世界）。 */
function instances(reader: AssetReader, root: Guid): Inst[] {
  const out: Inst[] = [];
  const geo = new Map<Guid, ReturnType<typeof displayGeometry>>();
  walk(reader, root, (o): Answer => {
    if (o.hidden || o.missing) return "skip";
    const doc = reader.find(o.asset, []) as AssetDoc | undefined;
    if (doc?.definition_type === "mesh") {
      let g = geo.get(o.asset);
      if (!g) geo.set(o.asset, (g = displayGeometry(meshTablesOf(reader, o.asset), doc.smooth_default)));
      if (g.kind === "drawn") {
        const m = Float64Array.from(o.matrix), tr = g.geometry.tris, ln = g.geometry.lines;
        const lp = tr.attributes.position.array, nt = tr.face.length, w = new Float64Array(9 * nt);
        for (let k = 0; k < 3 * nt; k++) {
          const px = lp[3 * k], py = lp[3 * k + 1], pz = lp[3 * k + 2];
          w[3 * k] = m[0] * px + m[1] * py + m[2] * pz + m[3];
          w[3 * k + 1] = m[4] * px + m[5] * py + m[6] * pz + m[7];
          w[3 * k + 2] = m[8] * px + m[9] * py + m[10] * pz + m[11];
        }
        out.push({ path: o.path(), asset: o.asset, locked: o.locked, m, face: tr.face, w, la: ln.attributes.a.array, lb: ln.attributes.b.array, ledge: ln.edge, nl: ln.edge.length });
      }
    }
    return o.looped ? "skip" : "descend";
  });
  return out;
}

const apply = (m: Float64Array, x: number, y: number, z: number): Vec3 => ({
  x: m[0] * x + m[1] * y + m[2] * z + m[3], y: m[4] * x + m[5] * y + m[6] * z + m[7], z: m[8] * x + m[9] * y + m[10] * z + m[11],
});

/** 射线 o + s·d 和第 k/9 个三角形（w[k..k+9)）交在哪：交到 = s（可以是负的），没交到 / 平行 = NaN。两面都算（Möller–Trumbore）。 */
function hitTri(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, w: Float64Array, k: number): number {
  const ax = w[k], ay = w[k + 1], az = w[k + 2];
  const e1x = w[k + 3] - ax, e1y = w[k + 4] - ay, e1z = w[k + 5] - az, e2x = w[k + 6] - ax, e2y = w[k + 7] - ay, e2z = w[k + 8] - az;
  const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-300) return NaN;
  const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az;
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return NaN;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * inv;
  if (v < 0 || u + v > 1) return NaN;
  return (e2x * qx + e2y * qy + e2z * qz) * inv;
}

/** 点、边挨着哪几张面：从每张面的角照先后现算（readMesh 给每张面的角；角指着哪个点读 corner 表的 point 列）。一份几何算一次，这一次调用里用，不留。 */
interface Adjacency { facesOfPoint(p: number): ReadonlySet<number>; facesOfEdge(e: number): ReadonlySet<number> }
const NONE: ReadonlySet<number> = new Set();
function adjacency(reader: AssetReader, asset: Guid): Adjacency {
  const rm = readMesh(meshTablesOf(reader, asset)), c = reader.table(asset, "corner"), e = reader.table(asset, "edge"), pt = reader.table(asset, "point");
  if (rm.kind !== "mesh" || !c || !pt) return { facesOfPoint: () => NONE, facesOfEdge: () => NONE };
  const { start: fs, corners } = rm.rings, cp = c.column("point"), nP = pt.end, nF = fs.length - 1;
  // 点 → 面（两趟：先数、再填；同一张面在一个点上出现几次就记几次，取的时候收成集合）
  const start = new Int32Array(nP + 1);
  for (let f = 0; f < nF; f++) for (let j = fs[f]; j < fs[f + 1]; j++) { const p = cp[corners[j]]; if (p >= 0 && p < nP) start[p + 1]++; }
  for (let i = 0; i < nP; i++) start[i + 1] += start[i];
  const at = start.slice(0, nP), list = new Int32Array(start[nP]);
  for (let f = 0; f < nF; f++) for (let j = fs[f]; j < fs[f + 1]; j++) { const p = cp[corners[j]]; if (p >= 0 && p < nP) list[at[p]++] = f; }
  /** 面 f 的环上 a、b 挨着（照先后相邻，首尾也算）。 */
  const side = (f: number, a: number, b: number): boolean => {
    const s0 = fs[f], n = fs[f + 1] - s0;
    for (let j = 0; j < n; j++) { const p = cp[corners[s0 + j]], q = cp[corners[s0 + ((j + 1) % n)]]; if ((p === a && q === b) || (p === b && q === a)) return true; }
    return false;
  };
  return {
    facesOfPoint(p) { const s = new Set<number>(); for (let j = start[p]; j < start[p + 1]; j++) s.add(list[j]); return s; },
    facesOfEdge(r) {
      if (!e || !e.alive(r)) return NONE;
      const ep = e.column("point"), a = ep[2 * r], b = ep[2 * r + 1], s = new Set<number>();
      if (a < 0 || b < 0 || a >= nP || b >= nP) return NONE;
      for (let j = start[a]; j < start[a + 1]; j++) if (side(list[j], a, b)) s.add(list[j]);
      return s;
    },
  };
}
