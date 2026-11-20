// lib/workpiece/workpiece.ts —— 工件：一张表，行是 asset，列是五个 WorkpieceComponent（元、properties、attributes、blobs、embedded workpieces）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟，刀一）· 刀一之二 2026-11-20 整份重写（Claude Opus 5.5）：照定义第五稿第三、四节、接口文档第八节的签名。
//
// 耦合只在这一层，三处，都是单向的：
//   ① 加、删一个 asset：先改元，再叫四个管内容的把这一行交出来 / 放回去（放回去 = 撤销本身）。
//   ② 落定时换戳：问四个管内容的这一段碰了哪些 GUID，在元里给它们换上这一步铸的戳和时刻（一步一对，来源是构造时交进来的 Sources）。
//   ③ 落定前查规矩（rules.ts 的登记处）：不守 = 拒，什么都不写，这一步还开着（只能退回、改、再落定，或者取消）。
// 改工件只有一条路：begin 拿到一步，十一个动作都在这一步上。对上层的面是按行的只读的样子（asset(GUID)）。这一层不碰时钟、随机数、界面。
import { Doc, LockedError, type Step as DocStep, type TouchView } from "../undo-tables/index.ts";
import { Meta, type MetaRow } from "./meta.ts";
import { Properties } from "./properties.ts";
import { Attributes, type NewColumn } from "./attributes.ts";
import { Blobs, type BlobValue } from "./blobs.ts";
import { Embedded, type EmbeddedKind, type Slot } from "./embedded.ts";
import { RULES, TYPES, geometryProblems, type RuleProblem } from "./rules.ts";
import { formatObject, parseGeometry, writeGeometry } from "./codec.ts";
import { deepFreeze } from "./keyed.ts";
import type { Changes, Command, Geometry, Guid, Json, Sources } from "./types.ts";

export const CONTRACT = 7;

export interface Asset {
  readonly guid: Guid; readonly type: string;
  readonly etag: string | null; readonly timestamp: string | null;
  readonly imported: Json | null;
  property(name: string): Json | undefined;
  propertyNames(): readonly string[];
  readonly geometry: Geometry | null;
  readonly blob: { readonly format: string; readonly bytes: Uint8Array } | null;
  readonly embedded: { readonly format: string; readonly state: "folded" | "unfolding" | "unfolded" } | null;
}
export interface HistoryEntry { readonly commands: readonly Command[]; readonly etag: string; readonly at: string }
export interface WorkpieceOptions {
  readonly sources: Sources;
  readonly embedded?: readonly EmbeddedKind[];
  /** undo history 的配额（字节）。 */
  readonly quotaBytes?: number;
  /** need list 以外最多留几份摊开着。 */
  readonly cap?: number;
}
export interface Problem { readonly at: string; readonly reason: string }

export class RuleRefusedError extends Error {
  readonly problems: readonly RuleProblem[];
  constructor(problems: readonly RuleProblem[]) {
    super(`commit refused: ${problems.slice(0, 3).map((p) => `${p.rule} ${p.guid}: ${p.detail}`).join("; ")}`);
    this.name = "RuleRefusedError"; this.problems = problems;
  }
}
export class OpenRefusedError extends Error {
  readonly problems: readonly Problem[];
  constructor(why: string, problems: readonly Problem[]) {
    super(`${why}: ${problems.map((p) => `${p.at} (${p.reason})`).join("; ")}`);
    this.name = "OpenRefusedError"; this.problems = problems;
  }
}

const RESERVED = new Set(["_etag", "_timestamp"]);
const GUID_RE = /^[^/\u0000]+$/;

// ───────────── 里面：工件这一层的东西都在 Core 上，对外只露 Workpiece 和 Step ─────────────

