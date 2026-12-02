import type { WorkbenchKey } from "./index.ts";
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
/** 现在在哪一层（上岸表第 125 件，user 2026-12-01：进工作台的【视图】）：从根下来的一串部件的 guid，[] = 根这一层。按编辑器场景各记一份。
 *  不在工件里、不走核心撤销；路可以断（撤销把那一层撤没了）：存着的不改，读的人照「走不通」办。 */
export declare const ACTIVE_PATH: WorkbenchKey<readonly string[]>;
/** 工作台的三个顶层对象各登记哪些键（user 2026-12-01）：配置 = settings 语义的；视图 = 相机、现在在哪一层（图层的眼睛等图层有了再放）；AppState = 手上的工具、模式。 */
export declare const WORKBENCH_KEYS: Readonly<{
    config: readonly import("./config.ts").ConfigGroupDecl[];
    view: readonly [WorkbenchKey<EditorCamera>, WorkbenchKey<readonly string[]>];
    appState: readonly [WorkbenchKey<string>, WorkbenchKey<"freeform">];
}>;
