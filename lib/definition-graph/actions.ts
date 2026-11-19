// lib/definition-graph/actions.ts —— 一份文件里的动作（提案第十节；施工单第四十一节第 1 刀）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// · 只写表，不碰展开（展开照变动清单跟；本文件只 import 数据层，展开那几个文件一样不 import，守卫 definition-graph-guard ⑥）。
// · 新 GUID 一律由调的人给（命令串在两台机器上得到同样的字节）；要几个先问 guidsNeeded。
// · 拒绝是返回值：先查完再写，拒的时候一格都没写（P10）。查完之后数据层还抛的 = 程序的毛病，原样抛出去（不吞）。
// · 第四十一节的裁定：「谁在用它」、删除照数据层现在的扫法（QA-3 不做反查）；落定前不加第二层（QA-5 不加）；
//   路上有没装的块 = 拒 not-loaded（QA-4）；一张表算一个单位（QA-2，属性那边）；moveInto 不换 GUID（QA-9）；
//   清孤儿点了名的有一样不是孤儿、也不是只被点了名的用着 = 整个拒（QA-10）。
import { BLOCK_TABLES, COMMON_BLOCK, ContractError, ON_GEOMETRY_ONLY, REF_TARGETS, blockId, type BlockId, type ProjectFile } from "../file-format/index.ts";
import type { Block, Step, Table } from "../undo-tables/index.ts";
import type { HomePath } from "./types.ts";
import { cellsOf, hooked, rawCells, type RowValue } from "./rows.ts";

export type RefusalCode =
  | "not-editable" | "in-use" | "cycle" | "embedded" | "wrong-kind" | "unknown-guid" | "not-loaded" | "contract"
  | "guid-taken"   // 给的新 GUID 这份文件里已经有行（包括强制删留下的占位）
  | "guids"        // 给的新 GUID 个数不对（detail = { needed }）
  // World.edit（第四十一节第 2 刀；edited by Claude Opus 5.5 2026-11-19）：
  | "unsaved"      // 换能改的那一份时，手上那份有没存的改动或开着一步
  | "pending"      // 要的那份文件还没到
  | "unreadable"   // 要的那份家里没有、读不了
  // 文件夹项目的口岸（第四十一节第 3 刀续；edited by Claude Opus 5.5 2026-11-19）：
  | "no-project"   // 能改的那份不在任何项目里（单文件项目：嵌进自己）
  | "not-placed";  // 家没把新文件放进去（detail = 家回的为什么）
export interface Refusal { readonly code: RefusalCode; readonly message: string; readonly detail?: unknown }
export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly refusal: Refusal };
export interface Done { readonly guids: readonly string[] }

export interface Placement {
  /** undefined = 不动；null = 拿掉那一行（= 没写）。米。 */
  readonly position?: readonly [number, number, number] | null;
  /** 度。 */
  readonly rotation?: { readonly axis: readonly [number, number, number]; readonly angle: number } | null;
  readonly scale?: readonly [number, number, number] | null;
  /** 层的 GUID。 */
  readonly layer?: string | null;
  readonly hidden?: boolean;
  readonly locked?: boolean;
}
export interface PartPatch extends Placement {
  /** 摆的换成谁（定义或外来的定义）。 */
  readonly of?: string;
  /** 挪到哪个定义里（同一份文件；GUID 不变）。 */
  readonly in?: string;
}
export interface UsersInFile {
  /** 有没装、也没读过名单的块 = false（parts 只列得出装着的块里的）。 */
  readonly complete: boolean;
  readonly parts: readonly { readonly block: BlockId; readonly guid: string }[];
  /** 指着它的资源和定义（材质用贴图、槽行指着材质：报槽所在的定义）。 */
  readonly resources: readonly string[];
  readonly shelved: boolean;
  /** 碰了几块。 */
  readonly blocksVisited: number;
}

const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });
const no = (code: RefusalCode, message: string, detail?: unknown): Outcome<never> => ({ ok: false, refusal: detail === undefined ? { code, message } : { code, message, detail } });
const DEF_KINDS = new Set(["definition", "alien:definition"]);

/** 一份能改的文件上的动作。记着这一步里查绕回来用的东西，别的不存。 */
export class FileActions {
  readonly file: ProjectFile;
  readonly home: HomePath;
  /** 「已经知道走不到它」：目标 → 走不到它的定义（只在 _memoStep 这一步、写数没被别人动过时有效）。 */
  private _noReach = new Map<string, Set<string>>();
  private _memoStep: Step | null = null;
  private _memoWrites = -1;

  constructor(file: ProjectFile, home: HomePath) { this.file = file; this.home = home; }

  // ───────────── 七个原子的 ─────────────

  newDefinition(step: Step, a: { readonly guid: string; readonly kind: "empty" | "mesh" | "brep"; readonly geometry?: Uint8Array; readonly name?: string; readonly livesIn?: string; readonly scene?: boolean }): Outcome<Done> {
    const g = this._gate(); if (g) return g;
    if (this._taken(a.guid)) return no("guid-taken", `${a.guid} already has a row in this file`);
    if ((a.kind === "empty") !== (a.geometry === undefined)) return no("wrong-kind", a.kind === "empty" ? "an empty definition has no geometry" : `a ${a.kind} definition needs its geometry bytes`);
    if (a.livesIn !== undefined) {
      if (this.file.resolve(a.livesIn) !== "definition" || this.file.homeOf(a.livesIn) !== a.livesIn) return no("wrong-kind", `${a.livesIn} is not a definition that stores parts of its own`);
      const b = blockId("parts", a.livesIn);
      if (!this.file.doc.block(b)) return no("not-loaded", `block ${b} is not loaded`, [b]);
    }
    try {
      this.file.addDefinition(step, { guid: a.guid, kind: a.kind, geometry: a.geometry, name: a.name, livesIn: a.livesIn, scene: a.scene });
    } catch (e) {
      // 几何的结构不过：数据层在写任何一格之前就查（project-file.ts addDefinition），这时候什么都没写
      if (e instanceof ContractError) return no("contract", e.message, e.issues);
      throw e;
    }
    return this._done(step, [a.guid]);
  }

