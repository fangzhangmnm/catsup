// src/tools/select.ts —— 「选」（大刀第三十八刀）：点一下 = 拾取 → src/select 的 clickCalls → 一步。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 按着 Shift / Ctrl = 翻点中的那一个（立场表 src/controller/stance.ts 选区那一行：Shift = 加减；这里只有换和翻两种，加 / 减分开的那两档等 src/select 有）；不按 = 换。
// 双击一个部件 = 进去；双击空处 = 退一层（老规矩）。框选、套索不在这一刀。选区是看法：锁着也能写（STANDARD_UNSTAMPED）。
import { clickCalls, enterCalls, exitCalls } from "../select/index.ts";
import type { Tool } from "./tool.ts";

export const SELECT_TOOL: Tool = {
  id: "select",
  begin(ctx, at) {
    if (!ctx.scene) { ctx.hint("这里没有能读的编辑器场景"); return null; }
    const hit = ctx.pick(at), lp = ctx.scene.activePath;
    if (at.clicks >= 2) {
      const deeper = hit && hit.path.length > lp.length && lp.every((x, i) => hit.path[i] === x) ? hit.path.slice(0, lp.length + 1) : null;
      const calls = deeper ? enterCalls(ctx.reader, ctx.sceneGuid, deeper) : hit ? [] : exitCalls(ctx.reader, ctx.sceneGuid);
      if (!calls.length) return null;
      ctx.hint(deeper ? "进到这个部件里" : "退一层");
      return { label: deeper ? "进去" : "退一层", frame: () => calls };
    }
    const calls = clickCalls(ctx.reader, ctx.sceneGuid, hit, at.mods.shift || at.mods.ctrl ? "toggle" : "replace");
    if (!calls.length) return null;
    return { label: "选", frame: () => calls };   // 点一下 = 一步；按下之后拖不改（框选不在这一刀）
  },
};
