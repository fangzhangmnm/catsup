// lib/workpiece/attributes.ts —— attributes（定义第五稿第三节）：每一行至多一份 geometry = 按图元种类分的表，一列一条定宽稠密的数组。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
// 表住令牌库（lib/undo-tables）：一种图元一块，块的名字 = GUID + 种类（不再是包里的路径）。几何的说明、列的说明、有哪几种图元另存在一份按 GUID 的说明里（Keyed）。
// 行号在一次打开里稳定：删掉留洞，新行先填洞（令牌库本来就这样）；存盘只写活着的行、重新编号（在 geometry-codec 里）。不知道戳，不认识别的容器。
import type { Doc, Step as DocStep, Table, TableDecl, LoadTable, ColumnDecl, TouchView } from "../undo-tables/index.ts";
import { Keyed, deepFreeze, sameJson, jsonSize } from "./keyed.ts";
import type { ColumnInfo, Geometry, Json } from "./types.ts";

/** columns 的键 = `种类\u0000列名`。note 是几何整份的说明（safetensors 头里的 __metadata__，值都是字符串）。 */
export interface GeoNotes { readonly kinds: readonly string[]; readonly note: { readonly [k: string]: string }; readonly columns: { readonly [k: string]: Json } }
export interface NewColumn { readonly name: string; readonly type: "f64" | "i32" | "u8"; readonly width?: number; readonly optional?: boolean; readonly note?: Json }

const bid = (guid: string, kind: string): string => `${guid}\u0000${kind}`;
const ck = (kind: string, col: string): string => `${kind}\u0000${col}`;

export class Attributes {
  readonly notes: Keyed<GeoNotes>;
  private readonly _doc: Doc;
  private _touched = new Set<string>();

  constructor(doc: Doc) { this._doc = doc; this.notes = new Keyed<GeoNotes>("attributes", doc, sameJson, jsonSize); }

  has(guid: string): boolean { return this.notes.has(guid); }
  /** 这一段里写过表的、说明真变了的。 */
  touched(): string[] { return [...new Set([...this._touched, ...this.notes.changed()])]; }
  endSegment(): void { this._touched.clear(); }

  /** 打开文件时放进去（不是一步）。 */
  load(guid: string, notes: GeoNotes, kinds: ReadonlyMap<string, { decl: TableDecl; data: LoadTable }>): void {
    this.notes.load(guid, deepFreeze(notes));
    for (const [kind, { decl, data }] of kinds) this._doc.loadBlock(bid(guid, kind), "attributes", [decl], new Map([[kind, data]]), "load");
  }

  table(guid: string, kind: string): Table {
    const t = this._doc.block(bid(guid, kind))?.tables?.get(kind);
    if (!t) throw new Error(`asset ${guid} has no ${kind} in its geometry`);
    return t;
  }

  view(guid: string): Geometry | null {
    const n = this.notes.get(guid);
    if (!n) return null;
    const self = this;
    return Object.freeze({
      note: n.note,
      kinds: () => n.kinds,
      rows: (k: string) => self.table(guid, k).end,
      alive: (k: string, r: number) => self.table(guid, k).alive(r),
      columns: (k: string): readonly ColumnInfo[] => self.table(guid, k).columns.map((c) => ({ name: c.name, type: c.type as ColumnInfo["type"], width: c.width ?? 1, optional: !!c.optional, note: n.columns[ck(k, c.name)] ?? null })),
      column: (k: string, name: string) => {
        const t = self.table(guid, k), c = t.columns.find((x) => x.name === name);
        if (!c) throw new Error(`${k} has no column ${name}`);
        const xs = Array.prototype.slice.call(t.col(name), 0, t.end * (c.width ?? 1)) as number[];
        return c.type === "f64" ? Float64Array.from(xs) : c.type === "i32" ? Int32Array.from(xs) : Uint8Array.from(xs);
      },
      has: (k: string, name: string) => {
        const t = self.table(guid, k), c = t.columns.find((x) => x.name === name);
        return c?.optional ? Uint8Array.from(Array.prototype.slice.call(t.has(name), 0, t.end) as number[]) : null;
      },
    });
  }

