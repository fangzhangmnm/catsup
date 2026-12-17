// src/user-space/input-abstraction/index.ts —— 输入模块（UX 表第 2 件；created 2026-11-30 by Claude Opus 5.5；2026-12-11 分成两层，施工单 ai-docs/20261211-input-module-workorder.md）。
// 图 = golden《输入模块的定义》（ai-docs/golden/输入模块的定义.svg）：进来的是鼠标 / 笔 / 手指 / 键盘的事件，交出去的是音位
//   （悬停、点选、拖、松开、右键、键、取消、确定、视角、滚轮、多指轻点；名字和代码里的对应见 phonology.ts 头上）。
//   · src/user-space/input-devices/ —— 【输入模块的硬件驱动层】（名字照 gamedev，Unity Input System 的 device layer；user 12-11「我们用 device 和游戏对齐」）：
//       接线、归类（这一下触摸是工具指针、视角还是手掌、幽灵指针）、长按、笔的轻重和报不报压感、滚轮折格、键盘路由。
//       dom.ts（画布的指针）、pen.ts（笔的驱动）、wheel.ts、keyboard-input-router.ts、text-control.ts、context-menu.ts、devices.ts（这次打开见过哪些设备）。
//       device-model.ts —— 两层的分界：【输入设备模型】（设备、一下指针、笔的两样区别特征）。设备层不认识这个目录、不认识交互内核。
//   · 这个目录 —— 【输入模块的中心化抽象层】：只归类、不做事。press.ts（点和拖、连击、照音系挑笔的轻按算不算按下、抬笔宽限）、
//       phonology.ts（音系：交互内核这一刻答）；index.ts 是整个输入模块唯一的入口（上层引下层：这里引设备层，设备层不引这里）。
//   规矩（施工单第 11 刀，2026-12-11；user 12-11「等以后做好之后，可以就是定个规则，只能从这个 abstraction 里面取东西」）：
//     input-abstraction/、input-devices/ 以外的代码只从 input-abstraction/index.ts 取（设备层要给外面用的东西在下面转出）。守卫 test/input-module-entry-guard.test.ts。
//   交互范式是纯概念、不进机制（user 11-30、12-11）：这里不推、不交。交出去的每一下带这一下是哪种设备；按设备分的规则只住立场表 src/controller/stance.ts。
//   · 下面的 openToolChannel —— 一个工具指针的接线：笔的样本先过笔的驱动，再交给 press.ts；把分好的一个一个交给收的那一方、替它定抬笔宽限的闹钟。
//   · 下面的 attachInput —— 整个输入模块接到网页上的唯一入口：键盘、工具指针、视角手势、右键，全部交给一个收的那一方（InputReceiver；交互内核实现它）。
//     右键（施工单第 16 刀）：鼠标右键没拖成视角、笔或手指长按 = 交一次 rightClick，不分手势里外；不经工具指针的通道。
//     只看的口（施工单第 18 刀，2026-12-11）：attachInput 的 opts.watch（InputWatch）——交出去的每一下键、落在视口上没被吃掉的每一下按下各抄一份，不拿走、答不了什么。
//       用处 = 显示按键（src/app/ui/key-cast.ts）：它不再自己在 window、画布上听。
//     每一下按下（施工单第 17 刀）：页面上不管落在哪，先交一次 pressAnywhere（带落没落在视口上、落点）；收的那一方答吃掉 = 这一下到此为止。点外面关菜单只在交互内核里定。
//   屏幕上的修饰键（2026-12-11；user：工具栏上加一个钮，左手拇指按住 = Shift，「先按照shift而不是caps的逻辑做」；同晚改成切换：「把shift换成切换的」）：opts.onScreen（input-devices/on-screen-keys.ts）。
//     它是硬件驱动层的一种设备，在这里并进去：按下、松开各交一下键（和实体键盘的 Shift 同一个样子，收的那一方分不出是哪一种）；
//     按着的时候实体键盘的每一下键、每一下指针、视角、滚轮带的修饰键里那一位是真（指针那几样在 dom.ts 的 heldKeys 里并）。
//   视角（施工单第 13 刀，2026-12-11；user 12-11「照滚轮的先例，驱动层不自己转相机；另立摄像机模块，不归输入管」「只给摄像机用叫 LookX…现在只有摄像机用，叫 Look，中文沿用视角」）：
//     设备层归类出视角手势、交 LookPointer，这里原样转成 LookInput 交 receiver.look；转 / 平移 / 缩放归摄像机模块 src/user-space/camera/，交不交给它归交互内核。输入模块不认识相机。
// 数值（容差、连击窗口、宽限、重按的判法）住手感表 src/controller/feel.ts；哪把工具里笔的轻按是悬停由每把工具自己声明（ToolClass.phonology，交互内核照手上那把工具答音系；施工单第 14 刀）。这里不认识任何一把工具。
// 笔重按那一刻笔尖闪一圈：硬件驱动层的事（user 12-11「重按的闪烁应该是设备驱动层的事情」）——接线里笔的驱动交回的特征带 hardAt（这支笔报压感）就当场报（openToolChannel 的 onHard），
//   不问音系、不问工具，所以哪把工具里按重了都闪；attachInput 换成 client 坐标交 opts.onHardPress。圈是界面层画的（src/app/ui/press-pulse.ts，盖在画布上的网页元素，不进渲染、不跟画风像素化）。
// 没做的：虚拟鼠标（屏幕上的小控件，单键鼠标）、VR 手柄——来了都从 openToolChannel 的 feed 进来，device 用它们自己的词；VR 直接触碰要的抓住 / 抓拽 / 放开、球形 query（施工单第 7 刀）。
import type { PointerFrame, ScreenPlacement, Viewport } from "../../systems/pointer-frame/index.ts";
import { PressClassifier, type Classified } from "./press.ts";
import type { Phonology } from "./phonology.ts";
import { confirmCancelOf, type ConfirmCancelInput } from "./confirm-cancel.ts";
import type { Device, RawKind, DeviceSample } from "../input-devices/device-model.ts";
import { PenDriver } from "../input-devices/pen.ts";
import type { LongPressCount } from "../input-devices/long-press.ts";
import { attachGestures, type LookPointer, type RouteTarget, type ToolPointer } from "../input-devices/dom.ts";
import { WheelNotches } from "../input-devices/wheel.ts";
import { attachKeyboardInputRouter, type DeviceCapture, type KeyAnswer, type KeyEvent } from "../input-devices/keyboard-input-router.ts";
import { attachBrowserFocus } from "../input-devices/browser-focus.ts";
import { documentKeyOf, sharedKeyOf, type DocumentKey, type SharedKey } from "../../controller/key-names.ts";
import { heldBack, type CaptureKind } from "./capture-slips.ts";
import type { InputGate } from "./input-gate.ts";
import { keptByMenu } from "./menu-layers.ts";
import type { Devices } from "../input-devices/devices.ts";
import type { PointerIntegers } from "../input-devices/pointer-integers.ts";
import { attachContextMenu } from "../input-devices/context-menu.ts";
import { MODIFIER_KEY, type OnScreenKeys } from "../input-devices/on-screen-keys.ts";

