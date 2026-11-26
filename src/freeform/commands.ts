// src/freeform/commands.ts —— 大刀第三十刀：十二条 mesh.* 上层命令（施工单 ai-docs/20261121-big-knife-workorder.md「第三十刀」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十刀）。肉身，不是契约：这里错了，文档还是对的。
// 每条都是一层薄壳：查参数 → 把这样东西的几何读进老内核（kernel-bridge 的 loadKernel）→ 跑一条现成的老内核操作 → 把差写回表（writeBack）。
// 不写新的建模算法；老内核和它的操作一行不改。登记 FREEFORM_REGISTRATION 只登命令，不交规矩、不建表；document 的标准登记不动。
// 每条都一样的规矩：
//   ① 元素用这样东西自己表里的行号指；换不成内核的号（不在、死了、不是整数、给了两遍）= 抛，什么都不动。
//   ② 长度一律米（表里存微米，换算归转接）。边上的 t 从这条边在表里写的第一个点那头量。
//   ③ 东西不是自由建模的几何（lib/mesh 认不出）= 抛；一张几何的表都没有的定义 = 空网格（mesh.addPrimitive 往里加，写回时建六列 + 单位注记）。
//   ④ 老操作说不行（抛、交回原因、什么都没做成）= 带它的原因抛，什么都不动（内核是读进来的副本，写回之前表一格没动）。
//   ⑤ 交回新长出来的元素的行号 { points, edges, faces } = 写回时新加的行（老内核删了又在同一个号上造的，转接看成「改了」，写进原来那一行，不算新的）。
//   ⑥ 单独落定之后 lib/mesh 认得出、规矩 index 过（写回的承诺）。
import type { AssetWriter, Guid } from "../../lib/asset-workpiece/index.ts";
import type { CommandRegistry, Param, Shape } from "../../lib/command-registry/index.ts";
import { meshTablesOf, readMesh } from "../../lib/mesh/index.ts";
import type { WritePass } from "../../lib/undo/index.ts";
import { loadKernel, writeBack, type AddedRows, type KernelWork } from "./kernel-bridge.ts";
import { openAtoms, type Atoms } from "./kernel/atoms.ts";
import { faceBlocker, planMakeFace } from "./kernel/make-face.ts";
import {
  bevelEdges, deleteSelection, extrudeAndOffset, insetFaces, knife, knifeCheck, loopCuts,
  mergeVerts, type KnifeStop,
} from "../mesh/ops/index.ts";

type Dom = "point" | "edge" | "face";
type Args = Readonly<Record<string, unknown>>;
type Pt = { x: number; y: number; z: number };
const NONE: AddedRows = Object.freeze({ points: [], edges: [], faces: [] });
type PrimitiveKind = "circleLoop" | "squareLoop" | "box" | "cylinder" | "cone" | "sphere" | "plane";
const KINDS: readonly PrimitiveKind[] = ["box", "plane", "cylinder", "cone", "sphere", "circleLoop", "squareLoop"];
/** 平的（第三个尺寸不用给）：照老的 src/mesh/ops/primitives.ts isFlatPrimitive。 */
const isFlat = (kind: PrimitiveKind): boolean => kind === "circleLoop" || kind === "squareLoop" || kind === "plane";
const MARKS = ["sharp", "smooth", "soft", "hide", "seam"] as const;
const MICRO = 1e6;

function fail(cmd: string, what: string): never { throw new Error(`${cmd}: ${what}`); }
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const has = (a: Args, k: string) => Object.prototype.hasOwnProperty.call(a, k) && a[k] !== undefined;

