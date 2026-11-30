// src/interface/tools/select.ts —— 「选」（大刀第三十八刀）：点一下 = 拾取 → src/systems/select 的 clickCalls → 一步。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 按着 Shift / Ctrl = 翻点中的那一个（立场表 src/controller/stance.ts 选区那一行：Shift = 加减；这里只有换和翻两种，加 / 减分开的那两档等 src/systems/select 有）；不按 = 换。
// 双击一个部件 = 进去；双击空处 = 退一层（老规矩）。空处拖 = 框选 / 套索（2026-11-28，src/interface/tools/area-select.ts）。选区是看法：锁着也能写（STANDARD_UNSTAMPED）。
// 选成环（2026-11-28 Claude Opus 5.5，上岸表第 14 件剩下的；照 Blender 的键位）：Alt 点 = 选成环（替换），Shift+Alt = 翻（点在选着的边上 = 取消那一圈，不然加上），
//   Ctrl+Alt = 边圈，Ctrl+Shift+Alt = 边圈翻。点中的是这一层的边 = 边环；点 = 那一圈的点；面 = 面环。命令 mesh.selectLoop（src/freeform/commands.ts）。
//   这里只认得命令的名字、不 import 自由建模、不按点边面角读表（模块的边，守卫 test/workpiece-view-imports-guard.test.ts）：点中的不是这一层自己的点 / 边 / 面 = 不做、说一句；
//   新的线里有点线面表的只有自由建模的几何，别的几何类型进来时命令那一头会说读不懂。
//   替换时这一层直接选着的部件（view_layer.selected）也清掉，同普通点一下（clickCalls 空处 replace 那一条里的部件那一半）。
import { clickCalls, enterCalls, exitCalls } from "../../systems/select/index.ts";
import type { PickHit } from "../../systems/pick/index.ts";
import type { Call } from "../../document-model/undo/index.ts";
import type { Tool, ToolCtx, ToolGesture, PointerSample } from "./tool.ts";
import { deviceOf, multiSelectNow, selectsFirst } from "../../controller/stance.ts";
import { areaSelectGesture } from "./area-select.ts";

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
    if (at.mods.alt) return loopGesture(ctx, at, hit);
    if (!hit) return areaSelectGesture(ctx, at);   // 空处：点 = 清掉这一层的；拖 = 框选 / 套索（配置表「空处拖」）
    // 选区那一档（配置表 select.mode；「自动」照设备查立场表）：多选 = 点 = 翻、点空处 = 清空；替换 = 点 = 换，按着 Shift / Ctrl = 翻
    const multi = multiSelectNow(deviceOf(at.device), String(ctx.config.options.mode));
    const calls = clickCalls(ctx.reader, ctx.sceneGuid, hit, hit && (multi || at.mods.shift || at.mods.ctrl) ? "toggle" : "replace");
    if (!calls.length) return null;
    return { label: "选", frame: () => calls };   // 点一下 = 一步；按下之后拖不改（框选不在这一刀）
  },
};

/** 会选的工具按下的那一刻先问（立场表 selectsFirst，键鼠「先选、再快捷键、再拖」）：该交给「选」= 交回「选」的这一下（标 selecting，底座不按手柄那一套解释点一下）；
 *  「选」起不了 = null；不归「选」= undefined（工具照自己的做）。notGrabbable = 按下处没有这把工具抓得到的东西。 */
export function selectFirstGesture(ctx: ToolCtx, at: PointerSample, notGrabbable: boolean): ToolGesture | null | undefined {
  if (ctx.grip || !selectsFirst(deviceOf(at.device), notGrabbable, at.mods)) return undefined;
  const g = SELECT_TOOL.begin(ctx, at);
  return g ? { ...g, selecting: true } : null;
}

/** 这一层摆在世界里的矩阵的逆（3 × 4 行优先）：把视线换到这份几何自己的空间。奇异 = null。 */
function invert(m: Float64Array): number[] | null {
  const [a, b, c, , d, e, f, , g, h, i] = m, A = e * i - f * h, B = f * g - d * i, Cc = d * h - e * g, det = a * A + b * B + c * Cc;
  if (!(Math.abs(det) > 0)) return null;
  const r = [A / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, B / det, (a * i - c * g) / det, (c * d - a * f) / det, 0, Cc / det, (b * g - a * h) / det, (a * e - b * d) / det, 0];
  const tx = m[3], ty = m[7], tz = m[11];
  r[3] = -(r[0] * tx + r[1] * ty + r[2] * tz); r[7] = -(r[4] * tx + r[5] * ty + r[6] * tz); r[11] = -(r[8] * tx + r[9] * ty + r[10] * tz);
  return r;
}
function loopGesture(ctx: ToolCtx, at: PointerSample, hit: PickHit | null): ToolGesture | null {
  const layer = ctx.layer, sc = ctx.scene!;
  const own = hit !== null && layer !== null && hit.asset === layer && hit.path.length === sc.activePath.length && hit.path.every((x, i) => x === sc.activePath[i]);
  if (!own) { ctx.hint("选成环：要点在这一层的点、边或面上"); return null; }
  const args: Record<string, unknown> = { guid: layer, [hit!.domain]: hit!.row, mode: at.mods.shift ? "toggle" : "replace" };
  if (at.mods.ctrl) args.ring = true;
  if (hit!.domain !== "edge") {
    const M = ctx.activeMatrix(), inv = M ? invert(M) : null;
    if (!inv) { ctx.hint("选成环：这一层的矩阵是奇异的"); return null; }
    const ray = at.pf.ray(at.x, at.y, at.vp), o = ray.origin, d = ray.dir;
    args.ray = [inv[0] * o.x + inv[1] * o.y + inv[2] * o.z + inv[3], inv[4] * o.x + inv[5] * o.y + inv[6] * o.z + inv[7], inv[8] * o.x + inv[9] * o.y + inv[10] * o.z + inv[11],
      inv[0] * d.x + inv[1] * d.y + inv[2] * d.z, inv[4] * d.x + inv[5] * d.y + inv[6] * d.z, inv[8] * d.x + inv[9] * d.y + inv[10] * d.z];
  }
  // 替换时这一层直接选着的部件也清（clickCalls 空处 replace 的部件那一半；网格自己的选区由命令清，清之前它要数「已经选着没有」）
  const parts = args.mode === "replace" ? clickCalls(ctx.reader, ctx.sceneGuid, null, "replace").filter((c) => c.name === "asset.setPropertyValues") : [];
  const calls: readonly Call[] = [...parts, { name: "mesh.selectLoop", args: args as Call["args"] }];
  const what = hit!.domain === "face" ? "面环" : at.mods.ctrl ? "边圈" : "边环";
  return { label: `选${what}`, frame: () => calls };
}