// 输入设备模型（两层的分界）
export type { Device, EntryDevice, PenFeatures, RawKind, DeviceSample } from "../input-devices/device-model.ts";
// 硬件驱动层
export { PenDriver } from "../input-devices/pen.ts";
export { Devices, hasTouchScreen, isPhysicalKey, type DeviceState } from "../input-devices/devices.ts";
export { attachGestures, type AnyPress, type GestureOpts, type LookPointer, type RouteTarget, type ToolPointer, type WheelPointer } from "../input-devices/dom.ts";
export { PointerIntegers } from "../input-devices/pointer-integers.ts";
export { WheelNotches } from "../input-devices/wheel.ts";
export { LongPressTimer, type LongPressCount, type LongPressAt, type LongPressDeps } from "../input-devices/long-press.ts";
export { alwaysBlocked, attachKeyboardInputRouter, returnedToBrowser, type KeyboardInputRouter, type KeyEvent, type KeyGate } from "../input-devices/keyboard-input-router.ts";
export { isTextControl } from "../input-devices/text-control.ts";
export { OnScreenKeys, type OnScreenModifier, type OnScreenTap, type HeldModifiers } from "../input-devices/on-screen-keys.ts";
// 中心化抽象层
export { PressClassifier, type Classified, type InputKind, type Motion } from "./press.ts";
export { DEFAULT_PHONOLOGY, type Phonology } from "./phonology.ts";
export { inputGate, createInputGate, type BlockEntry, type BlockKeys, type FaceEntry, type InputGate, type Source, type WindowEntry, type WindowKeyAnswer } from "./input-gate.ts";
export { createMenuLayers, keptByMenu, type MenuEntry, type MenuLayers, type MenuTicket } from "./menu-layers.ts";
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
export function openToolChannel<S extends DeviceSample>(opts: {
  readonly phonology: () => Pick<Phonology, "penLight">;
  readonly sink: (e: Classified<S>) => void;
  /** 笔的驱动判到一下重按（这支笔报压感）：那一点（和样本同一个坐标系）。不问音系、不问工具。 */
  readonly onHard?: (at: { readonly x: number; readonly y: number }) => void;
  readonly timer?: { set(ms: number, fn: () => void): unknown; clear(h: unknown): void; now(): number };
}): ToolChannel<S> {
  const core = new PressClassifier<S>();
  const pen = new PenDriver();
  /** 笔的这一下在中心化抽象层那边结束了（真的抬起、宽限到点、取消、换了别的设备按下）= 笔的驱动丢掉这一下。 */
  const endPenStrokeIfOver = (): void => { if (core.contactDevice !== "pen") pen.end(); };
  const timer = opts.timer ?? { set: (ms: number, fn: () => void) => setTimeout(fn, ms), clear: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>), now: () => performance.now() };
  let alarm: unknown = null;
  const arm = (): void => {
    if (alarm !== null) { timer.clear(alarm); alarm = null; }
    const at = core.wakeAt;
    if (at === null) return;
    alarm = timer.set(Math.max(0, at - timer.now()), () => { alarm = null; const out = core.wake(Math.max(timer.now(), at)); endPenStrokeIfOver(); for (const e of out) opts.sink(e); arm(); });
  };
  return {
    feed(kind, s) {
      let features = null;
      if (s.device === "pen") {
        if (kind === "down") features = pen.down(s);
        else if (kind === "move") features = pen.move(s);
        else if (kind === "up") pen.up();
      }
      if (features?.hardAt && features.reportsPressure) opts.onHard?.(features.hardAt);
      const out = core.feed(kind, s, opts.phonology(), features);
      endPenStrokeIfOver();
      for (const e of out) opts.sink(e);
      arm();
    },
    get contact() { return core.contact; },
    close() { if (alarm !== null) timer.clear(alarm); alarm = null; },
  };
}

