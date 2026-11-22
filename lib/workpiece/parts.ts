// lib/workpiece/parts.ts —— parts（第二刀施工单第三节）：工件的第六个 WorkpieceComponent，一张表，所有定义的孩子都在里面，一行一个部件。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第二刀）
// 住撤销库的一块（"parts"），两张表：handles = 带 GUID 的表，一行一个 GUID（句柄）；没有任何一格指着它了，同一步里拿掉，撤销跟着回来。
// parts = 一行一个部件：part / owner / of 存句柄的行号（指着 handles 的栏），摆在哪的三样各带「写没写」，部件的普通数据放在 data 那一栏（json 列：解好的、冻住的值 { o: override 里除了认得出的 transform 的键, x: 这一项里别的键 }，有先后）。
// 第三刀（edited 2026-11-20 by Claude Opus 5.5，第二节）：单位是行。先后 = 每个有部件的 asset 一条数组（行号，按先后），一步里第一次动它时抄一份旧的留给撤销，之后原地改；
// 「指着谁」不另存：每写一行，写之前、写之后各数一次这一行指着谁，加一减一攒在这一步里；落定时跟着撤销记录走，撤销 / 重做反着报。不知道戳，不认识别的容器。
import type { AssetData } from "./keyed.ts";
import { mintToken, type Changes as DocChanges, type Doc, type Step as DocStep, type Table, type TableDecl, type LoadColumn, type NumberArray, type WorkpieceComponent } from "../undo-tables/index.ts";
import { deepFreeze } from "./keyed.ts";
import { emptyRows, isStandardGuid, jsonRefs, jsonRepoint, jsonValueProblem } from "./report.ts";
import type { Guid, Json, ReadonlyNumbers, ReportSink, Transform } from "./types.ts";

type Vec3 = [number, number, number];
type Pairs = readonly (readonly [string, Json])[];
export interface PartItem { readonly guid: Guid; readonly of: Guid; readonly transform: Transform | null; readonly override: Pairs; readonly extra: Pairs }
/** 部件的普通数据那一格：冻住的。 */
interface Data { readonly o: Pairs; readonly x: Pairs }
/** ordered = 这一步里名单（GUID 照先后）变了的那几条（弥补刀第一段第 8 条）。 */
interface Rec { readonly lists: Map<Guid, number[] | undefined>; readonly refs: Map<string, number>; readonly ordered: ReadonlySet<Guid> }

const BLOCK = "parts";
const HDECL: TableDecl = { name: "handles", guid: true, columns: [] };
const PDECL: TableDecl = {
  name: "parts", guid: false, columns: [
    { name: "part", type: "i32", ref: "handles" },
    { name: "owner", type: "i32", ref: "handles" },
    { name: "of", type: "i32", ref: "handles" },
    { name: "position", type: "f64", width: 3, optional: true },
    { name: "rotation_axis", type: "f64", width: 3, optional: true },
    { name: "rotation_angle", type: "f64", optional: true },
    { name: "scale", type: "f64", width: 3, optional: true },
    { name: "data", type: "json" },
  ],
};
export type CellColumn = "position" | "rotation_axis" | "rotation_angle" | "scale";
const WIDTH: Record<CellColumn, number> = { position: 3, rotation_axis: 3, rotation_angle: 1, scale: 3 };

// ───────────── 认得出、认不出（3.2） ─────────────

