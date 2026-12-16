// src/app/ui/fader-bank.ts —— 界面小部件「推子组」（模式工具的推子组 = 大推子，用语规范 H34）：左栏右边一张竖着的卡片，里面几根竖推子。
// created 2026-12-12 by Claude Opus 5.5（绘制工单第 19 刀）。只吃自己的输入和回调，不认识交互内核、工具、配置。
// · 一根推子 = 交来的一个元素（预制块「竖推子」field-controls/fader.ts，由叫的人经宿主挂；UI 预制件工单第 1 刀，2026-12-16 Claude Fable 5.2）。这里只管卡片：排、藏、「…」。
// · 默认露前 SHOWN 根，多了的收在卡片最下面的「…」里，点开全露（user 12-12「默认两根、『…』展开更多」）。
// · 一根都没有 = 整张卡片不在（不吃视口）。已经在位置上的元素不动（挪一下节点 = 浏览器放掉指针捕获，推着的推子就断了）。
import { iconHtml } from "./icon.ts";

/** 一根推子：键、它的元素。 */
export interface Fader { readonly key: string; readonly el: HTMLElement }
export interface FaderBankInput { readonly faders: readonly Fader[]; /** 「…」展开着。 */ readonly open: boolean }
export interface FaderBank { set(input: FaderBankInput): void; close(): void }
/** 不展开时露几根。 */
export const SHOWN = 2;

export function mountFaderBank(parent: HTMLElement, on: { readonly toggle: (open: boolean) => void }): FaderBank {
  const card = document.createElement("div"); card.className = "fader-bank"; card.hidden = true; card.setAttribute("role", "group"); card.setAttribute("aria-label", "推子组");
  const more = document.createElement("button"); more.type = "button"; more.className = "fader-more"; more.innerHTML = iconHtml("more", { size: 16 });
  more.addEventListener("pointerdown", (e) => e.preventDefault());   // 不抢焦点
  let now: FaderBankInput = { faders: [], open: false };
  more.addEventListener("click", () => on.toggle(!now.open));
  card.append(more);
  parent.appendChild(card);
  function set(input: FaderBankInput): void {
    now = input;
    const keep = new Set(input.faders.map((f) => f.el));
    for (const c of [...card.children]) if (c !== more && !keep.has(c as HTMLElement)) c.remove();
    input.faders.forEach((f, i) => {
      if (card.children[i] !== f.el) card.insertBefore(f.el, card.children[i] ?? more);   // 照交来的先后排；已经在位置上就不动
      f.el.hidden = !input.open && i >= SHOWN;
      f.el.dataset.fader = f.key;
    });
    more.hidden = input.faders.length <= SHOWN;
    more.classList.toggle("is-open", input.open);
    more.title = input.open ? "收起多的推子" : `还有 ${input.faders.length - SHOWN} 根推子`;
    card.hidden = input.faders.length === 0;
  }
  return { set, close() { card.remove(); } };
}
