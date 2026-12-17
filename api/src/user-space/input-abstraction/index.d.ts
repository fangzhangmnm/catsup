import type { PointerFrame, ScreenPlacement, Viewport } from "../../systems/pointer-frame/index.ts";
import { type Classified } from "./press.ts";
import type { Phonology } from "./phonology.ts";
import { type ConfirmCancelInput } from "./confirm-cancel.ts";
import type { Device, RawKind, DeviceSample } from "../input-devices/device-model.ts";
import type { LongPressCount } from "../input-devices/long-press.ts";
import { type KeyEvent } from "../input-devices/keyboard-input-router.ts";
import { type DocumentKey, type SharedKey } from "../../controller/key-names.ts";
import { type CaptureKind } from "./capture-slips.ts";
import type { InputGate } from "./input-gate.ts";
import type { Devices } from "../input-devices/devices.ts";
import type { PointerIntegers } from "../input-devices/pointer-integers.ts";
import { type OnScreenKeys } from "../input-devices/on-screen-keys.ts";
export type { Device, EntryDevice, PenFeatures, RawKind, DeviceSample } from "../input-devices/device-model.ts";
export { PenDriver } from "../input-devices/pen.ts";
export { Devices, hasTouchScreen, isPhysicalKey, type DeviceState } from "../input-devices/devices.ts";
export { attachGestures, type AnyPress, type GestureOpts, type LookPointer, type RouteTarget, type ToolPointer, type WheelPointer } from "../input-devices/dom.ts";
export { PointerIntegers } from "../input-devices/pointer-integers.ts";
export { WheelNotches } from "../input-devices/wheel.ts";
export { LongPressTimer, type LongPressCount, type LongPressAt, type LongPressDeps } from "../input-devices/long-press.ts";
export { alwaysBlocked, attachKeyboardInputRouter, returnedToBrowser, type KeyboardInputRouter, type KeyEvent, type KeyGate } from "../input-devices/keyboard-input-router.ts";
export { isTextControl } from "../input-devices/text-control.ts";
export { OnScreenKeys, type OnScreenModifier, type OnScreenTap, type HeldModifiers } from "../input-devices/on-screen-keys.ts";
export { PressClassifier, type Classified, type InputKind, type Motion } from "./press.ts";
export { DEFAULT_PHONOLOGY, type Phonology } from "./phonology.ts";
export { inputGate, createInputGate, type FaceEntry, type FaceKind, type InputGate, type Source, type WindowEntry, type WindowKeyAnswer } from "./input-gate.ts";
export { CAPTURE_SLIPS, heldBack, type CaptureKind } from "./capture-slips.ts";
export type { DocumentKey, SharedKey } from "../../controller/key-names.ts";
export { PHONEME_OF_KEY, confirmCancelOf, type ConfirmCancel, type ConfirmCancelInput } from "./confirm-cancel.ts";
export interface ToolChannel<S extends DeviceSample> {
    /** 工具指针的一下原样事件（input-devices/dom.ts 递的，或者以后虚拟鼠标、VR 手柄递的）。 */
    feed(kind: RawKind, s: S): void;
    /** 有一下按住着。 */
    readonly contact: boolean;
    close(): void;
}
/**
 * 工具指针的通道 = 一个工具指针从硬件驱动层到中心化抽象层的接线：笔的样本先过笔的驱动（pen.ts）判出区别特征，再和样本一起交给分点和拖的那一份（press.ts）。
 * phonology = 这一刻的音系（调用方照现在手上的工具答；只读 penLight）；sink = 收分好的事件的那一方（底座的 pointer）。
 * timer = 抬笔宽限的闹钟（测试里递假的；不递 = setTimeout，到点时用 performance.now() 当事件时间）。
 */
export declare function openToolChannel<S extends DeviceSample>(opts: {
    readonly phonology: () => Pick<Phonology, "penLight">;
    readonly sink: (e: Classified<S>) => void;
    /** 笔的驱动判到一下重按（这支笔报压感）：那一点（和样本同一个坐标系）。不问音系、不问工具。 */
    readonly onHard?: (at: {
        readonly x: number;
        readonly y: number;
    }) => void;
    readonly timer?: {
        set(ms: number, fn: () => void): unknown;
        clear(h: unknown): void;
        now(): number;
    };
}): ToolChannel<S>;
/** 某一刻的视角：相机和视口的快照，之后相机再动、屏再变都不改它。输入模块只转手，不看相机里面（视口的高换算点按容差用）。 */
export interface SampledView {
    readonly pf: PointerFrame;
    readonly vp: Viewport;
}
/**
 * 交出去的一下指针：屏上的位置、事件时间 ms、设备、压力 0..1、按着的修饰键、采到这一下那一刻的相机和视口（SampledView）。
 * 相机和视口在采到的那一刻就定了，之后谁也不再补、不再换（施工单第 31 刀，2026-12-17）：按下那一下可以隔一会儿才交出去（分出点还是拖之后），
 *   中间转了视角，它指着的仍然是按下时指着的地方。相机动了、指针没动 = 新采的一下。
 */
