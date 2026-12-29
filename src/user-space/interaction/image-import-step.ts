// src/user-space/interaction/image-import-step.ts —— 「一次导入」：一张图从导入模块进文档、摆成一张图片平面的那一步（导入工单第一期第 3、4 刀）。
// created 2026-12-18 by Claude Opus 5.5。设计 = ai-docs/20261217-import-workorder.md 第二节第 5、6、9、10、11、16 条。
//
// 交出去的是一份 ImageImportStep（= 一份 LastStepEdit，多一个口 place）：
//   · 交互内核一拿到图就叫 place(这一层的原点、照视口合适的宽)、落定成一步，同一份交给马后炮接着改（第 5 刀，user 12-18：生在这一层的原点，大小在马后炮里调；
//     第 4 刀的「放图片」那把工具拿掉了）。默认的宽和立着朝哪边 = 下面的 defaultImagePlace。
//   · 弹窗（./dialog.ts）也认它（第 3 刀的样子），产品里不走，测试里还走。
// 拼法写在这里（用户态），不立新的系统：几条现成的命令拼成一步——
//   part.add_child（新的 mesh 定义，摆在 at，轴照这一层）→ mesh.add_primitive（一张平面：平放在 xy 面上 / 立着朝 facing）
//   → document.asset.add_attribute + set_attribute_values（手动的 UV：画布的左上 = 图的左上那一角，一格 texel 对一个像素）
//   → paint.add_image（method manual，texel_density = 图的像素 ÷ 平面的宽）→ paint.add_layer（像素经 buffers 过门）
//   → 当参考用 = document.part.set_property select_locked（锁定选择）。
// 原点 = 原点的规则（../tools/origin-rule.ts）：来源 = 图自己的坐标（像素的原点 = 左上角），朝上 = z。缺省：平放 = 居中、中；立着 = 居中、底（user 12-17）。
//   换平放 / 立着时，原点两格还是那一种的缺省 = 跟着换成另一种的缺省；人改过 = 不动（follow）。
// 宽、高锁着长宽比（follow：改一格，另一格跟着算）。宽 = 图横着那一边（平面的 x）。
//
// 原图由谁拿着、什么时候放（导入工单第二节第 6 条：原图不进历史）：
//   · 原图只住导入模块的这一次导入里（ImageImport；这个文件拿着它）。过门进文档的只有照配方算出来的那张图（paint.add_layer 的 pixels）。
//   · 最后一个拿着这一份的放手时叫 release（= 这一次导入 close，原图放掉）：落定了 = 交给马后炮，马后炮收起（撤销、做了别的、关掉）时叫；没落定成 = 交互内核当场叫。
//   · release 之后再改值 = 抛（导入模块的 closed），马后炮说「没改成」；要重调 = 重新导入。
// 三维的词（mesh、UV、图层）不进导入模块；导入模块的词（配方、取样）只在这里翻成三维的命令。

import { uiText } from "../../controller/ui-language.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import { SELECT_LOCKED } from "../../document-model/expansion/flags.ts";
import type { BoolOption, EnumOption, NumberOption, OptionValue } from "../../controller/tool-options.ts";
import type { LastStepEdit } from "../tools/tool.ts";
import { asOriginHorizontal, asOriginVertical, originBy, originHorizontalOption, originVerticalOption, type OriginHorizontal, type OriginVertical } from "../tools/origin-rule.ts";
import { SAMPLINGS, type ImageImport, type Sampling } from "../../image-import/index.ts";
import type { PointerFrame, Viewport } from "../../systems/pointer-frame/index.ts";
import { worldPerPx } from "../../view/camera.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { onScreen } from "../../systems/pick/index.ts";

