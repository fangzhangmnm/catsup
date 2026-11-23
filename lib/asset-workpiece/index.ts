// lib/asset-workpiece/index.ts —— 三维的工件（大刀第四刀第 5 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）；edited 同日（大刀第五刀第 2 节：几何的说明、busy；
//   大刀第七刀第 1 节：读写 JSON 的面换成 find + 放 / 插 / 删三种动作，setProperty / setIn 拿掉；大刀第八刀〔2026-11-23〕：引用关系表坏了、rebuildRefs）。只 import lib/undo/index.ts 和这个目录里的文件。
// 一份工件里有很多样东西：一样 = GUID + 类型 + 一份 JSON，可以带几何（按图元种类分的几张表），可以带一个 blob；另有一份不按东西分的看法。
// 存法（统筹定的）：五个撤销库的组件，构造时一次挂好 —— assets（JSON，内容）/ geometry（稠密数组，表名 <GUID>/<种类>）/
//   blobs（GUID → 至多一个 blob）/ view（JSON，看法）/ geometry-notes（JSON，内容：GUID → 「字符串 → 字符串」，几何的说明，
//   原样、不拆、不解；大刀第五刀第 2 节）。「变了什么」不翻译：外面订阅到的就是核心的 Changes，按这五个名字分。
// 核心的工件、那一步不对外：这个类和四个面上都摸不到（自己的字段用 #）。
// 戳（_etag / _timestamp）：落定时经核心的 beforeSeal 补写进同一步，一步铸一对；规矩：经核心的 commitGate，落定之前查。
// 一样东西有哪几张表：不扫全部的表名，记一份「用过的种类」（只增不减，永远是超集），挨个问 <GUID>/<种类> 在不在 ——
//   只随种类的个数涨，不随东西的个数涨；表只经这里的写和 load 进来，撤销、重做、回到记号带回来的也是用过的种类。
// 引用关系表（大刀第八刀第 5 节）：assets 的 onWrite 喂它；它自己抛了 = 账坏了，JSON 组件接住、记在 fault 上，写照样成。
//   坏着时：读引用关系（refs.from / to、不给 within 的 repoint）抛 RefsBrokenError；落定之前的门先查它（坏着 = 不让落定、这一步照旧开着）；
//   撤销、重做、取消、回到记号照样做完。rebuildRefs() 照现在的树从头数一遍、清掉那个错。

import { Arrays, Blobs, Gestures, JsonStore, Workpiece } from "../undo/index.ts";
import type { ArraysChanges, ArrayTable, BlobsChanges, Changes, ColumnInit, CommandTable, History, Json, JsonChanges, JsonId, JsonPath, WorkpieceBlob, WritePass } from "../undo/index.ts";
import { RefGraph, RESERVED, rewriteDoc, type RefCount } from "./refs.ts";

export type { RefCount } from "./refs.ts";
export type { JsonId, JsonPath, JsonStep } from "../undo/index.ts";
export type Guid = string;
export interface Sources { mintEtag(): string; now(): string }
export interface TypeInfo { readonly geometry: boolean; readonly blob: boolean }
export const STORES = Object.freeze({ assets: "assets", geometry: "geometry", blobs: "blobs", view: "view", geometryNotes: "geometry-notes" } as const);

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isGuid = (g: unknown): g is Guid => typeof g === "string" && GUID_RE.test(g);
const isKind = (k: unknown): k is string => typeof k === "string" && k.length > 0 && !k.includes("/");
function needGuid(g: unknown, what: string): asserts g is Guid { if (!isGuid(g)) throw new Error(`${what}: ${JSON.stringify(g)} is not a lowercase 8-4-4-4-12 GUID`); }
function needKind(k: unknown, what: string): asserts k is string { if (!isKind(k)) throw new Error(`${what}: kind ${JSON.stringify(k)} is not a non-empty string without "/"`); }

export function tableName(guid: Guid, kind: string): string { needGuid(guid, "tableName"); needKind(kind, "tableName"); return `${guid}/${kind}`; }
export function parseTableName(name: string): { readonly guid: Guid; readonly kind: string } | null {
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
  /** 这样东西的几何的说明；没有 = undefined。冻住的。 */
  geometryNotes(guid: Guid): Readonly<Record<string, string>> | undefined;
  view(key: string): Json | undefined;
  viewKeys(): IterableIterator<string>;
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
  addGeometry(pass: WritePass, guid: Guid, kind: string, rows: number, columns: readonly ColumnInit[]): ArrayTable;
  removeGeometry(pass: WritePass, guid: Guid, kind: string): void;
  setBlob(pass: WritePass, guid: Guid, blob: WorkpieceBlob | undefined): void;
  /** 写一条说明；value 给 undefined = 拿掉这一条（拿掉最后一条 = 这样东西没有说明了）。 */
  setGeometryNote(pass: WritePass, guid: Guid, key: string, value: string | undefined): void;
  setView(pass: WritePass, key: string, value: Json | undefined): void;
  copy(pass: WritePass, from: Guid, to: Guid): void;
  repoint(pass: WritePass, map: ReadonlyMap<Guid, Guid>, within?: Iterable<Guid>): number;
}

