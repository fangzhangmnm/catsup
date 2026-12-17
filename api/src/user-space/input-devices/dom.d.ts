import type { ScreenPlacement } from "../../systems/pointer-frame/index.ts";
import { type LongPressCount } from "./long-press.ts";
import type { Devices } from "./devices.ts";
import type { Device } from "./device-model.ts";
import type { PointerIntegers } from "./pointer-integers.ts";
/** 递给工具的一下指针（老 src/editor/editor.ts ToolPointer 的字段，原样；start 只剩 pointer / keyboard 两个值）。 */
export interface ToolPointer {
    x: number;
    y: number;
    clientX: number;
    clientY: number;
    pointerType: string;
    shiftKey: boolean;
    copy?: boolean;
    altKey?: boolean;
    /** Ctrl（或 Mac 的 Cmd）自己按着没有：copy 把 Ctrl 和 Alt 并成一位，按着 Alt 时分不出 Ctrl（选成环的 Ctrl+Alt = 边圈要分；2026-11-28 Claude Opus 5.5）。 */
    ctrlKey?: boolean;
    at?: number;
    pressure?: number;
}
/** 路由往下递的那一方（老文件里 editor.xxx 用到的全部）。 */
export interface RouteTarget {
    pointerDown(p: ToolPointer): void;
    pointerMove(p: ToolPointer): void;
    pointerUp(p: ToolPointer): void;
    pointerLeave(): void;
    cancel(): void;
    abortGesture(): void;
    gestureInProgress(): boolean;
    fingerTap(x: number, y: number): boolean;
    hierarchyTapAt(x: number, y: number): void;
    draw(): void;
    /** 视角手势挪了一下（施工单第 13 刀）：原样交出去，转 / 平移 / 缩放不归这里。 */
    look(l: LookPointer): void;
    vp(): {
        w: number;
        h: number;
    };
    /** 滚了一下滚轮（2026-12-02，Claude Opus 5.5）：dyPx = 往下滚为正、折成 CSS px（按行、按页报的在这里折好）；x / y = 画布本地。
     *  滚轮做什么（缩放、手势里改几刀）不归这里：原来这里直接缩放，现在交出去由收的那一方定。 */
    wheel(w: WheelPointer): void;
}
/** 滚轮的一下（原样，只把单位折成 CSS px）。 */
export interface WheelPointer {
    readonly dyPx: number;
    readonly x: number;
    readonly y: number;
    readonly shiftKey: boolean;
    readonly ctrlKey: boolean;
    readonly altKey: boolean;
}
/**
 * 视角手势的一下（施工单第 13 刀）。哪一下是视角手势由这里归类：鼠标左键以外的键按着拖；没见过笔的设备上单指拖、见过笔以后的单指拖；两指（手掌、幽灵指针、
 * 笔按着时凑成的双指没动够 UNLOCK_PX 之前都不算）。
 *   · how：mouse = 鼠标（button = 按着的那颗，ev.button：1 中键、2 右键……）；finger = 一根手指；twoFingers = 两根手指（dx / dy = 质心挪的）。手指的 button = -1。
 *   · shiftKey / ctrlKey / altKey：这根指针按下那一刻的修饰键（含屏幕上按着的修饰键；这一下拖的意思从按下起不变，老文件就是按下时定转还是平移）。
 *   · dx / dy：这一下挪了多少（画布 CSS px）。pinch：两指 = 上一下指距 / 这一下指距（> 1 = 捏拢）；指距太小量不准、或者不是两指 = null。
 *   · x / y：那一点（画布本地；两指 = 质心）。toolHeld：这一刻有工具指针按着（笔按住拖的中途）。
 */
export interface LookPointer {
    readonly how: "mouse" | "finger" | "twoFingers";
    readonly button: number;
    readonly shiftKey: boolean;
    readonly ctrlKey: boolean;
    readonly altKey: boolean;
    readonly dx: number;
    readonly dy: number;
    readonly pinch: number | null;
    readonly x: number;
    readonly y: number;
    readonly toolHeld: boolean;
}
/**
 * 一下指针按下，不管落在哪（输入模块施工单第 17 刀，2026-12-11）：落在视口（画布）上没有、落点（这一下的 composedPath，原样，不透明：只有登记了地盘的那一方看得懂）。
 * 收的那一方答 true = 吃掉：这里当场停住这一下（不传给画布、不起工具指针、不转视角）。用来「菜单开着时按在外面只关菜单」，关不关、吃不吃不归这里。
 */
