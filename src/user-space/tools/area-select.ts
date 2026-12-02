// src/user-space/tools/area-select.ts —— 框选 / 套索的手势：默认选择行为的一部分（default-selection.ts 在空处、在图元上拖时叫；UX 表第 38 件起各把工具不再自己叫）。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 15 件：配置表「空处拖」那一格接上；user 11-28「做彻底」）。照老的 src/editor/marquee.ts、tools/selecting.ts 的意思，代码没抄。
// 框 / 套索 = 这把工具那一行的 drag（配置表 SELECT_DRAG，几把工具共用）；怎么合进已有选区 = 立场表 areaModeNow（设备 × 选区那一档 × Shift / Ctrl）。
// 点（at.motion = "tap"，输入抽象层分的）= 点空处：清掉这一层的选区（和选择工具点空处一样）。拖 = 每一帧照框里的样子重算选区（预演就是真的选上），松手落定 = 一步。
import { areaCalls, clickCalls } from "../../systems/select/index.ts";
import { deviceOf, areaModeNow } from "../../controller/stance.ts";
import type { ScreenArea } from "../../systems/pick/index.ts";
import type { Call } from "../../document-model/undo/index.ts";
import type { PointerSample, ToolCtx, ToolGesture } from "./tool.ts";

export function areaSelectGesture(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  if (!ctx.scene || !ctx.layer) return null;
  const lasso = ctx.config.options.drag === "lasso", path: { x: number; y: number }[] = [{ x: at.x, y: at.y }];
  const drag = at.motion === "drag";   // 2026-11-30（UX 表第 2 件）：点还是拖由输入抽象层分（笔的容差大一些，防误滑），这里不再自己量
  return {
    label: lasso ? "套索" : "框选",
    frame(c, s) {
      if (!drag) { c.hint(""); return clickCalls(c.reader, c.sceneGuid, c.layerPath, null, "replace"); }   // 点空处 = 清掉这一层的
      const last = path[path.length - 1];
      if (s.x !== last.x || s.y !== last.y) path.push({ x: s.x, y: s.y });
      const area: ScreenArea = lasso ? { pts: path } : { minX: Math.min(at.x, s.x), minY: Math.min(at.y, s.y), maxX: Math.max(at.x, s.x), maxY: Math.max(at.y, s.y) };
      c.area(lasso ? path.slice() : [{ x: at.x, y: at.y }, { x: s.x, y: at.y }, { x: s.x, y: s.y }, { x: at.x, y: s.y }]);
      const rows = c.pickArea(area, s), mode = areaModeNow(deviceOf(s.device), String(c.config.options.mode ?? "auto"), lasso ? "lasso" : "box", s.mods);
      c.hint(`${lasso ? "套索" : "框选"}（${mode === "replace" ? "换" : mode === "add" ? "加" : "减"}）：${rows.point.length} 个点、${rows.edge.length} 条边、${rows.face.length} 张面`);
      const calls: readonly Call[] = areaCalls(c.reader, c.sceneGuid, c.layerPath, rows, mode);
      return calls.length ? calls : null;
    },
  };
}
