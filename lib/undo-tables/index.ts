// lib/undo-tables —— 对外的出口（数据层，第 2 集）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 接口提案 = ai-docs/20261117-base-interface-proposal.md 第一节。刀 1 = 表和令牌；计数、内容号、变动清单、配额、整步事务是刀 2。
// 第二段乙：计数、内容号换成记号（Token）；修改锁（Doc.setLocked / LockedError）；格子由文件说（Grid，取代 fileAs）。

export type { CellValue, ColumnDecl, ColumnType, Grid, TableDecl } from "./decl.ts";
export { checkColumnDecl, checkBlockDecls, checkTableDecl, gridProblem, NUMBER_TYPES, isNumeric, isNumbersOf, makeNumbers, typeOfDtype } from "./decl.ts";
export type { NumberArray, NumberDtype, NumberType } from "./decl.ts";
export type { Token } from "./token.ts";
export { LockedError, mintToken } from "./token.ts";
export type { Guid, Issue, LoadColumn, Numbers, RefGroup } from "./table.ts";
export { Block, DuplicateGuidError, Table, TouchView } from "./table.ts";
export type { Command, CommitProblem, WorkpieceComponent, DocOptions, LoadTable } from "./doc.ts";
export { CommitRefusedError, Doc, LoadRejectedError, Step, WORKBENCH_KIND, WriteRefusedError } from "./doc.ts";
export type { Changes, ReferrerChanges, TableChanges, TokenChange } from "./changes.ts";
export type { TimelineStep } from "./timeline.ts";
export { StepFlipError, Timeline } from "./timeline.ts";
