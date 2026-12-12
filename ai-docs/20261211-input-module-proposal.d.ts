// 输入模块提案头文件（目标接口）。created 2026-12-11 by Claude Opus 5.5 · as-of v0.23.49。
// 图 = ai-docs/golden/输入模块的定义.svg；施工单 = ai-docs/20261211-input-module-workorder.md。施工里形状变了回写这里。
// 只列跨层的口；每层里面怎么做不在这里。

// ───────── 一、输入设备模型（硬件驱动层 → 中心化抽象层）─────────
/** 指针设备。手指现在当虚拟鼠标（单键鼠标）用。 */
export type Device = "mouse" | "pen" | "touch";
/** 一下指针：画布本地 CSS px、事件时间 ms、设备、压力 0..1、视口。 */
export interface DeviceSample {
  readonly x: number; readonly y: number; readonly t: number;
  readonly device: Device; readonly pressure: number;
  readonly vp: { readonly w: number; readonly h: number };
}
/** 笔的区别特征（硬件驱动层判，中心化抽象层只读这两样，不读压力的数）。 */
export interface PenFeatures {
  /** 这一样本判到重按：按下的点（落笔就够重 = 落笔那一点；按着当中猛地变重 = 开始猛升之前那一刻）。没判到 = null。 */
  readonly hardAt: { readonly x: number; readonly y: number } | null;
  /** 这支笔报压感（之前学到的，或者落笔那个数不是 0 / 0.5 / 1）。只在落笔那一下有意义。 */
  readonly reportsPressure: boolean;
}
/** 原样的一下：按下、移动、抬起、丢了（取消）、移出画布。右键不在这里（第 16 刀回写：它不是工具指针的一下，交 rightClick()）。 */
export type RawKind = "down" | "move" | "up" | "cancel" | "leave";

// ───────── 二、音系（交互内核这一刻答；默认 = 轻按重按并成一个）─────────
export interface Phonology {
  /** 笔的轻按：「press」= 碰到就算点选（默认，轻重并成一个）；「hover」= 轻按是悬停、重按才算点选（刀、环切、面……）。 */
  readonly penLight: "press" | "hover";
  /** 笔、手指长按：「rightClick」= 认成右键（只在选择工具里）；「none」= 不认（别的工具里停住是在瞄准）。 */
  readonly longPress: "rightClick" | "none";
}
/** 交互内核怎么答（第 14 刀，2026-12-11）：手上那把工具（手势里 = 起手势的那一把，快捷工具里 = 那把快捷工具）自己声明的音系盖在默认上——
 *  工具的类型那一边 `ToolClass.phonology?: Partial<Phonology>`（src/user-space/tools/tool.ts），只写和默认不一样的格子；长按在手势里、快捷工具里一律不认。 */

// ───────── 三、音位（中心化抽象层 → 交互内核）─────────
// 名字照 golden 第六节；代码里的 kind 和音位的对应：
//   悬停 = "hover"；点选 = "press"（+ 没拖成的 "tap"）；拖 = "dragStart" / "drag"；松开 = "release"；
//   按住当中的又一下点选（笔的重按）= "repress"；右键 = rightClick()（第 16 刀回写：手势里外一个口，弹菜单还是问工具归交互内核）；
//   取消（Esc）= cancel()、确定（回车）= confirm()（第 15 刀回写）；键 = key()；视角 = look()（第 13 刀回写）；滚轮 = wheel()；多指轻点 = multiFingerTap()。
//   "cancel" / "leave" 是这一下指针丢了、移出画布，不是音位「取消」。
export type InputKind = "hover" | "press" | "repress" | "tap" | "dragStart" | "drag" | "release" | "cancel" | "leave";
export type Motion = "tap" | "drag" | null;
/** hard（第 9 刀回写，2026-12-11 Claude Opus 5.5）：笔的轻按算点选的音系里（penLight = "press"），这一下在分出点还是拖之前判到过重按；按下、点、开始拖、拖、松开都带。
 *  轻按是悬停的音系里不带（那里每一下点选本来就是重按）。原来叫 hardPress，另有一格只给闪一圈用的 hard，并成了这一格。 */
export type Classified<S extends DeviceSample> = S & { readonly kind: InputKind; readonly clicks: number; readonly motion: Motion; readonly hard?: true };

