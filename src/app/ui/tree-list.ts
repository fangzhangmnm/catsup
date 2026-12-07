// app/ui/tree-list.ts —— 树形列表：一行一行带深度的东西，小三角、图标、名字、「×N」、行尾的格子、行内改名、拖。界面零件（结构件），不认识三维，也不认识交互的接口。
// created 2026-12-06 by Claude Fable 5.2。讨论 ai-docs/talks/20261206-hierarchy-window-architecture.md。
// user 11-11：「如果是树形列表控件的话，它应该归 UI elements 管，而不是 panels 管……相当于两个面板是不同的 panel，但是 tree view 应该是个 UI element」
//   「我们的物体层级面板和涂层面板，它们要不要是一个同一个东西的抽象」。所以写成以后能搬进 @internal/workbench-elements 的样子：只吃自己的输入和回调，
//   import 只有图标和树的拖拽（./tree-drag.ts，同样不认识三维）。搬进库是之后单独的一步。
// 输入 = 展开之后的每一行（照显示的先后；展开着哪些归宿主，这里不记）；回调 = 人在一行上做了什么，原样带着行的 id 交回。
// 这里自己拿着的只有：正在改名的那一行、拖到一半的样子、正在闪的几行（记号 fresh 第一次出现在一行上 = 闪一下、滚到看得见；
//   闪到一半整份重画了照样接着闪完，动画的时间由这里记，2026-12-07）。
// 手势：点一行 = tap（clicks = 连着第几下）；点小三角 / 「×N」/ 行尾的格子各是各的回调；选着的那一行、现在在的这一层那一行上有一颗笔 = 在行上改名（回车 = 改，Esc、点到外面 = 不改）；
//   拖 = tree-drag.ts（鼠标挪 4 像素起拖、手指长按起拖；一行中间 = 放进去，两行之间的缝 = 插入）。
// 没做的：只画看得见的行（现在行变了整份重画）；键盘上下走。
import { iconHtml } from "./icon.ts";
import { attachTreeDrag, type TreeDrop } from "./tree-drag.ts";

export interface TreeListCell { readonly id: string; readonly icon: string; readonly label: string }
export interface TreeListRow {
  readonly id: string;
  readonly depth: number;
  readonly label: string;
  /** 没起名：淡色等宽。 */
  readonly unnamed?: boolean;
  readonly icon?: string;
  /** 小三角；没有孩子 = null。 */
  readonly caret: "open" | "closed" | null;
  /** 样子的记号：selected / here / hidden / band / fresh（刚出现的：闪一下、滚到看得见）。不认识的不画。 */
  readonly marks: readonly string[];
  /** 「×N」那颗钮：n = 几份、open = 摊开着。 */
  readonly count?: { readonly n: number; readonly open: boolean };
  readonly cells: readonly TreeListCell[];
  readonly rename: boolean;
  readonly drag: boolean;
}
export interface TreeListInput {
  readonly rows: readonly TreeListRow[];
  /** 拖的时候落点最浅到第几层。 */
  readonly minDragDepth: number;
}
export interface TreeListCallbacks {
  tap(row: string, how: { readonly clicks: number; readonly shift: boolean; readonly ctrl: boolean }): void;
  expand(row: string, open: boolean): void;
  count(row: string): void;
  cell(row: string, cell: string): void;
  rename(row: string, name: string): void;
  /** 拖到了 parent 那一行底下、before 那一行前面（null = 排最后）。 */
  drop(row: string, parent: string, before: string | null): void;
}
export interface TreeList { set(input: TreeListInput): void; close(): void }

const ROW_PAD = 4, INDENT = 14, CARET_W = 24;   // 行左边距 / 一层缩进 / 小三角宽（含间隙）：拖拽的插入线按它们画
const MARK_CLASS: Readonly<Record<string, string>> = { selected: "is-selected", here: "is-here", hidden: "is-hidden", band: "in-band" };
/** 闪一下多久（毫秒），和 styles.css 里 .tree-row.is-fresh 的动画一样长。 */
const FLASH_MS = 1200;