export interface RuleProblem { readonly rule: string; readonly guid: Guid | null; readonly detail: string }
export interface Rule {
  readonly name: string;
  /** view = 现在的样子（一步开着时含这一步写的）。changes = 这一步开头到现在变了什么；null = 从头查全部。 */
  check(view: AssetReader, changes: Changes | null): readonly RuleProblem[];
}
/** 引用关系表的账坏了（收通知的它自己抛过；第八刀第 5 节）：不交可能错的数、不让落定。cause = 它抛的第一个。rebuildRefs() 之后好。 */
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

export interface AssetWorkpieceOptions {
  readonly sources: Sources;
  readonly types: Readonly<Record<string, TypeInfo>>;
  readonly commands: CommandTable<AssetWriter>;
  readonly rules?: readonly Rule[];
  readonly quotaBytes?: number;
  readonly devChecks?: boolean;
}

/** 五个组件和几份账，只在这个文件里传。 */
interface Inner {
  readonly wp: Workpiece;
  readonly assets: JsonStore; readonly geometry: Arrays; readonly blobs: Blobs; readonly view: JsonStore; readonly notes: JsonStore;
  readonly types: ReadonlyMap<string, TypeInfo>;
  readonly refs: RefGraph;
  /** 用过的种类（只增不减）。 */
  readonly kinds: Set<string>;
}