/** 读进老内核。东西不在 / 认不出 = 抛。 */
function load(cmd: string, w: AssetWriter, g: Guid): KernelWork {
  if (!w.has(g)) fail(cmd, `guid: ${g} is not in this file`);
  const r = loadKernel(w, g);
  if (r.kind !== "loaded") fail(cmd, `${g} is not freeform geometry: ${r.detail}`);
  return r.work;
}
/** 行号 → 内核的号（规矩 ①）。 */
function ids(cmd: string, work: KernelWork, d: Dom, v: unknown, field: string): number[] {
  const out: number[] = [], seen = new Set<number>();
  for (const r of v === undefined ? [] : Array.from(v as ArrayLike<number>)) {
    if (!Number.isInteger(r)) fail(cmd, `${field}: ${r} is not a row number`);
    const id = work.idOfRow(d, r);
    if (id < 0) fail(cmd, `${field}: row ${r} is not a live ${d}`);
    if (seen.has(id)) fail(cmd, `${field}: row ${r} is given twice (or is the same ${d} as another row given)`);
    seen.add(id); out.push(id);
  }
  return out;
}
const finite = (cmd: string, field: string, x: unknown): number => { if (typeof x !== "number" || !Number.isFinite(x)) fail(cmd, `${field}: ${String(x)} is not a finite number`); return x; };
const positive = (cmd: string, field: string, x: unknown): number => { const v = finite(cmd, field, x); if (!(v > 0)) fail(cmd, `${field}: ${v} must be more than 0`); return v; };
const intIn = (cmd: string, field: string, x: unknown, lo: number, hi: number): number => {
  if (!Number.isInteger(x) || (x as number) < lo || (x as number) > hi) fail(cmd, `${field}: ${String(x)} must be a whole number from ${lo} to ${hi}`);
  return x as number;
};
const vec = (cmd: string, field: string, v: unknown): Pt => {
  const a = v as readonly unknown[];
  return { x: finite(cmd, `${field}[0]`, a[0]), y: finite(cmd, `${field}[1]`, a[1]), z: finite(cmd, `${field}[2]`, a[2]) };
};
/** 跑老操作：抛了 = 带原因再抛（规矩 ④）。 */
function attempt<T>(cmd: string, f: () => T): T { try { return f(); } catch (e) { return fail(cmd, `the old kernel refused: ${msg(e)}`); } }
function finish(cmd: string, w: AssetWriter, p: WritePass, g: Guid, work: KernelWork): AddedRows {
  try { return writeBack(w, p, g, work); } catch (e) { return fail(cmd, msg(e)); }
}
/** 边上的 t（规矩 ②）：表里这条边写的第一个点不是内核的 edgeA = 反过来。 */
function tOnEdge(w: AssetWriter, g: Guid, work: KernelWork, row: number, e: number, t: number): number {
  const first = w.table(g, "edge")!.column("point")[2 * row];
  return work.rowAtLoad("point", work.kernel.edgeA[e]) === first ? t : 1 - t;
}
/** 选区三样（点 / 边 / 面），至少一样不空。 */
function selection(cmd: string, work: KernelWork, a: Args) {
  const s = { verts: ids(cmd, work, "point", a.points, "points"), edges: ids(cmd, work, "edge", a.edges, "edges"), faces: ids(cmd, work, "face", a.faces, "faces") };
  if (!s.verts.length && !s.edges.length && !s.faces.length) fail(cmd, "give at least one of points, edges, faces");
  return s;
}

/** 开一份原子（新内核的命令）。东西不在 / 认不出 = 抛。 */
function atomsOf(cmd: string, w: AssetWriter, p: WritePass, g: Guid): Atoms {
  if (!w.has(g)) fail(cmd, `guid: ${g} is not in this file`);
  const r = openAtoms(w, p, g);
  if (r.kind !== "ok") fail(cmd, `${g} is not freeform geometry: ${r.detail}`);
  return r.atoms;
}
/** 行号（规矩 ①，新内核这一边）：不是整数、不是活的、给了两遍 = 抛；边上同一对点的两行算同一条边，也算给了两遍（和转接一样）。 */
function rowsOf(cmd: string, A: Atoms, d: Dom, v: unknown, field: string): number[] {
  const out: number[] = [], seen = new Set<number>(), pairs = new Set<string>();
  for (const r of v === undefined ? [] : Array.from(v as ArrayLike<number>)) {
    if (!Number.isInteger(r)) fail(cmd, `${field}: ${r} is not a row number`);
    const ok = d === "point" ? A.pointAlive(r) : d === "edge" ? A.edgeAlive(r) : A.faceAlive(r);
    if (!ok) fail(cmd, `${field}: row ${r} is not a live ${d}`);
    let key = String(r);
    if (d === "edge") { const [a, b] = A.edgePoints(r); key = a < b ? `${a},${b}` : `${b},${a}`; }
    if (seen.has(r) || pairs.has(key)) fail(cmd, `${field}: row ${r} is given twice (or is the same ${d} as another row given)`);
    seen.add(r); pairs.add(key); out.push(r);
  }
  return out;
}
/** 跑原子：抛了 = 带原因再抛（规矩 ④；写过的跟着这一步撤）。 */
function atomic<T>(cmd: string, f: () => T): T { try { return f(); } catch (e) { return fail(cmd, msg(e)); } }

