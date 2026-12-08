// src/utilities/attribute-tables/index.ts —— 一份只读的图元表长什么样：有哪几种表、每种哪几列、哪些行活着。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 1 刀；user 12-07：整改「读几何的三份做法改成吃递进来的表」）。
// 这个形状原来叫 MeshTables、住网格小库 lib/mesh。它不是多边形网格独有的：任何几何类型的表都是这个形状，
//   派生数据 derived attributes（src/derived-data/derived-attributes）交出来的、以后修改器每一步吃进去吐出来的也是它。所以搬出来，名字里不带 mesh。
//   lib/mesh 里的 MeshTables / meshTablesOf 现在是这里两样的别名（自由建模那边还用老名字，账 = ai-docs/20261123-v2-debt-ledger.md）。
// 这里不认识任何一种几何类型，不认识列的意思，不知道这份表是存着的还是算出来的。
// 只 import 元婴读的面的类型（attributeTablesOf 把读的面拼成这个形状）。
import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";

/** 读出来的一列：行号 × 宽 + 分量。只读。 */
export interface AttributeNumbers { readonly length: number; readonly [i: number]: number }
/** 一份只读的图元表。domain = 图元的种类（多边形网格 = point、corner、face、edge；别的几何类型有自己的几种）。 */
export interface AttributeTables {
  domains(): readonly string[];
  /** 这种表有几行（含死的）。 */
  rows(domain: string): number;
  alive(domain: string, row: number): boolean;
  /** unit = 带量纲的列写的单位那句话，别的列 = 没有。 */
  columns(domain: string): readonly { readonly name: string; readonly width: number; readonly unit?: string }[];
  /** 整列（行号 × 宽 + 分量）；长度可能比行数 × 宽长，多出来的没有意义。 */
  column(domain: string, name: string): AttributeNumbers;
}

/** 从 asset 那一层读的面和一个 GUID 拼出一份只读的图元表：读到的就是元婴里存着的。
 *  拼出来的东西只在表没被写过的这一段里用（写过之后重新拼）。 */
export function attributeTablesOf(r: AssetReader, g: Guid): AttributeTables {
  const got = new Map<string, ReturnType<AssetReader["table"]>>();
  const tab = (k: string) => { let t = got.get(k); if (t === undefined && !got.has(k)) { t = r.table(g, k); got.set(k, t); } return t; };
  return {
    domains: () => r.domains(g),
    rows: (k) => tab(k)?.end ?? 0,
    alive: (k, row) => tab(k)?.alive(row) ?? false,
    columns: (k) => (tab(k)?.columns() ?? []).map((c) => ({ name: c.name, width: c.width ?? 1, ...(c.unit !== undefined ? { unit: c.unit } : {}) })),
    column: (k, n) => { const t = tab(k); if (!t) throw new Error(`attributeTablesOf: ${g} has no ${k} table`); return t.column(n); },
  };
}
