/** 列挂在哪一类东西上：点、边、面、面的一侧（硬表面：面号 × 2 + 哪一侧）、角、面边。实现了哪几类看各自的内核。 */
export type Domain = "vertex" | "edge" | "face" | "faceSide" | "corner" | "faceEdge";
/** 每个东西上几个什么数：floats = 几个 32 位浮点；int = 一个 32 位整数；bool = 0 / 1（开关一位一列）。 */
export type ColumnType = {
    readonly floats: number;
} | "int" | "bool";
/** 并成时怎么取。 */
export type MergeRule = "first" | "firstNonDefault" | "defaultIfMixed";
/** 一列的声明。内核只把 id 当名字；kind / extra 不透明。 */
export interface ColumnDef {
    readonly id: string;
    readonly on: Domain;
    readonly type: ColumnType;
    /** 连续 = 「之间」按权重混；离散 = 取权重最大的来源。int 一定离散。 */
    readonly continuous: boolean;
    /** 缺省值（floats 每个分量同一个数）。 */
    readonly fill: number;
    /** 格子多细（只对连续的 floats）：值是 1/quantum 的整数倍，插出来的数取整到这一格。 */
    readonly quantum?: number;
    /** 新长的跟不跟旁边。 */
    readonly followNeighbor?: boolean;
    readonly merge: MergeRule;
    readonly kind?: string;
    readonly extra?: unknown;
}
export declare const MERGE_RULES: readonly MergeRule[];
/** 类型的名字（比声明、列清单用）。 */
export declare const typeName: (t: ColumnType) => string;
/** 和内核无关的那几条：不合 = 抛（人话里带 id）。各内核的 checkColumnDef 先调它，再查自己做不做得了这种组合。 */
export declare function checkColumnDefBasics(d: ColumnDef): void;
/** 两份声明是不是同一列（逐项；extra 不透明，按引用比）。 */
export declare function sameColumnDef(a: ColumnDef, b: ColumnDef): boolean;