export interface InputSample extends SampledView {
    readonly x: number;
    readonly y: number;
    readonly t: number;
    readonly device: Device;
    readonly pressure: number;
    readonly mods: {
        readonly shift: boolean;
        readonly ctrl: boolean;
        readonly alt: boolean;
    };
}
/**
 * 滚了一下滚轮（2026-12-02）：x / y = 光标那一点（画布本地 CSS px），mods = 按着的修饰键；dyPx = 往下滚为正的 CSS px（缩放照它的方向走）；
 * notches = 这一下凑够了几格（往上滚为正；触控板的一小下可以是 0）——「几刀」「段数」这种整数照它走（wheel.ts）。
 */
export interface WheelInput {
    readonly x: number;
    readonly y: number;
    readonly mods: {
        readonly shift: boolean;
        readonly ctrl: boolean;
        readonly alt: boolean;
    };
    readonly dyPx: number;
    readonly notches: number;
}
/**
 * 视角手势挪了一下（「视角」音位，英文对 Unity 的 Look；施工单第 13 刀，2026-12-11）。哪一下算视角手势由设备层归类（鼠标左键以外的键拖、手指拖、两指；手掌、幽灵指针不算）。
 *   · how：mouse（button = 按着的那颗：1 中键、2 右键）/ finger（一根手指）/ twoFingers（两根，dxPx / dyPx = 质心挪的）。手指的 button = -1。
 *   · mods：这根指针按下那一刻的修饰键（这一下拖的意思从按下起不变）。
 *   · pinch：两指 = 上一下指距 / 这一下指距（> 1 = 捏拢）；不是两指、或者指距太小量不准 = null。
 *   · x / y：那一点（画布本地 CSS px；两指 = 质心）。toolHeld：这一刻有工具指针按着（笔按住拖的中途）。
 * 转、平移还是缩放不在这里定（摄像机模块 src/user-space/camera/）。
 */
export interface LookInput {
    readonly how: "mouse" | "finger" | "twoFingers";
    readonly button: number;
    readonly mods: {
        readonly shift: boolean;
        readonly ctrl: boolean;
        readonly alt: boolean;
    };
    readonly dxPx: number;
    readonly dyPx: number;
    readonly pinch: number | null;
    readonly x: number;
    readonly y: number;
    readonly toolHeld: boolean;
}
/** 交给交互内核的一下键：认得出是统一的键（全选、删除、拷贝、粘贴、改名、搜索；第 28 刀）的带上名字，查键表照名字。 */
export interface KeyInput extends KeyEvent {
    readonly name?: SharedKey;
}
/**
 * 输入抽象层交出去的全部，和它要问收的那一方的几件事（UX 表第 36 件，2026-12-02）。交互内核实现这一个接口；这里不认识交互内核。
 * 加一个成员 = 输入那一侧开口子，先报 user。
 */
export interface InputReceiver {
    /** 键盘归主视口（或者归交互内核自己的输入捕获）时的一下键。回车、Esc 不从这里交（下面两个音位），文档的键也不（下面 documentKey）。 */
    key(e: KeyInput): void;
    /** 文档的一个键：撤销、重做、存、打开（键盘的，和两指、三指轻点）。文件在就听，指着浮窗、焦点在打字的框里也交；输入捕获递条子要走的不交（capture-slips.ts）。
     *  2026-12-17 第 28 刀由 multiFingerTap 换来。 */
    documentKey(key: DocumentKey, repeat: boolean): void;
    /** 「确定」音位（回车；confirm-cancel.ts）：一下只交一次，连发不交。2026-12-11 施工单第 15 刀加的。 */
    confirm(e: ConfirmCancelInput): void;
    /** 「取消」音位（Esc）：一下只交一次，连发不交。面开着时 Esc 先给最上面的面（设备层的键盘路由），面不接的才到这里。 */
    cancel(e: ConfirmCancelInput): void;
    /** 工具指针分好的一下：悬停 / 按下 / 点 / 开始拖 / 拖 / 松手 / 右键 / 移出 / 取消。 */
    pointer(e: Classified<InputSample>): void;
    /** 鼠标 / 笔在整个窗口上挪到了哪（不分在不在画布上）。 */
    cursor(at: InputSample): void;
    /** 页面上每一下指针按下，不管落在画布上还是界面元素上（施工单第 17 刀，2026-12-11）：答 true = 吃掉，这一下不再往下走（不进工具指针、不转视角）。
     *  用处 = 菜单开着时按在外面：关不关菜单、吃不吃由收的那一方定。落在画布上的那一下没被吃掉的，照常再从 pointer / look 交一遍。 */
    pressAnywhere(e: PressAnywhereInput): boolean;
    /** 「右键」音位（鼠标右键没拖成视角、笔或手指长按）：一下只交一次，手势里外都是这一个口。手势外弹菜单、手势里问工具，由收的那一方分（施工单第 16 刀，2026-12-11；
     *  以前手势外交 context()、手势里经工具指针的通道交 pointer 的 secondary）。 */
    rightClick(at: InputSample): void;
    /** 视角手势挪了一下（LookInput）：转、平移、缩放归摄像机模块，交不交给它归收的那一方（2026-12-11 施工单第 13 刀由 camera 的 orbit / pan / zoomAt 换成这一个）。 */
    look(e: LookInput): void;
    /** 滚了一下滚轮（2026-12-02 加的第十个成员）：做什么（缩放、手势里改几刀）归收的那一方；这里只把单位折好、数好格。 */
    wheel(e: WheelInput): void;
    /** 问：手势开着没有（开着时相机动了要补一帧、取消要不要发、光标在画布外面也照样递）。 */
    gestureInProgress(): boolean;
    /** 问：交互内核现在有没有一样输入捕获（手势、填参数的弹窗、拖着的一格字段、弹出的那一页）。有 = 键盘归它，不看指针指着哪扇窗（第 28 刀加的）。 */
    captured(): CaptureKind | null;
    /** 问：这一刻的音系（phonology.ts）——笔的轻按是点选还是悬停、长按算不算右键（只在选择工具里、没有手势开着时算；别的工具里笔停住是在瞄准，2026-12-11 修 iPad 笔停半秒被菜单截走）。
     *  2026-12-11 由 penPress()、longPressMenu() 两个口并成一个（施工单第 3 刀）。 */
    phonology(): Phonology;
    /** 问：这一刻的相机和视口（快照；收的那一方保证交出来的之后不变）。采一下指针问一次。 */
    viewport(): SampledView;
}
/**
 * 一下指针按下，不管落在哪（施工单第 17 刀）。onViewport = 落在视口（画布）上；where = 落点，对收的那一方不透明
 * （网页上是这一下的 composedPath，原样交给登记了地盘的菜单去认；交互内核只转手，不看里面）。
 */
