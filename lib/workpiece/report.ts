// lib/workpiece/report.ts —— 上报收成清单（第二刀施工单 2.1 / 2.2）；JSON 里的引用（4.1）；名字和值（2.5 第 2 条：动作和进门用同一张表）。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第二刀）· edited 2026-11-21（第七刀：工作台那一栏）
import { isGuidText } from "../undo-tables/decl.ts";
import type { AssetChange, Changes, Guid, Json, RefDelta, ReportSink, RowsChange } from "./types.ts";

const EMPTY = Object.freeze(new Int32Array(0));

/** 收上报：工件问一次每一样数据，交出一份清单。 */
export class Collector implements ReportSink {
  readonly addedSet = new Set<Guid>();
  readonly removedSet = new Set<Guid>();
  private _props = new Map<Guid, Set<string>>();
  private _geo = new Map<Guid, Map<string, RowsChange>>();
  private _blob = new Set<Guid>();
  private _emb = new Set<Guid>();
  private _partsOwners = new Set<Guid>();
  private _partsOrder = new Set<Guid>();
  private _parts: RowsChange | null = null;
  private _refs = new Map<string, { from: Guid; to: Guid; kind: string; n: number }>();
  private _wb = new Set<string>();

  added(g: Guid): void { this.addedSet.add(g); }
  removed(g: Guid): void { this.removedSet.add(g); }
  properties(g: Guid, names: readonly string[]): void {
    if (!names.length) return;
    let s = this._props.get(g); if (!s) this._props.set(g, (s = new Set()));
    for (const n of names) s.add(n);
  }
  rows(g: Guid, kind: string, c: RowsChange): void { this._geoOf(g).set(kind, c); }
  geometryNote(g: Guid): void { this._geoOf(g); }
  parts(c: RowsChange, owners: readonly Guid[], ordered: readonly Guid[] = []): void { this._parts = c; for (const o of owners) this._partsOwners.add(o); for (const o of ordered) { this._partsOwners.add(o); this._partsOrder.add(o); } }
  blob(g: Guid): void { this._blob.add(g); }
  embedded(g: Guid): void { this._emb.add(g); }
  ref(from: Guid, to: Guid, kind: string, delta: number): void {
    if (!delta) return;
    const k = `${from}\u0000${to}\u0000${kind}`;
    const e = this._refs.get(k);
    if (e) e.n += delta; else this._refs.set(k, { from, to, kind, n: delta });
  }
  /** 工作台（第七刀 2.1）：不进 touched（不换戳），只进清单的 workbench 那一栏。 */
  workbench(name: string): void { this._wb.add(name); }
  /** 第三刀之二第二节第 1 条第 ③ 下：里面的画落定之后只补问 embedded 那一样——先把它原来报的清掉。 */
  resetEmbedded(): void { this._emb.clear(); }
  private _geoOf(g: Guid): Map<string, RowsChange> { let m = this._geo.get(g); if (!m) this._geo.set(g, (m = new Map())); return m; }

  /** 这一段里有东西真变了的 asset（加进来的、内容变了的；拿掉的不算——它没有行可以换戳）。 */
  touched(alive: (g: Guid) => boolean): Guid[] {
    const out = new Set<Guid>(this.addedSet);
    for (const g of [...this._props.keys(), ...this._geo.keys(), ...this._blob, ...this._emb, ...this._partsOwners]) if (alive(g) && !this.removedSet.has(g)) out.add(g);
    return [...out];
  }

  changes(why: Changes["why"], alive: (g: Guid) => boolean): Changes {
    const changed = new Map<Guid, AssetChange>();
    const all = new Set<Guid>([...this._props.keys(), ...this._geo.keys(), ...this._blob, ...this._emb, ...this._partsOwners]);
    for (const g of all) {
      if (this.addedSet.has(g) || this.removedSet.has(g) || !alive(g)) continue;
      changed.set(g, Object.freeze({
        properties: Object.freeze([...(this._props.get(g) ?? [])]),
        geometry: this._geo.get(g) ?? null,
        blob: this._blob.has(g), embedded: this._emb.has(g), parts: this._partsOwners.has(g), partsOrder: this._partsOrder.has(g),
      }));
    }
    // 第三刀之二第二节第 3 条：同一组至多一条，净数是零的不出现
    const refs: RefDelta[] = [];
    for (const e of this._refs.values()) if (e.n) refs.push(Object.freeze({ from: e.from, to: e.to, kind: e.kind, delta: e.n }));
    return Object.freeze({ why, added: Object.freeze([...this.addedSet]), removed: Object.freeze([...this.removedSet]), changed, parts: this._parts, refs: Object.freeze(refs), workbench: Object.freeze([...this._wb].sort()) });
  }
}

