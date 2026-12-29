// src/user-space/ui-adapter/layer-path.ts —— 顶栏下面那一行路径（2026-12-14，Claude Opus 5.5；user 12-14：「最上面一栏下面要显示一行当前层次的路径」）。
// 画在页面上现成的面包屑那一格（index.html 的 #crumbs，老程序 10-25 立的「进组时的面包屑」，新程序之前一直藏着）：不是新的界面元素。
// 这里只做翻译：display.layerPath 变了 → 重画一串段；点了外面的一段 → ui.act(那一段的 id)。每一段是哪一层、点了退到哪在交互那一侧（src/user-space/interaction/layer-path.ts）。
// 放不下的时候怎么省地方（排版的记忆，只在这里；user 12-14：「路径太长的中间...的机制，以及物体名太长优先显示什么」）：
//   · 名字太长：中间省略——开头和结尾各留一截、中间换成「…」，结尾多留一点（user 12-14：「开头还是结尾 哥布林1 哥布林2 哥布林boss」：
//     开头一样、区别在结尾的名字只露开头就分不出来）；悬停看全名。一段最宽多少在 styles.css 的 .crumb-label（现在这一层露得最多）。
//   · 整行放不下：最外面一层、上一层、现在这一层三段永远露着；中间的从外往里一段一段折进一个「…」，点「…」= 列出折掉的那几层（多级菜单），选一层 = 退到那一层。
//     先折中间的段，折完还放不下才靠名字截断。放不下 = 这一行量出来比它能占的宽（窗口变了重新量）。
//   · 没有单独的「回到上一层」钮：倒数第二段就是上一层、永远露着（user 12-14 问过，统筹的看法是省地方，user 没要）。
import { englishUI, uiText } from "../../controller/ui-language.ts";
import { iconHtml } from "../../app/ui/icon.ts";
import { toggleNavMenuPopup } from "../../app/ui/nav-menu.ts";
import type { InteractionActionItem, InteractionUiInterface } from "../interaction/ui-interface.ts";
import type { AdapterPart } from "./part.ts";

/** 中间省略：span 里放不下 full = 开头 + 「…」+ 结尾，留的字尽量多，结尾占六成（编号、后缀多在结尾）。span 要已经在页面上（量宽度）。 */
function fitMiddle(span: HTMLElement, full: string): void {
  span.textContent = full;
  if (span.scrollWidth <= span.clientWidth + 1) return;
  const chars = [...full];   // 照字算，不拆开代理对
  const cut = (k: number): string => { const tail = Math.ceil(k * 0.6), head = k - tail; return chars.slice(0, head).join("") + "…" + chars.slice(chars.length - tail).join(""); };
  let lo = 1, hi = chars.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; span.textContent = cut(mid); if (span.scrollWidth <= span.clientWidth + 1) lo = mid; else hi = mid - 1; }
  span.textContent = cut(lo);
}
const sep = (): HTMLElement => { const s = document.createElement("span"); s.className = "crumb-sep"; s.textContent = "›"; return s; };

export function layerPathPart(ui: InteractionUiInterface, el: HTMLElement): AdapterPart {
  const tc = ui.cursor();
  let shown = "", items: readonly InteractionActionItem[] = [];
  const segment = (it: InteractionActionItem): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button"; b.className = `crumb${it.state === "on" ? " current" : ""}`;
    b.innerHTML = `${it.icon ? iconHtml(it.icon) : ""}<span class="crumb-label"></span>`;
    b.title = it.state === "on" ? it.label : `${it.label}（${it.tip ?? uiText("退到这一层", "Go to this level")}）`;   // 名字被截了也看得到全名
    if (it.state !== "on") b.addEventListener("click", () => ui.act(it.id));
    return b;
  };
  /** 折掉 [1, 1 + folded) 这几段：画一遍。 */
  const paint = (folded: number): void => {
    el.replaceChildren();
    items.forEach((it, i) => {
      if (folded > 0 && i >= 1 && i < 1 + folded) {
        if (i === 1) {
          const hidden = items.slice(1, 1 + folded), more = document.createElement("button");
          more.type = "button"; more.className = "crumb crumb-more"; more.textContent = "…"; more.title = (englishUI ? `${hidden.length} more levels` : `还有 ${hidden.length} 层`);
          more.addEventListener("click", () => toggleNavMenuPopup({ anchor: more, bands: [], place: "below", onPick: (id) => ui.act(id),
            rows: hidden.map((h) => ({ id: h.id, label: h.label, ...(h.icon ? { icon: h.icon } : {}), tip: uiText("退到这一层", "Go to this level") })) }));
          el.append(sep(), more);
        }
        return;
      }
      if (i > 0) el.appendChild(sep());
      const b = segment(it);
      el.appendChild(b);
      fitMiddle(b.querySelector<HTMLElement>(".crumb-label")!, it.label);
    });
  };
  /** 先全画；放不下就从外往里多折一段，直到放得下或者中间都折完了（最外面一层、上一层、现在这一层不折）。 */
  const fit = (): void => {
    if (el.hidden) return;
    const most = Math.max(0, items.length - 3);
    for (let folded = 0; folded <= most; folded++) {
      paint(folded);
      if (el.scrollWidth <= el.clientWidth + 1) return;
    }
  };
  const draw = (): void => {
    const next = ui.display.layerPath, sig = JSON.stringify(next);
    if (sig === shown) return;
    shown = sig;
    items = next ?? [];
    el.hidden = next === null;
    fit();
  };
  window.addEventListener("resize", fit);   // 这一行最宽能占多少只跟窗口宽走（.hud-topstack 的 max-width）
  draw();
  return {
    sync() { const f = tc.take(); if (f && !f.has("layerPath")) return; draw(); },
    close() { tc.close(); window.removeEventListener("resize", fit); el.replaceChildren(); el.hidden = true; },
  };
}
