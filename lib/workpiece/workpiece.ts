// lib/workpiece/workpiece.ts —— 内存里的工件，和它与文件之间的一对纯函数（定义第四稿第三、四节）。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，刀一（工件））
// 三种容器（第三节第 13 条），都挂在 lib/undo-tables 的 Doc 上，同一步、同一条撤销线：
//   · JSON 的 property = props.ts JsonProps（每个 asset 一份：种类、property、戳、时刻）；
//   · 表 = Doc 的表块（几何：一种图元一张表，一列一个 attribute）；块的 id = 那个文件在包里的路径；
//   · 整块字节 = Doc 的字节块（图片、声音、不认识的文件，读不懂的和被隔离的整个文件夹）；块的 id = 路径。
// 改工件只有一条路：begin(命令) 拿到一步 → 写 → 落定 / 取消（第三节第 5 条）。落定前查 rules.ts 登记的规矩；落定时被改到的 asset 换成命令带来的戳和时刻。
// 撤销、重做也带着命令的时刻（第一节第 13 条）。不碰时钟、随机数、界面：新的 GUID、戳、时刻都写在命令里。
// 这一层不认识任何 property 的名字和图元的种类；按 asset 的种类只查一张数据表 TYPES（主文件叫什么、能不能带几何）。
import { Doc, type Block, type Changes, type Step, type TableDecl, type LoadTable } from "../undo-tables/index.ts";
import { readSafetensors, writeSafetensors, type Tensor } from "../binary-layout/index.ts";
import { JsonProps, type AssetJson, type Json, type PropChange } from "./props.ts";
import { RULES, type RuleProblem } from "./rules.ts";

/** 第二节第 2 条的名单：类型 = 放它的文件夹；主文件的名字；能不能带几何。加一行要 user 许可。 */
export const TYPES: Readonly<Record<string, { readonly main: string; readonly geometry: boolean }>> = Object.freeze({
  definitions: { main: "properties.json", geometry: true },
  materials: { main: "material.json", geometry: false },
  textures: { main: "texture.json", geometry: false },
  audio: { main: "audio.json", geometry: false },
  texts: { main: "text.json", geometry: false },
  layers: { main: "layer.json", geometry: false },
  imports: { main: "import.json", geometry: false },
  origins: { main: "origin.json", geometry: false },
});
const W = "workpiece/";
const GEO = "geometry.safetensors";
const folderOf = (type: string, guid: string): string => `${W}${type}/${guid}/`;

/** 一条命令：名字 + 参数 + 发起的人带来的戳和时刻。 */
export interface WpCommand { readonly name: string; readonly args?: unknown; readonly etag: string; readonly at: string }
/** 撤销、重做的命令：带着时刻。 */
export interface FlipCommand { readonly at: string }

/** 第一节第 11、15 条：读不懂的、被隔离的、不认识的，和几何读不懂的。 */
export interface Problem { readonly kind: "unreadable" | "quarantined" | "unknown" | "geometry"; readonly path: string; readonly guid: string | null; readonly detail: string }

/** 变动清单（第三节第 8 条）：这一下碰了哪些 asset、哪些 property、哪些表。 */
export interface WpChanges {
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo";
  readonly assets: readonly string[];
  readonly props: readonly PropChange[];
  readonly tables: Changes["tables"];
  readonly blocks: readonly string[];
}

export class RuleRefusedError extends Error {
  readonly problems: readonly RuleProblem[];
  constructor(problems: readonly RuleProblem[]) {
    super(`step refused by the rules: ${problems.slice(0, 3).map((p) => `${p.rule}: ${p.detail}`).join("; ")}${problems.length > 3 ? "; …" : ""}`);
    this.name = "RuleRefusedError";
    this.problems = problems;
  }
}

/** 一步：工件的唯一证件。 */
export class WpStep {
  readonly command: WpCommand;
  /** @internal */ readonly _s: Step;
  /** @internal */ readonly _wp: Workpiece;
  /** 这一段经表、字节写过的 asset（GUID）。 */
  /** @internal */ _blockTouched = new Set<string>();
  /** 这一段加进来的 asset。 */
  /** @internal */ _added = new Set<string>();
  /** @internal */ _refused = false;
  constructor(wp: Workpiece, s: Step, command: WpCommand) { this._wp = wp; this._s = s; this.command = command; }

