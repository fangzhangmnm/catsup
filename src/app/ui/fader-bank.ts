// src/app/ui/fader-bank.ts —— 界面小部件「推子组」（模式工具的推子组 = 大推子，用语规范 H34）：左栏右边一张竖着的卡片，里面几根竖推子。
// created 2026-12-12 by Claude Opus 5.5（绘制工单第 19 刀）。只吃自己的输入和回调，不认识交互内核、工具、配置。
// · 一根推子 = 自己画的竖滑条（vslider.ts，WeebPaint 左栏笔粗那根的同款：按哪跳哪、拖着走、读数气泡）+ 下面一行小字（选项的名字）。
// · 刻度和 quantize = fader-scale.ts（照 WeebPaint 的笔粗）。物理量（米）的读数照用户选的单位（units.ts，和工具仪表盘那一格同一份）。
// · 默认露前 SHOWN 根，多了的收在卡片最下面的「…」里，点开全露（user 12-12「默认两根、『…』展开更多」）。
// · 一根都没有 = 整张卡片不在（不吃视口）。推子按键名认：同一根推子换了值只重画，拖着的时候不会被换掉。
import { mountVSlider, type VSlider } from "./vslider.ts";
import { faderScale, type FaderScale } from "./fader-scale.ts";
import { readoutQuantity } from "../../controller/units.ts";
import type { NumberOption } from "../../controller/tool-options.ts";
import { iconHtml } from "./icon.ts";

/** 一根推子：键、声明（数值的选项）、现在的值、是不是空心（只管这一下）。 */
export interface Fader { readonly key: string; readonly def: NumberOption; readonly value: number; readonly once?: boolean }
export interface FaderBankInput { readonly faders: readonly Fader[]; /** 「…」展开着。 */ readonly open: boolean }
export interface FaderBank { set(input: FaderBankInput): void; close(): void }
/** 不展开时露几根。 */
export const SHOWN = 2;

const readout = (f: Fader): string => `${f.def.label} ${f.def.quantity ? readoutQuantity(f.value, f.def.quantity) : `${f.value}${f.def.unit ?? ""}`}`;

export function mountFaderBank(parent: HTMLElement, on: { readonly change: (key: string, v: number) => void; readonly toggle: (open: boolean) => void }): FaderBank {
  const card = document.createElement("div"); card.className = "fader-bank"; card.hidden = true; card.setAttribute("role", "group"); card.setAttribute("aria-label", "推子组");
  const more = document.createElement("button"); more.type = "button"; more.className = "fader-more"; more.innerHTML = iconHtml("more", { size: 16 });
  more.addEventListener("pointerdown", (e) => e.preventDefault());   // 不抢焦点
  let now: FaderBankInput = { faders: [], open: false };
  more.addEventListener("click", () => on.toggle(!now.open));
  card.append(more);
  parent.appendChild(card);
  const slots = new Map<string, { wrap: HTMLElement; label: HTMLElement; slider: VSlider; scale: FaderScale; def: NumberOption }>();
  const current = (key: string): Fader | undefined => now.faders.find((f) => f.key === key);
  const slotOf = (f: Fader) => {
    const had = slots.get(f.key);
    if (had && had.def === f.def) return had;
    if (had) { had.wrap.remove(); slots.delete(f.key); }
    const wrap = document.createElement("div"); wrap.className = "fader"; wrap.dataset.fader = f.key;
    const scale = faderScale(f.def);
    const slider = mountVSlider(wrap, {
      ariaLabel: f.def.label,
      value: () => current(f.key)?.value ?? f.value,
      toPos: scale.toPos, fromPos: scale.fromPos, step: scale.step,
      readout: (v) => { const c = current(f.key) ?? f; return readout({ ...c, value: v }); },
      onInput: (v) => { const c = current(f.key); if (c && c.value !== v) on.change(f.key, v); },
    });
    const label = document.createElement("span"); label.className = "fader-label"; label.setAttribute("aria-hidden", "true");
    wrap.append(label);
    const s = { wrap, label, slider, scale, def: f.def };
    slots.set(f.key, s);
    return s;
  };
  function set(input: FaderBankInput): void {
    now = input;
    const keep = new Set(input.faders.map((f) => f.key));
    for (const [k, s] of slots) if (!keep.has(k) && !s.slider.dragging()) { s.wrap.remove(); slots.delete(k); }
    input.faders.forEach((f, i) => {
      const s = slotOf(f);
      if (card.children[i] !== s.wrap) card.insertBefore(s.wrap, card.children[i] ?? more);   // 照交来的先后排；已经在位置上就不动（挪一下节点 = 浏览器放掉指针捕获，拖着的推子就断了）
      s.wrap.hidden = !input.open && i >= SHOWN;
      s.wrap.classList.toggle("once", !!f.once);
      s.label.textContent = f.def.label;
      s.wrap.title = readout(f);
      s.slider.render();
    });
    more.hidden = input.faders.length <= SHOWN;
    more.classList.toggle("is-open", input.open);
    more.title = input.open ? "收起多的推子" : `还有 ${input.faders.length - SHOWN} 根推子`;
    card.hidden = input.faders.length === 0;
  }
  return { set, close() { card.remove(); slots.clear(); } };
}
