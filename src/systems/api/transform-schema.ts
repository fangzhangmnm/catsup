// src/systems/api/transform-schema.ts —— 参数里的一块变换（挪、转、缩）：part.transform、mesh.transform、selection.transform 三条用同一个样子。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 5 刀；提案 ai-docs/20261205-selection-broadcasting-interface-proposal.md）。
// 为什么是挪、转、缩，不是矩阵：摆放的旋转存成轴加角度（度），人给的 45 度要原样到存的地方（要求总账 1.29、1.55、1.56；user 2026-12-05「对的」）。
// 2026-12-05 第 6 刀加 scaleOrientation（可以省）：缩放沿的三根轴可以不是主人的——只选着一个斜着摆的部件、沿它自己的轴缩，不带切变，原来的样子说不出来。
// 这里只有样子（数据），没有算术：折进摆放的算术在部件引擎，作用到点上的算术在自由建模。
import type { InferSchema, ParameterSchema } from "./parameter-schema.ts";

// 类型从 schema 推（给 API 加类型的工单第 1 刀，2026-12-12 Claude Fable 5.2）：以前 schema 和类型各写一遍、靠人对，现在只剩 schema 一份。
//   所以这几个常量写 `as const satisfies ParameterSchema`（带着字面量类型），不标成 `: ParameterSchema`。
export const VEC3_SCHEMA = Object.freeze({ kind: "tuple", of: Object.freeze([{ kind: "number" }, { kind: "number" }, { kind: "number" }] as const) } as const) satisfies ParameterSchema;
const AXIS_ANGLE_FIELDS = { axis: { schema: VEC3_SCHEMA, doc: "Not zero; need not be unit length." }, angle: { schema: { kind: "number" }, doc: "Degrees, counterclockwise looking down the axis." } } as const;
/** 一块变换：不给的那一样不做。先后 = 先缩、再转、再挪，缩和转都绕同一个中心（各条命令的 pivot）。
 *  scale_axes_rotation = 缩放沿哪三根轴（部件引擎工单第 6 刀，2026-12-05）：主人的三根轴照这个旋转转过去之后的那三根。不给 = 主人自己的三根轴。没给 scale 时不看。 */
export const TRANSFORM_SCHEMA = {
  kind: "record",
  fields: {
    translation: { schema: VEC3_SCHEMA, optional: true, doc: "Move by this (in the owner's coordinates)." },
    rotation: { schema: { kind: "record", fields: AXIS_ANGLE_FIELDS }, optional: true },
    scale: { schema: VEC3_SCHEMA, optional: true, doc: "Scale along the owner's x, y, z axes (or along the axes scale_axes_rotation gives)." },
    scale_axes_rotation: { schema: { kind: "record", fields: AXIS_ANGLE_FIELDS }, optional: true, doc: "The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale." },
  },
} as const satisfies ParameterSchema;
export type Vec3Arg = InferSchema<typeof VEC3_SCHEMA>;
export type TransformArg = InferSchema<typeof TRANSFORM_SCHEMA>;

// 路线（部件引擎工单第 9 刀，2026-12-06 Claude Fable 5.2）：duplicate 带 dest 时，从源那一层到目标那一层怎么走。part.duplicate、mesh.duplicate、selection.duplicate 三条用同一个样子。
//   一段 = 一份摆放（一个部件摆在它主人里的挪、转、缩：x ↦ position + rotation·diag(scale)·x），就是文件里 transform 那一块认识的三个键。
//   up = 从源那一层往上走出去的每一层的摆放（最里面的在前）；down = 再往下走进去、直到目标那一层的每一层的摆放（最外面的在前）。都不给 = 两层的坐标是同一个。
//   为什么不是一个矩阵：和上面同一条理由（摆放的 45 度要原样）；并且读出这几段不用算术——selection-broadcasting 只读、原样交下去，
//   折进部件的摆放的算术在部件引擎，乘到点上的算术在管那种几何的引擎。
/** 一份摆放（路线的每一段；part.set_transform 的参数，2026-12-07）：不给的那一样 = 不挪 / 不转 / 不缩。 */
export const PLACEMENT_SCHEMA = {
  kind: "record",
  fields: {
    position: { schema: VEC3_SCHEMA, optional: true },
    rotation: { schema: { kind: "record", fields: { axis: { schema: VEC3_SCHEMA, doc: "Not zero; need not be unit length." }, angle: { schema: { kind: "number" }, doc: "Degrees." } } }, optional: true },
    scale: { schema: VEC3_SCHEMA, optional: true },
  },
} as const satisfies ParameterSchema;
export const ROUTE_SCHEMA = {
  kind: "record",
  fields: {
    up: { schema: { kind: "list", of: PLACEMENT_SCHEMA, allowEmpty: true }, optional: true, doc: "The placements of the layers left on the way up from the source's layer, innermost first: each is where that layer's part sits in its owner." },
    down: { schema: { kind: "list", of: PLACEMENT_SCHEMA, allowEmpty: true }, optional: true, doc: "The placements of the layers entered on the way down to dest's layer, outermost first." },
  },
} as const satisfies ParameterSchema;
export type PlacementArg = InferSchema<typeof PLACEMENT_SCHEMA>;
export type RouteArg = InferSchema<typeof ROUTE_SCHEMA>;
