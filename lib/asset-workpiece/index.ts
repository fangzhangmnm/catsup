// lib/asset-workpiece/index.ts —— 三维的工件（大刀第四刀第 5 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）；edited 同日（大刀第五刀第 2 节：表的说明、busy；
//   大刀第七刀第 1 节：读写 JSON 的面换成 find + 放 / 插 / 删三种动作，setProperty / setIn 拿掉；大刀第八刀〔2026-11-23〕：引用关系表坏了、rebuildRefs）。只 import lib/undo/index.ts 和这个目录里的文件。
// 一份工件里有很多样东西：一样 = GUID + 类型 + 一份 JSON，可以带几张表（按图元种类分），可以带一个 blob。
// 存法（统筹定的）：四个撤销库的组件，构造时一次挂好 —— assets（JSON，内容）/ tables（稠密数组，表名 <GUID>/<种类>）/
//   blobs（GUID → 至多一个 blob）/ table-notes（JSON，内容：GUID → 「字符串 → 字符串」，表的说明，
//   原样、不拆、不解；大刀第五刀第 2 节）。四个名字和表名怎么拼只在这个文件里，不往外交。
// 「变了什么」（第九刀，2026-11-23）：底盘按组件报的清单，这一层翻译一次（translate），往上只交按「一样东西」排好的 AssetChanges——
//   订阅的人、规矩、换戳都拿它；「哪些东西改过、要换戳」只在翻译里分一处（每样东西的 stamped）。
// 第八刀第 3、4 节（2026-11-23）：不按东西分的那一份拿掉了（要不换戳的地方写进东西自己的 JSON、登记在 unstamped 里）；
//   类型只是名字的清单，哪种类型能带什么这一层不管；几张表的组件改叫 tables。
// 核心的工件、那一步不对外：这个类和四个面上都摸不到（自己的字段用 #）。
// 戳（_etag / _timestamp）：落定时经核心的 beforeSeal 补写进同一步，一步铸一对；规矩：经核心的 commitGate，落定之前查。
// 一样东西有哪几张表：不扫全部的表名，记一份「用过的种类」（只增不减，永远是超集），挨个问 <GUID>/<种类> 在不在 ——
//   只随种类的个数涨，不随东西的个数涨；表只经这里的写和 load 进来，撤销、重做、回到记号带回来的也是用过的种类。
// 引用关系表（大刀第八刀第 5 节）：assets 的 onWrite 喂它；它自己抛了 = 账坏了，JSON 组件接住、记在 fault 上，写照样成。
//   坏着时：读引用关系（refs.from / to、不给 within 的 repoint）抛 RefsBrokenError；落定照常（账是从模型算出来的，它坏了模型没坏；第八刀之后的小修第五处）；
//   撤销、重做、取消、回到记号照样做完。rebuildRefs() 照现在的树从头数一遍、清掉那个错；它自己数到一半抛了 = 这一层记成坏的（refsFault），
//   查账两处都看（JSON 组件的 fault、这一层的 refsFault），数成了两处都清（第八刀之后的小修第三处）。
// 不算改过的地方（大刀第八刀第 3 节）：构造时按类型给一张清单（unstamped）。一下写算不算改过只有一个判法（unstampedWrite / unstampedTouch
//   两头同一个前缀比法）：只动了不算改过的地方 = 不换戳；门（gate）不让时，不算改过的写照样能写，算改过的抛 RefusedError；
//   撤销、重做那一条落定时记了「改过没有」（核心的 note），门不让时只拦改过的那一条。edited 2026-11-23 by Claude Opus 5.5
// 落定（第八刀之后的小修第一处）：落定之前的门依次查 这一步有算改过的、门又不让（抛 RefusedError("seal")）→ 规矩；
//   「改没改过」只分一次，门里分完记在手上，补写戳的口认交来的是不是同一份清单、是就接着用；补写的口只写戳、交回 note，不拦。
//   零个目标的放、删（ids 空、没给 by）什么都不写 = 一律不算改过（第四处）。edited 2026-11-23 by Claude Opus 5.5（第八刀之后的小修）

import { Arrays, Blobs, Gestures, JsonStore, RefusedError, Workpiece } from "../undo/index.ts";
import type { ArraysChanges, ArraysWriteSite, ArrayTable, BlobsChanges, BlobsWriteSite, Changes, ColumnInit, CommandTable, History, Json, JsonChanges, JsonDiffVisit, JsonId, JsonPath, JsonStep, JsonTouched, JsonWriteSite, TableChanges, WorkpieceBlob, WritePass } from "../undo/index.ts";
import { RefGraph, RESERVED, rewriteDoc, refChangesOf, type RefCount, type RefChange } from "./refs.ts";

export type { RefCount, RefChange } from "./refs.ts";
export { eachRefIn } from "./refs.ts";
export type { JsonId, JsonPath, JsonStep, JsonTouched, TableChanges } from "../undo/index.ts";
export type Guid = string;
export interface Sources { mintEtag(): string; now(): string }
const STORES = Object.freeze({ assets: "assets", tables: "tables", blobs: "blobs", tableNotes: "table-notes" } as const);

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isGuid = (g: unknown): g is Guid => typeof g === "string" && GUID_RE.test(g);
const isKind = (k: unknown): k is string => typeof k === "string" && k.length > 0 && !k.includes("/");
function needGuid(g: unknown, what: string): asserts g is Guid { if (!isGuid(g)) throw new Error(`${what}: ${JSON.stringify(g)} is not a lowercase 8-4-4-4-12 GUID`); }
function needKind(k: unknown, what: string): asserts k is string { if (!isKind(k)) throw new Error(`${what}: kind ${JSON.stringify(k)} is not a non-empty string without "/"`); }

function parseTableName(name: string): { readonly guid: Guid; readonly kind: string } | null {
  if (typeof name !== "string") return null;
  const i = name.indexOf("/");
  if (i < 0) return null;
  const guid = name.slice(0, i), kind = name.slice(i + 1);
  return isGuid(guid) && isKind(kind) ? Object.freeze({ guid, kind }) : null;
}

