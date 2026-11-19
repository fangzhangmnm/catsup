// lib/asset-pack/store.ts —— 存储的上层：asset、property、geometry、引用、撤销、版本（定义第三稿第一、二、三、七、七之二节）。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，筑基第一刀）
// 这一层不认识任何 property 的名字，也不认识任何图元种类的名字；定义和别的 asset 走同一套代码（定义第一节第 15 条）。
// 认识的只有：文件夹的名单（第二节第 1 条）、每类的固定文件名（第二节第 2 条）、存储自己的两个键 version / etag（第一节第 14 条）、
// 引用的写法 { "ref": GUID }（第一节第 11 条）、列名 <种类>.<列名> 里的那个点（第一节第 4 条）、列的说明里的 index_of（照第七之二节「编号不越界」要知道哪列是编号，统筹没写在哪说，见施工记录）。
// 打开：扫一遍每个 asset 的 JSON，只留小表，JSON 读完就忘；geometry 不读（第三节第 1 条）。用到时按 GUID 取（load / loadGeometry）。
// 内存：读进来的 property 按名字一栏一栏放（每栏 GUID → 值），改的是这里；存的时候只写改过的、版本加一、戳换新（第三节第 5 条）。
import { readSafetensors, writeSafetensors, type Tensor } from "../binary-layout/index.ts";
import type { PackFile } from "./pack-io.ts";

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type JsonObject = { [k: string]: Json };
export type AssetType = "definitions" | "materials" | "textures" | "audio" | "texts" | "layers";
/** 每类 asset 的文件夹和主 JSON 的固定名字（第二节第 1、2 条；音频、文本的名字定义写的是「…」，见施工记录）。 */
export const ASSET_FILES: Readonly<Record<AssetType, string>> = {
  definitions: "properties.json", materials: "material.json", textures: "texture.json", audio: "audio.json", texts: "text.json", layers: "layer.json",
};
const TYPES = Object.keys(ASSET_FILES) as AssetType[];
const isType = (s: string): s is AssetType => Object.prototype.hasOwnProperty.call(ASSET_FILES, s);
const WORKPIECE = "workpiece/";
const GEOMETRY_FILE = "geometry.safetensors";
export const MANIFEST = "manifest.json";
export const CONTRACT = 6;
/** geometry 自己的说明在 safetensors 的 __metadata__ 里用的键（列的说明用列名当键）。 */
export const GEOMETRY_META = "geometry";

/** 一处引用：在哪个 property 下、JSON 里的路径、指着谁。 */
export interface Ref { readonly key: string; readonly path: string; readonly guid: string }
/** 小表的一行（第三节第 3 条）。summary = 上层递进来的 summarize 算的（名字、孩子、是不是场景都在里面；这一层不解释）。 */
export interface AssetInfo {
  readonly guid: string;
  readonly type: AssetType;
  readonly version: number;
  readonly etag: string;
  readonly hasGeometry: boolean;
  /** 有哪些 property（只是名字）。 */
  readonly keys: readonly string[];
  readonly refs: readonly Ref[];
  readonly summary: unknown;
  /** 读不懂的原因；null = 读得懂。读不懂的 asset 字节原样留着，指着它的地方算找不到（第一节第 16 条）。 */
  readonly bad: string | null;
}
export interface Problem { readonly guid: string | null; readonly type: AssetType | null; readonly what: string }
export type Found<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly why: "not-found" | "unreadable" | "not-loaded" | "read-only"; readonly detail?: string };

export interface StoreOptions {
  /** 新的 GUID 和戳从哪来（这一层不碰随机数）。 */
  readonly mint: () => string;
  /** 小表里上层要的那一格。props 不含 version / etag。 */
  readonly summarize?: (type: AssetType, props: JsonObject) => unknown;
  /** 存盘时写进文件头的「哪一版程序存的」。 */
  readonly writtenBy: string;
}

interface Row {
  guid: string; type: AssetType; folder: string; files: string[];
  version: number; etag: string; hasGeometry: boolean; keys: string[]; refs: Ref[]; summary: unknown; bad: string | null;
}
/** 读进来的 geometry：一列一张数组（不可变，改 = 换一张新的）+ 说明。 */
interface Geo { columns: Map<string, Tensor>; meta: Record<string, string> }

type Rec =
  | { k: "prop"; guid: string; name: string; before: Json | undefined; after: Json | undefined }
  | { k: "item"; guid: string; name: string; index: number; before: Json | undefined; after: Json | undefined }
  | { k: "asset"; guid: string; before: Snap | null; after: Snap | null }
  | { k: "col"; guid: string; name: string; before: Tensor | undefined; after: Tensor | undefined; beforeMeta: string | undefined; afterMeta: string | undefined }
  /** 删一个被隔离的（按类型文件夹 + GUID 指定；补刀第 2 条）。 */
  | { k: "quarantine"; guid: string; row: Row };
