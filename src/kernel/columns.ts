// kernel/columns.ts —— 硬表面内核的列（筑基第一步刀 2，施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 3.2 / 3.4 / 3.10）。
// created 2026-11-14 by Claude Opus 5.5（刀 2a：换掉 kernel/layers.ts 的边层 / 面层两本登记处；行为一点不变，文件格式不变）。
//
// 一张表：名字 → 声明（attr/column-def.ts 的 ColumnDef）+ 数据。名字在整个物体里不重复。
//   挂在哪：边（键 = 边号）、面（键 = 面号）、面的一侧（键 = 面号 × 2 + 哪一侧；0 = 平面法向那一侧、1 = 另一侧）。角、点、面边还没做（声明了就抛）。
//   类型：布尔（缺省 0；存成「值是 1 的键」的有序集合）、整数（存成按键的表，只存不是缺省值的）。写缺省值 = 删掉这一格。
//   存法照旧用 id-table.ts 的按编号的表 / 有序集合（编号不复用、遍历按编号）；改动日志的钩子照旧（边 → log.e、面和面的一侧 → log.f）。
// 核心不认任何名字（守卫 test/brep-columns.test.ts）：保留名由构造时传进来的 resolver 认（kernel.ts 传 attr/reserved.ts 的硬表面那一份）。
//   保留名第一次写进非缺省值时才声明（和自由网格一样）；不是保留名、又没声明 = 抛（程序错误）。
// 规矩照声明走（3.4）：边切开 = 照抄；两条边成了一条 = 照声明的并成规则取（**只在 mergeEdges 一处回答**，刀 2b）；搬到另一个点上 = 照抄；删 = 没了。
//   面分开 = 照抄；并 = 照声明取（先后 = 事件里的先后）；吸收 = 搬过去；炸 / 擦 = 没了。面翻了 = 所有挂在面的一侧的列两侧对调（不看名字）。
// 「这些线段上的边带这一列」（动词的 layerSegs）只给布尔列写 1。
import { type ColumnDef, checkColumnDefBasics, sameColumnDef, typeName } from "../attr/column-def.ts";
import { mergeScalar } from "../attr/merge.ts";
import type { Edge, EdgeId, FaceId } from "./topology.ts";
import type { FaceEvent } from "./face-lifecycle.ts";
import { type Pt3, pointOnSegment3 } from "./geom.ts";
import { INSERT_TOL } from "./subdivide.ts";
import type { ChangeLog } from "./change-log.ts";
import { IdMap, IdSet } from "./id-table.ts";

export interface Seg3 { readonly a: Pt3; readonly b: Pt3; }
/** 名字 → 保留的声明（不是保留名 = null）。内核构造时传进来；核心自己不认名字。 */
export type ColumnResolver = (id: string) => ColumnDef | null;
/** 一张新面带的值（像带的 / 拷贝载荷里的）：面上的列 = 一个数；面的一侧的列 = [这一侧, 另一侧]。没写的列 = 缺省值。 */
export type FaceVals = Readonly<Record<string, number | readonly [number, number]>>;
/** 一组面的值两侧对调（面翻了）：面的一侧的列倒过来，面上的列不动。不看名字。 */
export function swapFaceVals(v: FaceVals): FaceVals {
  const out: Record<string, number | readonly [number, number]> = {};
  for (const [k, x] of Object.entries(v)) out[k] = typeof x === "number" ? x : [x[1], x[0]];
  return out;
}

/** 快照里的一列（BrepSnapshot.columns）：声明 + 按 3.9 的顺序排的稠密数据（边 = 快照的边序；面 = 面序；面的一侧 = 面序 × 2 + 哪一侧）。 */
export interface BrepColumnSnap { readonly def: ColumnDef; readonly data: readonly number[]; }
/** restoreFrom 的来源（另一个容器 / 差量）。键 = 边号、面号、面号 × 2 + 哪一侧。 */
export interface ColumnSource { columnDefs(): readonly ColumnDef[]; columnValue(id: string, key: number): number; }
/** 差量里的列：这几格在某一刻的值（键同上）。 */
export type ColumnsDelta = Map<string, { readonly def: ColumnDef; readonly vals: Map<number, number> }>;

