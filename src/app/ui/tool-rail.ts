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
//      有空位就先上屏：画法量出栏上还空着几格（spare）递给逻辑，逻辑把一组里没用满的 budget 格照优先级补上——组的先后、组里 pool 的先后就是优先级
//      （2026-12-03 Claude Opus 5.5；user：「如果屏幕能放这些候选的话先把最优先的候选也上屏」）。补上去的不算用过，空位没了就退回「…」里。
//      补空位的上限 = 组的 room（缺 = budget）：「用过才长出来」最多 budget 格，空位多的时候可以补到 room 格（2026-12-11 Claude Opus 5.5；user：「多余的空间都给二区的后备队员」）。
//   3. 唯一的「…」：有任何一项藏着就在末尾画一个；点开 = 栏上没排上的项（照组的先后，组和组之间一条分隔线；栏上露着的不再重复，user 12-11「只显示没排上的工具」）；带成员的项在菜单里是一行孩子菜单。
//   4. 小三角：一项带成员（members）= 一格装一组，格子显示这一组里最近实心过的那一个（没有 = 第一个）；点格子 = 点显示着的那一个；
//      点右下角的小三角 / 长按 / 右键 = 弹出整组。
// 「…」和小三角弹出来的都是图标格子（./nav-menu.ts 的 toggleNavMenuPopup：一个窗、多级时上面带路径），和右键弹出同一种；栏上的钮里面的画法（图标 + 下面小字 + 右上角键）也是图标格子那一份 iconCellHtml。
//   2026-12-02 Claude Fable 5.2，user：「左栏的...的弹窗应该参考右键的弹窗，也许用抽象出同一个插件」「左栏既然我们行距比较高也许可以放文字？」。以前这两处弹的是一行一行文字的弹出菜单（10-24 立「…」时仓里只有那一种弹出的东西，一路带过来的）。
// 5.（2026-12-11）最下面一格按住才算的钮（hold）：常驻的元素，重画别的格子时不动它（按着的时候换掉元素 = 收不到松开、键卡住）；不给 = 藏起来，藏的时候还按着 = 当场松开。
// 样子：实心（solid）= 手上拿着的；空心（hollow）= 只管这一下的。这两个词是样子，控件不知道调用的人拿它们表示什么。
import { iconHtml } from "./icon.ts";
import { fitIconCellLabel, iconCellHtml, iconCellTitle, type IconGridBand, type IconGridCell } from "./icon-grid.ts";
import { closeNavMenuPopup, toggleNavMenuPopup } from "./nav-menu.ts";