  setDefinitionProperty(step: Step, a: { readonly definition: string; readonly table: string; readonly value: RowValue | null }): Outcome<Done> {
    const g = this._gate(); if (g) return g;
    const d = this._ownDefinition(a.definition); if (!d.ok) return d;
    if (!ALLOWED_ON_DEFINITION(a.table)) return no("wrong-kind", `${a.table} is not written on a definition with setDefinitionProperty`);
    const common = this._common(), t = common.tables.get(a.table);
    if (!t) return no("wrong-kind", `common has no table ${a.table}`);
    if (t.name === "material_slot" || t.name === "uv_slot" || t.name.startsWith("guide_")) return no("wrong-kind", `${a.table} is a listing (many rows); it is not set as one property`);
    if ((ON_GEOMETRY_ONLY as readonly string[]).includes(a.table) && this._kindOf(d.value) === "empty") return no("wrong-kind", `${a.table} only goes on a definition with geometry`);
    const e = d.value, rows = common.tables.get("entity")!.referrersIn(e, a.table, "entity");
    let cells: Record<string, unknown> | null = null;
    if (a.value !== null) {
      try { cells = cellsOf(t, a.value, (guid) => this._refRowCheck(common, guid)); }
      catch (err) { return no("wrong-kind", (err as Error).message); }
    }
    // 引用栏指着的 GUID 这份文件里没有：先查完（_refRowCheck 抛 unknown-guid 的那种）
    if (a.value !== null) for (const [k, v] of Object.entries(a.value)) {
      const c = t.columns.find((x) => x.name === k);
      if (c?.ref !== undefined && v !== null && common.tables.get("entity")!.rowOf(String(v)) < 0) return no("unknown-guid", `${String(v)} is not in this file`);
    }
    if (a.value === null) { for (const r of rows) t.deleteRow(step, r); return this._done(step, []); }
    cells = cellsOf(t, a.value, (guid) => this.file.refRow(step, COMMON_BLOCK, guid));
    if (rows.length) { for (const [k, v] of Object.entries(cells)) t.set(step, k, rows[0], v as never); }
    else t.addRow(step, { entity: e, ...cells } as never);
    return this._done(step, []);
  }

  copyDefinition(step: Step, a: { readonly from: string; readonly guid: string; readonly partGuids: readonly string[] }): Outcome<Done> {
    const g = this._gate(); if (g) return g;
    const d = this._ownDefinition(a.from); if (!d.ok) return d;
    if (this._taken(a.guid)) return no("guid-taken", `${a.guid} already has a row in this file`);
    const home = this.file.homeOf(a.from)!;
    const src = this.file.doc.block(blockId("parts", home));
    if (!src) return no("not-loaded", `block ${blockId("parts", home)} is not loaded`, [blockId("parts", home)]);
    const kind = this._kindOf(d.value);
    if (kind !== "empty" && !this.file.doc.block(blockId("geometry", a.from))) return no("not-loaded", `the geometry of ${a.from} is not loaded`, [blockId("geometry", a.from)]);
    const parts = this._partsIn(src, a.from);
    if (a.partGuids.length !== parts.length) return no("guids", `copying ${a.from} needs ${parts.length} part GUIDs, got ${a.partGuids.length}`, { needed: parts.length });
    for (const pg of a.partGuids) if (this._taken(pg) || src.tables.get("entity")!.rowOf(pg) >= 0) return no("guid-taken", `${pg} already has a row in this file`);
    if (new Set([a.guid, ...a.partGuids]).size !== a.partGuids.length + 1) return no("guid-taken", "the GUIDs given are not all different");
    const own = home === a.from;
    // 抄得全吗：先查完再写（挂着的行有字节栏有值 / 新的那一块没声明人的表或栏 = 抄不全，拒，不悄悄丢）
    for (const h of hooked(this._common(), d.value)) if (!NOT_COPIED.has(h.table)) { const t = this._common().tables.get(h.table)!, p = carryProblem(t, h.row, t); if (p) return no("contract", `${a.from}: ${p}`); }
    if (!own) for (const pr of parts) { const p = this._carryPart(src, src.tables.get("part")!.col("entity")[pr], src); if (p) return no("contract", p); }
    else for (const pr of parts) { const p = this._carryPart(src, src.tables.get("part")!.col("entity")[pr], null); if (p) return no("contract", p); }
    this.file.addDefinition(step, { guid: a.guid, kind, geometryOf: kind === "empty" ? undefined : a.from, livesIn: own ? undefined : home });
    const common = this._common(), ent = common.tables.get("entity")!, e2 = ent.rowOf(a.guid);
    // 挂在定义上的行各抄一份（名字、槽、UV 槽、对称、平滑、参考、人的表；第三十七节第 4 条），程序管的那几张（definition、住在哪、入口、来历）不抄
    for (const h of hooked(common, d.value)) {
      if (NOT_COPIED.has(h.table)) continue;
      const t = common.tables.get(h.table)!;
      t.addRow(step, { ...rawCells(t, h.row), entity: e2 } as never);
    }
    common.tables.get("imports")!.addRow(step, { entity: e2, remote_guid: a.from, how: "append" } as never);
    // 部件：照 from 里的先后，每个一个新身份，挂着的行一起抄（引用栏按 GUID 换到新的那一块）
    const dst = this.file.doc.block(blockId("parts", own ? a.guid : home))!;
    const sEnt = src.tables.get("entity")!, sPart = src.tables.get("part")!;
    parts.forEach((pr, i) => {
      const pe = sPart.col("entity")[pr], of = sEnt.guid(sPart.col("of")[pr]);
      const np = this.file.addPart(step, a.guid, of, a.partGuids[i]);
      this._copyHooks(step, src, pe, dst, np.row);
    });
    return this._done(step, [a.guid, ...a.partGuids]);
  }

