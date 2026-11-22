// lib/workpiece/attributes.ts —— attributes（定义第五稿第三节）：每一行至多一份 geometry = 按图元种类分的表，一列一条定宽稠密的数组。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
// 表住令牌库（lib/undo-tables）：一种图元一块，块的名字 = GUID + 种类（不再是包里的路径）。几何的说明、列的说明、有哪几种图元另存在一份按 GUID 的说明里（Keyed）。
// 行号在一次打开里稳定：删掉留洞，新行先填洞（令牌库本来就这样）；存盘只写活着的行、重新编号（在 geometry-codec 里）。不知道戳，不认识别的容器。
// 第二刀（edited 2026-11-20 by Claude Opus 5.5）：上报照撤销库这一次发布的清单（写了又写回原值的不算）；读出来的列是真的那一条，不抄；整块放进来（addGeometryKind）。
import { mintToken, NUMBER_TYPES, isNumeric, isNumbersOf, makeNumbers, type NumberArray, type NumberType, type Changes as DocChanges, type Doc, type Step as DocStep, type Table, type TableDecl, type LoadTable, type LoadColumn, type ColumnDecl, type TouchView } from "../undo-tables/index.ts";
import { Keyed, deepFreeze, sameJson, jsonSize, type AssetData } from "./keyed.ts";
import { emptyRows, geometryNoteProblem } from "./report.ts";
import type { ColumnInfo, Geometry, Json, ReadonlyNumbers, ReportSink, RowsChange } from "./types.ts";

/** columns 的键 = `种类\u0000列名`。note 是几何整份的说明（safetensors 头里的 __metadata__，值都是字符串）。 */
export interface GeoNotes { readonly kinds: readonly string[]; readonly note: { readonly [k: string]: string }; readonly columns: { readonly [k: string]: Json } }
export interface NewColumn { readonly name: string; readonly type: NumberType; readonly width?: number; readonly optional?: boolean; readonly note?: Json }

/** 把一列的前 n 格拷成一条新的（抄一份时用；不碰原来那一条）。 */
function copyOut(type: NumberType, xs: ArrayLike<number>, n: number): NumberArray {
  const o = makeNumbers(type, n);
  for (let i = 0; i < n; i++) o[i] = xs[i];
  return o;
}
const bid = (guid: string, kind: string): string => `${guid}\u0000${kind}`;
const ck = (kind: string, col: string): string => `${kind}\u0000${col}`;

export class Attributes implements AssetData {
  readonly notes: Keyed<GeoNotes>;
  private readonly _doc: Doc;

  constructor(doc: Doc) { this._doc = doc; this.notes = new Keyed<GeoNotes>("attributes", doc, sameJson, jsonSize); }

  has(guid: string): boolean { return this.notes.has(guid); }
  // 第七刀 2.4（edited 2026-11-21 by Claude Opus 5.5）：翻转的记账只在几何整块说明那一份里（表这一层照撤销库的清单报）
  clearFlips(): void { this.notes.clearFlips(); }
  beforeRewind(_k: number): void { /* 没有要准备的 */ }
  get flipsOnly(): boolean { return this.notes.flipsOnly; }
  set flipsOnly(v: boolean) { this.notes.flipsOnly = v; }

