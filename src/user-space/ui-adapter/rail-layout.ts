// src/user-space/ui-adapter/rail-layout.ts —— 左栏的排版：分组的声明 + 这次会话用过哪几把 → 左栏上从上到下的格子 + 唯一那个「…」菜单里的项。
// created 2026-12-02 by Claude Fable 5.2。user 12-02：「工具栏的...全统一到一个入口。分组控制的是位置和隐藏。但是都收到一个...菜单里面。
//   深模块窄接口，以后别的模式比如硬表面和画画要用同一个模块来做toolbar」。
// 规矩：
//   · 分组（display.rail 的一组 = 常驻 pinned + 用过才长出来 pool + 最多露几格 budget + fill）只管两件事：一把工具排在左栏的哪一段、露不露。
//   · 整条左栏只有一个「…」：有任何一把没露着就有它；点开 = 所有组的 pool（露着的也在里面，照组的先后，组和组之间一条分隔线）。
//   · 任何工作台的左栏都走这一个模块：工作台只在放置表（src/controller/placement.ts）写自己的分组声明，不另写排版。
//   · 这里不碰 DOM、不读交互内核；「这次会话用过哪几把」是排版的记忆，由 RailMemory 拿着。画成钮在 toolbar.ts。
import type { InteractionActionItem, RailGroup } from "../interaction/ui-interface.ts";

/** 左栏上的一格：一把工具，或者两种空隙（组和组之间、组里常驻和「用过才长出来」之间）。 */
export type RailCell =
  | { readonly kind: "tool"; readonly item: InteractionActionItem }
  | { readonly kind: "group-gap" }
  | { readonly kind: "pool-gap" };
/** 「…」菜单里的一项；firstOfGroup = 这一组在菜单里的第一项（前面画分隔线；整份菜单的第一项不画）。 */
export interface RailMoreEntry { readonly item: InteractionActionItem; readonly firstOfGroup: boolean }
export interface RailLayout {
  readonly cells: readonly RailCell[];
  /** 没有一把藏着 = null（不画「…」）。 */
  readonly more: readonly RailMoreEntry[] | null;
  /** 进着的快捷工具藏在「…」里（空心框画在「…」上）。 */
  readonly moreHoldsShortcut: boolean;
}

/** 排版的记忆：这次会话里每组「用过才长出来」那一段用过的工具（项的 id），最近的在前。快捷工具不算用过。 */
export class RailMemory {
  private readonly used = new Map<string, string[]>();
  private heldWas = "";
  /** 手上的模式工具换了 = 记进它那一组「用过」的最前面。 */
  note(groups: readonly RailGroup[]): void {
    for (const g of groups) {
      const held = g.pool.find((x) => x.state === "held");
      if (!held || held.id === this.heldWas) continue;
      this.used.set(g.id, [held.id, ...(this.used.get(g.id) ?? []).filter((x) => x !== held.id)]);
    }
    this.heldWas = groups.flatMap((g) => [...g.pinned, ...g.pool]).find((x) => x.state === "held")?.id ?? "";
  }
  usedOf(groupId: string): readonly string[] { return this.used.get(groupId) ?? []; }
}

/** 一组露哪几格：用过的按最近使用长出来，最多 budget 格；fill 的组用过的不够就按顺序补满。 */
function shownOf(g: RailGroup, used: readonly string[]): InteractionActionItem[] {
  const ids = used.filter((id) => g.pool.some((x) => x.id === id)).slice(0, g.budget);
  if (g.fill) for (const x of g.pool) if (ids.length < g.budget && !ids.includes(x.id)) ids.push(x.id);
  return ids.map((id) => g.pool.find((x) => x.id === id)!);
}

export function layoutRail(groups: readonly RailGroup[], memory: RailMemory): RailLayout {
  const cells: RailCell[] = [], more: RailMoreEntry[] = [];
  let hidden = false, moreHoldsShortcut = false;
  groups.forEach((g, gi) => {
    if (gi > 0) cells.push({ kind: "group-gap" });
    for (const item of g.pinned) cells.push({ kind: "tool", item });
    const shown = shownOf(g, memory.usedOf(g.id));
    if (shown.length && g.pinned.length) cells.push({ kind: "pool-gap" });
    for (const item of shown) cells.push({ kind: "tool", item });
    g.pool.forEach((item, i) => more.push({ item, firstOfGroup: i === 0 }));
    for (const item of g.pool) {
      if (shown.includes(item)) continue;
      hidden = true;
      if (item.state === "shortcut") moreHoldsShortcut = true;
    }
  });
  return { cells, more: hidden ? more : null, moreHoldsShortcut };
}