  private _jw(what: string): void { if (this._refused) throw new Error("this step was refused; only cancel() is allowed"); this._wp.doc.containerWrite(this._s, this._wp.json, what); }

  /** 改一个 property（value = undefined：拿掉）。 */
  setProp(guid: string, name: string, value: Json | undefined): void {
    this._jw(`changing ${guid}.${name}`);
    this._wp.json.setProp(guid, name, value);
  }
  /** 加一个 asset（GUID 由发起的人铸好写在命令里）。几何、文件另加。 */
  addAsset(type: string, guid: string, props: Readonly<Record<string, Json>>): void {
    if (!TYPES[type]) throw new Error(`unknown asset type ${type}`);
    if (this._wp.json.assets.has(guid) || this._wp.folders(guid).length) throw new Error(`GUID ${guid} already has a folder`);
    this._jw(`adding ${guid}`);
    this._wp.json.addAsset({ guid, type, props: new Map(Object.entries(structuredClone(props) as Record<string, Json>)), etag: null, timestamp: null, geoMeta: null });
    this._added.add(guid);
  }
  /** 删一个 asset：它的 JSON、几何、文件一起，一步。 */
  removeAsset(guid: string): void {
    const a = this._wp.json.assets.get(guid);
    if (!a) throw new Error(`no asset ${guid}`);
    this._jw(`removing ${guid}`);
    const pre = folderOf(a.type, guid);
    for (const id of [...this._wp.doc.blocks.keys()]) if (id.startsWith(pre)) this._wp.doc.removeBlock(this._s, id);
    this._wp.json.removeAsset(guid);
  }
  /** 改几何的几格：一种图元（kind）的一列，rows 和 values 平铺（一行 width 个数）。 */
  setGeometry(guid: string, kind: string, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void {
    if (this._refused) throw new Error("this step was refused; only cancel() is allowed");
    const a = this._wp.json.assets.get(guid);
    if (!a) throw new Error(`no asset ${guid}`);
    const b = this._wp.doc.block(folderOf(a.type, guid) + GEO);
    if (!b || b.bytes) throw new Error(`asset ${guid} has no readable geometry`);
    const t = b.tables.get(kind);
    if (!t) throw new Error(`geometry of ${guid} has no ${kind}`);
    t.setMany(this._s, column, rows, values);
    this._blockTouched.add(guid);
  }
  /** 删一个读不懂的 / 被隔离的 / 不认识的文件夹或文件（第一节第 11 条；第九节：人能删）。删掉重复里的一个，剩下那个当场读进来。 */
  removeRaw(path: string): void {
    if (this._refused) throw new Error("this step was refused; only cancel() is allowed");
    const ids = [...this._wp.doc.blocks.values()].filter((b) => b.kind === "raw" && (b.id === path || b.id.startsWith(path.endsWith("/") ? path : path + "/"))).map((b) => b.id);
    if (!ids.length) throw new Error(`nothing unreadable, quarantined or unknown at ${path}`);
    for (const id of ids) this._wp.doc.removeBlock(this._s, id);
    const m = /^workpiece\/([^/]+)\/([^/]+)\/?$/.exec(path);
    if (!m) return;
    const guid = m[2];
    const left = this._wp.folders(guid);
    if (left.length !== 1 || this._wp.json.assets.has(guid)) return;
    // 剩下的那一个：和重新打开这份文件得到的样子一样（第九节）
    const [type, files] = left[0];
    const r = parseFolder(type, guid, files);
    if (!r.asset) return;
    for (const id of [...this._wp.doc.blocks.keys()]) if (id.startsWith(folderOf(type, guid))) this._wp.doc.removeBlock(this._s, id);
    this._jw(`recovering ${guid}`);
    this._wp.json.addAsset(r.asset, true);
    this._wp._placeFiles(this._s, type, guid, files, r, true);
    // 不盖新戳：它的内容没变（第一节第 13 条），只是又能读了；存盘时照内存写、戳还是文件里那个
  }
  /** 退回这一步开始时的样子，这一步还开着（预演）。 */
  rewind(): WpChanges { const before = this._wp.json.touchedThisSegment(); const ch = this._s.rewind(); this._blockTouched.clear(); this._added.clear(); this._refused = false; return this._wp._changes("rewind", ch, before); }
  /** 落定。规矩不过 = RuleRefusedError，只剩取消。 */
  commit(opts?: { label?: string }): WpChanges { return this._wp._commit(this, opts); }
  cancel(): WpChanges { const before = this._wp.json.touchedThisSegment(); const ch = this._s.cancel(); this._wp._open = null; return this._wp._changes("cancel", ch, before); }
}

export interface WorkpieceOptions { readonly quotaBytes?: number; readonly devChecks?: boolean }

export class Workpiece {
  readonly doc: Doc;
  readonly json = new JsonProps();
  /** 工件外面的：文件头、工作台、缓存、缩略图（原样带着）。 */
  readonly outside = new Map<string, Uint8Array>();
  /** 上次存盘（或打开）时每个 asset 的戳；没有 = 那时没有它。 */
  private _saved = new Map<string, string | null>();
  private _savedRaw = new Set<string>();
  /** @internal */ _open: WpStep | null = null;
  private _listeners: ((c: WpChanges) => void)[] = [];

