// src/user-space/input-devices/on-screen-keys.ts —— 屏幕上的修饰键（On-Screen Controls，名字照 Unity Input System 的 OnScreenButton）：界面上的钮按住 = 这颗键按着。
// created 2026-12-11 by Claude Opus 5.5。user 12-11：「可以在工具栏上面加一个钮，正好左手大拇指在上面，可以当作shift键，这样用笔的时候多选的问题就解决了，
//   先按照shift而不是caps的逻辑做」「也只有在工具支持的时候才有，上面的语义要跟着工具的shift的语义换」。
// 是硬件驱动层的一种设备：一只只有修饰键的虚拟键盘。交出去的和实体键盘的同一颗键一模一样（attachInput 里并进去）：
//   按下、松开各交一下键；按着的时候每一下指针、视角、滚轮、键带的修饰键里这一位是真。中心化抽象层、交互内核、工具分不出它是虚拟的。
//   不算按过实体键盘（Devices 不记它：界面不因为它印键名）。
// 钮那一头锁住叫 press、放开叫 release（同一颗键有几处按着 = 都放开才算放开）。☰ 下面那颗 Shift 钮是切换的（Caps 的做法）：点一下锁住、再点一下放开。
//   2026-12-11 晚由「按住才算」改成切换（user：「23.79 还是不行……要不这样，把shift换成切换的，然后去掉这些复杂的machinery」）：
//   手指按着钮、笔在画布上点，iPad 上笔进不来、钮又卡住不弹；经过 = ai-docs/talks/20261211-on-screen-shift-pen-research.md。这一层不用改，改的是界面那一头。
// 这里不认识界面：钮画在哪、什么时候露是界面那一头的事（☰ 下面那一行，ui-adapter/on-screen-keys.ts 照交互内核的 display.shiftKey 画；只在触屏设备上，壳照 hasTouchScreen 给）。
// 2026-12-11 晚加「…」钮（menu）：user：「shift右边再加一个...键，用来弹右键菜单，这个和shift都是只有触屏的时候才会有的」。
//   右键音位的昵称本来就是【...】（golden 输入模块的定义第六节），这颗钮是右键音位的又一个变体，和鼠标右键、手指长按同一个音位：
//   点一下 = tap("menu")，输入模块交一次 rightClick，位置 = 画布上最后一下指针的落点（鼠标右键在光标那一点，这里没有光标，借最后那一下）。
//   弹不弹菜单、手势里算什么归交互内核（手势外 = 弹菜单，手势里 = 问工具），这里和中心化抽象层都不做事。
// 老程序的「键名芯片锁住的修饰键」（src/app/main.ts latchedMods，按一下锁住 = Caps 的做法）不进新程序；dom.ts 原来留给它的 latched 口换成这里。

export type OnScreenModifier = "shift" | "ctrl" | "alt";
export interface HeldModifiers { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean }
/** 一颗修饰键在键盘事件里的名字（KeyboardEvent.key / code 的写法）。 */
export const MODIFIER_KEY: Readonly<Record<OnScreenModifier, { readonly key: string; readonly code: string }>> = {
  shift: { key: "Shift", code: "ShiftLeft" }, ctrl: { key: "Control", code: "ControlLeft" }, alt: { key: "Alt", code: "AltLeft" },
};

/** 点一下就算的钮（不是按住）。menu = 「…」，交成右键音位。 */
export type OnScreenTap = "menu";

export class OnScreenKeys {
  private readonly count: Record<OnScreenModifier, number> = { shift: 0, ctrl: 0, alt: 0 };
  private readonly listeners = new Set<(key: OnScreenModifier, down: boolean) => void>();
  /** 一处按下了这颗键（钮锁住）。 */
  press(key: OnScreenModifier): void { if (this.count[key]++ === 0) this.emit(key, true); }
  /** 一处松开了这颗键。没按着的松开不算。 */
  release(key: OnScreenModifier): void { if (this.count[key] === 0) return; if (--this.count[key] === 0) this.emit(key, false); }
  /** 全部松开（页面到后台、失焦：按着的状态不能卡住）。 */
  releaseAll(): void { for (const k of Object.keys(this.count) as OnScreenModifier[]) if (this.count[k] > 0) { this.count[k] = 0; this.emit(k, false); } }
  /** 这一刻按着哪几颗。 */
  held(): HeldModifiers { return { shift: this.count.shift > 0, ctrl: this.count.ctrl > 0, alt: this.count.alt > 0 }; }
  /** 一颗键从松开变按着、从按着变松开时叫（输入模块的接线听它，交出一下键）。交回拆掉。 */
  listen(fn: (key: OnScreenModifier, down: boolean) => void): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  /** 点了一下这颗钮（「…」）。 */
  tap(key: OnScreenTap): void { for (const fn of [...this.tapListeners]) fn(key); }
  /** 点一下的钮被点时叫（输入模块的接线听它，交出那个音位）。交回拆掉。 */
  listenTap(fn: (key: OnScreenTap) => void): () => void { this.tapListeners.add(fn); return () => { this.tapListeners.delete(fn); }; }
  private readonly tapListeners = new Set<(key: OnScreenTap) => void>();
  private emit(key: OnScreenModifier, down: boolean): void { for (const fn of [...this.listeners]) fn(key, down); }
}
