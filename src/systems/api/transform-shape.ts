// src/systems/api/transform-shape.ts —— 参数里的一块变换（挪、转、缩）：part.transform、mesh.transform、selection.transform 三条用同一个样子。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 5 刀；提案 ai-docs/20261205-selection-broadcasting-interface-proposal.md）。
// 为什么是挪、转、缩，不是矩阵：摆放的旋转存成轴加角度（度），人给的 45 度要原样到存的地方（要求总账 1.29、1.55、1.56；user 2026-12-05「对的」）。
// 2026-12-05 第 6 刀加 scaleOrientation（可以省）：缩放沿的三根轴可以不是主人的——只选着一个斜着摆的部件、沿它自己的轴缩，不带切变，原来的样子说不出来。
// 这里只有样子（数据），没有算术：折进摆放的算术在部件引擎，作用到点上的算术在自由建模。
import type { Shape } from "./shape.ts";

export type Vec3Arg = readonly [number, number, number];
/** 一块变换：不给的那一样不做。先后 = 先缩、再转、再挪，缩和转都绕同一个中心（各条命令的 pivot）。 */
export interface TransformArg {
  readonly position?: Vec3Arg;
  readonly rotation?: { readonly axis: Vec3Arg; readonly angle: number };
  readonly scale?: Vec3Arg;
  /** 缩放沿哪三根轴（部件引擎工单第 6 刀，2026-12-05）：主人的三根轴照这个旋转转过去之后的那三根。不给 = 主人自己的三根轴。没给 scale 时不看。 */
  readonly scaleOrientation?: { readonly axis: Vec3Arg; readonly angle: number };
}

export const VEC3_SHAPE: Shape = Object.freeze({ kind: "tuple", of: Object.freeze([{ kind: "number" }, { kind: "number" }, { kind: "number" }]) }) as Shape;
export const TRANSFORM_SHAPE: Shape = {
  kind: "record",
  fields: {
    position: { shape: VEC3_SHAPE, optional: true, doc: "Move by this (in the owner's coordinates)." },
    rotation: { shape: { kind: "record", fields: { axis: { shape: VEC3_SHAPE, doc: "Not zero; need not be unit length." }, angle: { shape: { kind: "number" }, doc: "Degrees, counterclockwise looking down the axis." } } }, optional: true },
    scale: { shape: VEC3_SHAPE, optional: true, doc: "Scale along the owner's x, y, z axes (or along the axes scaleOrientation gives)." },
    scaleOrientation: { shape: { kind: "record", fields: { axis: { shape: VEC3_SHAPE, doc: "Not zero; need not be unit length." }, angle: { shape: { kind: "number" }, doc: "Degrees, counterclockwise looking down the axis." } } }, optional: true, doc: "The three axes the scale goes along: the owner's axes turned by this rotation (default: the owner's axes). Ignored without scale." },
  },
};
