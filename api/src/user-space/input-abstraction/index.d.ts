import { type Classified } from "./central/press.ts";
import type { Phonology } from "./central/phonology.ts";
import type { Device, RawKind, DeviceSample } from "./hardware-driver/device-model.ts";
import { type KeyEvent, type KeyGate } from "./hardware-driver/keyboard-input-router.ts";
import type { Devices } from "./hardware-driver/devices.ts";
export type { Device, EntryDevice, PenFeatures, RawKind, DeviceSample } from "./hardware-driver/device-model.ts";
export { PenDriver } from "./hardware-driver/pen.ts";
export { Devices, isPhysicalKey, type DeviceState } from "./hardware-driver/devices.ts";
export { attachGestures, type GestureOpts, type RouteTarget, type ToolPointer, type WheelPointer } from "./hardware-driver/dom.ts";
export { WheelNotches } from "./hardware-driver/wheel.ts";
export { alwaysBlocked, attachKeyboardInputRouter, givenToBrowser, returnedToBrowser, type KeyboardInputRouter, type KeyboardRoute, type KeyEvent, type KeyGate } from "./hardware-driver/keyboard-input-router.ts";
export { isTextControl } from "./hardware-driver/text-control.ts";
export { PressClassifier, type Classified, type InputKind, type Motion } from "./central/press.ts";
export { DEFAULT_PHONOLOGY, type Phonology } from "./central/phonology.ts";
export interface ToolChannel<S extends DeviceSample> {
    /** 工具指针的一下原样事件（hardware-driver/dom.ts 递的，或者以后虚拟鼠标、VR 手柄递的）。 */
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
/** 交出去的一下指针：画布本地 CSS px、事件时间 ms、设备、压力 0..1、按着的修饰键、这一刻的视口（换算点按容差用）。 */
export interface InputSample {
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
    readonly vp: {
        readonly w: number;
        readonly h: number;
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
 * 输入抽象层交出去的全部，和它要问收的那一方的三件事（UX 表第 36 件，2026-12-02）。交互内核实现这一个接口；这里不认识交互内核。
 * 加一个成员 = 输入那一侧开口子，先报 user。
 */
export interface InputReceiver {
    /** 键盘归画布时的一下键（按下）；抬起的键一律交。 */
    key(e: KeyEvent): void;
    /** 工具指针分好的一下：悬停 / 按下 / 点 / 开始拖 / 拖 / 松手 / 右键 / 移出 / 取消。 */
    pointer(e: Classified<InputSample>): void;
    /** 鼠标 / 笔在整个窗口上挪到了哪（不分在不在画布上）。 */
    cursor(at: InputSample): void;
    /** 右键（没拖成转视角）或者长按：在这一点要弹什么。 */
    context(at: InputSample): void;
    /** 相机手势：转、平移（CSS px）、朝一点缩放（倍数、画布本地 CSS px）。 */
    readonly camera: {
        orbit(dxPx: number, dyPx: number): void;
        pan(dxPx: number, dyPx: number): void;
        zoomAt(factor: number, x: number, y: number): void;
    };
    /** 滚了一下滚轮（2026-12-02 加的第十个成员）：做什么（缩放、手势里改几刀）归收的那一方；这里只把单位折好、数好格。 */
    wheel(e: WheelInput): void;
    /** 几根手指一起轻点了一下（2 或者 3）。 */
    multiFingerTap(fingers: 2 | 3): void;
    /** 问：手势开着没有（开着时相机动了要补一帧、右键归手势、光标在画布外面也照样递）。 */
    gestureInProgress(): boolean;
    /** 问：这一刻的音系（central/phonology.ts）——笔的轻按是点选还是悬停、长按算不算右键（只在选择工具里、没有手势开着时算；别的工具里笔停住是在瞄准，2026-12-11 修 iPad 笔停半秒被菜单截走）。
     *  2026-12-11 由 penPress()、longPressMenu() 两个口并成一个（施工单第 3 刀）。 */
    phonology(): Phonology;
    /** 问：这一刻的视口（CSS px）。 */
    viewport(): {
        readonly w: number;
        readonly h: number;
    };
}
/** 输入闸里输入抽象层要问的口（src/controller/input-gate.ts 的 InputGate 满足；装配时递进来）。 */
export interface InputGateLike extends KeyGate {
    admits(source: "key" | "pointer" | "touch" | "wheel"): boolean;
}
/**
 * 整个输入抽象层接到网页上：window 上的键盘、画布上的指针和滚轮，全部交给 receiver（滚轮不再在这一层直接缩放，2026-12-02）。开机时最早叫（键盘的监听要排在 window 上别的捕获监听前面）。
 * gate = 输入闸（面的名册）：面开着时键盘、按下、滚轮不进 receiver。
 */
export declare function attachInput(canvas: HTMLCanvasElement, win: Window, receiver: InputReceiver, opts?: {
    readonly gate?: InputGateLike;
    readonly devices?: Devices;
    readonly onHardPress?: (clientX: number, clientY: number) => void;
}): {
    dispose(): void;
};