/** 某一刻的视角：相机和视口的快照，之后相机再动、屏再变都不改它。输入模块只转手，不看相机里面（视口的高换算点按容差用）。 */
export interface SampledView { readonly pf: PointerFrame; readonly vp: Viewport }
/**
 * 交出去的一下指针：屏上的位置、事件时间 ms、设备、压力 0..1、按着的修饰键、采到这一下那一刻的相机和视口（SampledView）。
 * 相机和视口在采到的那一刻就定了，之后谁也不再补、不再换（施工单第 31 刀，2026-12-17）：按下那一下可以隔一会儿才交出去（分出点还是拖之后），
 *   中间转了视角，它指着的仍然是按下时指着的地方。相机动了、指针没动 = 新采的一下。
 */
export interface InputSample extends SampledView {
  readonly x: number; readonly y: number; readonly t: number;
  readonly device: Device; readonly pressure: number;
  readonly mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean };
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
  readonly mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean };
  readonly dxPx: number; readonly dyPx: number;
  readonly pinch: number | null;
  readonly x: number; readonly y: number;
  readonly toolHeld: boolean;
}
/** 交给交互内核的一下键：认得出是统一的键（全选、删除、拷贝、粘贴、改名、搜索；第 28 刀）的带上名字，查键表照名字。 */
export interface KeyInput extends KeyEvent { readonly name?: SharedKey }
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
export interface PressAnywhereInput { readonly onViewport: boolean; readonly where: unknown }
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
  readonly device: Device; readonly button: number;
  readonly mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean; readonly meta: boolean };
}
/** attachInput 交回的：拆掉。「键盘归谁」问输入闸（input-gate.ts 的 keyboardWindow）。 */
export interface InputAttachment { dispose(): void }