export interface AssetDoc { readonly _type: string; readonly _etag: string | null; readonly _timestamp: string | null; readonly [property: string]: Json }
export interface RefsView {
  /** 它指着谁（照 GUID 排）。 */ from(guid: Guid): readonly RefCount[];
  /** 谁指着它（照 GUID 排）。 */ to(guid: Guid): readonly RefCount[];
}
/** 读的面：谁都能拿。 */
export interface AssetReader {
  has(guid: Guid): boolean;
  guids(): IterableIterator<Guid>;
  doc(guid: Guid): AssetDoc | undefined;
  /** 照地址读：path 从这样东西的 JSON 的根起；空的路 = 整份（同 doc）。走不通（含这样东西不在）= undefined。 */
  find(guid: Guid, path: JsonPath): Json | undefined;
  kinds(guid: Guid): readonly string[];
  table(guid: Guid, kind: string): ArrayTable | undefined;
  blob(guid: Guid): WorkpieceBlob | undefined;
  /** 这样东西的表的说明；没有 = undefined。冻住的。 */
  tableNotes(guid: Guid): Readonly<Record<string, string>> | undefined;
  readonly refs: RefsView;
}
/** 写的面：命令拿到的 w，和直接写的手势用的。每个写都要通行证。上面没有核心的工件、那一步、历史、手势。 */
export interface AssetWriter extends AssetReader {
  add(pass: WritePass, guid: Guid, type: string, properties?: Readonly<Record<string, Json>>): void;
  remove(pass: WritePass, guid: Guid): void;
  /** 放、插、删：意思照 JSON 组件的同名口，at 从这样东西的 JSON 的根起（空的路 = 它最上面那个字典）。
   *  这样东西不在 = 抛。头三个保留的键（_type、_etag、_timestamp）不许经这三个口写。 */
  put(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], values: readonly Json[], opts?: { readonly by?: string; readonly sub?: JsonPath }): void;
  insert(pass: WritePass, guid: Guid, at: JsonPath, items: readonly Json[], opts: { readonly by: string; readonly before?: JsonId }): void;
  delete(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], opts?: { readonly by?: string; readonly sub?: JsonPath }): void;
  addTable(pass: WritePass, guid: Guid, kind: string, rows: number, columns: readonly ColumnInit[]): ArrayTable;
  removeTable(pass: WritePass, guid: Guid, kind: string): void;
  setBlob(pass: WritePass, guid: Guid, blob: WorkpieceBlob | undefined): void;
  /** 写一条说明；value 给 undefined = 拿掉这一条（拿掉最后一条 = 这样东西没有说明了）。 */
  setTableNote(pass: WritePass, guid: Guid, key: string, value: string | undefined): void;
  copy(pass: WritePass, from: Guid, to: Guid): void;
  repoint(pass: WritePass, map: ReadonlyMap<Guid, Guid>, within?: Iterable<Guid>): number;
}

/** 一样东西在这一段里变了什么（第九刀）。可以多报，不许漏。 */
export interface AssetChange {
  /** 它那份 JSON 写过的地方，地址从这份 JSON 的根起（样子同 JsonTouched）。
   *  整份放进来、整份拿掉、整份换 = 里面有一条 at 是空的、children 是 null。
   *  头三个保留的键（_type、_etag、_timestamp）上的写不列在这里。没写过 = 空的。 */
  readonly json: readonly JsonTouched[];
  /** 它的表：种类 → 那张表变了什么（样子同 TableChanges）。这一段里加的、拿掉的表不在这里，在下面两栏。 */
  readonly tables: ReadonlyMap<string, TableChanges>;
  readonly tablesAdded: readonly string[];
  readonly tablesRemoved: readonly string[];
  /** 它的表的说明变没变。 */
  readonly notes: boolean;
  /** 它带的 blob：没动 = null；整个换了（放上、拿掉、换成另一个）= replaced 是 true、areas 是空的；
   *  还是同一个、里面改了 = replaced 是 false、areas 是改了的那几块。 */
  readonly blob: { readonly replaced: boolean; readonly areas: readonly string[] } | null;
  /** 这一段里它有没有算改过的地方（只动了不算改过的地方 = false）。 */
  readonly stamped: boolean;
  /** 这一段里它的引用加了哪些、减了哪些（大刀第十四刀第 1.3 节）。同一处同一个指向一加一减抵掉的不在里面。先后不作数。 */
  readonly refs: readonly RefChange[];
}
/** 这一段里变了的东西（第九刀）。一样东西现在在不在，自己问 reader.has()。冻住的；assets 照 GUID 排，每样东西的 tables 照种类排。 */
export interface AssetChanges {
  readonly why: "commit" | "cancel" | "undo" | "redo" | "frame" | "step" | "unflushed";
  readonly assets: ReadonlyMap<Guid, AssetChange>;
}

export interface RuleProblem { readonly rule: string; readonly guid: Guid | null; readonly detail: string }
export interface Rule {
  readonly name: string;
  /** reader = 现在的样子（一步开着时含这一步写的）。changes = 这一步开头到现在变了什么（why 是 "step"）；null = 从头查全部。 */
  check(reader: AssetReader, changes: AssetChanges | null): readonly RuleProblem[];
}
/** 引用关系表的账坏了（收通知的它自己抛过；第八刀第 5 节）：不交可能错的数（落定照常）。cause = 它抛的第一个。rebuildRefs() 之后好。 */
export class RefsBrokenError extends Error {
  constructor(cause: unknown) { super("the reference table is broken (it threw while being told about a write); call rebuildRefs() first", { cause }); this.name = "RefsBrokenError"; }
}
export class RuleRefusedError extends Error {
  readonly problems: readonly RuleProblem[];
  constructor(problems: readonly RuleProblem[]) {
    super(`refused by rules: ${problems.map((p) => `${p.rule}${p.guid ? ` (${p.guid})` : ""}: ${p.detail}`).join("; ")}`);
    this.name = "RuleRefusedError";
    this.problems = Object.freeze(problems.slice());
  }
}

