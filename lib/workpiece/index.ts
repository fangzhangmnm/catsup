// lib/workpiece —— 对外的出口（签名 = ai-docs/20261119-workpiece-interface.md 第八节）。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，刀一）· edited 2026-11-20（刀一之二）
export type { Changes, ColumnInfo, Command, Geometry, Guid, Json, Sources } from "./types.ts";
export type { Asset, Frozen, HistoryEntry, Problem, Step, WorkpieceOptions } from "./workpiece.ts";
export { CONTRACT, OpenRefusedError, RuleRefusedError, Workpiece, encode, freeze, inspect, open } from "./workpiece.ts";
export type { EmbeddedKind } from "./embedded.ts";
export type { NewColumn } from "./attributes.ts";
export { RULES, TYPES } from "./rules.ts";
export { LockedError } from "../undo-tables/index.ts";
