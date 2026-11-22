// lib/workpiece/keyed.ts —— 按 GUID 存一样东西的 WorkpieceComponent 底子（元、properties、blobs、几何的说明都用它）。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
// 定义第五稿第三节：每个容器按 GUID 存自己的数据；只给碰过的记旧值；写之前问工件要令牌（Doc.containerWrite）。
// 第七刀（edited 2026-11-21 by Claude Opus 5.5）：AssetData 加 clearFlips / beforeRewind / flipsOnly；workpiece 由构造的人给（工作台 = false）。
// 第二刀（edited 2026-11-20 by Claude Opus 5.5）：退回、取消也记 lastFlip，上报（diffs）从同一个口出。
// 值一律当不可变的整份换（写 = 换一份新的进来），所以旧值就是被换下来的那一份，撤销 = 换回去（自反）。不知道戳，不认识别的容器。
import { WORKBENCH_KIND, type Changes as DocChanges, type Doc, type Step as DocStep, type WorkpieceComponent } from "../undo-tables/index.ts";
import type { Json, ReportSink } from "./types.ts";

/** 第三刀之二第四节：每一样数据都实现这五个口，没有的答空。工件按固定的先后（元、properties、attributes、blobs、embedded、parts）挨个问，不点名。
 *  加第七样数据时，工件里收上报、数指着谁、照表改指、抄一份、删一个这五处不用改。edited 2026-11-20 by Claude Opus 5.5（Catsup小弟，第三刀之二） */
export interface AssetData {
  /** tables = 撤销库这一段的清单（几何、部件照它报）。 */
  report(out: ReportSink, tables: DocChanges | null): void;
  /** 这个 GUID 在我这里指着谁。 */
  refs(guid: string, out: (to: string, kind: string) => void): void;
  /** 照表改掉这个 GUID 在我这里指着的。 */
  repoint(step: DocStep, guid: string, map: ReadonlyMap<string, string>): void;
  /** 抄一份：from 在我这里的东西给 to。 */
  copy(step: DocStep, from: string, to: string): void;
  /** 删一个 asset 时，拿掉自己那一份。 */
  remove(step: DocStep, guid: string): void;
  /** 第七刀 2.4（收掉第 62 条 M1、第 55 条 V7）：下面三样也照 data() 的先后挨个问，不点名。没有的答空。 */
  /** 清掉「最近翻过的」记账。工件在发完一份清单之后、翻一步之前叫。 */
  clearFlips(): void;
  /** 要退到第 k 个保存点了，撤销库动手之前叫一次；没有要准备的 = 什么都不做。 */
  beforeRewind(k: number): void;
  /** 上报的口径：true = 只报最近翻过的（退到保存点那一下）；false = 照常。工件设，用完一定设回去。 */
  flipsOnly: boolean;
}

export interface Flip<V> { readonly key: string; readonly before: V | undefined; readonly after: V | undefined }

export class Keyed<V> implements WorkpieceComponent {
  readonly kind: string;
  /** 碰它算不算碰了工件（第七刀：工作台 = false，锁着照常写、只动它的那一步锁着照常撤销）。 */
  readonly workpiece: boolean;
  private readonly _doc: Doc;
  private readonly _same: (a: V | undefined, b: V | undefined) => boolean;
  private readonly _size: (v: V | undefined) => number;
  private _m = new Map<string, V>();
  private _old = new Map<string, V | undefined>();
  /** 最近一次撤销 / 重做对调了哪些（工件拿去拼变动清单）。 */
  lastFlip: Flip<V>[] = [];
  /** 保存点（第六刀之三，edited 2026-11-21 by Claude Opus 5.5）：每立一个一段；段里记每个键这一段第一次写之前的值、这一段才进 _old 的键。 */
  private _sp: { first: Map<string, V | undefined>; fresh: string[] }[] = [];
  /** 退到保存点那一下的上报只看翻过的（_old 里立保存点之前的那些这一下没变）。 */
  flipsOnly = false;

  constructor(kind: string, doc: Doc, same: (a: V | undefined, b: V | undefined) => boolean, size: (v: V | undefined) => number, workpiece = true) {
    this.kind = kind; this._doc = doc; this._same = same; this._size = size; this.workpiece = workpiece;
    doc.attach(this);
  }

  get(key: string): V | undefined { return this._m.get(key); }
  has(key: string): boolean { return this._m.has(key); }
  keys(): IterableIterator<string> { return this._m.keys(); }

  /** 打开文件时放进去（不是一步，不进撤销）。 */
  load(key: string, v: V): void {
    if (this._m.has(key)) throw new Error(`${this.kind}: ${key} loaded twice`);
    this._m.set(key, v);
  }

  /** 一步里写：undefined = 这一行在这一列没有东西。 */
  write(step: DocStep, key: string, v: V | undefined): void {
    this._doc.containerWrite(step, this, `${this.kind} ${key}`);
    const seg = this._sp.length ? this._sp[this._sp.length - 1] : null;
    if (seg && !seg.first.has(key)) seg.first.set(key, this._m.get(key));
    if (!this._old.has(key)) { this._old.set(key, this._m.get(key)); seg?.fresh.push(key); }
    if (v === undefined) this._m.delete(key); else this._m.set(key, v);
  }