/** 一种类型里不算改过的地方：只动了它们不换戳；门不让时它们照样能写。 */
export interface UnstampedSpec {
  /** 表里的列："<种类>.<列名>"。 */
  readonly columns?: readonly string[];
  /** JSON 里的地方：从这样东西的 JSON 的根起的一条路。一步 = 字典的键，或者 { by } = 对着 by 的清单里的每一项。至少一步；第一步不许是头三个保留的键。 */
  readonly paths?: readonly (readonly (string | { readonly by: string })[])[];
  /** 它带的 blob 里面的哪几块。 */
  readonly areas?: readonly string[];
}

export interface AssetWorkpieceOptions {
  readonly sources: Sources;
  /** 类型的名字（第八刀第 1 节：只是名字的清单；哪种类型能带什么，这一层不管）。 */
  readonly types: readonly string[];
  /** 按类型：不算改过的地方。没给 = 每一处都算改过。类型没登记、样子不对 = 构造时抛。 */
  readonly unstamped?: Readonly<Record<string, UnstampedSpec>>;
  readonly commands: CommandTable<AssetWriter>;
  readonly rules?: readonly Rule[];
  readonly quotaBytes?: number;
  readonly devChecks?: boolean;
}

/** 五个组件和几份账，只在这个文件里传。 */
interface Inner {
  readonly wp: Workpiece;
  readonly assets: JsonStore; readonly tables: Arrays; readonly blobs: Blobs; readonly notes: JsonStore;
  readonly types: ReadonlySet<string>;
  /** 类型 → 不算改过的地方（查的那一份）。 */
  readonly unstamped: ReadonlyMap<string, Unstamped>;
  readonly refs: RefGraph;
  /** rebuildRefs() 数到一半抛了 = 记在这里（JSON 组件的 fault 只记收通知时抛的）；数成了清掉。 */
  refsFault: { readonly error: unknown } | null;
  /** 用过的种类（只增不减）。 */
  readonly kinds: Set<string>;
}

/** 一条路上的一步：键，或者「对着 by 的清单里的一项」（is 没给 = 这张清单里的某一项，身份用不上）。 */
type PStep = string | { readonly by: string };
interface Unstamped { readonly columns: ReadonlySet<string>; readonly paths: readonly (readonly PStep[])[]; readonly areas: ReadonlySet<string> }
const NO_IS: unique symbol = Symbol("no is");

/** 构造时查样子、冻住：交回对外读的那一份和查的那一份。 */
function makeUnstamped(raw: unknown, types: ReadonlySet<string>): { pub: Readonly<Record<string, UnstampedSpec>>; map: Map<string, Unstamped> } {
  const pub: Record<string, UnstampedSpec> = {}, map = new Map<string, Unstamped>();
  if (raw === undefined) return { pub: Object.freeze(pub), map };
  const bad: (m: string) => never = (m) => { throw new Error(`AssetWorkpiece: unstamped: ${m}`); };
  if (!isPlainObject(raw)) bad("a plain object of type → { columns?, paths?, areas? }");
  for (const t of Object.keys(raw as object)) {
    if (!types.has(t)) bad(`type ${JSON.stringify(t)} is not registered`);
    const sp: unknown = (raw as Record<string, unknown>)[t];
    if (!isPlainObject(sp)) bad(`${t}: a plain object of { columns?, paths?, areas? }`);
    for (const k of Object.keys(sp)) if (k !== "columns" && k !== "paths" && k !== "areas") bad(`${t}: ${JSON.stringify(k)} is not one of columns, paths, areas`);
    const strs = (k: string, ok: (x: string) => boolean, say: string): string[] | undefined => {
      const v = sp[k];
      if (v === undefined) return undefined;
      if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || !ok(x))) bad(`${t}: ${k} is a list of ${say}`);
      return (v as string[]).slice();
    };
    const columns = strs("columns", (x) => { const i = x.indexOf("."); return i > 0 && i < x.length - 1 && !x.slice(0, i).includes("/"); }, `"<kind>.<column>" strings`);
    const areas = strs("areas", (x) => x.length > 0, "non-empty strings");
    let paths: PStep[][] | undefined;
    if (sp.paths !== undefined) {
      if (!Array.isArray(sp.paths)) bad(`${t}: paths is a list of paths`);
      paths = (sp.paths as unknown[]).map((p, i) => {
        if (!Array.isArray(p) || !p.length) bad(`${t}: paths[${i}] is a non-empty list of steps`);
        return (p as unknown[]).map((st, j): PStep => {
          if (typeof st === "string") { if (j === 0 && RESERVED.has(st)) bad(`${t}: paths[${i}] starts with ${st} (reserved)`); return st; }
          if (!isPlainObject(st) || Object.keys(st).length !== 1 || typeof st.by !== "string") bad(`${t}: paths[${i}][${j}] is a key or { by }`);
          return Object.freeze({ by: (st as { by: string }).by });
        });
      });
    }
    const one: Record<string, unknown> = {};
    if (columns) one.columns = Object.freeze(columns);
    if (paths) one.paths = Object.freeze(paths.map((p) => Object.freeze(p)));
    if (areas) one.areas = Object.freeze(areas);
    pub[t] = Object.freeze(one) as UnstampedSpec;
    map.set(t, { columns: new Set(columns ?? []), paths: (paths ?? []) as readonly (readonly PStep[])[], areas: new Set(areas ?? []) });
  }
  return { pub: Object.freeze(pub), map };
}
/** 这样东西的类型的清单；这样东西不在、类型没清单 = undefined（= 每一处都算改过）。 */
function unstampedOf(inner: Inner, guid: unknown): Unstamped | undefined {
  if (typeof guid !== "string") return undefined;
  const d = inner.assets.get(guid) as AssetDoc | undefined;
  return d ? inner.unstamped.get(d._type) : undefined;
}
/** 完整的地址 = base ++ [mid] ++ sub（mid：键，或者 { by, is }；is 是 NO_IS = 这张清单里的某一项）。有一条清单里的路是它的前缀 = true。 */
function underPath(paths: readonly (readonly PStep[])[], base: readonly JsonStep[], mid: JsonId | { readonly by: string; readonly is: JsonId | typeof NO_IS }, sub: readonly JsonStep[]): boolean {
  const n = base.length + 1 + sub.length;
  next: for (const p of paths) {
    if (p.length > n) continue;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = i < base.length ? base[i] : i === base.length ? mid : sub[i - base.length - 1];
      if (typeof a === "string") { if (a !== b) continue next; }
      else if (typeof b !== "object" || b === null || b.by !== a.by) continue next;
    }
    return true;
  }
  return false;
}
/** 写之前：这一下写算不算改过（不算 = true）。组件交来的 where 照它自己的样子读。 */
function unstampedWrite(inner: Inner, store: string, where: unknown): boolean {
  // 零个目标的放、删（ids 空、没给 by）什么都不写：一律不算改过，排在别的判断前面；两份 JSON 都一样（insert 总带 by，不在此列）
  if (store === STORES.assets || store === STORES.tableNotes) { const w = where as JsonWriteSite; if (!w.ids.length && w.by === undefined) return true; }
  if (store === STORES.tables) {
    const w = where as ArraysWriteSite;
    if (w.column === null) return false;
    const t = parseTableName(w.table), u = t ? unstampedOf(inner, t.guid) : undefined;
    return u !== undefined && u.columns.has(`${t!.kind}.${w.column}`);
  }
  if (store === STORES.assets) {
    const w = where as JsonWriteSite;
    if (!w.at.length) return false;
    const u = unstampedOf(inner, w.at[0]);
    if (!u || !u.paths.length) return false;
    const base = w.at.slice(1);
    if (!w.ids.length) return underPath(u.paths, base, { by: w.by!, is: NO_IS }, w.sub);
    for (const id of w.ids) if (!underPath(u.paths, base, w.by === undefined ? id : { by: w.by, is: id }, w.sub)) return false;
    return true;
  }
  if (store === STORES.blobs) {
    const w = where as BlobsWriteSite;
    if (w.area === null) return false;
    const u = unstampedOf(inner, w.key);
    return u !== undefined && u.areas.has(w.area);
  }
  return false;
}
/** 落定时：JSON 里这样东西「写过哪几处」有没有一处算改过（没有 = true）。和写之前同一个比法；children 是 null 的只从 at 空的写来（同写之前：算）。 */
function unstampedTouch(u: Unstamped | undefined, touched: readonly JsonTouched[]): boolean {
  if (!u || !u.paths.length || !touched.length) return false;
  for (const t of touched) {
    const c = t.children;
    if (c === null) return false;
    for (const id of c.ids) if (!underPath(u.paths, t.at, c.by === null ? id : { by: c.by, is: id }, c.sub)) return false;
  }
  return true;
}