  deleteDefinition(step: Step, a: { readonly definition: string }): Outcome<Done> {
    const g = this._gate(); if (g) return g;
    const d = this._ownDefinition(a.definition); if (!d.ok) return d;
    const why = this._deletable(a.definition, d.value, false); if (why) return why;
    this.file.removeResource(step, a.definition);
    return this._done(step, []);
  }

  addPart(step: Step, a: { readonly guid: string; readonly in: string; readonly of: string; readonly placement?: Placement }): Outcome<Done> {
    const g = this._gate(); if (g) return g;
    const at = this._partsHost(a.in); if (!at.ok) return at;
    if (this._taken(a.guid) || at.value.tables.get("entity")!.rowOf(a.guid) >= 0) return no("guid-taken", `${a.guid} already has a row in this file`);
    const of = this._placeable(a.of); if (of) return of;
    const pv = this._placementProblem(a.placement); if (pv) return pv;
    const c = this._cycle(step, a.in, a.of); if (c) return c;
    const p = this.file.addPart(step, a.in, a.of, a.guid);
    if (a.placement) this._place(step, at.value, p.row, a.placement);
    this._edge(a.in);
    return this._done(step, [a.guid]);
  }

  setPart(step: Step, a: { readonly part: string; readonly set: PartPatch }): Outcome<Done> {
    const g = this._gate(); if (g) return g;
    const f = this._findPart(a.part); if (!f.ok) return f;
    const { block, row } = f.value, ent = block.tables.get("entity")!, part = block.tables.get("part")!;
    const pr = ent.referrersIn(row, "part", "entity")[0];
    const curIn = ent.guid(part.col("in")[pr]), curOf = ent.guid(part.col("of")[pr]);
    const newIn = a.set.in ?? curIn, newOf = a.set.of ?? curOf;
    if (a.set.of !== undefined) { const p = this._placeable(newOf); if (p) return p; }
    let dst = block;
    if (a.set.in !== undefined && newIn !== curIn) { const h = this._partsHost(newIn); if (!h.ok) return h; dst = h.value; }
    if (dst !== block) { const p = this._carryPart(block, row, dst); if (p) return no("contract", p); }
    const pv = this._placementProblem(a.set); if (pv) return pv;
    if (newIn !== curIn || newOf !== curOf) { this._unedge(); const c = this._cycle(step, newIn, newOf); if (c) return c; }
    let target = { block, row };
    if (dst !== block) {
      // 老家换了一块：连挂着的行搬过去，GUID 不变；旧块里的删掉，用不着了的占位一起删
      const keep = this._capture(block, row);
      this._deletePartRow(step, block, row);
      const np = this.file.addPart(step, newIn, newOf, a.part);
      this._restore(step, dst, np.row, keep);
      target = { block: dst, row: np.row };
    } else {
      if (newIn !== curIn) { const old = part.col("in")[pr]; part.set(step, "in", pr, this.file.refRow(step, block.id as BlockId, newIn)); this._dropPlaceholder(step, block, old); }
      if (newOf !== curOf) { const old = part.col("of")[pr]; part.set(step, "of", pr, this.file.refRow(step, block.id as BlockId, newOf)); this._dropPlaceholder(step, block, old); }
    }
    this._place(step, target.block, target.row, a.set);
    if (newIn !== curIn || newOf !== curOf) this._edge(newIn);
    return this._done(step, []);
  }

  deletePart(step: Step, a: { readonly part: string }): Outcome<Done> {
    const g = this._gate(); if (g) return g;
    const f = this._findPart(a.part); if (!f.ok) return f;
    this._deletePartRow(step, f.value.block, f.value.row);
    this._unedge();
    return this._done(step, []);
  }

  // ───────────── 组合的 ─────────────

  makeIndependent(step: Step, a: { readonly part: string; readonly guid: string; readonly partGuids: readonly string[] }): Outcome<Done> {
    const f = this._findPart(a.part); if (!f.ok) return f;
    const { block, row } = f.value, ent = block.tables.get("entity")!, part = block.tables.get("part")!;
    const of = ent.guid(part.col("of")[ent.referrersIn(row, "part", "entity")[0]]);
    const c = this.copyDefinition(step, { from: of, guid: a.guid, partGuids: a.partGuids });
    if (!c.ok) return c;
    const s = this.setPart(step, { part: a.part, set: { of: a.guid } });
    if (!s.ok) throw new Error(`makeIndependent: setPart refused after the copy was written (${s.refusal.message})`);
    return c;
  }

