import type { Devices } from "./devices.ts";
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
    readonly t: number;
}
/** 输入闸里键盘要问的几个口（input-abstraction/input-gate.ts 的 InputGate 满足；设备层不认识抽象层，装配时递进来）。 */
export interface KeyGate {
    faceUp(): boolean;
    readonly menus: {
        up(): boolean;
    };
    blocks(source: "key", inside: (root: unknown) => boolean, where?: unknown): boolean;
    escape(): "handled" | "blocked" | "none";
}
/** 设备层看得到的两种输入捕获：焦点在能打字的控件上、菜单开着；都没有 = null。 */
export type DeviceCapture = "text" | "menu" | null;
/** 收的那一方对一下按下的回答：taken = 要走了，不再往下传；browser = 要走了，而且要浏览器接着给事件（粘贴）；passed = 照常往下传（没要，或者要了但不拦着拿焦点的元素）。 */
export type KeyAnswer = "taken" | "browser" | "passed";
export interface KeySink {
    down(e: KeyEvent, capture: DeviceCapture): KeyAnswer;
    up(e: KeyEvent): void;
}
type Chordish = Pick<KeyEvent, "key" | "mods">;
/** 不管键盘归谁都不给浏览器的（输入法组字时除外）。按着 Alt 的不算（有的键盘 AltGr = Ctrl+Alt，是打字）。 */
export declare function alwaysBlocked(e: Chordish): boolean;
/** 容器的键 = 放回浏览器的白名单（user 2026-12-02 定；12-17「比文件还大」）：刷新（F5、Ctrl+Shift+R）、开发者工具（F12）、全屏（F11）。加一个 = 先报 user。
 *  不许和键表（src/controller/keymap.ts）撞，守卫 test/keyboard-whitelist-vs-keymap.test.ts。Ctrl+R 是环切，v0.19.168 误放过一次、刷掉了页面，
 *  user 12-02 晚：「只是把冲突的给拿掉吧」。 */
export declare function returnedToBrowser(e: Chordish): boolean;
/** 键盘输入路由装上之后交回的：拆掉。 */
export interface KeyboardInputRouter {
    dispose(): void;
}
/**
 * 接到网页上。要在开机时最早装：window 上的捕获监听按注册的先后跑，这一个要排第一。
 * gate = 输入闸；不递 = 没有面、没有菜单。sink = 收键的那一方（中心化抽象层）；抬起的键一律交，要不要由它定。
 */
export declare function attachKeyboardInputRouter(win: Window, opts: {
    readonly gate?: KeyGate;
    readonly devices?: Devices;
    readonly sink: KeySink;
}): KeyboardInputRouter;
export {};