/**
 * 基本体的形状（照老的 src/mesh/ops/primitives.ts addPrimitive 原样搬：点的先后、面的环、尺寸的意思、段数、原点在底面中心 / 球心、面朝外 / 朝 +z）。
 * 只算数：points = 米，x y z 一组一组；faces = 每张面的点（points 里第几个）；loops = 只有边的圈 / 框的边（点对）。
 */
function primitiveShape(kind: PrimitiveKind, f: { o: Pt; x: Pt; y: Pt; z: Pt }, size: readonly [number, number, number], segments: number) {
  const points: number[] = [], faces: number[][] = [], loops: [number, number][] = [];
  const V = (a: number, b: number, c: number): number => {
    points.push(f.o.x + f.x.x * a + f.y.x * b + f.z.x * c, f.o.y + f.x.y * a + f.y.y * b + f.z.y * c, f.o.z + f.x.z * a + f.y.z * b + f.z.z * c);
    return points.length / 3 - 1;
  };
  const F = (ring: number[]): void => { faces.push(ring); };
  const W = (ring: number[]): void => { for (let i = 0; i < ring.length; i++) loops.push([ring[i], ring[(i + 1) % ring.length]]); };
  const n = Math.max(3, Math.round(segments));
  const [s0, s1, s2] = size;
  if (kind === "circleLoop") W(Array.from({ length: n }, (_, i) => V(s0 * Math.cos(2 * Math.PI * i / n), s1 * Math.sin(2 * Math.PI * i / n), 0)));
  else if (kind === "squareLoop") { const w = s0 / 2, d = s1 / 2; W([V(-w, -d, 0), V(w, -d, 0), V(w, d, 0), V(-w, d, 0)]); }
  else if (kind === "box") {
    const w = s0 / 2, d = s1 / 2, h = s2;
    const b = [V(-w, -d, 0), V(w, -d, 0), V(w, d, 0), V(-w, d, 0)], t = [V(-w, -d, h), V(w, -d, h), V(w, d, h), V(-w, d, h)];
    F([b[0], b[3], b[2], b[1]]); F([t[0], t[1], t[2], t[3]]);
    for (let i = 0; i < 4; i++) F([b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i]]);
  } else if (kind === "plane") {
    const w = s0 / 2, d = s1 / 2;
    F([V(-w, -d, 0), V(w, -d, 0), V(w, d, 0), V(-w, d, 0)]);
  } else if (kind === "cylinder" || kind === "cone") {
    const r = s0, h = s2, ring = (z: number): number[] => Array.from({ length: n }, (_, i) => V(r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n), z));
    const b = ring(0);
    F([...b].reverse());
    if (kind === "cylinder") { const t = ring(h); F(t); for (let i = 0; i < n; i++) F([b[i], b[(i + 1) % n], t[(i + 1) % n], t[i]]); }
    else { const apex = V(0, 0, h); for (let i = 0; i < n; i++) F([b[i], b[(i + 1) % n], apex]); }
  } else {
    const r = s0, rings = Math.max(2, Math.round(n / 2));
    const top = V(0, 0, r), bottom = V(0, 0, -r), lat: number[][] = [];
    for (let j = 1; j < rings; j++) { const phi = Math.PI * j / rings; lat.push(Array.from({ length: n }, (_, i) => V(r * Math.sin(phi) * Math.cos(2 * Math.PI * i / n), r * Math.sin(phi) * Math.sin(2 * Math.PI * i / n), r * Math.cos(phi)))); }
    for (let i = 0; i < n; i++) F([top, lat[0][i], lat[0][(i + 1) % n]]);
    for (let j = 0; j + 1 < lat.length; j++) for (let i = 0; i < n; i++) F([lat[j][i], lat[j + 1][i], lat[j + 1][(i + 1) % n], lat[j][(i + 1) % n]]);
    const last = lat[lat.length - 1];
    for (let i = 0; i < n; i++) F([bottom, last[(i + 1) % n], last[i]]);
  }
  return { points, faces, loops };
}

