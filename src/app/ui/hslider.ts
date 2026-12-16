// hslider.ts —— 一格字段里的横滑条（field-control.ts 用；声明里写了 slider 的数值）。created 2026-12-15 by Claude Opus 5.5
// 和竖推子 vslider.ts 同一种做法（不用浏览器自带的 range，原因写在那个文件头）：按哪跳哪、拖着走、指针捕获；键盘 ← → / PageUp PageDown / Home End。
// 和它不一样的：横着、没有读数气泡（数值就在旁边）、拖着时一帧最多交一次（收的人每次可能要重算整张画），松手那一下把最后的值补交。
// 刻度 = fader-scale.ts（和推子组同一份）。轨道 = 一串颜色，或者从 0（范围里没有 0 = 最小值）填到现在的值。
import { faderScale, type FaderRange } from "./fader-scale.ts";

export interface HSliderOpts extends FaderRange {
  readonly ariaLabel: string;
  readonly value: number;
  readonly colors?: readonly string[];
  readout(v: number): string;
  /** 每动一下都叫（改旁边的数字用）。 */
  onMove(v: number): void;
  /** 交值：一帧最多一次。 */
  onInput(v: number): void;
}
/** 拖着的滑条带这个类：宿主重画前看它（field-control.ts 的 fieldEditing），拖着时把它换掉 = 指针捕获断掉。 */
export const DRAGGING_CLASS = "is-dragging";

export function createHSlider(o: HSliderOpts): HTMLElement {
  const el = document.createElement("div"); el.className = "hslider"; el.tabIndex = 0;
  el.setAttribute("role", "slider"); el.setAttribute("aria-label", o.ariaLabel); el.setAttribute("aria-valuemin", String(o.min)); el.setAttribute("aria-valuemax", String(o.max));
  const track = document.createElement("div"), thumb = document.createElement("div"); track.className = "hslider-track"; thumb.className = "hslider-thumb";
  if (o.colors) track.style.background = `linear-gradient(90deg, ${o.colors.join(", ")})`;
  else { const fill = document.createElement("div"); fill.className = "hslider-fill"; track.append(fill); }
  el.append(track, thumb);
  const scale = faderScale(o), zero = scale.toPos(o.min <= 0 && o.max >= 0 ? 0 : o.min);
  let v = o.value, sent = v, drag: number | null = null, frame = 0;
  const render = (): void => {
    const p = scale.toPos(v);
    el.style.setProperty("--p", String(p)); el.style.setProperty("--from", String(Math.min(p, zero))); el.style.setProperty("--len", String(Math.abs(p - zero)));
    el.setAttribute("aria-valuenow", String(v)); el.setAttribute("aria-valuetext", o.readout(v));
  };
  const flush = (): void => { if (frame) cancelAnimationFrame(frame); frame = 0; if (v !== sent) { sent = v; o.onInput(v); } };
  const move = (to: number): void => { if (to === v) return; v = to; render(); o.onMove(v); if (!frame) frame = requestAnimationFrame(flush); };
  const at = (clientX: number): number => { const r = el.getBoundingClientRect(), pad = thumb.offsetWidth / 2; return scale.fromPos((clientX - r.left - pad) / Math.max(1, r.width - 2 * pad)); };
  el.addEventListener("pointerdown", (e) => {
    if (drag !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault(); e.stopPropagation();
    drag = e.pointerId; el.classList.add(DRAGGING_CLASS);
    try { el.setPointerCapture(e.pointerId); } catch { /* 指针已经没了：松手靠这根上的 pointerup */ }
    el.focus({ preventScroll: true }); move(at(e.clientX));
  });
  el.addEventListener("pointermove", (e) => { if (drag === e.pointerId) move(at(e.clientX)); });
  const end = (e: PointerEvent): void => { if (drag !== e.pointerId) return; drag = null; el.classList.remove(DRAGGING_CLASS); flush(); };
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.addEventListener(t, end);
  el.addEventListener("keydown", (e) => {
    const far = e.key === "PageUp" || e.key === "PageDown";
    const dir = e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "PageUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" || e.key === "PageDown" ? -1 : 0;
    if (!dir && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault(); e.stopPropagation();
    let to = e.key === "Home" ? o.min : e.key === "End" ? o.max : v;
    if (dir) for (let i = 0; i < (far ? 10 : 1); i++) to = scale.step(to, dir as 1 | -1);
    move(to);
  });
  render();
  return el;
}
