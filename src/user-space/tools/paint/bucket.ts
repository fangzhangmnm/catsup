// src/user-space/tools/paint/bucket.ts —— 绘制模式的油漆桶：点一下，从那个 texel 往外、颜色连着的一片在点着的图层上填成手上的颜色，或者清空。
// created 2026-12-15 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 65 刀）。
// edited 2026-12-17 by Claude Opus 5.5（第 72、73 刀；user：「这个变成默认的油漆桶，容隙是可选项。之前那个无脑的可以退役了」）：按画上的颜色漫延，跨 UV 接缝、被线挡住；按面填的三档「范围」没有了。
//   user 12-15：「不要用weebpaint的别扭的油漆桶是套索，而就是油漆桶是immediate的」：点一下就填，不画选区、不预览确认。
// ②c 无需选区的直接指令式模式工具。手势 = 一次做完（ToolGesture.atOnce；绘制返工工单第 26 刀，2026-12-17）：一条 paint.flood_fill → 当场落定 = 一步撤销。按住拖 = 只填按下的那一片。
// 落定之后用马后炮改（user 12-17：「点一下就诺定，用马后炮改同意」）：每一格选项都照按下时点中的那一格重新算。改的只是这一步，不写回工具的选项。
// 一片是什么、停在哪、没有 uv 的面怎么办、照哪个图层判 = 绘制系统（paint.flood_fill）。这里只把点中的那一点换成一张面和一个 texel。
// 清空 = 橡皮式的桶（选项 erase；user 12-17：「可以顺便带着」）：前提和橡皮一样，不看「锁定不透明度」。
import type { LastStepEdit, ToolClass, ToolCtx, PointerSample, ToolGesture } from "../tool.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import { TOOL_OPTIONS, type OptionDef, type OptionValue } from "../../../controller/tool-options.ts";
import { paintLayerPath, paintReferenceLayer, paintTargetState } from "../../../systems/paint/index.ts";
import { brushPremise, canvasGrewTooBig, hexToRgb, lockedSaid, paintPremise, seenRayOf } from "./brush.ts";

export const PAINT_BUCKET = "paint_bucket";

type Values = Readonly<Record<string, OptionValue | undefined>>;
/** 马后炮里改得到的几格：就是工具的这几格选项。颜色、清空、容隙、自动扩张露在条上，别的收进「…」。 */
const EDITABLE = ["color", "erase", "closeGaps", "gapWidth", "autoExpand", "expandWidth", "stopAtSharp", "stopAtUvSeam", "tolerance"] as const, EDIT_BAR: ReadonlySet<string> = new Set(["color", "erase", "closeGaps", "gapWidth", "autoExpand", "expandWidth"]);

function bucketBegin(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const layer = ctx.layer, target = ctx.paintTarget, state = paintTargetState(ctx.reader, layer, target);
  if (state.kind !== "ready") return null;
  const ray = seenRayOf(ctx, at), hit = ray ? ctx.surfaceHit(layer, ray, state.uv) : null;
  if (!hit) { ctx.hint("点在模型上填"); return null; }
  if (hit.storedFace < 0) { ctx.hint("这张面是修改器算出来的、不在存着的网格里，填不了"); return null; }
  const face = hit.storedFace, texel = hit.texel ?? null, paintLayer = ctx.paintLayer, defs = TOOL_OPTIONS.paint_bucket, o = ctx.config.options;
  const values = Object.fromEntries(EDITABLE.map((k): [string, OptionValue] => [k, (o as Values)[k] ?? defs[k].def]));
  const callOf = (v: Values): ApiCall => ({ name: "paint.flood_fill", args: { asset: layer, semantic: target, face, ...(texel ? { texel: [texel[0], texel[1]] as [number, number] } : {}), ...(v.erase === true ? { erase: true } : { color: hexToRgb(v.color!) }),
    tolerance: Number(v.tolerance), gap: v.closeGaps === true ? Math.round(Number(v.gapWidth)) : 0, expand: v.autoExpand === true ? Math.round(Number(v.expandWidth)) : 0, stop_at_sharp: v.stopAtSharp === true, stop_at_uv_seam: v.stopAtUvSeam === true, ...(paintLayer !== null ? { layer: paintLayer } : {}) } });
  const first = callOf(values), tooBig = canvasGrewTooBig(ctx, layer, target), erase = values.erase === true;
  return {
    label: erase ? "清空" : "填色",
    atOnce: true,
    frame: () => [first],
    settled: (_c, comments) => lockedSaid(comments) ?? (comments.some((c) => c.code === "uvPolicyManual" || c.code === "uvPolicyNotAssigned") ? "这个 UV map 是手动的：没有位置的面没填上，先展 UV" : tooBig() ?? `${erase ? "清空" : "填"}了颜色连着的一片`),
    lastStepEdit: (): LastStepEdit => ({
      title: "油漆桶",
      fields: EDITABLE.map((key) => { const { pinned: _, ...def }: OptionDef = defs[key]; return { key, def: (EDIT_BAR.has(key) ? { ...def, pinned: "bar" } : def) as OptionDef }; }),
      values,
      changed: (v) => [callOf(v)],
    }),
  };
}

/** 悬停时说这一下会填到哪（照现在的选项）。设了参考层 = 写明照哪一层的线停；它或者外面的组藏着也说：藏着照样起作用（画画的规矩），不说人看不出颜色为什么停在那里（第 94 刀重新打开的第 2 处）。 */
function bucketHint(ctx: ToolCtx): string {
  const o = ctx.config.options, ref = referenceSaid(ctx), stops = [ref ? `「${ref.name}」里的线` : "线", ...(o.stopAtSharp === true ? ["棱"] : []), ...(o.stopAtUvSeam === true ? ["标了的 UV 接缝"] : [])];
  return `点一下 = ${o.erase === true ? "清空" : "填"}颜色连着的一片，碰到${stops.join("、")}就停${ref?.hidden ? `（参考层「${ref.name}」${ref.hidden === "self" ? "藏着" : "所在的组藏着"}，照样起作用）` : ""}${o.closeGaps === true ? `；窄过 ${Number(o.gapWidth)} 个 texel 的缺口不漏` : ""}`;
}
/** 这一层的画设了参考层 = 它的名字、藏没藏（自己藏着 / 外面的组藏着）；没设 = null。 */
function referenceSaid(ctx: ToolCtx): { readonly name: string; readonly hidden: "self" | "group" | null } | null {
  const id = paintReferenceLayer(ctx.reader, ctx.layer, ctx.paintTarget), path = id === null ? null : paintLayerPath(ctx.reader, ctx.layer, ctx.paintTarget, id);
  if (!path) return null;
  const self = path[path.length - 1];
  return { name: self.name, hidden: !self.visible ? "self" : path.slice(0, -1).some((g) => !g.visible) ? "group" : null };
}

export const PAINT_BUCKET_TOOL: ToolClass = {
  id: PAINT_BUCKET,
  premise: (ctx) => (ctx.config.options.erase === true ? brushPremise(ctx) : paintPremise(ctx)),
  mode: { kind: "no-selection-command", begin: bucketBegin, hover: (ctx) => ctx.hint(bucketHint(ctx)),
    keys: { any: [{ keys: "点", does: "填这一片" }, { keys: "Shift+X", does: "吸管" }, { keys: "B", does: "换成画笔" }] } },
};
