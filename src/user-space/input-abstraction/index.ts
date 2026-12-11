// src/user-space/input-abstraction/index.ts —— 输入抽象层（UX 表第 2 件；created 2026-11-30 by Claude Opus 5.5）。
// 一个模块：进来的是鼠标 / 笔 / 手指的事件，交出去的是工具读得懂的「悬停、按下、点、开始拖、拖、松手、右键」加上是哪种设备；相机手势（转、平移、缩放、多指轻点撤销重做）也在这里分走。
//   层次（手势基座图第一节）：交互范式（人）→ 输入抽象层 → 工具（底座 src/user-space/tools/base.ts）→ 手势 → 命令。
//   · press.ts   —— 核心（纯状态机）：点和拖怎么分、连击怎么数、笔的轻重、不报压感的笔、抬笔宽限。
//   · dom.ts     —— 接到网页上：哪个指针是工具指针、哪个是相机手势（原 src/app/pointer-route.ts）。
//   · devices.ts —— 认设备，推出可能的交互范式（只许改呈现，不许改规则）。
//   · wheel.ts   —— 滚轮那一半：一下滚轮报的 px → 凑够了几格（鼠标的格子和触控板分开折；2026-12-02）。
//   · keyboard-input-router.ts —— 键盘输入路由：整页只在这一处听键盘；每一下键分路，定给不给浏览器、交不交给收的那一方（UX 表第 36、42 件）。
//   · text-control.ts —— 能打字的控件：键盘输入路由和右键那一半都在这一处认。
//   · context-menu.ts —— 右键那一半：整页的右键给不给浏览器的菜单（只有能打字的控件给；UX 表第 42 件）。
//   · 下面的 openToolChannel —— 把工具指针的原样事件喂给核心、把分好的一个一个交给收的那一方、替核心定抬笔宽限的闹钟。
//   · 下面的 attachInput —— 整个输入抽象层接到网页上的唯一入口：键盘、工具指针、相机手势、右键，全部交给一个收的那一方（InputReceiver；交互内核实现它）。
// 数值（容差、连击窗口、宽限、重按的判法）住手感表 src/controller/feel.ts；哪把工具里笔要重按住立场表 src/controller/stance.ts PEN_PRESS。这里不认识任何一把工具。
// 没做的（UX 表第 2 件那一行写着）：虚拟鼠标（屏幕上的小控件，程序里当鼠标）、VR 手柄——这两样来了都从 openToolChannel 的 feed 进来，device 用它们自己的词；
//   笔在一下按住当中再重按 = 落定（刀接着切、移动重按落定）。
// 笔重按那一刻笔尖闪一圈：这里只报（attachInput 的 opts.onHardPress，client 坐标），圈是界面层画的（src/app/ui/press-pulse.ts，盖在画布上的网页元素，不进渲染、不跟画风像素化）。
import { PressClassifier, type Classified, type Device, type PressEnv, type RawKind, type RawSample } from "./press.ts";
import { attachGestures, type RouteTarget, type ToolPointer } from "./dom.ts";
import { WheelNotches } from "./wheel.ts";
import { attachKeyboardInputRouter, type KeyEvent, type KeyGate } from "./keyboard-input-router.ts";
import type { Devices } from "./devices.ts";
import { attachContextMenu } from "./context-menu.ts";

export { PressClassifier, type Classified, type Device, type InputKind, type Motion, type PressEnv, type RawKind, type RawSample } from "./press.ts";
export { Devices, PARADIGM_NAME, isPhysicalKey, paradigmsOf, shortcutParadigmOf, type DeviceState, type EntryDevice, type Paradigm, type ShortcutParadigm } from "./devices.ts";
export { attachGestures, type GestureOpts, type RouteTarget, type ToolPointer, type WheelPointer } from "./dom.ts";
export { WheelNotches } from "./wheel.ts";
export { alwaysBlocked, attachKeyboardInputRouter, givenToBrowser, returnedToBrowser, type KeyboardInputRouter, type KeyboardRoute, type KeyEvent, type KeyGate } from "./keyboard-input-router.ts";
export { isTextControl } from "./text-control.ts";