const isObj = (v: unknown): v is { readonly [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
const vec3 = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && Number.isFinite(x));
/** 认得出 = 交回各样；认不出 = null。 */
export function parseTransform(v: Json): Transform | null {
  if (!isObj(v)) return null;
  const out: Transform = {};
  for (const [k, x] of Object.entries(v)) {
    if (k === "position" || k === "scale") { if (!vec3(x)) return null; out[k] = [x[0], x[1], x[2]]; }
    else if (k === "rotation") {
      if (!isObj(x)) return null;
      const ks = Object.keys(x);
      if (ks.length !== 2 || !ks.includes("axis") || !ks.includes("angle") || !vec3(x.axis) || typeof x.angle !== "number" || !Number.isFinite(x.angle)) return null;
      out.rotation = { axis: [x.axis[0], x.axis[1], x.axis[2]], angle: x.angle };
    } else return null;
  }
  return out;
}
function parseItem(v: Json): PartItem | null {
  if (!isObj(v)) return null;
  if (!isStandardGuid(v.guid)) return null;
  const of = v.of;
  if (!isObj(of) || Object.keys(of).length !== 1 || !isStandardGuid(of.ref)) return null;
  if (v.override !== undefined && !isObj(v.override)) return null;
  let transform: Transform | null = null;
  const override: [string, Json][] = [];
  for (const [k, x] of Object.entries(v.override ?? {})) {
    if (k === "transform") { const t = parseTransform(x); if (t) { transform = t; continue; } }
    override.push([k, x]);
  }
  const extra = Object.entries(v).filter(([k]) => k !== "guid" && k !== "of" && k !== "override") as [string, Json][];
  return { guid: v.guid as string, of: of.ref as string, transform, override, extra };
}
/** 整张 parts：认得出 = 每一项；有一项认不出 = null（不认一半）。 */
export function parseParts(v: Json): PartItem[] | null {
  if (!Array.isArray(v)) return null;
  const out: PartItem[] = [];
  for (const x of v) { const it = parseItem(x); if (!it) return null; out.push(it); }
  return out;
}
export function transformProblem(t: unknown): string | null {
  if (t === undefined) return null;
  return parseTransform(t as Json) ? null : "transform is { position?: [x, y, z], rotation?: { axis: [x, y, z], angle }, scale?: [x, y, z] } of finite numbers";
}

// ───────────── 那一样数据 ─────────────

const SEP = "\u0000";
export class Parts implements WorkpieceComponent, AssetData {
  readonly kind = "part-order";
  readonly workpiece = true;
  private readonly _doc: Doc;
  /** 每个有部件的 asset 一条：它的部件的行号，按先后。读的面交回的就是这一条。 */
  private _lists = new Map<Guid, number[]>();
  /** 这一段第一次动某一条时抄下的旧的（undefined = 原来没有这一条）。 */
  private _old = new Map<Guid, number[] | undefined>();
  /** 这一段里引用的加一减一（from \0 to \0 kind → 净数）。 */
  private _refs = new Map<string, number>();
  /** 退回、取消、撤销、重做之后：哪几条先后变了、引用的加一减一（上报用，publish 之后清掉）。 */
  private _flipOwners = new Set<Guid>();
  private _flipRefs = new Map<string, number>();
  /** 弥补刀第一段第 8 条：这一段第一次动某一条时，那一条的部件 GUID 照先后（_old 的 GUID 版）；退回、取消、撤销、重做之后名单变了的。 */
  private _oldSeq = new Map<Guid, readonly Guid[]>();
  private _flipOrder = new Set<Guid>();
  /** 保存点（第六刀之三，edited 2026-11-21 by Claude Opus 5.5）：每段记这一段第一次动每一条之前的行号、这一段才进 _old 的、立的时候引用的净数。 */
  private _sp: { first: Map<Guid, number[] | undefined>; fresh: Guid[]; refs: Map<string, number> }[] = [];
  /** 退到保存点之前工件那一层先叫 beforeRewind：那时表还没换回去，记下要换的那几条现在的 GUID 先后（上报「先后变没变」用）。 */
  private _preSeq: Map<Guid, readonly Guid[]> | null = null;
  /** 退到保存点那一下的上报只看翻过的。 */
  flipsOnly = false;

  constructor(doc: Doc) { this._doc = doc; doc.attach(this); }
  private get _h(): Table { return this._doc.block(BLOCK)!.tables!.get("handles")!; }
  private get _t(): Table { return this._doc.block(BLOCK)!.tables!.get("parts")!; }

  /** 打开时一次装进来（不是一步）。owners 里每一个 = 这个 asset 的 JSON 里有一张认得出的 parts。 */
  load(owners: readonly { owner: Guid; items: readonly PartItem[] }[]): void {
    const hs: Guid[] = [], hix = new Map<Guid, number>();
    const h = (g: Guid): number => { let i = hix.get(g); if (i === undefined) { i = hs.length; hs.push(g); hix.set(g, i); } return i; };
    const n = owners.reduce((a, o) => a + o.items.length, 0);
    const part = new Int32Array(n), owner = new Int32Array(n), of = new Int32Array(n);
    const pos = new Float64Array(n * 3), axis = new Float64Array(n * 3), angle = new Float64Array(n), scale = new Float64Array(n * 3);
    const hp = new Uint8Array(n), ha = new Uint8Array(n), hg = new Uint8Array(n), hsc = new Uint8Array(n);
    const data: Data[] = [];
    const lists: [Guid, number[]][] = [];
    let r = 0;
    for (const o of owners) {
      const rows: number[] = [];
      for (const it of o.items) {
        part[r] = h(it.guid); owner[r] = h(o.owner); of[r] = h(it.of);
        const t = it.transform;
        if (t?.position) { pos.set(t.position, r * 3); hp[r] = 1; }
        if (t?.rotation) { axis.set(t.rotation.axis, r * 3); angle[r] = t.rotation.angle; ha[r] = 1; hg[r] = 1; }
        if (t?.scale) { scale.set(t.scale, r * 3); hsc[r] = 1; }
        data.push(deepFreeze({ o: it.override, x: it.extra }));
        rows.push(r++);
      }
      lists.push([o.owner, rows]);
    }
    const tok = () => mintToken();
    const col = (num: NumberArray, has?: Uint8Array): LoadColumn => ({ num, ...(has ? { has } : {}), token: tok() });
    this._doc.loadBlock(BLOCK, "parts", [HDECL, PDECL], new Map([
      ["handles", { rows: hs.length, columns: new Map([["guid", { vals: hs, token: tok() }]]), rowsToken: tok() }],
      ["parts", { rows: n, rowsToken: tok(), columns: new Map<string, LoadColumn>([
        ["part", col(part)], ["owner", col(owner)], ["of", col(of)],
        ["position", col(pos, hp)], ["rotation_axis", col(axis, ha)], ["rotation_angle", col(angle, hg)], ["scale", col(scale, hsc)],
        ["data", { vals: data, token: tok() }],
      ]) }],
    ]), tok());
    for (const [g, rows] of lists) this._lists.set(g, rows);
  }

  // —— 读 ——
  rows(): number { return this._t.end; }
  alive(row: number): boolean { return this._t.alive(row); }
  guidOf(handle: number): Guid { return this._h.guid(handle); }
  handle(guid: Guid): number | undefined { const r = this._h.rowOf(guid); return r < 0 ? undefined : r; }
  guid(row: number): Guid { return this.guidOf(this._t.col("part")[row]); }
  owner(row: number): Guid { return this.guidOf(this._t.col("owner")[row]); }
  of(row: number): Guid { return this.guidOf(this._t.col("of")[row]); }
  /** 这个 asset 有一张认得出的孩子列表。 */
  owns(owner: Guid): boolean { return this._lists.has(owner); }
  /** 真的那一条，不抄，只读。 */
  rowsOf(owner: Guid): readonly number[] { return this._lists.get(owner) ?? EMPTY; }
  /** 第三刀之二第三节：两条路走短的那条——owner 那一条先后有多长，对「叫这个 GUID 的部件有几行」；顺着短的那一边找。 */
  rowOf(owner: Guid, part: Guid): number | undefined {
    const ho = this.handle(owner), hp = this.handle(part);
    if (ho === undefined || hp === undefined) return undefined;
    const list = this._lists.get(owner);
    if (!list) return undefined;
    if (list.length <= this._h.referrerCountIn(hp, "parts", "part")) {
      const pc = this._t.col("part");
      for (const r of list) if (pc[r] === hp) return r;
      return undefined;
    }
    const oc = this._t.col("owner");
    for (const r of this._h.referrersIn(hp, "parts", "part")) if (oc[r] === ho) return r;
    return undefined;
  }
  placedBy(of: Guid): readonly number[] { const h = this.handle(of); return h === undefined ? EMPTY : this._h.referrersIn(h, "parts", "of"); }
  column(name: "owner" | "of" | CellColumn): ReadonlyNumbers { return this._t.col(name); }
  /** 转动的轴和角度总是一起写、一起拿掉，所以问轴那一栏。 */
  has(name: "position" | "rotation" | "scale"): ReadonlyNumbers { return this._t.has(name === "rotation" ? "rotation_axis" : name)!; }
  private _data(row: number): Data { return this._t.json("data", row) as Data; }
  override(row: number, name: string): Json | undefined { return this._data(row).o.find(([k]) => k === name)?.[1]; }
  overrideNames(row: number): readonly string[] { return this._data(row).o.map(([k]) => k); }
  extra(row: number, name: string): Json | undefined { return this._data(row).x.find(([k]) => k === name)?.[1]; }
  extraNames(row: number): readonly string[] { return this._data(row).x.map(([k]) => k); }

  /** 写回文件的那一项（3.3）：先 guid、of、override（transform 最前），再是别的键。 */
  item(row: number): Json {
    const t = this._t, j = this._data(row), ov: (readonly [string, Json])[] = [];
    const tr: [string, Json][] = [];
    const v3 = (c: string): Json => { const d = t.col(c); return [d[row * 3], d[row * 3 + 1], d[row * 3 + 2]]; };
    if (t.has("position")[row]) tr.push(["position", v3("position")]);
    if (t.has("rotation_axis")[row] && t.has("rotation_angle")[row]) tr.push(["rotation", { axis: v3("rotation_axis"), angle: t.col("rotation_angle")[row] }]);
    if (t.has("scale")[row]) tr.push(["scale", v3("scale")]);
    // 认得出的排最前；认不出的 transform 是普通数据里普通的键，留在它原来的位置（第三刀第四节）
    if (tr.length) ov.push(["transform", Object.fromEntries(tr)]);
    ov.push(...j.o);
    const out: (readonly [string, Json])[] = [["guid", this.guid(row)], ["of", { ref: this.of(row) }]];
    if (ov.length) out.push(["override", Object.fromEntries(ov)]);
    out.push(...j.x);
    return Object.fromEntries(out);
  }
  items(owner: Guid): Json[] { return this.rowsOf(owner).map((r) => this.item(r)); }

  /** 这个 GUID 在我这里指着谁（4.1）：它的每个部件摆的是谁、普通数据里提到谁。现数，不另存。 */
  refs(guid: Guid, out: (to: Guid, kind: string) => void): void { for (const r of this.rowsOf(guid)) this._rowRefs(r, out); }
  private _rowRefs(r: number, out: (to: Guid, kind: string) => void): void {
    out(this.of(r), "place");
    const j = this._data(r);
    for (const [, v] of j.o) jsonRefs(v, (to) => out(to, "mention"));
    for (const [, v] of j.x) jsonRefs(v, (to) => out(to, "mention"));
  }
  /** 这一样在这一步里被写了（撤销库要知道，落定时才封这一样的记录）。 */
  private _w(step: DocStep, what: string): void { this._doc.containerWrite(step, this, what); }
  /** 这一行现在指着谁，按 sign 记进这一段的账（写一行之前 -1、之后 +1）。叫之前先 _w。 */
  private _count(r: number, sign: 1 | -1): void {
    if (!this._t.alive(r)) return;
    const from = this.owner(r);
    this._rowRefs(r, (to, kind) => { const k = from + SEP + to + SEP + kind; const n = (this._refs.get(k) ?? 0) + sign; if (n) this._refs.set(k, n); else this._refs.delete(k); });
  }

  /** 第二刀 2.1：部件的表哪几行、哪几栏；哪几个 asset 的先后动了；指着谁的加一减一。 */
  report(out: ReportSink, tables: DocChanges | null): void {
    const owners = new Set<Guid>(this._flipOwners), ordered = new Set<Guid>(this._flipOrder);
    if (!this.flipsOnly) for (const [g, old] of this._old) if (!sameRows(old, this._lists.get(g))) { owners.add(g); if (this._orderChanged(g)) ordered.add(g); }
    for (const m of this.flipsOnly ? [this._flipRefs] : [this._refs, this._flipRefs]) for (const [k, n] of m) {
      const [from, to, kind] = k.split(SEP);
      if (n) out.ref(from, to, kind, n);
    }
    const tc = tables?.tables.get(this._t) ?? null;
    if (tc) for (const xs of [tc.rows, tc.added]) for (let i = 0; i < xs.length; i++) { const r = xs[i]; if (this._t.alive(r)) owners.add(this.owner(r)); }
    if (tc || owners.size) out.parts(tc ?? emptyRows(), [...owners], [...ordered]);
  }
  /** 第七刀 2.4 改名（原 clearFlip）。 */
  clearFlips(): void { this._flipOwners = new Set(); this._flipRefs = new Map(); this._flipOrder = new Set(); }
  /** 这一条的 GUID 照先后。 */
  private _seq(rows: readonly number[] | undefined): Guid[] { return (rows ?? EMPTY).map((r) => this.guid(r)); }
  /** 这一段里这一条的名单（GUID 照先后）和第一次动它之前比，变了没有。 */
  private _orderChanged(g: Guid): boolean { return !sameSeq(this._oldSeq.get(g) ?? EMPTY_SEQ, this._seq(this._lists.get(g))); }

  // —— 撤销库那一头（WorkpieceComponent） ——
  sealRecord(): unknown | null {
    const lists = new Map<Guid, number[] | undefined>();
    const ordered = new Set<Guid>();
    for (const [g, old] of this._old) if (!sameRows(old, this._lists.get(g))) { lists.set(g, old); if (this._orderChanged(g)) ordered.add(g); }
    const refs = this._refs;
    this._old = new Map(); this._refs = new Map(); this._oldSeq = new Map();
    return lists.size || refs.size ? ({ lists, refs, ordered } satisfies Rec) : null;
  }
  rollback(): void {
    for (const [g, old] of this._old) { if (!sameRows(old, this._lists.get(g))) { this._flipOwners.add(g); if (this._orderChanged(g)) this._flipOrder.add(g); } this._put(g, old); }
    for (const [k, n] of this._refs) addTo(this._flipRefs, k, -n);
    this._old = new Map(); this._refs = new Map(); this._oldSeq = new Map();
  }
  /** 名单变没变是对称的：落定时变了，撤销把它变回去、重做再变过来，都是变了（记录里带着那几条）。 */
  swapRecord(rec: unknown): unknown {
    const r = rec as Rec, lists = new Map<Guid, number[] | undefined>(), refs = new Map<string, number>();
    for (const [g, v] of r.lists) { lists.set(g, this._lists.get(g)); this._put(g, v); this._flipOwners.add(g); }
    for (const g of r.ordered) this._flipOrder.add(g);
    for (const [k, n] of r.refs) { addTo(this._flipRefs, k, -n); refs.set(k, -n); }
    return { lists, refs, ordered: r.ordered } satisfies Rec;
  }
  recordBytes(rec: unknown): number {
    let n = 0;
    for (const v of (rec as Rec).lists.values()) n += 48 + (v?.length ?? 0) * 8;
    for (const k of (rec as Rec).refs.keys()) n += 32 + k.length * 2;
    return n;
  }
  disposeRecord(): void { /* 只有 JS 对象，交给 GC */ }
  // —— 保存点的四个口 ——
  savepointRefusal(): string | null { return null; }
  savepoint(): void { this._sp.push({ first: new Map(), fresh: [], refs: new Map(this._refs) }); }
  /** 工件那一层退到第 k 个之前叫（表还没换回去）。 */
  beforeRewind(k: number): void {
    const pre = new Map<Guid, readonly Guid[]>();
    for (let j = k - 1; j < this._sp.length; j++) for (const g of this._sp[j].first.keys()) if (!pre.has(g)) pre.set(g, this._seq(this._lists.get(g)));
    this._preSeq = pre;
  }
  rewindToSavepoint(k: number): void {
    const pre = this._preSeq; this._preSeq = null;
    const back = new Map<Guid, number[] | undefined>();
    for (let j = k - 1; j < this._sp.length; j++) {
      const s = this._sp[j];
      for (const [g, v] of s.first) if (!back.has(g)) back.set(g, v);
      for (const g of s.fresh) { this._old.delete(g); this._oldSeq.delete(g); }
    }
    for (const [g, v] of back) {
      // 行号一串一样、GUID 先后却变了也有：这一步里删掉的行号会被新加的部件用上。所以两样各比各的
      const order = !pre || !sameSeq(pre.get(g) ?? EMPTY_SEQ, this._seq(v));
      if (order || !sameRows(v, this._lists.get(g))) this._flipOwners.add(g);
      if (order) this._flipOrder.add(g);
      this._put(g, v);
    }
    const snap = this._sp[k - 1].refs;
    for (const [key, n] of this._refs) addTo(this._flipRefs, key, (snap.get(key) ?? 0) - n);
    for (const [key, n] of snap) if (!this._refs.has(key)) addTo(this._flipRefs, key, n);
    this._refs = new Map(snap);
    this._sp.length = k; this._sp[k - 1] = { first: new Map(), fresh: [], refs: new Map(snap) };
  }
  dropSavepoints(): void { this._sp = []; this._preSeq = null; }
  private _put(g: Guid, v: number[] | undefined): void { if (v === undefined) this._lists.delete(g); else this._lists.set(g, v); }

  // —— 写（都带着那一步；查在工件那一层先做完；每个动作先查完再写） ——
  /** 要原地改这一条先后之前叫：这一段第一次动它时抄一份旧的。 */
  private _list(step: DocStep, owner: Guid): number[] {
    this._w(step, `parts of ${owner}`);
    let l = this._lists.get(owner);
    const seg = this._sp.length ? this._sp[this._sp.length - 1] : null;
    if (seg && !seg.first.has(owner)) seg.first.set(owner, l?.slice());
    if (!this._old.has(owner)) { this._old.set(owner, l?.slice()); this._oldSeq.set(owner, this._seq(l)); seg?.fresh.push(owner); }
    if (!l) this._lists.set(owner, (l = []));
    return l;
  }
  private _hOf(step: DocStep, g: Guid): number { const r = this._h.rowOf(g); return r >= 0 ? r : this._h.addRow(step, { guid: g }); }
  /** 没有任何一格指着它了 = 同一步里拿掉。 */
  private _drop(step: DocStep, ...hs: number[]): void {
    for (const h of new Set(hs)) {
      if (!this._h.alive(h)) continue;
      if (this._h.refCount(h) > 0) continue;   // 第三刀之二第三节：有没有人指着 = 撤销库现成的 refCount，一下
      this._h.deleteRow(step, h);
    }
  }
  private _at(owner: Guid, before: Guid | undefined, rows: readonly number[]): number {
    if (before === undefined) return rows.length;
    const r = this.rowOf(owner, before);
    const i = r === undefined ? -1 : rows.indexOf(r);
    if (i < 0) throw new Error(`no part ${before} in ${owner} to go before`);
    return i;
  }

  add(step: DocStep, owner: Guid, p: { guid: Guid; of: Guid; transform?: Transform; override?: Pairs; extra?: Pairs }, before?: Guid): number {
    if (this.rowOf(owner, p.guid) !== undefined) throw new Error(`addPart: ${owner} already has a part ${p.guid}`);
    const at = this._at(owner, before, this.rowsOf(owner));
    const t = p.transform;
    const r = this._t.addRow(step, {
      part: this._hOf(step, p.guid), owner: this._hOf(step, owner), of: this._hOf(step, p.of),
      position: t?.position ?? null, rotation_axis: t?.rotation?.axis ?? null, rotation_angle: t?.rotation ? t.rotation.angle : null, scale: t?.scale ?? null,
      data: freezeData(p.override ?? [], p.extra ?? []),
    });
    this._w(step, `part ${p.guid}`);
    this._count(r, 1);
    this._list(step, owner).splice(at, 0, r);
    return r;
  }
  removePart(step: DocStep, owner: Guid, part: Guid): void {
    const r = this._need(owner, part);
    const hs = [this._t.col("part")[r], this._t.col("owner")[r], this._t.col("of")[r]];
    const l = this._list(step, owner);
    this._count(r, -1);
    this._t.deleteRow(step, r);
    l.splice(l.indexOf(r), 1);
    this._drop(step, ...hs);
  }
  move(step: DocStep, owner: Guid, part: Guid, to: Guid, before?: Guid): void {
    const r = this._need(owner, part);
    if (to !== owner && this.rowOf(to, part) !== undefined) throw new Error(`movePart: ${to} already has a part ${part}`);
    if (before === part) throw new Error("movePart: a part cannot go before itself");
    if (to === owner) {
      const at = this._at(owner, before, this.rowsOf(owner).filter((x) => x !== r));
      const l = this._list(step, owner);
      l.splice(l.indexOf(r), 1); l.splice(at, 0, r);
      return;
    }
    const at = this._at(to, before, this.rowsOf(to));
    const ho = this._t.col("owner")[r];
    this._w(step, `part ${part}`);
    this._count(r, -1);
    this._t.set(step, "owner", r, this._hOf(step, to));
    this._count(r, 1);
    const l = this._list(step, owner); l.splice(l.indexOf(r), 1);
    this._list(step, to).splice(at, 0, r);
    this._drop(step, ho);
  }
  setOf(step: DocStep, owner: Guid, part: Guid, of: Guid): void {
    const r = this._need(owner, part);
    const old = this._t.col("of")[r];
    this._w(step, `part ${part}`);
    this._count(r, -1);
    this._t.set(step, "of", r, this._hOf(step, of));
    this._count(r, 1);
    this._drop(step, old);
  }
  setCells(step: DocStep, column: CellColumn, rows: ArrayLike<number>, values: ArrayLike<number> | null): void {
    const w = WIDTH[column];
    for (let i = 0; i < rows.length; i++) {
      if (!this._t.alive(rows[i])) throw new Error(`setPartCells: row ${rows[i]} is not a part`);
      if (this._data(rows[i]).o.some(([k]) => k === "transform")) throw new Error(`setPartCells: part ${this.guid(rows[i])} has a transform this program cannot read; it stays as it is (writing cells would make a second transform)`);
    }
    if (values && values.length !== rows.length * w) throw new Error(`setPartCells: ${column} wants ${rows.length} × ${w} numbers`);
    if (values) for (let i = 0; i < values.length; i++) if (!Number.isFinite(values[i])) throw new Error(`setPartCells: ${values[i]} is not a finite number`);
    if (values) { this._t.setMany(step, column, rows, values); return; }
    for (let i = 0; i < rows.length; i++) this._t.set(step, column, rows[i], null);
  }
  setOverride(step: DocStep, owner: Guid, part: Guid, name: string, value: Json | undefined): void {
    const r = this._need(owner, part);
    // 第三刀第四节：transform 只归一边。认不出、这一行三样都没写 = 收（普通的键）；认得出的走 addPart 的 transform 和 setPartCells
    if (name === "transform" && value !== undefined) {
      if (parseTransform(value)) throw new Error("setPartOverride: this transform is readable; it goes through addPart's transform and setPartCells");
      if (this.hasCells(r)) throw new Error("setPartOverride: this part has transform cells written; an unreadable transform would make a second one");
    }
    this._setData(step, r, withPair(this._data(r).o, name, value), this._data(r).x);
  }
  /** 第三刀第四节：这一项里别的普通键；不给值 = 拿掉。 */
  setExtra(step: DocStep, owner: Guid, part: Guid, name: string, value: Json | undefined): void {
    const r = this._need(owner, part);
    this._setData(step, r, this._data(r).o, withPair(this._data(r).x, name, value));
  }
  /** 摆在哪的三样有没有写着的。 */
  hasCells(r: number): boolean { return !!(this._t.has("position")[r] || this._t.has("rotation_axis")[r] || this._t.has("scale")[r]); }
  /** 写这一行的普通数据：没变（同一个）就不写。 */
  private _setData(step: DocStep, r: number, o: Pairs, x: Pairs): void {
    const j = this._data(r);
    if (o === j.o && x === j.x) return;
    this._w(step, `part row ${r}`);
    this._count(r, -1);
    this._t.set(step, "data", r, freezeData(o, x));
    this._count(r, 1);
  }
  /** 把一个部件普通数据里的引用、摆的是谁照表改掉（4.2）。 */
  repointRow(step: DocStep, _owner: Guid, r: number, map: ReadonlyMap<Guid, Guid>): void {
    const j = this._data(r);
    const o = repointPairs(j.o, map), x = repointPairs(j.x, map);
    const of = map.get(this.of(r));
    if (o === j.o && x === j.x && of === undefined) return;
    const oldOf = this._t.col("of")[r];
    this._w(step, `part row ${r}`);
    this._count(r, -1);
    if (o !== j.o || x !== j.x) this._t.set(step, "data", r, freezeData(o, x));
    if (of !== undefined) this._t.set(step, "of", r, this._hOf(step, of));
    this._count(r, 1);
    if (of !== undefined) this._drop(step, oldOf);
  }
  /** 照表改掉这个 asset 的部件摆的是谁、部件普通数据里的引用（4.1）。 */
  repoint(step: DocStep, owner: Guid, map: ReadonlyMap<Guid, Guid>): void { for (const r of this.rowsOf(owner)) this.repointRow(step, owner, r, map); }
  /** 删一个 asset：拿掉它自己的部件和那一条先后。 */
  remove(step: DocStep, guid: Guid): void { this.removeOwner(step, guid); }
  removeOwner(step: DocStep, owner: Guid): void {
    if (!this._lists.has(owner)) return;
    const l = this._list(step, owner), hs: number[] = [];
    for (const r of l) { hs.push(this._t.col("part")[r], this._t.col("owner")[r], this._t.col("of")[r]); this._count(r, -1); this._t.deleteRow(step, r); }
    this._lists.delete(owner);
    this._drop(step, ...hs);
  }
  /** 抄一份（4.2）：部件的 GUID 照抄；普通数据那一格共用（不可变）。 */
  copy(step: DocStep, from: Guid, to: Guid): void {
    if (!this._lists.has(from)) return;
    const t = this._t, src = this.rowsOf(from).slice(), l = this._list(step, to);
    for (const r of src) {
      const v3 = (c: string): number[] | null => (t.has(c)[r] ? [t.col(c)[r * 3], t.col(c)[r * 3 + 1], t.col(c)[r * 3 + 2]] : null);
      const n = t.addRow(step, {
        part: t.col("part")[r], owner: this._hOf(step, to), of: t.col("of")[r],
        position: v3("position"), rotation_axis: v3("rotation_axis"), rotation_angle: t.has("rotation_angle")[r] ? t.col("rotation_angle")[r] : null, scale: v3("scale"),
        data: this._data(r),
      });
      this._count(n, 1);
      l.push(n);
    }
  }
  private _need(owner: Guid, part: Guid): number { const r = this.rowOf(owner, part); if (r === undefined) throw new Error(`${owner} has no part ${part}`); return r; }
}

function sameRows(a: readonly number[] | undefined, b: readonly number[] | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
const EMPTY_SEQ: readonly Guid[] = Object.freeze([]);
function sameSeq(a: readonly Guid[], b: readonly Guid[]): boolean { return a.length === b.length && a.every((x, i) => x === b[i]); }
function addTo(m: Map<string, number>, k: string, n: number): void { const v = (m.get(k) ?? 0) + n; if (v) m.set(k, v); else m.delete(k); }
/** 外面交进来的值：抄一份再冻（之后只共用）；已经冻住的（读出来的、别的格里的）原样共用。 */
function freezeData(o: Pairs, x: Pairs): Data {
  const own = (ps: Pairs): Pairs => (Object.isFrozen(ps) ? ps : ps.map(([k, v]) => Object.freeze([k, Object.isFrozen(v) || v === null || typeof v !== "object" ? v : deepFreeze(structuredClone(v))] as const)));
  return deepFreeze({ o: own(o), x: own(x) });
}
/** 换一个键：别的键原样共用；undefined = 拿掉。没变 = 同一个数组。 */
function withPair(ps: Pairs, name: string, value: Json | undefined): Pairs {
  const i = ps.findIndex(([k]) => k === name);
  if (value === undefined) return i < 0 ? ps : ps.filter((_, j) => j !== i);
  const out = ps.slice();
  if (i >= 0) out[i] = [name, value]; else out.push([name, value]);
  return out;
}
function repointPairs(ps: Pairs, map: ReadonlyMap<Guid, Guid>): Pairs {
  let ch = false;
  const out = ps.map(([k, v]) => { const y = jsonRepoint(v, map); if (y !== v) ch = true; return [k, y] as const; });
  return ch ? out : ps;
}

const EMPTY: readonly number[] = Object.freeze([]);
export function pairsProblem(p: Readonly<Record<string, Json>> | undefined, what: string): string | null {
  if (p === undefined) return null;
  for (const [k, v] of Object.entries(p)) { const e = jsonValueProblem(v, `${what}.${k}`); if (e) return e; }
  return null;
}
