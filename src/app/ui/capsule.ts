// src/app/ui/capsule.ts —— 胶囊：一张表生成一排圆的图标钮（UX 表第 4 件，原上岸表第 128 件；照 WeebPaint src/ui/context-toolbar.ts 的工厂那一半）。
// created 2026-11-30 by Claude Opus 5.5。user 11-30：「选择相关的变成...放在胶囊里面，子菜单系统我们系统的设计一下，但先看有没有做，以及参考一下weebpaint」→「深模块计划记账」；
//   「胶囊最左边最右边是-+」。
// 对外只有 mountCapsule：交一张表（图标钮 / 带变体的钮 / 分隔）+「…」里固定放的几行 + 点了谁（onPick(id)）。别的都在这里面：
//   ① 「…」是胶囊自带的：有固定的几行、或者有钮折了进去，就有它；它永远排在钉在末尾的钮前面（− … + 的 +）。
//   ② 放不下（宽过 maxWidth）= 没钉住的钮按 foldPriority 从大到小折进「…」（缺省按位置：越靠右越先折）；钉住的（pin）永远不折。折进去的排在「…」最上面，和固定的几行之间一条分隔。
//   ③ 带变体的钮（variants）= 角上小三角，点开弹出菜单；折进「…」后变成它的一层子菜单。同一颗钮只冒出一种弹出（WeebPaint ADR-0012 修订 ③）。
//   ④ 弹出菜单和子菜单只走 ./popup-menu.ts（子菜单的壳 ./choice-layer.ts）；子菜单只有一层（popup-menu 只认一层）：折进「…」的变体钮，它的变体里再带的 children 不看。
// host 要已经挂在页面上（量宽度才量得出来；没挂上 = 量出 0，一颗都不折）。
// 胶囊不认识工具、命令、选区：项的意思和点了做什么全归调用的人（适配器的 src/user-space/ui-adapter/context-popup.ts）。放在哪、什么时候关也归调用的人。
import { iconHtml } from "./icon.ts";
import { openPopupMenu, type PopupMenuItem } from "./popup-menu.ts";

export type CapsuleItem =
  | { readonly kind: "sep" }
  | {
      readonly kind: "button";
      readonly id: string;
      readonly icon: string;
      readonly label: string;
      readonly hint?: string;
      readonly disabled?: boolean;
      /** 钉在哪一头、永远不折（user 11-30「胶囊最左边最右边是-+」）。 */
      readonly pin?: "start" | "end";
      /** 放不下时谁先折（大 = 先折）；缺省 = 位置（越靠右越先折）。 */
      readonly foldPriority?: number;
      /** 有 = 带变体的钮：点开弹出这几行（一层；行里的 children 不看）。 */
      readonly variants?: readonly PopupMenuItem<string>[];
    };
export interface CapsuleSpec {
  readonly items: readonly CapsuleItem[];
  /** 「…」里固定放的几行（可以带一层子菜单）。 */
  readonly more?: readonly PopupMenuItem<string>[];
  /** 「…」那颗钮的名字（无障碍名 / 悬停提示）。 */
  readonly moreLabel?: string;
  /** 点了一颗钮、或者弹出菜单里的一行（id 照表里的；钮本身带变体的不叫，点的是它弹出来的那一行）。 */
  onPick(id: string): void;
  /** 胶囊最宽多少（CSS 像素）；缺省 = 窗口宽减两边各 8。 */
  readonly maxWidth?: number;
}
export interface CapsuleHandle {
  readonly el: HTMLElement;
  dispose(): void;
}
type Btn = Extract<CapsuleItem, { kind: "button" }>;

