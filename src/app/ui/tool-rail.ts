// src/app/ui/tool-rail.ts —— 界面小部件「工具栏」：竖着的一列工具钮。只吃自己的输入和一个回调，不认识交互内核、文档、工作台，也不认识是哪个 app。
// created 2026-12-02 by Claude Fable 5.2。user 12-02：「工具栏的...全统一到一个入口。分组控制的是位置和隐藏。但是都收到一个...菜单里面。深模块窄接口，
//   以后别的模式比如硬表面和画画要用同一个模块来做toolbar」「用完才长出来就是这个控件的核心逻辑。这么说就是其实它不小。因为有...还有对应的孩子菜单，以及每个按钮都可能有小三角」。
// 对外：mountToolRail(el, onPick) → { set(输入), close() }。输入 = 几组项 + 末尾固定的一格（可以没有）；人点了哪一项 = onPick(那一项的 id)，别的什么都不往外说。
// 里面两层（2026-12-02 user：「以后vr里面会用grid的排法。只要抽象对，到时候做」）：
//   · 逻辑 ToolRailModel：不碰 DOM。吃输入、拿着记忆，交出排好的结果（ToolRailArrangement：每组露着的格子、每格显示哪一个、「…」里的项）；不说格子摆在哪。
//   · 画法 mountToolRail：竖着一列的 DOM 钮 + 网页的弹出菜单。别的画法（VR 的 grid）= 另写一个画法，读同一份排好的结果；
//     要和这一个共用「用过哪几项」的记忆，就把同一个 ToolRailModel 递给两边。
// 控件自己管的四件事（前三件和「格子显示哪一个」在逻辑那一层；怎么点开小三角、菜单怎么弹在画法那一层）：
//   1. 分组：一组 = 常驻（pinned）+ 可以藏的（pool）+ 最多露几格（budget）+ 没用过时要不要按顺序补满（fill）。分组只定一项排在哪一段、露不露。
//   2. 用过才长出来：pool 里的项，这次会话里变成实心过的（solid）按最近使用长出来，最多 budget 格；其余藏着。「用过哪几项」是控件自己的记忆，只记这次会话。
//   3. 唯一的「…」：有任何一项藏着就在末尾画一个；点开 = 所有组的 pool（露着的也在里面，照组的先后，组和组之间一条分隔线）；带成员的项在菜单里是一行孩子菜单。
//   4. 小三角：一项带成员（members）= 一格装一组，格子显示这一组里最近实心过的那一个（没有 = 第一个）；点格子 = 点显示着的那一个；
//      点右下角的小三角 / 长按 / 右键 = 弹出整组。
// 样子：实心（solid）= 手上拿着的；空心（hollow）= 只管这一下的。这两个词是样子，控件不知道调用的人拿它们表示什么。
import { iconHtml } from "./icon.ts";
import { togglePopupMenu, type PopupMenuItem } from "./popup-menu.ts";

export interface ToolRailItem {
  /** 原样交回给 onPick。 */
  readonly id: string;
  readonly label: string;
  /** 图标（共享图标库的 symbol id）；没有 = 缺图占位（末尾固定的一格没有图标时写 label）。 */
  readonly icon?: string;
  readonly look?: "solid" | "hollow";
  /** 灰着，写明为什么。灰着的项照样可以点。 */
  readonly disabled?: string;
  /** 悬停提示；没有 = label（灰着的 = label 加灰着的理由）。 */
  readonly title?: string;
  /** 一格装一组（小三角）。只认一层：成员的 members 不看。 */
  readonly members?: readonly ToolRailItem[];
}
export interface ToolRailGroup {
  readonly id: string;
  readonly pinned: readonly ToolRailItem[];
  readonly pool: readonly ToolRailItem[];
  readonly budget: number;
  readonly fill: boolean;
}
export interface ToolRailInput {
  readonly groups: readonly ToolRailGroup[];
  /** 末尾固定的一格：item = null 时空着占位（栏不跳），悬停写 emptyTitle。 */
  readonly tail?: { readonly item: ToolRailItem | null; readonly emptyTitle: string };
}
export interface ToolRail {
  set(input: ToolRailInput): void;
  close(): void;
}

