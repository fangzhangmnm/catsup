// src/freeform/ops/position-adjust/index.ts —— 位置调整（UX 表第 47 件）十条的算法：只挪点。命令在 src/freeform/commands.ts。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 47 件第一轮）。
export { flatten, type FlattenOptions, type FlattenPlane } from "./flatten.ts";
export { straighten, type StraightenOptions, type StraightenLine } from "./straighten.ts";
export { makeCircle, type CircleOptions } from "./circle.ts";
export { toSphere, smoothPoints, randomize } from "./simple.ts";
export { spaceEvenly, relax, type Interpolation } from "./space-relax.ts";
export { curve, type CurveOptions } from "./curve.ts";
export { smoothLaplacian, type LaplacianOptions } from "./laplacian.ts";
export type { AdjustResult, V3 } from "./shared.ts";
