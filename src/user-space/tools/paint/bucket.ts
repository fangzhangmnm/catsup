// src/user-space/tools/paint/bucket.ts —— 绘制模式的油漆桶：点一张面，把一片面的 texel 在点着的图层上填成手上的颜色。
// created 2026-12-15 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 65 刀）。
//   user 12-15：「不要用weebpaint的别扭的油漆桶是套索，而就是油漆桶是immediate的」：点一下就填，不画选区、不预览确认。
// ②c 无需选区的直接指令式模式工具。一下 = 一条 paint.fill = 一步撤销。按住拖 = 只填按下的那一片（拖过去的不跟着填）。
// 一片是什么 = 选项「范围」「停在」（绘制工单第 84 刀，user 12-15：「宁漏杀不滥杀」→ 棱、UV 接缝默认都开，碰到任何一种就停），走法经 ctx.faceRegion（引擎交的）；怎么填归绘制系统。这里只把点中的那一点换成一批面。
import type { ToolClass, ToolCtx, PointerSample, ToolGesture } from "../tool.ts";
import { paintTargetState } from "../../../systems/paint/index.ts";
import { canvasGrewTooBig, hexToRgb, lockedSaid, paintPremise, seenRayOf } from "./brush.ts";

export const PAINT_BUCKET = "paint_bucket";

function bucketBegin(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const layer = ctx.layer, target = ctx.paintTarget;
  if (paintTargetState(ctx.reader, layer, target).kind !== "ready") return null;
  const ray = seenRayOf(ctx, at), hit = ray ? ctx.surfaceHit(layer, ray) : null;
  if (!hit) { ctx.hint("点在模型上填"); return null; }
  if (hit.storedFace < 0) { ctx.hint("这张面是修改器算出来的、不在存着的网格里，填不了"); return null; }
  const o = ctx.config.options, range = String(o.range);
  const faces = ctx.faceRegion(hit.storedFace, range === "face" ? { kind: "face" } : range === "linked" ? { kind: "all" } : { kind: "connected", stopAt: { sharp: o.stopAtSharp === true, uvSeam: o.stopAtUvSeam === true } });
  if (!faces) { ctx.hint("这一片面读不出来"); return null; }
  const paintLayer = ctx.paintLayer, color = hexToRgb(o.color ?? "#202020");
  const tooBig = canvasGrewTooBig(ctx, layer, target);
  let given = false;   // 一下只交一次：累加的手势，后面的帧什么都不加
  return {
    label: "填色",
    frame: () => null,
    append() {
      if (given) return { keep: [] };
      given = true;
      return { keep: [{ name: "paint.fill", args: { asset: layer, semantic: target, faces: Int32Array.from(faces), color, ...(paintLayer !== null ? { layer: paintLayer } : {}) } }] };
    },
    settled: (_c, comments) => lockedSaid(comments) ?? (comments.some((c) => c.code === "uvPolicyManual" || c.code === "uvPolicyNotAssigned") ? "这个 UV map 是手动的：没有位置的面没填上，先展 UV" : tooBig() ?? `填了 ${faces.length} 张面`),
  };
}

/** 悬停时说这一下会填到哪（照现在的「范围」「停在」）。 */
function bucketHint(ctx: ToolCtx): string {
  const o = ctx.config.options;
  if (o.range === "face") return "点一下 = 只填这一张面";
  if (o.range === "linked") return "点一下 = 填连着的全部";
  return o.stopAtSharp === true || o.stopAtUvSeam === true ? "点一下 = 从点中的面往外填，碰到勾了的边就停" : "点一下 = 从点中的面往外填（「停在」都没勾 = 不停）";
}

export const PAINT_BUCKET_TOOL: ToolClass = {
  id: PAINT_BUCKET,
  premise: paintPremise,
  mode: { kind: "no-selection-command", begin: bucketBegin, hover: (ctx) => ctx.hint(bucketHint(ctx)),
    keys: { any: [{ keys: "点", does: "填这一片" }, { keys: "Shift+X", does: "吸管" }, { keys: "B", does: "换成画笔" }] } },
};