class Core {
  readonly doc: Doc;
  readonly meta: Meta;
  readonly props: Properties;
  readonly attrs: Attributes;
  readonly blobs: Blobs;
  readonly emb: Embedded;
  readonly sources: Sources;
  readonly cap: number;
  manifest: { conventions: Json; writtenBy: Json } = { conventions: {}, writtenBy: "" };
  step: StepImpl | null = null;
  stamps = new Map<number, { etag: string; at: string }>();
  saved = new Map<string, string | null>();
  /** 嵌着的那份手上的字节对应的是哪一个戳。 */
  encoded = new Map<string, string | null>();
  need = new Set<string>();
  clock = 0;
  listeners = new Set<(c: Changes) => void>();

  constructor(o: WorkpieceOptions) {
    this.doc = new Doc({ devChecks: false, quotaBytes: o.quotaBytes, onTokenLeak: () => {} });
    this.meta = new Meta(this.doc);
    this.props = new Properties(this.doc);
    this.attrs = new Attributes(this.doc);
    this.blobs = new Blobs(this.doc);
    this.emb = new Embedded(this.doc, o.embedded ?? []);
    this.emb.onRefsDropped = () => queueMicrotask(() => this.settle());
    this.sources = o.sources;
    this.cap = o.cap ?? 8;
  }

  asset(guid: Guid): Asset | undefined {
    const m = this.meta.get(guid);
    if (!m) return undefined;
    const props = this.props.get(guid) ?? [];
    const b = this.blobs.get(guid), s = this.emb.get(guid);
    return Object.freeze({
      guid, type: m.type, etag: m.etag, timestamp: m.timestamp, imported: m.imported,
      property: (n: string) => props.find(([k]) => k === n)?.[1],
      propertyNames: () => props.map(([k]) => k),
      geometry: this.attrs.view(guid),
      blob: b ? Object.freeze({ format: b.format, bytes: b.bytes.slice() }) : null,
      embedded: s ? Object.freeze({ format: s.format, state: s.state }) : null,
    });
  }

  /** 这一段里：加进来的、拿掉的、内容变了的（不含加进来的）。 */
  touchedNow(): { added: Guid[]; removed: Guid[]; changed: Guid[] } {
    const added: Guid[] = [], removed: Guid[] = [], other = new Set<Guid>();
    for (const g of this.meta.changed()) {
      const now = this.meta.get(g), was = this.meta.before(g);
      if (now && !was) added.push(g); else if (!now && was) removed.push(g); else other.add(g);
    }
    for (const g of [...this.props.changed(), ...this.attrs.touched(), ...this.blobs.changed(), ...this.emb.contentTouched()]) other.add(g);
    const skip = new Set([...added, ...removed]);
    return { added, removed, changed: [...other].filter((g) => !skip.has(g) && this.meta.has(g)) };
  }

  emit(c: Changes): Changes { for (const cb of [...this.listeners]) cb(c); return c; }

  flipChanges(why: "undo" | "redo", tablesTouched: Iterable<string>): Changes {
    const added: Guid[] = [], removed: Guid[] = [], other = new Set<Guid>(tablesTouched);
    for (const f of this.meta.lastFlip) {
      if (f.after && !f.before) added.push(f.key); else if (!f.after && f.before) removed.push(f.key); else other.add(f.key);
    }
    for (const c of [this.props, this.attrs.notes, this.blobs] as const) for (const f of c.lastFlip) other.add(f.key);
    for (const g of this.emb.lastFlip) other.add(g);
    const skip = new Set([...added, ...removed]);
    return { why, added, removed, changed: [...other].filter((g) => !skip.has(g) && this.meta.has(g)) };
  }
  clearFlips(): void { this.meta.lastFlip = []; this.props.lastFlip = []; this.attrs.notes.lastFlip = []; this.blobs.lastFlip = []; this.emb.lastFlip = []; }

  flip(dir: "undo" | "redo"): Changes | null {
    if (this.step) throw new Error(`${dir}: a step is open; commit or cancel it first`);
    this.clearFlips();
    const r = dir === "undo" ? this.doc.timeline.undo() : this.doc.timeline.redo();
    if (!r) return null;
    const tables = [...r.changes.tables.keys()].map((t) => t.block.id.split("\u0000")[0]);
    const c = this.flipChanges(dir, tables);
    this.emit(c);
    this.settle();
    return c;
  }

