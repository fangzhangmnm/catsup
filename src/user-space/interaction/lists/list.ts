// src/user-space/interaction/lists/list.ts —— 交互里的一张清单：把数据基座里的东西排成一行一行、收行上的动作。只有类型。
// created 2026-12-06 by Claude Fable 5.2。讨论 ai-docs/talks/20261206-hierarchy-window-architecture.md。
// 一种视图一份（层级 = hierarchy.ts；资源 = resources.ts；图层 = paint-layers.ts；以后的素材架各写一份），都是这一个形状；交互内核只照这个形状接，不认识哪一张里面是什么。
// 行不是派生数据（user 12-06 同意）：「展开着哪些」「合不合成一行」是这一张清单自己的状态，住在这里；数据基座里的上游是 occurrence 的表、依赖图。
//   重排的时机 = 窗开着、有人读、上游或者自己的状态变过；只走展开着的那几枝。
// 几页共用的交互（折叠、划状态、改名、排先后、拖、「…」、抽屉、新行闪）= 层次控件 hierarchy-control.ts（2026-12-17）：层级页已经搬过去，图层页是层次控件工单第 2 刀；新写一页 = 交一个 HierarchyControlPage。
import type { ListAction, ListDisplay } from "../ui-interface.ts";
import type { OptionValue } from "../../../controller/tool-options.ts";

export interface InteractionList {
  /** 窗开着没有。没开着 = 不排行、display() 交 null。 */
  readonly open: boolean;
  setOpen(on: boolean): void;
  /** 上游（文档、现在在哪一层）或者自己的状态从上次问过以后变过没有。 */
  changed(): boolean;
  /** 这一刻的清单（页签那一格由交互内核添）。没变过 = 交回同一个对象。 */
  display(): Omit<ListDisplay, "pages"> | null;
  /** 一行上的动作。 */
  act(a: ListAction): void;
  /** 一行的抽屉里的一格字段改了（行的 drawer 里的那一格，set(LIST_GROUP, key, 值) 进来；绘制工单第 33 刀）。没有字段的清单不写。 */
  set?(key: string, value: OptionValue): void;
  close(): void;
}