export interface ToolChannel<S extends RawSample> {
  /** 工具指针的一下原样事件（dom.ts 递的，或者以后虚拟鼠标、VR 手柄递的）。 */
  feed(kind: RawKind, s: S): void;
  /** 有一下按住着。 */
  readonly contact: boolean;
  close(): void;
}

/**
 * 工具指针的通道。env = 这一下按下时笔要不要重按（调用方照现在手上的工具问立场表）；sink = 收分好的事件的那一方（底座的 pointer）。
 * timer = 抬笔宽限的闹钟（测试里递假的；不递 = setTimeout，到点时用 performance.now() 当事件时间）。
 */
export function openToolChannel<S extends RawSample>(opts: {
  readonly env: () => PressEnv;
  readonly sink: (e: Classified<S>) => void;
  readonly timer?: { set(ms: number, fn: () => void): unknown; clear(h: unknown): void; now(): number };
}): ToolChannel<S> {
  const core = new PressClassifier<S>();
  const timer = opts.timer ?? { set: (ms: number, fn: () => void) => setTimeout(fn, ms), clear: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>), now: () => performance.now() };
  let alarm: unknown = null;
  const arm = (): void => {
    if (alarm !== null) { timer.clear(alarm); alarm = null; }
    const at = core.wakeAt;
    if (at === null) return;
    alarm = timer.set(Math.max(0, at - timer.now()), () => { alarm = null; for (const e of core.wake(Math.max(timer.now(), at))) opts.sink(e); arm(); });
  };
  return {
    feed(kind, s) { for (const e of core.feed(kind, s, opts.env())) opts.sink(e); arm(); },
    get contact() { return core.contact; },
    close() { if (alarm !== null) timer.clear(alarm); alarm = null; },
  };
}

/** 交出去的一下指针：画布本地 CSS px、事件时间 ms、设备、压力 0..1、按着的修饰键、这一刻的视口（换算点按容差用）。 */
export interface InputSample {
  readonly x: number; readonly y: number; readonly t: number;
  readonly device: Device; readonly pressure: number;
  readonly mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean };
  readonly vp: { readonly w: number; readonly h: number };
}
/**
 * 滚了一下滚轮（2026-12-02）：x / y = 光标那一点（画布本地 CSS px），mods = 按着的修饰键；dyPx = 往下滚为正的 CSS px（缩放照它的方向走）；
 * notches = 这一下凑够了几格（往上滚为正；触控板的一小下可以是 0）——「几刀」「段数」这种整数照它走（wheel.ts）。
 */
export interface WheelInput {
  readonly x: number; readonly y: number;
  readonly mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean };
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
  readonly camera: { orbit(dxPx: number, dyPx: number): void; pan(dxPx: number, dyPx: number): void; zoomAt(factor: number, x: number, y: number): void };
  /** 滚了一下滚轮（2026-12-02 加的第十个成员）：做什么（缩放、手势里改几刀）归收的那一方；这里只把单位折好、数好格。 */
  wheel(e: WheelInput): void;
  /** 几根手指一起轻点了一下（2 或者 3）。 */
  multiFingerTap(fingers: 2 | 3): void;
  /** 问：手势开着没有（开着时相机动了要补一帧、右键归手势、光标在画布外面也照样递）。 */
  gestureInProgress(): boolean;
  /** 问：这一刻手上的工具里，笔要不要重按才算按下。 */
  penPress(): PressEnv["penPress"];
  /** 问：这一刻笔、手指长按算不算右键（弹菜单）。只在选择工具里、没有手势开着时算；别的工具里笔停住是在瞄准（2026-12-11 修 iPad 笔停半秒被菜单截走）。 */
  longPressMenu(): boolean;
  /** 问：这一刻的视口（CSS px）。 */
  viewport(): { readonly w: number; readonly h: number };
}
/** 输入闸里输入抽象层要问的口（src/controller/input-gate.ts 的 InputGate 满足；装配时递进来）。 */
export interface InputGateLike extends KeyGate { admits(source: "key" | "pointer" | "touch" | "wheel"): boolean }

/**
 * 整个输入抽象层接到网页上：window 上的键盘、画布上的指针和滚轮，全部交给 receiver（滚轮不再在这一层直接缩放，2026-12-02）。开机时最早叫（键盘的监听要排在 window 上别的捕获监听前面）。
 * gate = 输入闸（面的名册）：面开着时键盘、按下、滚轮不进 receiver。
 */