/** 一开始的最长边上限（像素）：源图更大 = 先缩到这么大（马后炮里改得回去，最大到源图的大小）。 */
export const IMPORT_DEFAULT_LONGEST_EDGE = 2048;
/** 没摆过（弹窗直接开）、视口里量不出来（原点在镜头后面）时平面的宽（米）。 */
const UNPLACED_WIDTH = 1;
/** 默认的大小：长边 = 视口短边的这么多份，在这一层的原点那里的长度。 */
const FIT_SHARE = 0.5;
/** 新的画照的 UV map（corner 列）的名字。 */
const UV_COLUMN = "UVMap";

export type ImageOrientation = "flat" | "upright";
/** 立着的平面朝哪边：这一层的哪根水平轴（正、负）。 */
export type ImageFacing = "+x" | "-x" | "+y" | "-y";
/** 一次摆放：在主人那一层的坐标里，原点落在 at；立着时朝 facing。 */
export interface ImagePlace { readonly at: readonly [number, number, number]; readonly facing: ImageFacing }

const ORIGIN_DEFAULT: Readonly<Record<ImageOrientation, { readonly h: OriginHorizontal; readonly v: OriginVertical }>> = {
  flat: { h: "center", v: "middle" },
  upright: { h: "center", v: "bottom" },
};
const SAMPLING_LABEL: Readonly<Record<Sampling, string>> = { area: "按面积平均", nearest: "最近一格（像素画）" };
const samplingOption = (def: Sampling): EnumOption => ({ kind: "enum", label: "取样", def, scope: "session", section: uiText("像素", "Pixels"), values: SAMPLINGS.map((id) => ({ id, label: SAMPLING_LABEL[id] })) });
const edgeOption = (def: number, max: number): NumberOption => ({ kind: "number", label: "最长边", def, min: 1, max, step: 1, unit: "px", scope: "session", section: uiText("像素", "Pixels") });
const orientationOption = (def: ImageOrientation): EnumOption => ({ kind: "enum", label: "摆法", def, scope: "session", pinned: "bar", values: [{ id: "flat", label: "平放（平面图）" }, { id: "upright", label: "立着（立面图）" }] });
const lengthOption = (label: string, def: number): NumberOption => ({ kind: "number", label, def, min: 0.001, max: 100000, step: 0.001, quantity: { q: "length" }, scope: "session" });
const referenceOption = (def: boolean): BoolOption => ({ kind: "bool", label: "当参考用（锁定选择）", def, scope: "session" });

export interface ImageImportStepDeps {
  /** 这一次导入（导入模块的）：交给这一份之后归它管，release 时 close。 */
  readonly imp: ImageImport;
  /** 新的平面放进谁（现在在的这一层的那样东西）。 */
  readonly owner: Guid;
  /** 铸 GUID。只在开的时候铸一次：手势的每一帧、弹窗重跑、马后炮重做都用同一份。 */
  readonly mint: () => string;
}

/** 「一次导入」：一份 LastStepEdit（values 是现在的值），多一个口 place。 */
export interface ImageImportStep extends LastStepEdit {
  /** 摆在 p、宽 width（米，主人那一层的长度）：记下来（之后的马后炮照它），交这一刻的调用。做不成 = 抛（导入模块的话）。 */
  place(p: ImagePlace, width: number): readonly ApiCall[];
  /** 源图的长宽比（宽 ÷ 高）。 */
  readonly aspect: number;
  /** 现在的摆法（放图片的工具照它画预演）。 */
  readonly orientation: ImageOrientation;
}