  replaceDefinition(step: Step, a: { readonly with: string } & ({ readonly parts: readonly string[] } | { readonly from: string })): Outcome<Done> {
    const g = this._gate(); if (g) return g;
    const p = this._placeable(a.with); if (p) return p;
    let parts: string[];
    if ("from" in a) {
      const u = this.usersOf(a.from);
      if (!u.complete) return no("not-loaded", `cannot tell who places ${a.from} yet (some blocks are not loaded)`);
      parts = u.parts.map((x) => x.guid);
    } else parts = [...a.parts];
    // 第二种记法：with 往下走得到的整个算一次；之后每个部件只问「它在的那个定义在不在里面」
    const reach = this._closure(a.with);
    if (!reach.ok) return reach;
    const found: { block: Block; row: number; inG: string }[] = [];
    for (const pg of parts) {
      const f = this._findPart(pg); if (!f.ok) return f;
      const ent = f.value.block.tables.get("entity")!, part = f.value.block.tables.get("part")!;
      const inG = ent.guid(part.col("in")[ent.referrersIn(f.value.row, "part", "entity")[0]]);
      if (inG === a.with || reach.value.has(inG)) return no("cycle", `placing ${a.with} in ${inG} would loop back`, [inG, a.with, inG]);
      found.push({ ...f.value, inG });
    }
    for (const x of found) {
      const ent = x.block.tables.get("entity")!, part = x.block.tables.get("part")!;
      const pr = ent.referrersIn(x.row, "part", "entity")[0], old = part.col("of")[pr];
      part.set(step, "of", pr, this.file.refRow(step, x.block.id as BlockId, a.with));
      this._dropPlaceholder(step, x.block, old);
    }
    this._unedge();
    return this._done(step, []);
  }

  moveInto(step: Step, a: { readonly parts: readonly string[]; readonly into: string; readonly placements?: readonly Placement[] }): Outcome<Done> {
    const g = this._gate(); if (g) return g;
    if (a.placements && a.placements.length !== a.parts.length) return no("wrong-kind", "placements must be one per part");
    const h = this._partsHost(a.into); if (!h.ok) return h;
    // 先全部查完再写：每个部件找得到；摆的那一样放进 into 不会绕回来（into 不变，第一种记法）
    for (const pg of a.parts) {
      const f = this._findPart(pg); if (!f.ok) return f;
      const ent = f.value.block.tables.get("entity")!, part = f.value.block.tables.get("part")!;
      const of = ent.guid(part.col("of")[ent.referrersIn(f.value.row, "part", "entity")[0]]);
      const c = this._cycle(step, a.into, of); if (c) return c;
    }
    for (const p of a.placements ?? []) { const pv = this._placementProblem(p); if (pv) return pv; }
    a.parts.forEach((pg, i) => {
      const r = this.setPart(step, { part: pg, set: { in: a.into, ...(a.placements ? a.placements[i] : {}) } });
      if (!r.ok) throw new Error(`moveInto: setPart refused after checking (${r.refusal.message})`);
    });
    return this._done(step, []);
  }

  purgeOrphans(step: Step, a: { readonly named: readonly string[] }): Outcome<Done> {
    const g = this._gate(); if (g) return g;
    const o = this.file.orphans();
    if (!o.complete) return no("not-loaded", "cannot tell which things are orphans yet (some blocks are not loaded or scanned)");
    const orphan = new Set(o.orphans.map((x) => x.guid));
    const named = new Set(a.named);
    // 点了名的：本来就是孤儿，或者只被点了名的用着（房子摆着门，先删房子再删门）。照依赖排：没被名单里剩下的用着的先删
    const usedBy = new Map<string, Set<string>>();
    for (const x of named) {
      // 孤儿也要问谁在用它：数据层的孤儿是传着算的（门被孤儿房子摆着也算孤儿），删的先后得照用的关系排
      const u = this._usersAsGuids(x);
      if (!u.ok) return u;
      const outside = [...u.value].filter((y) => !named.has(y));
      if (outside.length || (!orphan.has(x) && u.value.size === 0)) return no("in-use", `${x} is not an orphan (used by ${outside.length ? outside.join(", ") : "a scene, the shelf or something not named"})`, [x]);
      usedBy.set(x, u.value);
    }
    const order: string[] = [], done = new Set<string>();
    while (order.length < named.size) {
      const next = [...named].filter((x) => !done.has(x) && [...usedBy.get(x)!].every((y) => done.has(y)));
      if (!next.length) return no("in-use", "the named things use each other in a loop; they are not orphans", [...named].filter((x) => !done.has(x)));
      for (const x of next) { order.push(x); done.add(x); }
    }
    for (const x of order) {
      if (this.file.resolve(x) === "definition") { const why = this._deletable(x, this._common().tables.get("entity")!.rowOf(x), true); if (why) return why; }
    }
    for (const x of order) this.file.removeResource(step, x);
    this._unedge();
    return this._done(step, []);
  }

  /** 强制删：用它的地方变成断的引用，行一行不少；common 里它那一行还有人指着就留成占位。交回删之前的名单。 */
  forceDelete(step: Step, a: { readonly guid: string }): Outcome<Done & { readonly users: UsersInFile }> {
    const g = this._gate(); if (g) return g;
    const ent = this._common().tables.get("entity")!, e = ent.rowOf(a.guid);
    if (e < 0 || ent.col("absent")[e] !== 0) return no("unknown-guid", `${a.guid} does not live in this file`);
    const users = this.usersOf(a.guid);
    if (!users.complete) return no("not-loaded", `cannot tell who uses ${a.guid} yet (some blocks are not loaded or scanned)`);
    if (this.file.resolve(a.guid) === "definition") { const why = this._deletable(a.guid, e, true); if (why) return why; }
    else if (this._importHow(e) === "embed") return no("embedded", `${a.guid} is embedded; it is only replaced whole`);
    this.file.removeResource(step, a.guid, { force: true });
    this._unedge();
    return ok({ guids: [], users });
  }

