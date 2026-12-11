// src/user-space/tools/select.ts —— 「选」这把工具（①a 选择和 Gizmos 模式工具）：自己什么按下都不认，每一下都由底座交给默认选择行为（default-selection.ts）。
// created 2026-12-02 by Claude Fable 5.2（UX 表第 38 件）。原来这个文件里的规矩（2026-11-26 起，Claude Opus 5.5）搬进了 default-selection.ts。
import { preselectHit } from "./preselect.ts";
import type { ToolClass } from "./tool.ts";

export const SELECT_TOOL: ToolClass = {
  id: "select",
  phonology: { longPress: "rightClick" },   // 笔、手指长按 = 右键，只在选择工具里（老程序同；UX 表第 41 件 12-02 放到所有工具，笔停着瞄准就被截走，12-11 收回；输入模块施工单第 14 刀起由工具自己声明）
  mode: {
    kind: "select-and-gizmos",
    /** 预选（2026-11-30）：光标下这一下按下去会作用在谁。这一层自己的图元 = 那个图元；这一层下面的部件 = 那个直接部件（画外框）；锁了选择的 = 没有。 */
    hover(ctx, at) { ctx.preselect(preselectHit(ctx, at)); },
    begin() { return null; },
  },
};
