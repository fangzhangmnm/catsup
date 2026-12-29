// src/user-space/input-devices/dom.ts —— 输入抽象层接到网页上：画布的指针事件 → 谁是「工具指针」、谁是「相机手势」。工具指针交给中心化抽象层（input-abstraction/press.ts）分点和拖；笔先过笔的驱动（pen.ts，在 index.ts 的接线里）。
// 2026-11-30（Claude Opus 5.5，UX 表第 2 件）从 src/app/pointer-route.ts 搬来（那份是大刀第三十九刀从老的 src/app/gestures.ts 原样拷的）。这次改的：
//   · 笔的重按、抓东西的翻译（controller/grab-relay.ts）、抬笔宽限、「这支笔报不报压感」都拿掉了——新页面一直没接抓东西和宽限，重按底座又判了一遍；
//     现在重按、报不报压感只在 pen.ts，抬笔宽限只在 input-abstraction/press.ts。这里只递原样的按下 / 移动 / 抬起（带压力），不判。
//   · 每一下指针记进认设备的那一份（devices.ts；opts.devices）。
//   · 递给工具的那一下（ToolPointer）去掉了没人读的几栏（armable、press、lift、intent、travel）；RouteTarget 去掉了抓东西要问的两个口。
// 相机那一半（多指、掌触、幽灵指针、长按、右键）照旧，没改。滚轮 2026-12-02 改成交出去（RouteTarget.wheel），不在这里缩放。
// 2026-12-11（Claude Opus 5.5，输入模块施工单第 13 刀；user 12-11「摄像机：照滚轮的先例，驱动层不自己转相机；另立摄像机模块，不归输入管」）：
//   相机手势也改成交出去——这里只交「视角」音位（RouteTarget.look：怎么按的、按下那一刻的修饰键、挪了多少、捏、那一点、这一刻有没有工具指针按着），
//   转 / 平移 / 缩放由摄像机模块 src/user-space/camera/ 定；交不交给它由交互内核定。原来问交互内核的三个口（look 步行、walking、cameraLocked 画画的一笔）拿掉了：
//   新程序没有递，要的时候在交互内核里认领视角音位。下面老文件原文里「Shift+中/右=平移」「双指=平移+捏合缩放」这些是摄像机模块现在的翻法，不再是这里做的事。
// 2026-12-17（Claude Opus 5.5，屏外的输入；ai-docs/20261216-render-correctness-and-precision.md 第六节）：位置定义在整个平面上，这一层不知道屏的边界——落在屏外（壳、黑边）的按下、悬停、右键
//   一律照屏的坐标往上交（可以是负的、超出屏的宽高），算不算数归工具的底座（src/user-space/tools/base.ts「起手要有格」）。
// 下面从「// gestures.ts ——」起是老文件的原文（改过的地方各自标了）。
// gestures.ts —— 指针路由：mouse / pen / touch 谁是「工具指针」、谁是「相机手势」。
// created 2026-09-06 by Claude Fable 5.1（user：「iPad as first class citizen」）；同日按 WeebPaint input.ts 的坑重写多指 tap（user：「undo redo 的手势，这个参考 weebpaint 的坑」）
//
// 口径（抄 WeebPaint pointer-route.ts 的教义，改成 3D 相机版）：
//   mouse：左键=工具；中/右键拖=环绕，Shift+中/右=平移；滚轮=朝光标缩放。
//   pen  ：永远=工具（Apple Pencil 悬停=吸附预告）。见过 pen 的设备，手指永久降级为相机（手掌≡单指 touch，物理不可分）。
//   touch：单指=环绕；双指=平移+捏合缩放；双指轻点=撤销、三指轻点=重做（Procreate 方言，WeebPaint 同款）。
//          「手指画」开关打开且没见过 pen → 单指=工具，第二指落下即取消工具手势转相机。
//   画到一半转视角（B23，2026-10-24 user「能不能一根线或者别的操作画到一半的时候调整视角」）：
//     · 笔也能「点两下」（main armable）：点一下定首点、抬笔、手指转视角、再点落定（SU iPad 同款）；单指轻点 / Esc 取消
//     · 笔按住拖的中途：双指 = 环绕 + 捏合缩放（单指仍当手掌）；平时双指 = 平移 + 缩放不变
//     · 相机一动就按工具指针最后的屏幕位置重算预览（retrack），不用动笔
//
// 多指 tap 的四个坑（WeebPaint input.ts 血泪，逐条照抄）：
//   ① tap 时长从**最早**参与触点落下算（掌根久搁 = 慢 tap = 超限剔除；从第二指到来算会漏掉）。
//   ② 位移门按**每根手指**离各自起点算（16px），不是质心——捏一下再松开不是 tap。
//   ③ 掌触门：笔尖活动（落/移/抬）后 600ms 内的多指 tap 一律视作手掌闪灭，吞掉不撤销；只挡 tap，pinch/pan 不动。
//   ④ 幽灵指针：iOS 偶尔丢 pointerup → 卡在 map 里把单指误判成双指。pen 落下 = 权威信号，清空全部 touch；
//      任何 down 前清掉 8s 没动静的 touch。
// Editor 只吃工具指针（pointerDown/Move/Up/Leave）；相机改动直接打 editor.cam 再 draw。

