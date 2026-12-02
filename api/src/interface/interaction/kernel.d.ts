import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { openSnapCache } from "../../systems/snap/cache.ts";
import type { ToolBase } from "../tools/base.ts";
import type { PointerSample } from "../tools/tool.ts";
import type { Workbench } from "../workbench/index.ts";
import type { Resolved } from "../../controller/keymap.ts";
import type { OrbitCamera, Viewport } from "../../view/camera.ts";
import { type InteractionDoc } from "./actions.ts";
import { type InteractionUiInterface } from "./ui-interface.ts";
export interface InteractionKernel {
    /** 交互内核和界面之间的抽象接口：界面零件只拿这一样。 */
    readonly ui: InteractionUiInterface;
    /** 输入那一侧：键表认出的动作。交回 false = 这里不接，键交给底座（锁轴、打数、回车、Esc）。 */
    keyAction(r: Resolved): boolean;
    close(): void;
}
export interface InteractionKernelDeps {
    readonly doc: InteractionDoc;
    readonly scene: Guid;
    readonly base: ToolBase;
    readonly wb: Workbench;
    readonly snap: ReturnType<typeof openSnapCache>;
    /** 底座里登记了的工具。 */
    readonly registered: ReadonlySet<string>;
    readonly camAct: (f: (c: OrbitCamera) => void) => void;
    /** 现在的相机（只读；壳从工作台的视图照出来的那一份）。 */
    readonly camera: () => OrbitCamera;
    readonly vp: Viewport;
    /** 光标最后的位置；还没进过画布 = null。 */
    readonly cursorAt: () => PointerSample | null;
    /** 手势里照光标最后的位置补一帧。 */
    readonly refresh: () => void;
}
export declare function openInteractionKernel(deps: InteractionKernelDeps): InteractionKernel;
