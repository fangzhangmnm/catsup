// src/user-space/input-devices/long-press.ts —— 长按 → 右键的计时（硬件驱动层）。
// created 2026-12-11 by Claude Opus 5.5（输入模块施工单第 24 刀；原来在 dom.ts 里，和 DOM 混着，搬出来好用构造的事件测）。
//   设备层看到的「贴着屏、没动、过了一段时间」可能是要右键，也可能是停着瞄准；两件事硬件信号一样，这里量不出意思，所以按设备分：
//   · 笔：轻贴着停多久都不算（留给瞄准），判到重按之后、从重按那一点没挪开、停够长按的时间才算（user 12-11：「笔的长按需要重按」）。
//   · 手指：按下就起算（手指在新程序里一律转视角，没有停着瞄准这回事；AI 拟，照 iOS 的惯例）。
//   · 鼠标：不算（有右键）。
//   不分工具（以前由工具在音系里声明，只有选择工具开；第 24 刀拿掉了那一格）。手势开着时不起算：手势里笔重按是落定，落定之后笔没抬、停住不许再变成右键；
//   笔落下那一刻手势开着（快捷工具等着时一碰就落定）= 这一下整个不等重按。
//   起算、到点、作废都交出去（onCount）：笔的那一种 app 壳只在到点那一刻画一圈（和重按闪的那一圈放一起；数的时候不画，第 25 刀）；手指的不交（要不要同一个特效没问）。
// 不认识工具、交互内核；时间和距离的数在手感表（controller/feel.ts）。
import { hypot } from "../../utilities/exact-math/index.ts";

/** 「在数长按」：start = 起算了（ms = 要停多久）；fire = 到点了、报了右键；cancel = 作废了（挪开、抬起、别的手指落下）。坐标 = client。 */
export interface LongPressCount { readonly kind: "start" | "fire" | "cancel"; readonly clientX: number; readonly clientY: number; readonly ms: number }
/** 一个点：画布本地（量挪了多远）+ client（交给右键、画特效）。 */
export interface LongPressAt { readonly x: number; readonly y: number; readonly cx: number; readonly cy: number }

export interface LongPressDeps {
  /** 停多久（ms）、挪开多远算挪开（画布本地 px）。 */
  readonly ms: number; readonly slop: number;
  readonly timer: { set(ms: number, fn: () => void): unknown; clear(h: unknown): void };
  /** 手势开着没有（起算那一刻问）。 */
  gestureInProgress(): boolean;
  /** 到点：这一下（id）在 at 报右键。 */
  fire(id: number, at: LongPressAt): void;
  onCount?(e: LongPressCount): void;
}

export class LongPressTimer {
  /** 按着、还没起算的笔（等重按）。 */
  private penWaiting: number | null = null;
  /** 正在数的那一下。 */
  private cur: { id: number; at: LongPressAt; pen: boolean; h: unknown } | null = null;
  private readonly d: LongPressDeps;
  constructor(d: LongPressDeps) { this.d = d; }

  /** 按下。eligible = 这一下能不能长按（调用方照这一下的角色判：工具指针、单指转视角）。手指当场起算；笔等重按。 */
  down(id: number, device: "mouse" | "pen" | "touch", at: LongPressAt, eligible: boolean): void {
    this.clear();
    if (!eligible || device === "mouse") return;
    if (device === "pen") { if (!this.d.gestureInProgress()) this.penWaiting = id; return; }   // 手势里落笔（等着的时候按下 = 落定）：这一下不等重按
    this.start(id, at, false);
  }
  /** 笔的驱动判到一下重按（这支笔报压感）：按着的那支笔从这一点起算。一下里只认第一次。 */
  hard(at: LongPressAt): void {
    const id = this.penWaiting;
    if (id === null) return;
    this.penWaiting = null;
    this.start(id, at, true);
  }
  /** 动了一下：离起算的那一点超过 slop = 作废。 */
  move(id: number, x: number, y: number): void {
    const c = this.cur;
    if (c && c.id === id && hypot(x - c.at.x, y - c.at.y) > this.d.slop) this.clear();
  }
  /** 抬起、取消。 */
  up(id: number): void {
    if (this.penWaiting === id) this.penWaiting = null;
    if (this.cur?.id === id) this.clear();
  }
  /** 作废（别的手指落下、拆掉）。 */
  clear(): void {
    this.penWaiting = null;
    const c = this.cur;
    if (!c) return;
    this.d.timer.clear(c.h);
    this.cur = null;
    if (c.pen) this.d.onCount?.({ kind: "cancel", clientX: c.at.cx, clientY: c.at.cy, ms: this.d.ms });
  }
  /** 正在数（测试、画特效用）。 */
  get counting(): boolean { return this.cur !== null; }

  private start(id: number, at: LongPressAt, pen: boolean): void {
    if (this.d.gestureInProgress()) return;
    const h = this.d.timer.set(this.d.ms, () => {
      if (this.cur?.h !== h) return;
      this.cur = null;
      if (pen) this.d.onCount?.({ kind: "fire", clientX: at.cx, clientY: at.cy, ms: this.d.ms });
      this.d.fire(id, at);
    });
    this.cur = { id, at, pen, h };
    if (pen) this.d.onCount?.({ kind: "start", clientX: at.cx, clientY: at.cy, ms: this.d.ms });
  }
}