/** 引用关系表的账坏着 = 抛 RefsBrokenError（读引用关系、不给 within 的 repoint、落定之前的门都先查它）。 */
function needRefs(inner: Inner): RefGraph {
  const f = inner.assets.fault;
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
    const g = this.#in.geometry, out: string[] = [];
    if (isGuid(guid)) for (const k of this.#in.kinds) if (g.table(`${guid}/${k}`)) out.push(k);
    return Object.freeze(out.sort());
  }
  table(guid: Guid, kind: string): ArrayTable | undefined { return isGuid(guid) && isKind(kind) ? this.#in.geometry.table(`${guid}/${kind}`) : undefined; }
  blob(guid: Guid): WorkpieceBlob | undefined { return this.#in.blobs.get(guid); }
  geometryNotes(guid: Guid): Readonly<Record<string, string>> | undefined { return this.#in.notes.get(guid) as Readonly<Record<string, string>> | undefined; }
  view(key: string): Json | undefined { return this.#in.view.get(key); }
  viewKeys(): IterableIterator<string> { return this.#in.view.keys(); }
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
  #info(d: AssetDoc): TypeInfo | undefined { return this.#in.types.get(d._type); }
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
    for (const k of this.kinds(guid)) this.#in.geometry.removeTable(pass, `${guid}/${k}`);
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
  addGeometry(pass: WritePass, guid: Guid, kind: string, rows: number, columns: readonly ColumnInit[]): ArrayTable {
    const what = `addGeometry ${String(guid)}`;
    const d = this.#need(guid, what); needKind(kind, what);
    if (this.#info(d)?.geometry !== true) throw new Error(`${what}: type ${d._type} does not carry geometry`);
    const name = `${guid}/${kind}`;
    if (this.#in.geometry.table(name)) throw new Error(`${what}: kind ${kind} is already there`);
    this.#in.geometry.addTable(pass, name, rows, columns);
    this.#in.kinds.add(kind);
    return this.#in.geometry.table(name)!;
  }
  removeGeometry(pass: WritePass, guid: Guid, kind: string): void {
    const what = `removeGeometry ${String(guid)}`;
    const d = this.#need(guid, what); needKind(kind, what);
    if (this.#info(d)?.geometry !== true) throw new Error(`${what}: type ${d._type} does not carry geometry`);
    const name = `${guid}/${kind}`;
    if (!this.#in.geometry.table(name)) throw new Error(`${what}: no kind ${kind}`);
    this.#in.geometry.removeTable(pass, name);
  }
  setBlob(pass: WritePass, guid: Guid, blob: WorkpieceBlob | undefined): void {
    const what = `setBlob ${String(guid)}`;
    const d = this.#need(guid, what);
    if (this.#info(d)?.blob !== true) throw new Error(`${what}: type ${d._type} does not carry a blob`);
    this.#in.blobs.set(pass, guid, blob);
  }
  setGeometryNote(pass: WritePass, guid: Guid, key: string, value: string | undefined): void {
    const what = `setGeometryNote ${String(guid)}`;
    const d = this.#need(guid, what);
    if (this.#info(d)?.geometry !== true) throw new Error(`${what}: type ${d._type} does not carry geometry`);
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
  setView(pass: WritePass, key: string, value: Json | undefined): void {
    if (typeof key !== "string") throw new Error(`setView: a key is a string, got ${JSON.stringify(key)}`);
    const v = this.#in.view;
    if (value !== undefined) v.put(pass, [], [key], [value]);
    else v.delete(pass, [], v.has(key) ? [key] : []);   // 本来就没有：不动，照样过门和通行证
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
      const t = this.#in.geometry.table(`${from}/${kind}`)!, end = t.end, dead: number[] = [];
      for (let r = 0; r < end; r++) if (!t.alive(r)) dead.push(r);
      const cols: ColumnInit[] = [];
      for (const spec of t.columns()) {
        if (spec.view) continue;   // 看法的列不抄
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
      this.#in.geometry.addTable(pass, t.name, t.rows, t.cols);
      if (t.dead.length) this.#in.geometry.table(t.name)!.removeRows(pass, t.dead);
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
    geometry(guid: Guid, kind: string, rows: number, columns: readonly ColumnInit[]): void;
    blob(guid: Guid, blob: WorkpieceBlob): void;
    geometryNotes(guid: Guid, notes: Readonly<Record<string, string>>): void;
    view(key: string, value: Json): void;
  };
  readonly #wp: Workpiece;
  readonly #in: Inner;
  readonly #rules: readonly Rule[];

  constructor(opts: AssetWorkpieceOptions) {
    if (!opts || typeof opts !== "object") throw new Error("AssetWorkpiece: opts is { sources, types, commands, quotaBytes?, devChecks? }");
    const src = opts.sources;
    if (!src || typeof src.mintEtag !== "function" || typeof src.now !== "function") throw new Error("AssetWorkpiece: sources is { mintEtag(), now() }");
    if (!isPlainObject(opts.types)) throw new Error("AssetWorkpiece: types is a plain object of { geometry, blob }");
    const types = new Map<string, TypeInfo>();
    for (const t of Object.keys(opts.types)) {
      const i = opts.types[t] as TypeInfo;
      if (!t || !i || typeof i.geometry !== "boolean" || typeof i.blob !== "boolean") throw new Error(`AssetWorkpiece: type ${JSON.stringify(t)} needs { geometry: boolean, blob: boolean }`);
      types.set(t, Object.freeze({ geometry: i.geometry, blob: i.blob }));
    }
    const wp = new Workpiece(opts.quotaBytes !== undefined ? { quotaBytes: opts.quotaBytes } : {});
    const refs = new RefGraph();
    const inner: Inner = {
      wp, types, refs, kinds: new Set(),
      assets: new JsonStore(wp, STORES.assets, { onWrite: (k, node, slot, before, after) => refs.write(k, node, slot, before, after), ...(opts.devChecks === true ? { devChecks: true } : {}) }),
      geometry: new Arrays(wp, STORES.geometry, opts.devChecks === true ? { devChecks: true } : {}),
      blobs: new Blobs(wp, STORES.blobs),
      view: new JsonStore(wp, STORES.view, { view: true, ...(opts.devChecks === true ? { devChecks: true } : {}) }),
      notes: new JsonStore(wp, STORES.geometryNotes),
    };
    this.#wp = wp; this.#in = inner;
    const rules = opts.rules ?? [];
    if (!Array.isArray(rules)) throw new Error("AssetWorkpiece: rules is a list of { name, check }");
    const names = new Set<string>();
    for (const r of rules) {
      if (!r || typeof r.name !== "string" || !r.name || typeof r.check !== "function") throw new Error("AssetWorkpiece: a rule is { name: non-empty string, check(view, changes) }");
      if (names.has(r.name)) throw new Error(`AssetWorkpiece: two rules named ${r.name}`);
      names.add(r.name);
    }
    this.#rules = Object.freeze(rules.slice());
    // 落定之前的门：不管有没有规矩都装——先查引用关系表的账（坏着 = 不让落定，这一步照旧开着），再查规矩
    wp.commitGate = (ch) => {
      needRefs(inner);
      if (!this.#rules.length) return;
      const ps = this.#check(ch); if (ps.length) throw new RuleRefusedError(ps);
    };
    wp.beforeSeal = (pass, ch) => {
      const gs = stampTargets(inner, ch);
      if (!gs.length) return;
      const etag = src.mintEtag(), now = src.now();
      if (typeof etag !== "string" || !etag || typeof now !== "string" || !now) throw new Error("sources: mintEtag() and now() return non-empty strings");
      // 一共两条指令：戳一条、时刻一条，各自对着大字典带 sub（大刀第七刀第 1 节「换戳」）
      inner.assets.put(pass, [], gs, gs.map(() => etag), { sub: ["_etag"] });
      inner.assets.put(pass, [], gs, gs.map(() => now), { sub: ["_timestamp"] });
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
      geometry: (guid: Guid, kind: string, rows: number, columns: readonly ColumnInit[]): void => {
        const what = `geometry ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`); needKind(kind, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        const i = types.get(d._type);
        if (i && !i.geometry) throw new Error(`load ${what}: type ${d._type} does not carry geometry`);
        inner.geometry.loadTable(`${guid}/${kind}`, rows, columns);
        inner.kinds.add(kind);
      },
      blob: (guid: Guid, blob: WorkpieceBlob): void => {
        const what = `blob ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        const i = types.get(d._type);
        if (i && !i.blob) throw new Error(`load ${what}: type ${d._type} does not carry a blob`);
        inner.blobs.load(guid, blob);
      },
      geometryNotes: (guid: Guid, notes: Readonly<Record<string, string>>): void => {
        const what = `geometryNotes ${String(guid)}`;
        idle(what); needGuid(guid, `load ${what}`);
        const d = inner.assets.get(guid) as AssetDoc | undefined;
        if (!d) throw new Error(`load ${what}: load the asset first`);
        const i = types.get(d._type);
        if (i && !i.geometry) throw new Error(`load ${what}: type ${d._type} does not carry geometry`);
        if (!isPlainObject(notes) || !Object.keys(notes).length) throw new Error(`load ${what}: notes is a non-empty plain object`);
        for (const k of Object.keys(notes)) if (typeof notes[k] !== "string") throw new Error(`load ${what}: note ${JSON.stringify(k)} is not a string`);
        inner.notes.load(guid, notes as Json);
      },
      view: (key: string, value: Json): void => {
        idle(`view ${String(key)}`);
        if (typeof key !== "string") throw new Error(`load view: a key is a string, got ${JSON.stringify(key)}`);
        inner.view.load(key, value);
      },
    });
  }

  /** 装修改锁的口，原样接到核心的 gate。 */
  get gate(): ((what: string) => string | null) | null { return this.#wp.gate; }
  set gate(g: ((what: string) => string | null) | null) {
    if (g !== null && typeof g !== "function") throw new Error("gate is a function or null");
    this.#wp.gate = g;
  }
  onChanges(fn: (c: Changes) => void): () => void { return this.#wp.onChanges(fn); }
  /** 照现在的树把引用关系从头数一遍（第八刀第 5 节）。数成了 = 账好了、清掉那个错，交回那个错；本来没坏 = undefined。一步开着也能叫。 */
  rebuildRefs(): unknown {
    const inner = this.#in, g = inner.refs;
    g.clear();
    for (const guid of inner.assets.keys()) g.recount(guid, inner.assets.get(guid));
    const f = inner.assets.fault;
    inner.assets.clearFault();
    return f ? f.error : undefined;
  }
  /** 有一步开着。 */
  get busy(): boolean { return this.#wp.open !== null; }
  /** 从头查全部规矩（打开文件之后用）。 */
  problems(): readonly RuleProblem[] { return this.#check(null); }
  #check(ch: Changes | null): readonly RuleProblem[] {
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

/** 这一步里内容真变了、落定之后还在的东西（照 GUID 排）。只有看法变了的不算。 */
function stampTargets(inner: Inner, ch: Changes): Guid[] {
  const out = new Set<Guid>();
  const a = ch.reports.get(STORES.assets) as JsonChanges | undefined;
  if (a) for (const c of a.changed) out.add(c.key);
  const g = ch.reports.get(STORES.geometry) as ArraysChanges | undefined;
  if (g) {
    const add = (n: string) => { const t = parseTableName(n); if (t) out.add(t.guid); };
    for (const n of g.tablesAdded) add(n);
    for (const n of g.tablesRemoved) add(n);
    for (const [n, t] of g.tables) if (t.content) add(n);
  }
  const b = ch.reports.get(STORES.blobs) as BlobsChanges | undefined;
  if (b) for (const c of b.changed) if (c.before !== c.after || c.inside?.content === true) out.add(c.key);
  const n = ch.reports.get(STORES.geometryNotes) as JsonChanges | undefined;
  if (n) for (const c of n.changed) out.add(c.key);
  return [...out].filter((k) => inner.assets.has(k)).sort();
}
