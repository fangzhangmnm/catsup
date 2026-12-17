// src/user-space/tools/paint/bucket.ts —— 绘制模式的油漆桶：点一张面，把一片面的 texel 在点着的图层上填成手上的颜色，或者清空。
// created 2026-12-15 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 65 刀）。
//   user 12-15：「不要用weebpaint的别扭的油漆桶是套索，而就是油漆桶是immediate的」：点一下就填，不画选区、不预览确认。
// ②c 无需选区的直接指令式模式工具。手势 = 一次做完（ToolGesture.atOnce；绘制返工工单第 26 刀，2026-12-17）：按下那一点定下一片 → 一条 paint.fill → 当场落定 = 一步撤销。按住拖 = 只填按下的那一片。
// 落定之后用马后炮改（user 12-17：「点一下就诺定，用马后炮改同意」）：颜色、清空、范围、停在哪，都照按下时点中的那张面重新算。改的只是这一步，不写回工具的选项。
// 一片是什么 = 选项「范围」「停在」（绘制工单第 84 刀，user 12-15：「宁漏杀不滥杀」→ 棱、UV 接缝默认都开，碰到任何一种就停），走法经 ctx.faceRegion（引擎交的）；怎么填归绘制系统。这里只把点中的那一点换成一批面。
// 清空 = 橡皮式的桶（选项 erase；user 12-17：「可以顺便带着」）：前提和橡皮一样，不看「锁定不透明度」。
import type { LastStepEdit, ToolClass, ToolCtx, PointerSample, ToolGesture } from "../tool.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import { TOOL_OPTIONS, type OptionDef, type OptionValue } from "../../../controller/tool-options.ts";
import { paintTargetState } from "../../../systems/paint/index.ts";
import { brushPremise, canvasGrewTooBig, hexToRgb, lockedSaid, paintPremise, seenRayOf } from "./brush.ts";

export const PAINT_BUCKET = "paint_bucket";

type Values = Readonly<Record<string, OptionValue | undefined>>;
/** 马后炮里改得到的几格：就是工具的这几格选项。颜色、范围、清空露在条上，停在哪收进「…」。 */
const EDITABLE = ["color", "range", "erase", "stopAtSharp", "stopAtUvSeam"] as const, EDIT_BAR: ReadonlySet<string> = new Set(["color", "range", "erase"]);

function bucketBegin(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const layer = ctx.layer, target = ctx.paintTarget;
  if (paintTargetState(ctx.reader, layer, target).kind !== "ready") return null;
  const ray = seenRayOf(ctx, at), hit = ray ? ctx.surfaceHit(layer, ray) : null;
  if (!hit) { ctx.hint("点在模型上填"); return null; }
  if (hit.storedFace < 0) { ctx.hint("这张面是修改器算出来的、不在存着的网格里，填不了"); return null; }
  const from = hit.storedFace, paintLayer = ctx.paintLayer, faceRegion = ctx.faceRegion, defs = TOOL_OPTIONS.paint_bucket, o = ctx.config.options;
  const values = Object.fromEntries(EDITABLE.map((k): [string, OptionValue] => [k, (o as Values)[k] ?? defs[k].def]));
  /** 照这几格的值，这一下要交的；那一片读不出来 = null。 */
  const callOf = (v: Values): { readonly call: ApiCall; readonly count: number } | null => {
    const range = String(v.range), faces = faceRegion(from, range === "face" ? { kind: "face" } : range === "linked" ? { kind: "all" } : { kind: "connected", stopAt: { sharp: v.stopAtSharp === true, uvSeam: v.stopAtUvSeam === true } });
    return faces && { count: faces.length, call: { name: "paint.fill", args: { asset: layer, semantic: target, faces: Int32Array.from(faces), ...(v.erase === true ? { erase: true } : { color: hexToRgb(v.color!) }), ...(paintLayer !== null ? { layer: paintLayer } : {}) } } };
  };
  const first = callOf(values);
  if (!first) { ctx.hint("这一片面读不出来"); return null; }
  const tooBig = canvasGrewTooBig(ctx, layer, target), erase = values.erase === true;
  return {
    label: erase ? "清空" : "填色",
    atOnce: true,
    frame: () => [first.call],
    settled: (_c, comments) => lockedSaid(comments) ?? (comments.some((c) => c.code === "uvPolicyManual" || c.code === "uvPolicyNotAssigned") ? "这个 UV map 是手动的：没有位置的面没填上，先展 UV" : tooBig() ?? `${erase ? "清空" : "填"}了 ${first.count} 张面`),
    lastStepEdit: (): LastStepEdit => ({
      title: "油漆桶",
      fields: EDITABLE.map((key) => { const { pinned: _, ...def }: OptionDef = defs[key]; return { key, def: (EDIT_BAR.has(key) ? { ...def, pinned: "bar" } : def) as OptionDef }; }),
      values,
      changed(v) { const c = callOf(v); return c && [c.call]; },
    }),
  };
}

/** 悬停时说这一下会填到哪（照现在的「范围」「停在」）。 */
function bucketHint(ctx: ToolCtx): string {
  const o = ctx.config.options, does = o.erase === true ? "清空" : "填";
  if (o.range === "face") return `点一下 = 只${does}这一张面`;
  if (o.range === "linked") return `点一下 = ${does}连着的全部`;
  return o.stopAtSharp === true || o.stopAtUvSeam === true ? `点一下 = 从点中的面往外${does}，碰到勾了的边就停` : `点一下 = 从点中的面往外${does}（「停在」都没勾 = 不停）`;
}

export const PAINT_BUCKET_TOOL: ToolClass = {
  id: PAINT_BUCKET,
  premise: (ctx) => (ctx.config.options.erase === true ? brushPremise(ctx) : paintPremise(ctx)),
  mode: { kind: "no-selection-command", begin: bucketBegin, hover: (ctx) => ctx.hint(bucketHint(ctx)),
    keys: { any: [{ keys: "点", does: "填这一片" }, { keys: "Shift+X", does: "吸管" }, { keys: "B", does: "换成画笔" }] } },
};
