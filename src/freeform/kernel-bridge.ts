// src/freeform/kernel-bridge.ts —— 大刀第二十九刀：老的自由建模内核接到新的表上（施工单 ai-docs/20261121-big-knife-workorder.md「第二十九刀」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十九刀）。肉身，不是契约：这里错了，文档还是对的。
// 新的线里唯一 import 老内核（src/mesh/）的地方（守卫 test/workpiece-view-imports-guard.test.ts 的名单 #6）。老内核一行不改、不抄。
// loadKernel：一样东西的几何从表读成老内核的一份工作副本，同时记下「内核的号 ↔ 表的行号」和读进来时的样子。
// writeBack：拿副本现在的样子和读进来时比，先把要写的整份算好（会抛的都在这一步抛，表一格没动），再写：先加行、再写格、最后删行。
// 身份：点、边、面 = 内核的号对上的那一行（内核的号读进来时是这里发的，不靠「号相等」）；角 = 哪张面、哪个点。
//   内核删了马上回收最小的号：同一个号上删了又造的，这里看成「改了」（内核不报删和造，转接分不出来；内核不许改）。
// 位置：表里微米，内核里米；读 = 微米 / 1e6，写 = 米 × 1e6，没动过的点一格不写。
// 只接白模用得到的列：点的位置；边上的 sharp_edge、smooth、soft、hide_edge、uv_seam；面上的 hide_poly、material_slot（内核里叫 material_index）；
//   裸线 = 没有面用它的边（表里没有单独一列）。表里空着 ↔ 内核里的缺省值。
// 这几列的声明和读写只经 src/mesh/reserved-columns.ts 按名字的小函数（统筹 11-26：不直接问内核的列，守卫 paint-start-guard ⑦）；
//   列在内核里第一次写进非缺省值时才建，读进来时不先建。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十刀）：给命令（src/freeform/commands.ts）补三样——
//   一样东西一张几何的表都没有 = 空网格（读进来是空的内核；写回时内核里有东西才建那六列 + 单位注记）；
//   idOfRow：表的行号 → 内核的号（命令拿行号指元素）；writeBack 交回这一次新加的行（点 / 边 / 面）；setCarried：按表里的名字写一格接的列。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十五刀）：点 / 边 / 面上的 select 列（选区）不进老内核；写回时新行填 0，留下来的行一格不写。
import type { AssetReader, AssetWriter, Guid } from "../../lib/asset-workpiece/index.ts";
import type { ArrayTable, WritePass } from "../../lib/undo/index.ts";
import { meshTablesOf, readMesh } from "../../lib/mesh/index.ts";
import { MeshKernel } from "../mesh/mesh-kernel.ts";
import { ADJACENCY_SPECS, rewriteAdjacency } from "./adjacency.ts";
import { HIDE_EDGE, HIDE_POLY, MATERIAL_INDEX, SHARP_EDGE, SMOOTH, SOFT, UV_SEAM, edgeMark, faceHidden, faceMaterial, setEdgeMark, setFaceHidden, setFaceMaterial } from "../mesh/reserved-columns.ts";

/** 接的列：表里的 domain、表里的名字、类型（表里没有这一列又要写时加的那种）、缺省值（内核的声明）、读写（内核的号 → 数）。 */
interface Carried {
  readonly domain: "edge" | "face"; readonly name: string; readonly type: "bool" | "i32"; readonly fill: number;
  get(k: MeshKernel, id: number): number;
  set(k: MeshKernel, id: number, v: number): void;
}
const mark = (name: string, d: typeof SHARP_EDGE): Carried => ({ domain: "edge", name, type: "bool", fill: d.fill,
  get: (k, e) => (edgeMark(k, e, d) ? 1 : 0), set: (k, e, v) => setEdgeMark(k, e, d, v === 1) });
