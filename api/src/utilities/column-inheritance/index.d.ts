import type { ColumnInheritance } from "../../document-model/undo/index.ts";
/** 一格：一列在一行上的数（宽度个）。 */
export type Cell = readonly number[];
/** 只读的一串数（普通数组、typed array 都行）。 */
export interface Numbers {
    readonly length: number;
    readonly [i: number]: number;
}
/** 写得进去的一串数。 */
export interface NumbersOut {
    readonly length: number;
    [i: number]: number;
}
/** 照抄：src 的第 row 行（宽 width）写到 out 的 at 起。 */
export declare function copyRow(src: Numbers, row: number, width: number, out: NumbersOut, at: number): void;
/** 几个权重换成各占多少（加起来是 1）。加起来是 0 = null。 */
export declare function shares(weights: readonly number[]): number[] | null;
/** 按各占多少混（linear）：rows、weights 的 [from, to) 那一段，加进 out 的 at 起（out 那几格先要是 0）。
 *  直接加在 out 里，不过中间的数组。没有一行占着份 = 交回 false，out 没动，叫的人照凭空办。 */
export declare function mixRows(src: Numbers, width: number, rows: Numbers, weights: Numbers, from: number, to: number, out: NumbersOut, at: number): boolean;
/** 同一件事，值一格一格读的那一种（自由建模的底座）。没有一行占着份 = null。 */
export declare function mixCells(rows: readonly number[], weights: readonly number[], cellOf: (row: number) => Cell, width: number): Cell | null;
/** 占得最多的那一行（nearest）：rows、weights 的 [from, to) 那一段里权重最大的；一样大 = 先写的。没有一行的权重大于 0 = −1。 */
export declare function heaviestRow(rows: Numbers, weights: Numbers, from?: number, to?: number): number;
/** 凭空挨着 neighbour 那一行长出来的一行抄谁（grown）。−1 = 谁也不抄，填这一列的 default_value（没有旁边 = neighbour 给 −1，结果也是 −1）。 */
export declare function grownRow(grown: ColumnInheritance["grown"], neighbour: number): number;
/** 两格一不一样。NaN 和 NaN 算一样。 */
export declare function sameCell(x: Cell, y: Cell): boolean;
/** 几行并成一行取谁（merge）。cells 照叫的人给的先后，至少一格；empty = 这一列的 default_value 那一格。
 *  all = 都不是 0 才留第一个，不然取头一个是 0 的；any = 头一个不是 0 的，都是 0 取第一个；first = 第一个；same = 都一样才留，不一样 = empty。
 *  differ = 这几格不全一样（说不说一声由叫的人看声明的 differ 那一栏）。 */
export declare function mergeCells(merge: ColumnInheritance["merge"], cells: readonly Cell[], empty: Cell): {
    readonly cell: Cell;
    readonly differ: boolean;
};
