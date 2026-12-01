import type { WorkbenchKey } from "./index.ts";
import { type ToolOptionValues } from "../../controller/tool-config.ts";
/** 编辑器相机（user 1.699：是工作台的东西、按编辑器场景各记一份）。长度单位米、角度弧度；target = 看着的那一点，halfH = 那个深度上视野的半高。 */
export interface EditorCamera {
    readonly target: readonly [number, number, number];
    readonly yaw: number;
    readonly pitch: number;
    readonly halfH: number;
    readonly projection: "persp" | "ortho";
    readonly fovY: number;
}
export declare const EDITOR_CAMERA: WorkbenchKey<EditorCamera>;
/** 当前工具（工具的 id；认不认识归底座：底座不认识的 id，装配的那一处不递过去）。 */
export declare const TOOL: WorkbenchKey<string>;
/** 编辑模式：这一刀只有 freeform 一个值，工具栏照它挑格子。 */
export type EditMode = "freeform";
export declare const MODE: WorkbenchKey<EditMode>;
/** 工具的选项：工具 → 选项 → 值（选项和合法的值都照配置表 src/controller/tool-config.ts）。没写的 = 表里的默认；读和写只经那张表旁边的纯函数。 */
export declare const TOOL_OPTIONS_KEY: WorkbenchKey<ToolOptionValues>;
/** 右上角的吸附锁钮（旧页面的那颗，管的是旧文档设置里的 grid.on：硬表面的格点吸附 + 自由建模笔 / 手指的吸附的底；规矩在 controller/stance.ts snapsNow）。
 *  跟文件走（旧设计存在文档设置里）、新文件开着（旧程序 NEW_DOC_GRID.on）。2026-11-28 Claude Opus 5.5（上岸表第 15 件；user 11-28「新加的只有锁钮那一个键」「ux上面已经有一个钮了，应该就是那个」）。 */
export declare const SNAP_LOCK: WorkbenchKey<boolean>;
/** 现在在哪一层（上岸表第 125 件，user 2026-12-01：进工作台的【视图】）：从根下来的一串部件的 guid，[] = 根这一层。按编辑器场景各记一份。
 *  不在工件里、不走核心撤销；路可以断（撤销把那一层撤没了）：存着的不改，读的人照「走不通」办。 */
export declare const ACTIVE_PATH: WorkbenchKey<readonly string[]>;
/** 工作台的三个顶层对象各登记哪些键（user 2026-12-01）：配置 = settings 语义的；视图 = 相机、现在在哪一层（图层的眼睛等图层有了再放）；AppState = 手上的工具、模式。 */
export declare const WORKBENCH_KEYS: Readonly<{
    config: readonly [WorkbenchKey<Readonly<Record<string, Readonly<Record<string, import("../../controller/tool-config.ts").OptionValue>>>>>, WorkbenchKey<boolean>];
    view: readonly [WorkbenchKey<EditorCamera>, WorkbenchKey<readonly string[]>];
    appState: readonly [WorkbenchKey<string>, WorkbenchKey<"freeform">];
}>;
