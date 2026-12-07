// src/utilities/topology/index.ts —— 拓扑算法小库的口。
// created 2026-12-06 by Claude Fable 5.2（user 11-28：「几何算法也需要分拓扑和几何」；12-06：「是否应该放拓扑小库？小库应该是对数据结构无知的」）。
// 这一份是「拓扑」那一半：只看谁连着谁、谁围着谁，不看坐标。进去的是几个问法和编号，不认识表、行号的意思、元婴、文件。
// 「几何」那一半（答案跟着点的位置走）在 ../geometry。
// 对外只有这一个函数和它的两个类型；要多开口先问 user。什么都不 import。
export { containedCells, type Cells, type SelectedCells } from "./selection-cohomology.ts";