/** 排好的一格：item = 输入里的那一项；face = 这一格此刻显示的（没有成员 = item 自己；有成员 = 最近实心过的那个成员，没有 = 第一个）。 */
export interface ToolRailCell { readonly item: ToolRailItem; readonly face: ToolRailItem }
export interface ToolRailArrangedGroup {
  readonly id: string;
  readonly pinned: readonly ToolRailCell[];
  /** pool 里此刻露着的。 */
  readonly grown: readonly ToolRailCell[];
}
/** 「…」里的一项；firstOfGroup = 这一组在里面的第一项。 */
export interface ToolRailMoreEntry { readonly cell: ToolRailCell; readonly firstOfGroup: boolean }
/** 排好的结果。 */
export interface ToolRailArrangement {
  readonly groups: readonly ToolRailArrangedGroup[];
  /** 所有组的 pool（露着的也在里面）；没有一项藏着 = null（不画「…」）。 */
  readonly more: readonly ToolRailMoreEntry[] | null;
  /** 藏着的项里有空心的（空心框画在「…」上）。 */
  readonly moreHollow: boolean;
  readonly tail: ToolRailInput["tail"];
}

const solidIn = (it: ToolRailItem): ToolRailItem | undefined => it.members ? it.members.find((m) => m.look === "solid") : it.look === "solid" ? it : undefined;

/** 逻辑：分组、用过才长出来（连同记忆，只记这次会话）、「…」里有什么、带成员的格子显示哪一个。不碰 DOM。 */
export class ToolRailModel {
  /** 每组的 pool 里用过的项，最近的在前。 */
  private readonly used = new Map<string, string[]>();
  /** 带成员的项：最近实心过的成员。 */
  private readonly lastMember = new Map<string, string>();
  private solidWas = "";

  arrange(input: ToolRailInput): ToolRailArrangement {
    this.remember(input.groups);
    const cell = (item: ToolRailItem): ToolRailCell => ({ item, face: this.faceOf(item) });
    const more: ToolRailMoreEntry[] = [];
    let hidden = false, moreHollow = false;
    const groups = input.groups.map((g): ToolRailArrangedGroup => {
      const shown = this.shownOf(g);
      g.pool.forEach((it, i) => {
        more.push({ cell: cell(it), firstOfGroup: i === 0 });
        if (shown.includes(it)) return;
        hidden = true;
        if (it.look === "hollow" || it.members?.some((m) => m.look === "hollow")) moreHollow = true;
      });
      return { id: g.id, pinned: g.pinned.map(cell), grown: shown.map(cell) };
    });
    return { groups, more: hidden ? more : null, moreHollow, tail: input.tail };
  }
  private remember(groups: readonly ToolRailGroup[]): void {
    let solidNow = "";
    for (const g of groups) {
      for (const it of [...g.pinned, ...g.pool]) {
        const s = solidIn(it);
        if (!s) continue;
        solidNow = s.id;
        if (it.members) this.lastMember.set(it.id, s.id);
      }
      const held = g.pool.find((it) => solidIn(it));
      if (held && solidIn(held)!.id !== this.solidWas) this.used.set(g.id, [held.id, ...(this.used.get(g.id) ?? []).filter((x) => x !== held.id)]);
    }
    this.solidWas = solidNow;
  }
  private shownOf(g: ToolRailGroup): ToolRailItem[] {
    const ids = (this.used.get(g.id) ?? []).filter((id) => g.pool.some((x) => x.id === id)).slice(0, g.budget);
    if (g.fill) for (const x of g.pool) if (ids.length < g.budget && !ids.includes(x.id)) ids.push(x.id);
    return ids.map((id) => g.pool.find((x) => x.id === id)!);
  }
  private faceOf(it: ToolRailItem): ToolRailItem {
    if (!it.members?.length) return it;
    const m = it.members.find((x) => x.id === this.lastMember.get(it.id)) ?? it.members[0]!;
    return m.look || !it.members.some((x) => x.look === "hollow") ? m : { ...m, look: "hollow" };
  }
}

const LONG_PRESS_MS = 450;
/** 小三角占格子右下角多大（CSS 像素）。 */
const CORNER_PX = 14;
const titleOf = (it: ToolRailItem): string => it.title ?? (it.disabled ? `${it.label}（${it.disabled}）` : it.label);

