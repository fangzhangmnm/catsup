// app/ui/press-pulse.ts —— 判到重按时笔尖那里闪一圈（笔的设计稿第二节第 5 条；user 10-24「按下需要有笔尖的视觉反馈」）。created 2026-11-13 by Claude Opus 5.5
// 一个圈从点下的地方往外扩一下、淡掉（CSS .press-pulse，styles.css），完了自己拆掉；不挡输入（pointer-events: none）。谁该闪由输入模块的接线定（笔的驱动判到重按、这支笔报压感就闪，不问工具；输入模块施工单第 9 刀），总接线 boot.ts 把它接到这里。
// 这个圈是界面，不归三维：盖在画布上面的网页元素，不进渲染引擎，画风是像素的时候也不跟着像素化（user 2026-12-11）。颜色黄（user 12-11）。
/** 在屏幕上这一点（client 坐标）闪一圈。 */
export function pressPulse(clientX: number, clientY: number): void {
  const el = document.createElement("div");
  el.className = "press-pulse";
  el.style.left = `${clientX}px`; el.style.top = `${clientY}px`;
  const drop = (): void => el.remove();
  el.addEventListener("animationend", drop, { once: true });
  setTimeout(drop, 1000);   // 动画关着（少动画设置）或者 animationend 没来：照样拆
  document.body.appendChild(el);
}

// ---------- 在数长按（输入模块施工单第 24 刀，2026-12-11 Claude Opus 5.5）----------
// 笔重按之后停着：让人看见「在数长按」，满了 = 右键；挪开、抬起 = 收掉。计时在设备层（input-devices/long-press.ts），这里只照它交的起算、到点、作废画。
// user 12-11：「重按长按也需要一个特殊的特效，比如第二个光圈，或者干脆是第一个光圈排满」——两种都在这里：
//   fill = 第一个光圈（重按闪的那一圈，同大小、同位置）停在那里，一圈黄色沿着它慢慢排满；second = 外面另起一个大一圈的光圈排满。
//   默认 fill（施工单）；user 看过截图再定，定了就把另一种删掉。手指的长按不画（没问）。
export type LongPressLook = "fill" | "second";
export const LONG_PRESS_LOOK: LongPressLook = "fill";
let counting: HTMLElement | null = null;
/** 设备层交的「在数长按」（start / fire / cancel；坐标 client，ms = 要停多久）。 */
export function longPressRing(e: { readonly kind: "start" | "fire" | "cancel"; readonly clientX: number; readonly clientY: number; readonly ms: number }, look: LongPressLook = LONG_PRESS_LOOK): void {
  counting?.remove(); counting = null;
  if (e.kind !== "start") return;
  const size = look === "fill" ? 28 : 46, r = size / 2 - 2, c = 2 * Math.PI * r;
  const el = document.createElement("div");
  el.className = `long-press-ring ${look}`;
  el.style.left = `${e.clientX}px`; el.style.top = `${e.clientY}px`;
  el.style.width = el.style.height = `${size}px`; el.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`;
  el.style.setProperty("--lp-ms", `${e.ms}ms`); el.style.setProperty("--lp-c", `${c}`);
  el.innerHTML = `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><circle class="track" cx="${size / 2}" cy="${size / 2}" r="${r}"/><circle class="arc" cx="${size / 2}" cy="${size / 2}" r="${r}" transform="rotate(-90 ${size / 2} ${size / 2})" stroke-dasharray="${c}" stroke-dashoffset="${c}"/></svg>`;
  setTimeout(() => el.remove(), e.ms + 1000);   // 万一没收到到点 / 作废
  document.body.appendChild(el);
  counting = el;
}
