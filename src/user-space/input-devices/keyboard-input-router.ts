// src/user-space/input-devices/keyboard-input-router.ts —— 键盘输入路由（KeyboardInputRouter；名字 user 2026-12-02 定）：输入抽象层的键盘那一半，整页只在这一处听键盘（UX 表第 36 件）。
// 2026-12-02（UX 表第 42 件返工，Claude Opus 5.5；user「把「路由」做实。 可以」）：原来 keyboard.ts 管去向、owner.ts 管「归谁」，合成这一个：
//   这一下键先分到哪一路（组字 / 能打字的控件 / 面 / 画布），再定给不给浏览器、交不交给交互内核。「能打字的控件」和右键那一半共用 text-control.ts。
// created 2026-12-02 by Claude Fable 5.2。user 12-02：「拦截的技术是每个element都要手动挂吗，有没有统一的拦法，不然的话加新东西总会漏出来吧」
//   「我建议是白名单制度，只有我们确定要放回的再放回」「先这几个。加收藏应该意义不大，可以留着给快捷键用」。
// 一个 window 上捕获阶段的监听，排在页面里所有元素前面。每一下键先分路（KeyboardRoute），再答两个互相独立的问题：
//   ① 给不给浏览器（叫不叫 preventDefault）—— 只看「键盘现在归谁」，不看键表，所以新加一个快捷键、新加一个元素都漏不出去：
//        输入法正在组字        一下都不碰
//        焦点在能打字的控件上  默认给（打字、方向键、退格、全选都是浏览器的默认行为，拦了字就打不进去）；只拦 ALWAYS_BLOCKED 那张表
//        面开着（输入闸的名册）默认给（面上的钮靠回车、空格、Tab 的默认行为才能用键盘点）；只拦 ALWAYS_BLOCKED 那张表
//        画布                  默认不给；只放 returnedToBrowser 那张白名单（刷新、开发者工具、全屏；不和键表撞）
//   ② 交给谁 —— 输入法、文本框、面：不交给收的那一方（事件照常走到元素自己）；画布：交给 sink（交互内核）。
//      例外（2026-12-09 Claude Opus 5.5）：面开着、但开着的全是不模态的窗（输入闸的 beside：参考窗、画布小窗）时，按下的键照样交给 sink，带 beside = true；
//      收的那一方只认文档的动作（存、打开），别的不接。认哪些归收的那一方，这里不认识键表。给不给浏览器照「面」那一路，不变。
//      面的先后归输入闸（src/controller/input-gate.ts）：Esc 给最上面肯接的那个面；面的地盘外面的键在这里吞掉。
// 这里不认识键表、工具、交互内核；交互内核不认识 preventDefault。
// 程序造的键盘事件浏览器不认（打不出字、不触发快捷键），所以没有「拦下来过一会儿再放」：给不给浏览器在这一下里当场定。
// 拦不住的：普通标签页里的 Ctrl+W / Ctrl+T / Ctrl+N / Ctrl+Tab 和系统的键，网页收不到。
import type { Devices } from "./devices.ts";
import { isTextControl } from "./text-control.ts";

/** 这一下键分到哪一路：输入法正在组字 / 焦点在能打字的控件上 / 面开着 / 画布（交给交互内核）。 */
export type KeyboardRoute = "composing" | "text" | "face" | "canvas";
/** 交出去的一下键。ctrl = Ctrl 或者 Mac 的 ⌘。t = 事件自己的时间（ms）。 */
export interface KeyEvent {
  readonly kind: "down" | "up";
  readonly key: string;
  readonly code: string;
  readonly mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean };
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
/** 浏览器缩放整页的键（配 Ctrl / ⌘）。 */
const ZOOM_KEYS = new Set(["=", "+", "-", "_", "0"]);
/** 浏览器自己的快捷键里的字母（配 Ctrl / ⌘）：存网页、打印、查找、查找下一个、打开文件、看源码。 */
const BROWSER_LETTERS = new Set(["s", "p", "f", "g", "o", "u"]);
/** 浏览器自己的功能键：帮助、查找、光标浏览。 */
const BROWSER_FUNCTION_KEYS = new Set(["F1", "F3", "F7"]);
/** 不管键盘归谁都不给浏览器的（输入法组字时除外）。按着 Alt 的不算（有的键盘 AltGr = Ctrl+Alt，是打字）。 */
export function alwaysBlocked(e: Chordish): boolean {
  if (BROWSER_FUNCTION_KEYS.has(e.key)) return true;
  if (!e.mods.ctrl || e.mods.alt) return false;
  return ZOOM_KEYS.has(e.key) || BROWSER_LETTERS.has(e.key.toLowerCase());
}
/** 键盘归画布时放回浏览器的白名单（user 2026-12-02 定）：刷新（F5、Ctrl+Shift+R）、开发者工具（F12）、全屏（F11）。加一个 = 先报 user。
 *  不许和键表（src/controller/keymap.ts）撞，守卫 test/keyboard-whitelist-vs-keymap.test.ts。Ctrl+R 是环切，v0.19.168 误放过一次、刷掉了页面，
 *  user 12-02 晚：「只是把冲突的给拿掉吧」。 */
