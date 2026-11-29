// src/systems/snap/align/index.ts —— 硬表面对齐引擎的门口（大刀第三十六刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 两个入口：snapPoint（取点吸附，point.ts）和 resolvePlane / resolveRectPlane（画在哪张平面上，plane.ts）；类型和常数从 solve.ts 转出。
export * from "./solve.ts";
export { snapPoint } from "./point.ts";
export { resolvePlane, resolveRectPlane, inferAxisByDirection, grazing, axisPlane, cameraPlane, gridDrawPlane, pickByFacing, mkAxisPlane, axisPlanesThrough } from "./plane.ts";
export { faceUnderCursor, insideFace } from "./faces.ts";