interface Snap { row: Row; props: Map<string, Json>; order: string[]; geo: Geo | null; loaded: boolean }
export interface StepInfo { readonly label: string; readonly touched: readonly string[] }
interface StepRec { label: string; recs: Rec[] }

const clone = <T extends Json | undefined>(v: T): T => (v === undefined ? v : (structuredClone(v) as T));
const canon = (v: Json): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const isObj = (v: unknown): v is JsonObject => !!v && typeof v === "object" && !Array.isArray(v);
const dec = new TextDecoder(), enc = new TextEncoder();

/** JSON 里所有的 { "ref": GUID }（只有 ref 一个键、值是字符串的对象）。 */
export function refsIn(key: string, v: Json, path = key, out: Ref[] = []): Ref[] {
  if (Array.isArray(v)) v.forEach((x, i) => refsIn(key, x, `${path}[${i}]`, out));
  else if (isObj(v)) {
    const ks = Object.keys(v);
    if (ks.length === 1 && ks[0] === "ref" && typeof v.ref === "string") out.push({ key, path, guid: v.ref });
    else for (const k of ks) refsIn(key, v[k], `${path}.${k}`, out);
  }
  return out;
}

/** 列名 → 图元种类（点前面那段）。 */
export const kindOf = (column: string): string => { const i = column.indexOf("."); return i < 0 ? "" : column.slice(0, i); };
/** 列的说明里写着「编号指着哪种图元」时，那种图元的名字。 */
function indexOf(meta: Record<string, string>, column: string): string | null {
  const m = meta[column];
  if (m === undefined) return null;
  try { const d = JSON.parse(m); return isObj(d) && typeof d.index_of === "string" ? d.index_of : null; } catch { return null; }
}
/** 第七之二节：同一种图元各列一样长、编号不越界。对不上 = 这一个定义的几何读不懂（properties 照常）。 */
export function geometryProblem(columns: ReadonlyMap<string, Tensor>, meta: Record<string, string>): string | null {
  const len = new Map<string, number>();
  for (const [n, t] of columns) {
    const k = kindOf(n);
    if (!k) return `column ${n} has no kind (name is <kind>.<column>)`;
    // 名字多于两段的（<种类>.<列>.<部分>，比如文字列的 .bytes）是一列的一部分，不是一列：不按图元个数核长度（定义没写到，见施工记录）
    if (n.indexOf(".") !== n.lastIndexOf(".")) continue;
    const l = t.shape[0] ?? 0;
    if (len.has(k) && len.get(k) !== l) return `kind ${k}: column ${n} has ${l} rows, another column has ${len.get(k)}`;
    len.set(k, l);
  }
  for (const [n, t] of columns) {
    const target = indexOf(meta, n);
    if (target === null) continue;
    const max = len.get(target) ?? 0;
    for (const x of t.data) { const i = Number(x); if (!(i >= -1 && i < max)) return `column ${n}: index ${i} is outside ${target} (${max} rows)`; }
  }
  return null;
}

export class AssetStore {
  private readonly rows = new Map<string, Row>();
  /** 重了 GUID 的：隔离，不进小表，字节原样留着（第二节第 4 条）。 */
  private readonly quarantined: Row[] = [];
  private readonly problemList: Problem[] = [];
  /** 打开时每个 GUID 的文件（存盘时删掉的 asset 照它删文件）。 */
  /** 读进来的 property：名字 → (GUID → 值)。 */
  private readonly columns = new Map<string, Map<string, Json>>();
  /** 读进来的 asset：property 的先后、上次存的样子（null = 新建、没存过）。 */
  private readonly live = new Map<string, { order: string[] }>();
  /** 这次存盘以来碰过的 asset 文件夹（存盘只看它们，第七条）。 */
  private readonly touchedFolders = new Set<string>();
  private readonly geos = new Map<string, Geo>();
  private manifest: JsonObject | null;
  private readonly done: StepRec[] = [];
  private readonly undone: StepRec[] = [];
  private current: StepRec | null = null;
  private readonly checks: ((touched: ReadonlySet<string>) => string | null)[] = [];
  /** 存过之后写出去的字节（下一次读、下一次存都先看这里；null = 删了）。底下的包不换。 */
  /** 那一份文件（第七节第 1 条：不另捏一份打开时的包，也不另记存过的字节；要字节就回它那里取）。 */
  private readonly file: PackFile;
  private read(path: string): Promise<Uint8Array> { return this.file.read(path); }
  private readonly opts: StoreOptions;
  private constructor(file: PackFile, opts: StoreOptions, manifest: JsonObject | null) { this.file = file; this.opts = opts; this.manifest = manifest; }

