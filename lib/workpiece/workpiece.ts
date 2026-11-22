// lib/workpiece/workpiece.ts —— 工件：一张表，行是 asset，列是五个 WorkpieceComponent（元、properties、attributes、blobs、embedded workpieces）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟，刀一）· 刀一之二 2026-11-20 整份重写（Claude Opus 5.5）：照定义第五稿第三、四节、接口文档第八节的签名。
//
// 耦合只在这一层，三处，都是单向的：
//   ① 加、删一个 asset：先改元，再叫四个管内容的把这一行交出来 / 放回去（放回去 = 撤销本身）。
//   ② 落定时换戳：问四个管内容的这一段碰了哪些 GUID，在元里给它们换上这一步铸的戳和时刻（一步一对，来源是构造时交进来的 Sources）。
//   ③ 落定前查规矩（rules.ts 的登记处）：不守 = 拒，什么都不写，这一步还开着（只能退回、改、再落定，或者取消）。
// 第二刀（edited 2026-11-20 by Claude Opus 5.5）：各样数据各自的报法收成一个口（report → Collector）；落定换戳、清单、取消、退回、撤销、重做、openChanges 都从它出。
// 第七刀（edited 2026-11-21 by Claude Opus 5.5）：第七样数据工作台（进撤销、不存盘）、历史里一条的会话记号、试查 check()；
//   「清掉翻过的记账」「退到保存点前先准备」「只报翻过的」三处照 data() 的先后挨个问，不点名（施工单 2.1–2.4）。
// 改工件只有一条路：begin 拿到一步，十一个动作都在这一步上。对上层的面是按行的只读的样子（asset(GUID)）。这一层不碰时钟、随机数、界面。
import { Doc, LockedError, type Changes as DocChanges, type Step as DocStep, type TouchView } from "../undo-tables/index.ts";
import { Meta, type MetaRow } from "./meta.ts";
import { Properties } from "./properties.ts";
import { Attributes, type NewColumn } from "./attributes.ts";
import { Blobs, type BlobValue } from "./blobs.ts";
import { Embedded, type EmbeddedKind, type Slot } from "./embedded.ts";
import { RULES, TYPES, checkRules, type Rule, type RuleProblem, type RuleView } from "./rules.ts";
import { formatObject, parseGeometry, writeGeometry } from "./codec.ts";
import { Workbench, deepFreeze, type AssetData } from "./keyed.ts";
import { Collector, geometryNoteProblem, guidProblem, jsonValueProblem, propertyNameProblem } from "./report.ts";
import { Parts, parseParts, parseTransform, transformProblem, type CellColumn, type PartItem } from "./parts.ts";
import type { Changes, Command, Geometry, Guid, Json, PartsView, ReadonlyNumbers, ReportSink, RowsChange, Sources, Transform } from "./types.ts";
import { RefsGraph, type RefsView } from "./refs.ts";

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
  /** 这个定义的孩子的行号，按先后；没有 = 空的；文件里的 parts 认不出 = "unreadable"（那时它是一个普通 property）。 */
  readonly parts: ReadonlyNumbers | "unreadable";
}
export interface HistoryEntry {
  readonly commands: readonly Command[]; readonly etag: string; readonly at: string;
  /** 属于哪个会话（第七刀 2.2）；没写 = undefined。不进文件，工件不解释它。 */
  readonly session?: string;
}
export interface WorkpieceOptions {
  readonly sources: Sources;
  readonly embedded?: readonly EmbeddedKind[];
  /** undo history 的配额（字节）。 */
  readonly quotaBytes?: number;
  /** need list 以外最多留几份摊开着。 */
  readonly cap?: number;
  /** 留着的变动清单总共最多占这么多字节（估法见 changesBytes）。缺省 4 * 1024 * 1024。弥补刀第一段第 4 条（缺省是统筹定的；只管快慢，不管对错）。 */
  readonly logBytes?: number;
  /** 原样交给撤销库（开着 = 写了不该写的地方会被抓到；测试都开着）。 */
  readonly devChecks?: boolean;
  /** 上层递进来的规矩；和这一层自带的一起查（第三刀第三节）。 */
  readonly rules?: readonly Rule[];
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
const REPOINT = Symbol("repoint");

// ───────────── 里面：工件这一层的东西都在 Core 上，对外只露 Workpiece 和 Step ─────────────

/** 弥补刀第一段第 4 条：留着的清单按字节的预算留（原来写死的 32 份拿掉）。 */
const LOG_BYTES = 4 * 1024 * 1024;
/** 一份清单记进去时估的大小：行号数组的字节数，加名单里每一项 64（弥补刀第一段第 4 条）。 */
export function changesBytes(c: Changes): number {
  const arr = (xs: ReadonlyNumbers): number => ((xs as { byteLength?: number }).byteLength ?? xs.length * 8);
  const rows = (r: RowsChange): number => arr(r.rows) + arr(r.added) + arr(r.removed) + 64 * (r.columns.length + r.columnsAdded.length + r.columnsRemoved.length);
  let n = 64 * (c.added.length + c.removed.length + c.refs.length + c.changed.size);
  for (const a of c.changed.values()) {
    n += 64 * a.properties.length;
    if (a.geometry) for (const r of a.geometry.values()) n += 64 + rows(r);
  }
  if (c.parts) n += rows(c.parts);
  n += 64 * c.workbench.length;   // 第七刀 2.1 第 8 条：工作台一个名字算 64
  return n;
}
class Core {
  readonly doc: Doc;
  readonly meta: Meta;
  readonly props: Properties;
  readonly attrs: Attributes;
  readonly blobs: Blobs;
  readonly emb: Embedded;
  readonly parts: Parts;
  readonly wb: Workbench;
  readonly sources: Sources;
  readonly cap: number;
  readonly logBytes: number;
  manifest: { conventions: Json; writtenBy: Json } = { conventions: {}, writtenBy: "" };
  step: StepImpl | null = null;
  stamps = new Map<number, { etag: string; at: string }>();
  /** 历史里一条的会话记号（第七刀 2.2），键是时间线那一步的 id。 */
  sessions = new Map<number, string>();
  /** 第七刀第二段：落定进了一条历史就加一（撤销、重做、挤掉都不加）。 */
  historySeq = 0;
  saved = new Map<string, string | null>();
  /** 嵌着的那份手上的字节对应的是哪一个戳。 */
  encoded = new Map<string, string | null>();
  need = new Set<string>();
  clock = 0;
  /** 工件里面自己听的（依赖图）。外面的人不挂在这里：问 changeSeq / changesSince / openSeq（第五刀第二段）。 */
  listeners = new Set<(c: Changes) => void>();
  /** 第五刀第二段：打开时是 0；每落定、取消、撤销、重做加一（弥补刀第一段第 3 条：退回不加）。log = 留着的清单（按字节的预算），最后一份是第 changeSeq 份；logSize = 每一份估的大小。 */
  changeSeq = 0;
  readonly log: Changes[] = [];
  readonly logSize: number[] = [];
  logTotal = 0;
  /** 一步里每个改数据的动作、每次退回、里面每封好一步加一；落定、取消之后回 0。openCache = 这个号上收过的那份。 */
  openSeq = 0;
  openCache: { readonly seq: number; readonly changes: Changes } | null = null;
  /** 发一份清单：记进留存的那一串、叫里面听的。 */
  emit(changes: Changes): void {
    this.changeSeq++;
    const n = changesBytes(changes);
    this.log.push(changes); this.logSize.push(n); this.logTotal += n;
    while (this.logTotal > this.logBytes && this.log.length > 1) { this.log.shift(); this.logTotal -= this.logSize.shift()!; }   // 最新的一份不管多大都留着
    for (const cb of [...this.listeners]) cb(changes);
  }
  /** 弥补刀第一段第 3 条：退回只叫里面听的（依赖图），不进留着的那一串、changeSeq 不加。 */
  tell(changes: Changes): void { for (const cb of [...this.listeners]) cb(changes); }
  /** 一步结束（落定 / 取消）：开着的那一段的号回 0。 */
  closeOpen(): void { this.openSeq = 0; this.openCache = null; }
  graph: RefsGraph | null = null;