const CARRIED: readonly Carried[] = [
  mark("sharp_edge", SHARP_EDGE), mark("smooth", SMOOTH), mark("soft", SOFT), mark("hide_edge", HIDE_EDGE), mark("uv_seam", UV_SEAM),
  { domain: "face", name: "hide_poly", type: "bool", fill: HIDE_POLY.fill, get: (k, f) => (faceHidden(k, f) ? 1 : 0), set: (k, f, v) => setFaceHidden(k, f, v === 1) },
  { domain: "face", name: "material_slot", type: "i32", fill: MATERIAL_INDEX.fill, get: (k, f) => faceMaterial(k, f), set: (k, f, v) => setFaceMaterial(k, f, v) },
];
/** 这几列转接自己写（行号列 + 位置）。 */
const STRUCT: Readonly<Record<string, readonly string[]>> = { point: ["position"], corner: ["point", "face", "next"], face: ["corner"], edge: ["point"] };
const MICRO = 1e6;
/** 选区的列（大刀第三十五刀，STANDARD_UNSTAMPED）：不进老内核；读进来不看，写回时留下来的行原值不动，新行填 0。 */
const SELECT = "select";
const VIEW_ZERO: Readonly<Record<string, readonly string[]>> = { point: [SELECT], edge: [SELECT], face: [SELECT] };

/** 工作副本：老内核 + 内核的号和表的行号怎么对上 + 读进来时的样子。调的人在 kernel 上随便跑老内核的操作。 */
export interface KernelWork {
  readonly kernel: MeshKernel;
  /** 读进来时内核的这个号是表里哪一行（不是读进来的 = −1）。给测试和以后的命令查身份用。 */
  rowAtLoad(domain: "point" | "edge" | "face", id: number): number;
  /** 表的行号是内核的哪个号（不是活的行、没读进来的 = −1）。表里同一对点的第二、三…行指着同一条边。 */
  idOfRow(domain: "point" | "edge" | "face", row: number): number;
  /** 内部：读进来时的样子。 */
  readonly _at: LoadState;
}
/** 写回这一次新加的行（加的先后）。内核删了又在同一个号上造的不算新的（转接看成「改了」，写进原来那一行）。 */
export interface AddedRows { readonly points: readonly number[]; readonly edges: readonly number[]; readonly faces: readonly number[] }
const GEOMETRY = ["point", "corner", "face", "edge"] as const;
interface LoadState {
  readonly vRow: Int32Array; readonly fRow: Int32Array; readonly eRow: Int32Array;
  readonly pos: Float64Array;
  /** 读进来时每张面（按面的行号）：点的行号 → 角的行号。 */
  readonly cornersOf: Map<number, Map<number, number>>;
  /** 读进来时边上没有表里那一行的（面的环推出来的），按点的行号对的键。 */
  readonly implicit: Set<number>;
  /** 表里同一对点的第二、三…行：跟着那一条边走（边没了、端点没了就删）。 */
  readonly dupRows: readonly { readonly row: number; readonly e: number }[];
}

const pairKey = (a: number, b: number): number => (a < b ? a * 2 ** 26 + b : b * 2 ** 26 + a);
const bad = (detail: string) => ({ kind: "unreadable" as const, detail });

/** 一样东西的几何读成老内核的一份工作副本。认不出（lib/mesh 的 readMesh 说的）= 交回原因，不抛。
 *  老内核装不下的也交回原因：一张面不到三个不同的点、一条边两头是同一个点或指着不在的点。 */