  /** 指着 from 的引用（common 里的：槽行指着的材质、材质用的贴图、贴图的那套 UV……）改指 to。from 没人指着了、又是占位 = 删掉。 */
  retarget(step: Step, a: { readonly from: string; readonly to: string }): Outcome<Done> {
    const g = this._gate(); if (g) return g;
    const common = this._common(), ent = common.tables.get("entity")!;
    const fr = ent.rowOf(a.from), tr = ent.rowOf(a.to);
    if (fr < 0) return no("unknown-guid", `${a.from} is not in this file`);
    if (tr < 0 || ent.col("absent")[tr] !== 0) return no("unknown-guid", `${a.to} does not live in this file`);
    if (DEF_KINDS.has(this.file.resolve(a.from) ?? "") || DEF_KINDS.has(this.file.resolve(a.to) ?? "")) return no("wrong-kind", "definitions are replaced with replaceDefinition (parts place them)");
    const toKind = this.file.resolve(a.to) ?? "";
    const groups = ent.referrers(fr).filter((x) => x.column !== "entity");
    for (const x of groups) {
      const want = REF_TARGETS[`${x.table}.${x.column}`];
      if (want && !want.includes(toKind)) return no("wrong-kind", `${x.table}.${x.column} points at ${want.join(" or ")}, ${a.to} is ${toKind || "neither"}`);
    }
    for (const x of groups) { const t = common.tables.get(x.table)!; for (const r of x.rows) t.set(step, x.column, r, tr); }
    if (ent.col("absent")[fr] === 1 && ent.refCount(fr) === 0) ent.deleteRow(step, fr);
    return this._done(step, []);
  }

  // ───────────── 问法 ─────────────

  /** 这份文件里谁在用它：摆着它的部件（装着的块里）、指着它的资源和定义、在不在架上。 */
  usersOf(guid: string): UsersInFile {
    const u = this.file.usersOf(guid);
    const parts: { block: BlockId; guid: string }[] = [];
    let visited = 0;
    for (const id of u.users) {
      if (id === COMMON_BLOCK) continue;
      const b = this.file.doc.block(id);
      visited++;
      if (!b) continue;
      const ent = b.tables.get("entity")!, ph = ent.rowOf(guid);
      if (ph < 0) continue;
      const part = b.tables.get("part")!, pe = part.col("entity");
      for (const r of ent.referrersIn(ph, "part", "of")) parts.push({ block: id, guid: ent.guid(pe[r]) });
    }
    const common = this._common(), ent = common.tables.get("entity")!, e = ent.rowOf(guid);
    const resources = new Set<string>();
    let shelved = false;
    if (e >= 0) for (const x of ent.referrers(e)) {
      if (x.column === "entity") continue;
      if (x.table === "shelf_item") { shelved = true; continue; }
      const t = common.tables.get(x.table)!, te = t.columns.some((c) => c.name === "entity") ? t.col("entity") : null;
      for (const r of x.rows) if (te) resources.add(ent.guid(te[r]));
    }
    resources.delete(guid);
    return { complete: u.complete && parts.length >= 0 && u.users.every((id) => id === COMMON_BLOCK || !!this.file.doc.block(id)), parts, resources: [...resources].sort(), shelved, blocksVisited: visited + 1 };
  }
  /** copyDefinition / makeIndependent 要几个部件的 GUID（那个定义的部件那一块要装着；没装 = -1）。 */
  guidsNeeded(a: { readonly copy: string }): number {
    const home = this.file.homeOf(a.copy);
    const b = home === null ? null : this.file.doc.block(blockId("parts", home));
    return b ? this._partsIn(b, a.copy).length : -1;
  }

  // ───────────── 里面的 ─────────────