/** 硬表面做得了哪些声明：边 / 面 / 面的一侧；布尔（缺省 0）或整数；离散；不跟旁边（新面的两侧是 kernel/face-sides.ts 的事）。不合 = 抛（人话里带 id）。 */
export function checkBrepColumnDef(d: ColumnDef): void {
  checkColumnDefBasics(d);
  const where = `column ${d.id}`;
  if (d.on !== "edge" && d.on !== "face" && d.on !== "faceSide") throw new Error(`${where}: on ${d.on} is not implemented yet for hard-surface bodies`);
  if (d.type !== "bool" && d.type !== "int") throw new Error(`${where}: type ${typeName(d.type)} is not implemented yet for hard-surface bodies`);
  if (d.continuous) throw new Error(`${where}: continuous ${d.type} columns are not implemented yet for hard-surface bodies`);
  if (d.type === "bool" && d.fill !== 0) throw new Error(`${where}: bool columns with fill 1 are not implemented yet for hard-surface bodies`);
  if (d.type === "int" && !Number.isInteger(d.fill)) throw new Error(`${where}: fill of an int column must be an integer`);
  if (d.followNeighbor) throw new Error(`${where}: followNeighbor is not implemented yet for hard-surface bodies`);
  if (d.quantum !== undefined) throw new Error(`${where}: quantum only applies to continuous floats`);
}

interface Col { readonly def: ColumnDef; readonly bits: IdSet | null; readonly ints: IdMap<number> | null; }
const EMPTY: ReadonlySet<number> = new IdSet();

export class BrepColumns implements ColumnSource {
  private cols = new Map<string, Col>();
  /** 改动日志（Kernel 接上）：哪一格改了记一笔（边 → 边号；面、面的一侧 → 面号）。 */
  log: ChangeLog | null = null;
  readonly resolve: ColumnResolver;
  constructor(resolve: ColumnResolver) { this.resolve = resolve; }

  private newCol(def: ColumnDef, init?: Col): Col {
    const on = def.on;
    const touch = (k: number): void => { const L = this.log; if (!L) return; if (on === "edge") L.e(k); else L.f(on === "faceSide" ? k >> 1 : k); };
    return def.type === "bool"
      ? { def, bits: new IdSet(init?.bits ?? undefined, touch), ints: null }
      : { def, bits: null, ints: new IdMap<number>(touch, init?.ints ?? undefined) };
  }

  // ---------------- 声明 ----------------

  /** 声明一列（声明的先后 = 内核里的先后）。已经有一样的 = 什么都不做；有不一样的 / 保留名对不上保留的那一份 / 做不了 = 抛。 */
  declare(def: ColumnDef): void {
    const have = this.cols.get(def.id);
    if (have) { if (!sameColumnDef(have.def, def)) throw new Error(`column ${def.id} is already declared with a different definition`); return; }
    const r = this.resolve(def.id);
    if (r && !sameColumnDef(r, def)) throw new Error(`column ${def.id} is a reserved name; its definition must be the reserved one`);
    checkBrepColumnDef(def);
    this.cols.set(def.id, this.newCol(def));
  }
  def(id: string): ColumnDef | undefined { return this.cols.get(id)?.def; }
  has(id: string): boolean { return this.cols.has(id); }
  /** 声明了的列（声明的先后）。 */
  defs(): ColumnDef[] { return [...this.cols.values()].map((c) => c.def); }
  columnDefs(): readonly ColumnDef[] { return this.defs(); }
  /** 去掉一列（= 全部回缺省值）。 */
  remove(id: string): boolean {
    const c = this.cols.get(id);
    if (!c) return false;
    if (c.bits) c.bits.clear(); else c.ints!.clear();   // 清的时候改动日志照记
    this.cols.delete(id);
    return true;
  }
  /** 这一列里不是缺省值的键（边 / 面 = id；面的一侧 = 面 id × 2 + 哪一侧）；没声明 = 空。不变量检查用（kernel-invariants：列不漏）。 */
  keysOf(id: string): number[] { const c = this.cols.get(id); return c ? [...(c.bits ?? c.ints!.keys())] : []; }
  /** 这一列有没有不是缺省值的格子。 */
  nonEmpty(id: string): boolean { const c = this.cols.get(id); return !!c && (c.bits ? c.bits.size : c.ints!.size) > 0; }

  // ---------------- 读写 ----------------