import type { ScreenPlacement } from "../../systems/pointer-frame/index.ts";
import { LongPressTimer, type LongPressCount } from "./long-press.ts";
import { FINGER_DOUBLE_TAP_MS, FINGER_DOUBLE_TAP_PX, LONG_PRESS_MS, GESTURE_TAP_MAX_MS, GESTURE_TAP_MAX_MOVE, PALM_DRAG_GUARD_MS, PALM_PEN_GUARD_MS, STALE_TOUCH_MS, SINGLE_TAP_MS, UNLOCK_PX, WHEEL_LINE_PX } from "../../controller/feel.ts";   // 时间 / 距离的数值住手感表（2026-10-28）
import { hypot } from "../../utilities/exact-math/index.ts";
import type { Devices } from "./devices.ts";
import type { Device } from "./device-model.ts";
import type { PointerIntegers } from "./pointer-integers.ts";
/** 递给工具的一下指针（老 src/editor/editor.ts ToolPointer 的字段，原样；start 只剩 pointer / keyboard 两个值）。 */
export interface ToolPointer {
  x: number; y: number;
  clientX: number; clientY: number;
  pointerType: string;
  shiftKey: boolean;
  copy?: boolean;
  altKey?: boolean;
  /** Ctrl（或 Mac 的 Cmd）自己按着没有：copy 把 Ctrl 和 Alt 并成一位，按着 Alt 时分不出 Ctrl（选成环的 Ctrl+Alt = 边圈要分；2026-11-28 Claude Opus 5.5）。 */
  ctrlKey?: boolean;
  at?: number; pressure?: number;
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
  vp(): { w: number; h: number };
  /** 滚了一下滚轮（2026-12-02，Claude Opus 5.5）：dyPx = 往下滚为正、折成 CSS px（按行、按页报的在这里折好）；x / y = 画布本地。
   *  滚轮做什么（缩放、手势里改几刀）不归这里：原来这里直接缩放，现在交出去由收的那一方定。 */
  wheel(w: WheelPointer): void;
}
/** 滚轮的一下（原样，只把单位折成 CSS px）。 */
export interface WheelPointer { readonly dyPx: number; readonly x: number; readonly y: number; readonly shiftKey: boolean; readonly ctrlKey: boolean; readonly altKey: boolean }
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
  readonly shiftKey: boolean; readonly ctrlKey: boolean; readonly altKey: boolean;
  readonly dx: number; readonly dy: number;
  readonly pinch: number | null;
  readonly x: number; readonly y: number;
  readonly toolHeld: boolean;
}

/**
 * 一下指针按下，不管落在哪（输入模块施工单第 17 刀，2026-12-11）：落在视口（画布）上没有、落点（这一下的 composedPath，原样，不透明：只有登记了地盘的那一方看得懂）。
 * 收的那一方答 true = 吃掉：这里当场停住这一下（不传给画布、不起工具指针、不转视角）。用来「菜单开着时按在外面只关菜单」，关不关、吃不吃不归这里。
 */
