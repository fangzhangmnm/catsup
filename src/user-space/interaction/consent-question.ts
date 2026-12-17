// src/user-space/interaction/consent-question.ts —— 命令没做、说「太大了，要做得明说」= 问人一句，人答应了带着那个参数再叫一次（绘制工单第 66 刀）。
// created 2026-12-17 by Claude Opus 5.5。user 12-17：「×2 之后画布超过上限就不做，说明原因。不对，需要和其他的护栏对齐，其他的都是yes no的」。
// 哪个代号可以问、问什么、答应了调用怎么改，只写在这一处；即时命令、弹窗、马后炮三条路都问它。
// 加一种 = 命令那一头：不做、说一个代号，另有一个可以省的参数表示「照做」；这里加一条。
import type { ApiCall } from "../../systems/api/index.ts";
import type { LastStepEdit, YesNoQuestion } from "../tools/tool.ts";

interface Said { readonly code: string; readonly width?: unknown; readonly height?: unknown }
/** 命令说的话里有没有可以问人的；没有 = null。 */
export function consentQuestion(title: string, comments: readonly { readonly code: string }[]): YesNoQuestion | null {
  const big = (comments as readonly Said[]).find((c) => c.code === "canvasTooBig");
  return big ? { title, text: `画布会变成 ${String(big.width)} × ${String(big.height)}，可能很慢，iPad 上可能被系统关掉。要继续吗？`, yes: "继续" } : null;
}
/** 人答应了：同一串调用，带上「照做」的参数。 */
export const consented = (calls: readonly ApiCall[]): readonly ApiCall[] => calls.map((c): ApiCall => {
  switch (c.name) {
    case "paint.resample": return { name: c.name, args: { ...c.args, allow_large_canvas: true } };
    case "paint.scale_atlas": return { name: c.name, args: { ...c.args, allow_large_canvas: true } };
    case "paint.set_texel_density_scale": return { name: c.name, args: { ...c.args, allow_large_canvas: true } };
    default: return c;
  }
});
/** 人答应了的那一步的马后炮：之后改参数不再问同一句。 */
export const consentedEdit = (e: LastStepEdit): LastStepEdit => ({ ...e, changed: (v) => { const c = e.changed(v); return c && consented(c); } });
