// src/app/ui/tree-select.ts —— 带分类、能展开收起的下拉（界面零件库的 select-field）接到三维：弹层开着时登记成一层菜单（menu-layer.ts 的 adoptMenuLayer：画和摆归库）。
// created 2026-12-16 by Claude Opus 5.5（UI 预制件工单第 7 刀）。2026-12-14 起直接从库里转出（field-control.ts），那时弹层不在名册里：点画布收弹层的那一下，画布照样收到（会清掉选区）。
//   选了不关之后，收弹层主要就靠点外面，所以照别的菜单登记：点外面归交互内核（落在画布上的那一下吃掉），开着时键盘归弹层、Esc 收最上面一层。
// 视图设置里每一节的选择器用（section-pane.ts）。画法、选了不关、上下键都在库里（select-field.ts、select-tree.ts）。
import { createSelectField, currentPopupMenu, type SelectField, type SelectFieldOpts, type SelectItem } from "@internal/workbench-elements";
import { adoptMenuLayer } from "./menu-layer.ts";
import type { MenuTicket } from "../../user-space/input-abstraction/index.ts";

/** 弹层里的那张列表单独铺着用（预制块「分类列表」field-controls/category-list.ts）。 */
export { mountSelectTree, type SelectTree, type SelectItem as TreeSelectItem } from "@internal/workbench-elements";

let opened: { readonly popup: HTMLElement; ticket: MenuTicket } | null = null;
/** 从这个弹层里又开出来的一层（页签放不下的「»」列出的那几页）。 */
const nested = (popup: HTMLElement): HTMLElement | null => { const top = currentPopupMenu(); return top && top.el !== popup && popup.contains(top.anchor) ? top.el : null; };
export function createTreeSelectField(opts: Omit<SelectFieldOpts, "onOpenChange"> & { readonly className?: string; items(): SelectItem[] }): SelectField {
  const f: SelectField = createSelectField({ ...opts, onOpenChange(popup) {
    const was = opened; opened = null;   // 先清账：库自己收的，下面登记的那一头不用再叫库收一遍
    was?.ticket.close();
    if (!popup) return;
    const ticket = adoptMenuLayer({ label: "分类下拉", el: popup, opener: f.el, inner: () => nested(popup),
      back: () => { if (!nested(popup)) return false; currentPopupMenu()!.close(); return true; },
      onClose: () => { if (opened?.popup !== popup) return; while (opened?.popup === popup && currentPopupMenu()) currentPopupMenu()!.close(); } });
    opened = { popup, ticket };
  } });
  return f;
}