export interface AnyPress {
  readonly onViewport: boolean; readonly where: unknown;
  /** 哪种设备、哪颗键（PointerEvent.button：0 左、1 中、2 右；笔和手指按下是 0）、按下那一刻的修饰键（Ctrl 和 ⌘ 分开）。第 18 刀加：显示按键照这几样写。 */
  readonly device: Device; readonly button: number;
  readonly mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean; readonly meta: boolean };
}

/** look = 视角手势（原来分 orbit / pan 两种，2026-12-11 施工单第 13 刀并成一种：转还是平移归摄像机模块）。 */
type Role = "tool" | "look" | "hold" | "multi";
interface Tracked { type: string; role: Role; button: number; mods: { shift: boolean; ctrl: boolean; alt: boolean }; x: number; y: number; downX: number; downY: number; downAt: number; lastAt: number; }
interface GestureTap { firstDownTime: number; isTap: boolean; maxCount: number; start: Map<number, { x: number; y: number }>; }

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
  heldKeys?(): { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean };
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
   * 指针在哪（键盘照它归谁；输入模块施工单第 22、27 刀）：where = 这一下的 composedPath，不透明；null = 没有指针（最近一下是手指）= 归主视口。
   * 鼠标、近屏的笔每挪一下、每按一下都报；触控板的光标自己消失（妙控键盘）= 没有事件 = 留在最后停的那一块。手势开着时不报：键盘跟着手势走。
   */
  onKeyboardPlace?(where: unknown): void;
}


