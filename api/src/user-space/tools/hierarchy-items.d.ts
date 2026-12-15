import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { ContextPopup, PointerSample, SelectionWindowItem, ToolCtx } from "./tool.ts";
import type { TransformElements } from "./transform-elements.ts";
/** 选着的点、边、面带着哪些点（这份几何自己的坐标）：管这一层的图元的那一家交的那一个口（TransformElements.points）。 */
export type ElementPoints = TransformElements["points"];
/** 能新建的一种：几何类型的名字（写进新定义的 geometry_type）、界面上叫什么、图标（共享图标库的名字）。
 *  seed = 这一种新物体生来带着什么：交回的几条调用接在 part.add_child 后面、同一步里写（平滑工单第 4 刀：网格明写一条「按角度平滑 30°」）；
 *  给的是新定义的 GUID，要铸的 GUID 它自己铸（一格菜单项建好时叫一次，马后炮重跑用同一份）。写什么由总接线递（src/app/new-object-template.ts），这里不认识。 */
export interface NewChildType {
    readonly geometryType: string;
    readonly label: string;
    readonly icon?: string;
    readonly seed?: (asset: Guid) => readonly ApiCall[];
}
/** 空物体：没有几何、只挂孩子（几何类型 empty，元婴的名单里就有）。 */
export declare const EMPTY_CHILD: NewChildType;
/** 「层次编辑」那一栏的项。types = 能新建哪几种（总接线递）；elementPoints = 选着的图元带着哪些点（总接线递）。 */
export declare function hierarchyItems(ctx: ToolCtx, at: PointerSample, pop: ContextPopup, types: readonly NewChildType[], elementPoints: ElementPoints): SelectionWindowItem[];
/** 键表认出的层次编辑的键（2026-12-06，Claude Opus 5.5；user 12-06「G、Ctrl+G、Ctrl+Shift+G、Ctrl+J 四个键……改成调用做成组件、炸开、合并进这个」）：
 *  交回和右键「层次编辑」那一栏同一份的项（一项）；做不了 = 一项 disabled、hint 写为什么（交互的动作门照它说「做不了」）；不是这几个动作 = null。
 *  和右键不一样的只有一处：键没有「弹之前先只选点中的那一个」，照现在的选区判；合并进这个的「这个」= 光标下的那一份（老程序 Ctrl+J 的 mergeUnderCursor）。 */
export declare const HIERARCHY_KEYS: {
    readonly "component.make": "做成组件";
    readonly "component.explode": "炸开";
    readonly "component.mergeInto": "合并进这个";
    readonly "component.separate": "分离成同级";
};
export declare function hierarchyKeyItems(ctx: ToolCtx, at: PointerSample | null, action: string, elementPoints: ElementPoints): SelectionWindowItem[] | null;