  /** 新建一份空的。 */
  static create(file: PackFile, opts: StoreOptions, conventions: JsonObject): AssetStore {
    const s = new AssetStore(file, opts, { contract: CONTRACT, written_by: opts.writtenBy, conventions: clone(conventions) });
    s.manifestDirty = true;
    return s;
  }

  /** 打开：扫一遍每个 asset 的 JSON，只留小表。号比程序新 = 不开（第七之二节）。 */
  static async open(base: PackFile, opts: StoreOptions): Promise<AssetStore> {
    let manifest: JsonObject | null = null;
    const problems: Problem[] = [];
    const paths = base.paths();
    if (paths.includes(MANIFEST)) {
      let m: Json;
      try { m = JSON.parse(dec.decode(await base.read(MANIFEST))); } catch { throw new Error("manifest.json is not JSON"); }
      if (!isObj(m)) throw new Error("manifest.json is not an object");
      if (typeof m.contract === "number" && m.contract > CONTRACT) throw new Error(`contract ${m.contract} is newer than this program (${CONTRACT}); not opened`);
      manifest = m;
    } else problems.push({ guid: null, type: null, what: "no manifest.json: read as the current format" });
    const s = new AssetStore(base, opts, manifest);
    s.problemList.push(...problems);
    const folders = new Map<string, { type: string; guid: string; files: string[] }>();
    for (const p of paths) {
      if (!p.startsWith(WORKPIECE)) continue;
      const parts = p.slice(WORKPIECE.length).split("/");
      if (parts.length < 3) { s.problemList.push({ guid: null, type: null, what: `stray file ${p} (not inside an asset folder)` }); continue; }
      const key = `${parts[0]}/${parts[1]}`;
      if (!folders.has(key)) folders.set(key, { type: parts[0], guid: parts[1], files: [] });
      folders.get(key)!.files.push(p);
    }
    const seen = new Map<string, Row>();
    for (const [key, f] of folders) {
      if (!isType(f.type)) { s.problemList.push({ guid: f.guid, type: null, what: `folder ${f.type}/ is not one of the asset types` }); continue; }
      const row: Row = { guid: f.guid, type: f.type, folder: `${WORKPIECE}${key}/`, files: f.files, version: 0, etag: "", hasGeometry: false, keys: [], refs: [], summary: undefined, bad: null };
      const main = row.folder + ASSET_FILES[f.type];
      row.hasGeometry = f.files.includes(row.folder + GEOMETRY_FILE);
      if (!f.files.includes(main)) row.bad = `no ${ASSET_FILES[f.type]} in a ${f.type} folder`;
      else {
        let j: Json | undefined;
        try { j = JSON.parse(dec.decode(await base.read(main))); } catch { j = undefined; }
        if (!isObj(j)) row.bad = "the JSON does not parse as an object";
        else s.indexRow(row, j);
      }
      if (row.bad) s.problemList.push({ guid: row.guid, type: row.type, what: row.bad });
      const dup = seen.get(f.guid);
      if (dup) {
        if (s.rows.get(f.guid) === dup) { s.rows.delete(f.guid); s.quarantined.push(dup); }
        s.quarantined.push(row);
        s.problemList.push({ guid: f.guid, type: row.type, what: "the same GUID has more than one folder: all of them quarantined" });
        continue;
      }
      seen.set(f.guid, row);
      s.rows.set(f.guid, row);
    }
    return s;
  }

  /** 从一段 JSON 填小表的那几格；JSON 不留。 */
  private indexRow(row: Row, j: JsonObject): void {
    const v = j.version, e = j.etag;
    row.version = typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0;
    row.etag = typeof e === "string" ? e : "";
    if (row.version !== v || row.etag !== e) this.problemList.push({ guid: row.guid, type: row.type, what: "version / etag missing or not the right shape: read as version 0" });
    const props = Object.fromEntries(Object.entries(j).filter(([k]) => k !== "version" && k !== "etag")) as JsonObject;
    row.keys = Object.keys(props);
    row.refs = row.keys.flatMap((k) => refsIn(k, props[k]));
    row.summary = this.opts.summarize?.(row.type, props);
  }

