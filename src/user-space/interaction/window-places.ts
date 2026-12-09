// src/user-space/interaction/window-places.ts —— 浮窗开没开、摆在哪：工作台的视图里 FLOAT_WINDOW 那一格的唯一写手。
// created 2026-12-09 by Claude Opus 5.5。user 12-09：「weebpaint是怎么样的，也许跟文件，然后我们的库本来就需要有自动放回视口的功能」；
//   统筹（Claude Fable 5.2）照 WeebPaint「一个作品就是一张桌面」定成跟文件走、住视图（三维仓 ai-docs/20261209-persistence-remaining.md 第七节）。
// 三件事，交互内核各在一处叫：
//   restore —— 一份文档装上时：照视图把窗开起来、摆好。不写视图（打开不算改过；工作台本来也不算改过文档）。
//   follow  —— 同步点：眼前的样子和视图里的不一样 = 写视图。所以存的是眼前的样子：小屏打开被钳回视口之后又存 = 存钳过的（同 WeebPaint）。
//   moved   —— 界面画的那两扇窗被人挪了（适配器经 set 交回）：写左、上。
// 窗分两种：交互内核自己开关的（清单窗、物件设置窗口：开关在内核，位置在界面，经 display.places 交出去）；壳里的（参考窗：开关、位置、自己的几样都在壳里，经浮窗的口问和摆）。
// 放回视口不在这里：界面零件库的浮窗壳在开窗、摆位置、视口变了的时候自己钳，参考窗的库同样；这里只记、只灌。
import type { KeyStore } from "../workbench/index.ts";
import { FLOAT_WINDOW, type FloatWindowState } from "../workbench/keys.ts";
import type { WindowPlaceDisplay } from "./ui-interface.ts";

type Own = NonNullable<FloatWindowState["own"]>;
/** 交互内核自己开关的一扇窗。 */
export interface KernelWindow {
  open(): boolean;
  /** 这扇窗自己的几样（存进视图的 own）；没有 = undefined。 */
  own(): Own | undefined;
  /** 照存着的开关；own = 存着的那几样（读不懂的自己不理）。 */
  restore(open: boolean, own: Own | undefined): void;
}
/** 壳里的窗（经浮窗的口）。 */
export interface ShellWindows {
  ids(): readonly string[];
  state(id: string): FloatWindowState;
  restore(id: string, s: FloatWindowState): void;
}
export interface WindowPlaces {
  restore(): void;
  follow(): void;
  moved(window: string, field: "left" | "top", n: number): void;
  /** 交互内核自己开关的窗上次摆在哪（display.places）。 */
  display(): { readonly [window: string]: WindowPlaceDisplay };
}

const same = (a: FloatWindowState, b: FloatWindowState): boolean => JSON.stringify(a) === JSON.stringify(b);

export function openWindowPlaces(d: { readonly view: KeyStore; readonly kernel: { readonly [window: string]: KernelWindow }; readonly shell?: ShellWindows }): WindowPlaces {
  const get = (w: string): FloatWindowState => d.view.get(FLOAT_WINDOW, w);
  const put = (w: string, s: FloatWindowState): void => { if (!same(get(w), s)) d.view.set(FLOAT_WINDOW, s, w); };
  return {
    restore() {
      for (const [w, k] of Object.entries(d.kernel)) { const s = get(w); k.restore(s.open, s.own); }
      for (const w of d.shell?.ids() ?? []) d.shell!.restore(w, get(w));
    },
    follow() {
      for (const [w, k] of Object.entries(d.kernel)) {
        const { open: _o, own: _w, ...where } = get(w);
        const own = k.own();
        put(w, { open: k.open(), ...where, ...(own ? { own } : {}) });
      }
      for (const w of d.shell?.ids() ?? []) put(w, d.shell!.state(w));
    },
    moved(window, field, n) {
      if (!(window in d.kernel) || !Number.isFinite(n)) return;
      put(window, { ...get(window), [field]: n });
    },
    display() {
      const out: Record<string, WindowPlaceDisplay> = {};
      for (const w of Object.keys(d.kernel)) { const s = get(w); if (s.left !== undefined && s.top !== undefined) out[w] = { left: s.left, top: s.top }; }
      return out;
    },
  };
}
