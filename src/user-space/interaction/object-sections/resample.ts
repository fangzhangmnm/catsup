// src/user-space/interaction/object-sections/resample.ts —— 「改分辨率…」的弹窗：有哪几格、换了值交哪条命令（绘制工单第 89 刀）。
// created 2026-12-17 by Claude Opus 5.5。弹窗用现成的（../dialog.ts）：改一格 = 从原来的样子重做，确定 = 一步，取消 = 像没做过。
// 这里只有声明，不碰像素、不碰 UV。两种 UV map 各一条命令：
//   · 归自动管的 = paint.resample：第一格是 texel density（开的时候 = 政策里记着的）。倍数是 ×1 也照做：合并进来的面密度可以不一样，这一下把它们统一成这个密度。
//   · 别的（手动、没有指派）= paint.scale_atlas：排法不动，第一格是画布多宽。
// 新的大小 = 第一格 × 「再乘」那一格。两格都一直露着：选了倍数下面的钮不挪（家族根 CLAUDE.md「快毕业的界面位置要稳」）。
import type { AssetDoc, AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { EnumOption, NumberOption, OptionValue, TextOption } from "../../../controller/tool-options.ts";
import { RESAMPLE_FILTERS, uvMapCanvas } from "../../../systems/paint/index.ts";
import { UNWRAP_METHOD, UV_POLICY, readUvPolicyEntry } from "../../../systems/auto-uv/index.ts";
import type { LastStepEdit } from "../../tools/tool.ts";

/** 上一次选的方式。 */
export interface ResampleChoices { filter: string }

const TIMES: EnumOption = { kind: "enum", label: "再乘", def: "1", scope: "session", values: [
  { id: "0.25", label: "÷4" }, { id: "0.5", label: "÷2" }, { id: "1", label: "×1" }, { id: "2", label: "×2" }, { id: "4", label: "×4" },
] };
/** 放大缩小的方式：有哪几种、先后、默认（第一个）只在绘制系统的 RESAMPLE_FILTERS；这里只写给人看的名字（照画画软件 src/frontend/resample-modes.ts）。
 *  画画的「画布重采样」没有样条，自由变换有；双三次默认、样条留作自选是 user 2026-07-29 在画画里定的。 */
const FILTER_LABELS: Readonly<Record<(typeof RESAMPLE_FILTERS)[number], string>> = { bicubic: "双三次（高质量）", area: "缩小优化（清晰）", linear: "双线性（软）", spline: "样条（反复改不糊）", nearest: "最近邻（像素画）" };
const FILTER: EnumOption = { kind: "enum", label: "插值", def: RESAMPLE_FILTERS[0], scope: "session", values: RESAMPLE_FILTERS.map((id) => ({ id, label: FILTER_LABELS[id] })) };
const number = (label: string, def: number, min: number): NumberOption => ({ kind: "number", label, def, min, max: 1e6, step: 1, scope: "session" });
const SIZE: TextOption = { kind: "text", label: "画布" };

/** 对着一个定义的一个 UV map 开的弹窗；开不了 = 一句为什么。 */
export function resampleEdit(reader: AssetReader, asset: Guid, column: string, choices: ResampleChoices): LastStepEdit | string {
  const canvas = uvMapCanvas(reader, asset, column);
  if (canvas === "none") return "没有图照这个 UV map 画";
  if (canvas === "folded") return "画布还在解开，等一下再点";
  const read = readUvPolicyEntry((reader.find(asset, []) as AssetDoc | undefined)?.[UV_POLICY], column);
  if (read === "unreadable") return "uv_policy 里这个 UV map 的条目读不懂";
  const auto = read.entry?.method === UNWRAP_METHOD.perFace, density = read.entry?.density;
  if (auto && density === undefined) return "这个 UV map 没写 texel density，先在上面那一格填一个";
  const base = auto ? density! : canvas.width;
  const wanted = (v: Readonly<Record<string, OptionValue>>): number => Number(v.size) * Number(v.times);
  return {
    title: "改分辨率",
    fields: [{ key: "size", def: number(auto ? "texel / 米" : "画布宽", base, auto ? 0.01 : 1) }, { key: "times", def: TIMES }, { key: "filter", def: FILTER }],
    values: { size: base, times: "1", filter: choices.filter },
    changed(v) {
      const filter = choices.filter = String(v.filter);
      if (auto) return [{ name: "paint.resample", args: { asset, uv_map: column, texel_density: wanted(v), filter } }];
      const width = Math.max(1, Math.round(wanted(v)));
      if (width === canvas.width) throw new Error("和现在一样大");
      return [{ name: "paint.scale_atlas", args: { asset, uv_map: column, width, filter } }];
    },
    computed(v) {
      const now = uvMapCanvas(reader, asset, column), scale = wanted(v) / canvas.width;
      const text = `${canvas.width} × ${canvas.height} → ${typeof now === "string" ? "？" : `${now.width} × ${now.height}`}`;
      return [{ key: "canvas", def: SIZE, value: !auto && !Number.isInteger(scale) ? `${text}，chart 可能压半格` : text }];
    },
  };
}
