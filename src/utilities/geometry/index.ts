// src/utilities/geometry/index.ts —— 几何算法小库的口（上岸表第 62 件）。
// created 2026-11-28 by Claude Fable 5.2（user 11-28：「切三角和面法向放哪 对我们有数学小库几何算法小库」「几何算法也需要分拓扑和几何」）。
// 这一份是「几何」那一半：答案跟着点的位置走（法向、切三角、凹不凹）。进去的是普通数组里的坐标，不认识表、行号、元婴、文件里的单位（叫的人自己先换成米）。
// 「拓扑」那一半（只看谁连着谁、不看坐标的算法）不住这里：在 ../topology（2026-12-06 开的）。
// ringWeights 于 2026-12-09 加入；planarFaceTriangles 是 BRep 第 11 刀的带洞切法。只引数学小库和第三方的耳切。读的一侧和编辑引擎都从这里拿，谁也不用引谁。
export { ringNormal, ringTriangles } from "./ring.ts";
export { ringWeights } from "./ring-weights.ts";
export { planarFaceTriangles } from "./triangulate.ts";
export { lineTriangleIntervals, type LineInterval } from "./line-triangle-intervals.ts";
