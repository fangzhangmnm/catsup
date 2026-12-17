// hslider.ts —— 横滑条（预制块「横滑条」field-controls/slider.ts 用）。created 2026-12-15 by Claude Opus 5.5
// 和竖推子 vslider.ts 同一种做法（不用浏览器自带的 range，原因写在那个文件头）：按哪跳哪、拖着走、指针捕获；键盘 ← → ↑ ↓ / PageUp PageDown / Home End。
// 键盘（输入模块施工单第 30 刀，2026-12-17 Claude Opus 5.5）：不在元素上听、不要焦点，要的键声明在 keyboard 里，由输入闸送（预制块的合同）。
// 和它不一样的：横着、没有读数气泡（数值就在旁边）。
// 交值（UI 预制件工单第 1 刀，2026-12-16 Claude Fable 5.2）：每动一下交一次、带「手还没松」；松手、松开方向键那一下再交一次「定了」。「一帧最多交一次」归预制块的宿主，这里不管。
// 刻度 = fader-scale.ts（和推子组同一份）。轨道 = 一串颜色，或者从 0（范围里没有 0 = 最小值）填到现在的值。
import type { BlockKeys } from "../../user-space/input-abstraction/index.ts";
import { faderScale, type FaderRange } from "./fader-scale.ts";

export interface HSliderOpts extends FaderRange {
  readonly ariaLabel: string;
  readonly value: number;
  readonly colors?: readonly string[];
  readout(v: number): string;
  /** 交值。changing = 手还没松（拖着、按着方向键）。 */
  onInput(v: number, changing: boolean): void;
}
export interface HSlider { readonly el: HTMLElement; readonly keyboard: BlockKeys; /** 外面来的值（没在拖的时候叫）。 */ set(v: number): void; dragging(): boolean }
/** 拖着的滑条带这个类（样式用）。 */
export const DRAGGING_CLASS = "is-dragging";

export function createHSlider(o: HSliderOpts): HSlider {
  const el = document.createElement("div"); el.className = "hslider";
  el.setAttribute("role", "slider"); el.setAttribute("aria-label", o.ariaLabel); el.setAttribute("aria-valuemin", String(o.min)); el.setAttribute("aria-valuemax", String(o.max));
  const track = document.createElement("div"), thumb = document.createElement("div"); track.className = "hslider-track"; thumb.className = "hslider-thumb";
  if (o.colors) track.style.background = `linear-gradient(90deg, ${o.colors.join(", ")})`;
  else { const fill = document.createElement("div"); fill.className = "hslider-fill"; track.append(fill); }
  el.append(track, thumb);
  const scale = faderScale(o), zero = scale.toPos(o.min <= 0 && o.max >= 0 ? 0 : o.min);
  let v = o.value, drag: number | null = null, open = false;   // open = 交过「手还没松」、还没交「定了」
  const render = (): void => {
    const p = scale.toPos(v);
    el.style.setProperty("--p", String(p)); el.style.setProperty("--from", String(Math.min(p, zero))); el.style.setProperty("--len", String(Math.abs(p - zero)));
    el.setAttribute("aria-valuenow", String(v)); el.setAttribute("aria-valuetext", o.readout(v));
  };
  const settle = (): void => { if (!open) return; open = false; o.onInput(v, false); };
  const move = (to: number): void => { if (to === v) return; v = to; render(); open = true; o.onInput(v, true); };
  const at = (clientX: number): number => { const r = el.getBoundingClientRect(), pad = thumb.offsetWidth / 2; return scale.fromPos((clientX - r.left - pad) / Math.max(1, r.width - 2 * pad)); };
  el.addEventListener("pointerdown", (e) => {
    if (drag !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault(); e.stopPropagation();
    drag = e.pointerId; el.classList.add(DRAGGING_CLASS);
    try { el.setPointerCapture(e.pointerId); } catch { /* 指针已经没了：松手靠这根上的 pointerup */ }
    move(at(e.clientX));
  });
  el.addEventListener("pointermove", (e) => { if (drag === e.pointerId) move(at(e.clientX)); });
  const end = (e: PointerEvent): void => { if (drag !== e.pointerId) return; drag = null; el.classList.remove(DRAGGING_CLASS); settle(); };
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.addEventListener(t, end);
  const keyboard: BlockKeys = { keys: ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"], key(e) {
    if (e.kind === "up") { if (drag === null) settle(); return; }
    const far = e.key === "PageUp" || e.key === "PageDown";
    const dir = e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "PageUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" || e.key === "PageDown" ? -1 : 0;
    let to = e.key === "Home" ? o.min : e.key === "End" ? o.max : v;
    if (dir) for (let i = 0; i < (far ? 10 : 1); i++) to = scale.step(to, dir as 1 | -1);
    move(to);
  } };
  render();
  return { el, keyboard, set(to) { if (to === v) return; v = to; render(); }, dragging: () => drag !== null };
}