export interface InputSample extends DeviceSample { readonly mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean } }
export interface WheelInput { readonly x: number; readonly y: number; readonly mods: InputSample["mods"]; readonly dyPx: number; readonly notches: number }
/** 视角手势的一下（第 13 刀回写）：how = 鼠标（button 1 中键、2 右键）/ 一根手指 / 两根手指；mods = 按下那一刻的；pinch = 两指的上一下指距 / 这一下指距，没有 = null；
 *  x / y = 那一点（两指 = 质心）；toolHeld = 这一刻有工具指针按着。 */
export interface LookInput { readonly how: "mouse" | "finger" | "twoFingers"; readonly button: number; readonly mods: InputSample["mods"]; readonly dxPx: number; readonly dyPx: number; readonly pinch: number | null; readonly x: number; readonly y: number; readonly toolHeld: boolean }
export interface KeyEvent { /* 照 keyboard-input-router.ts，不变 */ }

/** 交互内核实现它；输入模块不认识交互内核、不认识工具。 */
/** 第 15 刀回写：确定、取消交出去带的（beside = 键盘归旁边不模态的窗时只是知会）。 */
export interface ConfirmCancelInput { readonly beside?: boolean }
export interface InputReceiver {
  key(e: KeyEvent): void;   // 回车、Esc 不从这里交（第 15 刀）
  confirm(e: ConfirmCancelInput): void;   // 「确定」音位（回车）；第 15 刀加，一下只交一次，连发不交
  cancel(e: ConfirmCancelInput): void;    // 「取消」音位（Esc）；面不接的才到这里
  pointer(e: Classified<InputSample>): void;
  cursor(at: InputSample): void;
  /** 页面上每一下指针按下，不管落在哪（第 17 刀回写，2026-12-11 Claude Opus 5.5）：onViewport = 落在画布上；where = 落点（composedPath，对交互内核不透明，只有开着的菜单的名册 src/app/ui/open-menus.ts 认）。
   *  答 true = 吃掉。菜单开着时按在外面：关不关、吃不吃只在交互内核定（以前四个菜单零件各自在 document 上挂 pointerdown）。 */
  pressAnywhere(e: { readonly onViewport: boolean; readonly where: unknown }): boolean;
  rightClick(at: InputSample): void;   // 「右键」音位（第 16 刀回写，原来手势外 context()、手势里 pointer 的 secondary）；一下只交一次
  /** 视角音位（第 13 刀回写，2026-12-11 Claude Opus 5.5）：原来是 camera 的 orbit / pan / zoomAt 三个口，设备层自己定了转还是平移；现在原样交，
   *  转 / 平移 / 缩放归摄像机模块 src/user-space/camera/（不归输入模块），交不交给它归交互内核。 */
  look(e: LookInput): void;
  wheel(e: WheelInput): void;
  multiFingerTap(fingers: 2 | 3): void;
  /** 问：手势开着没有（相机动了补不补一帧、取消要不要发；第 16 刀起右键不再问它）。 */
  gestureInProgress(): boolean;
  /** 问：这一刻的音系（原 penPress() + longPressMenu() 两个口并成一个）。 */
  phonology(): Phonology;
  viewport(): { readonly w: number; readonly h: number };
}
/** 笔尖闪一圈（第 9 刀回写）：硬件驱动层的事。接线照笔的驱动交的特征（hardAt，这支笔报压感）当场报，不问音系、不问工具；attachInput 换成 client 坐标交出去，圈由界面画。 */
export interface AttachInputOpts { readonly onHardPress?: (clientX: number, clientY: number) => void; readonly watch?: InputWatch }
/** 只看、不拿走的口（第 18 刀回写，2026-12-11 Claude Opus 5.5）：交出去的每一下键（KeyEvent，多了 meta = ⌘ 按着）、落在视口上没被吃掉的每一下按下各抄一份。
 *  不是 InputReceiver 的成员，答不了什么。用处 = 显示按键（src/app/ui/key-cast.ts，自己不再在 window、画布上听）。 */
export interface InputWatch {
  key?(e: KeyEvent): void;
  press?(e: { readonly device: Device; readonly button: number; readonly mods: { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean; readonly meta: boolean } }): void;
}
