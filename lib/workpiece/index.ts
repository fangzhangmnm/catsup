// lib/workpiece —— 对外的出口（签名 = ai-docs/20261119-workpiece-interface.md 第八节 + 第二刀施工单 ai-docs/20261120-knife2-workorder.md）。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，刀一）· edited 2026-11-20（刀一之二；第二刀）
export type { AssetChange, Changes, ColumnInfo, Command, Geometry, Guid, Json, PartsView, ReadonlyNumbers, RefDelta, ReportSink, RowsChange, Sources, Transform } from "./types.ts";
export type { Asset, Frozen, HistoryEntry, Problem, Step, WorkpieceOptions } from "./workpiece.ts";
export { CONTRACT, changesBytes, OpenRefusedError, RuleRefusedError, Workpiece, duplicate, encode, freeze, inspect, makeUnique, open, repoint } from "./workpiece.ts";
export { RefsGraph, sameGraph, type RefEdge, type RefGraph, type RefsView } from "./refs.ts";
export type { EmbeddedKind } from "./embedded.ts";
export type { NewColumn } from "./attributes.ts";
export { RULES, TYPES, checkRules } from "./rules.ts";
export type { Rule, RuleProblem, RuleScope, RuleView } from "./rules.ts";
export { follow, type Listener } from "./listen.ts";
/** 第五刀第三段：认 transform 的读法（定义第 29 条）只有这一份。认得出 = Transform；认不出 = null。 */
export { parseTransform } from "./parts.ts";
export { LockedError } from "../undo-tables/index.ts";
/** 第七刀第二段：底座（lib/commands）进门查参数用同一张表（JSON 写不出的 = 问题）。 */
export { jsonValueProblem } from "./report.ts";
