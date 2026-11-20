// lib/workpiece/props.ts —— JSON 的 property 那一种容器（定义第四稿第三节第 13 条）。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，刀一（工件））
// 管所有 asset 的 JSON：每个 asset 一份（种类、property 按原来的先后、戳、时刻、读进来时的原文）。不认识任何 property 的名字。
// 撤销按整个 property 记（第三节第 4 条：没进数组的）。旧值只记碰过的：一段里同一个 asset 的同一个 property 只记第一次写之前的那个。
// 记录是一串条目，对调自反：倒着换、换出来的倒着交回去。戳跟着命令走：落定时由上层写进来（setStamp），撤销、重做时戳对调回去、时刻写成翻的那一下的时刻（flipMoment）。
// 挂在 lib/undo-tables 的 Doc 上（DocContainer），和表、整块字节同一步、同一条撤销线。不碰时钟、随机数、界面。
import type { DocContainer } from "../undo-tables/index.ts";

export type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };

/** 一个 asset 的 JSON 那一半。props 不含 etag、timestamp，按文件里的先后。geoMeta = 几何的列说明（读进来时的那份；这一刀不改它）。 */
export interface AssetJson {
  readonly guid: string;
  readonly type: string;
  readonly props: Map<string, Json>;
  etag: string | null;
  timestamp: string | null;
  readonly geoMeta: Readonly<Record<string, string>> | null;
}

const ABSENT = Symbol("absent");
type Val = Json | typeof ABSENT;
type Entry =
  | { k: "asset"; guid: string; other: AssetJson | undefined; quiet?: true }
  | { k: "prop"; obj: AssetJson; name: string; other: Val }
  | { k: "stamp"; obj: AssetJson; other: { etag: string | null; timestamp: string | null } }
  /** property 的先后（文件里照这个写）：一段里第一次写这个 asset 之前记一次；换完值之后照它排。 */
  | { k: "order"; obj: AssetJson; other: string[] };

/** 这一下碰了哪些 asset 的哪些 property（变动清单的 JSON 那一半）。 */
export interface PropChange { readonly guid: string; readonly name: string | null }

