// src/app/ui/on-screen-key-row.ts —— 界面小部件「屏幕上的键」：☰ 下面挂的一行钮（Shift、「…」）。只吃自己的输入和两个回调，不认识交互内核、输入模块、是哪颗键。
// created 2026-12-11 by Claude Opus 5.5。user 12-11：「shift右边再加一个...键，用来弹右键菜单，这个和shift都是只有触屏的时候才会有的」
//   「啊，shift和右键不是在工具条里面，而是汉堡下面挂这两个钮」。以前 Shift 钮是工具栏控件（tool-rail.ts）最下面的一格，这次搬出来。
// 两种钮，都是点一下就算，手指不用一直按着：
//   · latch（切换，Caps 的做法）：点一下 = 锁住 onLatch(id, true)，再点一下 = 放开 onLatch(id, false)。
//     锁着的时候钮一直露着（set 不给 latch 也不藏，等放开再照最后一次给的样子画）：看不见的 Shift 不许锁着。close = 放开。
//     2026-12-11 改的（user：「23.79 还是不行……要不这样，把shift换成切换的，然后去掉这些复杂的machinery」）：以前是按住才算，
//     手指按着钮、笔在画布上点，iPad 上笔进不来，又是拦 touchstart、又是跟着某一根手指认抬起，钮还会卡住不弹。经过 = ai-docs/talks/20261211-on-screen-shift-pen-research.md。
//   · tap（点一下就算）：点了 = onTap(id)。
// 一行从左到右 = latch、tap；一颗都没有 = 整行藏起来。
import { fitIconCellLabel, iconCellHtml } from "./icon-grid.ts";

/** 一颗钮。label = 钮下面的小字；title = 悬停提示（没有 = label）。 */
export interface OnScreenKeyFace { readonly id: string; readonly label: string; readonly icon?: string; readonly title?: string }
export interface OnScreenKeyRowInput { readonly latch?: OnScreenKeyFace; readonly tap?: OnScreenKeyFace }
export interface OnScreenKeyRow { set(input: OnScreenKeyRowInput): void; close(): void }

export function mountOnScreenKeyRow(el: HTMLElement, on: { readonly latch: (id: string, on: boolean) => void; readonly tap: (id: string) => void }): OnScreenKeyRow {
  const make = (cls: string): HTMLButtonElement => {
    const b = document.createElement("button"); b.type = "button"; b.className = `tb-btn ${cls}`; b.hidden = true;
    b.addEventListener("pointerdown", (ev) => ev.preventDefault());   // 不抢焦点
    b.addEventListener("contextmenu", (ev) => ev.preventDefault());   // 手指长按不弹系统菜单
    el.appendChild(b); return b;
  };
  const latchBtn = make("osk-latch"), tapBtn = make("osk-tap");
  let latchNow: OnScreenKeyFace | null = null, tapNow: OnScreenKeyFace | null = null;
  /** 锁着的那一颗（id）；没锁 = null。 */
  let latched: string | null = null;
  /** 最后一次 set 给的那一份（锁着的时候先记着，放开之后照它画）。 */
  let wanted: OnScreenKeyRowInput = {};
  const face = (b: HTMLButtonElement, f: OnScreenKeyFace | undefined): void => {
    b.hidden = !f;
    if (!f) return;
    b.title = f.title ?? f.label;
    b.innerHTML = iconCellHtml({ label: f.label, ...(f.icon ? { icon: f.icon } : {}) });
    fitIconCellLabel(b);
  };
  function show(input: OnScreenKeyRowInput): void {
    tapNow = input.tap ?? null;
    if (!latched) latchNow = input.latch ?? null;
    else if (input.latch && input.latch.id === latched) latchNow = input.latch;   // 锁着的那一颗：换字（这一刻 Shift 的意思），不藏
    el.hidden = !latchNow && !tapNow;   // 先露出来再量小字
    face(latchBtn, latchNow ?? undefined); face(tapBtn, input.tap);
  }
  const unlatch = (): void => { if (!latched) return; const id = latched; latched = null; latchBtn.classList.remove("held"); on.latch(id, false); show(wanted); };
  latchBtn.addEventListener("click", () => {
    if (latched) { unlatch(); return; }
    if (!latchNow) return;
    latched = latchNow.id; latchBtn.classList.add("held"); on.latch(latched, true);
  });
  tapBtn.addEventListener("click", () => { if (tapNow) on.tap(tapNow.id); });
  const set = (input: OnScreenKeyRowInput): void => { wanted = input; show(input); };
  set({});
  return { set, close() { wanted = {}; unlatch(); latchBtn.remove(); tapBtn.remove(); el.hidden = true; } };
}