  // ───────────── 小表、点名 ─────────────
  private info(r: Row): AssetInfo { return { guid: r.guid, type: r.type, version: r.version, etag: r.etag, hasGeometry: r.hasGeometry, keys: r.keys.slice(), refs: r.refs.slice(), summary: r.summary, bad: r.bad }; }
  /** 小表里的一行；不在 = null（找不到）。 */
  asset(guid: string): AssetInfo | null { const r = this.rows.get(guid); return r ? this.info(r) : null; }
  /** 某一类的全部。 */
  ofType(type: AssetType): string[] { return [...this.rows.values()].filter((r) => r.type === type).map((r) => r.guid).sort(); }
  /** 带着某个 property 的全部。 */
  withProperty(name: string): string[] { return [...this.rows.values()].filter((r) => !r.bad && r.keys.includes(name)).map((r) => r.guid).sort(); }
  /** 谁指着它。 */
  referrers(guid: string): string[] { return [...this.rows.values()].filter((r) => r.refs.some((x) => x.guid === guid)).map((r) => r.guid).sort(); }
  all(): AssetInfo[] { return [...this.rows.values()].map((r) => this.info(r)); }
  problems(): readonly Problem[] { return this.problemList.slice(); }
  quarantine(): readonly { guid: string; type: AssetType }[] { return this.quarantined.map((r) => ({ guid: r.guid, type: r.type })); }
  conventions(): JsonObject { return clone((isObj(this.manifest?.conventions) ? this.manifest!.conventions : {}) as JsonObject); }

  // ───────────── 按 GUID 取 ─────────────
  isLoaded(guid: string): boolean { return this.live.has(guid); }
  /** 读一个 asset 的 JSON 进内存。 */
  async load(guid: string): Promise<Found<true>> {
    const r = this.rows.get(guid);
    if (!r) return { ok: false, why: "not-found" };
    if (r.bad) return { ok: false, why: "unreadable", detail: r.bad };
    if (this.live.has(guid)) return { ok: true, value: true };
    const j = JSON.parse(dec.decode(await this.read(r.folder + ASSET_FILES[r.type]))) as JsonObject;
    const order: string[] = [];
    for (const [k, v] of Object.entries(j)) { if (k === "version" || k === "etag") continue; order.push(k); this.col(k).set(guid, v); }
    this.live.set(guid, { order });
    return { ok: true, value: true };
  }
  private col(name: string): Map<string, Json> { let c = this.columns.get(name); if (!c) this.columns.set(name, (c = new Map())); return c; }
  private propsOf(guid: string): JsonObject {
    const o: JsonObject = {};
    for (const k of this.live.get(guid)!.order) o[k] = this.columns.get(k)!.get(guid)!;
    return o;
  }
  /** 一个 property（拷一份）；没有 = undefined。要先 load。 */
  property(guid: string, name: string): Json | undefined {
    if (!this.live.has(guid)) throw new Error(`asset ${guid} is not loaded`);
    return clone(this.columns.get(name)?.get(guid));
  }
  /** 全部 property 的名字。 */
  propertyNames(guid: string): string[] { if (!this.live.has(guid)) throw new Error(`asset ${guid} is not loaded`); return this.live.get(guid)!.order.slice(); }
  /** 某个名字的这一栏里，全部读进来的 asset 的值（ECS 的一栏，按 GUID）。 */
  propertyColumn(name: string): ReadonlyMap<string, Json> { return this.columns.get(name) ?? new Map(); }

  /** 读一个 asset 的 geometry 进内存。没有几何 = 空的几何。 */
  async loadGeometry(guid: string): Promise<Found<true>> {
    const r = this.rows.get(guid);
    if (!r) return { ok: false, why: "not-found" };
    if (r.bad) return { ok: false, why: "unreadable", detail: r.bad };
    if (this.geos.has(guid)) return this.geoOk(guid);
    if (!r.hasGeometry) { this.geos.set(guid, { columns: new Map(), meta: {} }); return { ok: true, value: true }; }
    const bytes = await this.read(r.folder + GEOMETRY_FILE);
    let g: Geo;
    try { const s = readSafetensors(bytes); g = { columns: new Map(s.tensors), meta: { ...s.header.meta } }; }
    catch (e) { return { ok: false, why: "unreadable", detail: `geometry does not read: ${(e as Error).message}` }; }
    this.geos.set(guid, g);
    return this.geoOk(guid);
  }
  private geoOk(guid: string): Found<true> {
    const g = this.geos.get(guid)!, p = geometryProblem(g.columns, g.meta);
    return p ? { ok: false, why: "unreadable", detail: p } : { ok: true, value: true };
  }
  private geo(guid: string): Geo { const g = this.geos.get(guid); if (!g) throw new Error(`geometry of ${guid} is not loaded`); return g; }
  /** 有哪些种类。 */
  kinds(guid: string): string[] { return [...new Set([...this.geo(guid).columns.keys()].map(kindOf))].sort(); }
  /** 某种图元有哪些列（全名）。 */
  columnsOf(guid: string, kind: string): string[] { return [...this.geo(guid).columns.keys()].filter((n) => kindOf(n) === kind).sort(); }
  /** 某种图元有多少个。 */
  count(guid: string, kind: string): number { const c = this.columnsOf(guid, kind)[0]; return c ? this.geo(guid).columns.get(c)!.shape[0] : 0; }
  /** 整列（只读；改要经过一步）。 */
  column(guid: string, name: string): Tensor | undefined { return this.geo(guid).columns.get(name); }
  columnMeta(guid: string, name: string): string | undefined { return this.geo(guid).meta[name]; }
  /** geometry 的全部说明（列的说明按列名，geometry 自己的说明按 GEOMETRY_META）。 */
  geometryMeta(guid: string): Record<string, string> { return { ...this.geo(guid).meta }; }
  /** 铸一个新的 GUID。 */
  mint(): string { return this.opts.mint(); }