  /** 读的那一列：没声明的保留名 = null（全是缺省值）；没声明的别的名字 = 抛。 */
  private readCol(id: string, on: ColumnDef["on"]): Col | ColumnDef | null {
    const c = this.cols.get(id);
    if (c) { if (c.def.on !== on) throw new Error(`column ${id} is on ${c.def.on}, not ${on}`); return c; }
    const r = this.resolve(id);
    if (!r) throw new Error(`column ${id} is not declared`);
    if (r.on !== on) throw new Error(`column ${id} is on ${r.on}, not ${on}`);
    return r;
  }
  /** 写的那一列：没声明的保留名在写非缺省值时才声明；写缺省值又没声明 = null（什么都不用做）。 */
  private writeCol(id: string, on: ColumnDef["on"], v: number): Col | null {
    let c = this.cols.get(id);
    if (!c) {
      const r = this.resolve(id);
      if (!r) throw new Error(`column ${id} is not declared`);
      if (r.on !== on) throw new Error(`column ${id} is on ${r.on}, not ${on}`);
      if (v === r.fill) return null;
      this.declare(r);
      c = this.cols.get(id)!;
    }
    if (c.def.on !== on) throw new Error(`column ${id} is on ${c.def.on}, not ${on}`);
    return c;
  }
  private static at(c: Col, key: number): number { return c.bits ? (c.bits.has(key) ? 1 : 0) : (c.ints!.get(key) ?? c.def.fill); }
  private static put(c: Col, key: number, v: number): void {
    if (c.bits) { if (v !== 0 && v !== 1) throw new Error(`column ${c.def.id}: bool value must be 0 or 1, got ${v}`); if (v) c.bits.add(key); else c.bits.delete(key); return; }
    if (!Number.isInteger(v)) throw new Error(`column ${c.def.id}: int value must be an integer, got ${v}`);
    if (v === c.def.fill) c.ints!.delete(key); else c.ints!.set(key, v);
  }
  private get(id: string, on: ColumnDef["on"], key: number): number { const c = this.readCol(id, on); return c === null ? 0 : "def" in c ? BrepColumns.at(c, key) : c.fill; }
  private set(id: string, on: ColumnDef["on"], key: number, v: number): void { const c = this.writeCol(id, on, v); if (c) BrepColumns.put(c, key, v); }
  getEdge(id: string, e: EdgeId): number { return this.get(id, "edge", e); }
  setEdge(id: string, e: EdgeId, v: number): void { this.set(id, "edge", e, v); }
  getFace(id: string, f: FaceId): number { return this.get(id, "face", f); }
  setFace(id: string, f: FaceId, v: number): void { this.set(id, "face", f, v); }
  getSide(id: string, f: FaceId, side: 0 | 1): number { return this.get(id, "faceSide", f * 2 + side); }
  setSide(id: string, f: FaceId, side: 0 | 1, v: number): void { this.set(id, "faceSide", f * 2 + side, v); }
  /** 按键读（ColumnSource；键同 restoreFrom）：没声明 = 那份声明的缺省值。 */
  columnValue(id: string, key: number): number { const c = this.cols.get(id); if (c) return BrepColumns.at(c, key); return this.resolve(id)?.fill ?? 0; }
  /** 一条布尔边列里值是 1 的边（热路径直接拿集合，不每次按名字查格子）。没声明 = 空集。 */
  edgeSet(id: string): ReadonlySet<EdgeId> {
    const c = this.cols.get(id);
    if (!c) return EMPTY;
    if (c.def.on !== "edge" || !c.bits) throw new Error(`column ${id} is not a bool edge column`);
    return c.bits;
  }
  /** 这条边带着哪几条布尔边列（声明的先后）。 */
  edgeFlagsOf(e: EdgeId): string[] { const out: string[] = []; for (const c of this.cols.values()) if (c.def.on === "edge" && c.bits?.has(e)) out.push(c.def.id); return out; }
  /** 这张面的值（面上的列 = 数、面的一侧的列 = 两侧）；全是缺省值的列不写。 */
  faceValsOf(f: FaceId): FaceVals {
    const out: Record<string, number | readonly [number, number]> = {};
    for (const c of this.cols.values()) {
      if (c.def.on === "face") { const v = BrepColumns.at(c, f); if (v !== c.def.fill) out[c.def.id] = v; }
      else if (c.def.on === "faceSide") { const a = BrepColumns.at(c, f * 2), b = BrepColumns.at(c, f * 2 + 1); if (a !== c.def.fill || b !== c.def.fill) out[c.def.id] = [a, b]; }
    }
    return out;
  }