export interface PressAnywhereInput {
    readonly onViewport: boolean;
    readonly where: unknown;
}
/**
 * 只看、不拿走的口（施工单第 18 刀，2026-12-11）：输入模块交出去的东西各抄一份给它；它不答话、改不了这一下往哪走。
 *   · key：键盘路由交给输入模块的每一下键（按下、抬起、连发都抄；回车、Esc 是换成「确定」「取消」之前的那一下）。键盘没交出来的（输入框里打的、输入法组字、模态的面开着）没有。
 *   · press：落在视口上、没被吃掉的每一下指针按下（菜单开着时按在画布上只关了菜单的那一下没有）。
 * 不是 InputReceiver 的成员：收的那一方（交互内核）一个，看的可以没有。
 */
export interface InputWatch {
    key?(e: KeyEvent): void;
    press?(e: WatchedPress): void;
}
/** 只看的口看到的一下按下：哪种设备、哪颗键（0 左、1 中、2 右；笔和手指是 0）、按下那一刻的修饰键（Ctrl 和 ⌘ 分开）。 */
export interface WatchedPress {
    readonly device: Device;
    readonly button: number;
    readonly mods: {
        readonly shift: boolean;
        readonly ctrl: boolean;
        readonly alt: boolean;
        readonly meta: boolean;
    };
}
/** attachInput 交回的：拆掉。「键盘归谁」问输入闸（input-gate.ts 的 keyboardWindow）。 */
export interface InputAttachment {
    dispose(): void;
}
/**
 * 整个输入抽象层接到网页上：window 上的键盘、画布上的指针和滚轮，全部交给 receiver（滚轮不再在这一层直接缩放，2026-12-02）。开机时最早叫（键盘的监听要排在 window 上别的捕获监听前面）。
 * gate = 输入闸：超然的面开着时，键盘、指针、滚轮、右键、光标的位置一样都不进 receiver；键盘归哪扇浮窗也由它答。
 */
export declare function attachInput(canvas: HTMLCanvasElement, win: Window, receiver: InputReceiver, opts: {
    readonly screen: ScreenPlacement;
    readonly gate?: InputGate;
    readonly devices?: Devices; /** 遥测：指针的坐标是不是整数（整页一份，由总接线拿着）。 */
    readonly integers?: PointerIntegers;
    readonly onHardPress?: (clientX: number, clientY: number) => void;
    readonly watch?: InputWatch;
    readonly onScreen?: OnScreenKeys;
    /** 超然的面开着时按了一下：开在面上面的菜单，按在它外面要关（平时这件事归交互内核，那时它不通电）。 */
    readonly closeMenusOutside?: (where: unknown) => void;
    /** 按过之后浏览器的焦点可以留着的元素（过渡：自己在元素上听键盘的编辑器块，第 30 刀拿掉）。 */
    readonly keepsFocus?: (el: Element) => boolean;
    /** 「在数长按」（笔重按之后停着；施工单第 24 刀）：画特效的那一方收，坐标 = client。 */
    readonly onLongPress?: (e: LongPressCount) => void;
}): InputAttachment;
