import type { ColumnDef, ColumnType, Domain, MergeRule } from "./column-def.ts";
/** 几何的种类。 */
export type GeometryKind = "mesh" | "brep";
/** 一个保留名在某个种类里挂在哪、怎么并、跟不跟旁边。 */
export interface ReservedPlace {
    readonly on: Domain;
    readonly merge: MergeRule;
    readonly followNeighbor?: boolean;
}
export interface ReservedRow {
    readonly id: string;
    readonly type: ColumnType;
    readonly continuous: boolean;
    readonly fill: number;
    /** 每个种类各自的那几格；没有 = 这个种类没有这个名字。 */
    readonly per: Readonly<Partial<Record<GeometryKind, ReservedPlace>>>;
    /** 这一列是什么意思（给人看；用的那一层照它做）。 */
    readonly means: string;
}
export declare const RESERVED: readonly ReservedRow[];
/** 某个种类里这个保留名的声明（同一个种类、同一个名字永远是同一个冻住的对象）；不是保留名 / 这个种类没有 = null。 */
export declare function reservedColumn(kind: GeometryKind, id: string): ColumnDef | null;
/** 同上，没有 = 抛（各内核那一层拿自己一定有的名字用）。 */
export declare function mustReserved(kind: GeometryKind, id: string): ColumnDef;
/** 这个名字是不是保留名（不管哪个种类）。 */
export declare const isReservedName: (id: string) => boolean;