  // ---------------- 边的规矩 ----------------

  private *edgeCols(): Generator<Col> { for (const c of this.cols.values()) if (c.def.on === "edge") yield c; }
  private *faceCols(): Generator<Col> { for (const c of this.cols.values()) if (c.def.on !== "edge") yield c; }
  /**
   * **两条（或几条）边成了一条 into，into 上每一列的值是什么——全内核只在这里回答**（刀 2b；施工单「统筹裁定：刀 2a 之后」第 4 条）。
   * from = 来源，按先后（into 自己早就在、留着 = 它也在 from 里，通常排第一）；每一列照声明的并成规则取（attr/merge.ts，和自由网格同一份）。
   * 先读完全部来源再写：into 也是来源时读到的是它原来的值。不清来源（来源是删掉的边 → 删边那一步清）。只有一个来源 = 照抄（切开、搬到另一个点上）。
   * 谁来调：内核接到拓扑层的边血缘（topology.ts EdgeLineage）——切开 / 点并进点时落到同一对点上——和溶解（settle.ts dissolveAt）。别处不许自己并值（守卫 test/brep-edge-merge.test.ts）。
   */
  mergeEdges(into: EdgeId, from: readonly EdgeId[]): void {
    if (!from.length) throw new Error(`mergeEdges(${into}): no sources`);
    const vals: [Col, number][] = [];
    for (const c of this.edgeCols()) vals.push([c, from.length === 1 ? BrepColumns.at(c, from[0]) : mergeScalar(c.def.merge, from.map((e) => BrepColumns.at(c, e)), c.def.fill)]);
    for (const [c, v] of vals) BrepColumns.put(c, into, v);
  }
  /**
   * 切开：父边的身份由 children 接替（沿父边的先后）。新长出来的子边 = 照抄父边；fused 里的（父边的一段落在早就在的边上）= 它和父边并成一条（mergeEdges，它在前）。
   * 父边随后删掉，它的值跟着清。
   */
  onSplit(parent: EdgeId, children: readonly EdgeId[], fused: ReadonlySet<EdgeId>): void {
    for (const k of children) if (k !== parent) this.mergeEdges(k, fused.has(k) ? [k, parent] : [parent]);
    if (!children.includes(parent)) this.onRemove(parent);
  }
  /** 删边：每一列里都没了。 */
  onRemove(e: EdgeId): void { for (const c of this.edgeCols()) BrepColumns.put(c, e, c.def.fill); }
  /** 这些线段上落下的边，这一列写 1（只给布尔边列；保留名第一次写才声明）。 */
  markSegs(id: string, edges: readonly Edge[], pt: (id: number) => Pt3, segs: readonly Seg3[]): void {
    if (!segs.length) return;
    let c: Col | null = this.cols.get(id) ?? null;
    if (c && (c.def.on !== "edge" || !c.bits)) throw new Error(`column ${id} is not a bool edge column`);
    for (const e of edges) {
      if (c?.bits!.has(e.id)) continue;
      const pa = pt(e.a), pb = pt(e.b);
      if (!segs.some((sg) => pointOnSegment3(pa, sg.a, sg.b, INSERT_TOL) && pointOnSegment3(pb, sg.a, sg.b, INSERT_TOL))) continue;
      if (!c) { c = this.writeCol(id, "edge", 1)!; if (!c.bits) throw new Error(`column ${id} is not a bool edge column`); }
      c.bits!.add(e.id);
    }
  }
  /** 只清这批删掉的边（id 不复用 → 结果 = 全量清）。 */
  pruneIds(ids: readonly EdgeId[]): void { if (ids.length) for (const c of this.edgeCols()) for (const id of ids) BrepColumns.put(c, id, c.def.fill); }

  // ---------------- 面的规矩 ----------------