export const emptyRows = (): RowsChange => Object.freeze({ rows: EMPTY, added: EMPTY, removed: EMPTY, columns: [], columnsAdded: [], columnsRemoved: [] });

// ───────────── JSON 里的引用（4.1）：一个对象，恰好一个键 ref，值是一段文字 ─────────────

export function isRef(v: Json | undefined): v is { readonly ref: string } {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const ks = Object.keys(v);
  return ks.length === 1 && ks[0] === "ref" && typeof (v as { ref: unknown }).ref === "string";
}
/** 任何深度。同一个指了两次就叫两次。 */
export function jsonRefs(v: Json | undefined, out: (to: Guid) => void): void {
  if (!v || typeof v !== "object") return;
  if (isRef(v)) { out(v.ref); return; }
  if (Array.isArray(v)) { for (const x of v) jsonRefs(x, out); return; }
  for (const x of Object.values(v as { [k: string]: Json })) jsonRefs(x, out);
}
/** 照表改掉（没在表里的、找不到的原样）。没改 = 原样返回同一个值。 */
export function jsonRepoint(v: Json, map: ReadonlyMap<Guid, Guid>): Json {
  if (!v || typeof v !== "object") return v;
  if (isRef(v)) { const to = map.get(v.ref); return to === undefined ? v : { ref: to }; }
  if (Array.isArray(v)) { let ch = false; const o = v.map((x) => { const y = jsonRepoint(x, map); if (y !== x) ch = true; return y; }); return ch ? o : v; }
  let ch = false;
  const o: Record<string, Json> = {};
  for (const [k, x] of Object.entries(v as { [k: string]: Json })) { const y = jsonRepoint(x, map); if (y !== x) ch = true; o[k] = y; }
  return ch ? o : v;
}

// ───────────── 名字和值（2.5 第 2 条）：动作当场拒、进门算这个 asset 坏了，同一张表 ─────────────

export const isStandardGuid = (g: unknown): g is string => typeof g === "string" && isGuidText(g);
export function guidProblem(g: unknown): string | null { return isStandardGuid(g) ? null : `GUID ${JSON.stringify(g)} is not a lower-case 8-4-4-4-12 UUID`; }
export function propertyNameProblem(name: string): string | null { return name.startsWith("_") ? `property ${name} starts with an underscore (those belong to the meta)` : null; }
/** JSON 写不出的：NaN、无穷大、undefined、不是普通对象和数组的东西。 */
export function jsonValueProblem(v: unknown, at = "value"): string | null {
  if (v === null || typeof v === "boolean" || typeof v === "string") return null;
  if (typeof v === "number") return Number.isFinite(v) ? null : `${at} is ${v}, which JSON cannot write`;
  if (v === undefined) return `${at} is undefined, which JSON cannot write`;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const p = jsonValueProblem(v[i], `${at}[${i}]`); if (p) return p; } return null; }
  if (typeof v === "object") {
    const proto = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null) return `${at} is not a plain object or array`;
    for (const [k, x] of Object.entries(v)) { const p = jsonValueProblem(x, `${at}.${k}`); if (p) return p; }
    return null;
  }
  return `${at} is a ${typeof v}, which JSON cannot write`;
}
/** 几何整块说明里的键和某一列的全名（种类.列名）一样。 */
export function geometryNoteProblem(note: { readonly [k: string]: unknown }, columns: Iterable<string>): string | null {
  for (const c of columns) if (Object.prototype.hasOwnProperty.call(note, c)) return `the geometry note has a key ${c}, which is also a column`;
  return null;
}
