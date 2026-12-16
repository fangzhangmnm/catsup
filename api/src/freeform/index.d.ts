import type { NewChildType } from "../user-space/tools/hierarchy-items.ts";
import type { AssetWriter } from "../document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../document-model/command-registry/index.ts";
import type { ToolClass } from "../user-space/tools/tool.ts";
import { FREEFORM_API_MODULE, type ClipSource } from "./commands.ts";
import type { Rule } from "../document-model/asset-workpiece/index.ts";
import type { TransformElements } from "../user-space/tools/transform-elements.ts";
import type { FaceRegion } from "../user-space/tools/face-region.ts";
import { freeformContextMenu, freeformKeyItems } from "./tools/context-menu.ts";
import type { ShelfEntry } from "../user-space/command-shelf.ts";
export interface FreeformRegistration {
    readonly name: string;
    commands(reg: CommandRegistry<AssetWriter>): void;
    /** 交回空的：网格的规矩（真相六列、圈、角的边、边）归元婴里的几何类型，落定前它查（上岸表第 99 件）；自由建模自己没有规矩。 */
    rules(): readonly Rule[];
}
export declare const FREEFORM: {
    readonly registration: FreeformRegistration; /** 同一张注册单，带上「挪点时夹在哪几个坐标面上」从哪来（2026-12-08；总接线递修改器系统的 modifierClipPlanes，自由建模不认识它）。 */
    readonly registrationWith: (clip: ClipSource) => FreeformRegistration; /** 这一家的命令在 API 里的登记（模块 mesh，adapter 这一层；部件引擎工单第 2 刀）。 */
    readonly api: typeof FREEFORM_API_MODULE;
    readonly tools: readonly ToolClass[]; /** 交给变换这一族工具（用户态的 src/user-space/tools/transform.ts）的那一半：选着的点、边、面带着哪些点动、法向、软选择、沿边滑（部件引擎工单第 6 刀）。 */
    readonly transformElements: TransformElements; /** 从一张面出发的一片面（绘制工单第 65 刀：油漆桶的「范围」）。 */
    readonly faceRegion: FaceRegion;
    readonly contextMenu: typeof freeformContextMenu;
    readonly keyItems: typeof freeformKeyItems;
    readonly shelf: readonly ShelfEntry[]; /** 右键「新建子物体 ›」里这一家交的那一种（部件引擎工单第 7 刀）：新建一个空的网格。 */
    readonly newChild: NewChildType;
};
