import type { UxItem, UxPlacement } from "./ux/words.ts";
/** 派生数据「选中的标记」的一条（只读这里用得着的几格）。 */
interface SelectionMarkLike {
    readonly pool: string;
    readonly id: number;
    readonly domain: string;
    readonly rows: readonly number[];
    readonly material: string;
}
/** 正在编辑的那一层的编辑线、软边淡线、全部点；选中的边、点、面和 Active Selection 的那一个。editing = null = 没有在编辑的那一层：只有选中的那几条。 */
export declare function editOverlayAux(editing: UxPlacement | null, marks: readonly SelectionMarkLike[]): UxItem[];
/** 打开着一个组件时，它外面的每一份摆放：面和画风画在上面的线各一项。要不要变淡 user 还没定死（2026-12-16「先这样tentative」）：整个不要 = 总接线不叫这个函数。 */
export declare function outsideAux(outside: readonly UxPlacement[]): UxItem[];
export {};
