// lib/workpiece/parts.ts —— parts（第二刀施工单第三节）：工件的第六个 WorkpieceComponent，一张表，所有定义的孩子都在里面，一行一个部件。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第二刀）
// 住撤销库的一块（"parts"），两张表：handles = 带 GUID 的表，一行一个 GUID（句柄；被指着的 GUID 文件里没有也照样有）；
// parts = 一行一个部件：part / owner / of 存句柄的行号（指着 handles 的栏），摆在哪的三样各带「写没写」，别的放在 json 那一栏（原样、有先后：{ o: override 里除了认得出的 transform 的键, x: 这一项里不认识的键 }）。
// 先后、和「这个定义在我这里指着谁」另记一份按定义的账（Keyed lists：owner → { rows, refs }），和表同一步写，撤销跟着走；上报的引用加一减一照它前后比。
// 句柄的行从来不删（撤销会把这一步加的拿掉）。不知道戳，不认识别的容器。
import { mintToken, type Changes as DocChanges, type Doc, type Step as DocStep, type Table, type TableDecl, type LoadColumn } from "../undo-tables/index.ts";
import { Keyed, deepFreeze, sameJson, jsonSize } from "./keyed.ts";
import { emptyRows, isStandardGuid, jsonRefs, jsonRepoint, jsonValueProblem } from "./report.ts";
import type { Guid, Json, ReadonlyNumbers, ReportSink, Transform } from "./types.ts";

type Vec3 = [number, number, number];
type Pairs = readonly (readonly [string, Json])[];
export interface PartItem { readonly guid: Guid; readonly of: Guid; readonly transform: Transform | null; readonly override: Pairs; readonly extra: Pairs }
interface ListEntry { readonly rows: readonly number[]; readonly refs: readonly (readonly [Guid, string])[] }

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
    { name: "json", type: "text" },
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

export class Parts {
  readonly lists: Keyed<ListEntry>;
  private readonly _doc: Doc;
  docChanges: DocChanges | null = null;