/**
 * 整个输入抽象层接到网页上：window 上的键盘、画布上的指针和滚轮，全部交给 receiver（滚轮不再在这一层直接缩放，2026-12-02）。开机时最早叫（键盘的监听要排在 window 上别的捕获监听前面）。
 * gate = 输入闸：超然的面开着时，键盘、指针、滚轮、右键、光标的位置一样都不进 receiver；键盘归哪扇浮窗也由它答。
 */
export function attachInput(canvas: HTMLCanvasElement, win: Window, receiver: InputReceiver, opts: { /** 页面 ↔ 屏：窗口多大到输入设备这一层为止，往里全是屏上的手感像素。 */ readonly screen: ScreenPlacement; readonly gate?: InputGate; readonly devices?: Devices; /** 遥测：指针的坐标是不是整数（整页一份，由总接线拿着）。 */ readonly integers?: PointerIntegers; readonly onHardPress?: (clientX: number, clientY: number) => void; readonly watch?: InputWatch; readonly onScreen?: OnScreenKeys;
  /** 「在数长按」（笔重按之后停着；施工单第 24 刀）：画特效的那一方收，坐标 = client。 */
  readonly onLongPress?: (e: LongPressCount) => void }): InputAttachment {
  const watch = opts.watch, onScreen = opts.onScreen;
  const sampleOf = (p: ToolPointer): InputSample => ({
    x: p.x, y: p.y, t: p.at ?? performance.now(),
    device: p.pointerType === "pen" || p.pointerType === "touch" ? p.pointerType : "mouse", pressure: p.pressure ?? 0.5,
    mods: { shift: p.shiftKey, ctrl: p.ctrlKey !== undefined ? p.ctrlKey : !!p.copy && !p.altKey, alt: !!p.altKey },   // Ctrl 单独一位（按着 Alt 也分得出；2026-11-28）
    ...receiver.viewport(),
  });
  const gate = opts.gate;
  /** 按下交给过交互内核的键：它们的抬起一定交（按住的状态不能卡住）。 */
  const given = new Set<string>();
  /**
   * 一下按下归谁（golden《输入模块的定义》第八节的 ②③④；⓪ 超然的面、输入法，① 容器的键在键盘路由里已经分走）。实体键盘的、屏幕上的修饰键的都走这里。
   *   ② 文档的键：归文档，除非这一刻的输入捕获递了条子。
   *   ③ 输入捕获：打字的框自己收（答 passed）；菜单只留挑一项用的那几个键（keptByMenu），别的当快捷键往下分，做了 = 菜单收掉（第 29 刀）；交互内核自己的几种交给它。
   *   ④ 指着的浮窗（先问里面最后按下的编辑器块），没指着 = 主视口。
   *   填参数的弹窗里的块照样先拿自己的键；一格字段正开着（按着方向键改值就是）= 接着归那一块。
   */
  const keyDown = (e: KeyEvent, capture: DeviceCapture): KeyAnswer => {
    const raw = { key: e.key, code: e.code, ...e.mods }, doc = documentKeyOf(raw), inner = receiver.captured();
    if (doc && !heldBack(doc, [capture, inner])) { watch?.key?.(e); receiver.documentKey(doc, e.repeat); return "taken"; }
    const menu = capture === "menu";
    if (capture === "text" || (menu && keptByMenu(e))) return "passed";
    if (!menu && (inner === null || inner === "dialog" || inner === "field") && gate?.blockKeyDown(raw)) { watch?.key?.(e); return "taken"; }
    const name = sharedKeyOf(raw), w = inner ? null : gate?.keyboardWindow() ?? null;
    if (w) {
      const answer = w.key?.(name ? { ...raw, name } : raw, e.repeat) ?? null;
      if (answer) { watch?.key?.(e); if (menu) gate?.menus.closeAll(); }
      return answer ?? (menu ? "taken" : "passed");
    }
    watch?.key?.(e); given.add(e.code);
    const p = confirmCancelOf(e.key);   // 回车 = 确定、Esc = 取消：换成音位交，不再当键交（施工单第 15 刀）
    if (!p) receiver.key(name ? { ...e, name } : e);
    else if (!e.repeat) receiver[p]({});
    return menu ? "taken" : "passed";   // 菜单开着：没有动作的键也不落到菜单的钮上
  };
  /** 一下抬起：编辑器不通电、或者键盘归着一扇浮窗时，按下没交过的抬起也不交。 */
  const keyUp = (e: KeyEvent): void => {
    if (gate?.blockKeyUp(e.code)) { watch?.key?.(e); return; }
    const was = given.delete(e.code);
    if (!was && (gate?.faceUp() || gate?.keyboardWindow())) return;
    watch?.key?.(e);
    if (!confirmCancelOf(e.key)) receiver.key(e);
  };
  /** 实体键盘的一下键：屏幕上按着的修饰键并进它的修饰键（按住屏幕上的 Shift 再按 X = Shift+X）。 */
  const withHeld = (e: KeyEvent): KeyEvent => {
    if (!onScreen) return e;
    const h = onScreen.held();
    return h.shift || h.ctrl || h.alt ? { ...e, mods: { shift: e.mods.shift || h.shift, ctrl: e.mods.ctrl || h.ctrl, alt: e.mods.alt || h.alt } } : e;
  };
  const keyboard = attachKeyboardInputRouter(win, { gate, devices: opts.devices, sink: { down: (e, capture) => keyDown(withHeld(e), capture), up: (e) => keyUp(withHeld(e)) } });
  const focus = attachBrowserFocus(win, canvas, { skip: () => !!gate && (gate.faceUp() || gate.menus.up()) });
  const onWindowBlur = (): void => gate?.releaseBlockKeys();   // 抬起收不到了
  win.addEventListener("blur", onWindowBlur);
  // 屏幕上的修饰键按下、松开 = 交一下那颗键（按下时面开着、键盘不归画布 = 不交按下；松开一律交，同实体键盘）。不记成按过实体键盘。
  const offScreenKeys = onScreen?.listen((key, down) => {
    if (down && gate && !gate.admits("key")) return;
    const h = onScreen.held(), k = MODIFIER_KEY[key];
    const e: KeyEvent = { kind: down ? "down" : "up", key: k.key, code: k.code, mods: { shift: h.shift, ctrl: h.ctrl, alt: h.alt }, meta: false, repeat: false, t: performance.now() };
    watch?.key?.(e); receiver.key(e);   // 这颗钮在主视口上：只给交互内核，不看指着哪扇窗
  });
  // 屏幕上的「…」钮点了一下 = 右键音位（2026-12-11）：位置 = 工具指针最后的一下（还没有 = 视口正中），修饰键带上屏幕上按着的；面开着时不交（同指针按下）。
  const offScreenTaps = onScreen?.listenTap(() => {
    if (gate && !gate.admits("pointer")) return;
    const view = receiver.viewport(), h = onScreen.held();   // 点这颗钮 = 在那个位置新采一下，带现在的视角
    const at: InputSample = last ? { ...last, t: performance.now(), ...view } : { x: view.vp.w / 2, y: view.vp.h / 2, t: performance.now(), device: "touch", pressure: 0.5, mods: h, ...view };
    receiver.rightClick({ ...at, mods: { shift: at.mods.shift || h.shift, ctrl: at.mods.ctrl || h.ctrl, alt: at.mods.alt || h.alt } });
  });
  // 屏幕上的修饰键失焦、到后台不放开：它是切换的（锁住是一个状态，同 Caps Lock；user 12-11「把shift换成切换的」），钮上一直亮着，放开只由人再点一下。
  const menuGuard = attachContextMenu(win);   // 右键那一半：给不给浏览器的菜单（UX 表第 42 件）
  const onHardPress = opts.onHardPress;
  const channel = openToolChannel<InputSample>({
    phonology: () => receiver.phonology(), sink: (e) => receiver.pointer(e),
    onHard: (at: { readonly x: number; readonly y: number }) => {
      if (onHardPress) { const r = canvas.getBoundingClientRect(), c = opts.screen.toCanvas(at.x, at.y); onHardPress(r.left + c.x, r.top + c.y); }
      penHard(at);   // 笔的长按从重按那一点起算（第 24 刀）；重按在分点和拖之前报，手势里重按落定的那一下这时手势还开着，不起算
    },
  });
  let penHard: (at: { readonly x: number; readonly y: number }) => void = () => {};
  /** 工具指针最后的一下（取消、移出照这一点补；右键照这一点换上右键那一下的位置）。 */
  let last: InputSample | null = null;
  const feed = (kind: RawKind, p: ToolPointer): void => { last = sampleOf(p); channel.feed(kind, last); };
  const cancel = (): void => { if (last && (receiver.gestureInProgress() || channel.contact)) channel.feed("cancel", last); };
  const notches = new WheelNotches();
  /** 两指、三指轻点 = 撤销、重做，归文档那一层（第 28 刀），同键盘的那两个键过同一张条子的表。 */
  const tapDocumentKey = (key: DocumentKey): void => { if (!heldBack(key, [receiver.captured()])) receiver.documentKey(key, false); };
  const target: RouteTarget = {
    pointerDown: (p) => feed("down", p),
    pointerMove: (p) => feed("move", p),
    pointerUp: (p) => feed("up", p),
    pointerLeave: () => { if (last) channel.feed("leave", last); },
    cancel, abortGesture: cancel,
    gestureInProgress: () => receiver.gestureInProgress(),
    fingerTap: () => false,       // 单指轻点 = 取消（没有工具认手指轻点）
    hierarchyTapAt: () => {},     // 手指双击进出一层：没接
    draw: () => {},               // 画不画由读相机和底座状态的那一方自己看账
    look: (l: LookPointer) => receiver.look({ how: l.how, button: l.button, mods: { shift: l.shiftKey, ctrl: l.ctrlKey, alt: l.altKey }, dxPx: l.dx, dyPx: l.dy, pinch: l.pinch, x: l.x, y: l.y, toolHeld: l.toolHeld }),
    vp: () => receiver.viewport().vp,
    wheel: (w) => receiver.wheel({ x: w.x, y: w.y, mods: { shift: w.shiftKey, ctrl: w.ctrlKey, alt: w.altKey }, dyPx: w.dyPx, notches: notches.feed(w.dyPx) }),
  };
  const route = attachGestures(canvas, target, {
    screen: opts.screen, fingerDraws: () => false, devices: opts.devices, integers: opts.integers,
    ...(onScreen ? { heldKeys: () => onScreen.held() } : {}),
    ...(opts.onLongPress ? { onLongPress: opts.onLongPress } : {}),   // 笔、手指长按 = 右键：不分工具（第 24 刀；笔要先重按，input-devices/long-press.ts）
    ...(gate ? { admits: (source: "pointer" | "touch" | "wheel") => gate.admits(source) } : {}),
    onUndo: () => tapDocumentKey("undo"), onRedo: () => tapDocumentKey("redo"),
    onCursor: (p) => receiver.cursor(sampleOf(p)),
    onKeyboardPlace: (where) => {   // 键盘照指针在哪算（第 22、27 刀）：输入捕获在的时候不挪；换了主人 = 浏览器的焦点摘掉（打字的框不动）
      if (!gate || receiver.captured() === "field") return;
      const was = gate.keyboardWindow();
      gate.point(where);
      if (gate.keyboardWindow() !== was && !gate.faceUp() && !gate.menus.up()) focus.drop();
    },
    onAnyPress: (p) => {   // 菜单开着时按在外面：关不关、吃不吃归交互内核（施工单第 17 刀）
      if (gate?.press(p.where)) focus.letGo(p.where);   // 按在一块上：别处正在打字的框放手（块可能拦了按下的默认行为，浏览器就不替它失焦了）
      if (gate?.faceUp()) { gate.menus.press(p.where); return false; }   // 面开着时交互内核不通电：开在面上面的菜单在这里收
      const eaten = receiver.pressAnywhere({ onViewport: p.onViewport, where: p.where });
      if (!eaten && p.onViewport) watch?.press?.({ device: p.device, button: p.button, mods: p.mods });   // 只看的口（第 18 刀）
      return eaten;
    },
    onRightClick: (x, y) => { if (!last) return; last = { ...last, x, y, ...receiver.viewport() }; receiver.rightClick(last); },   // 位置是这一刻的，视角也是这一刻的（last 可以是转视角之前的一下）
      // 右键只交这一次：弹菜单还是问工具归交互内核（施工单第 16 刀）
  });
  penHard = (at) => route.penHard(at);
  return { dispose() { gate?.point(null); win.removeEventListener("blur", onWindowBlur); focus.dispose(); keyboard.dispose(); menuGuard.dispose(); route.dispose(); channel.close(); offScreenKeys?.(); offScreenTaps?.(); onScreen?.releaseAll(); } };
}