  addColumn(step: DocStep, guid: string, kind: string, c: NewColumn): void {
    const n = this.notes.get(guid) ?? { kinds: [], note: {}, columns: {} };
    const decl: ColumnDecl = { name: c.name, type: c.type, ...((c.width ?? 1) !== 1 ? { width: c.width } : {}), ...(c.optional ? { optional: true } : {}) };
    let kinds = n.kinds;
    if (!kinds.includes(kind)) { this._doc.addBlock(step, bid(guid, kind), "attributes", [{ name: kind, guid: false, columns: [decl] }]); kinds = [...kinds, kind]; }
    else this.table(guid, kind).addColumn(step, decl);
    const columns = { ...n.columns };
    if (c.note !== undefined && c.note !== null) columns[ck(kind, c.name)] = structuredClone(c.note);
    this.notes.write(step, guid, deepFreeze({ kinds, note: n.note, columns }));
    this._touched.add(guid);
  }
  removeColumn(step: DocStep, guid: string, kind: string, name: string): void {
    const n = this._need(guid);
    this.table(guid, kind).removeColumn(step, name);
    const columns = { ...n.columns };
    delete columns[ck(kind, name)];
    this.notes.write(step, guid, deepFreeze({ ...n, columns }));
    this._touched.add(guid);
  }
  setNote(step: DocStep, guid: string, where: "geometry" | { kind: string; column: string }, note: Json): void {
    const n = this.notes.get(guid) ?? { kinds: [], note: {}, columns: {} };
    if (where === "geometry") {
      if (!note || typeof note !== "object" || Array.isArray(note) || Object.values(note).some((v) => typeof v !== "string")) throw new Error("the geometry note is an object of strings (it is the safetensors header metadata)");
      this.notes.write(step, guid, deepFreeze({ ...n, note: structuredClone(note) as { [k: string]: string } }));
    } else {
      this.table(guid, where.kind);
      if (!this.table(guid, where.kind).columns.some((c) => c.name === where.column)) throw new Error(`${where.kind} has no column ${where.column}`);
      const columns = { ...n.columns };
      if (note === null) delete columns[ck(where.kind, where.column)]; else columns[ck(where.kind, where.column)] = structuredClone(note);
      this.notes.write(step, guid, deepFreeze({ ...n, columns }));
    }
    this._touched.add(guid);
  }
  addRows(step: DocStep, guid: string, kind: string, count: number): number[] {
    const t = this.table(guid, kind), out: number[] = [];
    for (let i = 0; i < count; i++) out.push(t.addRow(step));
    this._touched.add(guid);
    return out;
  }
  removeRows(step: DocStep, guid: string, kind: string, rows: ArrayLike<number>): void {
    const t = this.table(guid, kind);
    for (let i = 0; i < rows.length; i++) t.deleteRow(step, rows[i]);
    this._touched.add(guid);
  }
  setCells(step: DocStep, guid: string, kind: string, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void {
    this.table(guid, kind).setMany(step, column, rows, values);
    this._touched.add(guid);
  }
  touchCells(step: DocStep, guid: string, kind: string, column: string, rows: ArrayLike<number>): TouchView {
    const v = this.table(guid, kind).touch(step, column, rows);
    this._touched.add(guid);
    return v;
  }
  /** 加删 asset 时工件叫的：把这一行交出来（撤销时放回去由撤销本身做）。 */
  removeAll(step: DocStep, guid: string): void {
    const n = this.notes.get(guid);
    if (!n) return;
    for (const k of n.kinds) this._doc.removeBlock(step, bid(guid, k));
    this.notes.write(step, guid, undefined);
    this._touched.add(guid);
  }

  private _need(guid: string): GeoNotes { const n = this.notes.get(guid); if (!n) throw new Error(`asset ${guid} has no geometry`); return n; }
}