  constructor(doc: Doc) {
    this._doc = doc;
    this.lists = new Keyed<ListEntry>("part-lists", doc, sameJson, (v) => (v ? 32 + v.rows.length * 8 + jsonSize(v.refs) : 0));
  }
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
    const json: string[] = [];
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
        json.push(packJson(it.override, it.extra));
        rows.push(r++);
      }
      lists.push([o.owner, rows]);
    }
    const tok = () => mintToken();
    const col = (num: Float64Array | Int32Array, has?: Uint8Array): LoadColumn => ({ num, ...(has ? { has } : {}), token: tok() });
    this._doc.loadBlock(BLOCK, "parts", [HDECL, PDECL], new Map([
      ["handles", { rows: hs.length, columns: new Map([["guid", { vals: hs, token: tok() }]]), rowsToken: tok() }],
      ["parts", { rows: n, rowsToken: tok(), columns: new Map<string, LoadColumn>([
        ["part", col(part)], ["owner", col(owner)], ["of", col(of)],
        ["position", col(pos, hp)], ["rotation_axis", col(axis, ha)], ["rotation_angle", col(angle, hg)], ["scale", col(scale, hsc)],
        ["json", { vals: json, token: tok() }],
      ]) }],
    ]), tok());
    for (const [g, rows] of lists) this.lists.load(g, this._entry(rows));
  }

  // —— 读 ——
  rows(): number { return this._t.end; }
  alive(row: number): boolean { return this._t.alive(row); }
  guidOf(handle: number): Guid { return this._h.guid(handle); }
  handle(guid: Guid): number | undefined { const r = this._h.rowOf(guid); return r < 0 ? undefined : r; }
  guid(row: number): Guid { return this.guidOf(this._t.col("part")[row]); }
  owner(row: number): Guid { return this.guidOf(this._t.col("owner")[row]); }
  of(row: number): Guid { return this.guidOf(this._t.col("of")[row]); }
  /** 这个 asset 有一张认得出的孩子列表（读进来的、或者这一刀里加过部件的）。 */
  owns(owner: Guid): boolean { return this.lists.has(owner); }
  rowsOf(owner: Guid): readonly number[] { return this.lists.get(owner)?.rows ?? EMPTY; }
  rowOf(owner: Guid, part: Guid): number | undefined {
    const ho = this.handle(owner), hp = this.handle(part);
    if (ho === undefined || hp === undefined) return undefined;
    for (const r of this._h.referrersIn(hp, "parts", "part")) if (this._t.col("owner")[r] === ho) return r;
    return undefined;
  }
  placedBy(of: Guid): readonly number[] { const h = this.handle(of); return h === undefined ? EMPTY : this._h.referrersIn(h, "parts", "of"); }
  column(name: "owner" | "of" | CellColumn): ReadonlyNumbers { return this._t.col(name); }
  /** 转动的轴和角度总是一起写、一起拿掉，所以问轴那一栏。 */
  has(name: "position" | "rotation" | "scale"): ReadonlyNumbers { return this._t.has(name === "rotation" ? "rotation_axis" : name)!; }
  private _json(row: number): { o: Pairs; x: Pairs } { return JSON.parse(this._t.text("json", row)) as { o: Pairs; x: Pairs }; }
  override(row: number, name: string): Json | undefined { return this._json(row).o.find(([k]) => k === name)?.[1]; }
  overrideNames(row: number): readonly string[] { return this._json(row).o.map(([k]) => k); }
  extra(row: number, name: string): Json | undefined { return this._json(row).x.find(([k]) => k === name)?.[1]; }
  extraNames(row: number): readonly string[] { return this._json(row).x.map(([k]) => k); }

  /** 写回文件的那一项（3.3）：先 guid、of、override（transform 最前），再是不认识的键。 */
  item(row: number): Json {
    const t = this._t, j = this._json(row), ov: (readonly [string, Json])[] = [];
    const tr: [string, Json][] = [];
    const v3 = (c: string): Json => { const d = t.col(c); return [d[row * 3], d[row * 3 + 1], d[row * 3 + 2]]; };
    if (t.has("position")[row]) tr.push(["position", v3("position")]);
    if (t.has("rotation_axis")[row] && t.has("rotation_angle")[row]) tr.push(["rotation", { axis: v3("rotation_axis"), angle: t.col("rotation_angle")[row] }]);
    if (t.has("scale")[row]) tr.push(["scale", v3("scale")]);
    // 认不出的 transform 原样留在那一小段 JSON 里，写回时也排最前（3.3）
    const tj = j.o.find(([k]) => k === "transform");
    if (tr.length) ov.push(["transform", Object.fromEntries(tr)]); else if (tj) ov.push(tj);
    ov.push(...j.o.filter(([k]) => k !== "transform"));
    const out: (readonly [string, Json])[] = [["guid", this.guid(row)], ["of", { ref: this.of(row) }]];
    if (ov.length) out.push(["override", Object.fromEntries(ov)]);
    out.push(...j.x);
    return Object.fromEntries(out);
  }
  items(owner: Guid): Json[] { return this.rowsOf(owner).map((r) => this.item(r)); }

  /** 这个 GUID 在我这里指着谁（4.1）。 */
  refs(guid: Guid, out: (to: Guid, kind: string) => void): void { for (const [to, k] of this.lists.get(guid)?.refs ?? []) out(to, k); }

  /** 第二刀 2.1：部件的表哪几行、哪几栏；哪几个定义的孩子列表动了；指着谁的加一减一。 */
  report(out: ReportSink): void {
    const owners = new Set<Guid>();
    for (const f of this.lists.diffs()) {
      if (!sameJson(f.before?.rows, f.after?.rows)) owners.add(f.key);
      const d = new Map<string, number>();
      for (const [to, k] of f.before?.refs ?? []) d.set(`${k}\u0000${to}`, (d.get(`${k}\u0000${to}`) ?? 0) - 1);
      for (const [to, k] of f.after?.refs ?? []) d.set(`${k}\u0000${to}`, (d.get(`${k}\u0000${to}`) ?? 0) + 1);
      for (const [key, n] of d) { const [k, to] = key.split("\u0000"); for (let i = 0; i < Math.abs(n); i++) out.ref(f.key, to, k, n > 0 ? 1 : -1); }
    }
    const tc = this.docChanges?.tables.get(this._t) ?? null;
    if (tc) for (const xs of [tc.rows, tc.added]) for (let i = 0; i < xs.length; i++) { const r = xs[i]; if (this._t.alive(r)) owners.add(this.owner(r)); }
    if (tc || owners.size) out.parts(tc ?? emptyRows(), [...owners]);
  }

  // —— 写（都带着那一步；查在工件那一层先做完） ——
  private _hOf(step: DocStep, g: Guid): number { const r = this._h.rowOf(g); return r >= 0 ? r : this._h.addRow(step, { guid: g }); }
  private _entry(rows: readonly number[]): ListEntry {
    const refs: [Guid, string][] = [];
    for (const r of rows) {
      refs.push([this.of(r), "place"]);
      const j = this._json(r);
      for (const [, v] of [...j.o, ...j.x]) jsonRefs(v, (to) => refs.push([to, "mention"]));
    }
    return deepFreeze({ rows: rows.slice(), refs });
  }
  private _setList(step: DocStep, owner: Guid, rows: readonly number[]): void { this.lists.write(step, owner, this._entry(rows)); }
  private _at(owner: Guid, before: Guid | undefined, rows: readonly number[]): number {
    if (before === undefined) return rows.length;
    const r = this.rowOf(owner, before);
    const i = r === undefined ? -1 : rows.indexOf(r);
    if (i < 0) throw new Error(`no part ${before} in ${owner} to go before`);
    return i;
  }

  add(step: DocStep, owner: Guid, p: { guid: Guid; of: Guid; transform?: Transform; override?: Pairs; extra?: Pairs }, before?: Guid): number {
    const rows = this.rowsOf(owner);
    if (this.rowOf(owner, p.guid) !== undefined) throw new Error(`addPart: ${owner} already has a part ${p.guid}`);
    const at = this._at(owner, before, rows);
    const t = p.transform;
    const r = this._t.addRow(step, {
      part: this._hOf(step, p.guid), owner: this._hOf(step, owner), of: this._hOf(step, p.of),
      position: t?.position ?? null, rotation_axis: t?.rotation?.axis ?? null, rotation_angle: t?.rotation ? t.rotation.angle : null, scale: t?.scale ?? null,
      json: packJson(p.override ?? [], p.extra ?? []),
    });
    const next = rows.slice(); next.splice(at, 0, r);
    this._setList(step, owner, next);
    return r;
  }
  remove(step: DocStep, owner: Guid, part: Guid): void {
    const r = this._need(owner, part);
    this._t.deleteRow(step, r);
    this._setList(step, owner, this.rowsOf(owner).filter((x) => x !== r));
  }
  move(step: DocStep, owner: Guid, part: Guid, to: Guid, before?: Guid): void {
    const r = this._need(owner, part);
    if (to !== owner && this.rowOf(to, part) !== undefined) throw new Error(`movePart: ${to} already has a part ${part}`);
    if (before === part) throw new Error("movePart: a part cannot go before itself");
    if (to === owner) {
      const rest = this.rowsOf(owner).filter((x) => x !== r);
      const at = this._at(owner, before, rest);
      rest.splice(at, 0, r);
      this._setList(step, owner, rest);
      return;
    }
    const dest = this.rowsOf(to).slice();
    const at = this._at(to, before, dest);
    this._t.set(step, "owner", r, this._hOf(step, to));
    this._setList(step, owner, this.rowsOf(owner).filter((x) => x !== r));
    dest.splice(at, 0, r);
    this._setList(step, to, dest);
  }
  setOf(step: DocStep, owner: Guid, part: Guid, of: Guid): void {
    const r = this._need(owner, part);
    this._t.set(step, "of", r, this._hOf(step, of));
    this._setList(step, owner, this.rowsOf(owner));
  }
  setCells(step: DocStep, column: CellColumn, rows: ArrayLike<number>, values: ArrayLike<number> | null): void {
    const w = WIDTH[column];
    for (let i = 0; i < rows.length; i++) {
      if (!this._t.alive(rows[i])) throw new Error(`setPartCells: row ${rows[i]} is not a part`);
      if (this._json(rows[i]).o.some(([k]) => k === "transform")) throw new Error(`setPartCells: part ${this.guid(rows[i])} has a transform this program cannot read; it stays as it is (writing cells would make a second transform)`);
    }
    if (values && values.length !== rows.length * w) throw new Error(`setPartCells: ${column} wants ${rows.length} × ${w} numbers`);
    if (values) for (let i = 0; i < values.length; i++) if (!Number.isFinite(values[i])) throw new Error(`setPartCells: ${values[i]} is not a finite number`);
    for (let i = 0; i < rows.length; i++) {
      const v = values ? (w === 1 ? values[i] : Array.from({ length: w }, (_, k) => values[i * w + k])) : null;
      this._t.set(step, column, rows[i], v);
    }
  }
  setOverride(step: DocStep, owner: Guid, part: Guid, name: string, value: Json | undefined): void {
    const r = this._need(owner, part);
    const j = this._json(r);
    const o = j.o.slice(), i = o.findIndex(([k]) => k === name);
    if (value === undefined) { if (i >= 0) o.splice(i, 1); } else if (i >= 0) o[i] = [name, value]; else o.push([name, value]);
    this._t.set(step, "json", r, packJson(o, j.x));
    this._setList(step, owner, this.rowsOf(owner));
  }
  /** 把一个部件那一小段 JSON 里的引用照表改掉（4.2）。 */
  repointRow(step: DocStep, owner: Guid, r: number, map: ReadonlyMap<Guid, Guid>): void {
    const j = this._json(r);
    const o = j.o.map(([k, v]) => [k, jsonRepoint(v, map)] as const), x = j.x.map(([k, v]) => [k, jsonRepoint(v, map)] as const);
    const of = map.get(this.of(r));
    const text = packJson(o, x);
    if (text === this._t.text("json", r) && of === undefined) return;
    if (text !== this._t.text("json", r)) this._t.set(step, "json", r, text);
    if (of !== undefined) this._t.set(step, "of", r, this._hOf(step, of));
    this._setList(step, owner, this.rowsOf(owner));
  }
  /** 照表改掉这个定义的部件摆的是谁、部件那一小段 JSON 里的引用（4.1）。 */
  repoint(step: DocStep, owner: Guid, map: ReadonlyMap<Guid, Guid>): void { for (const r of this.rowsOf(owner)) this.repointRow(step, owner, r, map); }
  /** 删一个 asset：拿掉它自己那张孩子列表里的部件。 */
  removeOwner(step: DocStep, owner: Guid): void {
    if (!this.lists.has(owner)) return;
    for (const r of this.rowsOf(owner)) this._t.deleteRow(step, r);
    this.lists.write(step, owner, undefined);
  }
  /** 抄一份（4.2）：部件的 GUID 照抄。 */
  copy(step: DocStep, from: Guid, to: Guid): void {
    if (!this.lists.has(from)) return;
    const t = this._t, rows: number[] = [];
    for (const r of this.rowsOf(from)) {
      const v3 = (c: string): number[] | null => (t.has(c)[r] ? [t.col(c)[r * 3], t.col(c)[r * 3 + 1], t.col(c)[r * 3 + 2]] : null);
      rows.push(t.addRow(step, {
        part: t.col("part")[r], owner: this._hOf(step, to), of: t.col("of")[r],
        position: v3("position"), rotation_axis: v3("rotation_axis"), rotation_angle: t.has("rotation_angle")[r] ? t.col("rotation_angle")[r] : null, scale: v3("scale"),
        json: t.text("json", r),
      }));
    }
    this._setList(step, to, rows);
  }
  private _need(owner: Guid, part: Guid): number { const r = this.rowOf(owner, part); if (r === undefined) throw new Error(`${owner} has no part ${part}`); return r; }
}

const EMPTY: readonly number[] = Object.freeze([]);
function packJson(o: Pairs, x: Pairs): string { return JSON.stringify({ o, x }); }
export function pairsProblem(p: Readonly<Record<string, Json>> | undefined, what: string): string | null {
  if (p === undefined) return null;
  for (const [k, v] of Object.entries(p)) { const e = jsonValueProblem(v, `${what}.${k}`); if (e) return e; }
  return null;
}