  private _gate(): Outcome<never> | null {
    return this.file.locked ? no("not-editable", "this file is locked (unlock it to change it)") : null;
  }
  private _done(step: Step, guids: readonly string[]): Outcome<Done> {
    this._memoStep = step; this._memoWrites = this.file.doc.writeCount;
    return ok({ guids });
  }
  private _common(): Block { return this.file.doc.block(COMMON_BLOCK)!; }
  /** 新 GUID 撞了：common 里有这一行（住着的、占位的）。部件那一块由调的人另查。别的块不扫（QA-3 不做反查）。 */
  private _taken(guid: string): boolean { return this._common().tables.get("entity")!.rowOf(guid) >= 0; }
  private _importHow(e: number): string | null {
    const common = this._common(), t = common.tables.get("imports")!, rs = common.tables.get("entity")!.referrersIn(e, "imports", "entity");
    return rs.length ? t.text("how", rs[0]) : null;
  }
  /** 这份文件自己的定义（住着的、不是嵌入的）：交回它在 common 的行。 */
  private _ownDefinition(guid: string): Outcome<number> {
    const ent = this._common().tables.get("entity")!, e = ent.rowOf(guid);
    if (e < 0) return no("unknown-guid", `${guid} is not in this file`);
    const k = this.file.resolve(guid);
    if (k === "alien:definition") return no(this._importHow(e) === "embed" ? "embedded" : "wrong-kind", `${guid} comes from another file; make it this file's own first (append)`);
    if (k !== "definition") return no("wrong-kind", `${guid} is ${k ?? "not something that lives here"}, not a definition`);
    return ok(e);
  }
  private _kindOf(e: number): "empty" | "mesh" | "brep" {
    const common = this._common(), r = common.tables.get("entity")!.referrersIn(e, "definition", "entity")[0];
    return common.tables.get("definition")!.text("kind", r) as "empty" | "mesh" | "brep";
  }
  /** 定义 def 的部件住的那一块（装着、不是嵌入的）。 */
  private _partsHost(def: string): Outcome<Block> {
    const d = this._ownDefinition(def); if (!d.ok) return d;
    const home = this.file.homeOf(def);
    if (home === null) return no("wrong-kind", `${def} has no block of parts`);
    const id = blockId("parts", home), b = this.file.doc.block(id);
    if (!b) return no(this.file.blocks().some((x) => x.id === id) ? "not-loaded" : "wrong-kind", `block ${id} is not loaded`, [id]);
    if (this.file.blocks().find((x) => x.id === id)?.port !== undefined) return no("embedded", `${def} is embedded; what is embedded is only replaced whole`);
    return ok(b);
  }
  /** 能摆的：自己的定义，或者外来的定义（链接、嵌入）。 */
  private _placeable(of: string): Outcome<never> | null {
    const k = this.file.resolve(of);
    if (k === null) return no("unknown-guid", `${of} does not live in this file`);
    return DEF_KINDS.has(k) ? null : no("wrong-kind", `${of} is ${k}, not a definition`);
  }
  private _placementProblem(p: Placement | undefined): Outcome<never> | null {
    if (!p) return null;
    const fin = (a: readonly number[] | undefined, n: number): boolean => !a || (a.length === n && a.every(Number.isFinite));
    if (p.position && !fin(p.position, 3)) return no("contract", "position must be three finite numbers (meters)");
    if (p.scale && !fin(p.scale, 3)) return no("contract", "scale must be three finite numbers");
    if (p.rotation && (!fin(p.rotation.axis, 3) || !Number.isFinite(p.rotation.angle))) return no("contract", "rotation must be an axis of three finite numbers and a finite angle (degrees)");
    if (p.layer) { const k = this.file.resolve(p.layer); if (k !== "layer") return no(k === null ? "unknown-guid" : "wrong-kind", `${p.layer} is not a layer of this file`); }
    return null;
  }
  /** 摆放写进部件那一块：position / rotation / scale / in_layer 一行，改、加或删；藏、锁 = 有没有那一行。 */
  private _place(step: Step, b: Block, row: number, p: Placement): void {
    const one = (name: string, value: RowValue | null | undefined): void => {
      if (value === undefined) return;
      const t = b.tables.get(name)!, rs = b.tables.get("entity")!.referrersIn(row, name, "entity");
      if (value === null) { for (const r of rs) t.deleteRow(step, r); return; }
      const cells = cellsOf(t, value, (g) => this.file.refRow(step, b.id as BlockId, g));
      if (rs.length) for (const [k, v] of Object.entries(cells)) t.set(step, k, rs[0], v as never);
      else t.addRow(step, { entity: row, ...cells } as never);
    };
    one("position", p.position === undefined ? undefined : p.position === null ? null : { xyz: [...p.position] });
    one("rotation", p.rotation === undefined ? undefined : p.rotation === null ? null : { axis: [...p.rotation.axis], angle: p.rotation.angle });
    one("scale", p.scale === undefined ? undefined : p.scale === null ? null : { xyz: [...p.scale] });
    if (p.layer !== undefined) {
      const t = b.tables.get("in_layer")!, rs = b.tables.get("entity")!.referrersIn(row, "in_layer", "entity");
      const old = rs.length ? t.col("layer")[rs[0]] : -1;
      one("in_layer", p.layer === null ? null : { layer: p.layer });
      if (old >= 0) this._dropPlaceholder(step, b, old);
    }
    for (const k of ["hidden", "locked"] as const) {
      if (p[k] === undefined) continue;
      const rs = b.tables.get("entity")!.referrersIn(row, k, "entity");
      if (p[k] && !rs.length) b.tables.get(k)!.addRow(step, { entity: row } as never);
      if (!p[k]) for (const r of rs) b.tables.get(k)!.deleteRow(step, r);
    }
  }
  /** 一块里定义 def 的部件（part.in 指着它的占位行的那几行；part 表的行号，从小到大）。 */
  private _partsIn(b: Block, def: string): readonly number[] {
    const ent = b.tables.get("entity")!, ph = ent.rowOf(def);
    return ph < 0 ? [] : ent.referrersIn(ph, "part", "in");
  }
  /** 部件住在哪一块：装着的存部件的块里找它那一行（住着的、带 part）。没装的块不扫：有没装的 = not-loaded。 */
  private _findPart(guid: string): Outcome<{ readonly block: Block; readonly row: number }> {
    let unloaded = false;
    for (const info of this.file.blocks()) {
      if (info.kind !== "parts") continue;
      const b = this.file.doc.block(info.id);
      if (!b) { unloaded = true; continue; }
      const ent = b.tables.get("entity")!, r = ent.rowOf(guid);
      if (r >= 0 && ent.col("absent")[r] === 0 && ent.referrersIn(r, "part", "entity").length) {
        if (info.port !== undefined) return no("embedded", `${guid} is inside something embedded; it is only replaced whole`);
        return ok({ block: b, row: r });
      }
    }
    return no(unloaded ? "not-loaded" : "unknown-guid", `${guid} is not a part ${unloaded ? "in the loaded blocks" : "of this file"}`);
  }
  /** 删一个部件：挂着的行、它那一行；in、of、层的占位没人指着了一起删。 */
  private _deletePartRow(step: Step, b: Block, row: number): void {
    const ent = b.tables.get("entity")!, part = b.tables.get("part")!;
    const pr = ent.referrersIn(row, "part", "entity")[0], inR = part.col("in")[pr], ofR = part.col("of")[pr];
    const lr = ent.referrersIn(row, "in_layer", "entity"), layerR = lr.length ? b.tables.get("in_layer")!.col("layer")[lr[0]] : -1;
    this.file.deleteEntity(step, b.id as BlockId, row);
    for (const r of [inR, ofR, layerR]) if (r >= 0) this._dropPlaceholder(step, b, r);
  }
  private _dropPlaceholder(step: Step, b: Block, r: number): void {
    const ent = b.tables.get("entity")!;
    if (ent.alive(r) && ent.col("absent")[r] === 1 && ent.refCount(r) === 0) ent.deleteRow(step, r);
  }
  /** 挂在部件上的行（不含 part）原样记下，引用栏记成 GUID。 */
  private _capture(b: Block, row: number): { readonly table: string; readonly cells: Record<string, unknown>; readonly refs: Record<string, string> }[] {
    const ent = b.tables.get("entity")!, out: { table: string; cells: Record<string, unknown>; refs: Record<string, string> }[] = [];
    for (const h of hooked(b, row)) {
      if (h.table === "part") continue;
      const t = b.tables.get(h.table)!, cells = rawCells(t, h.row), refs: Record<string, string> = {};
      for (const c of t.columns) if (c.ref !== undefined && c.name !== "entity" && c.name in cells) { refs[c.name] = ent.guid(cells[c.name] as number); delete cells[c.name]; }
      out.push({ table: h.table, cells, refs });
    }
    return out;
  }
  private _restore(step: Step, b: Block, row: number, rows: ReturnType<FileActions["_capture"]>): void {
    for (const x of rows) {
      const t = b.tables.get(x.table);
      if (!t) continue;   // 新的那一块没有这张人的表：这一刀不抄（施工记录「留给 user 看」第 2 条）
      const refs: Record<string, number> = {};
      for (const [k, g] of Object.entries(x.refs)) refs[k] = this.file.refRow(step, b.id as BlockId, g);
      const cells: Record<string, unknown> = {};
      for (const [k, v] of Object.entries({ ...x.cells, ...refs })) if (t.columns.some((c) => c.name === k)) cells[k] = v;
      t.addRow(step, { ...cells, entity: row } as never);
    }
  }
  private _copyHooks(step: Step, src: Block, row: number, dst: Block, newRow: number): void { this._restore(step, dst, newRow, this._capture(src, row)); }
  /** 部件挂着的行搬到 dst 抄得全吗（dst = null：新建的块，只有程序的表）。抄不全 = 那句话；全 = null。 */
  private _carryPart(src: Block, row: number, dst: Block | null): string | null {
    const ent = src.tables.get("entity")!;
    for (const h of hooked(src, row)) {
      if (h.table === "part") continue;
      const t = src.tables.get(h.table)!, d = dst ? dst.tables.get(h.table) : (PROGRAM_PART_TABLES.has(h.table) ? t : undefined);
      const p = d ? carryProblem(t, h.row, d) : `the person's table ${h.table} is not declared in the block it would move to`;
      if (p) return `part ${ent.guid(row)}: ${p}`;
    }
    return null;
  }
  /** 删得掉吗：嵌入的、住着别人的、有人用（不强制时）、名单不完整、老家那一块没装。 */
  private _deletable(guid: string, e: number, force: boolean): Outcome<never> | null {
    if (this._importHow(e) === "embed") return no("embedded", `${guid} is embedded; it is only replaced whole`);
    if (this.file.blocks().some((x) => x.id === blockId("embed", guid))) return no("embedded", `${guid} has things embedded from it`);
    const common = this._common(), le = common.tables.get("lives_in")!;
    const tenants = common.tables.get("entity")!.referrersIn(e, "lives_in", "block").map((r) => common.tables.get("entity")!.guid(le.col("entity")[r])).filter((g) => g !== guid);
    if (tenants.length) return no("in-use", `${guid} stores the parts of ${tenants.join(", ")}`, { tenants });
    const home = this.file.homeOf(guid);
    if (home !== null && home !== guid && !this.file.doc.block(blockId("parts", home))) return no("not-loaded", `block ${blockId("parts", home)} is not loaded`, [blockId("parts", home)]);
    if (force) return null;
    const u = this.file.usersOf(guid);
    if (!u.complete) return no("not-loaded", `cannot tell who uses ${guid} yet (some blocks are neither loaded nor scanned)`);
    if (u.users.some((x) => x !== COMMON_BLOCK)) return no("in-use", `${guid} is still used`, this.usersOf(guid));
    return null;
  }
  /** 谁用着它（GUID）：摆着它的部件所在的定义 + common 里指着它的那一行的主人。在架上、是场景 = 空集合以外另报（调的人看 size）。 */
  private _usersAsGuids(guid: string): Outcome<Set<string>> {
    const u = this.usersOf(guid);
    if (!u.complete) return no("not-loaded", `cannot tell who uses ${guid} yet`);
    if (u.shelved) return ok(new Set());
    const out = new Set<string>(u.resources);
    for (const p of u.parts) {
      const b = this.file.doc.block(p.block)!, ent = b.tables.get("entity")!, part = b.tables.get("part")!;
      out.add(ent.guid(part.col("in")[ent.referrersIn(ent.rowOf(p.guid), "part", "entity")[0]]));
    }
    return ok(out);
  }