export interface AnyPress {
    readonly onViewport: boolean;
    readonly where: unknown;
    /** 哪种设备、哪颗键（PointerEvent.button：0 左、1 中、2 右；笔和手指按下是 0）、按下那一刻的修饰键（Ctrl 和 ⌘ 分开）。第 18 刀加：显示按键照这几样写。 */
    readonly device: Device;
    readonly button: number;
    readonly mods: {
        readonly shift: boolean;
        readonly ctrl: boolean;
        readonly alt: boolean;
        readonly meta: boolean;
    };
}
export interface GestureOpts {
    /** 页面 ↔ 屏（src/systems/pointer-frame 的 ScreenPlacement）：交出去的坐标、挪动量一律是屏上的手感像素，窗口多大到这里为止。 */
    readonly screen: ScreenPlacement;
    /** 输入闸（第二层自检）：这一下能不能进场景。门口没吞到的（程序发的事件、以后别的输入适配器）在这里挡。 */
    admits?(source: "pointer" | "touch" | "wheel"): boolean;
    fingerDraws(): boolean;
    onUndo(): void;
    onRedo(): void;
    /** 四指轻点（Procreate 同款 = 全屏 / 藏界面；CatsUp = 一键藏起所有窗，user 10-30）。缺 = 当重做。 */
    onFourTap?(): void;
    /** 工具停摆（teleport 充能中）：不喂工具指针事件、悬停预告清掉（VR 同款，vr.ts）。 */
    toolBlocked?(): boolean;
    /** 右键（施工单第 16 刀，2026-12-11 由 onContext 改名）：鼠标右键（没拖成视角）/ 笔、手指长按（没动）→ 在这一点交一下右键，不分手势里外；弹菜单还是问工具不归这里。坐标 = 画布本地 + client。 */
    onRightClick?(x: number, y: number, clientX: number, clientY: number): void;
    /** 屏幕上的修饰键这一刻按着哪几颗（on-screen-keys.ts；2026-12-11 由老程序的 latched 换来）：并进每一下指针、视角、滚轮、按下带的修饰键，和实体键盘的一样。 */
    heldKeys?(): {
        readonly shift: boolean;
        readonly ctrl: boolean;
        readonly alt: boolean;
    };
    /** 「在数长按」（笔重按之后停着；./long-press.ts 的 LongPressCount）：画特效的那一方收。 */
    onLongPress?(e: LongPressCount): void;
    /** 认设备（devices.ts）：每一下指针记一笔。 */
    devices?: Devices;
    /** 遥测：指针的坐标是不是整数（pointer-integers.ts）。页面上每一下按下、挪动各记一次，记的是换算之前的 clientX / clientY。 */
    integers?: PointerIntegers;
    /** 页面上每一下指针按下（不管落在画布上还是界面元素上，AnyPress）：答 true = 吃掉。document 捕获阶段问，排在画布自己的监听前面。 */
    onAnyPress?(p: AnyPress): boolean;
    /** 鼠标 / 笔在整个窗口上挪了一下（不分在不在画布上；画布本地坐标）：键盘起手在这一点起手（UX 表第 36 件，2026-12-02：从「问 lastPointer」改成递出去）。 */
    onCursor?(p: ToolPointer): void;
    /**
     * 「键盘归哪一块」的那一点挪了（输入模块施工单第 22 刀，2026-12-11）：where = 这一下的 composedPath，不透明。
     * 有悬停的设备（鼠标、近屏的笔）每挪一下、每按一下都报；手指只在按下时报（user 12-11 暂定：「有悬停的看指针在哪，没有悬停的看最后按在哪」）。
     * 手势开着时不报：键盘跟着手势走（G 拖着经过别的窗，打数、回车照旧进这一下）。
     */
    onKeyboardPlace?(where: unknown): void;
}
export declare function attachGestures(canvas: HTMLCanvasElement, editor: RouteTarget, opts: GestureOpts): {
    dispose(): void;
    penEverSeen(): boolean;
    lastPointer(): ToolPointer | null;
    /** 笔的驱动判到一下重按（画布本地坐标；这支笔报压感）：长按从这里起算（第 24 刀）。 */
    penHard(at: {
        readonly x: number;
        readonly y: number;
    }): void;
};