  // ───────────── 一步 ─────────────
  /** 落定前要过的检查（上层加：比如自己摆自己）。返回原因 = 拒，这一步全部退回。 */
  addCommitCheck(f: (touched: ReadonlySet<string>) => string | null): void { this.checks.push(f); }
  /** 在一步里做；fn 抛错或检查拒了，这一步做过的全部退回，什么都没写。 */
  edit<T>(label: string, fn: (e: Edit) => T): { readonly ok: true; readonly value: T } | { readonly ok: false; readonly why: string } {
    if (this.current) throw new Error("edit inside an edit");
    const st: StepRec = { label, recs: [] };
    this.current = st;
    let value: T;
    try {
      value = fn(new Edit(this));
      const touched = new Set(st.recs.map((r) => r.guid));
      for (const c of this.checks) { const why = c(touched); if (why) throw new Refused(why); }
    } catch (e) {
      for (let i = st.recs.length - 1; i >= 0; i--) this.apply(st.recs[i], false);
      this.current = null;
      if (e instanceof Refused) return { ok: false, why: e.message };
      throw e;
    }
    this.current = null;
    if (st.recs.length) { this.done.push(st); this.undone.length = 0; }
    return { ok: true, value };
  }
  canUndo(): boolean { return this.done.length > 0; }
  canRedo(): boolean { return this.undone.length > 0; }
  undo(): StepInfo | null {
    const st = this.done.pop(); if (!st) return null;
    for (let i = st.recs.length - 1; i >= 0; i--) this.apply(st.recs[i], false);
    this.undone.push(st);
    return { label: st.label, touched: [...new Set(st.recs.map((r) => r.guid))] };
  }
  redo(): StepInfo | null {
    const st = this.undone.pop(); if (!st) return null;
    for (const r of st.recs) this.apply(r, true);
    this.done.push(st);
    return { label: st.label, touched: [...new Set(st.recs.map((r) => r.guid))] };
  }

  /** 记一笔并做掉。 */
  _do(r: Rec): void { if (!this.current) throw new Error("not inside an edit"); this.current.recs.push(r); this.apply(r, true); }
  _row(guid: string): Row | undefined { return this.rows.get(guid); }
  _quarantined(type: AssetType, guid: string): Row | undefined { return this.quarantined.find((q) => q.type === type && q.guid === guid); }
  _geoOf(guid: string): Geo { return this.geo(guid); }
  _mint(): string { return this.opts.mint(); }
  _snap(guid: string): Snap | null {
    const r = this.rows.get(guid); if (!r) return null;
    const lv = this.live.get(guid);
    const props = new Map<string, Json>();
    if (lv) for (const k of lv.order) props.set(k, this.columns.get(k)!.get(guid)!);
    return { row: { ...r, files: r.files.slice(), keys: r.keys.slice(), refs: r.refs.slice() }, props, order: lv ? lv.order.slice() : [], geo: this.geos.get(guid) ?? null, loaded: !!lv };
  }

