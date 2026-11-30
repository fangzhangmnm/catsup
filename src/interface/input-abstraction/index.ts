// src/interface/input-abstraction/index.ts —— 输入抽象层（UX 表第 2 件；created 2026-11-30 by Claude Opus 5.5）。
// 一个模块：进来的是鼠标 / 笔 / 手指的事件，交出去的是工具读得懂的「悬停、按下、点、开始拖、拖、松手、右键」加上是哪种设备；相机手势（转、平移、缩放、多指轻点撤销重做）也在这里分走。
//   层次（手势基座图第一节）：输入范式（人）→ 输入抽象层 → 工具（底座 src/interface/tools/base.ts）→ 手势 → 命令。
//   · press.ts   —— 核心（纯状态机）：点和拖怎么分、连击怎么数、笔的轻重、不报压感的笔、抬笔宽限。
//   · dom.ts     —— 接到网页上：哪个指针是工具指针、哪个是相机手势（原 src/app/pointer-route.ts）。
//   · devices.ts —— 认设备，推出可能的输入范式（只许改呈现，不许改规则）。
//   · 下面的 openToolChannel —— 把工具指针的原样事件喂给核心、把分好的一个一个交给收的那一方、替核心定抬笔宽限的闹钟。
// 数值（容差、连击窗口、宽限、重按的判法）住手感表 src/controller/feel.ts；哪把工具里笔要重按住立场表 src/controller/stance.ts PEN_PRESS。这里不认识任何一把工具。
// 没做的（UX 表第 2 件那一行写着）：虚拟鼠标（屏幕上的小控件，程序里当鼠标）、VR 手柄——这两样来了都从 openToolChannel 的 feed 进来，device 用它们自己的词；
//   笔在一下按住当中再重按 = 落定（刀接着切、移动重按落定）；笔重按那一刻笔尖闪一圈。
import { PressClassifier, type Classified, type PressEnv, type RawKind, type RawSample } from "./press.ts";

export { PressClassifier, type Classified, type Device, type InputKind, type Motion, type PressEnv, type RawKind, type RawSample } from "./press.ts";
export { Devices, PARADIGM_NAME, isPhysicalKey, paradigmsOf, type DeviceState, type Paradigm } from "./devices.ts";
export { attachGestures, type GestureOpts, type RouteTarget, type ToolPointer } from "./dom.ts";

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