  private sidesOf(c: Col, f: FaceId): number[] { return c.def.on === "faceSide" ? [f * 2, f * 2 + 1] : [f]; }
  /**
   * 按事件血缘：DIVIDE 子面照抄、MERGE 照声明的并成规则取（先后 = 事件里的先后）、ABSORB 搬过去、BURST / FACE_ERASED 没了。
   * beforeMerge = 每个 MERGE 之前先调（默认背面的那一条，kernel/face-sides.ts；核心不知道它看哪一列）。
   */
  applyEvents(events: readonly FaceEvent[], beforeMerge?: (from: readonly FaceId[]) => void): void {
    for (const ev of events) {
      if (ev.type === "MERGE") beforeMerge?.(ev.from);
      for (const c of this.faceCols()) {
        const fill = c.def.fill;
        if (ev.type === "DIVIDE") {
          const from = this.sidesOf(c, ev.from), vals = from.map((k) => BrepColumns.at(c, k));
          for (const k of from) BrepColumns.put(c, k, fill);
          vals.forEach((v, s) => { if (v !== fill) for (const f of ev.into) BrepColumns.put(c, this.sidesOf(c, f)[s], v); });
        } else if (ev.type === "MERGE") {
          const into = this.sidesOf(c, ev.into);
          const per = into.map((_, s) => ev.from.map((f) => BrepColumns.at(c, this.sidesOf(c, f)[s])));
          for (const f of ev.from) for (const k of this.sidesOf(c, f)) BrepColumns.put(c, k, fill);
          per.forEach((vs, s) => { const v = mergeScalar(c.def.merge, vs, fill); if (v !== fill) BrepColumns.put(c, into[s], v); });
        } else if (ev.type === "ABSORB") {
          const from = this.sidesOf(c, ev.from), into = this.sidesOf(c, ev.into), vals = from.map((k) => BrepColumns.at(c, k));
          for (const k of from) BrepColumns.put(c, k, fill);
          vals.forEach((v, s) => { if (v !== fill) BrepColumns.put(c, into[s], v); });
        } else if (ev.type === "BURST" || ev.type === "FACE_ERASED") {
          for (const k of this.sidesOf(c, ev.face)) BrepColumns.put(c, k, fill);
        }
      }
    }
  }
  /** 只清这批删掉的面；alive = 现在还在的（保 id 的事件可能删了又铸回同一个 id）。 */
  pruneFaceIds(ids: readonly FaceId[], alive: (id: FaceId) => boolean): void {
    if (!ids.length) return;
    for (const c of this.faceCols()) for (const id of ids) if (!alive(id)) for (const k of this.sidesOf(c, id)) BrepColumns.put(c, k, c.def.fill);
  }
  /** 面翻了：所有挂在面的一侧的列两侧对调（不看名字）。 */
  swapSides(f: FaceId): void {
    for (const c of this.cols.values()) {
      if (c.def.on !== "faceSide") continue;
      const a = BrepColumns.at(c, f * 2), b = BrepColumns.at(c, f * 2 + 1);
      BrepColumns.put(c, f * 2, b); BrepColumns.put(c, f * 2 + 1, a);
    }
  }
  /** 一张新面带的值（像带的 / 拷贝载荷）：面上的列写数、面的一侧的列写两侧。没写的列不动。 */
  setAllFace(f: FaceId, vals: FaceVals | undefined): void {
    if (!vals) return;
    for (const [id, v] of Object.entries(vals)) {
      if (typeof v === "number") this.setFace(id, f, v);
      else { this.setSide(id, f, 0, v[0]); this.setSide(id, f, 1, v[1]); }
    }
  }

  // ---------------- 整体：拷贝、倒带 / 撤销、差量、快照 ----------------

