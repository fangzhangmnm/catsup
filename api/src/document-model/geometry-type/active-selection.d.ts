import type { AssetChange, AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { ColumnSpec } from "../undo/index.ts";
export declare const ACTIVE_SELECTION_TABLE: Readonly<{
    domain: "active";
    columns: readonly ColumnSpec[];
    rows: 1;
}>;
/** Active Selection 指着的那一个：哪一种图元、哪一行。 */
export interface ActiveSelection {
    readonly domain: "point" | "edge" | "face";
    readonly row: number;
}
/** 读这个定义的 Active Selection；没有（没有这张表、没有行、三格都是 −1）= null。不查规矩（规矩在每条命令之后查过）；一条命令当中两格有值时交回头一格。 */
export declare function activeSelectionOf(r: AssetReader, g: Guid): ActiveSelection | null;
/** Active Selection 的三条。a = null 整份查（也只是一行一格）。 */
export declare function activeProblem(r: AssetReader, g: Guid, a: AssetChange | null): string | null;