/**
 * 删（不溶解）：照老的 src/mesh/ops/delete.ts deleteSelection 原样搬——先删面、再删边、再删点：
 *   删面 = 面一起删；面上的边没有面走了就删（老内核 removeFace 的规矩：挂过面的边不是裸线）；面上的点没有边、没有面了就删。
 *   删边 = 走这条边的面一起删（照上一条，连带的边一起）、这条边删；两头的点和那些面上的点孤立了就删。
 *   删点 = 连着它的边（有行的和面上推出来的）照上一条删，再删点。
 *   和老的差一处（老毛病，不带过来，报统筹）：老的删边只查两头的点，被一起删掉的面上别的点会孤零零地留下；这里一起查。
 */
function deleteRule(A: Atoms, faces: readonly number[], edges: readonly number[], points: readonly number[]): void {
  const dropFaces = (fs: readonly number[]): number[] => {
    const live = [...new Set(fs)].filter((f) => A.faceAlive(f)).sort((x, y) => x - y);
    if (!live.length) return [];
    const pairs: [number, number][] = [], pts = new Set<number>();
    for (const f of live) { const r = A.ringPoints(f); for (let i = 0; i < r.length; i++) { pairs.push([r[i], r[(i + 1) % r.length]]); pts.add(r[i]); } }
    A.deleteFaces(live);
    const orphan = new Set<number>();
    for (const [a, b] of pairs) if (!A.facesOnPair(a, b).length) for (const e of A.edgeRowsOfPair(a, b)) orphan.add(e);
    A.deleteEdges([...orphan]);
    return [...pts];
  };
  const dropLonely = (ps: Iterable<number>): void => { A.deletePoints([...new Set(ps)].filter((p) => A.pointAlive(p) && !A.pointUsed(p))); };
  const dropPairs = (pairs: readonly (readonly [number, number])[]): void => {
    const fs: number[] = [], ends: number[] = [];
    for (const [a, b] of pairs) { fs.push(...A.facesOnPair(a, b)); ends.push(a, b); }
    const pts = dropFaces(fs);
    const rows = new Set<number>();
    for (const [a, b] of pairs) for (const e of A.edgeRowsOfPair(a, b)) rows.add(e);
    A.deleteEdges([...rows]);
    dropLonely([...ends, ...pts]);
  };
  if (faces.length) dropLonely(dropFaces(faces));
  const es = edges.filter((e) => A.edgeAlive(e));
  if (es.length) dropPairs(es.map((e) => A.edgePoints(e)));
  const vs = points.filter((p) => A.pointAlive(p));
  if (vs.length) {
    const pairs = new Map<string, [number, number]>();
    const put = (a: number, b: number) => pairs.set(a < b ? `${a},${b}` : `${b},${a}`, [a, b]);
    for (const v of vs) {
      for (const e of A.edgesOfPoint(v)) { const [a, b] = A.edgePoints(e); put(a, b); }
      for (const f of A.facesOfPoint(v)) { const r = A.ringPoints(f), i = r.indexOf(v), n = r.length; put(v, r[(i + 1) % n]); put(r[(i + n - 1) % n], v); }
    }
    dropPairs([...pairs.values()]);
    A.deletePoints(vs.filter((v) => A.pointAlive(v)));
  }
}

/** 边上的标记（照老的 src/mesh/edge-smooth.ts markValues / isMarked 原样搬）：手标三档只动手标三列，接缝两档只动接缝那一列。
 *  「关」= 空着（null），不存 0（表里没有默认数：统筹 11-26 审地基 A）。 */
type EdgeMark = "sharp" | "smooth" | "none" | "seam" | "unseam";
function markValues(mark: EdgeMark): readonly (readonly [string, 1 | null])[] {
  if (mark === "seam" || mark === "unseam") return [["uv_seam", mark === "seam" ? 1 : null]];
  return mark === "sharp" ? [["sharp_edge", 1], ["smooth", null], ["soft", null]] : mark === "smooth" ? [["sharp_edge", null], ["smooth", 1], ["soft", 1]] : [["sharp_edge", null], ["smooth", null], ["soft", null]];
}
/** 这条边上有没有这个标记：这一格有值并且是 1。列不在、空着 = 没有。 */
function edgeHasMark(w: AssetWriter, g: Guid, name: string, e: number): boolean {
  const t = w.table(g, "edge")!;
  if (!t.columns().some((c) => c.name === name)) return false;
  const h = t.has(name);
  return (!h || h[e] !== 0) && t.column(name)[e] === 1;
}