export interface ToolRailItem {
  /** 原样交回给 onPick。 */
  readonly id: string;
  readonly label: string;
  /** 图标（共享图标库的 symbol id）；没有 = 缺图占位（末尾固定的一格没有图标时写 label）。 */
  readonly icon?: string;
  readonly look?: "solid" | "hollow";
  /** 给人看的快捷键（画在右上角）。控件不知道按了会怎样。 */
  readonly key?: string;
  /** 灰着，写明为什么。灰着的项照样可以点。 */
  readonly disabled?: string;
  /** 悬停提示；没有 = label 加键、加灰着的理由。 */
  readonly title?: string;
  /** 一格装一组（小三角）。只认一层：成员的 members 不看。 */
  readonly members?: readonly ToolRailItem[];
}
export interface ToolRailGroup {
  readonly id: string;
  readonly pinned: readonly ToolRailItem[];
  readonly pool: readonly ToolRailItem[];
  readonly budget: number;
  /** 栏上有空位时这一组最多露几格（补空位的上限）；缺 = budget。 */
  readonly room?: number;
  readonly fill: boolean;
}
export interface ToolRailInput {
  readonly groups: readonly ToolRailGroup[];
  /** 末尾的一格：给了才画（前面一条横线）；没给 = 不画、不占位（2026-12-02 user「剩下的空也修，有了快捷工具才长出来」）。 */
  readonly tail?: ToolRailItem;
  /** 最下面一格「按住才算」的钮（2026-12-11，屏幕上的 Shift）：给了才露；按下 = onHold(id, true)，松开、取消、丢了指针 = onHold(id, false)。
   *  控件不知道它是什么键：调用的人拿它当哪颗键、写什么由调用的人定。 */
  readonly hold?: ToolRailHold;
}
/** 按住才算的一格。label = 格子下面的小字；title = 悬停提示（没有 = label）。 */
export interface ToolRailHold { readonly id: string; readonly label: string; readonly icon?: string; readonly title?: string }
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
  /** 栏上没排上的项（照组的先后）；没有一项藏着 = null（不画「…」）。 */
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

  /** spare = 栏上还空着几格（画法量的；VR 的 grid 照自己的版面给）：每组补到它的 room 格（缺 = budget），照优先级，合计最多 spare 格。不给 = 0。 */
  arrange(input: ToolRailInput, spare = 0): ToolRailArrangement {
    this.remember(input.groups);
    const cell = (item: ToolRailItem): ToolRailCell => ({ item, face: this.faceOf(item) });
    const more: ToolRailMoreEntry[] = [];
    let hidden = false, moreHollow = false;
    const shownAll = input.groups.map((g) => this.shownOf(g));
    for (let gi = 0; gi < input.groups.length && spare > 0; gi++) {
      for (const it of input.groups[gi]!.pool) {
        if (spare <= 0) break;
        const g = input.groups[gi]!;
        if (shownAll[gi]!.length >= Math.max(g.budget, g.room ?? g.budget)) break;   // 补空位最多补到 room 格
        if (shownAll[gi]!.includes(it)) continue;
        shownAll[gi]!.push(it); spare--;
      }
    }
    const groups = input.groups.map((g, gi): ToolRailArrangedGroup => {
      const shown = shownAll[gi]!;
      let first = true;
      g.pool.forEach((it) => {
        if (shown.includes(it)) return;
        more.push({ cell: cell(it), firstOfGroup: first }); first = false;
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
const faceOf = (it: ToolRailItem): { label: string; icon?: string; hint?: string; disabled?: string } => ({ label: it.label, ...(it.icon ? { icon: it.icon } : {}), ...(it.key ? { hint: it.key } : {}), ...(it.disabled ? { disabled: it.disabled } : {}) });
const titleOf = (it: ToolRailItem): string => it.title ?? iconCellTitle(faceOf(it));
/** 一项 → 图标格子的一格（带成员 = 点开旁边再出一块格子）。 */
const gridCell = (it: ToolRailItem): IconGridCell => ({ id: it.id, ...faceOf(it), ...(it.look ? { look: it.look } : {}) });

/** 画法：竖着的一列 DOM 钮。model = 逻辑那一层；不给 = 自己建一个（要和别的画法共用记忆就递同一个）。 */
export function mountToolRail(el: HTMLElement, onPick: (id: string) => void, model: ToolRailModel = new ToolRailModel(), onHold?: (id: string, down: boolean) => void): ToolRail {
  // 按住才算的那一格：常驻在栏的最后，重画的格子都插在它前面
  const holdSep = document.createElement("div"); holdSep.className = "rail-sep"; holdSep.setAttribute("aria-hidden", "true");
  const holdBtn = document.createElement("button"); holdBtn.type = "button"; holdBtn.className = "tb-btn rail-hold";
  let holdNow: ToolRailHold | null = null, holding: { readonly id: string; readonly pointer: number } | null = null;
  const letGo = (): void => { if (!holding) return; const h = holding; holding = null; holdBtn.classList.remove("held"); onHold?.(h.id, false); };
  holdBtn.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();   // 不抢焦点、不起选字
    if (holding || !holdNow) return;
    try { holdBtn.setPointerCapture(ev.pointerId); } catch { /* 合成事件 */ }
    holding = { id: holdNow.id, pointer: ev.pointerId }; holdBtn.classList.add("held"); onHold?.(holdNow.id, true);
  });
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"] as const) holdBtn.addEventListener(t, (ev) => { if (holding && ev.pointerId === holding.pointer) letGo(); });
  holdBtn.addEventListener("contextmenu", (ev) => ev.preventDefault());   // 手指长按不弹系统菜单
  const setHold = (h: ToolRailHold | undefined): void => {
    if (!h || (holding && holding.id !== h.id)) letGo();
    holdNow = h ?? null;
    holdSep.hidden = holdBtn.hidden = !h;
    if (!h) return;
    holdBtn.title = h.title ?? h.label;
    holdBtn.innerHTML = iconCellHtml({ label: h.label, ...(h.icon ? { icon: h.icon } : {}) });
    if (!holdBtn.isConnected) el.append(holdSep, holdBtn);
    fitIconCellLabel(holdBtn);
  };
  setHold(undefined);
  const put = (node: Node): void => { if (holdSep.parentNode === el) el.insertBefore(node, holdSep); else el.appendChild(node); };
  const sep = (cls: string): void => { const d = document.createElement("div"); d.className = cls; d.setAttribute("aria-hidden", "true"); put(d); };
  const cell = ({ item: it, face }: ToolRailCell): void => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `tb-btn${face.disabled ? " placeholder" : ""}${face.look === "solid" ? " active" : ""}${face.look === "hollow" ? " once" : ""}`;
    b.title = titleOf(face);
    b.innerHTML = iconCellHtml(faceOf(face));
    if (face.disabled) b.setAttribute("aria-disabled", "true");
    if (!it.members?.length) { b.addEventListener("click", () => onPick(face.id)); put(b); fitIconCellLabel(b); return; }
    // 小三角：点格子 = 点显示着的那一个；点右下角 / 长按 / 右键 = 弹出整组
    const members = it.members;
    const tri = document.createElement("span"); tri.className = "tool-flyout"; tri.setAttribute("aria-hidden", "true"); b.appendChild(tri);
    const open = (): void => { toggleNavMenuPopup({ anchor: b, bands: [{ title: it.label, cells: members.map(gridCell) }], onPick }); };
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
    put(b);
    fitIconCellLabel(b);
  };
  const render = (a: ToolRailArrangement): void => {
    closeNavMenuPopup();   // 钮要换一批了：贴着旧钮弹出的格子先收
    for (const c of [...el.childNodes]) if (c !== holdSep && c !== holdBtn) c.remove();   // 按住才算的那一格不动（按着的时候换掉 = 收不到松开）
    let drawn = 0;
    for (const g of a.groups) {
      if (!g.pinned.length && !g.grown.length) continue;   // 一格都没露的组不画，也不多画一条线
      if (drawn++ > 0) sep("rail-sep");
      for (const c of g.pinned) cell(c);
      for (const c of g.grown) cell(c);
    }
    if (a.more) {
      // 矮的「…」（user 10-24「工具栏用...不要用小箭头。也是黑色」）；空心的项藏在里面 = 空心框画在「…」上
      // 点开 = 图标格子：一组一栏（不带小标题，栏和栏之间一条细线）；带成员的项 = 点开旁边再出一块格子
      const bands: IconGridBand[] = [];
      for (const { cell: { item: it, face }, firstOfGroup } of a.more) {
        if (firstOfGroup || !bands.length) bands.push({ title: "", cells: [] });
        (bands[bands.length - 1]!.cells as IconGridCell[]).push(it.members?.length ? { ...gridCell({ ...it, icon: it.icon ?? face.icon }), grid: it.members.map(gridCell) } : gridCell(it));
      }
      const m = document.createElement("button");   // 紧跟最后一组，不另画线（不占垂直空间；user 12-02「不要浪费空间」）
      m.type = "button"; m.className = `rail-more${a.moreHollow ? " once" : ""}`; m.title = "更多工具"; m.innerHTML = iconHtml("more");
      m.addEventListener("click", () => toggleNavMenuPopup({ anchor: m, bands, onPick }));
      put(m);
    }
    if (a.tail) {
      const it = a.tail;
      sep("rail-sep");
      const slot = document.createElement("button");
      slot.type = "button"; slot.className = `tb-btn rail-shortcut${it.look === "hollow" ? " once" : ""}${it.look === "solid" ? " active" : ""}`;
      slot.title = titleOf(it);
      slot.innerHTML = iconCellHtml(faceOf(it));
      slot.addEventListener("click", () => onPick(it.id));
      put(slot);
      fitIconCellLabel(slot);
    }
  };
  // 空着几格：栏住在一个竖着、限高的容器里（el 的上一层；限高 = 它的 max-height，没写 = 窗口高）。先照 0 格空位画，量容器离限高还差多少，
  // 再按一格钮的高度 + 行距折成格数重画一次。「…」不见了省下的那点不算（宁可少补一格，不让栏多出滚动）。
  const spareOf = (): number => {
    const box = el.parentElement, btn = el.querySelector<HTMLElement>(".tb-btn");
    if (!box || !btn) return 0;
    const mh = parseFloat(getComputedStyle(box).maxHeight);
    const limit = Number.isFinite(mh) ? mh : window.innerHeight;
    const pitch = btn.offsetHeight + (parseFloat(getComputedStyle(el).rowGap) || 0);
    return pitch > 0 ? Math.max(0, Math.floor((limit - box.scrollHeight) / pitch)) : 0;
  };
  let last: ToolRailInput | null = null;
  const draw = (): void => {
    if (!last) return;
    const base = model.arrange(last);
    render(base);
    const spare = base.more ? spareOf() : 0;
    if (spare > 0) render(model.arrange(last, spare));
  };
  const onResize = (): void => draw();
  window.addEventListener("resize", onResize);
  return {
    set(input) { last = input; setHold(input.hold); draw(); },
    close() { letGo(); window.removeEventListener("resize", onResize); last = null; closeNavMenuPopup(); el.replaceChildren(); },
  };
}
