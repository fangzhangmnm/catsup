// src/app/ui/icon-grid.ts —— 图标格子：几栏，每栏一行四格；一格 = 图标 + 下面小字 + 右上角快捷键（user 2026-12-02「图标下面小字，右上快捷键」）。
// created 2026-12-02 by Claude Opus 5.5（胶囊 src/app/ui/capsule.ts 退役，右键弹出换成它；版面草图 ai-docs/20261202-context-menu-layout.svg）。
// 对外只有 mountIconGrid：交几栏格子 + 点了谁（onPick(id)）。
//   · 一格带 children = 点开弹出菜单（./popup-menu.ts；菜单里的一行再带 children = 一层子菜单，popup-menu 只认一层）。
//   · null = 空位：占着位置、看不见（后面的格子不挪位置）。
//   · recommended = 推荐格（换个底色）。
//   · 名字放不下 = 一档一档缩字号（最小 8.5px），还放不下再收字距（user 12-02「字放不下可以小字号之类的，以后英文可以减字宽字号」）。
//   · 图标名在页面的 sprite 里没有 = 画一个虚线框，里面放名字的第一个字（等图标库画）。
// 格子不认识工具、命令、选区：项的意思和点了做什么全归调用的人（适配器的 src/user-space/ui-adapter/context-popup.ts）。
import { iconHtml } from "./icon.ts";
import { openPopupMenu, type PopupMenuItem } from "./popup-menu.ts";

export interface IconGridCell {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
  readonly hint?: string;
  readonly recommended?: boolean;
  /** 有 = 点开弹出这几行。 */
  readonly children?: readonly PopupMenuItem<string>[];
  /** 有 = 点开在旁边再出一块同样的格子（「更多编辑」；user 12-02「更多编辑也应该是图形化菜单」）。 */
  readonly grid?: readonly IconGridCell[];
}
export interface IconGridBand {
  readonly title: string;
  readonly cells: readonly (IconGridCell | null)[];
}
export interface IconGridHandle {
  readonly el: HTMLElement;
  dispose(): void;
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hasIcon = (name: string): boolean => document.getElementById(name) instanceof SVGSymbolElement;

export function mountIconGrid(host: HTMLElement, spec: { readonly bands: readonly IconGridBand[]; onPick(id: string): void }): IconGridHandle {
  const el = panel(host, spec.bands, spec.onPick, null);
  return { el, dispose: () => { el.remove(); host.querySelectorAll(".icon-grid-sub").forEach((x) => x.remove()); } };
}
/** 一块格子。sub = 这一块是从哪一格点开的（null = 最外面那一块）。 */
function panel(host: HTMLElement, bands: readonly IconGridBand[], onPick: (id: string) => void, sub: HTMLElement | null): HTMLElement {
  const el = document.createElement("div");
  el.className = "icon-grid" + (sub ? " icon-grid-sub" : "");
  host.appendChild(el);
  for (const band of bands) {
    const title = document.createElement("div");
    title.className = "icon-grid-title";
    title.textContent = band.title;
    el.appendChild(title);
    const grid = document.createElement("div");
    grid.className = "icon-grid-cells";
    el.appendChild(grid);
    for (const c of band.cells) {
      if (!c) { const gap = document.createElement("div"); gap.className = "icon-grid-gap"; grid.appendChild(gap); continue; }
      const b = document.createElement("button");
      b.type = "button";
      b.className = "icon-grid-cell" + (c.recommended ? " is-rec" : "") + (c.children || c.grid ? " has-children" : "");
      b.title = c.hint ? `${c.label}（${c.hint}）` : c.label;
      b.setAttribute("aria-label", c.label);
      const ico = c.icon && hasIcon(c.icon) ? iconHtml(c.icon) : `<span class="icon-grid-missing">${esc([...c.label][0] ?? "?")}</span>`;
      b.innerHTML = `${ico}<span class="icon-grid-label">${esc(c.label)}${c.children || c.grid ? " ›" : ""}</span>${c.hint ? `<span class="icon-grid-key">${esc(c.hint)}</span>` : ""}`;
      b.addEventListener("click", () => {
        if (c.grid) { openSub(host, el, b, c, onPick); return; }
        if (c.children) { openPopupMenu<string>({ anchor: b, side: "right", items: () => [...c.children!], onPick: (id) => onPick(id) }); return; }
        onPick(c.id);
      });
      grid.appendChild(b);
      fitLabel(b.querySelector<HTMLElement>(".icon-grid-label")!);
    }
  }
  return el;
}
/** 点开「更多 ›」：旁边出一块格子（再点一次 = 收起）。贴在外面那一块的右边，放不下贴左边；顶和点的那一格对齐，放不下往上挪。host 要是定位过的（.ctx-pop 是 fixed）。 */
function openSub(host: HTMLElement, from: HTMLElement, cellEl: HTMLElement, c: IconGridCell, onPick: (id: string) => void): void {
  const was = host.querySelector<HTMLElement>(".icon-grid-sub");
  was?.remove();
  if (was && was.dataset.from === c.id) return;
  const sub = panel(host, [{ title: c.label, cells: c.grid! }], onPick, cellEl);
  sub.dataset.from = c.id;
  const hr = host.getBoundingClientRect(), fr = from.getBoundingClientRect(), cr = cellEl.getBoundingClientRect(), w = sub.offsetWidth, h = sub.offsetHeight;
  const right = fr.right + 6 + w <= innerWidth - 4;
  sub.style.left = `${(right ? fr.right + 6 : fr.left - 6 - w) - hr.left}px`;
  sub.style.top = `${Math.max(4, Math.min(cr.top, innerHeight - 4 - h)) - hr.top}px`;
}

/** 名字放不下这一格：先缩字号（每次 0.5px，最小 8.5px），还放不下再收字距。要已经挂在页面上才量得出来。 */
function fitLabel(l: HTMLElement): void {
  let size = parseFloat(getComputedStyle(l).fontSize) || 10.5;
  while (l.scrollWidth > l.clientWidth + 0.5 && size > 8.5) { size -= 0.5; l.style.fontSize = `${size}px`; }
  if (l.scrollWidth > l.clientWidth + 0.5) l.style.letterSpacing = "-0.06em";
}