export function returnedToBrowser(e: Chordish): boolean {
  if (e.key === "F5" || e.key === "F11" || e.key === "F12") return true;
  return e.mods.ctrl && e.mods.shift && !e.mods.alt && e.key.toLowerCase() === "r";
}
/** 这一下给不给浏览器。 */
export function givenToBrowser(route: KeyboardRoute, e: Chordish): boolean {
  if (route === "composing") return true;
  if (route === "canvas") return returnedToBrowser(e);
  return !alwaysBlocked(e);
}

/**
 * 接到网页上。要在开机时最早装：window 上的捕获监听按注册的先后跑，这一个要排第一。
 * gate = 输入闸（面的名册）；不递 = 没有面。sink = 键盘归画布时收键的那一方（交互内核）；抬起的键一律交（按住的状态不能卡住）。
 */
/** 键盘输入路由装上之后交回的：拆掉。 */
export interface KeyboardInputRouter { dispose(): void }
export function attachKeyboardInputRouter(win: Window, opts: { readonly gate?: KeyGate; readonly devices?: Devices; readonly sink: (e: KeyEvent) => void }): KeyboardInputRouter {
  const keyOf = (kind: "down" | "up", ev: KeyboardEvent): KeyEvent => ({ kind, key: ev.key, code: ev.code, mods: { shift: ev.shiftKey, ctrl: ev.ctrlKey || ev.metaKey, alt: ev.altKey }, meta: ev.metaKey, repeat: ev.repeat, t: ev.timeStamp });
  const composing = (ev: KeyboardEvent): boolean => ev.isComposing || ev.keyCode === 229;
  const swallow = (ev: Event): void => { ev.stopImmediatePropagation(); ev.preventDefault(); };
  const onDown = (ev: KeyboardEvent): void => {
    opts.devices?.noteKey(ev);   // 认设备：按过实体键盘（输入框里打的、输入法组字的不算，devices.ts 判）
    const gate = opts.gate;
    if (composing(ev)) return;
    const e = keyOf("down", ev);
    if (isTextControl(win.document.activeElement)) { if (!givenToBrowser("text", e)) ev.preventDefault(); return; }
    if (gate) {
      if (ev.key === "Escape" && gate.escape() !== "none") { swallow(ev); return; }   // Esc 只给最上面那个面，不往下传
      const target = ev.target as { closest?: (sel: string) => unknown } | null;
      if (gate.blocks("key", (root) => !!target?.closest?.(root as string))) {        // 面的地盘外面的键：吞掉（Tab 挪焦点和白名单照放：面卡住时人还得能刷新）
        if (ev.key !== "Tab" && !returnedToBrowser(e)) swallow(ev);
        return;
      }
      if (!gate.admits("key")) {
        if (!givenToBrowser("face", e)) ev.preventDefault();
        if (gate.beside()) opts.sink({ ...e, beside: true });
        return;
      }
    }
    if (!givenToBrowser("canvas", e)) ev.preventDefault();
    opts.sink(e);
  };
  const onUp = (ev: KeyboardEvent): void => { if (!composing(ev)) opts.sink(keyOf("up", ev)); };
  win.addEventListener("keydown", onDown, true);
  win.addEventListener("keyup", onUp, true);
  return { dispose() { win.removeEventListener("keydown", onDown, true); win.removeEventListener("keyup", onUp, true); } };
}