export function attachInput(canvas: HTMLCanvasElement, win: Window, receiver: InputReceiver, opts: { readonly gate?: InputGateLike; readonly devices?: Devices; readonly onHardPress?: (clientX: number, clientY: number) => void } = {}): { dispose(): void } {
  const sampleOf = (p: ToolPointer): InputSample => ({
    x: p.x, y: p.y, t: p.at ?? performance.now(),
    device: p.pointerType === "pen" || p.pointerType === "touch" ? p.pointerType : "mouse", pressure: p.pressure ?? 0.5,
    mods: { shift: p.shiftKey, ctrl: p.ctrlKey !== undefined ? p.ctrlKey : !!p.copy && !p.altKey, alt: !!p.altKey },   // Ctrl 单独一位（按着 Alt 也分得出；2026-11-28）
    vp: receiver.viewport(),
  });
  const keyboard = attachKeyboardInputRouter(win, { gate: opts.gate, devices: opts.devices, sink: (e) => receiver.key(e) });
  const menuGuard = attachContextMenu(win);   // 右键那一半：给不给浏览器的菜单（UX 表第 42 件）
  const channel = openToolChannel<InputSample>({ env: () => ({ penPress: receiver.penPress() }), sink: (e) => {
    if (e.hard && opts.onHardPress) { const r = canvas.getBoundingClientRect(); opts.onHardPress(r.left + e.x, r.top + e.y); }
    receiver.pointer(e);
  } });
  /** 工具指针最后的一下（取消、移出、手势里的右键照这一点补）。 */
  let last: InputSample | null = null;
  const feed = (kind: RawKind, p: ToolPointer): void => { last = sampleOf(p); channel.feed(kind, last); };
  const cancel = (): void => { if (last && (receiver.gestureInProgress() || channel.contact)) channel.feed("cancel", last); };
  const notches = new WheelNotches();
  const target: RouteTarget = {
    pointerDown: (p) => feed("down", p),
    pointerMove: (p) => feed("move", p),
    pointerUp: (p) => feed("up", p),
    pointerLeave: () => { if (last) channel.feed("leave", last); },
    cancel, abortGesture: cancel,
    gestureInProgress: () => receiver.gestureInProgress(),
    rightClickInGesture: () => { if (!receiver.gestureInProgress() || !last) return false; channel.feed("secondary", last); return true; },   // 手势中右键归手势：工具有 secondary 就照它落定，没有 = 取消这一下
    fingerTap: () => false,       // 单指轻点 = 取消（没有工具认手指轻点）
    hierarchyTapAt: () => {},     // 手指双击进出一层：没接
    draw: () => {},               // 画不画由读相机和底座状态的那一方自己看账
    cam: { orbit: (dx, dy) => receiver.camera.orbit(dx, dy), pan: (dx, dy) => receiver.camera.pan(dx, dy), zoomAt: (f, x, y) => receiver.camera.zoomAt(f, x, y) },
    vp: () => receiver.viewport(),
    wheel: (w) => receiver.wheel({ x: w.x, y: w.y, mods: { shift: w.shiftKey, ctrl: w.ctrlKey, alt: w.altKey }, dyPx: w.dyPx, notches: notches.feed(w.dyPx) }),
  };
  const gate = opts.gate;
  const route = attachGestures(canvas, target, {
    fingerDraws: () => false, devices: opts.devices,
    longPressEnabled: () => receiver.longPressMenu(),   // 笔、手指长按 = 右键，开不开由接收端答（老程序 main.ts：只在选择工具里）
    ...(gate ? { admits: (source: "pointer" | "touch" | "wheel") => gate.admits(source) } : {}),
    onUndo: () => receiver.multiFingerTap(2), onRedo: () => receiver.multiFingerTap(3),
    onCursor: (p) => receiver.cursor(sampleOf(p)),
    onContext: (x, y) => { if (!last) return; last = { ...last, x, y }; receiver.context(last); },
  });
  return { dispose() { keyboard.dispose(); menuGuard.dispose(); route.dispose(); channel.close(); } };
}