function deepFreeze(v: Json): Json {
  if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); for (const x of Object.values(v)) deepFreeze(x as Json); }
  return v;
}
function same(a: Val, b: Val): boolean {
  if (a === b) return true;
  if (a === ABSENT || b === ABSENT) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/** 照 order 排 a 的 property（order 里没有的留在最后，照现在的先后）。 */
function reorder(a: AssetJson, order: readonly string[]): void {
  const cur = [...a.props];
  const idx = new Map(order.map((k, i) => [k, i]));
  const sorted = cur.map((x, i) => ({ x, i })).sort((p, q) => (idx.get(p.x[0]) ?? order.length + p.i) - (idx.get(q.x[0]) ?? order.length + q.i)).map((y) => y.x);
  if (sorted.every((x, i) => x[0] === cur[i][0])) return;
  a.props.clear();
  for (const [k, v] of sorted) a.props.set(k, v);
}

export class JsonProps implements DocContainer {
  readonly kind = "json";
  readonly workpiece = true;
  readonly assets = new Map<string, AssetJson>();
  /** 撤销、重做那一下的时刻（上层翻之前给）。 */
  flipMoment: string | null = null;
  private _log: Entry[] = [];
  private _seen = new Map<AssetJson, Set<string>>();
  private _stamped = new Set<AssetJson>();
  /** 最近一次对调碰到的（撤销、重做之后上层来取，拼进变动清单）。 */
  lastFlip: PropChange[] = [];

  /** 读进来时放进去（不是一步）。 */
  load(a: AssetJson): void {
    if (this.assets.has(a.guid)) throw new Error(`asset ${a.guid} loaded twice`);
    for (const v of a.props.values()) deepFreeze(v);
    this.assets.set(a.guid, a);
  }

  // —— 写（上层已经问过 Doc.containerWrite）——
  /** recovered = 被隔离的那个又能读了（第九节）：进撤销记录，但不算这一步改过它（不盖新戳）。 */
  addAsset(a: AssetJson, recovered = false): void {
    if (this.assets.has(a.guid)) throw new Error(`asset ${a.guid} already exists`);
    for (const v of a.props.values()) deepFreeze(v);
    this._log.push(recovered ? { k: "asset", guid: a.guid, other: undefined, quiet: true } : { k: "asset", guid: a.guid, other: undefined });
    this.assets.set(a.guid, a);
  }
  removeAsset(guid: string): AssetJson {
    const a = this.assets.get(guid);
    if (!a) throw new Error(`no asset ${guid}`);
    this._log.push({ k: "asset", guid, other: a });
    this.assets.delete(guid);
    return a;
  }
  /** value = undefined：拿掉这个 property。 */
  setProp(guid: string, name: string, value: Json | undefined): void {
    const a = this.assets.get(guid);
    if (!a) throw new Error(`no asset ${guid}`);
    if (name === "etag" || name === "timestamp") throw new Error(`${name} is not a property; it follows the command`);
    let seen = this._seen.get(a);
    if (!seen) { seen = new Set(); this._seen.set(a, seen); this._log.push({ k: "order", obj: a, other: [...a.props.keys()] }); }
    if (!seen.has(name)) { seen.add(name); this._log.push({ k: "prop", obj: a, name, other: a.props.has(name) ? a.props.get(name)! : ABSENT }); }
    if (value === undefined) a.props.delete(name);
    else a.props.set(name, deepFreeze(structuredClone(value) as Json));
  }
  setStamp(a: AssetJson, etag: string, timestamp: string): void {
    if (!this._stamped.has(a)) { this._stamped.add(a); this._log.push({ k: "stamp", obj: a, other: { etag: a.etag, timestamp: a.timestamp } }); }
    a.etag = etag; a.timestamp = timestamp;
  }

  /** 这一段里真变了的 asset（落定前上层拿去盖戳）：property 和开始时不一样的，和这一段加进来的。拿掉的不算。 */
  changedThisSegment(): Set<AssetJson> {
    const out = new Set<AssetJson>();
    for (const e of this._log) {
      if (e.k === "prop") { const now = e.obj.props.has(e.name) ? e.obj.props.get(e.name)! : ABSENT; if (!same(now, e.other) && this.assets.get(e.obj.guid) === e.obj) out.add(e.obj); }
      else if (e.k === "asset") { const now = this.assets.get(e.guid); if (now && !e.quiet) out.add(now); }
      else if (e.k === "order") { if (this.assets.get(e.obj.guid) === e.obj && e.other.join("\u0000") !== [...e.obj.props.keys()].join("\u0000")) out.add(e.obj); }
    }
    return out;
  }
  /** 这一段碰过的（property 写过、加删过），不管值变没变。 */
  touchedThisSegment(): PropChange[] {
    const out: PropChange[] = [];
    for (const e of this._log) if (e.k !== "order") out.push(e.k === "asset" ? { guid: e.guid, name: null } : e.k === "prop" ? { guid: e.obj.guid, name: e.name } : { guid: e.obj.guid, name: "etag" });
    return out;
  }

  // —— DocContainer ——
  seal(): unknown | null {
    let keep = this._log.filter((e) => e.k !== "prop" || !same(e.obj.props.has(e.name) ? e.obj.props.get(e.name)! : ABSENT, e.other));
    const live = new Set<AssetJson>(keep.flatMap((e) => (e.k === "prop" ? [e.obj] : [])));
    keep = keep.filter((e) => e.k !== "order" || live.has(e.obj) || e.other.join("\u0000") !== [...e.obj.props.keys()].join("\u0000"));
    if (keep.every((e) => e.k === "order")) keep = [];
    this._reset();
    return keep.length ? keep : null;
  }
  rollback(): void {
    for (let i = this._log.length - 1; i >= 0; i--) if (this._log[i].k !== "order") this._swap(this._log[i], true);
    for (const e of this._log) if (e.k === "order") reorder(e.obj, e.other);
    this._reset();
  }
  swapRecord(rec: unknown): unknown {
    const es = rec as Entry[];
    const out: Entry[] = [];
    this.lastFlip = [];
    // 先后：换之前记下现在的，值都换完再照记录排（中间加删的 property 会挤到最后）
    const orders = new Map<Entry, string[]>();
    for (const e of es) if (e.k === "order") orders.set(e, [...e.obj.props.keys()]);
    for (let i = es.length - 1; i >= 0; i--) out.push(es[i].k === "order" ? { ...(es[i] as Extract<Entry, { k: "order" }>), other: orders.get(es[i])! } : this._swap(es[i], false));
    for (const e of es) if (e.k === "order") reorder(e.obj, e.other);
    return out;
  }
  recordBytes(rec: unknown): number {
    let n = 0;
    for (const e of rec as Entry[]) n += 64 + (e.k === "prop" && e.other !== ABSENT ? JSON.stringify(e.other).length * 2 : 0);
    return n;
  }
  disposeRecord(): void { /* 只有 JS 对象，交给 GC */ }

  private _reset(): void { this._log = []; this._seen = new Map(); this._stamped = new Set(); }
  /** 换一条：现在的值和条目里的对调，返回对调后的条目。rollback = 时刻也换回去；翻步 = 时刻写成 flipMoment。 */
  private _swap(e: Entry, rollback: boolean): Entry {
    if (e.k === "asset") {
      const now = this.assets.get(e.guid);
      if (e.other) this.assets.set(e.guid, e.other); else this.assets.delete(e.guid);
      if (!rollback) this.lastFlip.push({ guid: e.guid, name: null });
      return { k: "asset", guid: e.guid, other: now };
    }
    if (e.k === "prop") {
      const a = e.obj, now: Val = a.props.has(e.name) ? a.props.get(e.name)! : ABSENT;
      if (e.other === ABSENT) a.props.delete(e.name); else a.props.set(e.name, e.other);
      if (!rollback) this.lastFlip.push({ guid: a.guid, name: e.name });
      return { k: "prop", obj: a, name: e.name, other: now };
    }
    if (e.k === "order") return e;   // 先后不在这里换（swapRecord / rollback 换完值之后照它排）
    const a = e.obj, now = { etag: a.etag, timestamp: a.timestamp };
    a.etag = e.other.etag;
    if (rollback) a.timestamp = e.other.timestamp;
    else {
      if (this.flipMoment === null) throw new Error("undo / redo needs the moment of the command that flips it");
      a.timestamp = this.flipMoment;
      this.lastFlip.push({ guid: a.guid, name: "etag" });
    }
    return { k: "stamp", obj: a, other: now };
  }
}