  // —— 嵌着的工件：need list、摊开、折回、上限 ——
  setNeed(guids: Iterable<Guid>): void {
    this.need = new Set(guids);
    for (const g of this.need) {
      const s = this.emb.get(g);
      if (!s) continue;
      s.used = ++this.clock;
      if (s.state === "folded") void this.emb.unfold(s).then(() => this.settle());
    }
    this.settle();
  }
  settle(): void {
    for (const s of this.emb.slots()) if (s.state === "unfolded" && !this.emb.isOpen(s) && !this.need.has(s.guid) && s.refs === 0) this.release(s);
    for (;;) {
      const kept = [...this.emb.slots()].filter((s) => s.state === "unfolded" && !this.need.has(s.guid) && !this.emb.isOpen(s));
      if (kept.length <= this.cap) return;
      const lru = kept.sort((a, b) => a.used - b.used)[0];
      while (lru.refs > 0 && this.doc.timeline.dropOldest()) { /* 挤掉最老的一步，直到它不再被 history 用着 */ }
      if (lru.refs > 0) return;
      this.release(lru);
    }
  }
  release(s: Slot): void {
    const etag = this.meta.get(s.guid)?.etag ?? null;
    const changed = this.encoded.get(s.guid) !== etag;
    this.emb.release(s, changed);
    this.encoded.set(s.guid, etag);
  }
}