/** 照这一次导入开一份「一次导入」。 */
export function imageImportStep(d: ImageImportStepDeps): ImageImportStep {
  const { imp, owner } = d, src = imp.recipe().source, longest = Math.max(src.width, src.height), aspect = src.width / src.height;
  const asset = d.mint(), part = d.mint(), image = d.mint();
  const name = src.name.replace(/\.[^./\\]+$/, "") || "图片";
  const first = Math.min(longest, IMPORT_DEFAULT_LONGEST_EDGE);
  imp.setOutput({ longest_edge: first, sampling: "area" });
  let place: ImagePlace = { at: [0, 0, 0], facing: "-y" };
  let values: Readonly<Record<string, OptionValue>> = {
    orientation: "flat", origin_h: ORIGIN_DEFAULT.flat.h, origin_v: ORIGIN_DEFAULT.flat.v,
    width: UNPLACED_WIDTH, height: UNPLACED_WIDTH / aspect, longest_edge: first, sampling: "area", reference: false,
  };
  let released = false;
  const callsOf = (v: Readonly<Record<string, OptionValue>>): readonly ApiCall[] => {
    const edge = Math.round(Number(v.longest_edge));
    imp.setOutput({ longest_edge: edge >= longest ? null : edge, sampling: String(v.sampling) as Sampling });   // 不对 = 抛，弹窗、马后炮照常说
    const out = imp.confirm().image, { width: w, height: h } = out;
    const W = Number(v.width), H = W / aspect;
    if (!(W > 0) || !Number.isFinite(W)) throw new Error("宽要大于 0");
    const upright = v.orientation === "upright";
    const frame = planeFrame(upright ? place.facing : null);
    // 来源的坐标 = 图自己的：原点在左上角，轴照这一层（只挪位置）；平面的四个角在这个坐标里，交给原点的规则
    const X = frame.x, Y = frame.y, corner = (a: number, b: number): number[] => [0, 1, 2].map((k) => a * X[k] + b * Y[k]);
    const pts = [corner(0, 0), corner(W, 0), corner(W, -H), corner(0, -H)];
    const o = originBy(pts, 2, asOriginHorizontal(v.origin_h), asOriginVertical(v.origin_v));
    const centre = [0, 1, 2].map((k) => W / 2 * X[k] - H / 2 * Y[k] - o[k]) as [number, number, number];
    const moved = place.at.some((x) => x !== 0);
    return [
      { name: "part.add_child", args: { owner, geometry_type: "mesh", new_asset: asset, new_part: part, name, ...(moved ? { placement: { position: [...place.at] } } : {}) } },
      { name: "mesh.add_primitive", args: { asset, kind: "plane", frame: { o: centre, x: [...X], y: [...Y], z: [...frame.z] }, size: [W, H, 0] } },
      ...planeUvCalls(asset, w, h),
      { name: "paint.add_image", args: { asset, new_image: image, uv_map: UV_COLUMN, method: "manual", texel_density: w / W } },
      { name: "paint.add_layer", args: { asset, name, pixels: out.data, rect: { x: 0, y: 0, w, h } } },
      ...(v.reference === true ? [{ name: "document.part.set_property", args: { owner, parts: [part], property: SELECT_LOCKED, value: { value: true } } } satisfies ApiCall] : []),
    ];
  };
  return {
    title: "导入图片",
    aspect,
    get orientation(): ImageOrientation { return values.orientation === "upright" ? "upright" : "flat"; },
    fields: [
      { key: "orientation", def: orientationOption("flat") },
      { key: "origin_h", def: originHorizontalOption(ORIGIN_DEFAULT.flat.h, "图的左上角") },
      { key: "origin_v", def: originVerticalOption(ORIGIN_DEFAULT.flat.v, "图的左上角") },
      { key: "width", def: lengthOption(uiText("宽", "Width"), UNPLACED_WIDTH) },
      { key: "height", def: lengthOption(uiText("高", "Height"), UNPLACED_WIDTH / aspect) },
      { key: "reference", def: referenceOption(false) },
      { key: "longest_edge", def: edgeOption(first, longest) },
      { key: "sampling", def: samplingOption("area") },
    ],
    get values() { return values; },
    follow(v, key) {
      const out: Record<string, OptionValue> = { ...v };
      if (key === "width") out.height = Number(v.width) / aspect;
      if (key === "height") out.width = Number(v.height) * aspect;
      if (key === "orientation") {   // 原点两格还是原来那种摆法的缺省 = 跟着换；人改过 = 不动
        const was = values.orientation === "upright" ? "upright" : "flat", now = v.orientation === "upright" ? "upright" : "flat";
        if (v.origin_h === ORIGIN_DEFAULT[was].h && v.origin_v === ORIGIN_DEFAULT[was].v) { out.origin_h = ORIGIN_DEFAULT[now].h; out.origin_v = ORIGIN_DEFAULT[now].v; }
      }
      return out;
    },
    changed(v) { const calls = callsOf(v); values = { ...v }; return calls; },
    place(p, width) {
      place = { at: [p.at[0], p.at[1], p.at[2]], facing: p.facing };
      const v = { ...values, width, height: width / aspect }, calls = callsOf(v);
      values = v;
      return calls;
    },
    release() { if (!released) { released = true; imp.close(); } },
  };
}

