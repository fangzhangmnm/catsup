// attr/host.ts —— 通用层的契约：两个内核都实现，以后的清理、登记表、存盘只用它（施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 3.9）。
// created 2026-11-14 by Claude Opus 5.5（筑基第一步刀 1：这一刀只立契约；两个内核的实现、scene/attribute-list.ts 两个函数合成一个在刀 2）。
import type { ColumnDef, Domain } from "./column-def.ts";

export interface AttributeHost {
  /** 这种几何有哪几类图元、现在各多少个。读写一整列时的顺序就是这里的枚举顺序。 */
  domains(): readonly { readonly id: Domain; readonly count: number }[];
  columnDefs(): readonly ColumnDef[];
  /** 一整列的一份拷贝（个数 × 每个几个数）；没有这一列 = null。 */
  readColumn(id: string): Float32Array | Int32Array | Uint8Array | null;
  /** 整列写回；长度不对 = 抛。撤销由调用的那一层包。 */
  writeColumn(id: string, data: ArrayLike<number>): void;
  addColumn(def: ColumnDef): void;
  removeColumn(id: string): boolean;
}