export function attachGestures(canvas: HTMLCanvasElement, editor: RouteTarget, opts: GestureOpts): { dispose(): void; penEverSeen(): boolean; lastPointer(): ToolPointer | null;
  /** 笔的驱动判到一下重按（画布本地坐标；这支笔报压感）：长按从这里起算（第 24 刀）。 */
  penHard(at: { readonly x: number; readonly y: number }): void } {
  const pointers = new Map<number, Tracked>();
  let penEverSeen = false;
  let lastPenActivity = -Infinity;
  /** locked = 笔按住拖的中途凑成的双指：先当手掌，质心 / 指距累计动过 UNLOCK_PX 才解锁成相机（user 2026-10-24「要不要大动作解锁」）。 */
  let multi: { cx: number; cy: number; d: number; locked: boolean; travel: number } | null = null;
  let tap: GestureTap | null = null;
  /** 上一次单指轻点（双击进出组件层级用）。 */
  let lastFingerTap: { at: number; x: number; y: number } | null = null;

  const NO_KEYS = { shift: false, ctrl: false, alt: false } as const;
  const held = (): { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean } => opts.heldKeys?.() ?? NO_KEYS;
  const local = (ev: { readonly clientX: number; readonly clientY: number }): { x: number; y: number } => {
    const r = canvas.getBoundingClientRect();
    return opts.screen.toScreen(ev.clientX - r.left, ev.clientY - r.top);
  };
  const tp = (ev: PointerEvent): ToolPointer => {
    const s = local(ev), L = held();   // 屏幕上按着的修饰键 = 实体键盘上按着
    opts.devices?.notePointer(ev.pointerType === "pen" ? "pen" : ev.pointerType === "touch" ? "touch" : "mouse");
    return { x: s.x, y: s.y, clientX: ev.clientX, clientY: ev.clientY, pointerType: ev.pointerType, shiftKey: ev.shiftKey || L.shift, copy: ev.ctrlKey || ev.altKey || ev.metaKey || L.ctrl || L.alt, altKey: ev.altKey || L.alt, ctrlKey: ev.ctrlKey || ev.metaKey || L.ctrl, at: ev.timeStamp, pressure: ev.pressure };   // at = 事件自己的时间：抬笔结算按它算停了多久（不按处理时刻：帧慢不算人停）；pressure = 压感（画画的一笔要）
  };
  const touches = (): [number, Tracked][] => [...pointers.entries()].filter(([, p]) => p.type === "touch");
  const toolPointerActive = (): boolean => [...pointers.values()].some((p) => p.role === "tool");
  /** 工具指针（或悬停）最后一次的屏幕位置：相机动了之后拿它重算预览（B23）。 */
  let lastTool: ToolPointer | null = null;
  const retrack = (): void => { if (lastTool && (toolPointerActive() || editor.gestureInProgress())) editor.pointerMove(lastTool); };

  function purgeTouches(all: boolean): void {
    const now = performance.now();
    for (const [id, p] of touches()) {
      if (all || now - p.lastAt > STALE_TOUCH_MS) pointers.delete(id);
    }
    if (touches().length < 2) multi = null;
    if (touches().length === 0) tap = null;
  }

  /** ≥2 指落定：重锚质心/指距；tap 记录只在首次建立（最早触点时刻、各指起点、峰值指数）。 */
  function beginMulti(): void {
    const ts = touches();
    if (ts.length < 2) return;
    const [[, a], [, b]] = ts;
    multi = { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: hypot(a.x - b.x, a.y - b.y), locked: toolPointerActive(), travel: 0 };
    if (!tap) tap = { firstDownTime: Math.min(...ts.map(([, t]) => t.downAt)), isTap: true, maxCount: 0, start: new Map() };
    tap.maxCount = Math.max(tap.maxCount, ts.length);
    for (const [id, t] of ts) { if (!tap.start.has(id)) tap.start.set(id, { x: t.downX, y: t.downY }); t.role = "multi"; }
  }

  // 右键 / 长按 → 右键（交一次，意思不归这里）
  //   菜单事件什么时候来看系统：Windows 是松手之后，Linux（实测）和 macOS（没测）是按下的时候，那时还不知道是不是拖。
  //   右键还按着就来的先记在 menuAt，松手时没拖过才交（首发工单第 4 刀，2026-12-28 Claude Code）。
  let rightDown: { x: number; y: number; moved: boolean; menuAt: { clientX: number; clientY: number } | null } | null = null;
  // 长按 → 右键（输入模块施工单第 24 刀，2026-12-11）：计时在 ./long-press.ts（笔要先重按、手指按下就算、不分工具、手势开着不起算）。
  //   到点：这一下余下的都归它（角色变 hold）；工具指针上起的那一下作废（选择工具的框选起手作废，选区保留）。
  const longPress = new LongPressTimer({
    ms: LONG_PRESS_MS, slop: GESTURE_TAP_MAX_MOVE,
    timer: { set: (ms, fn) => window.setTimeout(fn, ms), clear: (h) => clearTimeout(h as number) },
    gestureInProgress: () => editor.gestureInProgress(),
    fire: (id, at) => {
      const cur = pointers.get(id);
      if (!cur || !opts.onRightClick) return;
      if (cur.role === "tool") editor.abortGesture();
      cur.role = "hold";
      opts.onRightClick(at.x, at.y, at.cx, at.cy);
    },
    ...(opts.onLongPress ? { onCount: opts.onLongPress } : {}),
  });
  const clearLongPress = (): void => longPress.clear();
  const armLongPress = (ev: PointerEvent, t: Tracked): void => {
    const device = ev.pointerType === "pen" || ev.pointerType === "touch" ? ev.pointerType : "mouse";
    const eligible = !!opts.onRightClick && (t.role === "tool" || (ev.pointerType === "touch" && t.role === "look" && touches().length === 1));
    longPress.down(ev.pointerId, device, { x: t.x, y: t.y, cx: ev.clientX, cy: ev.clientY }, eligible);
  };

  function onDown(ev: PointerEvent): void {
    if (opts.admits && !opts.admits(ev.pointerType === "touch" ? "touch" : "pointer")) return;
    // 被套在别人页面里（itch 的框）时，鼠标按下被这里 preventDefault，浏览器不会自己把键盘焦点交给这一页，快捷键全落在外页上：按在画布上 = 这一页要键盘。
    // 上岸表第 136 件（2026-12-02 Claude Fable 5.2；scripts/itch-fixture.mjs 查出来的）。不被套着的页面本来就有焦点，这一句不做事。
    if (!document.hasFocus()) window.focus();
    const s = local(ev);
    try { canvas.setPointerCapture(ev.pointerId); } catch { /* 合成事件/已释放的指针会抛 InvalidState，不许把 down 整个打断 */ }
    const now = performance.now();
    purgeTouches(ev.pointerType === "pen");   // ④ 幽灵清理：pen 落下清全部 touch；否则只清 stale
    const base: Tracked = { type: ev.pointerType, role: "hold", button: ev.pointerType === "mouse" ? ev.button : -1, mods: (() => { const L = held(); return { shift: ev.shiftKey || L.shift, ctrl: ev.ctrlKey || ev.metaKey || L.ctrl, alt: ev.altKey || L.alt }; })(), x: s.x, y: s.y, downX: s.x, downY: s.y, downAt: now, lastAt: now };
    if (ev.pointerType === "mouse") {
      if (ev.button === 0) base.role = toolPointerActive() ? "hold" : "tool";
      else base.role = "look";   // 转还是平移（原来 Shift = 平移）归摄像机模块，按下那一刻的修饰键记在 mods
      ev.preventDefault();
    } else if (ev.pointerType === "pen") {
      penEverSeen = true;
      lastPenActivity = now;
      base.role = toolPointerActive() ? "hold" : "tool";
    } else {
      // touch：见过 pen 的设备手指永远=相机；笔在屏上、或者笔刚活动过（PALM_DRAG_GUARD_MS 内）时落下的触点先当手掌（hold，仍可凑多指手势）
      // 2026-12-11（Claude Opus 5.5；user：「框选好之后第一下手指没法转动摄像机」）：原来按「笔尖活动后 600ms 内」判手掌，
      //   笔抬起后马上落下的手指整个这一下都转不了相机，改成只看笔在不在屏上。同日（施工单第 9 刀第 3 项，user「恢复那个防触的时间，但是改短一点」）
      //   时间门恢复、改短成单独的一个数（150 ms）；轻点的掌触门 ③（下面 onUp 两处）照旧按 PALM_PEN_GUARD_MS。
      if ([...pointers.values()].some((p) => p.type === "pen") || now - lastPenActivity < PALM_DRAG_GUARD_MS) base.role = "hold";
      else if (!penEverSeen && opts.fingerDraws() && touches().length === 0 && !toolPointerActive()) base.role = "tool";
      else base.role = "look";
    }
    pointers.set(ev.pointerId, base);
    if (ev.pointerType === "mouse" && ev.button === 2) rightDown = { x: s.x, y: s.y, moved: false, menuAt: null };
    armLongPress(ev, base);
    if (ev.pointerType === "touch") {
      const ts = touches();
      if (ts.length >= 2) {
        clearLongPress();
        // 第二指落下：工具手势让位给相机（手指画模式下画到一半也取消——SU iPad 同款）
        for (const [, t] of ts) if (t.role === "tool") editor.cancel();
        beginMulti();
        return;
      }
    }
    if (base.role === "tool") {
      if (opts.toolBlocked?.()) { base.role = "hold"; return; }   // 充能中落笔 = 无事发生（既不画也不转相机）
      lastTool = tp(ev);
      editor.pointerDown(lastTool);   // 笔的轻重、点和拖由 pen.ts 和 input-abstraction/press.ts 判
    }
  }

  function onMove(ev: PointerEvent): void {
    { const q = local(ev); longPress.move(ev.pointerId, q.x, q.y); }
    const t = pointers.get(ev.pointerId);
    const s = local(ev);
    if (opts.admits && !opts.admits("pointer")) return;   // 超然的面开着：按着的那一下停在原地，等抬起（第 27 刀）
    if (!t) {
      // 悬停（mouse / Pencil hover）：吸附预告
      if (ev.pointerType !== "touch" && !toolPointerActive()) { if (opts.toolBlocked?.()) editor.pointerLeave(); else { lastTool = tp(ev); editor.pointerMove(lastTool); } }
      return;
    }
    const dx = s.x - t.x, dy = s.y - t.y;
    t.x = s.x; t.y = s.y; t.lastAt = performance.now();
    if (ev.pointerType === "pen") lastPenActivity = t.lastAt;
    switch (t.role) {
      case "tool": lastTool = tp(ev); editor.pointerMove(lastTool); return;
      case "look":
        editor.look({ how: t.type === "mouse" ? "mouse" : "finger", button: t.button, shiftKey: t.mods.shift, ctrlKey: t.mods.ctrl, altKey: t.mods.alt, dx, dy, pinch: null, x: s.x, y: s.y, toolHeld: toolPointerActive() });
        retrack(); editor.draw(); return;
      case "multi": {
        // ② 位移门：每根手指离自己的起点
        if (tap?.isTap) {
          for (const [id, p] of touches()) {
            const st = tap.start.get(id);
            if (st && hypot(p.x - st.x, p.y - st.y) > GESTURE_TAP_MAX_MOVE) { tap.isTap = false; break; }
          }
        }
        const ts = touches().filter(([, p]) => p.role === "multi");
        if (ts.length < 2 || !multi) return;
        const [[, a], [, b]] = ts;
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, d = hypot(a.x - b.x, a.y - b.y);
        if (multi.locked) {   // 大动作解锁：没动够 UNLOCK_PX 之前当手掌，不碰相机；解锁时从当前位置起算，不把积累的位移一下子甩出去
          multi.travel += hypot(cx - multi.cx, cy - multi.cy) + Math.abs(d - multi.d);
          multi.cx = cx; multi.cy = cy; multi.d = d;
          if (multi.travel < UNLOCK_PX) return;
          multi.locked = false;
          return;
        }
        // 笔按住拖的中途（工具指针活着）双指转、平时平移，捏 = 缩放：归摄像机模块（toolHeld、pinch 原样交出去）
        editor.look({ how: "twoFingers", button: -1, shiftKey: t.mods.shift, ctrlKey: t.mods.ctrl, altKey: t.mods.alt, dx: cx - multi.cx, dy: cy - multi.cy, pinch: d > 1 && multi.d > 1 ? multi.d / d : null, x: cx, y: cy, toolHeld: toolPointerActive() });
        multi.cx = cx; multi.cy = cy; multi.d = d;
        retrack();
        editor.draw();
        return;
      }
      case "hold": return;
    }
  }

  function onUp(ev: PointerEvent, cancelled: boolean): void {
    const t = pointers.get(ev.pointerId);
    longPress.up(ev.pointerId);
    if (!t) return;
    pointers.delete(ev.pointerId);
    if (t.type === "mouse" && t.button === 2 && rightDown) {
      rightDown.moved = hypot(t.x - rightDown.x, t.y - rightDown.y) > GESTURE_TAP_MAX_MOVE;
      const { menuAt, moved } = rightDown;
      if (menuAt) { rightDown = null; if (!moved && !cancelled) rightClick(menuAt); }   // 菜单事件已经来过，不会再来
    }
    const now = performance.now();
    if (ev.pointerType === "pen") lastPenActivity = now;   // ③ 掌触门从抬笔起算
    if (t.role === "tool") {
      if (cancelled) { editor.cancel(); return; }
      editor.pointerUp(tp(ev));   // 抬笔宽限由 input-abstraction/press.ts 管
      return;
    }
    if (ev.pointerType !== "touch") return;
    const rest = touches();
    if (rest.length === 0) {
      if (tap) {
        // 所有触点都松手 → 判定双指/三指 tap：①从最早触点算时长 ③笔尖时近性门
        const elapsed = now - tap.firstDownTime;
        const palmGuard = now - lastPenActivity < PALM_PEN_GUARD_MS;
        if (!cancelled && tap.isTap && elapsed < GESTURE_TAP_MAX_MS && !palmGuard) {
          if (tap.maxCount === 2) opts.onUndo();
          else if (tap.maxCount === 3 || (tap.maxCount >= 4 && !opts.onFourTap)) opts.onRedo();
          else if (tap.maxCount >= 4) opts.onFourTap!();
        }
        tap = null;
        multi = null;
        return;
      }
      // 单指轻点（从未凑成多指、没动、不在掌触门内）：当作「取消/收笔」——iPad 上 Esc 的替身；
      // 同一处很快点第二下 = 双击：点在子组件 / 组上进去、点在空处退一层（user 10-28 夜「手指双击能不能也能进出hierarchy」；鼠标双击同语义）
      if (t.role === "look" && !cancelled && now - t.downAt < SINGLE_TAP_MS && hypot(t.x - t.downX, t.y - t.downY) < GESTURE_TAP_MAX_MOVE && now - lastPenActivity >= PALM_PEN_GUARD_MS) {
        const prev = lastFingerTap;
        if (prev && now - prev.at < FINGER_DOUBLE_TAP_MS && hypot(t.x - prev.x, t.y - prev.y) < FINGER_DOUBLE_TAP_PX) { lastFingerTap = null; editor.hierarchyTapAt(t.x, t.y); }
        else { lastFingerTap = { at: now, x: t.x, y: t.y }; if (!editor.fingerTap(t.x, t.y)) editor.cancel(); }   // 当前工具认手指轻点（步行放人）就交给它，不认 = 取消
      }
      return;
    }
    if (t.role === "multi") {
      if (rest.length >= 2) beginMulti();          // 三指抬一指：重锚，tap 记录保留（峰值指数不变）
      else { rest[0][1].role = "hold"; multi = null; }   // 剩最后一指：不接管为环绕（防抬手瞬间视角跳）
    }
  }

  /** 手势开着时，滚轮在界面元素上面也归手势（第 28 刀：滚轮照指针下面是谁，手势开着归手势）；平时界面上的滚轮归那个元素自己（滚列表）。 */
  const onWindowWheel = (ev: WheelEvent): void => {
    if (ev.target === canvas || !editor.gestureInProgress()) return;
    ev.stopPropagation(); onWheel(ev);
  };
  const onWheel = (ev: WheelEvent): void => {
    ev.preventDefault();
    if (opts.admits && !opts.admits("wheel")) return;
    const at = local(ev);
    // 2026-12-02（Claude Opus 5.5）：原来在这里直接缩放（滚一下 × 1.1）；改成交出去，缩放还是手势里的几刀由收的那一方定（缩放的倍数搬进手感表 WHEEL_ZOOM_STEP）
    const dyPx = ev.deltaMode === 1 ? ev.deltaY * WHEEL_LINE_PX : ev.deltaMode === 2 ? ev.deltaY * editor.vp().h : ev.deltaY;
    editor.wheel({ dyPx, x: at.x, y: at.y, shiftKey: ev.shiftKey || held().shift, ctrlKey: ev.ctrlKey || ev.metaKey || held().ctrl, altKey: ev.altKey || held().alt });
    retrack();
    editor.draw();
  };
  const onLeave = (): void => { if (!toolPointerActive()) editor.pointerLeave(); };
  const onCtx = (e: Event): void => {
    e.preventDefault();
    const me = e as MouseEvent;
    // 右键拖成了视角就不交；触屏的右键只认自家的长按计时器（系统 contextmenu 事件在 iOS 上不来，安卓上和计时器各来一次）
    if (rightDown && [...pointers.values()].some((p) => p.type === "mouse" && p.button === 2)) { rightDown.menuAt = { clientX: me.clientX, clientY: me.clientY }; return; }
    if (rightDown?.moved) { rightDown = null; return; }
    rightDown = null;
    if ((me as PointerEvent).pointerType === "touch") return;
    // 施工单第 16 刀（2026-12-11）：右键只交这一次，不再先问手势开着没有。手势里问工具（原地留下、取消）、手势外弹菜单，归交互内核分
    //   （以前这里先问 editor.rightClickInGesture()，手势里经工具指针的通道交 secondary，手势外才交 onContext）。
    rightClick(me);
  };
  function rightClick(me: { readonly clientX: number; readonly clientY: number }): void {
    if (!opts.onRightClick || (opts.admits && !opts.admits("pointer"))) return;
    const at = local(me);
    opts.onRightClick(at.x, at.y, me.clientX, me.clientY);
  }
  const up = (ev: PointerEvent): void => onUp(ev, false);
  const cancel = (ev: PointerEvent): void => onUp(ev, true);

  // 2026-11-30（Claude Opus 5.5；user 11-30「ctrl B啊S啊鼠标的手势很奇怪……很多时候鼠标移动了没反应」）：鼠标 / 笔在整个窗口上的最后位置（画布本地坐标）。
  //   · 键盘起手（S、Ctrl+B……）在这一点起手：原来用的是光标最后一次在画布上的位置，光标去过工具条、面板再按键，起点就对不上。
  //   · 键盘起手之后不按键挪光标（手势开着、没有按着的工具指针）：光标在画布上面盖着的工具条、提示行、面板上也照样递给手势（Blender 同样，整个窗口都算）。
  //     在画布上的那一下由画布自己的 onMove 递，这里不重复。
  let lastSeen: ToolPointer | null = null;
  const deviceOf = (ev: PointerEvent): Device => (ev.pointerType === "pen" || ev.pointerType === "touch" ? ev.pointerType : "mouse");
  const onWindowMove = (ev: PointerEvent): void => {
    opts.integers?.note(deviceOf(ev), ev.clientX, ev.clientY);
    if (ev.pointerType === "touch") return;
    if (!editor.gestureInProgress()) opts.onKeyboardPlace?.(ev.composedPath());   // 有悬停的：键盘归指针底下那一块（第 22 刀）
    if (opts.admits && !opts.admits("pointer")) return;
    lastSeen = tp(ev);
    opts.onCursor?.(lastSeen);
    if (ev.target === canvas || pointers.size > 0 || !editor.gestureInProgress() || opts.toolBlocked?.()) return;
    lastTool = lastSeen;
    editor.pointerMove(lastSeen);
  };
  // 每一下按下先报上去（施工单第 17 刀）：document 的捕获阶段，在画布自己的 onDown 之前；吃掉 = 停住，画布收不到。
  //   超然的面开着时这一下照报，交不交给交互内核归抽象层（index.ts 的 onAnyPress）。
  const doc = canvas.ownerDocument;
  const onAnyDown = (ev: PointerEvent): void => {
    opts.integers?.note(deviceOf(ev), ev.clientX, ev.clientY);
    if (!editor.gestureInProgress()) opts.onKeyboardPlace?.(ev.pointerType === "touch" ? null : ev.composedPath());   // 手指按了一下 = 没有指针，键盘归主视口（第 27 刀）
    if (!opts.onAnyPress) return;
    const device = deviceOf(ev);
    const L = held(), mods = { shift: ev.shiftKey || L.shift, ctrl: ev.ctrlKey || L.ctrl, alt: ev.altKey || L.alt, meta: ev.metaKey };
    if (opts.onAnyPress({ onViewport: ev.target === canvas, where: ev.composedPath(), device, button: ev.button, mods })) { ev.stopPropagation(); ev.preventDefault(); }
  };
  doc.addEventListener("pointerdown", onAnyDown, true);
  window.addEventListener("pointermove", onWindowMove);
  window.addEventListener("wheel", onWindowWheel, { capture: true, passive: false });
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", cancel);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", onCtx);
  return {
    penHard: (at) => {   // 笔的驱动判到重按（第 24 刀）：按着的那支笔从这一点起算长按
      const r = canvas.getBoundingClientRect();
      const c = opts.screen.toCanvas(at.x, at.y);
      longPress.hard({ x: at.x, y: at.y, cx: r.left + c.x, cy: r.top + c.y });
    },
    penEverSeen: () => penEverSeen,
    lastPointer: () => lastSeen,
    dispose() {
      longPress.clear();
      doc.removeEventListener("pointerdown", onAnyDown, true);
      window.removeEventListener("pointermove", onWindowMove);
      window.removeEventListener("wheel", onWindowWheel, true);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", cancel);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onCtx);
    },
  };
}
