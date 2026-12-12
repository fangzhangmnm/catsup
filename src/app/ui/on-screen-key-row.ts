// src/app/ui/on-screen-key-row.ts —— 界面小部件「屏幕上的键」：☰ 下面挂的一行钮（Shift、「…」）。只吃自己的输入和两个回调，不认识交互内核、输入模块、是哪颗键。
// created 2026-12-11 by Claude Opus 5.5。user 12-11：「shift右边再加一个...键，用来弹右键菜单，这个和shift都是只有触屏的时候才会有的」
//   「啊，shift和右键不是在工具条里面，而是汉堡下面挂这两个钮」。以前 Shift 钮是工具栏控件（tool-rail.ts）最下面的一格，这次搬出来。
// 两种钮：
//   · hold（按住才算）：按下 = onHold(id, true)，松开、取消、丢了指针 = onHold(id, false)；钮是常驻的元素，换字不换元素（按着的时候换掉元素 = 收不到松开、键卡住）；
//     **松开只来自按着它的那根指针**，set 不松开：按着的时候不给 hold = 钮照旧露着、字不变，等指针松开再藏（close 除外）。
//     2026-12-11（Claude Opus 5.5；user「左上的shift错了，现在按了之后触屏不接收笔」）：以前「不给 = 藏起来，藏的时候还按着 = 当场松开」。
//     按着 Shift 用笔一拖，起了手势、交互内核的 display.shiftKey 变成空，这里就把钮藏了、把 Shift 松了：框选拖到第二下变回「换」，
//     手指底下的元素也没了。屏幕上的修饰键是硬件驱动层的一种设备（golden《输入模块的定义》第二节），实体键盘上的 Shift 不会因为界面重画自己弹起来。
//   · tap（点一下就算）：点了 = onTap(id)。
// 一行从左到右 = hold、tap；一颗都没有 = 整行藏起来。
import { fitIconCellLabel, iconCellHtml } from "./icon-grid.ts";

/** 一颗钮。label = 钮下面的小字；title = 悬停提示（没有 = label）。 */
export interface OnScreenKeyFace { readonly id: string; readonly label: string; readonly icon?: string; readonly title?: string }
export interface OnScreenKeyRowInput { readonly hold?: OnScreenKeyFace; readonly tap?: OnScreenKeyFace }
export interface OnScreenKeyRow { set(input: OnScreenKeyRowInput): void; close(): void }