export function loadKernel(reader: AssetReader, guid: Guid): { readonly kind: "loaded"; readonly work: KernelWork } | { readonly kind: "unreadable"; readonly detail: string } {
  if (GEOMETRY.every((d) => !reader.table(guid, d))) return { kind: "loaded", work: workOf(new MeshKernel(), [], [], [], new Map(), [], new Set()) };   // 一张几何的表都没有 = 空网格
  const t = meshTablesOf(reader, guid), m = readMesh(t);
  if (m.kind === "unreadable") return bad(m.detail);
  const nP = t.rows("point"), nF = t.rows("face"), nE = t.rows("edge");
  const pos = t.column("point", "position"), cp = t.column("corner", "point");
  const ep = t.column("edge", "point"), eph = t.has("edge", "point");
  const k = new MeshKernel();
  // 点
  const vOfRow = new Int32Array(nP).fill(-1), vRow: number[] = [];
  for (let p = 0; p < nP; p++) if (t.alive("point", p)) {
    vOfRow[p] = k.addVertex({ x: pos[3 * p] / MICRO, y: pos[3 * p + 1] / MICRO, z: pos[3 * p + 2] / MICRO });
    vRow[vOfRow[p]] = p;
  }
  // 面
  const fRow: number[] = [], cornersOf = new Map<number, Map<number, number>>();
  const { start, corners } = m.rings;
  for (let f = 0; f < nF; f++) {
    if (!t.alive("face", f)) continue;
    const cs = corners.subarray(start[f], start[f + 1]), pts = Array.from(cs, (c) => cp[c]);
    if (new Set(pts).size !== pts.length || pts.length < 3) return bad(`face ${f}: the old kernel needs at least 3 corners on different points (it has ${pts.length} corners on ${new Set(pts).size} points)`);
    const kf = k.addFace(pts.map((p) => vOfRow[p]), { kind: "grown" });
    fRow[kf] = f;
    cornersOf.set(f, new Map(pts.map((p, i) => [p, cs[i]])));
  }
  // 边：表里每一行对上内核的一条边（面推出来的那条，或者裸线）
  const eRow: number[] = [], dupRows: { row: number; e: number }[] = [];
  for (let e = 0; e < nE; e++) {
    if (!t.alive("edge", e)) continue;
    if (eph && eph[e] === 0) return bad(`edge ${e} has no endpoints`);
    const a = ep[2 * e], b = ep[2 * e + 1];
    for (const p of [a, b]) if (!(Number.isInteger(p) && p >= 0 && p < nP && t.alive("point", p))) return bad(`edge ${e} has endpoint ${p}, which is not a live point`);
    if (a === b) return bad(`edge ${e}: both ends are point ${a}; the old kernel cannot hold it`);
    const had = k.edgeOf(vOfRow[a], vOfRow[b]), ke = had >= 0 ? had : k.ensureEdge(vOfRow[a], vOfRow[b]);
    if (eRow[ke] !== undefined) { dupRows.push({ row: e, e: ke }); continue; }
    eRow[ke] = e;
    if (k.eFaces(ke).length === 0) k.setWire(ke, true);
  }
  const implicit = new Set<number>();
  for (const e of k.edges()) if (eRow[e] === undefined) implicit.add(pairKey(vRow[k.edgeA[e]], vRow[k.edgeB[e]]));
  // 列上的值：表里空着 = 缺省值
  for (const c of CARRIED) {
    const v = colOf(t.columns(c.domain), c.name) ? t.column(c.domain, c.name) : null;
    if (!v) continue;
    const h = t.has(c.domain, c.name), fill = c.fill;
    const rows = c.domain === "edge" ? eRow : fRow;
    for (let kid = 0; kid < rows.length; kid++) {
      const r = rows[kid];
      if (r === undefined) continue;
      const val = !h || h[r] !== 0 ? v[r] : fill;
      if (!Number.isInteger(val) || (c.type === "bool" && val !== 0 && val !== 1)) return bad(`${c.domain} ${r}: ${c.name} is ${val}; the old kernel takes ${c.type === "bool" ? "0 or 1" : "an integer"}`);
      if (val !== fill) c.set(k, kid, val);
    }
  }
  return { kind: "loaded", work: workOf(k, vRow, fRow, eRow, cornersOf, dupRows, implicit) };
}
function workOf(k: MeshKernel, vRow: number[], fRow: number[], eRow: number[], cornersOf: Map<number, Map<number, number>>, dupRows: { row: number; e: number }[], implicit: Set<number>): KernelWork {
  const toI32 = (a: number[], n: number) => { const o = new Int32Array(n).fill(-1); a.forEach((r, i) => { if (r !== undefined) o[i] = r; }); return o; };
  const at: LoadState = {
    vRow: toI32(vRow, vRow.length), fRow: toI32(fRow, fRow.length), eRow: toI32(eRow, eRow.length),
    pos: k.pos.slice(0, 3 * vRow.length), cornersOf, implicit, dupRows,
  };
  const back = (a: Int32Array) => { const m = new Map<number, number>(); a.forEach((r, id) => { if (r >= 0) m.set(r, id); }); return m; };
  let rev: { point: Map<number, number>; face: Map<number, number>; edge: Map<number, number> } | null = null;
  return {
    kernel: k, _at: at,
    rowAtLoad: (d, id) => { const a = d === "point" ? at.vRow : d === "face" ? at.fRow : at.eRow; return id >= 0 && id < a.length ? a[id] : -1; },
    idOfRow: (d, row) => {
      if (!rev) { rev = { point: back(at.vRow), face: back(at.fRow), edge: back(at.eRow) }; for (const x of at.dupRows) rev.edge.set(x.row, x.e); }
      return rev[d].get(row) ?? -1;
    },
  };
}
/** 按表里的名字写内核里一格接的列（sharp_edge、smooth、soft、hide_edge、uv_seam、hide_poly、material_slot）。 */
export function setCarried(work: KernelWork, domain: "edge" | "face", name: string, id: number, value: number): void {
  const c = CARRIED.find((x) => x.domain === domain && x.name === name);
  if (!c) throw new Error(`setCarried: the bridge does not carry ${domain}.${name}`);
  c.set(work.kernel, id, value);
}
/** 空网格第一次写回时建的六列（和 lib/mesh 认的一样：点的位置微米、角 / 面 / 边的行号列）。 */
function makeGeometryTables(writer: AssetWriter, pass: WritePass, guid: Guid): void {
  const ix = (name: string, of: string, width = 1) => ({ spec: { name, type: "index" as const, of, width, optional: true as const }, data: new Int32Array(0), has: new Uint8Array(0) });
  writer.addTable(pass, guid, "point", 0, [{ spec: { name: "position", type: "f64", width: 3 }, data: new Float64Array(0) }]);
  writer.addTable(pass, guid, "corner", 0, [ix("point", "point"), ix("face", "face"), ix("next", "corner")]);
  writer.addTable(pass, guid, "face", 0, [ix("corner", "corner")]);
  writer.addTable(pass, guid, "edge", 0, [ix("point", "point", 2)]);
  writer.setTableNote(pass, guid, "unit.point.position", "1e-6 m");
}

