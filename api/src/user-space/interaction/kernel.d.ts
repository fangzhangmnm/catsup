import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { openSnapCache } from "../../systems/snap/cache.ts";
import type { ToolBase } from "../tools/base.ts";
import type { InputReceiver } from "../input-abstraction/index.ts";
import type { Workbench } from "../workbench/index.ts";
import type { OrbitCamera, Viewport } from "../../view/camera.ts";
import { type InteractionDoc } from "./actions.ts";
import { type LastStepEditDoc } from "./last-step-edit.ts";
import { type InteractionUiInterface } from "./ui-interface.ts";
export interface InteractionKernel {
    /** 交互内核和界面之间的抽象接口：界面零件只拿这一样。 */
    readonly ui: InteractionUiInterface;
    /** 输入那一侧唯一的口：输入抽象层交出来的全部（src/user-space/input-abstraction 的 InputReceiver）。 */
    readonly input: InputReceiver;
    close(): void;
}
/** 文档的口：app 壳里文档的生命周期交给交互内核的三样（上岸表第 132 件）。 */
export interface DocumentPort {
    state(): {
        /** 带后缀的文件名。 */
        readonly name: string;
        readonly home: "file" | "none";
        readonly dirty: boolean;
        /** 新建之后一笔没动。 */
        readonly blank: boolean;
        /** 刚才那件事说的一句（n 每说一句换一个数）。 */
        readonly note: {
            readonly n: number;
            readonly text: string;
        } | null;
        /** 修改锁（上岸表第 134 件）：none = 不归锁管；locked = 锁着；unlocked = 这一次打开解着。 */
        readonly lock: "none" | "locked" | "unlocked";
        /** 蹭到锁的次数。 */
        readonly lockFlash: number;
    };
    /** 此刻能不能改模型（UX 表第 61 件）：有人要改模型了就问。锁着 = 记一次蹭到、交回给人的那一句；能改 = null。 */
    refuseEdit(): string | null;
    /** take() = 上次取过以后 state 变过没有（改过没存跟着文档变的不算）。 */
    cursor(): {
        take(): boolean;
        close(): void;
    };
    /** 做一个文档的动作（DOCUMENT_ACTIONS 里的 id）。做成没成从 state().note 出来。 */
    act(id: string): void;
}
export interface InteractionKernelDeps {
    readonly doc: InteractionDoc & LastStepEditDoc;
    readonly scene: Guid;
    readonly base: ToolBase;
    readonly wb: Workbench;
    readonly snap: ReturnType<typeof openSnapCache>;
    /** 底座里登记了的工具。 */
    readonly registered: ReadonlySet<string>;
    /** 有模式工具的变体的工具类型（上得了左栏、拿得起来的）。 */
    readonly modeTools: ReadonlySet<string>;
    /** 模式工具的变体是「选择和 Gizmos」（①a）的工具类型：修改锁锁着时左栏上只有它们不灰（把手以外的每一下都归默认选择行为）。 */
    readonly selectionTools: ReadonlySet<string>;
    readonly camAct: (f: (c: OrbitCamera) => void) => void;
    /** 现在的相机（只读；壳从工作台的视图照出来的那一份）。 */
    readonly camera: () => OrbitCamera;
    readonly vp: Viewport;
    /** 文档的口。 */
    readonly document: DocumentPort;
}
export declare function openInteractionKernel(deps: InteractionKernelDeps): InteractionKernel;
