// lib/definition-graph/rows.ts —— 读一行、抄一行（属性和动作共用；提案第十节）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟；施工单第四十一节第 1 刀）
// 值的样子：引用栏 = 指着的那一样的 GUID；整数格的栏 = 米（格数 × 一格多少米）；可选的栏没写 = null；字节的栏不读（这一层不碰字节）= null。
import type { Block, Table } from "../undo-tables/index.ts";

export type RowValue = Readonly<Record<string, unknown>>;

/** 一行的值（不含 entity 那一栏）。 */
export function readRow(t: Table, r: number): RowValue {
  const out: Record<string, unknown> = {};
  for (const c of t.columns) {
    if (c.name === "entity") continue;
    out[c.name] = readCell(t, c.name, r);
  }
  return out;
}
export function readCell(t: Table, name: string, r: number): unknown {
  const c = t.columns.find((x) => x.name === name)!;
  if (c.optional && t.has(name)[r] !== 1) return null;
  switch (c.type) {
    case "text": return t.text(name, r);
    case "guid": return t.guidAt(name, r);
    case "ints": return [...t.ints(name, r)];
    case "bytes": return null;
  }
  const d = t.col(name), w = c.width ?? 1;
  if (c.ref !== undefined) {
    const target = t.block.tables.get(c.ref)!;
    return target.guid(d[r]);
  }
  const g = t.grid(name), k = g ? g.step : 1;
  if (w === 1) return d[r] * k;
  const a: number[] = [];
  for (let j = 0; j < w; j++) a.push(d[r * w + j] * k);
  return a;
}
/** 这张表上有没有值的栏（全是可选的、一格都没写 = false；没有栏的表 = true）。 */
export function rowHasValue(t: Table, r: number): boolean {
  let cols = 0;
  for (const c of t.columns) {
    if (c.name === "entity") continue;
    cols++;
    if (!c.optional || t.has(c.name)[r] === 1) return true;
  }
  return cols === 0;
}

/**
 * 把一个值写成表里的格子（readRow 的反过来）：引用栏 = GUID → 这一块里的行（ref 由调的人给：找不到就加占位）；整数格的栏 = 米 → 格数（四舍五入到整数格）。
 * 值是 null 的可选栏不写。不认识的栏名 = 抛。
 */
export function cellsOf(t: Table, value: RowValue, ref: (guid: string) => number): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, v] of Object.entries(value)) {
    const c = t.columns.find((x) => x.name === name);
    if (!c || name === "entity") throw new Error(`table ${t.name} has no column ${name}`);
    if (v === null || v === undefined) { if (!c.optional) throw new Error(`table ${t.name} column ${name} is not optional`); continue; }
    if (c.ref !== undefined) { out[name] = ref(String(v)); continue; }
    const g = t.grid(name);
    if (g && typeof v === "number") out[name] = Math.round(v / g.step);
    else if (g && Array.isArray(v)) out[name] = v.map((x) => Math.round(Number(x) / g.step));
    else out[name] = v;
  }
  return out;
}

/** 一行原样的格子（抄到同一块）：可选栏没写的不带；引用栏 = 行号原样（同一块里就对）。字节的栏照抄（不解码）。 */
export function rawCells(t: Table, r: number, remap?: (row: number) => number): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of t.columns) {
    if (c.name === "entity") continue;
    if (c.optional && t.has(c.name)[r] !== 1) continue;
    if (c.type === "text") out[c.name] = t.text(c.name, r);
    else if (c.type === "guid") out[c.name] = t.guidAt(c.name, r);
    else if (c.type === "ints") out[c.name] = [...t.ints(c.name, r)];
    else if (c.type === "bytes") continue;
    else {
      const d = t.col(c.name), w = c.width ?? 1;
      if (c.ref !== undefined) out[c.name] = remap ? remap(d[r]) : d[r];
      else out[c.name] = w === 1 ? d[r] : Array.from({ length: w }, (_, j) => d[r * w + j]);
    }
  }
  return out;
}
/** 这一块里实体第 e 行名下的行：[表名, 行号]（程序的、人的表都在；entity 那一栏指着它的）。 */
export function hooked(b: Block, e: number): { readonly table: string; readonly row: number }[] {
  const out: { table: string; row: number }[] = [];
  for (const g of b.tables.get("entity")!.referrers(e)) if (g.column === "entity") for (const r of g.rows) out.push({ table: g.table, row: r });
  return out;
}