  // ───────────── 摆进去会不会绕回来（提案 10.5）─────────────

  /** 定义 def 的孩子（它的部件摆的定义的 GUID）；外来的、没有部件的 = 叶子；部件那一块没装 = 那一块。 */
  private _children(def: string): string[] | { readonly unloaded: BlockId } {
    if (this.file.resolve(def) !== "definition") return [];
    const home = this.file.homeOf(def);
    if (home === null) return [];
    const id = blockId("parts", home), b = this.file.doc.block(id);
    if (!b) return { unloaded: id };
    const ent = b.tables.get("entity")!, part = b.tables.get("part")!, of = part.col("of");
    return this._partsIn(b, def).map((r) => ent.guid(of[r]));
  }
  /** 往 inDef 里加一个摆 of 的部件会不会绕回来。 */
  private _cycle(step: Step, inDef: string, of: string): Outcome<never> | null {
    if (of === inDef) return no("cycle", `${inDef} cannot place itself`, [inDef, inDef]);
    if (this._memoStep !== step || this._memoWrites !== this.file.doc.writeCount) { this._noReach.clear(); this._memoStep = step; this._memoWrites = this.file.doc.writeCount; }
    let known = this._noReach.get(inDef);
    if (!known) this._noReach.set(inDef, (known = new Set()));
    // 从 of 往下走，碰到「已经知道走不到 inDef」的不再往下；路记着，找到了交回那一圈
    const from = new Map<string, string | null>([[of, null]]), stack = [of], seen: string[] = [];
    while (stack.length) {
      const d = stack.pop()!;
      if (known.has(d)) continue;
      seen.push(d);
      const kids = this._children(d);
      if (!Array.isArray(kids)) return no("not-loaded", `block ${kids.unloaded} is not loaded; load it to tell whether this loops back`, [kids.unloaded]);
      for (const k of kids) {
        if (k === inDef) {
          const loop = [inDef];
          for (let x: string | null = d; x !== null; x = from.get(x) ?? null) loop.push(x);
          loop.reverse();
          return no("cycle", `placing ${of} in ${inDef} would loop back`, [inDef, ...loop]);
        }
        if (!from.has(k)) { from.set(k, d); stack.push(k); }
      }
    }
    for (const d of seen) known.add(d);
    return null;
  }
  /** 加了从 inDef 出发的边：别的目标的「走不到」不再对（走不到 inDef 的照旧对）。 */
  private _edge(inDef: string): void {
    for (const k of [...this._noReach.keys()]) if (k !== inDef) this._noReach.delete(k);
    this._memoWrites = this.file.doc.writeCount;
  }
  /** 删了边：只会更走不到，记的都还对。 */
  private _unedge(): void { this._memoWrites = this.file.doc.writeCount; }
  /** def 往下走得到的全部定义（不含它自己，除非绕回来）。 */
  private _closure(def: string): Outcome<Set<string>> {
    const out = new Set<string>(), stack = [def];
    while (stack.length) {
      const d = stack.pop()!;
      const kids = this._children(d);
      if (!Array.isArray(kids)) return no("not-loaded", `block ${kids.unloaded} is not loaded`, [kids.unloaded]);
      for (const k of kids) if (!out.has(k)) { out.add(k); stack.push(k); }
    }
    return ok(out);
  }
  /** 引用栏要的 GUID：这份文件 common 里有它的行（住着的、占位的）就给行号，没有 = 抛（查的那一遍用，不写）。 */
  private _refRowCheck(common: Block, guid: string): number {
    const r = common.tables.get("entity")!.rowOf(guid);
    if (r < 0) throw new Error(`${guid} is not in this file`);
    return r;
  }
}

