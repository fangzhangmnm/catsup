// src/interface/tools/context-menu.ts —— 右键弹出下半截（上下文菜单）里不分引擎的那几份（UX 表第 42 件；created 2026-12-02 by Claude Opus 5.5）。
// user 11-30：「点击不同图元，孩子，或者空地（=自己）的context menu应该分开来」「右键=快捷工具+即时命令」。
// 菜单照点中的是什么（ContextTarget）分三份：
//   element = 这一层自己的点、边、面：装什么由这一层的引擎定（自由建模 = src/freeform/tools/context-menu.ts），这里不交；
//   child   = 这一层的孩子（部件）：进到它里面、藏起、删除；
//   self    = 空处，也就是这一层自己：添加、退一层、全部显示、缩放到全部。
// 键只从键表查（keyTextOf），不手抄；双击这类鼠标的做法照写。每一行只写动作的名字（交互内核的同一个门 actions.ts 照名字做），这里不跑命令、不读文档；做不成由那个门说一句。
// 选区那一类（全选、反选、选相似……）在胶囊的「…」里（default-selection.ts），不在这里。右键点在没选着的孩子上，弹之前已经先只选了它（ContextWhere 的 unselected）。
import { keyTextOf } from "../../controller/keymap.ts";
import type { PickHit } from "../../systems/pick/index.ts";
import type { ContextTarget, SelectionWindowItem, ToolCtx } from "./tool.ts";

/** 不分引擎的那几份。element 交空（归这一层的引擎）。hit = 右键点中的（child 时用它的路径找是哪个孩子）。 */
export function baseContextMenu(ctx: ToolCtx, on: ContextTarget, hit: PickHit | null): SelectionWindowItem[] {
  const lp = ctx.layerPath;
  if (on === "child") {
    const child = hit && hit.path.length > lp.length && lp.every((x, i) => hit.path[i] === x) ? hit.path[lp.length] : null;
    return [
      ...(child ? [{ id: "enter", label: "进到这个部件里", hint: "双击", action: `layer.enter:${child}`, sectionBefore: "这个部件" }] : []),
      { id: "hide", label: "藏起", hint: keyTextOf("hide"), action: "hide", ...(child ? {} : { sectionBefore: "这个部件" }) },
      { id: "delete", label: "删除", hint: keyTextOf("delete"), action: "delete" },
    ];
  }
  if (on === "self") {
    return [
      { id: "add", label: "添加…", hint: keyTextOf("create.menu"), action: "create.menu", sectionBefore: "这一层" },
      ...(lp.length ? [{ id: "up", label: "退一层", hint: keyTextOf("escape"), action: "layer.up" }] : []),
      { id: "showAll", label: "全部显示", hint: keyTextOf("show.all"), action: "show.all" },
      { id: "zoomAll", label: "缩放到全部", hint: keyTextOf("view.zoomExtents"), action: "view.zoomExtents" },
    ];
  }
  return [];
}
