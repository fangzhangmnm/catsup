// src/user-space/input-devices/keyboard-input-router.ts —— 键盘输入路由（KeyboardInputRouter；名字 user 2026-12-02 定）：输入抽象层的键盘那一半，整页只在这一处听键盘（UX 表第 36 件）。
// 2026-12-02（UX 表第 42 件返工，Claude Opus 5.5；user「把「路由」做实。 可以」）：原来 keyboard.ts 管去向、owner.ts 管「归谁」，合成这一个：
//   这一下键先分到哪一路（组字 / 能打字的控件 / 面 / 画布），再定给不给浏览器、交不交给交互内核。「能打字的控件」和右键那一半共用 text-control.ts。
// created 2026-12-02 by Claude Fable 5.2。user 12-02：「拦截的技术是每个element都要手动挂吗，有没有统一的拦法，不然的话加新东西总会漏出来吧」
//   「我建议是白名单制度，只有我们确定要放回的再放回」「先这几个。加收藏应该意义不大，可以留着给快捷键用」。
// 一个 window 上捕获阶段的监听，排在页面里所有元素前面。这里管设备这一侧的两件事：
//   ① 这一下先落进哪一种情形（从外往里；2026-12-17 输入模块施工单第 28 刀重排，先后 = golden《输入模块的定义》第八节）：
//        输入法正在组字          一下都不碰
//        容器的键                全屏、刷新、开发者工具（returnedToBrowser 那张白名单）：一律放给浏览器，不再往里交
//        超然的面开着            到它为止：Esc 给最上面肯接的那个面，地盘外面的键吞掉，地盘里面的归它自己的控件
//        焦点在能打字的控件上 / 菜单开着   先问 sink 要不要（文档的键；菜单开着时别的快捷键也要），不要的归控件、菜单自己
//        别的                    交给 sink（它再分给指着的浮窗还是主视口）
//   ② 给不给浏览器（叫不叫 preventDefault）：
//        打字的控件、面、菜单    默认给（打字、方向键、回车点钮都是浏览器的默认行为）；只拦 ALWAYS_BLOCKED 那张表和 sink 要走的
//        别的                    默认不给。所以新加一个快捷键、新加一个元素都漏不出去。sink 说要浏览器接着给事件的那一下（粘贴）放行
// 这里不认识键表、工具、交互内核；交互内核不认识 preventDefault。
// 程序造的键盘事件浏览器不认（打不出字、不触发快捷键），所以没有「拦下来过一会儿再放」：给不给浏览器在这一下里当场定。
// 拦不住的：普通标签页里的 Ctrl+W / Ctrl+T / Ctrl+N / Ctrl+Tab 和系统的键，网页收不到。
import type { Devices } from "./devices.ts";
import { isTextControl } from "./text-control.ts";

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
  readonly t: number;
}
/** 输入闸里键盘要问的几个口（input-abstraction/input-gate.ts 的 InputGate 满足；设备层不认识抽象层，装配时递进来）。 */
export interface KeyGate {
  faceUp(): boolean;
  readonly menus: { up(): boolean };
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
/** 容器的键 = 放回浏览器的白名单（user 2026-12-02 定；12-17「比文件还大」）：刷新（F5、Ctrl+Shift+R）、开发者工具（F12）、全屏（F11）。加一个 = 先报 user。
 *  不许和键表（src/controller/keymap.ts）撞，守卫 test/keyboard-whitelist-vs-keymap.test.ts。Ctrl+R 是环切，v0.19.168 误放过一次、刷掉了页面，
 *  user 12-02 晚：「只是把冲突的给拿掉吧」。 */
export function returnedToBrowser(e: Chordish): boolean {
  if (e.key === "F5" || e.key === "F11" || e.key === "F12") return true;
  return e.mods.ctrl && e.mods.shift && !e.mods.alt && e.key.toLowerCase() === "r";
}

/** 键盘输入路由装上之后交回的：拆掉。 */
export interface KeyboardInputRouter { dispose(): void }
/**
 * 接到网页上。要在开机时最早装：window 上的捕获监听按注册的先后跑，这一个要排第一。
 * gate = 输入闸；不递 = 没有面、没有菜单。sink = 收键的那一方（中心化抽象层）；抬起的键一律交，要不要由它定。
 */
export function attachKeyboardInputRouter(win: Window, opts: { readonly gate?: KeyGate; readonly devices?: Devices; readonly sink: KeySink }): KeyboardInputRouter {
  const gate = opts.gate, sink = opts.sink;
  const keyOf = (kind: "down" | "up", ev: KeyboardEvent): KeyEvent => ({ kind, key: ev.key, code: ev.code, mods: { shift: ev.shiftKey, ctrl: ev.ctrlKey || ev.metaKey, alt: ev.altKey }, meta: ev.metaKey, repeat: ev.repeat, t: ev.timeStamp });
  const composing = (ev: KeyboardEvent): boolean => ev.isComposing || ev.keyCode === 229;
  const swallow = (ev: Event): void => { ev.stopImmediatePropagation(); ev.preventDefault(); };
  /** 面、菜单的地盘外面的键：吞掉（Tab 挪焦点照放）。交回吞了没有。 */
  const swallowOutside = (ev: KeyboardEvent): boolean => {
    const target = ev.target as { closest?: (sel: string) => unknown } | null;
    if (!gate?.blocks("key", (root) => !!target?.closest?.(root as string), ev.composedPath())) return false;
    if (ev.key !== "Tab") swallow(ev);
    return true;
  };
  const onDown = (ev: KeyboardEvent): void => {
    opts.devices?.noteKey(ev);   // 认设备：按过实体键盘（输入框里打的、输入法组字的不算，devices.ts 判）
    if (composing(ev)) return;
    const e = keyOf("down", ev);
    if (returnedToBrowser(e)) return;
    const text = isTextControl(win.document.activeElement);
    if (gate?.faceUp()) {
      // 面自己的打字的框收得到 Esc（它自己关面，顺带收拾框里的字）；别的情形 Esc 给最上面肯接的那个面，不往下传
      const ownText = text && !gate.blocks("key", (root) => !!win.document.activeElement?.closest(root as string));
      if (ev.key === "Escape" && !ownText && gate.escape() !== "none") { swallow(ev); return; }
      if (!swallowOutside(ev) && alwaysBlocked(e)) ev.preventDefault();   // 面底下的框留着焦点也收不到字
      return;
    }
    if (text) {
      if (sink.down(e, "text") !== "passed") swallow(ev);
      else if (alwaysBlocked(e)) ev.preventDefault();
      return;
    }
    if (gate?.menus.up()) {
      if (ev.key === "Escape" && gate.escape() !== "none") { swallow(ev); return; }   // Esc 只收最上面那层菜单，不往下传
      if (sink.down(e, "menu") !== "passed") { swallow(ev); return; }
      if (!swallowOutside(ev) && alwaysBlocked(e)) ev.preventDefault();
      return;
    }
    const answer = sink.down(e, null);
    if (answer === "taken") swallow(ev); else if (answer !== "browser") ev.preventDefault();
  };
  const onUp = (ev: KeyboardEvent): void => { if (!composing(ev)) sink.up(keyOf("up", ev)); };
  win.addEventListener("keydown", onDown, true);
  win.addEventListener("keyup", onUp, true);
  return { dispose() { win.removeEventListener("keydown", onDown, true); win.removeEventListener("keyup", onUp, true); } };
}
