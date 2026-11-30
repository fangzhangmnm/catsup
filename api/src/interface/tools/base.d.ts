import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Call, CommandComment } from "../../document-model/undo/index.ts";
import type { InstancedObjects } from "../../document-model/expansion/index.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { SnapCache } from "../../systems/snap/cache.ts";
import { type OptionValue } from "../../controller/tool-config.ts";
import { type HandleFrame } from "./handles.ts";
import { type Afterthought, type PointerSample, type Tool } from "./tool.ts";
/** secondary = 手势里按了右键（第四十一刀）：问工具的 secondary，交回调用就照它落定，不然取消；不在手势里 = 什么都不做（菜单归壳）。 */
export interface PointerInput extends PointerSample {
    readonly kind: "down" | "move" | "up" | "leave" | "cancel" | "secondary";
}
export interface KeyInput {
    readonly kind: "down" | "up";
    readonly key: string;
    readonly mods: {
        readonly shift: boolean;
        readonly ctrl: boolean;
        readonly alt: boolean;
    };
}
export interface ToolState {
    readonly tool: string;
    readonly gesture: null | {
        readonly tool: string;
        readonly phase: string;
    };
    readonly locks: {
        readonly axis: "x" | "y" | "z" | null;
        readonly plane: "xy" | "yz" | "xz" | null;
    };
    readonly typing: string | null;
    readonly hint: string;
    readonly snap: null | {
        readonly at: Pt3;
        readonly kind: string;
    };
    readonly guides: readonly {
        readonly a: Pt3;
        readonly b: Pt3;
        readonly axis: "x" | "y" | "z" | null;
    }[];
    /** 落定后改参数的小窗（第四十一刀）：刚落定的那一步还能改的参数和现在的值；没有 = null（界面开账读它，改值叫 changeAfterthought）。 */
    readonly after: null | {
        readonly title: string;
        readonly fields: Afterthought["fields"];
        readonly values: Readonly<Record<string, OptionValue>>;
    };
    /** 操纵手柄这一刻（和相机无关的那一半；页面用 handles.ts handleDraw 按相机算像素尺寸再画）：手上的工具没手柄 / 没开 / 没选区 = null。 */
    readonly handles: HandleFrame | null;
    /** 框选 / 套索这一刻在屏幕上的那一圈（画布本地 CSS 像素）；没有 = null（页面画虚线）。 */
    readonly area: readonly {
        readonly x: number;
        readonly y: number;
    }[] | null;
}
export type ToolField = keyof ToolState;
export interface ToolCursor {
    take(): ReadonlySet<ToolField> | null;
    close(): void;
}
export interface ToolBase {
    setTool(id: string): void;
    pointer(e: PointerInput): void;
    /** 键盘起手（第四十一刀）：换到 id 那把工具，在 at（光标最后的位置）问它的 beginAtCursor；手势直接进「等着」——不按着也每次移动问 frame，
     *  按下 = 落定（在按下那一点），Esc / 右键 / 指针取消 = 取消。手势里不起第二个；工具没有这个口 = 提示行说一句。 */
    keyboardStart(id: string, at: PointerSample, variant?: string): void;
    /** 小窗里改了一个值（第四十一刀）：只在历史最上面那一步就是刚落定的那一步时才改——把它重新打开、换成工具 changed 交回的那串、再落定（历史条数不变）；
     *  最上面已经不是它了 = 小窗收起；命令拒了 = 原来那一步原样回来、提示行说为什么。手势开着 / 没有小窗 = 什么都不做。 */
    changeAfterthought(key: string, value: OptionValue): void;
    /** 小窗收起（页面在撤销 / 重做时叫；底座自己在起新手势、换工具时收）。 */
    closeAfterthought(): void;
    key(e: KeyInput): void;
    /** 手势里先问这一下的工具认不认这个键（ToolGesture.key；页面在查键表之前问）：认了 = true，已经补过一帧。没有手势、打数打到一半、工具不认 = false。 */
    gestureKey(e: KeyInput): boolean;
    readonly state: ToolState;
    cursor(): ToolCursor;
    close(): void;
}
/** 底座用到的那几样（document 在最上面、线里别的库不知道它：照 src/systems/snap/cache.ts 写成结构类型，装配时把 document 递进来）。 */
export interface ToolDoc {
    readonly reader: AssetReader;
    /** 这个根的实例化物体的表（document.instances；第五十三刀：ctx.activeMatrix 直接问它）。 */
    instances(root: Guid): InstancedObjects;
    readonly gestureOpen: boolean;
    beginGesture(label: string): void;
    insertMark(): number;
    rollbackToMark(mark: number): void;
    appendCommand(name: string, args?: Call["args"]): unknown;
    publishFrame(): void;
    commitGesture(): "committed" | "nothing";
    cancelGesture(): void;
    /** 最近一次叫命令时它说了什么（第四十九刀；文档的 lastComments）。 */
    lastComments(): readonly CommandComment[];
    /** 小窗用（第五十刀；文档现成的）：撤销历史最上面是哪一步；把最上面那一步换成这一串命令重做。 */
    topHistoryStep(): number | null;
    adjustLastGesture(step: number, commands: readonly Call[]): number | null;
    /** 照自适应的规则办事用（第五十九刀）：接在最上面那一条后面跑一串；被拒交回 { refused }。 */
    runGesture(commands: readonly Call[], opts: {
        readonly label?: string;
        readonly joinTopHistoryStep: true;
    }): unknown[] | {
        readonly refused: "notAtHistoryTop" | "historyEmpty";
    };
    readonly writeLocked: boolean;
    /** 行号反查的放法（文档现成的两个口 + 订阅；上岸表第 95 件）：底座自己不碰，只递给 followEditLayer（只给当前编辑到的这一层留着）。 */
    thingsWithRowReferrers(): Guid[];
    releaseRowReferrers(guid: Guid): void;
    onChanges(fn: (c: {
        readonly why: string;
    }) => void): () => void;
    /** 手柄那一栏听账用（大刀第四十二刀）：文档现成的账，要 json + tables。 */
    subscribeChanges(want: {
        json: true;
        tables: true;
    }): {
        take(): unknown;
        close(): void;
    };
}
export declare function openToolBase(deps: {
    readonly doc: ToolDoc;
    readonly scene: Guid;
    readonly snap: SnapCache;
    readonly tools: readonly Tool[];
    readonly options?: (tool: string) => Readonly<Record<string, OptionValue>>; /** 写工作台 tool_options 那一格（手柄的 show / orient）；不递 = 写不了（手柄出不来、换不了朝向）。 */
    readonly setOption?: (tool: string, key: string, value: OptionValue) => void; /** 右上角吸附锁钮开没开（工作台 snap_lock 键；笔 / 手指的吸附的底跟它走，规矩在 controller/stance.ts snapsNow）。 */
    readonly snapLock: () => boolean;
}): ToolBase;