/** 画法：竖着的一列 DOM 钮。model = 逻辑那一层；不给 = 自己建一个（要和别的画法共用记忆就递同一个）。 */
export function mountToolRail(el: HTMLElement, onPick: (id: string) => void, model: ToolRailModel = new ToolRailModel()): ToolRail {
  const menuRow = (x: ToolRailItem): PopupMenuItem<string> => ({ id: x.id, label: x.label, icon: x.icon, hint: x.disabled, checked: x.look === "solid" });
  const sep = (cls: string): void => { const d = document.createElement("div"); d.className = cls; d.setAttribute("aria-hidden", "true"); el.appendChild(d); };
  const cell = ({ item: it, face }: ToolRailCell): void => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `tb-btn${face.disabled ? " placeholder" : ""}${face.look === "solid" ? " active" : ""}${face.look === "hollow" ? " once" : ""}`;
    b.title = titleOf(face);
    b.innerHTML = iconHtml(face.icon ?? "icon-missing");
    if (face.disabled) b.setAttribute("aria-disabled", "true");
    if (!it.members?.length) { b.addEventListener("click", () => onPick(face.id)); el.appendChild(b); return; }
    // 小三角：点格子 = 点显示着的那一个；点右下角 / 长按 / 右键 = 弹出整组
    const members = it.members;
    const tri = document.createElement("span"); tri.className = "tool-flyout"; tri.setAttribute("aria-hidden", "true"); b.appendChild(tri);
    const open = (): void => { togglePopupMenu<string>({ anchor: b, side: "right", items: () => members.map(menuRow), onPick: (id) => onPick(id) }); };
    let timer = 0, swallowClick = false;
    const cancel = (): void => { if (timer) { clearTimeout(timer); timer = 0; } };
    b.addEventListener("pointerdown", (ev) => {
      swallowClick = false;
      if (ev.button === 2) { swallowClick = true; open(); return; }
      cancel(); timer = window.setTimeout(() => { timer = 0; swallowClick = true; open(); }, LONG_PRESS_MS);
    });
    for (const t of ["pointerup", "pointerleave", "pointercancel"] as const) b.addEventListener(t, cancel);
    b.addEventListener("click", (ev) => {
      if (swallowClick) { swallowClick = false; return; }
      const r = b.getBoundingClientRect();
      if (ev.clientX > r.right - CORNER_PX && ev.clientY > r.bottom - CORNER_PX) open(); else onPick(face.id);
    });
    el.appendChild(b);
  };
  const render = (a: ToolRailArrangement): void => {
    el.replaceChildren();
    a.groups.forEach((g, gi) => {
      if (gi > 0) sep("rail-sep");
      for (const c of g.pinned) cell(c);
      if (g.grown.length && g.pinned.length) sep("rail-pool-sep");
      for (const c of g.grown) cell(c);
    });
    if (a.more) {
      // 矮的「…」（user 10-24「工具栏用...不要用小箭头。也是黑色」）；空心的项藏在里面 = 空心框画在「…」上
      const rows = a.more.map(({ cell: { item: it, face }, firstOfGroup }, i): PopupMenuItem<string> => ({
        ...(it.members?.length ? { id: it.id, label: it.label, icon: it.icon ?? face.icon, children: it.members.map(menuRow) } : menuRow(it)),
        separatorBefore: firstOfGroup && i > 0,
      }));
      const m = document.createElement("button");   // 紧跟最后一组，不另画线（不占垂直空间；user 12-02「不要浪费空间」）
      m.type = "button"; m.className = `rail-more${a.moreHollow ? " once" : ""}`; m.title = "更多工具"; m.innerHTML = iconHtml("more");
      m.addEventListener("click", () => togglePopupMenu<string>({ anchor: m, side: "right", items: () => rows, onPick: (id) => onPick(id) }));
      el.appendChild(m);
    }
    if (a.tail) {
      const it = a.tail.item;
      sep("rail-sep");
      const slot = document.createElement("button");
      slot.type = "button"; slot.className = `tb-btn rail-shortcut${it?.look === "hollow" ? " once" : ""}${it?.look === "solid" ? " active" : ""}`;
      slot.title = it ? titleOf(it) : a.tail.emptyTitle;
      if (it?.icon) slot.innerHTML = iconHtml(it.icon);
      else if (it) { const t = document.createElement("span"); t.className = "rail-shortcut-text"; t.textContent = it.label; slot.appendChild(t); }
      if (it) slot.addEventListener("click", () => onPick(it.id)); else slot.setAttribute("aria-disabled", "true");
      el.appendChild(slot);
    }
  };
  return {
    set(input) { render(model.arrange(input)); },
    close() { el.replaceChildren(); },
  };
}
