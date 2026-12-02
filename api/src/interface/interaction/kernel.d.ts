import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { openSnapCache } from "../../systems/snap/cache.ts";
import type { ToolBase } from "../tools/base.ts";
import type { InputReceiver } from "../input-abstraction/index.ts";
import type { Workbench } from "../workbench/index.ts";
import type { OrbitCamera, Viewport } from "../../view/camera.ts";
import { type InteractionDoc } from "./actions.ts";
import { type InteractionUiInterface } from "./ui-interface.ts";
export interface InteractionKernel {
    /** 交互内核和界面之间的抽象接口：界面零件只拿这一样。 */
    readonly ui: InteractionUiInterface;
    /** 输入那一侧唯一的口：输入抽象层交出来的全部（src/interface/input-abstraction 的 InputReceiver）。 */
    readonly input: InputReceiver;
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
    /** 有模式工具的变体的工具类型（上得了左栏、拿得起来的）。 */
    readonly modeTools: ReadonlySet<string>;
    /** 快捷工具的变体是基于选区的快捷工具的工具类型（右键菜单里「快捷工具」那一组列它们；UX 表第 41 件）。 */
    readonly selectionShortcutTools: ReadonlySet<string>;
    readonly camAct: (f: (c: OrbitCamera) => void) => void;
    /** 现在的相机（只读；壳从工作台的视图照出来的那一份）。 */
    readonly camera: () => OrbitCamera;
    readonly vp: Viewport;
}
export declare function openInteractionKernel(deps: InteractionKernelDeps): InteractionKernel;