/** 一行抄到 dst 那张同名表里会不会丢东西：字节栏有值（这一层不读字节）、dst 没有这一栏或栏的类型 / 宽度不一样。 */
function carryProblem(t: Table, r: number, dst: Table): string | null {
  for (const c of t.columns) {
    if (c.name === "entity" || (c.optional && t.has(c.name)[r] !== 1)) continue;
    if (c.type === "bytes") return `${t.name}.${c.name} holds bytes; copying it is not done at this layer yet`;
    const d = dst.columns.find((x) => x.name === c.name);
    if (!d || d.type !== c.type || (d.width ?? 1) !== (c.width ?? 1) || (d.ref ?? null) !== (c.ref ?? null)) return `${t.name}.${c.name} is not declared the same way in the block it would go to`;
  }
  return null;
}
/** 新建的部件块里一定有的表（程序的）：人的表要另声明。 */
const PROGRAM_PART_TABLES = new Set(BLOCK_TABLES.map((t) => t.name));
/** 定义上程序管的表：抄一份定义时不抄（它们由 addDefinition 写、或者说的是这一份自己的事）。 */
const NOT_COPIED = new Set(["definition", "part_block", "lives_in", "scene", "imports", "shelf_item", "embed_block", "external_file"]);
/** setDefinitionProperty 许写的表：不是摆放、不是往里传的、不是资源表本身、不是程序管的那几张。 */
function ALLOWED_ON_DEFINITION(table: string): boolean {
  return !["part", "position", "rotation", "scale", "in_layer", "hidden", "locked", "definition", "part_block", "lives_in", "material", "layer", "texture", "uv_set", "imports", "external_file", "embed_block", "shelf_folder", "shelf_item", "entity"].includes(table);
}
export type { Table };
