// lib/definition-graph/properties.ts —— 属性的读法（提案 10.3；施工单第五节、第四十一节第 1 刀）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// 一样东西 = 单子里的一行。只读表和展开的单子，不写、不存任何值（9.9 第 4 条：不留第二份）。
// · 摆放（位置、旋转、缩放）只看部件；往里传的（层、藏、锁）部件没写就往上找写了的那一级（from = inherited）；
//   只许在定义上的只看定义（部件上有那一行 = ignoredOnPart）；别的：部件上那一行在就整行用部件的（QA-2：一张表算一个单位），不在就看定义。
// · 部件那一行在、栏都没有值 = 明写「没有」（explicitNone），不往定义上找。
// · 同名的表在部件那一块和 common 里声明不一样（人的表按块声明）：逐栏比类型和宽度，对不上的栏名进 mismatch，值照部件的读。
import { BLOCK_TABLES, COMMON_BLOCK, LISTING_TABLES, ON_DEFINITION_ONLY, ON_GEOMETRY_ONLY, RESOURCE_TABLES, blockId, type ProjectFile } from "../file-format/index.ts";
import type { Block, Table } from "../undo-tables/index.ts";
import type { Expansion } from "./expansion.ts";
import type { DefIndex, HomePath, Where } from "./types.ts";
import { readRow, rowHasValue, type RowValue } from "./rows.ts";

export type PropertySource = "part" | "definition" | "inherited" | "none";
export interface PropertyRead {
  readonly table: string;
  /** 属性：那一行的值（按栏名；引用栏 = GUID；整数格 = 米；没写的可选栏 = null）。没有那一行、明细 = null。 */
  readonly value: RowValue | null;
  /** 明细：定义上的每一行，照行号的先后。属性 = null。 */
  readonly rows: readonly RowValue[] | null;
  readonly from: PropertySource;
  /** 从哪一样上读来的（部件、定义、传下来时写它的那一级部件）。none = null。 */
  readonly at: Where | null;
  readonly explicitNone: boolean;
  readonly mismatch: readonly string[];
  readonly ignoredOnPart: boolean;
  /** 人的表（程序不认识的）。 */
  readonly custom: boolean;
  /** 程序的表上人的栏。 */
  readonly customColumns: readonly string[];
}

const PROGRAM = new Map<string, number>(BLOCK_TABLES.map((t, i) => [t.name, i]));
const LISTINGS = new Set(LISTING_TABLES.map((t) => t.name));
const PLACEMENT = new Set(["part", "position", "rotation", "scale"]);
const INHERITED = new Set(["in_layer", "hidden", "locked"]);
const DEF_ONLY = new Set<string>([...ON_DEFINITION_ONLY, ...ON_GEOMETRY_ONLY, ...RESOURCE_TABLES, "imports", "external_file", "embed_block", "shelf_folder", "shelf_item"]);

export class Properties {
  readonly file: ProjectFile;
  readonly home: HomePath;
  constructor(file: ProjectFile, home: HomePath) { this.file = file; this.home = home; }

  /** 单子里第 row 行那个物体的一张表。 */
  read(x: Expansion, row: number, table: string): PropertyRead {
    const part = this._partRow(x, row), def = this._defRow(x, row);
    if (PLACEMENT.has(table)) return part ? this._from(part, table, "part") : none(table);
    if (INHERITED.has(table)) {
      for (let o = row; o >= 0 && x.slot[o] >= 0; o = x.parent[o]) {
        const p = this._partRow(x, o);
        if (p && this._rowsOn(p, table).length) { const r = this._from(p, table, o === row ? "part" : "inherited"); return r; }
      }
      return none(table);
    }
    if (DEF_ONLY.has(table) || LISTINGS.has(table)) {
      const r = def ? this._from(def, table, "definition") : none(table);
      return part && this._rowsOn(part, table).length ? { ...r, ignoredOnPart: true } : r;
    }
    if (part && this._rowsOn(part, table).length) return this._from(part, table, "part", def);
    return def ? this._from(def, table, "definition") : none(table);
  }
  /** 这个物体有的全部表：程序的照声明的先后在前、人的在后；加上从上面传下来、自己没写的层、藏、锁。 */
  all(x: Expansion, row: number): PropertyRead[] {
    const names = new Set<string>();
    const part = this._partRow(x, row), def = this._defRow(x, row);
    for (const h of [part, def]) if (h) for (const g of h.block.tables.get("entity")!.referrers(h.row)) if (g.column === "entity") names.add(g.table);
    for (const t of INHERITED) names.add(t);
    const out: PropertyRead[] = [];
    const ordered = [...names].sort((a, b) => (PROGRAM.get(a) ?? 1e9) - (PROGRAM.get(b) ?? 1e9));
    for (const t of ordered) { const r = this.read(x, row, t); if (r.from !== "none") out.push(r); }
    return out;
  }
  /** 不经物体，直接问一个定义的一张表。 */
  definition(def: string, table: string): PropertyRead {
    const b = this.file.doc.block(COMMON_BLOCK)!, r = b.tables.get("entity")!.rowOf(def);
    return r < 0 ? none(table) : this._from({ block: b, row: r }, table, "definition");
  }