/** 引用关系表的账坏着 = 抛 RefsBrokenError（读引用关系、不给 within 的 repoint 先查它；落定不查）。 */
function needRefs(inner: Inner): RefGraph {
  const f = inner.assets.fault ?? inner.refsFault;
  if (f) throw new RefsBrokenError(f.error);
  return inner.refs;
}
class Refs implements RefsView {
  readonly #in: Inner;
  constructor(inner: Inner) { this.#in = inner; }
  from(guid: Guid): readonly RefCount[] { return needRefs(this.#in).from(guid); }
  to(guid: Guid): readonly RefCount[] { return needRefs(this.#in).to(guid); }
}

class Reader implements AssetReader {
  readonly #in: Inner;
  readonly refs: RefsView;
  constructor(inner: Inner) { this.#in = inner; this.refs = Object.freeze(new Refs(inner)); }
  has(guid: Guid): boolean { return this.#in.assets.has(guid); }
  guids(): IterableIterator<Guid> { return this.#in.assets.keys(); }
  doc(guid: Guid): AssetDoc | undefined { return this.#in.assets.get(guid) as AssetDoc | undefined; }
  find(guid: Guid, path: JsonPath): Json | undefined {
    if (!Array.isArray(path)) throw new Error(`find ${String(guid)}: a path is an array of steps`);
    if (!this.#in.assets.has(guid)) return undefined;
    return path.length ? this.#in.assets.find([guid, ...path]) : this.#in.assets.get(guid);
  }
  kinds(guid: Guid): readonly string[] {
    const g = this.#in.tables, out: string[] = [];
    if (isGuid(guid)) for (const k of this.#in.kinds) if (g.table(`${guid}/${k}`)) out.push(k);
    return Object.freeze(out.sort());
  }
  table(guid: Guid, kind: string): ArrayTable | undefined { return isGuid(guid) && isKind(kind) ? this.#in.tables.table(`${guid}/${kind}`) : undefined; }
  blob(guid: Guid): WorkpieceBlob | undefined { return this.#in.blobs.get(guid); }
  tableNotes(guid: Guid): Readonly<Record<string, string>> | undefined { return this.#in.notes.get(guid) as Readonly<Record<string, string>> | undefined; }
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
};
const def = (o: Record<string, unknown>, k: string, v: unknown) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });

class Writer extends Reader implements AssetWriter {
  readonly #in: Inner;
  constructor(inner: Inner) { super(inner); this.#in = inner; }

  #need(guid: Guid, what: string): AssetDoc {
    needGuid(guid, what);
    const d = this.#in.assets.get(guid) as AssetDoc | undefined;
    if (!d) throw new Error(`${what}: no asset ${guid}`);
    return d;
  }
  #propName(name: unknown, what: string): asserts name is string {
    if (typeof name !== "string") throw new Error(`${what}: a property name is a string, got ${JSON.stringify(name)}`);
    if (RESERVED.has(name)) throw new Error(`${what}: ${name} is reserved (only the asset workpiece writes it)`);
  }
  /** 三种动作的地址：这样东西得在；头三个保留的键不许碰（at 空 = ids 里不许有；at 不空 = 第一步不许是）。交回 JSON 组件那边的 at。 */
  #at(guid: Guid, at: JsonPath, ids: readonly JsonId[] | null, what: string): JsonPath {
    this.#need(guid, what);
    if (!Array.isArray(at)) throw new Error(`${what}: at is an array of steps`);
    if (at.length) { if (typeof at[0] === "string" && RESERVED.has(at[0])) throw new Error(`${what}: ${at[0]} is reserved (only the asset workpiece writes it)`); }
    else if (ids && Array.isArray(ids)) for (const id of ids) if (typeof id === "string" && RESERVED.has(id)) throw new Error(`${what}: ${id} is reserved (only the asset workpiece writes it)`);
    return [guid, ...at];
  }

  add(pass: WritePass, guid: Guid, type: string, properties?: Readonly<Record<string, Json>>): void {
    const what = `add ${String(guid)}`;
    needGuid(guid, what);
    if (this.#in.assets.has(guid)) throw new Error(`${what}: already there`);
    if (typeof type !== "string" || !this.#in.types.has(type)) throw new Error(`${what}: type ${JSON.stringify(type)} is not registered`);
    if (properties !== undefined && !isPlainObject(properties)) throw new Error(`${what}: properties is a plain object`);
    const doc: Record<string, unknown> = { _type: type, _etag: null, _timestamp: null };
    if (properties) for (const k of Object.keys(properties)) { this.#propName(k, what); def(doc, k, properties[k]); }
    this.#in.assets.put(pass, [], [guid], [doc as Json]);
  }
  remove(pass: WritePass, guid: Guid): void {
    const what = `remove ${String(guid)}`;
    this.#need(guid, what);
    // 先写 JSON（门、通行证不对 = 这一下就抛、什么都没动），再拿掉表和 blob
    this.#in.assets.delete(pass, [], [guid]);
    for (const k of this.kinds(guid)) this.#in.tables.removeTable(pass, `${guid}/${k}`);
    if (this.#in.blobs.has(guid)) this.#in.blobs.set(pass, guid, undefined);
    if (this.#in.notes.has(guid)) this.#in.notes.delete(pass, [], [guid]);
  }
  put(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], values: readonly Json[], opts?: { readonly by?: string; readonly sub?: JsonPath }): void {
    this.#in.assets.put(pass, this.#at(guid, at, ids, `put ${String(guid)}`), ids, values, opts);
  }
  insert(pass: WritePass, guid: Guid, at: JsonPath, items: readonly Json[], opts: { readonly by: string; readonly before?: JsonId }): void {
    this.#in.assets.insert(pass, this.#at(guid, at, null, `insert ${String(guid)}`), items, opts);
  }
  delete(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], opts?: { readonly by?: string; readonly sub?: JsonPath }): void {
    this.#in.assets.delete(pass, this.#at(guid, at, ids, `delete ${String(guid)}`), ids, opts);
  }
  addTable(pass: WritePass, guid: Guid, kind: string, rows: number, columns: readonly ColumnInit[]): ArrayTable {
    const what = `addTable ${String(guid)}`;
    this.#need(guid, what); needKind(kind, what);
    const name = `${guid}/${kind}`;
    if (this.#in.tables.table(name)) throw new Error(`${what}: kind ${kind} is already there`);
    this.#in.tables.addTable(pass, name, rows, columns);
    this.#in.kinds.add(kind);
    return this.#in.tables.table(name)!;
  }
  removeTable(pass: WritePass, guid: Guid, kind: string): void {
    const what = `removeTable ${String(guid)}`;
    this.#need(guid, what); needKind(kind, what);
    const name = `${guid}/${kind}`;
    if (!this.#in.tables.table(name)) throw new Error(`${what}: no kind ${kind}`);
    this.#in.tables.removeTable(pass, name);
  }
  setBlob(pass: WritePass, guid: Guid, blob: WorkpieceBlob | undefined): void {
    const what = `setBlob ${String(guid)}`;
    this.#need(guid, what);
    this.#in.blobs.set(pass, guid, blob);
  }
  setTableNote(pass: WritePass, guid: Guid, key: string, value: string | undefined): void {
    const what = `setTableNote ${String(guid)}`;
    this.#need(guid, what);
    if (typeof key !== "string" || !key) throw new Error(`${what}: a note key is a non-empty string, got ${JSON.stringify(key)}`);
    if (value !== undefined && typeof value !== "string") throw new Error(`${what}: a note value is a string or undefined, got ${JSON.stringify(value)}`);
    const notes = this.#in.notes, cur = notes.get(guid) as Readonly<Record<string, string>> | undefined;
    const there = cur !== undefined && Object.prototype.hasOwnProperty.call(cur, key);
    if (value !== undefined) {
      if (cur === undefined) notes.put(pass, [], [guid], [{ [key]: value }]);
      else notes.put(pass, [guid], [key], [value]);
    } else if (!there) notes.delete(pass, [], []);   // 本来就没有：不动，照样过门和通行证
    else if (Object.keys(cur!).length === 1) notes.delete(pass, [], [guid]);   // 拿掉最后一条 = 这样东西没有说明了
    else notes.delete(pass, [guid], [key]);
  }
  copy(pass: WritePass, from: Guid, to: Guid): void {
    const what = `copy ${String(from)} → ${String(to)}`;
    const d = this.#need(from, what);
    needGuid(to, what);
    if (this.#in.assets.has(to)) throw new Error(`${what}: ${to} is already there`);
    const doc: Record<string, unknown> = { _type: d._type, _etag: null, _timestamp: null };
    for (const k of Object.keys(d)) if (!RESERVED.has(k)) def(doc, k, d[k]);
    // 表先在外面拼好（不写），拼的时候抛 = 什么都没动
    const tables: { name: string; rows: number; cols: ColumnInit[]; dead: number[] }[] = [];
    for (const kind of this.kinds(from)) {
      const t = this.#in.tables.table(`${from}/${kind}`)!, end = t.end, dead: number[] = [];
      for (let r = 0; r < end; r++) if (!t.alive(r)) dead.push(r);
      const cols: ColumnInit[] = [];
      for (const spec of t.columns()) {
        const w = spec.width ?? 1, data = Float64Array.from(t.column(spec.name)), h = t.has(spec.name);
        const has = h ? Uint8Array.from(h) : undefined;
        for (const r of dead) { data.fill(0, r * w, r * w + w); if (has) has[r] = 0; }
        cols.push(has ? { spec, data, has } : { spec, data });
      }
      tables.push({ name: `${to}/${kind}`, rows: end, cols, dead });
    }
    this.#in.assets.put(pass, [], [to], [doc as Json]);
    const notes = this.#in.notes.get(from);
    if (notes !== undefined) this.#in.notes.put(pass, [], [to], [notes]);
    for (const t of tables) {
      this.#in.tables.addTable(pass, t.name, t.rows, t.cols);
      if (t.dead.length) this.#in.tables.table(t.name)!.removeRows(pass, t.dead);
    }
  }
  repoint(pass: WritePass, map: ReadonlyMap<Guid, Guid>, within?: Iterable<Guid>): number {
    if (!(map instanceof Map)) throw new Error("repoint: map is a Map from GUID to GUID");
    for (const [a, b] of map) if (typeof a !== "string" || typeof b !== "string") throw new Error("repoint: map keys and values are strings");
    let targets: Guid[];
    if (within === undefined) targets = [...needRefs(this.#in).referrers(map.keys())];
    else {
      if (within === null || typeof (within as Iterable<Guid>)[Symbol.iterator] !== "function") throw new Error("repoint: within is a list of GUIDs");
      targets = [...new Set(within)];
      for (const g of targets) this.#need(g, "repoint within");
    }
    targets.sort();
    // 第七刀：只换变了的那几个 property（一样东西一条指令），活随被改指的那几样涨；什么都不用改指 = 不写（和以前一样不过门）
    let changed = 0;
    for (const g of targets) {
      const d = this.#in.assets.get(g) as Record<string, unknown> | undefined;
      if (!d) continue;
      const n = rewriteDoc(d, map);
      if (n === d) continue;
      const ks: string[] = [], vs: Json[] = [];
      for (const k of Object.keys(n)) if (n[k] !== d[k]) { ks.push(k); vs.push(n[k] as Json); }
      this.#in.assets.put(pass, [g], ks, vs);
      changed++;
    }
    return changed;
  }
}

export class AssetWorkpiece {
  readonly reader: AssetReader;
  readonly writer: AssetWriter;
  readonly gestures: Gestures<AssetWriter>;
  readonly history: History;
  /** 打开文件时放进去：不是一步，不进历史，不换戳。有一步开着 = 抛。 */
  readonly load: {
    asset(guid: Guid, doc: AssetDoc): void;
    table(guid: Guid, kind: string, rows: number, columns: readonly ColumnInit[]): void;
    blob(guid: Guid, blob: WorkpieceBlob): void;
    tableNotes(guid: Guid, notes: Readonly<Record<string, string>>): void;
  };
  /** 按类型：不算改过的地方（构造时给的那一份，冻住的）。 */
  readonly unstamped: Readonly<Record<string, UnstampedSpec>>;
  readonly #wp: Workpiece;
  readonly #in: Inner;
  readonly #rules: readonly Rule[];
  #gate: ((what: string) => string | null) | null = null;
  /** 落定之前的门翻译好的那一份，补写戳的口认同一份清单接着用。 */
  #sorted: { readonly ch: Changes; readonly t: AssetChanges } | null = null;
  /** 发布的那一份翻译过的（几个订阅的人拿同一个对象；底盘每次发布交同一个 Changes）。 */
  readonly #translated = new WeakMap<Changes, AssetChanges>();

  constructor(opts: AssetWorkpieceOptions) {
    if (!opts || typeof opts !== "object") throw new Error("AssetWorkpiece: opts is { sources, types, commands, quotaBytes?, devChecks? }");
    const src = opts.sources;
    if (!src || typeof src.mintEtag !== "function" || typeof src.now !== "function") throw new Error("AssetWorkpiece: sources is { mintEtag(), now() }");
    if (!Array.isArray(opts.types)) throw new Error("AssetWorkpiece: types is an array of type names");
    const types = new Set<string>();
    for (const t of opts.types as readonly unknown[]) {
      if (typeof t !== "string" || !t) throw new Error(`AssetWorkpiece: a type name is a non-empty string, got ${JSON.stringify(t)}`);
      if (types.has(t)) throw new Error(`AssetWorkpiece: type ${JSON.stringify(t)} is listed twice`);
      types.add(t);
    }
    const us = makeUnstamped(opts.unstamped, types);
    this.unstamped = us.pub;
    const wp = new Workpiece(opts.quotaBytes !== undefined ? { quotaBytes: opts.quotaBytes } : {});
    const refs = new RefGraph();
    const inner: Inner = {
      wp, types, unstamped: us.map, refs, refsFault: null, kinds: new Set(),
      assets: new JsonStore(wp, STORES.assets, { onWrite: (k, node, slot, before, after) => refs.write(k, node, slot, before, after), ...(opts.devChecks === true ? { devChecks: true } : {}) }),
      tables: new Arrays(wp, STORES.tables, opts.devChecks === true ? { devChecks: true } : {}),
      blobs: new Blobs(wp, STORES.blobs),
      notes: new JsonStore(wp, STORES.tableNotes),
    };
    this.#wp = wp; this.#in = inner;
    const rules = opts.rules ?? [];
    if (!Array.isArray(rules)) throw new Error("AssetWorkpiece: rules is a list of { name, check }");
    const names = new Set<string>();
    for (const r of rules) {
      if (!r || typeof r.name !== "string" || !r.name || typeof r.check !== "function") throw new Error("AssetWorkpiece: a rule is { name: non-empty string, check(reader, changes) }");
      if (names.has(r.name)) throw new Error(`AssetWorkpiece: two rules named ${r.name}`);
      names.add(r.name);
    }
    this.#rules = Object.freeze(rules.slice());
    // 落定之前的门：不管有没有规矩都装。依次查 这一步有算改过的、门又不让（抛 RefusedError("seal")）→ 规矩；抛了这一步照旧开着。
    //   引用关系表的账坏着不挡落定（第八刀之后的小修第五处）。
    //   清单在这里翻译一次（「改没改过」在翻译里分好），规矩拿的就是它；记在手上给补写戳的口接着用（它认交来的是不是同一份清单）
    wp.commitGate = (ch) => {
      const t = translate(inner, ch);
      const g = this.#gate, why = g && anyStamped(t) ? g("seal") : null;
      if (why !== null) throw new RefusedError("seal", why);
      if (this.#rules.length) { const ps = this.#check(t); if (ps.length) throw new RuleRefusedError(ps); }
      this.#sorted = { ch, t };
    };
    // 门：写之前先问门，让 = 走；不让 = 这一下不算改过才放行。撤销、重做之前同样先问；不让 = 那一条改过（或者没记）才拦
    wp.writeHook = (store, where, what) => {
      const g = this.#gate;
      if (!g) return;
      const why = g(what);
      if (why === null || unstampedWrite(inner, store, where)) return;
      throw new RefusedError(what, why);
    };
    wp.turnHook = (dir, entry) => {
      const g = this.#gate;
      if (!g) return;
      const why = g(dir);
      if (why === null || entry.note === false) return;
      throw new RefusedError(dir, why);
    };
    // 落定时：改过的、还在的换戳；交回这一步有没有任何东西改过（记在那一条历史上，撤销重做时门看它）
    wp.beforeSeal = (pass, ch) => {
      const kept = this.#sorted; this.#sorted = null;
      const t = kept && kept.ch === ch ? kept.t : translate(inner, ch);
      // 改过的、落定之后还在的换戳（照 GUID 排，assets 本来就是排好的）；any = 有没有任何东西改过（删掉一样东西也算）
      const gs: Guid[] = [];
      let any = false;
      for (const [guid, a] of t.assets) if (a.stamped) { any = true; if (inner.assets.has(guid)) gs.push(guid); }
      if (!gs.length) return any;
      const etag = src.mintEtag(), now = src.now();
      if (typeof etag !== "string" || !etag || typeof now !== "string" || !now) throw new Error("sources: mintEtag() and now() return non-empty strings");
      // 一共两条指令：戳一条、时刻一条，各自对着大字典带 sub（大刀第七刀第 1 节「换戳」）
      inner.assets.put(pass, [], gs, gs.map(() => etag), { sub: ["_etag"] });
      inner.assets.put(pass, [], gs, gs.map(() => now), { sub: ["_timestamp"] });
      return any;
    };
    this.reader = Object.freeze(new Reader(inner));
    this.writer = Object.freeze(new Writer(inner));
    this.gestures = new Gestures(wp, opts.commands, this.writer);
    this.history = wp.history;
    const idle = (what: string) => { if (wp.open) throw new Error(`load ${what}: a step is open`); };
    this.load = Object.freeze({
      asset: (guid: Guid, doc: AssetDoc): void => {
        const what = `asset ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`);
        if (!isPlainObject(doc)) throw new Error(`load ${what}: the doc is a plain object`);
        const ks = Object.keys(doc);
        if (ks[0] !== "_type" || ks[1] !== "_etag" || ks[2] !== "_timestamp") throw new Error(`load ${what}: the doc starts with _type, _etag, _timestamp (got ${ks.slice(0, 3).join(", ")})`);
        if (typeof doc._type !== "string" || !doc._type) throw new Error(`load ${what}: _type is a non-empty string`);
        for (const k of ["_etag", "_timestamp"] as const) if (doc[k] !== null && typeof doc[k] !== "string") throw new Error(`load ${what}: ${k} is a string or null`);
        inner.assets.load(guid, doc as Json);
      },
      table: (guid: Guid, kind: string, rows: number, columns: readonly ColumnInit[]): void => {
        const what = `table ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`); needKind(kind, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        inner.tables.loadTable(`${guid}/${kind}`, rows, columns);
        inner.kinds.add(kind);
      },
      blob: (guid: Guid, blob: WorkpieceBlob): void => {
        const what = `blob ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        inner.blobs.load(guid, blob);
      },
      tableNotes: (guid: Guid, notes: Readonly<Record<string, string>>): void => {
        const what = `tableNotes ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        if (!isPlainObject(notes) || !Object.keys(notes).length) throw new Error(`load ${what}: notes is a non-empty plain object`);
        for (const k of Object.keys(notes)) if (typeof notes[k] !== "string") throw new Error(`load ${what}: note ${JSON.stringify(k)} is not a string`);
        inner.notes.load(guid, notes as Json);
      },
    });
  }

  /** 门：交回原因 = 不让，null = 让。只拦算改过的（写，和改过的那一条历史的撤销重做）。
   *  它只是问话：不算改过的写也会问到它（先问门、不让才看算不算改过），所以它不许有别的动作。 */
  get gate(): ((what: string) => string | null) | null { return this.#gate; }
  set gate(g: ((what: string) => string | null) | null) {
    if (g !== null && typeof g !== "function") throw new Error("gate is a function or null");
    this.#gate = g;
  }
  /** 订阅「变了什么」。每次发布叫一次，交按「东西」排好的那一份（每次发布只翻译一次，几个订阅的人拿到同一个对象）。
   *  空的清单底盘不叫，这里也不叫；订阅的人抛了 = 照旧是底盘的 ListenerError（别人照样叫到）。交回退订的函数。 */
  onChanges(fn: (c: AssetChanges) => void): () => void {
    if (typeof fn !== "function") throw new Error("onChanges: fn is a function");
    const inner = this.#in, memo = this.#translated;
    return this.#wp.onChanges((c) => {
      let t = memo.get(c);
      if (!t) { t = translate(inner, c); memo.set(c, t); }
      fn(t);
    });
  }
  /** 照现在的树把引用关系从头数一遍（第八刀第 5 节）。数成了 = 账好了、两处的错都清掉，交回原来坏着的那个错（两处都有 = JSON 组件记的那个）；
   *  本来没坏 = undefined。数到一半抛了 = 记成坏的（这一层记这一次抛的）、原样抛出去，直到下一次数成。一步开着也能叫。 */
  rebuildRefs(): unknown {
    const inner = this.#in, g = inner.refs;
    try {
      g.clear();
      for (const guid of inner.assets.keys()) g.recount(guid, inner.assets.get(guid));
    } catch (e) { inner.refsFault = { error: e }; throw e; }
    const f = inner.assets.fault ?? inner.refsFault;
    inner.assets.clearFault(); inner.refsFault = null;
    return f ? f.error : undefined;
  }
  /** 有一步开着。 */
  get busy(): boolean { return this.#wp.open !== null; }
  /** 一步开着：这一步开头到现在变了什么（就是落定前交给规矩的那一种清单，why = "step"）。没有一步开着 = null。只读，不清账。
   *  （大刀第十三刀第 0 节：唯一加的口；不是新的钩子，是把落定前交给规矩的那份清单多给一个读的口。） */
  pending(): AssetChanges | null {
    const o = this.#wp.open;
    return o ? translate(this.#in, o.changed()) : null;
  }
  /** 上一次发布到现在变了什么（大刀第十四刀第 1.3 节；样子同发布的清单，refs 也在）。只读，不清账。没有一步开着 = null。 */
  unpublished(): AssetChanges | null {
    const o = this.#wp.open;
    return o ? translate(this.#in, o.unflushed()) : null;
  }
  /** 从头查全部规矩（打开文件之后用）。 */
  problems(): readonly RuleProblem[] { return this.#check(null); }
  #check(ch: AssetChanges | null): readonly RuleProblem[] {
    const out: RuleProblem[] = [];
    for (const r of this.#rules) {
      const ps = r.check(this.reader, ch);
      if (!Array.isArray(ps)) throw new Error(`rule ${r.name}: check() returns a list of problems`);
      for (const p of ps) {
        if (!p || typeof p.detail !== "string" || (p.guid !== null && typeof p.guid !== "string")) throw new Error(`rule ${r.name}: a problem is { rule, guid: string | null, detail: string }`);
        out.push(Object.freeze({ rule: r.name, guid: p.guid, detail: p.detail }));
      }
    }
    return Object.freeze(out);
  }
}

/** 翻译里一样东西攒的那几栏。 */
interface Acc { json: readonly JsonTouched[]; refs: readonly RefChange[]; tables: [string, TableChanges][] | null; added: string[] | null; removed: string[] | null; notes: boolean; blob: AssetChange["blob"] }
const NO_TOUCH: readonly JsonTouched[] = Object.freeze([]);
const NO_REFS: readonly RefChange[] = Object.freeze([]);
const NO_KINDS: readonly string[] = Object.freeze([]);
const NO_AREAS: readonly string[] = Object.freeze([]);
const REPLACED = Object.freeze({ replaced: true, areas: NO_AREAS });
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** 写在头三个保留的键上（换戳那两条指令报出来的就是 at = [保留的键]、children = null）。 */
const onReserved = (t: JsonTouched) => t.at.length > 0 && typeof t.at[0] === "string" && RESERVED.has(t.at[0]);

/** 底盘的清单 → 按「一样东西」排好的清单（第九刀）。只随这一段里变了的东西和地方涨，不扫全部的东西。
 *  「算不算改过」（stamped）只在这里分：只动了不算改过的地方 = false；拿掉了的东西没有类型 = 每一处都算。
 *  表名拆不出 GUID 和种类 = 抛（这一层自己从来不造这种名字）。 */
function translate(inner: Inner, ch: Changes): AssetChanges {
  const by = new Map<Guid, Acc>();
  const acc = (g: Guid): Acc => {
    let a = by.get(g);
    if (!a) { a = { json: NO_TOUCH, refs: NO_REFS, tables: null, added: null, removed: null, notes: false, blob: null }; by.set(g, a); }
    return a;
  };
  const split = (n: string) => {
    const t = parseTableName(n);
    if (!t) throw new Error(`AssetWorkpiece: the table ${JSON.stringify(n)} is not named <GUID>/<kind>`);
    return t;
  };
  const a = ch.reports.get(STORES.assets) as JsonChanges | undefined;
  if (a) for (const c of a.changed) {
    const x = acc(c.key);
    x.json = c.touched.some(onReserved) ? Object.freeze(c.touched.filter((t) => !onReserved(t))) : c.touched;
    x.refs = refChangesOf((visit) => c.diff(visit as JsonDiffVisit), inner.assets.get(c.key));   // 第十四刀：底层交「这一处从什么变成了什么」，引用的差在这里算
  }
  const g = ch.reports.get(STORES.tables) as ArraysChanges | undefined;
  if (g) {
    for (const n of g.tablesAdded) { const t = split(n); (acc(t.guid).added ??= []).push(t.kind); }
    for (const n of g.tablesRemoved) { const t = split(n); (acc(t.guid).removed ??= []).push(t.kind); }
    for (const [n, tc] of g.tables) { const t = split(n); (acc(t.guid).tables ??= []).push([t.kind, tc]); }
  }
  const b = ch.reports.get(STORES.blobs) as BlobsChanges | undefined;
  if (b) for (const c of b.changed) acc(c.key).blob = c.before !== c.after ? REPLACED : Object.freeze({ replaced: false, areas: Object.freeze((c.inside?.areas ?? NO_AREAS).slice()) });
  const n = ch.reports.get(STORES.tableNotes) as JsonChanges | undefined;
  if (n) for (const c of n.changed) acc(c.key).notes = true;
  const assets = new Map<Guid, AssetChange>();
  for (const guid of [...by.keys()].sort(byStr)) {
    const x = by.get(guid)!, u = unstampedOf(inner, guid);
    const tables = new Map((x.tables ?? []).sort((p, q) => byStr(p[0], q[0])));
    const tablesAdded = x.added ? Object.freeze(x.added.sort(byStr)) : NO_KINDS, tablesRemoved = x.removed ? Object.freeze(x.removed.sort(byStr)) : NO_KINDS;
    const counts = (kind: string, cols: readonly string[]) => cols.some((c) => !u || !u.columns.has(`${kind}.${c}`));
    let stamped = x.notes || tablesAdded.length > 0 || tablesRemoved.length > 0 || (x.json.length > 0 && !unstampedTouch(u, x.json));
    if (!stamped) for (const [kind, t] of tables) if (t.added.length || t.removed.length || counts(kind, t.columns) || counts(kind, t.columnsAdded) || counts(kind, t.columnsRemoved)) { stamped = true; break; }
    if (!stamped && x.blob) stamped = x.blob.replaced || !x.blob.areas.length || x.blob.areas.some((ar) => !u || !u.areas.has(ar));
    assets.set(guid, Object.freeze({ json: x.json, tables, tablesAdded, tablesRemoved, notes: x.notes, blob: x.blob, stamped, refs: x.refs }));
  }
  return Object.freeze({ why: ch.why, assets });
}
/** 这一段里有没有任何东西改过。 */
function anyStamped(t: AssetChanges): boolean { for (const a of t.assets.values()) if (a.stamped) return true; return false; }
