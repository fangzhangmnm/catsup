// lib/definition-graph —— 定义图和展开（第 3 集刀 2；提案 = ai-docs/20261118-definition-graph-proposal.md 第九节）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// 只 import lib/file-format、lib/undo-tables（经各自的 index.ts）；不碰 src/、three、DOM；不读几何的字节（守卫 test/definition-graph-guard.test.ts）。
export { COLLAPSED, CYCLE, LOCKED, OVER_BUDGET, PLACEHOLDER, VISIBLE } from "./types.ts";
export type { DefIndex, DefinitionInfo, ExpandOptions, Handle, HomePath, PartInfo, Placeholder, SyncResult, SyncStats, Where } from "./types.ts";
export { FileGraph, type FileGraphOptions } from "./graph.ts";
export { Expansion, MAX_USES, ROW_SPAN } from "./expansion.ts";
export { FileLayers, type LayerSwitch } from "./layer-switch.ts";