  /** 这一层自带的加上上层递进来的。 */
  readonly rules: readonly Rule[];
  readonly devChecks: boolean;
  constructor(o: WorkpieceOptions) {
    this.rules = [...RULES, ...(o.rules ?? [])]; this.devChecks = !!o.devChecks;
    this.doc = new Doc({ devChecks: !!o.devChecks, quotaBytes: o.quotaBytes, onTokenLeak: () => {} });
    this.meta = new Meta(this.doc);
    this.props = new Properties(this.doc);
    this.attrs = new Attributes(this.doc);
    this.blobs = new Blobs(this.doc);
    this.emb = new Embedded(this.doc, o.embedded ?? []);
    this.parts = new Parts(this.doc);
    this.wb = new Workbench(this.doc);
    this.emb.onRefsDropped = () => queueMicrotask(() => this.settle());
    this.emb.onInnerStep = () => { if (this.step) this.openSeq++; };
    this.sources = o.sources;
    this.cap = o.cap ?? 8;
    if (o.logBytes !== undefined && !(o.logBytes > 0)) throw new Error(`logBytes must be a positive number of bytes, got ${o.logBytes}`);
    this.logBytes = o.logBytes ?? LOG_BYTES;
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
      blob: b ? Object.freeze({ format: b.format, bytes: b.bytes }) : null,
      embedded: s ? Object.freeze({ format: s.format, state: s.state }) : null,
      parts: props.some(([k]) => k === "parts") ? "unreadable" as const : this.parts.rowsOf(guid),
    });
  }

  /** 这个 GUID 在每一样数据里指着谁（4.1；元、attributes、blobs、embedded 没有）。 */
  refsOf(g: Guid, out: (to: Guid, kind: string) => void): void { for (const d of this.data()) d.refs(g, out); }
  /** 规矩看到的工件（只读）。 */
  /** 第三刀之二第二节第 2 条：一次查规矩看到的是同一个时刻。refs 在这里补齐一次（落定前的图叠上 open 这份清单里引用的变动，叠一次），之后取多少次都是这一个对象，取它、读它都不收上报。
   *  open = null：没有开着的步（打开文件时）。 */
  ruleView(open: Changes | null): RuleView {
    const gr = this.graph!;
    gr.sync();
    if (open) gr.overlay(open.refs);
    return Object.freeze({ asset: (g: Guid) => this.asset(g), parts: this.parts, refs: gr as RefsView });
  }
  /** 依赖图读之前先补齐（2.3 第 2 条）。 */
  refs(): RefsGraph {
    const gr = this.graph!;
    if (this.step) gr.mark(this.collect("open", this.doc.openChanges()).changes);
    gr.sync();
    return gr;
  }
  /** 第二刀 2.1：问一次每一样数据，收成一份清单。docCh = 撤销库这一次发布（或者开着的这一段）的清单，几何那一样照它报。 */
  collect(why: Changes["why"], docCh: DocChanges | null): { changes: Changes; touched: Guid[] } {
    const col = this.ask(docCh), alive = (g: Guid) => this.meta.has(g);
    return { changes: col.changes(why, alive), touched: col.touched(alive) };
  }
  /** 六样数据各问一次，收进一个 Collector。 */
  ask(docCh: DocChanges | null): Collector {
    const col = new Collector();
    for (const d of this.data()) d.report(col, docCh);
    return col;
  }
  /** 第三刀之二第四节：固定的先后；收上报、数指着谁、照表改指、抄一份、删一个、清翻过的记账、退到保存点前准备、只报翻过的都按这个先后挨个问，不点名。第七刀：第七样 = 工作台。 */
  data(): readonly AssetData[] { return this._data ??= [this.meta, this.props, this.attrs, this.blobs, this.emb, this.parts, this.wb]; }
  private _data: readonly AssetData[] | null = null;
  /** 发一份清单：问上报 → 清掉翻过的记账 → 叫听的。 */
  publish(why: Changes["why"], docCh: DocChanges | null): Changes {
    const { changes } = this.collect(why, docCh);
    this.clearFlips();
    this.emit(changes);
    return changes;
  }
  clearFlips(): void { for (const d of this.data()) d.clearFlips(); }

  flip(dir: "undo" | "redo"): Changes | null {
    if (this.step) throw new Error(`${dir}: a step is open; commit or cancel it first`);
    this.clearFlips();
    const r = dir === "undo" ? this.doc.timeline.undo() : this.doc.timeline.redo();
    if (!r) return null;
    const c = this.publish(dir, r.changes);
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
  static core(s: StepImpl): Core { return s.#core; }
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
    const gp = guidProblem(guid); if (gp) throw new Error(`addAsset: ${gp}`);
    if (c.meta.has(guid)) throw new Error(`addAsset: ${guid} already exists`);
    for (const [k, v] of Object.entries(properties)) { const p = k === "parts" && parseParts(v) ? PARTS_NOT_A_PROPERTY : propertyProblem(k, v); if (p) throw new Error(`addAsset: ${p}`); }
    c.meta.write(this.#ds, guid, Object.freeze({ type, etag: null, timestamp: null, imported: null }));
    c.props.write(this.#ds, guid, Properties.list(Object.entries(properties)));
  }
  removeAsset(guid: Guid): void {
    this.#row("removeAsset", guid);
    for (const d of this.#core.data()) d.remove(this.#ds, guid);
  }
  setProperty(guid: Guid, name: string, value: Json | undefined): void {
    this.#row("setProperty", guid);
    // 第三刀第四节：parts 只归一边。没有部件、值认不出 = 普通 property；值认得出（空列表也算）、或者有部件 = 拒
    if (name === "parts" && this.#core.parts.rowsOf(guid).length) throw new Error(`setProperty: ${guid} has parts; ${PARTS_NOT_A_PROPERTY}`);
    if (name === "parts" && value !== undefined && parseParts(value)) throw new Error(`setProperty: this parts is readable; ${PARTS_NOT_A_PROPERTY}`);
    if (value !== undefined || arguments.length < 3) { const p = propertyProblem(name, value); if (p) throw new Error(`setProperty: ${p}`); }
    else { const p = propertyNameProblem(name); if (p) throw new Error(`setProperty: ${p}`); }
    const c = this.#core;
    c.props.write(this.#ds, guid, Properties.with(c.props.get(guid) ?? [], name, value === undefined ? undefined : deepFreeze(structuredClone(value))));
  }
  /** 加一个同类的 asset，每一样数据把 from 的东西抄给 to（4.2）：只抄一层；部件的 GUID 照抄；元不抄（戳落定时铸）。 */
  copyAsset(from: Guid, to: Guid): void {
    const m = this.#row("copyAsset", from), c = this.#core;
    const gp = guidProblem(to); if (gp) throw new Error(`copyAsset: ${gp}`);
    if (c.meta.has(to)) throw new Error(`copyAsset: ${to} already exists`);
    const s = c.emb.get(from);
    if (s && (s.token || (s.state === "unfolded" && c.encoded.get(from) !== m.etag))) throw new Error(`copyAsset: ${from} is unfolded and changed, so the bytes in hand are old; it can be copied once it is folded back`);
    for (const d of c.data()) d.copy(this.#ds, from, to);
  }
  /** repoint() 用（4.2）：照依赖图找出指着表里旧 GUID 的 asset，只改这些（within 之内）。 */
  [REPOINT](map: ReadonlyMap<Guid, Guid>, within?: Iterable<Guid>): void {
    const c = this.#live("repoint");
    for (const [a, b] of map) { const p = guidProblem(a) ?? guidProblem(b); if (p) throw new Error(`repoint: ${p}`); }
    const w = within ? new Set(within) : null, gr = c.refs(), who = new Set<Guid>();
    for (const old of map.keys()) for (const e of gr.to(old)) who.add(e.from);
    for (const g of who) {
      if ((w && !w.has(g)) || !c.meta.has(g)) continue;
      for (const d of c.data()) d.repoint(this.#ds, g, map);
    }
  }
  addColumn(guid: Guid, kind: string, column: NewColumn): void { this.#row("addColumn", guid); this.#core.attrs.addColumn(this.#ds, guid, kind, column); }
  removeColumn(guid: Guid, kind: string, name: string): void { this.#row("removeColumn", guid); this.#core.attrs.removeColumn(this.#ds, guid, kind, name); }
  setNote(guid: Guid, where: "geometry" | { kind: string; column: string }, note: Json): void { this.#row("setNote", guid); this.#core.attrs.setNote(this.#ds, guid, where, note); }
  addRows(guid: Guid, kind: string, count: number): readonly number[] { this.#row("addRows", guid); return this.#core.attrs.addRows(this.#ds, guid, kind, count); }
  removeRows(guid: Guid, kind: string, rows: ArrayLike<number>): void { this.#row("removeRows", guid); this.#core.attrs.removeRows(this.#ds, guid, kind, rows); }
  setCells(guid: Guid, kind: string, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void { this.#row("setCells", guid); this.#core.attrs.setCells(this.#ds, guid, kind, column, rows, values); }
  touchCells(guid: Guid, kind: string, column: string, rows: ArrayLike<number>): TouchView { this.#row("touchCells", guid); return this.#core.attrs.touchCells(this.#ds, guid, kind, column, rows); }
  /** 一种图元整块放进来：递进来的数组之后归工件；撤销 = 整块拿掉。 */
  addGeometryKind(guid: Guid, kind: string, rows: number, columns: readonly { info: NewColumn; data: ReadonlyNumbers; has?: ReadonlyNumbers }[]): void {
    this.#row("addGeometryKind", guid); this.#core.attrs.addGeometryKind(this.#ds, guid, kind, rows, columns);
  }
  /** 递进来的字节之后归工件（不拷）。 */
  /** 第三刀第四节：格式登记了内核的 = 收着的 embedded workpiece，没登记的 = blob；一个 asset 至多一份，放一样就把另一样拿掉；null = 拿掉现有的那一份。 */
  setBlob(guid: Guid, blob: { format: string; bytes: Uint8Array } | null): void {
    this.#row("setBlob", guid);
    const c = this.#core;
    if (blob && c.emb.handles(blob.format)) {
      if (c.blobs.get(guid)) c.blobs.write(this.#ds, guid, undefined);
      c.emb.put(this.#ds, guid, blob.format, blob.bytes);
      return;
    }
    if (c.emb.get(guid)) c.emb.remove(this.#ds, guid);
    const v: BlobValue | undefined = blob ? Object.freeze({ format: blob.format, bytes: blob.bytes }) : undefined;
    if (v || c.blobs.get(guid)) c.blobs.write(this.#ds, guid, v);
  }
  /** 第三刀第四节：部件这一项里别的普通键；不给值 = 拿掉；name 不许是 guid、of、override。 */
  setPartExtra(owner: Guid, part: Guid, name: string, value: Json | undefined): void {
    this.#owner("setPartExtra", owner);
    if (name === "guid" || name === "of" || name === "override") throw new Error(`setPartExtra: ${name} is not an extra key`);
    if (value !== undefined) { const p = jsonValueProblem(value, `extra ${name}`); if (p) throw new Error(`setPartExtra: ${p}`); }
    this.#core.parts.setExtra(this.#ds, owner, part, name, value === undefined ? undefined : structuredClone(value));
  }
  /** 工作台（第七刀 2.1）：按名字放一份 JSON；不给值 = 拿掉这个名字。值进门查能不能写成 JSON（查不过 = 抛，什么都没动），拷一份冻住。 */
  setWorkbench(name: string, value: Json | undefined): void {
    const c = this.#live("setWorkbench");
    if (typeof name !== "string" || !name) throw new Error(`setWorkbench: a name is a non-empty string, got ${JSON.stringify(name)}`);
    if (value === undefined) { if (c.wb.has(name)) c.wb.write(this.#ds, name, undefined); return; }
    const p = jsonValueProblem(value, `workbench ${name}`); if (p) throw new Error(`setWorkbench: ${p}`);
    c.wb.write(this.#ds, name, deepFreeze(structuredClone(value)));
  }
  inner(guid: Guid): unknown {
    this.#row("inner", guid);
    const c = this.#core;
    if (c.doc.locked) throw new LockedError(`changing embedded ${guid}`);
    const inner = c.emb.innerFor(this.#ds, guid, this.#command.name);
    c.emb.get(guid)!.used = ++c.clock;
    return inner;
  }

  // —— 部件（第二刀施工单 3.5）：查都在这里做完，parts.ts 只写 ——
  #unreadableParts(guid: Guid): boolean { return (this.#core.props.get(guid) ?? []).some(([k]) => k === "parts"); }
  #owner(what: string, guid: Guid): void {
    this.#row(what, guid);
    if (this.#unreadableParts(guid)) throw new Error(`${what}: ${guid} has a parts this program cannot read, so it has no parts; remove it first (setProperty(${guid}, "parts", undefined))`);
  }
  addPart(owner: Guid, part: { guid: Guid; of: Guid; transform?: Transform; override?: Readonly<Record<string, Json>>; extra?: Readonly<Record<string, Json>> }, before?: Guid): number {
    this.#owner("addPart", owner);
    if (!part || typeof part !== "object") throw new Error("addPart: a part is { guid, of, transform?, override?, extra? }");
    const p = guidProblem(part.guid) ?? guidProblem(part.of) ?? transformProblem(part.transform) ?? recordProblem(part.override, "override", []) ?? recordProblem(part.extra, "extra", ["guid", "of", "override"]);
    if (p) throw new Error(`addPart: ${p}`);
    // 第三刀第四节：override 里的 transform 只收认不出的，而且这一行三样都没写
    const ot = part.override?.transform;
    if (ot !== undefined && parseTransform(ot)) throw new Error("addPart: override.transform is readable; give it as transform");
    if (ot !== undefined && part.transform) throw new Error("addPart: a part with transform cells cannot also carry an unreadable override.transform");
    return this.#core.parts.add(this.#ds, owner, {
      guid: part.guid, of: part.of, ...(part.transform ? { transform: parseTransform(part.transform as Json)! } : {}),
      override: pairs(part.override), extra: pairs(part.extra),
    }, before);
  }
  removePart(owner: Guid, part: Guid): void { this.#owner("removePart", owner); this.#core.parts.removePart(this.#ds, owner, part); }
  /** 换一张孩子列表，或者同一张里换先后；GUID 不换。 */
  movePart(owner: Guid, part: Guid, to: Guid, before?: Guid): void {
    this.#owner("movePart", owner); this.#owner("movePart", to);
    this.#core.parts.move(this.#ds, owner, part, to, before);
  }
  setPartOf(owner: Guid, part: Guid, of: Guid): void {
    this.#owner("setPartOf", owner);
    const p = guidProblem(of); if (p) throw new Error(`setPartOf: ${p}`);
    this.#core.parts.setOf(this.#ds, owner, part, of);
  }
  /** null = 改成没写。 */
  setPartCells(column: CellColumn, rows: ArrayLike<number>, values: ArrayLike<number> | null): void {
    this.#live("setPartCells");
    if (!["position", "rotation_axis", "rotation_angle", "scale"].includes(column)) throw new Error(`setPartCells: ${String(column)} is not position / rotation_axis / rotation_angle / scale`);
    this.#core.parts.setCells(this.#ds, column, rows, values);
  }
  /** 不给值 = 拿掉。name 是 transform 时只收认不出的值，而且这一行三样都没写（第三刀第四节）。 */
  setPartOverride(owner: Guid, part: Guid, name: string, value: Json | undefined): void {
    this.#owner("setPartOverride", owner);
    if (value !== undefined) { const p = jsonValueProblem(value, `override ${name}`); if (p) throw new Error(`setPartOverride: ${p}`); }
    this.#core.parts.setOverride(this.#ds, owner, part, name, value === undefined ? undefined : structuredClone(value));
  }

  /** 保存点（第六刀之三，edited 2026-11-21 by Claude Opus 5.5）：立一个，交回它是第几个（第一个 = 1）。不加 openSeq；里面的画开着一步 = 抛、什么都没动。 */
  savepoint(): number { this.#live("savepoint"); return this.#ds.savepoint(); }
  get savepoints(): number { return this.#open ? this.#ds.savepoints : 0; }
  /** 第七刀第二段：这一步还开着（没落定、没取消；落定被规矩拒了也还开着）。 */
  get open(): boolean { return this.#open; }
  /** 弥补刀第一段第 3 条：照旧交回这一下的清单，但不记进 changesSince 那一串、changeSeq 不加；openSeq 照旧加一。
   *  to = k（1 ≤ k ≤ 立过的个数）：退到第 k 个刚立好时（第六刀之三）；清单只有这一下真变了的。to = 0 / 不给 = 退到开头。 */
  rewind(to?: number): Changes {
    if (to !== undefined && to !== 0) return this.#rewindTo(to);
    const c = this.#live("rewind");
    c.emb.cancelInner();
    const { changes } = c.collect("rewind", this.#ds.rewind());
    c.clearFlips();
    c.tell(changes);
    c.openSeq++;
    return changes;
  }
  #rewindTo(k: number): Changes {
    const c = this.#live("rewind");
    const n = this.#ds.savepoints;
    if (!Number.isInteger(k) || k < 0 || k > n) throw new Error(`rewind: there is no savepoint ${k} (this step has ${n})`);
    c.clearFlips();
    for (const d of c.data()) d.beforeRewind(k);
    const dch = this.#ds.rewind(k);
    for (const d of c.data()) d.flipsOnly = true;
    let changes: Changes;
    try { changes = c.collect("rewind", dch).changes; } finally { for (const d of c.data()) d.flipsOnly = false; }
    c.clearFlips();
    c.tell(changes);
    c.openSeq++;
    return changes;
  }
  cancel(): Changes {
    const c = this.#live("cancel");
    c.emb.cancelInner();
    const dch = this.#ds.cancel();
    this.#open = false; c.step = null; c.closeOpen();
    const out = c.publish("cancel", dch);
    c.settle();
    return out;
  }
  /** 落定前的第 ①、② 下（第三刀之二第二节第 1 条）：收一次清单，查规矩。check() 和 commit() 共用这一份，所以试查交回的就是落定时会拒的那一份。 */
  #rules(c: Core): { col: Collector; problems: readonly RuleProblem[] } {
    // ① 收一次：每一样数据各问一次，得到这一步的清单（一个值，后面都用它）
    const col = c.ask(c.doc.openChanges()), alive = (g: Guid) => c.meta.has(g);
    const pre = col.changes("commit", alive);
    // ② 查规矩：只调一个入口（第三刀第三节）。fresh = 这一步新来的整样东西；devChecks 开着时加上这一步碰过的
    const fresh = new Set<Guid>(pre.added);
    if (c.devChecks) for (const g of col.touched(alive)) fresh.add(g);
    return { col, problems: checkRules(c.rules, c.ruleView(pre), { fresh, edited: pre }) };
  }
  /** 试查（第七刀 2.3）：现在落定会不会被规矩拒。不落定、不铸戳、不改任何东西，openSeq 不变。交回的就是这时落定会装进 RuleRefusedError.problems 的那一份；空的 = 规矩这一关不拒。 */
  check(): readonly RuleProblem[] { return Object.freeze([...this.#rules(this.#live("check")).problems]); }
  /** 弥补刀第一段第 1 条：commands 给了 = 历史里这一条记这几条（换掉开步时给的那一条）；不给 = 照旧。给空的 = 抛，什么都没动。
   *  第七刀 2.2：opts.session 给了 = 这一条历史的会话记号（非空字符串；不是 = 抛，这一步还开着、什么都没变）；净变化是零、没进历史 = 记号丢掉。 */
  commit(commands?: readonly Command[], opts?: { readonly session?: string }): Changes {
    const c = this.#live("commit");
    if (opts !== undefined && (opts === null || typeof opts !== "object")) throw new Error("commit: opts, when given, is { session? }");
    const session = opts?.session;
    if (session !== undefined && (typeof session !== "string" || !session)) throw new Error(`commit: session, when given, is a non-empty string, got ${JSON.stringify(session)}`);
    if (commands !== undefined) {
      if (!Array.isArray(commands) || !commands.length) throw new Error("commit: commands, when given, is a non-empty list");
      for (const [i, x] of commands.entries()) {
        if (!x || typeof x.name !== "string" || !x.name) throw new Error(`commit: commands[${i}] has no name`);
        if (x.args !== undefined) { const p = jsonValueProblem(x.args, `commands[${i}].args`); if (p) throw new Error(`commit: ${p}`); }
      }
    }
    // 第三刀之二第二节第 1 条第 ①、② 下
    const { col, problems } = this.#rules(c), alive = (g: Guid) => c.meta.has(g);
    if (problems.length) throw new RuleRefusedError(problems);
    // ③ 里面的画落定（这时才知道里面那一步是不是只动了看法）；只补问 embedded 那一样，用它的答案改清单里 embedded 的那几项和「谁真变了」
    c.emb.commitInner();
    col.resetEmbedded(); c.emb.report(col, null);
    const changes = col.changes("commit", alive), stampOn = col.touched(alive);
    let stamp: { etag: string; at: string } | null = null;
    if (stampOn.length) {
      stamp = { etag: c.sources.mintEtag(), at: c.sources.now() };
      for (const g of stampOn) c.meta.write(this.#ds, g, Object.freeze({ ...c.meta.get(g)!, etag: stamp.etag, timestamp: stamp.at }));
    }
    const before = c.doc.timeline.peek("undo")?.id;
    if (commands !== undefined) this.#ds.commands.splice(0, this.#ds.commands.length, ...commands.map((x) => Object.freeze({ name: x.name, ...(x.args !== undefined ? { args: deepFreeze(structuredClone(x.args)) } : {}) })));
    this.#ds.commit();
    const top = c.doc.timeline.peek("undo");
    if (top && top.id !== before) { c.historySeq++; if (stamp) c.stamps.set(top.id, stamp); if (session !== undefined) c.sessions.set(top.id, session); }
    this.#open = false; c.step = null; c.closeOpen();
    c.clearFlips();
    c.emit(changes);
    c.settle();
    return changes;
  }
}

const PARTS_NOT_A_PROPERTY = "parts is not a property; change it with addPart / removePart / movePart / setPartOf / setPartCells / setPartOverride";
function recordProblem(r: unknown, what: string, banned: readonly string[]): string | null {
  if (r === undefined) return null;
  if (!r || typeof r !== "object" || Array.isArray(r)) return `${what} is an object`;
  for (const [k, v] of Object.entries(r)) { if (banned.includes(k)) return `${what} cannot have the key ${k}`; const p = jsonValueProblem(v, `${what}.${k}`); if (p) return p; }
  return null;
}
const pairs = (r: Readonly<Record<string, Json>> | undefined): [string, Json][] => Object.entries(structuredClone(r ?? {})) as [string, Json][];
const stepCore = (s: StepImpl): Core => StepImpl.core(s);
function propertyProblem(name: string, value: unknown): string | null {
  if (RESERVED.has(name)) return `${name} is not a property; it follows the step`;
  return propertyNameProblem(name) ?? jsonValueProblem(value, `property ${name}`);
}

/** 一步：十一个动作 + 退回、落定、取消。只能从 Workpiece.begin 拿到。 */
export type Step = Pick<StepImpl, (typeof STEP_ACTIONS)[number] | "rewind" | "commit" | "cancel" | "savepoint" | "savepoints" | "check" | "open">;

// 第五刀第二段：一步里改数据的动作做成了（没抛），openSeq 加一。包在原型上一处，不在每个动作里各写一句。
const STEP_ACTIONS = ["addAsset", "removeAsset", "setProperty", "addColumn", "removeColumn", "setNote", "addRows", "removeRows", "setCells", "touchCells", "addGeometryKind", "setBlob", "inner", "addPart", "removePart", "movePart", "setPartOf", "setPartCells", "setPartOverride", "setPartExtra", "copyAsset", "setWorkbench"] as const satisfies readonly (keyof StepImpl)[];
for (const name of STEP_ACTIONS) {
  const proto = StepImpl.prototype as unknown as Record<string, (...a: unknown[]) => unknown>, f = proto[name];
  proto[name] = function (this: StepImpl, ...a: unknown[]) { const r = f.apply(this, a); stepCore(this).openSeq++; return r; };
}

const CORE = new WeakMap<Workpiece, Core>();
function entryOf(c: Core, s: { readonly id: number; readonly commands: readonly unknown[] }): HistoryEntry {
  const st = c.stamps.get(s.id), session = c.sessions.get(s.id);
  return Object.freeze({ commands: s.commands as readonly Command[], etag: st?.etag ?? "", at: st?.at ?? "", ...(session !== undefined ? { session } : {}) });
}

export class Workpiece {
  constructor(core: unknown) {
    if (!(core instanceof Core)) throw new Error("a workpiece only comes from open()");
    CORE.set(this, core);
  }
  #c(): Core { return CORE.get(this)!; }
  asset(guid: Guid): Asset | undefined { return this.#c().asset(guid); }
  /** 依赖图（4.1）。 */
  get refs(): RefsView {
    const c = this.#c();
    return { from: (g) => c.refs().from(g), to: (g) => c.refs().to(g), uses: (g) => c.refs().uses(g) };
  }
  /** 部件（3.4）。 */
  get parts(): PartsView { return this.#c().parts; }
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
    return c.doc.timeline.steps().map((s) => entryOf(c, s));
  }
  /** 弥补刀第一段第 2 条：从上往下数第 back 条历史；0 = 下一次撤销会翻的那一条。不给 = 0；没有那么多条 = undefined。不动任何东西；有一步开着时照样答。 */
  peekUndo(back = 0): HistoryEntry | undefined {
    if (!Number.isInteger(back) || back < 0) throw new Error(`peekUndo: back is a whole number ≥ 0, got ${back}`);
    const c = this.#c(), tl = c.doc.timeline, i = tl.position - 1 - back;
    return i < 0 ? undefined : entryOf(c, tl.steps()[i]);
  }
  /** 第七刀第二段：落定进了一条历史就加一（撤销、重做、被配额挤掉都不加）。判「这一次落定进没进历史」用它，不数条数。 */
  get historySeq(): number { return this.#c().historySeq; }
  /** 工作台（第七刀 2.1）：冻住的那一份；一步开着时读到的是这一步里现在的样子。 */
  workbench(name: string): Json | undefined { return this.#c().wb.get(name); }
  /** 照名字排。 */
  workbenchNames(): readonly string[] { return this.#c().wb.names(); }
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
  /** 第五刀第二段：打开时 0；每落定、取消、撤销、重做加一（弥补刀第一段第 3 条：退回不加）。 */
  get changeSeq(): number { return this.#c().changeSeq; }
  /** since 之后的那几份清单（先后照发生的先后）；since === changeSeq = 空的；留着的不够（按字节的预算留，logBytes）或者 since 不是 0..changeSeq 的整数 = null。 */
  changesSince(since: number): readonly Changes[] | null {
    const c = this.#c(), n = c.changeSeq - since;
    if (!Number.isInteger(since) || n < 0 || n > c.log.length) return null;
    return Object.freeze(c.log.slice(c.log.length - n));
  }
  /** 一步开着时：每个改数据的动作、每次退回、嵌着的画里每封好一步加一；没开着、落定或取消之后 = 0。 */
  get openSeq(): number { return this.#c().openSeq; }
  /** 一步开着时：这一段到现在的清单（why = "open"）；不发、不清记录。没有开着的步 = null。 */
  /** 同一个 openSeq 给同一个对象（第五刀第二段：一个号只收一次）。 */
  openChanges(): Changes | null {
    const c = this.#c();
    if (!c.step) return null;
    if (c.openCache?.seq !== c.openSeq) c.openCache = { seq: c.openSeq, changes: c.collect("open", c.doc.openChanges()).changes };
    return c.openCache.changes;
  }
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
    { const gp = guidProblem(f.guid); if (gp) { bad(gp); continue; } }
    { let pp: string | null = null; for (const [k, v] of Object.entries(o)) if (!RESERVED.has(k) && (pp = propertyProblem(k, v))) break; if (pp) { bad(pp); continue; } }
    let geometry: ParsedAsset["geometry"] = null, content: ParsedAsset["content"] = null, broken = false;
    const extras: string[] = [];
    for (const name of f.files) {
      if (name === t.main) continue;
      if (t.geometry && name === "geometry.safetensors") {
        try { geometry = parseGeometry(files.get(folder + name)!); } catch (e) { bad(`geometry: ${(e as Error).message}`); broken = true; break; }
        const np = geometryNoteProblem(geometry.notes.note, geometry.view.kinds().flatMap((k) => geometry!.view.columns(k).map((c) => `${k}.${c.name}`)));
        if (np) { bad(`geometry: ${np}`); broken = true; break; }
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

/** 第三刀第三节：打开分两段。先读（scan，读的那一段报的照旧）；再查：读得进来的装成工件，调 checkRules 查全部；reach one 进 droppable，many 进 ambiguous。 */
function assemble(s: Scan, opts: WorkpieceOptions, skip: ReadonlySet<Guid>): Core {
  const c = new Core(opts);
  c.manifest = s.manifest!;
  const owners: { owner: Guid; items: PartItem[] }[] = [];
  for (const a of s.assets) {
    if (skip.has(a.guid)) continue;
    c.meta.load(a.guid, Object.freeze({ type: a.type, etag: a.etag, timestamp: a.timestamp, imported: null }));
    // 认得出的 parts 进部件那张表；认不出的整个原样留在 properties 里（3.2）
    let props = a.props;
    const pi = props.findIndex(([k]) => k === "parts");
    const items = pi >= 0 ? parseParts(props[pi][1]) : null;
    if (items) { owners.push({ owner: a.guid, items }); props = props.filter((_, i) => i !== pi); }
    c.props.load(a.guid, Properties.list(props));
    if (a.geometry) c.attrs.load(a.guid, a.geometry.notes, a.geometry.kinds);
    if (a.content) {
      if (c.emb.handles(a.content.format)) { c.emb.load(a.guid, a.content.format, a.content.bytes.slice()); c.encoded.set(a.guid, a.etag); }
      else c.blobs.load(a.guid, Object.freeze({ format: a.content.format, bytes: a.content.bytes.slice() }));
    }
    c.saved.set(a.guid, a.etag);
  }
  c.parts.load(owners);
  const gr = c.graph = new RefsGraph(() => c.meta.keys(), (g, out) => c.refsOf(g, out), () => (c.step ? c.collect("open", c.doc.openChanges()).changes : null));
  c.listeners.add((ch) => gr.mark(ch));
  return c;
}
/** 查全部规矩，按 reach 分进两边（at = 那个 asset 的文件夹）。 */
function checkAll(s: Scan, c: Core): { ambiguous: Problem[]; droppable: Problem[] } {
  const folder = new Map(s.assets.map((a) => [a.guid, a.folder] as const));
  const ambiguous: Problem[] = [], droppable: Problem[] = [];
  for (const p of checkRules(c.rules, c.ruleView(null), { fresh: [...c.meta.keys()], edited: null })) {
    (p.reach === "one" ? droppable : ambiguous).push({ at: folder.get(p.guid) ?? p.guid, reason: `${p.rule}: ${p.detail}` });
  }
  return { ambiguous, droppable };
}

/** 检查一次、列全：不开的（ambiguous）和丢掉就能开的（droppable）分开交出来。 */
export function inspect(files: ReadonlyMap<string, Uint8Array>, opts: WorkpieceOptions): { readonly ambiguous: Problem[]; readonly droppable: Problem[] } {
  const s = scan(files);
  if (s.ambiguous.length || !s.manifest) return { ambiguous: s.ambiguous, droppable: s.droppable };
  const r = checkAll(s, assemble(s, opts, new Set()));
  return { ambiguous: [...s.ambiguous, ...r.ambiguous], droppable: [...s.droppable, ...r.droppable] };
}

/** 打开：还有 ambiguous、或者 droppable 里有没写进 drop 的 = 抛（什么都没打开）。 */
export function open(files: ReadonlyMap<string, Uint8Array>, drop: readonly string[], opts: WorkpieceOptions): Workpiece {
  const s = scan(files);
  if (s.ambiguous.length) throw new OpenRefusedError("cannot open", s.ambiguous);
  let c = assemble(s, opts, new Set());
  const r = checkAll(s, c);
  if (r.ambiguous.length) throw new OpenRefusedError("cannot open", r.ambiguous);
  const d = new Set(drop);
  const left = [...s.droppable, ...r.droppable].filter((p) => !d.has(p.at));
  if (left.length) throw new OpenRefusedError("open needs these dropped first", left);
  // 规矩说丢掉就好的那几个 asset：不带它们重装一遍
  if (r.droppable.length) {
    const skip = new Set(s.assets.filter((a) => r.droppable.some((p) => p.at === a.folder)).map((a) => a.guid));
    c = assemble(s, opts, skip);
  }
  return new Workpiece(c);
}

// ───────────── 拼出来的动作（4.2）：只用一步上的动词 ─────────────

/** 照表整批改指；within = 只改这几个 asset 身上的。找不到的、不在表里的原样。 */
export function repoint(wp: Workpiece, step: Step, map: ReadonlyMap<Guid, Guid>, within?: Iterable<Guid>): void {
  if (!(step instanceof StepImpl) || CORE.get(wp) !== stepCore(step)) throw new Error("repoint: the step is not this workpiece's");
  step[REPOINT](map, within);
}
/** 抄一组（旧 → 新），它们之间的引用改指新的，指着外面的不动。 */
export function duplicate(wp: Workpiece, step: Step, pairs: ReadonlyMap<Guid, Guid>): void {
  for (const [a, b] of pairs) step.copyAsset(a, b);
  repoint(wp, step, pairs, pairs.values());
}
/** 这几个部件摆的得是同一个；抄它一份，只让这几个部件改指新的。 */
export function makeUnique(wp: Workpiece, step: Step, owner: Guid, parts: readonly Guid[], to: Guid): void {
  if (!parts.length) throw new Error("makeUnique: no parts given");
  const ofs = new Set<Guid>();
  for (const p of parts) { const r = wp.parts.rowOf(owner, p); if (r === undefined) throw new Error(`makeUnique: ${owner} has no part ${p}`); ofs.add(wp.parts.of(r)); }
  if (ofs.size !== 1) throw new Error("makeUnique: the parts place different things");
  step.copyAsset([...ofs][0], to);
  for (const p of parts) step.setPartOf(owner, p, to);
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
    const parts: [string, Uint8Array | Promise<Uint8Array>][] = [[folder + t.main, enc.encode(formatObject([...head, ...(c.props.get(g) ?? []), ...(c.parts.rowsOf(g).length ? [["parts", c.parts.items(g)] as [string, Json]] : [])]))]];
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
