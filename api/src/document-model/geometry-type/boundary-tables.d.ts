import type { AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { ArrayTable, ReadonlyNumbers, TableChanges } from "../undo/index.ts";
/** 四张表和要读的几列，读一次。 */
export interface BoundaryTables {
    readonly P: ArrayTable;
    readonly C: ArrayTable;
    readonly F: ArrayTable;
    readonly E: ArrayTable;
    readonly nP: number;
    readonly nC: number;
    readonly nF: number;
    readonly nE: number;
    readonly cp: ReadonlyNumbers;
    readonly cn: ReadonlyNumbers;
    readonly ce: ReadonlyNumbers;
    readonly fc: ReadonlyNumbers;
    readonly ep: ReadonlyNumbers;
}
export declare function openBoundaryTables(r: AssetReader, g: Guid): BoundaryTables;
export declare const live: (t: ArrayTable, n: number, row: number) => boolean;
/** 一条活着的边自己：有两头、两头是两个不同的活着的点（−1 不是活着的点）。 */
export declare function edgeProblem(m: BoundaryTables, e: number): string | null;
/** 一个活着的角自己：三格都有，点、下一个角、边都活着；边的两头正是这个角的点和下一个角的点。 */
export declare function cornerProblem(m: BoundaryTables, c: number): string | null;
/** 这一步里这张表写过、加过的活着的行（cols = 只在这几列里有写过的、或者加过行时才算；都没有 = 空）。 */
export declare function touchedRows(t: ArrayTable, n: number, tc: TableChanges | undefined, cols: readonly string[]): number[];
