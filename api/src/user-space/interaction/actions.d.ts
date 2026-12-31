import type { ApiCall } from "../../systems/api/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { placementsOf } from "../../derived-data/placements/index.ts";
import type { openSnapCache } from "../../systems/snap/cache.ts";
import { type ToolBase, type ToolDoc } from "../tools/base.ts";
import type { LastStepEdit, PointerSample, YesNoQuestion } from "../tools/tool.ts";
import type { EntryDevice } from "../input-abstraction/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { type OptionContext } from "../../controller/tool-options.ts";
import type { OrbitCamera, Viewport } from "../../view/camera.ts";
import { type Said } from "./command-say.ts";
import { type ImageReadier } from "./ready-images.ts";
/** 文档上用到的口（document 只由 app 壳装配，这里不 import 它；照 base.ts 的 ToolDoc 写成结构类型）。 */
export type InteractionDoc = ToolDoc & Parameters<typeof placementsOf>[0] & {
    runGesture(calls: readonly ApiCall[], opts: {
        readonly label: string;
    }): unknown;
    lastComments(): readonly Said[];
    undo(): boolean;
    redo(): boolean;
    canUndo(): boolean;
    canRedo(): boolean;
};
/** 小菜单里的一行（kernel.ts 放进 display.popup；run 留在交互内核里，照 id 找）。 */
export interface MenuRow {
    readonly id: string;
    readonly label: string;
    readonly icon?: string;
    readonly hint?: string;
    readonly disabled?: string;
    readonly sectionBefore?: string;
    run(): void;
}
export interface ActionDeps {
    readonly doc: InteractionDoc;
    readonly scene: Guid;
    readonly base: ToolBase;
    readonly wb: Workbench;
    readonly snap: ReturnType<typeof openSnapCache>;
    /** X 光开没开（拾取不判遮挡）：交互的组装递，和递给底座的是同一个口；这里不读视图那一格。 */
    readonly xray: () => boolean;
    /** 问某一层的软边这一刻画不画出来；画出来的软边才点得中。定义 = src/user-space/interaction/assembly.ts 的 softEdgesVisible；不递 = 软边都点不中。 */
    readonly softEdgesVisible?: (path: readonly string[]) => boolean;
    readonly registered: ReadonlySet<string>;
    readonly camAct: (f: (c: OrbitCamera) => void) => void;
    readonly vp: Viewport;
    /** 光标最后的位置（键盘起手、选连着的、小菜单弹在哪）；还没进过画布 = null。 */
    readonly cursorAt: () => PointerSample | null;
    /** 手势里改了选项，照光标最后的位置补一帧。 */
    readonly refresh: () => void;
    /** 提示行说一句。 */
    readonly say: (text: string) => void;
    /** 提示行说一句「做不了」：和 say 一样进提示行，界面另外显示成警告的样子（display.refused；2026-12-06）。 */
    readonly refuse: (text: string) => void;
    /** 拿起一把工具（常驻）。 */
    readonly pickTool: (id: string) => void;
    /** 弹一个小菜单。 */
    readonly menu: (rows: readonly MenuRow[]) => void;
    /** 要用的画先解开（./ready-images.ts；交互内核开的那一个）。 */
    readonly images: Pick<ImageReadier, "wait" | "whyFailed">;
    /** 开一扇弹窗（绘制工单第 20 刀）：照这一份先填参数；afterDone = 确定并且落定了一步之后叫。开不了 = 那一头自己在提示行说为什么。 */
    readonly openDialog: (edit: LastStepEdit, afterDone?: () => void) => void;
    /** 做之前问一句 yes / no（绘制工单第 66 刀）：答应了 = 叫 run。 */
    readonly ask: (q: YesNoQuestion, run: () => void) => void;
    /** 藏起 / 叫回所有窗：现在藏着没有、改成藏着或露着。 */
    readonly chromeHidden: () => boolean;
    readonly setChrome: (hidden: boolean) => void;
    /** 一步落定了、那一步交了马后炮：交给马后炮模块（交互内核拿着；UX 表第 43 件）。 */
    readonly offerLastStep: (step: number | null, edit: LastStepEdit) => void;
    /** 再做一次上一步（UX 表第 68 件；Shift+R）：交给马后炮模块，交回要说的一句。layer = 现在在哪一层的那样东西。 */
    readonly repeatLast: (layer: Guid) => string;
    /** F9：要界面打开马后炮条上第一格的输入框（Blender F9）。没有马后炮 = false。 */
    readonly typeIntoLastStep: () => boolean;
}
/** 新程序还没做的：说一句。使用手册的快捷键表照它不列这几条（src/app/help-sheet.ts）。 */
export declare const NOT_YET: ReadonlySet<string>;
export interface Actions {
    /** 做一个动作。label = 这个动作叫什么（「还没做」那一句用）。交回 false = 这里不接（键交给底座：锁轴、打数、回车、Esc）。
     *  entry = 起手那一下的设备（键表认出的 = 键盘；右键弹出里点的 = 打开它的那一下的设备）：进快捷工具（modal:…）时照它定范式（UX 表第 41 件）。 */
    run(action: string, label: string, entry: EntryDevice): boolean;
    /** 跑一串调用 = 一步（右键弹出的项用）。 */
    /** edit = 这一步的马后炮（右键菜单、M 菜单里的项交的）：真落定了一步才问它、交给马后炮模块。 */
    /** said.done = 做成了说的那一句（不给 = 照命令说的话拼）。 */
    step(calls: readonly ApiCall[], label: string, edit?: () => LastStepEdit | null, said?: {
        readonly done?: string;
    }): boolean;
    /** 点了一项即时命令（右键里的、小页上的、键叫出来的小菜单里的）：声明了「跑之前先填参数」（dialog）= 开弹窗；不然算它的调用、落定成一步（带马后炮）、叫 afterDone。 */
    item(it: ImmediateItem): void;
    /** 现在有没有选中的（点、边、面，或者物体）：键表的上下文要问。 */
    anySelected(): boolean;
    /** 工具选项露不露要看的上下文里，文档那一侧的几格（声明里的 when；绘制工单第 19 刀）：这一层选区的样子（点 / 边 / 面 / 空）、
     *  这一层的 image_mapping 里有没有带 image 的项。工作台那一格交互内核自己有。 */
    optionContext(): Omit<OptionContext, "mode">;
    /** 现在在的这一层摆的定义；编辑器场景读不出来 = null（大纲窗的图层页、UV 的读数读它的 image_mapping；绘制工单第 22 刀）。 */
    layerAsset(): Guid | null;
}
/** 一项即时命令里这个文件读的几样（SelectionWindowItem、ToolPageItem 都是）。 */
export interface ImmediateItem {
    readonly id: string;
    readonly label: string;
    readonly stepLabel?: string;
    images?(): readonly Guid[];
    calls?(): readonly ApiCall[];
    lastStepEdit?(): LastStepEdit | null;
    dialog?(): LastStepEdit | null;
    afterDone?(): void;
}
export declare function openActions(d: ActionDeps): Actions;