  /** 拷一份（全是缺省值的列不拷，和旧的两本登记处一样）。 */
  clone(): BrepColumns {
    const o = new BrepColumns(this.resolve);
    for (const [id, c] of this.cols) if ((c.bits ? c.bits.size : c.ints!.size) > 0) o.cols.set(id, o.newCol(c.def, c));
    return o;
  }
  /** 倒带 / 撤销（O1）：这几条边、这几张面在每一列上的值照 src。src 有我没有的列先声明；我有 src 没有的列 = 这几格回缺省值。 */
  restoreFrom(src: ColumnSource, E: ReadonlySet<EdgeId>, F: ReadonlySet<FaceId>): void {
    const theirs = new Set<string>();
    for (const d of src.columnDefs()) { theirs.add(d.id); if (!this.cols.has(d.id)) this.declare(d); }
    for (const c of this.cols.values()) {
      const mine = theirs.has(c.def.id);
      const keys = c.def.on === "edge" ? E : F;
      for (const k of keys) for (const key of c.def.on === "faceSide" ? [k * 2, k * 2 + 1] : [k]) BrepColumns.put(c, key, mine ? src.columnValue(c.def.id, key) : c.def.fill);
    }
  }
  /** 差量：这几条边、这几张面在每一列上现在的值。 */
  extract(E: ReadonlySet<EdgeId>, F: ReadonlySet<FaceId>): ColumnsDelta {
    const out: ColumnsDelta = new Map();
    for (const c of this.cols.values()) {
      const vals = new Map<number, number>();
      const keys = c.def.on === "edge" ? E : F;
      for (const k of keys) for (const key of c.def.on === "faceSide" ? [k * 2, k * 2 + 1] : [k]) vals.set(key, BrepColumns.at(c, key));
      out.set(c.def.id, { def: c.def, vals });
    }
    return out;
  }
  /** 快照（3.9 的顺序排成稠密数组）：边 = edgeIds 的先后；面 = faceIds；面的一侧 = 面序 × 2 + 哪一侧。这批图元上全是缺省值的列不写（2a：和旧文件一样）。 */
  toSnapshot(edgeIds: readonly EdgeId[], faceIds: readonly FaceId[]): BrepColumnSnap[] | undefined {
    const out: BrepColumnSnap[] = [];
    for (const c of this.cols.values()) {
      const fill = c.def.fill;
      let data: number[];
      if (c.def.on === "edge") data = edgeIds.map((e) => BrepColumns.at(c, e));
      else if (c.def.on === "face") data = faceIds.map((f) => BrepColumns.at(c, f));
      else data = faceIds.flatMap((f) => [BrepColumns.at(c, f * 2), BrepColumns.at(c, f * 2 + 1)]);
      if (data.some((v) => v !== fill)) out.push({ def: c.def, data });
    }
    return out.length ? out : undefined;
  }
  /** 装载（toSnapshot 的逆）：长度不对 / 值不合声明 / 声明做不了 = fail（整份拒开，不修不猜）。 */
  static fromSnapshot(snaps: readonly BrepColumnSnap[] | undefined, edgeIds: readonly EdgeId[], faceIds: readonly FaceId[], resolve: ColumnResolver, fail: (msg: string) => never): BrepColumns {
    const C = new BrepColumns(resolve);
    for (const s of snaps ?? []) {
      try { C.declare(s.def); } catch (e) { fail((e as Error).message); }
      const c = C.cols.get(s.def.id)!;
      const keys = s.def.on === "edge" ? edgeIds : s.def.on === "face" ? faceIds : faceIds.flatMap((f) => [f * 2, f * 2 + 1]);
      if (s.data.length !== keys.length) fail(`column ${s.def.id} has ${s.data.length} values, expected ${keys.length}`);
      for (let i = 0; i < keys.length; i++) {
        const v = s.data[i];
        if (v === s.def.fill) continue;
        try { BrepColumns.put(c, keys[i], v); } catch (e) { fail((e as Error).message); }
      }
    }
    return C;
  }
}

// ---------------- 快照上的小函数（bake / 场景层按名字取，不自己翻） ----------------

type SnapLike = { readonly columns?: readonly BrepColumnSnap[] };
/** 快照里叫这个名字的那一列（没有 = undefined）。 */
export const snapColumn = (snap: SnapLike, id: string): BrepColumnSnap | undefined => snap.columns?.find((c) => c.def.id === id);
/** 一条布尔边列里值是 1 的边下标（快照的边序）。 */
export function snapEdgeFlags(snap: SnapLike, id: string): number[] {
  const c = snapColumn(snap, id);
  if (!c) return [];
  const out: number[] = [];
  c.data.forEach((v, i) => { if (v === 1) out.push(i); });
  return out;
}
/** 第 i 张面在一列上的值：面上的列不看 side；面的一侧的列看 side（缺省 0）。没有这一列 = fallback。 */
export function snapFaceValue(snap: SnapLike, id: string, i: number, side: 0 | 1 = 0, fallback = -1): number {
  const c = snapColumn(snap, id);
  if (!c) return fallback;
  return c.def.on === "faceSide" ? c.data[i * 2 + side] : c.data[i];
}