export function mountOnScreenKeyRow(el: HTMLElement, on: { readonly hold: (id: string, down: boolean) => void; readonly tap: (id: string) => void }): OnScreenKeyRow {
  const make = (cls: string): HTMLButtonElement => {
    const b = document.createElement("button"); b.type = "button"; b.className = `tb-btn ${cls}`; b.hidden = true;
    b.addEventListener("contextmenu", (ev) => ev.preventDefault());   // 手指长按不弹系统菜单
    el.appendChild(b); return b;
  };
  const holdBtn = make("osk-hold"), tapBtn = make("osk-tap");
  let holdNow: OnScreenKeyFace | null = null, tapNow: OnScreenKeyFace | null = null;
  let holding: { readonly id: string; readonly pointer: number } | null = null;
  /** 最后一次 set 给的那一份（按着的时候先记着，松开之后照它画）。 */
  let wanted: OnScreenKeyRowInput = {};
  const letGo = (): void => { if (!holding) return; const h = holding; holding = null; holdBtn.classList.remove("held"); on.hold(h.id, false); show(wanted); };
  // 手指按住钮的时候 iPad 上的笔要照常进画布（user 12-11：「我按住shift软键的时候笔点不了任何东西」；无头 Chromium 里按着钮、笔连点三个点都加选上了，差别在 iOS 的触摸）。
  //   这颗钮只做三件事、别的都不碰：① touchstart 拦下系统的默认动作（长按、拖起、放大镜这些 iOS 自己的手势不对这根手指起）；
  //   ② 不 setPointerCapture（触摸本来就隐式归按下的那个元素），这根手指的抬起、取消照样交到钮上（隐式捕获；不在 window 上听：整页只有输入模块听，守卫 test/input-listen-guard.test.ts）；
  //   ③ 手指底下的元素按着的时候不换（钮里的图标、小字不收指针，命中的永远是钮本身；字没变不重写）。2026-12-11 Claude Opus 5.5。
  holdBtn.addEventListener("touchstart", (ev) => { if (ev.cancelable) ev.preventDefault(); }, { passive: false });
  holdBtn.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();   // 不抢焦点、不起选字
    if (holding) { holding = { id: holding.id, pointer: ev.pointerId }; return; }   // 按着的时候又按一下 = 换成跟这根手指（前一根的抬起丢了也不会一直卡着）
    if (!holdNow) return;
    holding = { id: holdNow.id, pointer: ev.pointerId }; holdBtn.classList.add("held"); on.hold(holdNow.id, true);
  });
  const onPointerEnd = (ev: PointerEvent): void => { if (holding && ev.pointerId === holding.pointer) letGo(); };
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"] as const) holdBtn.addEventListener(t, onPointerEnd);
  // ④ 松开另认触摸自己的抬起（v0.23.76 起 iPad 上按着时笔能多选了，但手指松开钮弹不起来；user 12-11：「按钮卡住的时候可以多选，但是按钮弹不起来」）：
  //   拦了 touchstart、又不显式捕获之后，这根手指抬起的 pointerup 在 iOS 上没交到钮上。触摸事件一定交回按下时的那个元素：
  //   屏幕上已经没有落在钮上的手指了 = 松开。
  const onTouchEnd = (ev: TouchEvent): void => {
    if (!holding) return;
    for (const t of Array.from(ev.touches)) if (t.target instanceof Node && holdBtn.contains(t.target)) return;   // 还有手指按在钮上
    letGo();
  };
  holdBtn.addEventListener("touchend", onTouchEnd);
  holdBtn.addEventListener("touchcancel", onTouchEnd);
  tapBtn.addEventListener("pointerdown", (ev) => ev.preventDefault());   // 不抢焦点
  tapBtn.addEventListener("click", () => { if (tapNow) on.tap(tapNow.id); });
  const drawn = new Map<HTMLButtonElement, string>();
  const face = (b: HTMLButtonElement, f: OnScreenKeyFace | undefined): void => {
    b.hidden = !f;
    if (!f) return;
    b.title = f.title ?? f.label;
    const html = iconCellHtml({ label: f.label, ...(f.icon ? { icon: f.icon } : {}) });
    if (drawn.get(b) === html) return;   // 字没变不重写（按着的时候手指底下的元素不换）
    drawn.set(b, html); b.innerHTML = html;
    fitIconCellLabel(b);
  };
  /** 照这一份画（按着的那颗不归这里管：按着的时候 set 只换 tap、只在同一颗 hold 给了新字时换字）。 */
  function show(input: OnScreenKeyRowInput): void {
    holdNow = input.hold ?? null; tapNow = input.tap ?? null;
    el.hidden = !holdNow && !tapNow;   // 先露出来再量小字
    face(holdBtn, input.hold); face(tapBtn, input.tap);
  }
  const set = (input: OnScreenKeyRowInput): void => {
    wanted = input;
    if (!holding) { show(input); return; }
    if (input.hold && input.hold.id === holding.id) { holdNow = input.hold; face(holdBtn, input.hold); }   // 同一颗：换字（这一刻 Shift 的意思）
    tapNow = input.tap ?? null; face(tapBtn, input.tap);
    el.hidden = false;   // 按着的那颗一直露着
  };
  set({});
  return { set, close() { wanted = {}; letGo(); holdBtn.remove(); tapBtn.remove(); el.hidden = true; } };
}
