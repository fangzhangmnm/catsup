import type { UxItem, UxPlacement } from "./ux/words.ts";
/** 派生数据「选中的标记」的一条（只读这里用得着的几格）。 */
interface SelectionMarkLike {
    readonly pool: string;
    readonly id: number;
    readonly domain: string;
    readonly rows?: readonly number[];
    readonly material: string;
}
/** 正在编辑的那一层的编辑线、软边淡线、全部点；选中的点、Active Selection 的那一个点（叠在全部点上面）。editing = null = 没有在编辑的那一层：只有选中的点。 */
export declare function editOverlayAux(editing: UxPlacement | null, marks: readonly SelectionMarkLike[]): UxItem[];
export {};
