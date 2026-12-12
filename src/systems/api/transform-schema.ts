// src/systems/api/transform-schema.ts —— 参数里的一块变换（挪、转、缩）：part.transform、mesh.transform、selection.transform 三条用同一个样子。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 5 刀；提案 ai-docs/20261205-selection-broadcasting-interface-proposal.md）。
// 为什么是挪、转、缩，不是矩阵：摆放的旋转存成轴加角度（度），人给的 45 度要原样到存的地方（要求总账 1.29、1.55、1.56；user 2026-12-05「对的」）。
// 2026-12-05 第 6 刀加 scaleOrientation（可以省）：缩放沿的三根轴可以不是主人的——只选着一个斜着摆的部件、沿它自己的轴缩，不带切变，原来的样子说不出来。
// 这里只有样子（数据），没有算术：折进摆放的算术在部件引擎，作用到点上的算术在自由建模。
import type { ParameterSchema } from "./parameter-schema.ts";

export type Vec3Arg = readonly [number, number, number];
/** 一块变换：不给的那一样不做。先后 = 先缩、再转、再挪，缩和转都绕同一个中心（各条命令的 pivot）。 */
export interface TransformArg {
  readonly translation?: Vec3Arg;
  readonly rotation?: { readonly axis: Vec3Arg; readonly angle: number };
  readonly scale?: Vec3Arg;
  /** 缩放沿哪三根轴（部件引擎工单第 6 刀，2026-12-05）：主人的三根轴照这个旋转转过去之后的那三根。不给 = 主人自己的三根轴。没给 scale 时不看。 */
  readonly scale_axes_rotation?: { readonly axis: Vec3Arg; readonly angle: number };
}

export const VEC3_SCHEMA: ParameterSchema = Object.freeze({ kind: "tuple", of: Object.freeze([{ kind: "number" }, { kind: "number" }, { kind: "number" }]) }) as ParameterSchema;
export const TRANSFORM_SCHEMA: ParameterSchema = {
  kind: "record",
  fields: {
    translation: { schema: VEC3_SCHEMA, optional: true, doc: "Move by this (in the owner's coordinates)." },
    rotation: { schema: { kind: "record", fields: { axis: { schema: VEC3_SCHEMA, doc: "Not zero; need not be unit length." }, angle: { schema: { kind: "number" }, doc: "Degrees, counterclockwise looking down the axis." } } }, optional: true },
    scale: { schema: VEC3_SCHEMA, optional: true, doc: "Scale along the owner's x, y, z axes (or along the axes scale_axes_rotation gives)." },
    scale_axes_rotation: { schema: { kind: "record", fields: { axis: { schema: VEC3_SCHEMA, doc: "Not zero; need not be unit length." }, angle: { schema: { kind: "number" }, doc: "Degrees, counterclockwise looking down the axis." } } }, optional: true, doc: "The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale." },
  },
};

// 路线（部件引擎工单第 9 刀，2026-12-06 Claude Fable 5.2）：duplicate 带 dest 时，从源那一层到目标那一层怎么走。part.duplicate、mesh.duplicate、selection.duplicate 三条用同一个样子。
//   一段 = 一份摆放（一个部件摆在它主人里的挪、转、缩：x ↦ position + rotation·diag(scale)·x），就是文件里 transform 那一块认识的三个键。
//   up = 从源那一层往上走出去的每一层的摆放（最里面的在前）；down = 再往下走进去、直到目标那一层的每一层的摆放（最外面的在前）。都不给 = 两层的坐标是同一个。
//   为什么不是一个矩阵：和上面同一条理由（摆放的 45 度要原样）；并且读出这几段不用算术——selection-broadcasting 只读、原样交下去，
//   折进部件的摆放的算术在部件引擎，乘到点上的算术在管那种几何的引擎。
/** 一份摆放：不给的那一样 = 不挪 / 不转 / 不缩。 */
export interface PlacementArg { readonly position?: Vec3Arg; readonly rotation?: { readonly axis: Vec3Arg; readonly angle: number }; readonly scale?: Vec3Arg }
export interface RouteArg { readonly up?: readonly PlacementArg[]; readonly down?: readonly PlacementArg[] }
/** 一份摆放的样子（路线的每一段；part.set_transform 的参数，2026-12-07）。 */
export const PLACEMENT_SCHEMA: ParameterSchema = {
  kind: "record",
  fields: {
    position: { schema: VEC3_SCHEMA, optional: true },
    rotation: { schema: { kind: "record", fields: { axis: { schema: VEC3_SCHEMA, doc: "Not zero; need not be unit length." }, angle: { schema: { kind: "number" }, doc: "Degrees." } } }, optional: true },
    scale: { schema: VEC3_SCHEMA, optional: true },
  },
};
export const ROUTE_SCHEMA: ParameterSchema = {
  kind: "record",
  fields: {
    up: { schema: { kind: "list", of: PLACEMENT_SCHEMA, allowEmpty: true }, optional: true, doc: "The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner." },
    down: { schema: { kind: "list", of: PLACEMENT_SCHEMA, allowEmpty: true }, optional: true, doc: "The placements of the layers entered on the way down to dest's layer, outermost first." },
  },
};
