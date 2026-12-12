import type { Devices } from "./devices.ts";
/** 这一下键分到哪一路：输入法正在组字 / 焦点在能打字的控件上 / 面开着 / 画布（交给交互内核）。 */
export type KeyboardRoute = "composing" | "text" | "face" | "canvas";
/** 交出去的一下键。ctrl = Ctrl 或者 Mac 的 ⌘。t = 事件自己的时间（ms）。 */
export interface KeyEvent {
    readonly kind: "down" | "up";
    readonly key: string;
    readonly code: string;
    readonly mods: {
        readonly shift: boolean;
        readonly ctrl: boolean;
        readonly alt: boolean;
    };
    /** ⌘（Meta）按着。mods.ctrl 已经把它算进去了；这一格只给要分清按的是哪一颗的（显示按键；输入模块施工单第 18 刀）。 */
    readonly meta: boolean;
    /** 按住不放的连发。 */
    readonly repeat: boolean;
    /** 键盘归旁边一个不模态的窗（参考窗、画布小窗），这一下只是知会：收的那一方只认文档的动作。缺 = 键盘归画布。 */
    readonly beside?: boolean;
    readonly t: number;
}
/** 输入闸里键盘要问的四个口（src/controller/input-gate.ts 的 InputGate 满足；这里不 import 它，装配时递进来）。 */
export interface KeyGate {
    admits(source: "key"): boolean;
    /** 开着的面全是不模态的窗：按下的键带 beside 交给 sink。 */
    beside(): boolean;
    blocks(source: "key", inside: (root: unknown) => boolean): boolean;
    escape(): "handled" | "blocked" | "none";
}
type Chordish = Pick<KeyEvent, "key" | "mods">;
/** 不管键盘归谁都不给浏览器的（输入法组字时除外）。按着 Alt 的不算（有的键盘 AltGr = Ctrl+Alt，是打字）。 */
export declare function alwaysBlocked(e: Chordish): boolean;
/** 键盘归画布时放回浏览器的白名单（user 2026-12-02 定）：刷新（F5、Ctrl+Shift+R）、开发者工具（F12）、全屏（F11）。加一个 = 先报 user。
 *  不许和键表（src/controller/keymap.ts）撞，守卫 test/keyboard-whitelist-vs-keymap.test.ts。Ctrl+R 是环切，v0.19.168 误放过一次、刷掉了页面，
 *  user 12-02 晚：「只是把冲突的给拿掉吧」。 */
export declare function returnedToBrowser(e: Chordish): boolean;
/** 这一下给不给浏览器。 */
export declare function givenToBrowser(route: KeyboardRoute, e: Chordish): boolean;
/**
 * 接到网页上。要在开机时最早装：window 上的捕获监听按注册的先后跑，这一个要排第一。
 * gate = 输入闸（面的名册）；不递 = 没有面。sink = 键盘归画布时收键的那一方（交互内核）；抬起的键一律交（按住的状态不能卡住）。
 */
/** 键盘输入路由装上之后交回的：拆掉。 */
export interface KeyboardInputRouter {
    dispose(): void;
}
export declare function attachKeyboardInputRouter(win: Window, opts: {
    readonly gate?: KeyGate;
    readonly devices?: Devices;
    readonly sink: (e: KeyEvent) => void;
}): KeyboardInputRouter;
export {};