  // —— 五个口（AssetData）的底子：元、properties、blobs 用；没有引用的答空 ——
  refs(_guid: string, _out: (to: string, kind: string) => void): void { /* 没有引用 */ }
  repoint(_step: DocStep, _guid: string, _map: ReadonlyMap<string, string>): void { /* 没有引用 */ }
  /** 抄一份：值是冻住的整份，共用。from 没有 = 不写。 */
  copy(step: DocStep, from: string, to: string): void { const v = this._m.get(from); if (v !== undefined) this.write(step, to, v); }
  remove(step: DocStep, guid: string): void { if (this._m.has(guid)) this.write(step, guid, undefined); }
  clearFlips(): void { this.lastFlip = []; }
  beforeRewind(_k: number): void { /* 没有要准备的 */ }

  /** 这一段开始时它的值（这一段没写过 = 现在的值）。 */
  before(key: string): V | undefined { return this._old.has(key) ? this._old.get(key) : this._m.get(key); }
  /** 上报用（第二刀 2.1）：这一段里（开着的步：_old 对现在；退回、取消、撤销、重做之后：lastFlip）真变了的，各是从什么变成什么。写了又写回原值的不算。 */
  diffs(): Flip<V>[] {
    const out: Flip<V>[] = [];
    if (!this.flipsOnly) for (const [k, o] of this._old) { const now = this._m.get(k); if (!this._same(o, now)) out.push({ key: k, before: o, after: now }); }
    for (const f of this.lastFlip) if (!this._same(f.before, f.after)) out.push(f);
    return out;
  }

  sealRecord(): unknown | null {
    const rec = new Map<string, V | undefined>();
    for (const [k, o] of this._old) if (!this._same(o, this._m.get(k))) rec.set(k, o);
    this._old = new Map();
    return rec.size ? rec : null;
  }
  rollback(): void {
    for (const [k, o] of this._old) { const now = this._m.get(k); this._put(k, o); this.lastFlip.push({ key: k, before: now, after: o }); }
    this._old = new Map();
  }
  swapRecord(rec: unknown): unknown {
    const out = new Map<string, V | undefined>();
    for (const [k, v] of rec as Map<string, V | undefined>) {
      const now = this._m.get(k);
      out.set(k, now);
      this._put(k, v);
      this.lastFlip.push({ key: k, before: now, after: v });
    }
    return out;
  }
  recordBytes(rec: unknown): number {
    let n = 0;
    for (const v of (rec as Map<string, V | undefined>).values()) n += 64 + this._size(v);
    return n;
  }
  disposeRecord(): void { /* 只有 JS 对象，交给 GC */ }

  // —— 保存点的四个口（撤销库 WorkpieceComponent）——
  savepointRefusal(): string | null { return null; }
  savepoint(): void { this._sp.push({ first: new Map(), fresh: [] }); }
  /** 段 k..n 里每个键取最早那一段记下的值（= 立第 k 个那一刻），一个键翻一次。 */
  rewindToSavepoint(k: number): void {
    const back = new Map<string, V | undefined>();
    for (let j = k - 1; j < this._sp.length; j++) {
      const s = this._sp[j];
      for (const [key, v] of s.first) if (!back.has(key)) back.set(key, v);
      for (const key of s.fresh) this._old.delete(key);
    }
    for (const [key, v] of back) { const now = this._m.get(key); this._put(key, v); this.lastFlip.push({ key, before: now, after: v }); }
    this._sp.length = k; this._sp[k - 1] = { first: new Map(), fresh: [] };
  }
  dropSavepoints(): void { this._sp = []; }

  private _put(k: string, v: V | undefined): void { if (v === undefined) this._m.delete(k); else this._m.set(k, v); }
}

/**
 * 工作台：进撤销、不存盘的数据（工件的第七样数据；第七刀施工单 ai-docs/20261121-knife7-preview-base-workorder.md 2.1）。created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀）
 * 按名字放一份冻住的 JSON。挂在撤销库上时 workpiece = false：锁着照常写，只动它的那一步不算碰了工件（锁着照常撤销、重做）。
 * 不是按 asset 存的：引用、改指、抄一份、删一个 asset 都不碰它（值里的 GUID 不算引用，2.1 第 7 条）。
 * 底座和工件都不认识任何名字；一个名字由用它的模块登记（2.1 第 9 条），这里不管。
 */
export class Workbench extends Keyed<Json> implements AssetData {
  constructor(doc: Doc) { super(WORKBENCH_KIND, doc, sameJson, jsonSize, false); }
  /** 只报变了的名字；不进 touched（不换任何 asset 的戳）。 */
  report(out: ReportSink, _tables: unknown = null): void { for (const f of this.diffs()) out.workbench(f.key); }
  // 不是按 asset 存的：这四个口什么都不做（Keyed 的默认会把名字当 GUID 抄、删）
  override refs(_guid: string, _out: (to: string, kind: string) => void): void { /* 值里的 GUID 不算引用 */ }
  override repoint(_step: DocStep, _guid: string, _map: ReadonlyMap<string, string>): void { /* 同上 */ }
  override copy(_step: DocStep, _from: string, _to: string): void { /* 抄一个 asset 不抄工作台 */ }
  override remove(_step: DocStep, _guid: string): void { /* 删一个 asset 不碰工作台 */ }
  /** 照名字排（和历史无关）。 */
  names(): readonly string[] { return Object.freeze([...this.keys()].sort()); }
}

/** JSON 值深冻住（读出来的 property 不许被改）。 */
export function deepFreeze<T>(v: T): T {
  if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); for (const x of Object.values(v as object)) deepFreeze(x); }
  return v;
}
export const sameJson = (a: unknown, b: unknown): boolean => a === b || (a !== undefined && b !== undefined && JSON.stringify(a) === JSON.stringify(b));
export const jsonSize = (v: unknown): number => (v === undefined ? 0 : JSON.stringify(v).length * 2);