class StepImpl {
  readonly #core: Core;
  readonly #ds: DocStep;
  readonly #command: Command;
  #open = true;
  constructor(core: Core, ds: DocStep, command: Command) { this.#core = core; this.#ds = ds; this.#command = command; }

  #live(what: string): Core { if (!this.#open) throw new Error(`${what}: this step is over (committed or cancelled)`); return this.#core; }
  #row(what: string, guid: Guid): MetaRow { const c = this.#live(what), m = c.meta.get(guid); if (!m) throw new Error(`${what}: no asset ${guid}`); return m; }

  addAsset(type: string, guid: Guid, properties: Readonly<Record<string, Json>> = {}): void {
    const c = this.#live("addAsset");
    if (!TYPES[type]) throw new Error(`addAsset: unknown type ${type}`);
    if (typeof guid !== "string" || !GUID_RE.test(guid)) throw new Error(`addAsset: bad GUID ${String(guid)}`);
    if (c.meta.has(guid)) throw new Error(`addAsset: ${guid} already exists`);
    for (const k of Object.keys(properties)) if (RESERVED.has(k)) throw new Error(`addAsset: ${k} is not a property; it follows the step`);
    c.meta.write(this.#ds, guid, Object.freeze({ type, etag: null, timestamp: null, imported: null }));
    c.props.write(this.#ds, guid, Properties.list(Object.entries(properties)));
  }
  removeAsset(guid: Guid): void {
    this.#row("removeAsset", guid);
    const c = this.#core;
    c.meta.write(this.#ds, guid, undefined);
    c.props.write(this.#ds, guid, undefined);
    c.attrs.removeAll(this.#ds, guid);
    if (c.blobs.has(guid)) c.blobs.write(this.#ds, guid, undefined);
    c.emb.remove(this.#ds, guid);
  }
  setProperty(guid: Guid, name: string, value: Json | undefined): void {
    this.#row("setProperty", guid);
    if (RESERVED.has(name)) throw new Error(`setProperty: ${name} is not a property; it follows the step`);
    const c = this.#core;
    c.props.write(this.#ds, guid, Properties.with(c.props.get(guid) ?? [], name, value === undefined ? undefined : deepFreeze(structuredClone(value))));
  }
  addColumn(guid: Guid, kind: string, column: NewColumn): void { this.#row("addColumn", guid); this.#core.attrs.addColumn(this.#ds, guid, kind, column); }
  removeColumn(guid: Guid, kind: string, name: string): void { this.#row("removeColumn", guid); this.#core.attrs.removeColumn(this.#ds, guid, kind, name); }
  setNote(guid: Guid, where: "geometry" | { kind: string; column: string }, note: Json): void { this.#row("setNote", guid); this.#core.attrs.setNote(this.#ds, guid, where, note); }
  addRows(guid: Guid, kind: string, count: number): readonly number[] { this.#row("addRows", guid); return this.#core.attrs.addRows(this.#ds, guid, kind, count); }
  removeRows(guid: Guid, kind: string, rows: ArrayLike<number>): void { this.#row("removeRows", guid); this.#core.attrs.removeRows(this.#ds, guid, kind, rows); }
  setCells(guid: Guid, kind: string, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void { this.#row("setCells", guid); this.#core.attrs.setCells(this.#ds, guid, kind, column, rows, values); }
  touchCells(guid: Guid, kind: string, column: string, rows: ArrayLike<number>): TouchView { this.#row("touchCells", guid); return this.#core.attrs.touchCells(this.#ds, guid, kind, column, rows); }
  setBlob(guid: Guid, blob: { format: string; bytes: Uint8Array } | null): void {
    this.#row("setBlob", guid);
    const v: BlobValue | undefined = blob ? Object.freeze({ format: blob.format, bytes: blob.bytes.slice() }) : undefined;
    this.#core.blobs.write(this.#ds, guid, v);
  }
  inner(guid: Guid): unknown {
    this.#row("inner", guid);
    const c = this.#core;
    if (c.doc.locked) throw new LockedError(`changing embedded ${guid}`);
    const inner = c.emb.innerFor(this.#ds, guid, this.#command.name);
    c.emb.get(guid)!.used = ++c.clock;
    return inner;
  }

  rewind(): Changes {
    const c = this.#live("rewind");
    const t = c.touchedNow();
    c.emb.cancelInner();
    this.#ds.rewind();
    c.attrs.endSegment();
    return c.emit({ why: "rewind", ...t });
  }
  cancel(): Changes {
    const c = this.#live("cancel");
    const t = c.touchedNow();
    c.emb.cancelInner();
    this.#ds.cancel();
    c.attrs.endSegment();
    this.#open = false; c.step = null;
    const out = c.emit({ why: "cancel", ...t });
    c.settle();
    return out;
  }
  commit(): Changes {
    const c = this.#live("commit");
    // ③ 规矩：这一步改了的（里面开着令牌的也算碰过）
    const t0 = c.touchedNow();
    const touched = new Set<Guid>([...t0.added, ...t0.changed, ...c.emb.innerTouched()]);
    for (const s of c.emb.slots()) if (c.emb.isOpen(s)) touched.add(s.guid);
    const problems: RuleProblem[] = [];
    const ctx = { asset: (g: Guid) => c.asset(g), touched, added: new Set(t0.added) };
    for (const r of RULES) problems.push(...r.check(ctx));
    if (problems.length) throw new RuleRefusedError(problems);
    // 里面的先落定（封好的步交到 embedded 那一格）
    c.emb.commitInner();
    // ② 换戳
    const t = c.touchedNow();
    const stampOn = [...t.added, ...t.changed];
    let stamp: { etag: string; at: string } | null = null;
    if (stampOn.length) {
      stamp = { etag: c.sources.mintEtag(), at: c.sources.now() };
      for (const g of stampOn) c.meta.write(this.#ds, g, Object.freeze({ ...c.meta.get(g)!, etag: stamp.etag, timestamp: stamp.at }));
    }
    const before = c.doc.timeline.peek("undo")?.id;
    this.#ds.commit();
    const top = c.doc.timeline.peek("undo");
    if (stamp && top && top.id !== before) c.stamps.set(top.id, stamp);
    c.attrs.endSegment();
    this.#open = false; c.step = null;
    const out = c.emit({ why: "commit", ...t });
    c.settle();
    return out;
  }
}

/** 一步：十一个动作 + 退回、落定、取消。只能从 Workpiece.begin 拿到。 */
export type Step = Pick<StepImpl, "addAsset" | "removeAsset" | "setProperty" | "addColumn" | "removeColumn" | "setNote" | "addRows" | "removeRows" | "setCells" | "touchCells" | "setBlob" | "inner" | "rewind" | "commit" | "cancel">;

const CORE = new WeakMap<Workpiece, Core>();

export class Workpiece {
  constructor(core: unknown) {
    if (!(core instanceof Core)) throw new Error("a workpiece only comes from open()");
    CORE.set(this, core);
  }
  #c(): Core { return CORE.get(this)!; }
  asset(guid: Guid): Asset | undefined { return this.#c().asset(guid); }
  *assets(): Iterable<Asset> { const c = this.#c(); for (const g of [...c.meta.keys()]) yield c.asset(g)!; }
  begin(command: Command): Step {
    const c = this.#c();
    if (!command || typeof command.name !== "string" || !command.name) throw new Error("begin: a command has a name");
    if (c.step) throw new Error("begin: a step is already open");
    const ds = c.doc.begin({ name: command.name, ...(command.args !== undefined ? { args: command.args as never } : {}) });
    c.step = new StepImpl(c, ds, command);
    return c.step;
  }
  undo(): Changes | null { return this.#c().flip("undo"); }
  redo(): Changes | null { return this.#c().flip("redo"); }
  get history(): readonly HistoryEntry[] {
    const c = this.#c();
    return c.doc.timeline.steps().map((s) => { const st = c.stamps.get(s.id); return Object.freeze({ commands: s.commands as readonly Command[], etag: st?.etag ?? "", at: st?.at ?? "" }); });
  }
  need(embedded: Iterable<Guid>): void { this.#c().setNeed(embedded); }
  embeddedState(guid: Guid): "folded" | "unfolding" | "unfolded" | undefined { return this.#c().emb.get(guid)?.state; }
  get locked(): boolean { return this.#c().doc.locked; }
  setLocked(v: boolean): void { this.#c().doc.setLocked(v); }
  isDirty(): boolean {
    const c = this.#c();
    for (const g of c.meta.keys()) if (!c.saved.has(g) || c.saved.get(g) !== c.meta.get(g)!.etag) return true;
    for (const g of c.saved.keys()) if (!c.meta.has(g)) return true;
    return false;
  }
  onChanges(cb: (c: Changes) => void): () => void { const c = this.#c(); c.listeners.add(cb); return () => { c.listeners.delete(cb); }; }
}

// ───────────── 进门：先检查（一次列全），再打开 ─────────────

const dec = new TextDecoder("utf-8", { fatal: true }), enc = new TextEncoder();

interface ParsedAsset {
  readonly type: string; readonly guid: Guid; readonly folder: string;
  readonly etag: string | null; readonly timestamp: string | null; readonly props: [string, Json][];
  readonly geometry: ReturnType<typeof parseGeometry> | null;
  readonly content: { readonly file: string; readonly format: string; readonly bytes: Uint8Array } | null;
}
interface Scan { ambiguous: Problem[]; droppable: Problem[]; assets: ParsedAsset[]; manifest: { conventions: Json; writtenBy: Json } | null }

function scan(files: ReadonlyMap<string, Uint8Array>): Scan {
  const ambiguous: Problem[] = [], droppable: Problem[] = [], assets: ParsedAsset[] = [];
  let manifest: Scan["manifest"] = null;
  const mb = files.get("manifest.json");
  if (!mb) ambiguous.push({ at: "manifest.json", reason: "the package has no manifest.json" });
  else {
    let m: unknown;
    try { m = JSON.parse(dec.decode(mb)); } catch { ambiguous.push({ at: "manifest.json", reason: "manifest.json is not JSON" }); }
    if (m !== undefined) {
      const o = m as { contract?: unknown; written_by?: Json; conventions?: Json };
      if (!o || typeof o !== "object" || typeof o.contract !== "number") ambiguous.push({ at: "manifest.json", reason: "manifest.json has no contract number" });
      else if (o.contract > CONTRACT) ambiguous.push({ at: "manifest.json", reason: `contract ${o.contract} is newer than this program (${CONTRACT})` });
      else if (o.contract !== CONTRACT) ambiguous.push({ at: "manifest.json", reason: `contract ${o.contract} is not ${CONTRACT}` });
      else manifest = { conventions: o.conventions ?? {}, writtenBy: o.written_by ?? "" };
    }
  }
  const folders = new Map<string, { type: string; guid: string; files: string[] }>();
  for (const p of [...files.keys()].sort()) {
    if (p === "manifest.json") continue;
    const m = /^workpiece\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(p);
    if (!m) { droppable.push({ at: p, reason: "a file this contract does not have" }); continue; }
    if (!TYPES[m[1]]) { droppable.push({ at: p, reason: `${m[1]} is not a type folder` }); continue; }
    const key = `workpiece/${m[1]}/${m[2]}/`;
    if (!folders.has(key)) folders.set(key, { type: m[1], guid: m[2], files: [] });
    folders.get(key)!.files.push(m[3]);
  }
  const byGuid = new Map<string, string[]>();
  for (const [k, f] of folders) { if (!byGuid.has(f.guid)) byGuid.set(f.guid, []); byGuid.get(f.guid)!.push(k); }
  for (const [g, ks] of byGuid) if (ks.length > 1) ambiguous.push({ at: ks.join(" + "), reason: `GUID ${g} has ${ks.length} folders` });
  for (const [folder, f] of folders) {
    const t = TYPES[f.type];
    const bad = (reason: string) => droppable.push({ at: folder, reason });
    if (!f.files.includes(t.main)) { bad(`no ${t.main}`); continue; }
    let obj: unknown;
    try { obj = JSON.parse(dec.decode(files.get(folder + t.main)!)); } catch { bad(`${t.main} is not JSON`); continue; }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) { bad(`${t.main} is not an object`); continue; }
    const o = obj as Record<string, Json>;
    if (o._etag !== undefined && typeof o._etag !== "string") { bad("_etag is not a string"); continue; }
    if (o._timestamp !== undefined && typeof o._timestamp !== "string") { bad("_timestamp is not a string"); continue; }
    let geometry: ParsedAsset["geometry"] = null, content: ParsedAsset["content"] = null, broken = false;
    const extras: string[] = [];
    for (const name of f.files) {
      if (name === t.main) continue;
      if (t.geometry && name === "geometry.safetensors") {
        try { geometry = parseGeometry(files.get(folder + name)!); } catch (e) { bad(`geometry: ${(e as Error).message}`); broken = true; break; }
        const ps = geometryProblems(geometry.view);
        if (ps.length) { bad(`geometry: ${ps[0]}`); broken = true; break; }
        continue;
      }
      const cm = t.content ? new RegExp(`^${t.content}\\.([^/]+)$`).exec(name) : null;
      if (cm && !content) { content = { file: name, format: cm[1], bytes: files.get(folder + name)! }; continue; }
      extras.push(name);
    }
    if (broken) continue;
    for (const x of extras) droppable.push({ at: folder + x, reason: `${f.type} folders do not have ${x}` });
    const props = Object.entries(o).filter(([k]) => !RESERVED.has(k)) as [string, Json][];
    assets.push({ type: f.type, guid: f.guid, folder, etag: (o._etag as string | undefined) ?? null, timestamp: (o._timestamp as string | undefined) ?? null, props, geometry, content });
  }
  return { ambiguous, droppable, assets, manifest };
}

/** 检查一次、列全：不开的（ambiguous）和丢掉就能开的（droppable）分开交出来。 */
export function inspect(files: ReadonlyMap<string, Uint8Array>): { readonly ambiguous: Problem[]; readonly droppable: Problem[] } {
  const s = scan(files);
  return { ambiguous: s.ambiguous, droppable: s.droppable };
}

/** 打开：还有 ambiguous、或者 droppable 里有没写进 drop 的 = 抛（什么都没打开）。 */
export function open(files: ReadonlyMap<string, Uint8Array>, drop: readonly string[], opts: WorkpieceOptions): Workpiece {
  const s = scan(files);
  if (s.ambiguous.length) throw new OpenRefusedError("cannot open", s.ambiguous);
  const d = new Set(drop);
  const left = s.droppable.filter((p) => !d.has(p.at));
  if (left.length) throw new OpenRefusedError("open needs these dropped first", left);
  const c = new Core(opts);
  c.manifest = s.manifest!;
  for (const a of s.assets) {
    c.meta.load(a.guid, Object.freeze({ type: a.type, etag: a.etag, timestamp: a.timestamp, imported: null }));
    c.props.load(a.guid, Properties.list(a.props));
    if (a.geometry) c.attrs.load(a.guid, a.geometry.notes, a.geometry.kinds);
    if (a.content) {
      if (c.emb.handles(a.content.format)) { c.emb.load(a.guid, a.content.format, a.content.bytes.slice()); c.encoded.set(a.guid, a.etag); }
      else c.blobs.load(a.guid, Object.freeze({ format: a.content.format, bytes: a.content.bytes.slice() }));
    }
    c.saved.set(a.guid, a.etag);
  }
  return new Workpiece(c);
}

// ───────────── 存盘：先钉（同步），再编（可以等）。从内存写，写法定死，不铸东西 ─────────────

const FROZEN = new WeakMap<object, { core: Core; files: [string, Uint8Array | Promise<Uint8Array>][]; stamps: Map<string, string | null> }>();
export type Frozen = { readonly __frozen: true };

export function freeze(wp: Workpiece, opts: { writtenBy?: string } = {}): Frozen {
  const c = CORE.get(wp);
  if (!c) throw new Error("freeze: not a workpiece");
  if (c.step) throw new Error("freeze: a step is open; commit or cancel it first");
  const files: [string, Uint8Array | Promise<Uint8Array>][] = [];
  files.push(["manifest.json", enc.encode(JSON.stringify({ contract: CONTRACT, written_by: opts.writtenBy ?? c.manifest.writtenBy, conventions: c.manifest.conventions }))]);
  const stamps = new Map<string, string | null>();
  const rows: [string, string][] = [];
  for (const g of c.meta.keys()) rows.push([`workpiece/${c.meta.get(g)!.type}/${g}/`, g]);
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  for (const [folder, g] of rows) {
    const m = c.meta.get(g)!, t = TYPES[m.type];
    stamps.set(g, m.etag);
    const head: [string, Json][] = [];
    if (m.etag !== null) head.push(["_etag", m.etag]);
    if (m.timestamp !== null) head.push(["_timestamp", m.timestamp]);
    const parts: [string, Uint8Array | Promise<Uint8Array>][] = [[folder + t.main, enc.encode(formatObject([...head, ...(c.props.get(g) ?? [])]))]];
    const geo = c.attrs.view(g);
    if (geo) parts.push([folder + "geometry.safetensors", writeGeometry(geo)]);
    const b = c.blobs.get(g);
    if (b) parts.push([`${folder}${t.content}.${b.format}`, b.bytes]);
    const s = c.emb.get(g);
    if (s) {
      if (s.state === "unfolded" && c.encoded.get(g) !== m.etag) { s.bytes = c.emb.encodeNow(s); c.encoded.set(g, m.etag); }
      parts.push([`${folder}${t.content}.${s.format}`, s.bytes]);
    }
    parts.sort((a, b2) => (a[0] < b2[0] ? -1 : 1));
    files.push(...parts);
  }
  const fr = Object.freeze({ __frozen: true as const });
  FROZEN.set(fr, { core: c, files, stamps });
  return fr;
}

export async function encode(frozen: Frozen): Promise<ReadonlyMap<string, Uint8Array>> {
  const f = FROZEN.get(frozen);
  if (!f) throw new Error("encode: not a frozen workpiece");
  const out = new Map<string, Uint8Array>();
  for (const [p, b] of f.files) out.set(p, await b);
  f.core.saved = new Map(f.stamps);
  return out;
}