/** 平面的坐标架（这一层的轴）：平放 = 躺在 xy 面上、图的上方朝 +y、面朝 +z；立着 = 面朝 facing、图的上方朝 +z，x = 上 × 面朝（从面朝的那一边看图是正的）。 */
type V3 = [number, number, number];
export function planeFrame(facing: ImageFacing | null): { readonly x: V3; readonly y: V3; readonly z: V3 } {
  if (!facing) return { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const s = facing[0] === "-" ? -1 : 1, z: V3 = facing[1] === "x" ? [s, 0, 0] : [0, s, 0], y: V3 = [0, 0, 1];
  return { x: [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]], y, z };
}

/** 一张新平面（mesh.add_primitive 的 plane：四个角照坐标架的 -x-y、+x-y、+x+y、-x+y 的先后）上的手动 UV：
 *  画布的左上（texel 原点，v 往下）= 平面的 -x +y 那一角，从面朝的那一边看图是正的。 */
function planeUvCalls(asset: Guid, w: number, h: number): readonly ApiCall[] {
  return [
    { name: "document.asset.add_attribute", args: { asset, domain: "corner", spec: { name: UV_COLUMN, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } } },
    { name: "document.asset.set_attribute_values", args: { asset, domain: "corner", attribute: UV_COLUMN, indices: Int32Array.of(0, 1, 2, 3), values: Float64Array.of(0, h, w, h, w, 0, 0, 0) } },
  ];
}

/** 生在这一层的原点时的默认（第 5 刀）：宽 = 长边照视口短边的一半在原点那里的长度（这一层的长度）；立着朝哪边 = 这一层四根水平轴里最朝着镜头的那一根。
 *  layer = 这一层摆在世界里的矩阵（3 × 4 行优先）；aspect = 图的宽 ÷ 高。onScreen = 原点在不在视口里（不在 = 交互内核说一句）。 */
export function defaultImagePlace(pf: PointerFrame, vp: Viewport, layer: ArrayLike<number>, aspect: number): { readonly place: ImagePlace; readonly width: number; readonly onScreen: boolean } {
  const m = layer, o = { x: m[3], y: m[7], z: m[11] }, f = pf.forward();
  // 视线换进这一层：只看方向，用矩阵的转置乘（轴不正交时近似，够挑朝向）
  const d = { x: m[0] * f.x + m[4] * f.y + m[8] * f.z, y: m[1] * f.x + m[5] * f.y + m[9] * f.z };
  const facing: ImageFacing = Math.abs(d.x) >= Math.abs(d.y) ? (d.x > 0 ? "-x" : "+x") : (d.y > 0 ? "-y" : "+y");   // 面朝镜头
  const wpp = worldPerPx(pf, vp, o), scale = hypot(m[0], m[4], m[8]) || 1;
  const long = wpp ? FIT_SHARE * Math.min(vp.w, vp.h) * wpp / scale : null;
  const width = long && long > 0 && Number.isFinite(long) ? (aspect >= 1 ? long : long * aspect) : UNPLACED_WIDTH;
  const s = pf.project?.(o, vp);
  return { place: { at: [0, 0, 0], facing }, width, onScreen: !!s && onScreen(vp, s) };
}
