// lib/definition-graph —— 定义图和展开（第 3 集刀 2；提案 = ai-docs/20261118-definition-graph-proposal.md 第九节）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟；9.12 第 2 段）
// 只 import lib/file-format、lib/undo-tables（经各自的 index.ts）；不碰 src/、three、DOM；不读几何的字节（守卫 test/definition-graph-guard.test.ts）。
export { COLLAPSED, CYCLE, LOCKED, OVER_BUDGET, PLACEHOLDER, VISIBLE } from "./types.ts";
export type { DefIndex, DefinitionInfo, ExpandOptions, Handle, HomePath, PartInfo, Placeholder, SyncResult, SyncStats, Where } from "./types.ts";
export { FileGraph, type FileGraphOptions } from "./graph.ts";
export { Expansion, MAX_USES, ROW_SPAN } from "./expansion.ts";
export { FileLayers, type LayerSwitch } from "./layer-switch.ts";
// 第四十一节第 1 刀（edited by Claude Opus 5.5 2026-11-19）：一份文件里的动作和属性的读法（提案第十节）
export { FileActions, type Done, type Outcome, type PartPatch, type Placement, type Refusal, type RefusalCode, type UsersInFile } from "./actions.ts";
export { Properties, type PropertyRead, type PropertySource } from "./properties.ts";
export type { RowValue } from "./rows.ts";
// 第四十一节第 2 刀（edited by Claude Opus 5.5 2026-11-19）：地址、家口子、世界（读别的文件、三种状态、跨文件展开、能改的那一份）
export { MODEL_SUFFIX, PROJECT_SUFFIX, childOf, folderOf, homePath, isProjectFile, resolveAddress, writeAddress, type AddressBase, type AddressProblem, type WrittenAddress } from "./address.ts";
export { World, type AlienState, type BrokenReason, type Fetched, type FileInfo, type FileState, type FolderListing, type HomePort, type Placed, type WorldEvent, type WorldExpansion, type WorldObject, type WorldOptions } from "./world.ts";
export { Take, type How, type AppendPlan, type ExtractPlan, type Origin, type PastePlan, type PortPlan, type Sliced, type SwitchPlan, type TakePlan, type Taken } from "./take.ts";
export { composeChild, rotation3 } from "../expansion/placement.ts";