const GUID: Param = { shape: { kind: "guid" }, doc: "The definition whose freeform geometry this changes." };
const ROWS = (what: string, optional = false): Param => ({ shape: { kind: "numbers", allowEmpty: true }, ...(optional ? { optional: true as const } : {}), doc: `Row numbers of ${what} in the asset's own tables.` });
const NUM: Shape = { kind: "number" };
const VEC3: Shape = { kind: "tuple", of: [NUM, NUM, NUM] };

/** 十二条命令登记进一本登记册。 */
export function registerFreeformCommands(reg: CommandRegistry<AssetWriter>): void {
  const def = (name: string, doc: string, params: Readonly<Record<string, Param>>, run: (w: AssetWriter, p: WritePass, a: Args, cmd: string) => AddedRows) =>
    reg.define({ name, tier: "high", doc, params, run: (w, p, a) => run(w, p, a as Args, name) });

  def("mesh.addPrimitive", "Adds a primitive (box, plane, cylinder, cone, sphere, circle loop, square loop) to the freeform geometry; lengths in meters.", {
    guid: GUID,
    kind: { shape: { kind: "string" }, doc: `One of ${KINDS.join(", ")}.` },
    frame: { shape: { kind: "record", fields: { o: { shape: VEC3 }, x: { shape: VEC3 }, y: { shape: VEC3 }, z: { shape: VEC3 } } }, doc: "Where it goes: origin o and the three axes x, y, z, in meters." },
    size: { shape: VEC3, doc: "Box: width, depth, height; cylinder / cone: radius, radius, height; sphere: radius x3; plane / square loop: width, depth, 0; circle loop: x radius, y radius, 0." },
    segments: { shape: NUM, optional: true, doc: "Segments around for round kinds (3 to 1024; default 16)." },
  }, (w, p, a, C) => {
    const kind = a.kind as PrimitiveKind;
    if (!KINDS.includes(kind)) fail(C, `kind: ${String(a.kind)} is not one of ${KINDS.join(", ")}`);
    const f = a.frame as Record<string, unknown>, fr = { o: vec(C, "frame.o", f.o), x: vec(C, "frame.x", f.x), y: vec(C, "frame.y", f.y), z: vec(C, "frame.z", f.z) };
    const det = fr.x.x * (fr.y.y * fr.z.z - fr.y.z * fr.z.y) - fr.x.y * (fr.y.x * fr.z.z - fr.y.z * fr.z.x) + fr.x.z * (fr.y.x * fr.z.y - fr.y.y * fr.z.x);
    if (!(Math.abs(det) > 0)) fail(C, "frame: the three axes do not span space");
    const sz = vec(C, "size", a.size), flat = isFlat(kind);
    positive(C, "size[0]", sz.x); positive(C, "size[1]", sz.y);
    if (!flat) positive(C, "size[2]", sz.z);
    const segments = has(a, "segments") ? intIn(C, "segments", a.segments, 3, 1024) : 16;
    const A = atomsOf(C, w, p, a.guid as Guid), shape = primitiveShape(kind, fr, [sz.x, sz.y, flat ? 0 : sz.z], segments);
    return atomic(C, () => {   // 加点 + 建面（全是新长）；圈 / 框 = 加点 + 补边
      const pts = A.addPoints(shape.points);
      const built = A.buildFaces(shape.faces.map((r) => r.map((i) => pts[i])));
      const loose = A.addEdges(shape.loops.map(([i, j]) => [pts[i], pts[j]] as const));
      return { points: pts, edges: [...built.edges, ...loose.added], faces: built.faces };
    });
  });

  def("mesh.transformPoints", "Moves points by an affine transform (3x4, row major, meters). Writes point.position directly; nothing else changes.", {
    guid: GUID, points: ROWS("the points to move"),
    xform: { shape: { kind: "numbers" }, doc: "12 numbers: [r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz], translation in meters." },
  }, (w, p, a, C) => {
    const g = a.guid as Guid;
    if (!w.has(g)) fail(C, `guid: ${g} is not in this file`);
    const m = readMesh(meshTablesOf(w, g));
    if (m.kind === "unreadable") fail(C, `${g} is not freeform geometry: ${m.detail}`);
    const x = Array.from(a.xform as ArrayLike<number>);
    if (x.length !== 12) fail(C, `xform: has ${x.length} numbers, not 12`);
    x.forEach((v, i) => finite(C, `xform[${i}]`, v));
    const t = w.table(g, "point"), rows = Array.from(a.points as ArrayLike<number>), seen = new Set<number>();
    for (const r of rows) {
      if (!Number.isInteger(r) || !t || !t.alive(r)) fail(C, `points: row ${r} is not a live point`);
      if (seen.has(r)) fail(C, `points: row ${r} is given twice`);
      seen.add(r);
    }
    if (!rows.length || !t) return NONE;
    const pos = t.column("position"), out = new Array<number>(3 * rows.length);
    rows.forEach((r, i) => {
      const px = pos[3 * r] / MICRO, py = pos[3 * r + 1] / MICRO, pz = pos[3 * r + 2] / MICRO;
      out[3 * i] = (x[0] * px + x[1] * py + x[2] * pz + x[3]) * MICRO;
      out[3 * i + 1] = (x[4] * px + x[5] * py + x[6] * pz + x[7]) * MICRO;
      out[3 * i + 2] = (x[8] * px + x[9] * py + x[10] * pz + x[11]) * MICRO;
    });
    t.set(p, "position", rows, out);
    return NONE;
  });

  def("mesh.extrudeRegion", "Extrudes faces as one region (or edges / points) and moves the new part by an offset in meters.", {
    guid: GUID, faces: ROWS("faces", true), edges: ROWS("edges", true), points: ROWS("points", true), offset: { shape: VEC3, doc: "How far the extruded part moves, meters." },
  }, (w, p, a, C) => {
    const work = load(C, w, a.guid as Guid), s = selection(C, work, a), o = vec(C, "offset", a.offset);
    attempt(C, () => extrudeAndOffset(work.kernel, s, o));
    return finish(C, w, p, a.guid as Guid, work);
  });

  def("mesh.cutFace", "Cuts one face along a path of stops: {v: point row} | {e: edge row, t} | {p: {x, y, z} inside the face, meters}.", {
    guid: GUID, face: { shape: NUM, doc: "Row of the face to cut." }, path: { shape: { kind: "list", of: { kind: "json" } }, doc: "The stops, from one point on the face's ring, through points inside, to another point on the ring." },
  }, (w, p, a, C) => {
    const g = a.guid as Guid, work = load(C, w, g), [f] = ids(C, work, "face", [a.face], "face");
    const path: KnifeStop[] = (a.path as readonly unknown[]).map((st, i) => {
      const s = st as Record<string, unknown>, at = `path[${i}]`;
      if (s && typeof s === "object" && has(s, "v") && Object.keys(s).length === 1) return { v: ids(C, work, "point", [s.v], `${at}.v`)[0] };
      if (s && typeof s === "object" && has(s, "e") && has(s, "t") && Object.keys(s).length === 2) {
        const t = finite(C, `${at}.t`, s.t);
        if (!(t > 0 && t < 1)) fail(C, `${at}.t: ${t} must be between 0 and 1`);
        const e = ids(C, work, "edge", [s.e], `${at}.e`)[0];
        return { e, t: tOnEdge(w, g, work, s.e as number, e, t) };
      }
      if (s && typeof s === "object" && has(s, "p") && Object.keys(s).length === 1) { const q = s.p as Record<string, unknown>; return { p: { x: finite(C, `${at}.p.x`, q?.x), y: finite(C, `${at}.p.y`, q?.y), z: finite(C, `${at}.p.z`, q?.z) } }; }
      return fail(C, `${at}: a stop is {v}, {e, t} or {p}`);
    });
    const why = attempt(C, () => knifeCheck(work.kernel, f, path));
    if (why !== null) fail(C, `the old kernel refused: ${why}`);
    attempt(C, () => knife(work.kernel, f, path));
    return finish(C, w, p, g, work);
  });

  def("mesh.cutLoop", "Loop cut through an edge (the old kernel's loop cut).", {
    guid: GUID, edge: { shape: NUM, doc: "Row of the edge the loop starts from." },
    cuts: { shape: NUM, optional: true, doc: "How many loops (1 to 64; default 1)." },
    t: { shape: NUM, optional: true, doc: "Where on the start edge, from the first point the table writes for it (0 to 1, not the ends; default 0.5)." },
  }, (w, p, a, C) => {
    const g = a.guid as Guid, work = load(C, w, g), [e] = ids(C, work, "edge", [a.edge], "edge");
    const cuts = has(a, "cuts") ? intIn(C, "cuts", a.cuts, 1, 64) : 1;
    const t0 = has(a, "t") ? finite(C, "t", a.t) : 0.5;
    if (!(t0 > 0 && t0 < 1)) fail(C, `t: ${t0} must be between 0 and 1`);
    const r = attempt(C, () => loopCuts(work.kernel, e, cuts, tOnEdge(w, g, work, a.edge as number, e, t0)));
    if (!r.edges.length) fail(C, "the old kernel refused: there is no loop through this edge");
    return finish(C, w, p, g, work);
  });

  def("mesh.deleteElements", "Deletes points / edges / faces: a face goes with its corners, an edge no face goes along any more goes with it, and points left with no edge or face go too; dissolve = remove them and merge what was around them.", {
    guid: GUID, points: ROWS("points", true), edges: ROWS("edges", true), faces: ROWS("faces", true),
    dissolve: { shape: { kind: "boolean" }, optional: true, doc: "Dissolve instead of delete (default false)." },
  }, (w, p, a, C) => {
    if (a.dissolve === true) {   // 溶解（并面 / 并边）这一刀还在转接上：新内核还没有并面、并边这两个原子
      const work = load(C, w, a.guid as Guid), s = selection(C, work, a);
      attempt(C, () => deleteSelection(work.kernel, s, true));
      return finish(C, w, p, a.guid as Guid, work);
    }
    const A = atomsOf(C, w, p, a.guid as Guid);
    const faces = rowsOf(C, A, "face", a.faces, "faces"), edges = rowsOf(C, A, "edge", a.edges, "edges"), points = rowsOf(C, A, "point", a.points, "points");
    if (!faces.length && !edges.length && !points.length) fail(C, "give at least one of points, edges, faces");
    atomic(C, () => deleteRule(A, faces, edges, points));
    return NONE;
  });

  def("mesh.insetFaces", "Insets faces, each by the same distance in meters.", {
    guid: GUID, faces: ROWS("the faces to inset"), distance: { shape: NUM, doc: "Inset distance, meters (more than 0)." },
  }, (w, p, a, C) => {
    const work = load(C, w, a.guid as Guid), fs = ids(C, work, "face", a.faces, "faces"), d = positive(C, "distance", a.distance);
    if (!fs.length) fail(C, "faces: give at least one face");
    attempt(C, () => insetFaces(work.kernel, fs, d));
    return finish(C, w, p, a.guid as Guid, work);
  });

  def("mesh.bevelEdges", "Bevels edges by a width in meters, with segments.", {
    guid: GUID, edges: ROWS("the edges to bevel"), width: { shape: NUM, doc: "Bevel width, meters (more than 0)." },
    segments: { shape: NUM, optional: true, doc: "Segments across the bevel (1 to 64; default 1)." },
  }, (w, p, a, C) => {
    const work = load(C, w, a.guid as Guid), es = ids(C, work, "edge", a.edges, "edges"), wd = positive(C, "width", a.width);
    const seg = has(a, "segments") ? intIn(C, "segments", a.segments, 1, 64) : 1;
    if (!es.length) fail(C, "edges: give at least one edge");
    attempt(C, () => bevelEdges(work.kernel, es, wd, seg));
    return finish(C, w, p, a.guid as Guid, work);
  });

  def("mesh.mergePoints", "Merges points into one: at their center, at the first one given, or at a position in meters.", {
    guid: GUID, points: ROWS("the points to merge (two or more)"),
    target: { shape: { kind: "json" }, doc: "\"center\", \"first\", or [x, y, z] in meters." },
  }, (w, p, a, C) => {
    const work = load(C, w, a.guid as Guid), vs = ids(C, work, "point", a.points, "points");
    if (vs.length < 2) fail(C, "points: give two or more points");
    const t = a.target === "center" || a.target === "first" ? a.target : Array.isArray(a.target) && a.target.length === 3 ? vec(C, "target", a.target) : fail(C, "target: \"center\", \"first\" or [x, y, z]");
    attempt(C, () => mergeVerts(work.kernel, vs, t));
    return finish(C, w, p, a.guid as Guid, work);
  });

  def("mesh.fillFaces", "Makes a face from what is given, the way the F menu verb does: fill an open ring of edges, or make one face / one edge from a chain, two edges or points.", {
    guid: GUID, points: ROWS("points", true), edges: ROWS("edges", true), faces: ROWS("faces", true),
  }, (w, p, a, C) => {
    const A = atomsOf(C, w, p, a.guid as Guid);
    const s = { points: rowsOf(C, A, "point", a.points, "points"), edges: rowsOf(C, A, "edge", a.edges, "edges"), faces: rowsOf(C, A, "face", a.faces, "faces") };
    if (!s.points.length && !s.edges.length && !s.faces.length) fail(C, "give at least one of points, edges, faces");
    const plan = planMakeFace(A, s);
    if (typeof plan === "string") fail(C, plan);
    return atomic(C, () => {
      if (plan.kind === "edge") { const r = A.addEdges([[plan.a, plan.b]]); return { points: [], edges: r.added, faces: [] }; }
      const why = faceBlocker(A, plan.ring);   // 造之前再核一遍（老的指令本体也核）
      if (why) throw new Error(why);
      const built = A.buildFaces([plan.ring]);
      return { points: [], edges: built.edges, faces: built.faces };
    });
  });

  def("mesh.setEdgeMarks", "Sets or clears one mark on edges: sharp / smooth (turning one on clears the other; turning one off clears only edges that have it), soft, hide, seam.", {
    guid: GUID, edges: ROWS("the edges"), mark: { shape: { kind: "string" }, doc: MARKS.join(" | ") }, on: { shape: { kind: "boolean" }, doc: "Set (true) or clear (false)." },
  }, (w, p, a, C) => {
    const mark = a.mark as (typeof MARKS)[number];
    if (!MARKS.includes(mark)) fail(C, `mark: ${String(a.mark)} is not one of ${MARKS.join(", ")}`);
    const g = a.guid as Guid, A = atomsOf(C, w, p, g), es = rowsOf(C, A, "edge", a.edges, "edges"), on = a.on === true;
    if (!es.length) fail(C, "edges: give at least one edge");
    // 写值（不走来历）：这条命令点名写边上的列，列名在这里
    const write = (rows: readonly number[], vals: readonly (readonly [string, 1 | null])[]) => { for (const [col, v] of vals) A.writeValues("edge", col, "bool", rows, rows.map(() => v)); };
    const isMarked = (e: number, m: EdgeMark) => markValues(m).every(([col, v]) => edgeHasMark(w, g, col, e) === (v === 1));
    atomic(C, () => {
      if (mark === "sharp" || mark === "smooth") {   // 开一档 = 另两档清掉；关 = 只清本来就是这一档的
        const rows = on ? es : es.filter((e) => isMarked(e, mark));
        if (rows.length) write(rows, markValues(on ? mark : "none"));
      } else if (mark === "seam") write(es, markValues(on ? "seam" : "unseam"));
      else write(es, [[mark === "soft" ? "soft" : "hide_edge", on ? 1 : null]]);   // 老的标记规矩里没有单独的 soft / hide：直接写那一列
    });
    return NONE;
  });

  def("mesh.flipFaces", "Flips faces (reverses their corner order; each corner keeps its values, so they stay with their points).", { guid: GUID, faces: ROWS("the faces to flip") }, (w, p, a, C) => {
    const A = atomsOf(C, w, p, a.guid as Guid), fs = rowsOf(C, A, "face", a.faces, "faces");
    if (!fs.length) fail(C, "faces: give at least one face");
    atomic(C, () => A.flipFaces(fs));
    return NONE;
  });
}

/** 自由建模的登记：只登命令（mesh.* 十二条），不交规矩、不建表。形状就是 lib/document 的 Registration（新的线里别的库不许 import lib/document，这里照形状写）。 */
export const FREEFORM_REGISTRATION: { readonly name: "freeform"; commands(reg: CommandRegistry<AssetWriter>): void } = Object.freeze({ name: "freeform" as const, commands: registerFreeformCommands });
