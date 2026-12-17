// src/user-space/tools/paint/density-items.ts —— 右键「贴图密度 ›」（这个叫法 user 12-17 定的：「密度两个字看不懂，改成贴图密度」）：选着的面比别处画得细、画得粗（绘制工单 ai-docs/20261209-paint-workorder.md 第 66 刀；UX 表第 129 件「头和眼睛能智能增加分辨率，不用拆部件」）。
// created 2026-12-17 by Claude Opus 5.5。user 12-17：「我们不是刷子，是右键，那么这样确实更好，就不会一直resample」。
//   · 出不出：这一层有自己的画布（image_mapping 里有带自己的图的一行），并且选着面（点在一张没选着的面上 = 弹之前先只选它，照那一张算）。手动的 UV map 照出，做的时候命令说为什么不做。
//   · 那一格的右上角写现在的倍数（×2；几张面不一样 = ×1–2；读不出 = ×?）。下一层三格：×2、÷2、还原（都是 1 了 = 不出）。
//   · 任意倍数、取样在马后炮里改：从这一步之前的样子重做，不叠着取样两遍。
// 做什么 = 一条 paint.set_texel_density_scale；倍数存在哪、画怎么搬归绘制系统和 auto uv，这里不知道。画布太大 = 动作门问一句（../../interaction/consent-question.ts）。
import type { AssetDoc, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import { IMAGE_MAPPING, RESAMPLE_FILTERS, readImageMapping } from "../../../systems/paint/index.ts";
import { texelDensityScaleOf } from "../../../systems/auto-uv/index.ts";
import { selectedElements } from "../../../../lib/editor-scene/index.ts";
import { RESAMPLE_FILTER_OPTION, type ResampleChoices } from "./resample-options.ts";
import type { ContextTarget, LastStepEdit, PointerSample, SelectionWindowItem, ToolCtx } from "../tool.ts";

/** 上一次选的取样（这一次开页面期间）。 */
const choices: ResampleChoices = { filter: RESAMPLE_FILTERS[0] };
/** 倍数给人看：整数照写，别的最多三位小数。 */
const shown = (v: number): string => `×${Number(v.toFixed(3))}`;

export function densityItems(ctx: ToolCtx, at: PointerSample, on: ContextTarget): SelectionWindowItem[] {
  const layer = ctx.layer;
  if (on !== "element") return [];
  const columns = [...new Set(readImageMapping((ctx.reader.find(layer, []) as AssetDoc | undefined)?.[IMAGE_MAPPING]).filter((r) => r.image).map((r) => r.uv))];
  if (!columns.length) return [];
  const hit = ctx.pick(at), own = hit !== null && hit.asset === layer && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]);
  const now = ctx.selection, faces = own && !now[hit.domain].includes(hit.row) ? (hit.domain === "face" ? [hit.row] : []) : [...now.face];
  if (!faces.length) return [];
  const scales = new Set(columns.flatMap((c) => faces.map((f) => texelDensityScaleOf(ctx.reader, layer, c, f)))), one = scales.size === 1 ? [...scales][0]! : null;
  const known = [...scales].filter((v) => v !== null), hint = known.length < scales.size ? "×?" : one !== null ? shown(one) : `${shown(Math.min(...known))}–${Number(Math.max(...known).toFixed(3))}`;
  const item = (id: string, label: string, stepLabel: string, icon: string, how: "times" | "set", by: number): SelectionWindowItem => {
    let ran: readonly number[] | null = null;   // 跑的那一刻选着的面（马后炮照它）
    const call = (fs: readonly number[], v: number, filter: string): ApiCall => ({ name: "paint.set_texel_density_scale", args: { asset: layer as Guid, faces: Int32Array.from(fs), ...(how === "times" ? { times: v } : { texel_density_scale: v }), filter } });
    return { id, label, stepLabel, icon,
      calls: () => { const fs = ran = selectedElements(ctx.reader, layer, "face"); return fs.length ? [call(fs, by, choices.filter)] : []; },
      lastStepEdit: (): LastStepEdit | null => {
        const fs = ran;
        if (!fs?.length) return null;
        const filter = { key: "filter", def: RESAMPLE_FILTER_OPTION };
        return { title: "贴图密度", fields: how === "times" ? [{ key: "times", def: { kind: "number", label: "再乘", def: by, min: 0.01, max: 64, step: 0.5, scope: "session", pinned: "bar" } }, filter] : [filter],
          values: { ...(how === "times" ? { times: by } : {}), filter: choices.filter },
          changed: (v) => { const n = how === "times" ? Number(v.times) : by; if (!(n > 0)) return null; choices.filter = String(v.filter); return [call(fs, n, choices.filter)]; } };
      } };
  };
  return [{ id: "texelDensity", label: "贴图密度", hint, children: [
    item("texelDensity.double", "×2", "贴图密度 ×2", "new", "times", 2), item("texelDensity.half", "÷2", "贴图密度 ÷2", "minus", "times", 0.5),
    ...(one === 1 ? [] : [item("texelDensity.reset", "还原", "还原贴图密度", "reset-transform", "set", 1)]),
  ] }];
}
