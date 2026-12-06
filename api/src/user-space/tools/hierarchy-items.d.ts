import type { ContextPopup, PointerSample, SelectionWindowItem, ToolCtx } from "./tool.ts";
import type { TransformElements } from "./transform-elements.ts";
/** 选着的点、边、面带着哪些点（这份几何自己的坐标）：管这一层的图元的那一家交的那一个口（TransformElements.points）。 */
export type ElementPoints = TransformElements["points"];
/** 能新建的一种：几何类型的名字（写进新定义的 geometry_type）、界面上叫什么、图标（共享图标库的名字）。 */
export interface NewChildType {
    readonly geometryType: string;
    readonly label: string;
    readonly icon?: string;
}
/** 空物体：没有几何、只挂孩子（几何类型 empty，元婴的名单里就有）。 */
export declare const EMPTY_CHILD: NewChildType;
/** 「层次编辑」那一栏的项。types = 能新建哪几种（总接线递）；elementPoints = 选着的图元带着哪些点（总接线递）。 */
export declare function hierarchyItems(ctx: ToolCtx, at: PointerSample, pop: ContextPopup, types: readonly NewChildType[], elementPoints: ElementPoints): SelectionWindowItem[];
