// src/utilities/nurbs/index.ts —— NURBS 小库的口。
// created 2026-12-03 by Claude Opus 5.5（user 12-03「nurbs可以做成小库，到时候硬表面也可以用」）。
// 只认普通数组里的坐标和参数，不认识网格、表、行号、元婴、文件。照《The NURBS Book》（Piegl & Tiller，第二版）写，各文件头注了对应的算法号。
// 现在有：基函数；曲线 / 曲面取点（带权重）；曲线整体插值（开、闭）；曲面整体插值 = 截面点数一样时的蒙皮（放样用）。
// 还没有：节点插入 / 细化（截面点数不一样时做相容要它）、求导和法向、圆锥曲线和圆的精确表示、拟合（近似，不过点）。
export { findSpan, basisFuns } from "./basis.ts";
export { curvePoint, type NurbsCurve } from "./curve.ts";
export { interpolateCurve, curveParams, averageParams, averagedKnots, periodicKnots, effectiveDegree, type InterpolateOptions, type ParamMethod } from "./interpolate.ts";
export { surfacePoint, skin, type NurbsSurface, type SkinOptions } from "./surface.ts";