  private apply(r: Rec, forward: boolean): void {
    const pick = <X>(b: X, a: X): X => (forward ? a : b);
    this.touchedFolders.add(r.k === "quarantine" ? r.row.folder : r.k === "asset" ? (r.before ?? r.after)!.row.folder : this.rows.get(r.guid)!.folder);
    if (r.k === "quarantine") {
      const at = this.quarantined.indexOf(r.row);
      if (forward && at >= 0) this.quarantined.splice(at, 1);
      else if (!forward && at < 0) this.quarantined.push(r.row);
      return;
    }
    if (r.k === "prop") this.setProp(r.guid, r.name, pick(r.before, r.after));
    else if (r.k === "item") {
      const list = (this.columns.get(r.name)?.get(r.guid) as Json[] | undefined)?.slice() ?? [];
      const was = pick(r.after, r.before), now = pick(r.before, r.after);
      if (was === undefined) list.splice(r.index, 0, now!);
      else if (now === undefined) list.splice(r.index, 1);
      else list[r.index] = now;
      this.setProp(r.guid, r.name, list);
    } else if (r.k === "asset") this.restore(r.guid, pick(r.before, r.after));
    else {
      const g = this.geo(r.guid), t = pick(r.before, r.after), m = pick(r.beforeMeta, r.afterMeta);
      if (t === undefined) g.columns.delete(r.name); else g.columns.set(r.name, t);
      if (m === undefined) delete g.meta[r.name]; else g.meta[r.name] = m;
      this.rows.get(r.guid)!.hasGeometry = g.columns.size > 0;
    }
  }
  private setProp(guid: string, name: string, v: Json | undefined): void {
    const lv = this.live.get(guid)!;
    if (v === undefined) { this.columns.get(name)?.delete(guid); lv.order = lv.order.filter((k) => k !== name); }
    else { this.col(name).set(guid, v); if (!lv.order.includes(name)) lv.order.push(name); }
    this.reindex(guid);
  }
  private reindex(guid: string): void {
    const r = this.rows.get(guid)!, p = this.propsOf(guid);
    r.keys = Object.keys(p);
    r.refs = r.keys.flatMap((k) => refsIn(k, p[k]));
    r.summary = this.opts.summarize?.(r.type, p);
  }
  private restore(guid: string, s: Snap | null): void {
    const lv = this.live.get(guid);
    if (lv) for (const k of lv.order) this.columns.get(k)?.delete(guid);
    this.live.delete(guid); this.geos.delete(guid); this.rows.delete(guid);
    if (!s) return;
    this.rows.set(guid, { ...s.row });
    if (s.loaded) {
      for (const [k, v] of s.props) this.col(k).set(guid, v);
      this.live.set(guid, { order: s.order.slice() });
    }
    if (s.geo) this.geos.set(guid, s.geo);
  }

  // ───────────── 存 ─────────────
  /** 文件头要不要写（新建的还没有文件头）。 */
  private manifestDirty = false;
  /** 存盘时删掉的文件夹的字节：撤销把它带回来之后，下次存盘照原样写回去（文件只有一份，删了就只剩这里；只给撤销用）。 */
  private readonly grave = new Map<string, Uint8Array>();
  /**
   * 存盘（第七节第 1 条 + 补刀第 7 条）：只看这次存盘以来碰过的 asset，跟文件里现在那份比；一样 = 不写。
   * 改过的版本加一、戳换新；没碰的原样抄；什么都没改 = 不换文件、不写文件头。换不成就抛，文件和内存都还是原来的。
   */
  async save(): Promise<{ readonly written: readonly string[] }> {
    const changed = new Map<string, Uint8Array | null>();
    const paths = new Set(this.file.paths());
    const now = async (p: string): Promise<Uint8Array | null> => { const c = changed.get(p); if (c !== undefined) return c; return paths.has(p) ? this.file.read(p) : null; };
    const bumps: { r: Row; version: number; etag: string }[] = [];
    const graveNew = new Map<string, Uint8Array>();
    for (const folder of [...this.touchedFolders].sort()) {
      const guid = folder.slice(WORKPIECE.length).split("/")[1];
      const r = this.rows.get(guid);
      if (!r || r.folder !== folder) {
        const q = this.quarantined.find((x) => x.folder === folder);
        if (q) { for (const f of q.files) if (!paths.has(f) && this.grave.has(f)) changed.set(f, this.grave.get(f)!); continue; }
        for (const p of paths) if (p.startsWith(folder)) { graveNew.set(p, await this.file.read(p)); changed.set(p, null); }
        continue;
      }
      for (const f of r.files) if (!paths.has(f) && this.grave.has(f)) changed.set(f, this.grave.get(f)!);
      const lv = this.live.get(guid);
      if (!lv) continue;
      const props = this.propsOf(guid), main = folder + ASSET_FILES[r.type], gp = folder + GEOMETRY_FILE;
      let fileText: string | null = null;
      const mb = await now(main);
      if (mb) { try { const j = JSON.parse(dec.decode(mb)); if (isObj(j)) { delete j.version; delete j.etag; fileText = canon(j); } } catch { fileText = null; } }
      const g = this.geos.get(guid);
      let geoBytes: Uint8Array | null | undefined;
      if (g) {
        const want = g.columns.size ? writeSafetensors(g.columns, g.meta) : null, have = await now(gp);
        const same = want === null ? have === null : have !== null && want.length === have.length && want.every((b, i) => b === have[i]);
        if (!same) geoBytes = want;
      }
      if (canon(props) === fileText && geoBytes === undefined) continue;
      const version = r.version + 1, etag = this.opts.mint();
      changed.set(main, enc.encode(JSON.stringify({ version, etag, ...props }, null, 2) + "\n"));
      if (geoBytes !== undefined) changed.set(gp, geoBytes);
      bumps.push({ r, version, etag });
    }
    if (!changed.size && !this.manifestDirty) { this.touchedFolders.clear(); return { written: [] }; }
    const m: JsonObject = { ...(this.manifest ?? {}), contract: CONTRACT, written_by: this.opts.writtenBy };
    if (!isObj(m.conventions)) m.conventions = {};
    changed.set(MANIFEST, enc.encode(JSON.stringify(m, null, 2) + "\n"));
    await this.file.replace(changed);
    this.manifest = m; this.manifestDirty = false; this.touchedFolders.clear();
    for (const [p, b] of graveNew) this.grave.set(p, b);
    const after = this.file.paths();
    for (const b of bumps) { b.r.version = b.version; b.r.etag = b.etag; b.r.files = after.filter((p) => p.startsWith(b.r.folder)); }
    return { written: bumps.map((b) => b.r.guid).sort() };
  }