  private _defRow(x: Expansion, row: number): { block: Block; row: number } | null {
    const d = x.def[row];
    if (d < 0) return null;
    const g = x.definition(d as DefIndex).where.guid, b = this.file.doc.block(COMMON_BLOCK)!, r = b.tables.get("entity")!.rowOf(g);
    return r < 0 ? null : { block: b, row: r };
  }
  /** 第 row 个物体的部件在哪一块哪一行（根没有）：上一级物体摆的定义的老家那一块。 */
  private _partRow(x: Expansion, row: number): { block: Block; row: number } | null {
    if (x.slot[row] < 0) return null;
    const pi = x.partAt(row);
    if (!pi) return null;
    const up = x.parent[row];
    const upDef = x.definition(x.def[up] as DefIndex).where.guid, home = this.file.homeOf(upDef);
    if (home === null) return null;
    const b = this.file.doc.block(blockId("parts", home));
    if (!b) return null;
    const r = b.tables.get("entity")!.rowOf(pi.where.guid);
    return r < 0 ? null : { block: b, row: r };
  }
  private _rowsOn(h: { block: Block; row: number }, table: string): readonly number[] {
    const t = h.block.tables.get(table);
    if (!t || !t.columns.some((c) => c.name === "entity" && c.ref === "entity")) return [];
    return h.block.tables.get("entity")!.referrersIn(h.row, table, "entity");
  }
  private _from(h: { block: Block; row: number }, table: string, from: PropertySource, def?: { block: Block; row: number } | null): PropertyRead {
    const rows = this._rowsOn(h, table);
    if (!rows.length) return none(table);
    const t = h.block.tables.get(table)!, ent = h.block.tables.get("entity")!;
    const at: Where = { file: this.home, guid: ent.guid(h.row) };
    const custom = !PROGRAM.has(table), customColumns = t.columns.filter((c) => c.meta?.custom).map((c) => c.name);
    if (LISTINGS.has(table)) return { table, value: null, rows: rows.map((r) => readRow(t, r)), from, at, explicitNone: false, mismatch: [], ignoredOnPart: false, custom, customColumns };
    const r = rows[0];
    const mismatch = def ? mismatchOf(t, def.block.tables.get(table)) : [];
    return { table, value: readRow(t, r), rows: null, from, at, explicitNone: !rowHasValue(t, r), mismatch, ignoredOnPart: false, custom, customColumns };
  }
}

function none(table: string): PropertyRead {
  return { table, value: null, rows: null, from: "none", at: null, explicitNone: false, mismatch: [], ignoredOnPart: false, custom: !PROGRAM.has(table), customColumns: [] };
}
/** 部件那一块的表和 common 的同名表：类型或宽度对不上的栏。 */
function mismatchOf(a: Table, b: Table | undefined): string[] {
  if (!b) return [];
  const out: string[] = [];
  for (const c of a.columns) {
    const d = b.columns.find((x) => x.name === c.name);
    if (d && (d.type !== c.type || (d.width ?? 1) !== (c.width ?? 1))) out.push(c.name);
  }
  return out;
}