  /** 第二刀 2.1：哪个 asset 的哪种图元哪几行、哪几栏；说明变了的栏也算那一栏变了；几何整块的说明变了单报。 */
  report(out: ReportSink, tables: DocChanges | null): void {
    const per = new Map<string, Map<string, RowsChange>>();
    const put = (g: string, k: string, c: RowsChange) => { let m = per.get(g); if (!m) per.set(g, (m = new Map())); m.set(k, c); };
    const dc = tables;
    if (dc) {
      for (const [t, c] of dc.tables) {
        if (t.block.kind !== "attributes") continue;
        const [g, k] = t.block.id.split("\u0000");
        put(g, k, c);
      }
      for (const b of dc.blocksAdded) if (b.kind === "attributes") { const [g, k] = b.id.split("\u0000"); const t = b.tables?.get(k); put(g, k, t ? allRows(t, "added") : emptyRows()); }
      for (const b of dc.blocksRemoved) if (b.kind === "attributes") { const [g, k] = b.id.split("\u0000"); const t = b.tables?.get(k); put(g, k, t ? allRows(t, "removed") : emptyRows()); }
    }
    for (const f of this.notes.diffs()) {
      const a = f.before, b = f.after;
      if (!a || !b) { if (!per.has(f.key)) out.geometryNote(f.key); continue; }
      if (!sameJson(a.note, b.note)) out.geometryNote(f.key);
      for (const key of new Set([...Object.keys(a.columns), ...Object.keys(b.columns)])) {
        if (sameJson(a.columns[key], b.columns[key])) continue;
        const [k, col] = key.split("\u0000");
        const prev = per.get(f.key)?.get(k);
        if (prev?.columns.includes(col) || prev?.columnsAdded.includes(col) || prev?.columnsRemoved.includes(col)) continue;
        put(f.key, k, prev ? { ...prev, columns: [...prev.columns, col] } : { ...emptyRows(), columns: [col] });
      }
    }
    for (const [g, m] of per) for (const [k, c] of m) out.rows(g, k, c);
  }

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
      column: (k: string, name: string): ReadonlyNumbers => {
        const t = self.table(guid, k);
        if (!t.hasColumn(name)) throw new Error(`${k} has no column ${name}`);
        return t.col(name);
      },
      has: (k: string, name: string): ReadonlyNumbers | null => {
        const t = self.table(guid, k), c = t.columns.find((x) => x.name === name);
        return c?.optional ? t.has(name) : null;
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
  }
  removeColumn(step: DocStep, guid: string, kind: string, name: string): void {
    const n = this._need(guid);
    const t = this.table(guid, kind);
    t.removeColumn(step, name);
    const columns = { ...n.columns };
    delete columns[ck(kind, name)];
    // 第三刀第四节：删掉最后一列，这种图元就没有了（它是从列的名字推出来的，不是一样存着的东西）
    const last = t.columns.length === 0;
    if (last) this._doc.removeBlock(step, bid(guid, kind));
    this.notes.write(step, guid, deepFreeze({ ...n, kinds: last ? n.kinds.filter((k) => k !== kind) : n.kinds, columns }));
  }
  setNote(step: DocStep, guid: string, where: "geometry" | { kind: string; column: string }, note: Json): void {
    const n = this.notes.get(guid) ?? { kinds: [], note: {}, columns: {} };
    if (where === "geometry") {
      if (!note || typeof note !== "object" || Array.isArray(note) || Object.values(note).some((v) => typeof v !== "string")) throw new Error("the geometry note is an object of strings (it is the safetensors header metadata)");
      const p = geometryNoteProblem(note as { [k: string]: unknown }, n.kinds.flatMap((k) => this.table(guid, k).columns.map((c) => `${k}.${c.name}`)));
      if (p) throw new Error(`setNote: ${p}`);
      this.notes.write(step, guid, deepFreeze({ ...n, note: structuredClone(note) as { [k: string]: string } }));
    } else {
      this.table(guid, where.kind);
      if (!this.table(guid, where.kind).columns.some((c) => c.name === where.column)) throw new Error(`${where.kind} has no column ${where.column}`);
      const columns = { ...n.columns };
      if (note === null) delete columns[ck(where.kind, where.column)]; else columns[ck(where.kind, where.column)] = structuredClone(note);
      this.notes.write(step, guid, deepFreeze({ ...n, columns }));
    }
  }
  addRows(step: DocStep, guid: string, kind: string, count: number): number[] {
    const t = this.table(guid, kind), out: number[] = [];
    for (let i = 0; i < count; i++) out.push(t.addRow(step));
    return out;
  }
  removeRows(step: DocStep, guid: string, kind: string, rows: ArrayLike<number>): void {
    const t = this.table(guid, kind);
    for (let i = 0; i < rows.length; i++) t.deleteRow(step, rows[i]);
  }
  setCells(step: DocStep, guid: string, kind: string, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void {
    this.table(guid, kind).setMany(step, column, rows, values);
  }
  touchCells(step: DocStep, guid: string, kind: string, column: string, rows: ArrayLike<number>): TouchView {
    const v = this.table(guid, kind).touch(step, column, rows);
    return v;
  }
  /** 一种图元整块放进来（第二刀 2.5 第 3 条）：递进来的数组之后归工件（不拷）；撤销 = 整块拿掉。 */
  addGeometryKind(step: DocStep, guid: string, kind: string, rows: number, columns: readonly { info: NewColumn; data: ReadonlyNumbers; has?: ReadonlyNumbers }[]): void {
    const n = this.notes.get(guid) ?? { kinds: [], note: {}, columns: {} };
    if (n.kinds.includes(kind)) throw new Error(`addGeometryKind: ${guid} already has ${kind}`);
    if (!Number.isInteger(rows) || rows < 0) throw new Error(`addGeometryKind: rows ${rows} is not a count`);
    const p = geometryNoteProblem(n.note, columns.map((c) => `${kind}.${c.info.name}`));
    if (p) throw new Error(`addGeometryKind: ${p}`);
    const decls: ColumnDecl[] = [], load = new Map<string, LoadColumn>(), colNotes = { ...n.columns };
    for (const { info: c, data, has } of columns) {
      const w = c.width ?? 1;
      if (!isNumeric(c.type)) throw new Error(`addGeometryKind: ${kind}.${c.name} type ${String(c.type)} is not one of ${Object.keys(NUMBER_TYPES).join(" / ")}`);
      if (!isNumbersOf(c.type, data)) throw new Error(`addGeometryKind: ${kind}.${c.name} is ${c.type}; hand in a ${NUMBER_TYPES[c.type].array.name}`);
      if (data.length !== rows * w) throw new Error(`addGeometryKind: ${kind}.${c.name} has ${data.length} numbers, not ${rows} × ${w}`);
      if (!!c.optional !== !!has) throw new Error(`addGeometryKind: ${kind}.${c.name} ${c.optional ? "is optional and needs has" : "is not optional and takes no has"}`);
      if (has && (!(has instanceof Uint8Array) || has.length !== rows)) throw new Error(`addGeometryKind: ${kind}.${c.name}.has is not a Uint8Array of ${rows}`);
      decls.push({ name: c.name, type: c.type, ...(w !== 1 ? { width: w } : {}), ...(c.optional ? { optional: true } : {}) });
      load.set(c.name, { num: data as NumberArray, ...(has ? { has: has as Uint8Array } : {}), token: mintToken() });
      if (c.note !== undefined && c.note !== null) colNotes[ck(kind, c.name)] = structuredClone(c.note);
    }
    this._doc.addLoadedBlock(step, bid(guid, kind), "attributes", [{ name: kind, guid: false, columns: decls }], new Map([[kind, { rows, columns: load, rowsToken: mintToken() }]]), mintToken());
    this.notes.write(step, guid, deepFreeze({ kinds: [...n.kinds, kind], note: n.note, columns: colNotes }));
  }
  /** 抄一份（第二刀 4.2）：每一种整块放进来（死行照样带着、同一步里再删掉，行号不变）；说明整份照抄。 */
  copy(step: DocStep, from: string, to: string): void {
    const n = this.notes.get(from);
    if (!n) return;
    for (const k of n.kinds) {
      const t = this.table(from, k), rows = t.end;
      const cols = t.columns.map((c) => {
        const w = c.width ?? 1;
        return {
          info: { name: c.name, type: c.type as NewColumn["type"], ...(w !== 1 ? { width: w } : {}), ...(c.optional ? { optional: true } : {}) },
          data: copyOut(c.type as NumberType, t.col(c.name), rows * w), ...(c.optional ? { has: copyOut("bool", t.has(c.name), rows) } : {}),
        };
      });
      this.addGeometryKind(step, to, k, rows, cols);
      const dead: number[] = [];
      for (let r = 0; r < rows; r++) if (!t.alive(r)) dead.push(r);
      if (dead.length) this.removeRows(step, to, k, dead);
    }
    this.notes.write(step, to, n);
  }
  /** 加删 asset 时工件叫的：把这一行交出来（撤销时放回去由撤销本身做）。 */
  /** 几何里没有引用（第三刀之二第四节：没有的答空）。 */
  refs(_guid: string, _out: (to: string, kind: string) => void): void { /* 没有引用 */ }
  repoint(_step: DocStep, _guid: string, _map: ReadonlyMap<string, string>): void { /* 没有引用 */ }
  remove(step: DocStep, guid: string): void { this.removeAll(step, guid); }
  removeAll(step: DocStep, guid: string): void {
    const n = this.notes.get(guid);
    if (!n) return;
    for (const k of n.kinds) this._doc.removeBlock(step, bid(guid, k));
    this.notes.write(step, guid, undefined);
  }

  private _need(guid: string): GeoNotes { const n = this.notes.get(guid); if (!n) throw new Error(`asset ${guid} has no geometry`); return n; }
}

function allRows(t: Table, side: "added" | "removed"): RowsChange {
  const rs: number[] = [];
  for (let r = 0; r < t.end; r++) if (t.alive(r)) rs.push(r);
  const names = t.columns.map((c) => c.name), E = new Int32Array(0), R = Int32Array.from(rs);
  return side === "added"
    ? { rows: E, added: R, removed: E, columns: [], columnsAdded: names, columnsRemoved: [] }
    : { rows: E, added: E, removed: R, columns: [], columnsAdded: [], columnsRemoved: names };
}
