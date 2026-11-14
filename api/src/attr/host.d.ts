import type { ColumnDef, Domain } from "./column-def.ts";
export interface AttributeHost {
    /** 这种几何有哪几类图元、现在各多少个。读写一整列时的顺序就是这里的枚举顺序。 */
    domains(): readonly {
        readonly id: Domain;
        readonly count: number;
    }[];
    columnDefs(): readonly ColumnDef[];
    /** 一整列的一份拷贝（个数 × 每个几个数）；没有这一列 = null。 */
    readColumn(id: string): Float32Array | Int32Array | Uint8Array | null;
    /** 整列写回；长度不对 = 抛。撤销由调用的那一层包。 */
    writeColumn(id: string, data: ArrayLike<number>): void;
    addColumn(def: ColumnDef): void;
    removeColumn(id: string): boolean;
}
