// lib/undo-tables —— 对外的出口（数据层，第 2 集）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 接口提案 = ai-docs/20261117-base-interface-proposal.md 第一节。刀 1 = 表和令牌；计数、内容号、变动清单、配额、整步事务是刀 2。

export type { CellValue, ColumnDecl, ColumnType, TableDecl } from "./decl.ts";
export { checkColumnDecl, checkBlockDecls, checkTableDecl } from "./decl.ts";
export type { Guid, Issue, LoadColumn, Numbers } from "./table.ts";
export { Block, Table, TouchView } from "./table.ts";
export type { Command, CommitProblem, DocOptions, LoadTable } from "./doc.ts";
export { CommitRefusedError, Doc, LoadRejectedError, Step, WORKBENCH_KIND, WriteRefusedError } from "./doc.ts";
export type { Changes, TableChanges } from "./changes.ts";
export type { TimelineStep } from "./timeline.ts";
export { StepFlipError, Timeline } from "./timeline.ts";