const colOf = (cols: readonly { readonly name: string }[], name: string) => cols.find((c) => c.name === name);

/** 一张表这一次要做的：加几行（每一行要给的数）、写哪些格、拿掉哪些行。 */
class TablePlan {
  readonly add: number[] = [];   // 新行的临时号（−1、−2…）按加的先后
  readonly sets = new Map<string, { rows: number[]; values: number[] }>();
  readonly clear = new Map<string, number[]>();   // 写成空着
  readonly remove: number[] = [];
  addRow(): number { const tmp = -(this.add.length + 1); this.add.push(tmp); return tmp; }
  set(col: string, row: number, ...vals: number[]): void {
    let s = this.sets.get(col); if (!s) this.sets.set(col, (s = { rows: [], values: [] }));
    s.rows.push(row); s.values.push(...vals);
  }
  unset(col: string, row: number): void { let s = this.clear.get(col); if (!s) this.clear.set(col, (s = [])); s.push(row); }
}

/** 把副本现在的样子和读进来时的差写回表（在一步里叫，用写的面）。没变的东西一格都不写。写完表认得出（readMesh）而且再读进来和副本一样。
 *  抛（表一格没动）：表里有转接不认识、又不可以空着的列，而这一次要给那张表加行；角上有别的列（贴图坐标那一类），而有面的角变了。 */