/** 装进 host（一个会被这里清空、重画的元素）。scroller = 行多了由谁滚（缺 = host）。 */
export function mountTreeList(host: HTMLElement, cb: TreeListCallbacks, opts: { readonly scroller?: HTMLElement } = {}): TreeList {
  host.classList.add("tree-pane"); host.setAttribute("role", "tree");
  let input: TreeListInput = { rows: [], minDragDepth: 0 };
  /** 正在改名的那一行（改名当中行变了 = 先不重画，改完再画）。 */
  let renaming: string | null = null, pending = false;
  /** 正在闪的行 → 开始闪的时刻；上一份输入里带着 fresh 的行（只有新带上的才起闪）。 */
  const flashing = new Map<string, number>();
  let freshBefore = new Set<string>();
  /** 下一次画完要滚到看得见的那一行。 */
  let scrollTo: string | null = null;
  const rowAt = (el: Element | null): TreeListRow | undefined => { const r = el?.closest<HTMLElement>(".tree-row"); return r ? input.rows.find((x) => x.id === r.dataset.key) : undefined; };

  const detach = attachTreeDrag(host, {
    rowSelector: ".tree-row", indent: INDENT, lineLeft: ROW_PAD + CARET_W, scroller: opts.scroller ?? host,
    get minDepth() { return input.minDragDepth; },
    rows: () => input.rows,
    canDrag: (i) => renaming === null && input.rows[i]?.drag === true,
    onDrop: (i, d: TreeDrop) => {
      const row = input.rows[i], parent = input.rows[d.parent];
      if (!row || !parent) return;   // 最外层没有父亲的那一行 = 不收
      cb.drop(row.id, parent.id, d.kind === "insert" && d.before !== null ? input.rows[d.before]?.id ?? null : null);
    },
  });

  function startRename(row: TreeListRow, el: HTMLElement): void {
    const name = el.querySelector<HTMLElement>(".tree-name");
    if (!name || renaming !== null) return;
    renaming = row.id;
    const box = document.createElement("input");
    box.type = "text"; box.className = "tree-rename"; box.value = row.unnamed ? "" : row.label; box.setAttribute("aria-label", "名字");
    let done = false;
    const end = (commit: boolean): void => {
      if (done) return;
      done = true; renaming = null;
      const v = box.value;
      if (commit) cb.rename(row.id, v);
      if (pending || !commit) render();
    };
    box.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") end(true); else if (e.key === "Escape") end(false); });
    box.addEventListener("blur", () => end(false));
    for (const t of ["pointerdown", "click", "dblclick"]) box.addEventListener(t, (e) => e.stopPropagation());
    name.replaceWith(box);
    box.focus(); box.select();
  }

  function render(): void {
    pending = false;
    const now = performance.now();
    for (const [id, t] of [...flashing]) if (now - t >= FLASH_MS) flashing.delete(id);
    host.replaceChildren();
    for (const r of input.rows) {
      const row = document.createElement("div");
      row.className = "tree-row"; row.setAttribute("role", "treeitem"); row.dataset.key = r.id; row.style.paddingLeft = `${ROW_PAD + r.depth * INDENT}px`;
      for (const m of r.marks) { const c = MARK_CLASS[m]; if (c) row.classList.add(c); }
      const since = flashing.get(r.id);
      if (since !== undefined) { row.classList.add("is-fresh"); row.style.animationDelay = `${-(now - since)}ms`; }   // 重画了接着闪完，不从头闪
      const caret = document.createElement("button");
      caret.type = "button"; caret.className = "tree-caret"; caret.dataset.act = "caret"; caret.disabled = r.caret === null;
      caret.textContent = r.caret === "open" ? "▾" : r.caret === "closed" ? "▸" : ""; caret.setAttribute("aria-label", r.caret === "open" ? "收起" : "展开");
      row.append(caret);
      if (r.icon) { const k = document.createElement("span"); k.className = "tree-kind"; k.innerHTML = iconHtml(r.icon); row.append(k); }
      const name = document.createElement("span");
      name.className = `tree-name${r.unnamed ? " is-unnamed" : ""}`; name.textContent = r.label; name.title = r.unnamed ? `${r.label}（没起名）` : r.label;
      row.append(name);
      if (r.count) {
        const c = document.createElement("button");
        c.type = "button"; c.className = "tree-count"; c.dataset.act = "count"; c.textContent = `×${r.count.n}`; c.setAttribute("aria-expanded", String(r.count.open)); c.title = r.count.open ? "合起来" : "摊开每一份";
        row.append(c);
      }
      if (r.rename && (r.marks.includes("selected") || r.marks.includes("here"))) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "tree-more"; b.dataset.act = "rename"; b.title = "改名"; b.innerHTML = iconHtml("rename");
        row.append(b);
      }
      for (const cell of r.cells) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "tree-eye"; b.dataset.act = "cell"; b.dataset.cell = cell.id; b.title = cell.label; b.innerHTML = iconHtml(cell.icon);
        row.append(b);
      }
      host.append(row);
      if (r.id === scrollTo) { scrollTo = null; row.scrollIntoView({ block: "nearest" }); }
    }
  }

  const onClick = (e: MouseEvent): void => {
    const target = e.target as Element | null, row = rowAt(target), el = target?.closest<HTMLElement>(".tree-row");
    if (!row || !el) return;
    const act = target!.closest<HTMLElement>("[data-act]")?.dataset.act;
    if (act === "caret") { if (row.caret) cb.expand(row.id, row.caret !== "open"); return; }
    if (act === "count") { cb.count(row.id); return; }
    if (act === "cell") { cb.cell(row.id, target!.closest<HTMLElement>("[data-cell]")!.dataset.cell!); return; }
    if (act === "rename") { startRename(row, el); return; }
    cb.tap(row.id, { clicks: e.detail || 1, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey });
  };
  host.addEventListener("click", onClick);

  return {
    set(next) {
      input = next;
      const fresh = new Set(next.rows.filter((r) => r.marks.includes("fresh")).map((r) => r.id)), now = performance.now();
      let first: string | null = null;
      for (const id of fresh) if (!freshBefore.has(id)) { flashing.set(id, now); first ??= id; }
      freshBefore = fresh;
      if (first !== null) scrollTo = first;
      if (renaming !== null) { pending = true; return; }
      render();
    },
    close() { flashing.clear(); detach(); host.removeEventListener("click", onClick); host.replaceChildren(); host.classList.remove("tree-pane"); host.removeAttribute("role"); },
  };
}