/** 放不下时先折哪几颗（纯函数）：没钉住的钮按 foldPriority 大的先、缺省按位置靠右的先，一颗一颗折，直到 fits(剩下的) 为真或者没得折。交回折掉的那些（按表里原来的先后）。 */
export function foldPlan(items: readonly CapsuleItem[], fits: (folded: ReadonlySet<Btn>) => boolean): Btn[] {
  const btns = items.filter((x): x is Btn => x.kind === "button");
  const order = btns.map((b, i) => ({ b, key: b.foldPriority ?? i })).filter((x) => !x.b.pin).sort((p, q) => q.key - p.key).map((x) => x.b);
  const folded = new Set<Btn>();
  for (const b of order) { if (fits(folded)) break; folded.add(b); }
  return btns.filter((b) => folded.has(b));
}

export function mountCapsule(host: HTMLElement, spec: CapsuleSpec): CapsuleHandle {
  const el = document.createElement("div");
  el.className = "capsule";
  el.setAttribute("role", "toolbar");
  host.appendChild(el);
  const menuRow = (b: Btn): PopupMenuItem<string> => ({ id: b.id, label: b.label, ...(b.icon ? { icon: b.icon } : {}), ...(b.hint ? { hint: b.hint } : {}), ...(b.disabled ? { disabled: true } : {}),
    ...(b.variants ? { children: b.variants.map((v) => ({ ...v, children: undefined })) } : {}) });
  const button = (b: Btn): HTMLButtonElement => {
    const e = document.createElement("button");
    e.type = "button"; e.className = "tb-btn" + (b.variants ? " has-variants" : ""); e.disabled = !!b.disabled;
    e.title = b.hint ? `${b.label}（${b.hint}）` : b.label; e.setAttribute("aria-label", b.label);
    e.innerHTML = iconHtml(b.icon);
    const vs = b.variants;
    e.addEventListener("click", vs ? () => { openPopupMenu<string>({ anchor: e, items: () => vs.map((v) => ({ ...v, children: undefined })), onPick: (id) => spec.onPick(id) }); } : () => spec.onPick(b.id));
    return e;
  };
  const render = (folded: ReadonlySet<Btn>): void => {
    el.textContent = "";
    const shown = spec.items.filter((x) => x.kind === "sep" || !folded.has(x));
    // 分隔：开头、结尾、连着的两条都不画
    const kept = shown.filter((x, i) => x.kind !== "sep" || (i > 0 && i < shown.length - 1 && shown[i - 1].kind !== "sep"));
    const head = kept.filter((x) => x.kind === "button" && x.pin === "start");
    const tail = kept.filter((x) => x.kind === "button" && x.pin === "end");
    const mid = kept.filter((x) => !(x.kind === "button" && x.pin));
    const foldedRows = spec.items.filter((x): x is Btn => x.kind === "button" && folded.has(x)).map(menuRow);
    const fixed = spec.more ?? [];
    const moreRows = (): PopupMenuItem<string>[] => [...foldedRows, ...fixed.map((r, i) => (i === 0 && foldedRows.length ? { ...r, separatorBefore: true } : r))];
    for (const x of [...head, ...mid]) el.appendChild(x.kind === "sep" ? sep() : button(x));
    if (foldedRows.length || fixed.length) {
      const mm = document.createElement("button");
      mm.type = "button"; mm.className = "tb-btn capsule-more"; mm.title = spec.moreLabel ?? "更多"; mm.setAttribute("aria-label", spec.moreLabel ?? "更多"); mm.innerHTML = iconHtml("more");
      mm.addEventListener("click", () => { openPopupMenu<string>({ anchor: mm, items: moreRows, onPick: (id) => spec.onPick(id) }); });
      el.appendChild(mm);
    }
    for (const x of tail) el.appendChild(button(x as Btn));
  };
  const sep = (): HTMLElement => { const s = document.createElement("span"); s.className = "capsule-sep"; s.setAttribute("aria-hidden", "true"); return s; };
  const maxW = (): number => spec.maxWidth ?? Math.max(0, innerWidth - 16);
  const folded = new Set(foldPlan(spec.items, (f) => { render(f); return el.scrollWidth <= maxW(); }));
  render(folded);
  return { el, dispose() { el.remove(); } };
}