  constructor(opts: WorkpieceOptions = {}) {
    this.doc = new Doc({ devChecks: !!opts.devChecks, quotaBytes: opts.quotaBytes });
    this.doc.attach(this.json);
  }

  // —— 读 ——
  asset(guid: string): { readonly type: string; readonly props: ReadonlyMap<string, Json>; readonly etag: string | null; readonly timestamp: string | null } | undefined { return this.json.assets.get(guid); }
  geometry(guid: string): Block | undefined { const a = this.json.assets.get(guid); return a ? this.doc.block(folderOf(a.type, guid) + GEO) : undefined; }
  /** 一个 GUID 在包里的全部文件夹（自己的和读不懂的、被隔离的）：[类型, 文件名 → 字节]。 */
  folders(guid: string): [string, Map<string, Uint8Array>][] {
    const out = new Map<string, Map<string, Uint8Array>>();
    for (const b of this.doc.blocks.values()) {
      const m = /^workpiece\/([^/]+)\/([^/]+)\/(.+)$/.exec(b.id);
      if (!m || m[2] !== guid) continue;
      if (!out.has(m[1])) out.set(m[1], new Map());
      if (b.bytes) out.get(m[1])!.set(m[3], b.bytes);
    }
    const a = this.json.assets.get(guid);
    if (a && !out.has(a.type)) out.set(a.type, new Map());
    return [...out];
  }
  onChanges(cb: (c: WpChanges) => void): () => void { this._listeners.push(cb); return () => { this._listeners = this._listeners.filter((x) => x !== cb); }; }

  /** 毛病（现算，坏的只是那一处）：读不懂的、被隔离的、不认识的、几何读不懂的。 */
  problems(): Problem[] {
    const out: Problem[] = [];
    const rawFolders = new Map<string, Map<string, Uint8Array>>();
    for (const b of this.doc.blocks.values()) {
      if (b.kind !== "raw") continue;
      const m = /^workpiece\/([^/]+)\/([^/]+)\/(.+)$/.exec(b.id);
      if (!m || !TYPES[m[1]]) { out.push({ kind: "unknown", path: b.id, guid: null, detail: "not a known type folder" }); continue; }
      const key = `${m[1]}/${m[2]}`;
      if (!rawFolders.has(key)) rawFolders.set(key, new Map());
      rawFolders.get(key)!.set(m[3], b.bytes!);
    }
    const count = new Map<string, number>();
    for (const k of rawFolders.keys()) { const g = k.split("/")[1]; count.set(g, (count.get(g) ?? 0) + 1); }
    for (const [k, files] of rawFolders) {
      const [type, guid] = k.split("/");
      const path = `${W}${k}/`;
      if ((count.get(guid) ?? 0) > 1 || this.json.assets.has(guid)) out.push({ kind: "quarantined", path, guid, detail: "the same GUID has more than one folder" });
      else out.push({ kind: "unreadable", path, guid, detail: parseFolder(type, guid, files).problem ?? "unreadable" });
    }
    for (const a of this.json.assets.values()) {
      if (!TYPES[a.type].geometry) continue;
      const b = this.doc.block(folderOf(a.type, a.guid) + GEO);
      if (b && b.bytes) out.push({ kind: "geometry", path: b.id, guid: a.guid, detail: geometryProblem(b.bytes!) ?? "unreadable geometry" });
    }
    return out;
  }