export function writeBack(writer: AssetWriter, pass: WritePass, guid: Guid, work: KernelWork): AddedRows {
  const k = work.kernel, at = work._at;
  if (GEOMETRY.every((d) => !writer.table(guid, d))) {   // 空网格：内核里还是空的 = 什么都不写；有东西了先建表
    if (k.verts().length === 0) return { points: [], edges: [], faces: [] };
    makeGeometryTables(writer, pass, guid);
  }
  const tab = (d: string): ArrayTable => { const x = writer.table(guid, d); if (!x) throw new Error(`writeBack: ${guid} has no ${d} table`); return x; };
  const T = { point: tab("point"), corner: tab("corner"), face: tab("face"), edge: tab("edge") };
  const P = { point: new TablePlan(), corner: new TablePlan(), face: new TablePlan(), edge: new TablePlan() };

  // ---- 点：对上的 = 原来那一行（动过才写位置）；新的 = 加行；读进来的没了 = 删行
  const pRow = new Map<number, number>();   // 内核的号 → 行号（新行是临时号）
  for (const v of k.verts()) {
    const r = v < at.vRow.length ? at.vRow[v] : -1;
    if (r >= 0) {
      pRow.set(v, r);
      if (k.pos[3 * v] !== at.pos[3 * v] || k.pos[3 * v + 1] !== at.pos[3 * v + 1] || k.pos[3 * v + 2] !== at.pos[3 * v + 2]) P.point.set("position", r, ...micro(k, v));
    } else { const tmp = P.point.addRow(); pRow.set(v, tmp); P.point.set("position", tmp, ...micro(k, v)); }
  }
  const deadPoints = new Set<number>();
  at.vRow.forEach((r, v) => { if (r >= 0 && !k.hasV(v)) { P.point.remove.push(r); deadPoints.add(r); } });

  // ---- 面 + 角
  const loopCols = ADJACENCY_SPECS.corner.map((c) => c.name);   // 三圈（第 62 刀）：写完统一重建，不算「角上带着的」
  const extraCornerCols = T.corner.columns().filter((c) => !STRUCT.corner.includes(c.name) && !loopCols.includes(c.name)).map((c) => c.name);
  const fc = T.face.column("corner"), fch = T.face.has("corner"), cn = T.corner.column("next"), cnh = T.corner.has("next");
  const keptCornersOf = new Set<number>();
  for (const f of k.faces()) {
    const r0 = f < at.fRow.length ? at.fRow[f] : -1, r = r0 >= 0 ? r0 : P.face.addRow();
    const ring = k.faceVerts(f).map((v) => pRow.get(v)!);
    const had = r0 >= 0 ? at.cornersOf.get(r0)! : new Map<number, number>();
    if (r0 >= 0) keptCornersOf.add(r0);
    const used = new Set<number>(), cs: number[] = [];
    let changed = false;
    for (const p of ring) {
      const c = had.get(p);
      if (c !== undefined && !used.has(c)) { used.add(c); cs.push(c); }
      else { const tmp = P.corner.addRow(); cs.push(tmp); changed = true; P.corner.set("point", tmp, p); P.corner.set("face", tmp, r); }
    }
    for (const c of had.values()) if (!used.has(c)) { P.corner.remove.push(c); changed = true; }
    if (changed && extraCornerCols.length) throw new Error(`writeBack: face ${r0 >= 0 ? `row ${r0}` : "(new)"}'s corners changed, but corners also carry ${extraCornerCols.join(", ")}; this bridge does not carry those yet`);
    cs.forEach((c, i) => {
      const nx = cs[(i + 1) % cs.length];
      if (c < 0 || nx < 0 || (cnh && cnh[c] === 0) || cn[c] !== nx) P.corner.set("next", c, nx);
    });
    if (r < 0 || cs[0] < 0 || (fch && fch[r] === 0) || fc[r] !== cs[0]) P.face.set("corner", r, cs[0]);
    for (const c of CARRIED) if (c.domain === "face") cell(T.face, P.face, c, r, c.get(k, f));
  }
  for (const [r0, had] of at.cornersOf) if (!keptCornersOf.has(r0)) { P.face.remove.push(r0); for (const c of had.values()) P.corner.remove.push(c); }

  // ---- 边
  const ep = T.edge.column("point");
  for (const e of k.edges()) {
    const a = pRow.get(k.edgeA[e])!, b = pRow.get(k.edgeB[e])!;
    const r0 = e < at.eRow.length ? at.eRow[e] : -1;
    if (r0 < 0) {
      const quiet = a >= 0 && b >= 0 && at.implicit.has(pairKey(a, b)) && CARRIED.every((c) => c.domain !== "edge" || c.get(k, e) === c.fill) && k.eFaces(e).length > 0;
      if (quiet) continue;   // 读进来时就没有那一行、现在也没什么要记的：照旧不写
      const tmp = P.edge.addRow(); P.edge.set("point", tmp, a, b);
      for (const c of CARRIED) if (c.domain === "edge") cell(T.edge, P.edge, c, tmp, c.get(k, e));
      continue;
    }
    const ta = ep[2 * r0], tb = ep[2 * r0 + 1];
    if (!((ta === a && tb === b) || (ta === b && tb === a))) P.edge.set("point", r0, a, b);
    for (const c of CARRIED) if (c.domain === "edge") cell(T.edge, P.edge, c, r0, c.get(k, e));
  }
  at.eRow.forEach((r, e) => { if (r >= 0 && !k.hasE(e)) P.edge.remove.push(r); });
  for (const d of at.dupRows) if (!k.hasE(d.e) || deadPoints.has(ep[2 * d.row]) || deadPoints.has(ep[2 * d.row + 1])) P.edge.remove.push(d.row);

  // ---- 加行前查：不认识、又不可以空着的列，这一次要加行 = 抛（这一层不知道该给什么值）
  for (const [d, plan] of Object.entries(P)) {
    if (!plan.add.length) continue;
    for (const c of T[d as keyof typeof T].columns()) {
      if (c.optional || STRUCT[d].includes(c.name) || VIEW_ZERO[d]?.includes(c.name) || CARRIED.some((x) => x.domain === d && x.name === c.name)) continue;
      throw new Error(`writeBack: ${d}.${c.name} cannot be empty and this bridge does not know what to give a new ${d}`);
    }
  }

  // ---- 写：先加行（不可以空着的列一起给），把临时号换成真的行号；再写格；最后删行
  const real = { point: new Map<number, number>(), corner: new Map<number, number>(), face: new Map<number, number>(), edge: new Map<number, number>() };
  for (const d of ["point", "face", "corner", "edge"] as const) {
    const plan = P[d], t = T[d];
    if (!plan.add.length) continue;
    const given: Record<string, number[]> = {};
    for (const c of t.columns()) if (!c.optional) {
      const s = plan.sets.get(c.name), w = c.width ?? 1, out = new Array<number>(plan.add.length * w);
      if (!s && VIEW_ZERO[d]?.includes(c.name)) { given[c.name] = out.fill(0); continue; }   // 选区：新行 = 没选
      if (!s) throw new Error(`writeBack: ${d}.${c.name} cannot be empty but nothing was planned for new rows`);
      s.rows.forEach((r, i) => { if (r < 0) for (let j = 0; j < w; j++) out[(-r - 1) * w + j] = s.values[i * w + j]; });
      given[c.name] = out;
      // 新行的这一列已经随加行给了：从要写的格里拿掉
      const keep = { rows: [] as number[], values: [] as number[] };
      s.rows.forEach((r, i) => { if (r >= 0) { keep.rows.push(r); keep.values.push(...s.values.slice(i * w, i * w + w)); } });
      plan.sets.set(c.name, keep);
    }
    const rows = t.addRows(pass, plan.add.length, given);
    rows.forEach((r, i) => real[d].set(-(i + 1), r));
  }
  const fix = (d: keyof typeof real, r: number) => (r < 0 ? real[d].get(r)! : r);
  const OF: Readonly<Record<string, Readonly<Record<string, keyof typeof real>>>> = { corner: { point: "point", face: "face", next: "corner" }, face: { corner: "corner" }, edge: { point: "point" } };
  for (const d of ["point", "face", "corner", "edge"] as const) {
    const plan = P[d], t = T[d];
    for (const [col, s] of plan.sets) {
      if (!s.rows.length) continue;
      if (!colOf(t.columns(), col)) {   // 接的列表里没有：加一列可以空着的（只在要写不是缺省值的数时才走到这里）
        const c = CARRIED.find((x) => x.domain === d && x.name === col)!;
        t.addColumn(pass, { name: c.name, type: c.type, optional: true });
      }
      const target = OF[d]?.[col];
      const values = target ? s.values.map((v) => fix(target, v)) : s.values;
      t.set(pass, col, s.rows.map((r) => fix(d, r)), values);
    }
    for (const [col, rows] of plan.clear) if (rows.length) t.setHas(pass, col, rows, false);
  }
  for (const d of ["corner", "face", "edge", "point"] as const) if (P[d].remove.length) T[d].removeRows(pass, [...new Set(P[d].remove)]);
  rewriteAdjacency(writer, pass, guid);   // 第 62 刀第 2 步：转接直接写表，写完同一步里照真相重建三圈
  const added = (d: "point" | "edge" | "face") => P[d].add.map((tmp) => real[d].get(tmp)!);
  return { points: added("point"), edges: added("edge"), faces: added("face") };
}

function micro(k: MeshKernel, v: number): [number, number, number] { return [k.pos[3 * v] * MICRO, k.pos[3 * v + 1] * MICRO, k.pos[3 * v + 2] * MICRO]; }

/** 接的一列上的一格：表里现在的意思（空着 = 缺省值）和内核的值一样 = 不写；不一样 = 写；变成缺省值、这一列可以空着 = 写成空着。新行（临时号）：缺省值 = 空着。 */
function cell(t: ArrayTable, plan: TablePlan, c: Carried, row: number, val: number): void {
  const fill = c.fill, info = colOf(t.columns(), c.name) as { readonly optional?: boolean } | undefined;
  if (row < 0) {
    if (info && !info.optional) plan.set(c.name, row, val);
    else if (val !== fill) plan.set(c.name, row, val);
    return;
  }
  if (!info) { if (val !== fill) plan.set(c.name, row, val); return; }
  const h = t.has(c.name), now = !h || h[row] !== 0 ? t.column(c.name)[row] : fill;
  if (now === val) return;
  if (val === fill && info.optional) plan.unset(c.name, row); else plan.set(c.name, row, val);
}
