// src/interface/tools/area-select.ts —— 框选 / 套索的手势（选择工具空处拖；自由建模的移动 / 旋转 / 缩放没选区时空处拖）。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 15 件：配置表「空处拖」那一格接上；user 11-28「做彻底」）。照老的 src/editor/marquee.ts、tools/selecting.ts 的意思，代码没抄。
// 框 / 套索 = 这把工具那一行的 drag（配置表 SELECT_DRAG，几把工具共用）；怎么合进已有选区 = 立场表 areaModeNow（设备 × 选区那一档 × Shift / Ctrl）。
// 没拖开（走出点按的容差之前）= 点空处：清掉这一层的选区（和选择工具点空处一样）。拖开之后每一帧照框里的样子重算选区（预演就是真的选上），松手落定 = 一步。
import { areaCalls, clickCalls } from "../../systems/select/index.ts";
import { deviceOf, areaModeNow } from "../../controller/stance.ts";
import type { ScreenArea } from "../../systems/pick/index.ts";
import type { Call } from "../../document-model/undo/index.ts";
import type { PointerSample, ToolCtx, ToolGesture } from "./tool.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

import { TAP_RULES } from "../../controller/feel.ts";

export function areaSelectGesture(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  if (!ctx.scene || !ctx.layer) return null;
  const lasso = ctx.config.options.drag === "lasso", path: { x: number; y: number }[] = [{ x: at.x, y: at.y }];
  let moved = false;
  const slop = TAP_RULES[at.device]?.slop ?? TAP_RULES.mouse.slop;   // 拖开多远才算框选（2026-11-30：照点按容差，笔大一些，防误滑；原来定死 4 px）
  return {
    label: lasso ? "套索" : "框选",
    frame(c, s) {
      if (!moved && hypot(s.x - at.x, s.y - at.y) > slop) moved = true;
      if (!moved) { c.hint(""); return clickCalls(c.reader, c.sceneGuid, null, "replace"); }   // 点空处 = 清掉这一层的
      const last = path[path.length - 1];
      if (s.x !== last.x || s.y !== last.y) path.push({ x: s.x, y: s.y });
      const area: ScreenArea = lasso ? { pts: path } : { minX: Math.min(at.x, s.x), minY: Math.min(at.y, s.y), maxX: Math.max(at.x, s.x), maxY: Math.max(at.y, s.y) };
      c.area(lasso ? path.slice() : [{ x: at.x, y: at.y }, { x: s.x, y: at.y }, { x: s.x, y: s.y }, { x: at.x, y: s.y }]);
      const rows = c.pickArea(area, s), mode = areaModeNow(deviceOf(s.device), String(c.config.options.mode ?? "auto"), lasso ? "lasso" : "box", s.mods);
      c.hint(`${lasso ? "套索" : "框选"}（${mode === "replace" ? "换" : mode === "add" ? "加" : "减"}）：${rows.point.length} 个点、${rows.edge.length} 条边、${rows.face.length} 张面`);
      const calls: readonly Call[] = areaCalls(c.reader, c.sceneGuid, rows, mode);
      return calls.length ? calls : null;
    },
  };
}