  // —— 改 ——
  begin(command: WpCommand): WpStep {
    checkCmd(command);
    if (this._open) throw new Error(`a step is already open (${this._open.command.name})`);
    const s = this.doc.begin({ name: command.name, args: command.args });
    const st = new WpStep(this, s, command);
    this._open = st;
    return st;
  }
  /** @internal */
  _commit(st: WpStep, opts?: { label?: string }): WpChanges {
    if (this._open !== st) throw new Error("commit: the step is closed");
    const touched = new Set<string>();
    for (const a of this.json.changedThisSegment()) touched.add(a.guid);
    for (const g of st._blockTouched) if (this.json.assets.has(g)) touched.add(g);
    const problems: RuleProblem[] = [];
    for (const r of RULES) problems.push(...r.check({ wp: this, touched, added: st._added }));
    if (problems.length) { st._refused = true; throw new RuleRefusedError(problems); }
    // 被它改到的 asset 换成这条命令带来的戳和时刻（第一节第 13 条）
    for (const g of touched) { this.doc.containerWrite(st._s, this.json, `stamping ${g}`); this.json.setStamp(this.json.assets.get(g)!, st.command.etag, st.command.at); }
    const before = this.json.touchedThisSegment();
    const ch = st._s.commit({ label: opts?.label });
    this._open = null;
    return this._changes("commit", ch, before);
  }
  undo(cmd: FlipCommand): WpChanges | null { return this._flip("undo", cmd); }
  redo(cmd: FlipCommand): WpChanges | null { return this._flip("redo", cmd); }
  private _flip(dir: "undo" | "redo", cmd: FlipCommand): WpChanges | null {
    if (typeof cmd?.at !== "string" || !cmd.at) throw new Error(`${dir} needs the moment it was asked (at)`);
    this.json.flipMoment = cmd.at;
    this.json.lastFlip = [];
    try {
      const r = dir === "undo" ? this.doc.timeline.undo() : this.doc.timeline.redo();
      if (!r) return null;
      return this._changes(dir, r.changes, this.json.lastFlip);
    } finally { this.json.flipMoment = null; }
  }
  /** @internal */
  _changes(why: WpChanges["why"], ch: Changes, props: readonly PropChange[]): WpChanges {
    const assets = new Set<string>(props.map((p) => p.guid));
    const blocks: string[] = [];
    const ids = [...[...ch.tables.keys()].map((t) => t.block.id), ...ch.blocksAdded.map((x) => x.id), ...ch.blocksRemoved.map((x) => x.id)];
    for (const id of new Set(ids)) { blocks.push(id); const m = /^workpiece\/[^/]+\/([^/]+)\//.exec(id); if (m) assets.add(m[1]); }
    const out: WpChanges = { why, assets: [...assets], props, tables: ch.tables, blocks };
    for (const l of this._listeners) l(out);
    return out;
  }

  // —— 修改锁（第三节第 10 条）——
  get locked(): boolean { return this.doc.locked; }
  setLocked(v: boolean): void { this.doc.setLocked(v); }

  // —— 脏不脏（第三节第 7 条）：看戳 ——
  isDirty(): boolean {
    if (this.json.assets.size !== this._saved.size) return true;
    for (const a of this.json.assets.values()) { if (!this._saved.has(a.guid) || this._saved.get(a.guid) !== a.etag) return true; }
    const raw = [...this.doc.blocks.values()].filter((b) => b.kind === "raw").map((b) => b.id);
    if (raw.length !== this._savedRaw.size || raw.some((id) => !this._savedRaw.has(id))) return true;
    return false;
  }
  /** 存好了（或者刚打开）：记下每个 asset 的戳。不是一步，不进 undo history。 */
  markSaved(): void {
    this._saved = new Map([...this.json.assets.values()].map((a) => [a.guid, a.etag]));
    this._savedRaw = new Set([...this.doc.blocks.values()].filter((b) => b.kind === "raw").map((b) => b.id));
  }
  /** 上次存的戳（存盘那个函数用）。 */
  savedEtag(guid: string): string | null | undefined { return this._saved.get(guid); }

  /** @internal 一个能读的文件夹的几何和别的文件放进 Doc（读进来时 step = null = 装载；恢复被隔离的那个时在一步里）。 */
  _placeFiles(step: Step | null, type: string, guid: string, files: ReadonlyMap<string, Uint8Array>, r: Parsed, _inStep: boolean): void {
    const pre = folderOf(type, guid);
    for (const [name, bytes] of files) {
      if (name === TYPES[type].main) continue;
      const id = pre + name;
      if (name === GEO && r.geo) {
        if (step) this.doc.addLoadedBlock(step, id, "geometry", r.geo.decls, r.geo.data, "load");
        else this.doc.loadBlock(id, "geometry", r.geo.decls, r.geo.data, "load");
      } else if (step) this.doc.addBytesBlock(step, id, "file", bytes, "load");
      else this.doc.loadBytesBlock(id, "file", bytes, "load");
    }
  }
}

function checkCmd(c: WpCommand): void {
  if (!c || typeof c.name !== "string" || !c.name) throw new Error("a command needs a name");
  if (typeof c.etag !== "string" || !c.etag) throw new Error("a command brings its new etag (the one who sends it mints it)");
  if (typeof c.at !== "string" || !c.at) throw new Error("a command brings its moment (at)");
}

// ───────────── 一个文件夹 ─────────────

/** @internal */
export interface Parsed { asset: AssetJson | null; geo: { decls: TableDecl[]; data: Map<string, LoadTable> } | null; problem: string | null }
const dec = new TextDecoder("utf-8", { fatal: true }), enc = new TextEncoder();

/** 一个文件夹读成 asset（读不懂 = problem，asset = null）。几何读不懂只坏几何（geo = null，字节原样带着）。 */
export function parseFolder(type: string, guid: string, files: ReadonlyMap<string, Uint8Array>): Parsed {
  const T = TYPES[type];
  if (!T) return { asset: null, geo: null, problem: `unknown type ${type}` };
  const main = files.get(T.main);
  if (!main) return { asset: null, geo: null, problem: `no ${T.main} in a ${type} folder` };
  let v: unknown;
  try { v = JSON.parse(dec.decode(main)); } catch (e) { return { asset: null, geo: null, problem: `${T.main} is not valid JSON (${(e as Error).message})` }; }
  if (!v || typeof v !== "object" || Array.isArray(v)) return { asset: null, geo: null, problem: `${T.main} is not a JSON object` };
  const o = v as Record<string, Json>;
  if (o.etag !== undefined && typeof o.etag !== "string") return { asset: null, geo: null, problem: "etag is not a string" };
  if (o.timestamp !== undefined && typeof o.timestamp !== "string") return { asset: null, geo: null, problem: "timestamp is not a string" };
  const props = new Map<string, Json>();
  for (const [k, x] of Object.entries(o)) if (k !== "etag" && k !== "timestamp") props.set(k, x);
  let geo: Parsed["geo"] = null, geoMeta: Record<string, string> | null = null;
  const g = T.geometry ? files.get(GEO) : undefined;
  if (g) { const r = geometryTables(g); if (r) { geo = r.tables; geoMeta = r.meta; } }
  return { asset: { guid, type, props, etag: (o.etag as string | undefined) ?? null, timestamp: (o.timestamp as string | undefined) ?? null, geoMeta }, geo, problem: null };
}

const DT: Record<string, "f64" | "i32" | "u8"> = { F64: "f64", I32: "i32", U8: "u8" };
const TD: Record<string, "F64" | "I32" | "U8"> = { f64: "F64", i32: "I32", u8: "U8" };

function geometryProblem(bytes: Uint8Array): string | null { try { return geometryParse(bytes).problem; } catch (e) { return (e as Error).message; } }
function geometryTables(bytes: Uint8Array): { tables: NonNullable<Parsed["geo"]>; meta: Record<string, string> } | null {
  try { const r = geometryParse(bytes); return r.problem ? null : { tables: r.tables!, meta: r.meta! }; } catch { return null; }
}
/** 几何 → 一种图元一张表。第九节：各列一样长、`.has` 配得上、种类是 F64 / I32 / U8、一维或二维；不合 = 这一个定义的几何读不懂。 */
function geometryParse(bytes: Uint8Array): { problem: string | null; tables?: NonNullable<Parsed["geo"]>; meta?: Record<string, string> } {
  const { header, tensors } = readSafetensors(bytes);
  const kinds = new Map<string, Map<string, { t: Tensor; has: Tensor | null }>>();
  const names = [...tensors.keys()];
  for (const n of names) {
    const dot = n.indexOf(".");
    if (dot <= 0) return { problem: `column ${n} has no <kind>.<column> name` };
    if (n.endsWith(".has") && tensors.has(n.slice(0, -4))) continue;
    const kind = n.slice(0, dot), col = n.slice(dot + 1);
    if (col.includes(".")) return { problem: `column ${n}: names with more than two segments are not read in this cut` };
    if (!kinds.has(kind)) kinds.set(kind, new Map());
    kinds.get(kind)!.set(col, { t: tensors.get(n)!, has: tensors.get(n + ".has") ?? null });
  }
  const decls: TableDecl[] = [], data = new Map<string, LoadTable>();
  for (const [kind, cols] of kinds) {
    let rows = -1;
    const columns: TableDecl["columns"][number][] = [];
    const load = new Map<string, LoadTable["columns"] extends ReadonlyMap<string, infer C> ? C : never>();
    for (const [col, { t, has }] of cols) {
      const type = DT[t.dtype];
      if (!type) return { problem: `column ${kind}.${col} is ${t.dtype}; this cut reads F64 / I32 / U8` };
      if (t.shape.length < 1 || t.shape.length > 2) return { problem: `column ${kind}.${col} has rank ${t.shape.length}` };
      const n = t.shape[0], w = t.shape.length === 2 ? t.shape[1] : 1;
      if (rows >= 0 && n !== rows) return { problem: `${kind} columns differ in length (${rows} vs ${n} at ${col})` };
      rows = n;
      if (has && (has.dtype !== "U8" || has.shape.length !== 1 || has.shape[0] !== n)) return { problem: `${kind}.${col}.has does not match ${kind}.${col}` };
      let cm: Record<string, unknown> = {};
      const m = header.meta[`${kind}.${col}`];
      if (m !== undefined) { try { const x = JSON.parse(m); if (x && typeof x === "object") cm = x; } catch { /* 说明读不懂：照原样留在 meta 里写回 */ } }
      columns.push({ name: col, type, ...(w !== 1 ? { width: w } : {}), ...(has ? { optional: true } : {}), meta: { ...cm, rank: t.shape.length } });
      load.set(col, { num: t.data as Float64Array | Int32Array | Uint8Array, ...(has ? { has: has.data as Uint8Array } : {}), token: "load" });
    }
    decls.push({ name: kind, guid: false, columns });
    data.set(kind, { rows: Math.max(rows, 0), columns: load, rowsToken: "load" });
  }
  return { problem: null, tables: { decls, data }, meta: { ...header.meta } };
}

/** 表 → 几何的字节（列说明照读进来时的那份写回）。 */
function geometryBytes(b: Block, meta: Readonly<Record<string, string>> | null): Uint8Array {
  const out = new Map<string, Tensor>();
  for (const t of b.tables!.values()) {
    const n = t.end;
    for (const c of t.columns) {
      const w = c.width ?? 1, src = t.col(c.name);
      const xs = Array.prototype.slice.call(src, 0, n * w) as number[];
      const dtype = TD[c.type];
      const data = dtype === "F64" ? Float64Array.from(xs) : dtype === "I32" ? Int32Array.from(xs) : Uint8Array.from(xs);
      const rank = (c.meta?.rank as number | undefined) ?? (w === 1 ? 1 : 2);
      out.set(`${t.name}.${c.name}`, { dtype, shape: rank === 1 ? [n] : [n, w], data });
      if (c.optional) out.set(`${t.name}.${c.name}.has`, { dtype: "U8", shape: [n], data: Uint8Array.from(Array.prototype.slice.call(t.has(c.name), 0, n) as number[]) });
    }
  }
  return writeSafetensors(out, meta ?? {});
}

// ───────────── 一对纯函数（第四节）─────────────

/** 文件的字节（包里的路径 → 字节）变成工件。打开之后不再回文件里取东西。 */
export function readWorkpiece(files: ReadonlyMap<string, Uint8Array>, opts: WorkpieceOptions = {}): Workpiece {
  const wp = new Workpiece(opts);
  const groups = new Map<string, Map<string, Uint8Array>>();
  const loose: [string, Uint8Array][] = [];
  for (const [p, bytes] of files) {
    if (!p.startsWith(W)) { wp.outside.set(p, bytes); continue; }
    const m = /^workpiece\/([^/]+)\/([^/]+)\/(.+)$/.exec(p);
    if (!m || !TYPES[m[1]]) { loose.push([p, bytes]); continue; }
    const key = `${m[1]}/${m[2]}`;
    if (!groups.has(key)) groups.set(key, new Map());
    groups.get(key)!.set(m[3], bytes);
  }
  const perGuid = new Map<string, number>();
  for (const k of groups.keys()) { const g = k.split("/")[1]; perGuid.set(g, (perGuid.get(g) ?? 0) + 1); }
  for (const [k, fs] of [...groups].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const [type, guid] = k.split("/");
    const r = (perGuid.get(guid) ?? 0) > 1 ? null : parseFolder(type, guid, fs);
    if (!r || !r.asset) { for (const [name, bytes] of fs) wp.doc.loadBytesBlock(`${W}${k}/${name}`, "raw", bytes, "load"); continue; }
    wp.json.load(r.asset);
    wp._placeFiles(null, type, guid, fs, r, false);
  }
  for (const [p, bytes] of loose) wp.doc.loadBytesBlock(p, "raw", bytes, "load");
  wp.markSaved();
  return wp;
}

/**
 * 工件变成文件的字节。base = 文件现在的那一份（打开或上次存的）：戳和上次存的一样的 asset 原样抄它的字节（第一节第 13 条：不写），
 * 不一样的整个重新写。没有 base（新文件）= 全部照内存写。存盘不铸任何东西。
 */
export function writeWorkpiece(wp: Workpiece, base: ReadonlyMap<string, Uint8Array> | null, writtenBy: string): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (const [p, b] of wp.outside) out.set(p, b);
  if (!out.has("manifest.json")) out.set("manifest.json", enc.encode(JSON.stringify({ contract: 7, written_by: writtenBy, conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" } }, null, 2) + "\n"));
  const baseByFolder = new Map<string, [string, Uint8Array][]>();
  if (base) for (const [p, b] of base) { const m = /^(workpiece\/[^/]+\/[^/]+\/)/.exec(p); if (m) { if (!baseByFolder.has(m[1])) baseByFolder.set(m[1], []); baseByFolder.get(m[1])!.push([p, b]); } }
  const done = new Set<string>();
  for (const a of wp.json.assets.values()) {
    const pre = folderOf(a.type, a.guid);
    const fromBase = base && baseByFolder.has(pre) && wp.savedEtag(a.guid) !== undefined && wp.savedEtag(a.guid) === a.etag;
    if (fromBase) { for (const [p, b] of baseByFolder.get(pre)!) out.set(p, b); done.add(pre); continue; }
    const o: Record<string, Json> = {};
    if (a.etag !== null) o.etag = a.etag;
    if (a.timestamp !== null) o.timestamp = a.timestamp;
    for (const [k, v] of a.props) o[k] = v;
    out.set(pre + TYPES[a.type].main, enc.encode(JSON.stringify(o, null, 2) + "\n"));
  }
  for (const b of wp.doc.blocks.values()) {
    const m = /^(workpiece\/[^/]+\/[^/]+\/)/.exec(b.id);
    if (m && done.has(m[1])) continue;
    if (!b.bytes) { const g = /^workpiece\/[^/]+\/([^/]+)\//.exec(b.id)![1]; out.set(b.id, geometryBytes(b, wp.json.assets.get(g)?.geoMeta ?? null)); }
    else out.set(b.id, b.bytes!);
  }
  return out;
}
