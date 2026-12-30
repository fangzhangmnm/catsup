import type { ScreenPlacement } from "../../systems/pointer-frame/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { openSnapCache } from "../../systems/snap/cache.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { type ToolDoc } from "../tools/base.ts";
import type { FaceRegion } from "../tools/face-region.ts";
import type { TransformElements } from "../tools/transform-elements.ts";
import { type NewChildType } from "../tools/hierarchy-items.ts";
import type { ContextPopup, ModeToolVariant, ToolClass } from "../tools/tool.ts";
import type { InputReceiver } from "../input-abstraction/index.ts";
import type { Workbench } from "../workbench/index.ts";
import type { OrbitCamera, Viewport } from "../../view/camera.ts";
import { type InteractionKernelDeps } from "./kernel.ts";
import type { InteractionUiInterface } from "./ui-interface.ts";
import { type InteractionMarks } from "./periphery/marks.ts";
import { type PaintAhead } from "./periphery/paint-ahead.ts";
type ToolContext = NonNullable<ModeToolVariant["context"]>;
export interface Interaction {
    readonly ui: InteractionUiInterface;
    readonly input: InputReceiver;
    readonly marks: InteractionMarks;
    /** 绘制模式里先替第一笔备好（./periphery/paint-ahead.ts）：总接线的循环每次同步叫 sync；跟着这一份交互一起收。 */
    readonly paintAhead: Pick<PaintAhead, "sync">;
    /** 现在在哪一层（active-path.ts 的读法；总接线读选区、判断「现在在哪一层变了」用）。 */
    layerPath(): readonly string[];
    /** 现在在哪一层变了（视图那一格被写了，或者文档变了、存着的路走得通的那一段变了）：总接线的同步点叫一次。 */
    layerChanged(): void;
    /** 画出来的全部东西的点（世界坐标，整个场景）：拍缩略图时裁切用（src/view/thumbnail-crop.ts）。 */
    drawnPoints(): Pt3[];
    close(): void;
}
export interface InteractionParts {
    readonly doc: ToolDoc & InteractionKernelDeps["doc"] & Parameters<typeof openSnapCache>[0];
    readonly scene: Guid;
    readonly wb: Workbench;
    /** 各家引擎交的工具（自由建模的那几把），排在底座的工具后面。 */
    readonly tools: readonly ToolClass[];
    /** 管这一层的图元的那一家引擎交给变换这一族工具的那一半（部件引擎工单第 6 刀）：变换、移动、旋转、缩放、复制、挪是用户态自己的工具，这里装起来，排在各家的工具前面。 */
    readonly transformElements: TransformElements;
    /** 管这一层的图元的那一家引擎交的「从一张面出发的一片面」（绘制工单第 65 刀：油漆桶的「范围」）。不给 = 油漆桶只填点中的那一张。 */
    readonly faceRegion?: FaceRegion;
    /** 右键弹出下半截里各家挂的命令：拼在工具交的那一份后面。 */
    readonly contextCommands: (ctx: Parameters<ToolContext>[0], at: Parameters<ToolContext>[1], on: ContextPopup["on"]) => ContextPopup["items"];
    /** 右键「新建子物体 ›」里能新建哪几种（空物体 + 装着的引擎各交一种；部件引擎工单第 7 刀）。 */
    readonly newChildTypes: readonly NewChildType[];
    /** 键表认出的动作里归各家引擎的那几个（自由建模的 M 合并、J 连线）交什么项；不认 = null。 */
    readonly keyItems: (ctx: Parameters<ToolContext>[0], at: Parameters<ToolContext>[1], action: string) => ContextPopup["items"] | null;
    /** 吸附对象在文档的名单上叫什么。 */
    readonly snapName: string;
    readonly camAct: (f: (c: OrbitCamera) => void) => void;
    /** 现在的相机（只读）。 */
    readonly camera: () => OrbitCamera;
    readonly vp: Viewport;
    /** 页面 ↔ 屏：交给二维界面的位置从屏换成页面（src/systems/pointer-frame 的 ScreenPlacement）。 */
    readonly screen: ScreenPlacement;
    /** 文档的口（app 壳里文档的生命周期；上岸表第 132 件）。 */
    readonly document: InteractionKernelDeps["document"];
    /** 这一页上的浮窗的口（参考小窗）。不给 = 没有。 */
    readonly windows?: InteractionKernelDeps["windows"];
    readonly pageMenu?: InteractionKernelDeps["pageMenu"];
    readonly imageImports?: InteractionKernelDeps["imageImports"];
    readonly modelImports?: InteractionKernelDeps["modelImports"];
    /** 给颜色起名（按颜色拆图层）。不给 = 名字写 #rrggbb。 */
    readonly colorNaming?: InteractionKernelDeps["colorNaming"];
    /** 编辑辅助的「自动」在现在的画风里是哪一档（视图设置那两格写给人看）。 */
    readonly autoTier?: InteractionKernelDeps["autoTier"];
    /** 开着的菜单的名册（点外面关；输入模块施工单第 17 刀）。不给 = 没有。 */
    readonly menus?: InteractionKernelDeps["menus"];
    /** 一个定义的镜像面（吸附的「在镜像面上」；2026-12-09）。总接线递修改器系统的那一份；不给 = 没有。 */
    readonly snapPlanes?: (asset: string) => readonly {
        readonly axis: 0 | 1 | 2;
    }[];
}
export declare function assembleInteraction(p: InteractionParts): Interaction;
export {};
