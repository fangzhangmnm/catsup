// src/user-space/interaction/image-import-step.ts —— 「一次导入」：一张图从导入模块进文档的那一步（导入工单第一期第 3 刀）。
// created 2026-12-18 by Claude Opus 5.5。设计 = ai-docs/20261217-import-workorder.md 第二节第 5、6、16 条。
//
// 交出去的是一份 LastStepEdit：弹窗（./dialog.ts）先照它开着一个手势、改一格重跑，确定之后同一份交给马后炮（./last-step-edit.ts）接着改。
// 拼法写在这里（用户态），不立新的系统：几条现成的命令拼成一步——
//   part.add_child（新的 mesh 定义，摆在现在这一层的原点）→ mesh.add_primitive（一张平面，平放，长边 1 米）
//   → document.asset.add_attribute + set_attribute_values（手动的 UV：画布的左上 = 平面的 -x +y 那一角，一格 texel 对一个像素）
//   → paint.add_image（method manual：auto uv 记成手动、不铺；画布 = 这一列占着的范围 = 图的大小）→ paint.add_layer（像素经 buffers 过门）。
// 平放、原点、大小是第 4 刀的事（摆平面）：这一刀只摆一个固定的样子，好让弹窗有东西比着看。
//
// 原图由谁拿着、什么时候放（导入工单第二节第 6 条：原图不进历史）：
//   · 原图只住导入模块的这一次导入里（ImageImport；这个文件拿着它）。过门进文档的只有照配方算出来的那张图（paint.add_layer 的 pixels）。
//   · 弹窗、马后炮只拿着这一份 LastStepEdit；最后一个拿着它的放手时叫 release（= 这一次导入 close，原图放掉）：
//     弹窗取消、确定了没落定 = 弹窗叫；确定落定了 = 交给马后炮，马后炮收起（撤销、做了别的、关掉、换一份文档）= 马后炮叫。
//   · release 之后再改值 = 抛（导入模块的 closed），马后炮说「没改成」；要重调 = 重新导入。
// 三维的词（mesh、UV、图层）不进导入模块；导入模块的词（配方、取样）只在这里翻成三维的命令。

import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { EnumOption, NumberOption, OptionValue } from "../../controller/tool-options.ts";
import type { LastStepEdit } from "../tools/tool.ts";
import { SAMPLINGS, type ImageImport, type Sampling } from "../../image-import/index.ts";

/** 一开始的最长边上限（像素）：源图更大 = 先缩到这么大（马后炮、弹窗里改得回去，最大到源图的大小）。 */
export const IMPORT_DEFAULT_LONGEST_EDGE = 2048;
/** 平面的长边多长（米）。第 4 刀换成照视口、拖出来的大小。 */
const PLANE_LONG_SIDE = 1;
/** 新的画照的 UV map（corner 列）的名字。 */
const UV_COLUMN = "UVMap";

const SAMPLING_LABEL: Readonly<Record<Sampling, string>> = { area: "按面积平均", nearest: "最近一格（像素画）" };
const samplingOption = (def: Sampling): EnumOption => ({ kind: "enum", label: "取样", def, scope: "session", values: SAMPLINGS.map((id) => ({ id, label: SAMPLING_LABEL[id] })) });
const edgeOption = (def: number, max: number): NumberOption => ({ kind: "number", label: "最长边", def, min: 1, max, step: 1, unit: "px", scope: "session" });

export interface ImageImportStepDeps {
  /** 这一次导入（导入模块的）：交给这一份之后归它管，release 时 close。 */
  readonly imp: ImageImport;
  /** 新的平面放进谁（现在在的这一层的那样东西）。 */
  readonly owner: Guid;
  /** 铸 GUID。只在开的时候铸一次：弹窗重跑、马后炮重做都用同一份。 */
  readonly mint: () => string;
}

/** 照这一次导入开一份「一次导入」。 */
export function imageImportStep(d: ImageImportStepDeps): LastStepEdit {
  const { imp, owner } = d, src = imp.recipe().source, longest = Math.max(src.width, src.height);
  const asset = d.mint(), part = d.mint(), image = d.mint();
  const name = src.name.replace(/\.[^./\\]+$/, "") || "图片";
  const first = Math.min(longest, IMPORT_DEFAULT_LONGEST_EDGE);
  imp.setOutput({ longest_edge: first, sampling: "area" });
  let released = false;
  return {
    title: "导入图片",
    fields: [{ key: "longest_edge", def: edgeOption(first, longest) }, { key: "sampling", def: samplingOption("area") }],
    values: { longest_edge: first, sampling: "area" },
    changed(v: Readonly<Record<string, OptionValue>>): readonly ApiCall[] {
      const edge = Math.round(Number(v.longest_edge));
      imp.setOutput({ longest_edge: edge >= longest ? null : edge, sampling: String(v.sampling) as Sampling });   // 不对 = 抛，弹窗、马后炮照常说
      const out = imp.confirm().image, { width: w, height: h } = out;
      const sx = w >= h ? PLANE_LONG_SIDE : PLANE_LONG_SIDE * w / h, sy = w >= h ? PLANE_LONG_SIDE * h / w : PLANE_LONG_SIDE;
      return [
        { name: "part.add_child", args: { owner, geometry_type: "mesh", new_asset: asset, new_part: part, name } },
        { name: "mesh.add_primitive", args: { asset, kind: "plane", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [sx, sy, 0] } },
        ...planeUvCalls(asset, w, h),
        { name: "paint.add_image", args: { asset, new_image: image, uv_map: UV_COLUMN, method: "manual" } },
        { name: "paint.add_layer", args: { asset, name, pixels: out.data, rect: { x: 0, y: 0, w, h } } },
      ];
    },
    release() { if (!released) { released = true; imp.close(); } },
  };
}

/** 一张新平面（mesh.add_primitive 的 plane：四个角照 -x-y、+x-y、+x+y、-x+y 的先后，面朝 +z）上的手动 UV：
 *  画布的左上（texel 原点，v 往下）= 平面的 -x +y 那一角，从 +z 往下看图是正的。 */
function planeUvCalls(asset: Guid, w: number, h: number): readonly ApiCall[] {
  return [
    { name: "document.asset.add_attribute", args: { asset, domain: "corner", spec: { name: UV_COLUMN, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } } },
    { name: "document.asset.set_attribute_values", args: { asset, domain: "corner", attribute: UV_COLUMN, indices: Int32Array.of(0, 1, 2, 3), values: Float64Array.of(0, h, w, h, w, 0, 0, 0) } },
  ];
}