  /** 新建一个 asset 的那一行（给 Edit 用）。 */
  _newRow(type: AssetType, guid: string): Row {
    return { guid, type, folder: `${WORKPIECE}${type}/${guid}/`, files: [], version: 0, etag: "", hasGeometry: false, keys: [], refs: [], summary: this.opts.summarize?.(type, {}), bad: null };
  }
  _types(): readonly AssetType[] { return TYPES; }
}

class Refused extends Error {}

/** 一步里能做的事。上层拿不到包里的路径。 */
export class Edit {
  private readonly s: AssetStore;
  constructor(s: AssetStore) { this.s = s; }
  private need(guid: string): void {
    const r = this.s._row(guid);
    if (!r) throw new Refused(`asset ${guid} is not found`);
    if (r.bad) throw new Refused(`asset ${guid} is unreadable: ${r.bad}`);
    if (!this.s.isLoaded(guid)) throw new Error(`asset ${guid} is not loaded (load it before the step)`);
  }
  /** 拒掉这一步（全部退回）。 */
  refuse(why: string): never { throw new Refused(why); }
  setProperty(guid: string, name: string, value: Json): void {
    this.need(guid);
    if (name === "version" || name === "etag") throw new Refused(`${name} is kept by the store, not a property`);
    this.s._do({ k: "prop", guid, name, before: this.s.property(guid, name), after: clone(value) });
  }
  removeProperty(guid: string, name: string): void {
    this.need(guid);
    const before = this.s.property(guid, name);
    if (before !== undefined) this.s._do({ k: "prop", guid, name, before, after: undefined });
  }
  /** 改列表里的一项：记这一项改之前和改之后。value = undefined 删掉这一项。 */
  setItem(guid: string, name: string, index: number, value: Json | undefined): void {
    this.need(guid);
    const list = this.s.property(guid, name);
    if (!Array.isArray(list) || index < 0 || index >= list.length) throw new Refused(`${name}[${index}] is not an item`);
    this.s._do({ k: "item", guid, name, index, before: list[index], after: clone(value) });
  }
  /** 在列表里插一项（property 没有 = 先成一张空列表）。 */
  insertItem(guid: string, name: string, index: number, value: Json): void {
    this.need(guid);
    let list = this.s.property(guid, name);
    if (list === undefined) { this.s._do({ k: "prop", guid, name, before: undefined, after: [] }); list = []; }
    if (!Array.isArray(list) || index < 0 || index > list.length) throw new Refused(`${name} has no slot ${index}`);
    this.s._do({ k: "item", guid, name, index, before: undefined, after: clone(value) });
  }
  /** 新建一个 asset（新的 GUID，版本从头算）。 */
  create(type: AssetType, props: JsonObject = {}): string {
    if (!this.s._types().includes(type)) throw new Refused(`${type} is not an asset type`);
    const guid = this.s._mint();
    if (this.s._row(guid)) throw new Refused(`minted GUID ${guid} is taken`);
    const row = this.s._newRow(type, guid);
    this.s._do({ k: "asset", guid, before: null, after: { row, props: new Map(), order: [], geo: { columns: new Map(), meta: {} }, loaded: true } });
    for (const [k, v] of Object.entries(props)) this.setProperty(guid, k, v);
    return guid;
  }
  /** 删一个 asset：删它的文件夹；指着它的地方变成找不到（第七节第 7 条）。读不懂的也能删。 */
  remove(guid: string): void {
    const before = this.s._snap(guid);
    if (!before) throw new Refused(`asset ${guid} is not found`);
    this.s._do({ k: "asset", guid, before, after: null });
  }
  /** 删一个被隔离的：按它在哪个类型的文件夹加 GUID 指定（定义第七之二节末尾）。 */
  removeQuarantined(type: AssetType, guid: string): void {
    const row = this.s._quarantined(type, guid);
    if (!row) throw new Refused(`${type}/${guid} is not quarantined`);
    this.s._do({ k: "quarantine", guid, row });
  }
  /** 加一列或者换掉一整列（种类 = 列名点前面那段；新种类 = 加一种）。meta = 这一列的说明（undefined = 不改）。 */
  setColumn(guid: string, name: string, t: Tensor, meta?: string): void {
    this.need(guid);
    const g = this.s._geoOf(guid);
    this.s._do({ k: "col", guid, name, before: g.columns.get(name), after: t, beforeMeta: g.meta[name], afterMeta: meta === undefined ? g.meta[name] : meta });
  }
  removeColumn(guid: string, name: string): void {
    this.need(guid);
    const g = this.s._geoOf(guid);
    if (g.columns.has(name)) this.s._do({ k: "col", guid, name, before: g.columns.get(name), after: undefined, beforeMeta: g.meta[name], afterMeta: undefined });
  }
  /** 拿掉一种图元：它的全部列。 */
  removeKind(guid: string, kind: string): void {
    this.need(guid);
    for (const n of [...this.s._geoOf(guid).columns.keys()]) if (kindOf(n) === kind) this.removeColumn(guid, n);
  }
  /** geometry 自己的说明（几何的种类等）。 */
  setGeometryMeta(guid: string, key: string, value: string | undefined): void {
    this.need(guid);
    const g = this.s._geoOf(guid);
    this.s._do({ k: "col", guid, name: key, before: undefined, after: undefined, beforeMeta: g.meta[key], afterMeta: value });
  }
  /** 加 n 个图元：这一种的每一列末尾加 n 格零。返回第一个新图元的编号。 */
  addElements(guid: string, kind: string, n: number): number {
    this.need(guid);
    const g = this.s._geoOf(guid);
    const names = [...g.columns.keys()].filter((c) => kindOf(c) === kind);
    if (!names.length) throw new Refused(`kind ${kind} has no columns`);
    const first = g.columns.get(names[0])!.shape[0];
    for (const c of names) {
      const t = g.columns.get(c)!, w = t.shape.slice(1).reduce((a, b) => a * b, 1);
      const data = new (t.data.constructor as new (n: number) => Tensor["data"])((first + n) * w);
      (data as Float64Array).set(t.data as Float64Array);
      this.setColumn(guid, c, { dtype: t.dtype, shape: [first + n, ...t.shape.slice(1)], data });
    }
    return first;
  }
  /** 删图元：这一种的每一列删掉这些行；别的列里指着这种图元的编号跟着挪。还有编号指着删掉的 = 拒（见施工记录）。 */
  removeElements(guid: string, kind: string, rows: readonly number[]): void {
    this.need(guid);
    const g = this.s._geoOf(guid), gone = new Set(rows), n = this.s.count(guid, kind);
    const map = new Int32Array(n); let k = 0;
    for (let i = 0; i < n; i++) map[i] = gone.has(i) ? -1 : k++;
    for (const [c, t] of [...g.columns]) {
      const w = t.shape.slice(1).reduce((a, b) => a * b, 1);
      let data = t.data, len = t.shape[0];
      if (kindOf(c) === kind) {
        const out = new (t.data.constructor as new (n: number) => Tensor["data"])(k * w); let o = 0;
        for (let i = 0; i < n; i++) if (map[i] >= 0) { for (let j = 0; j < w; j++) (out as Float64Array)[o * w + j] = (t.data as Float64Array)[i * w + j]; o++; }
        data = out; len = k;
      }
      if (indexOf(g.meta, c) === kind) {
        const out = (data as Int32Array).slice();
        for (let i = 0; i < out.length; i++) { const v = Number(out[i]); if (v < 0) continue; if (map[v] < 0) throw new Refused(`column ${c} still points at a removed ${kind}`); out[i] = map[v]; }
        data = out;
      }
      if (data !== t.data) this.setColumn(guid, c, { dtype: t.dtype, shape: [len, ...t.shape.slice(1)], data });
    }
  }
  /** 改一列里从 at 开始的值（按扁平的格算）。 */
  setValues(guid: string, name: string, at: number, values: ArrayLike<number>): void {
    this.need(guid);
    const t = this.s._geoOf(guid).columns.get(name);
    if (!t) throw new Refused(`no column ${name}`);
    if (at < 0 || at + values.length > t.data.length) throw new Refused(`${name}: values ${at}..${at + values.length} are outside the column`);
    const data = t.data.slice() as Float64Array;
    data.set(values, at);
    this.setColumn(guid, name, { dtype: t.dtype, shape: t.shape, data });
  }
}
