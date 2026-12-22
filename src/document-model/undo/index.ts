// src/document-model/undo/index.ts —— 撤销系统 + 抽象的工件，唯一的出口（大刀第一刀「底盘」）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第一刀）。
// 这个库自己做一步和历史，一句都不借别的库：不认识身份、类型、戳、引用、部件、三维、画、文件。
// 组件的合同 = WorkpieceComponent（core.ts）；两个组件 = JsonStore（json.ts）、Arrays（arrays.ts）。测试只经这里。
export { Workpiece, Step, History, WritePass, RefusedError, FlipError, CommitError, ListenerError, UnfinishedParticipantError } from "./core.ts";
export type { WorkpieceComponent, StepParticipant, Entry, Changes } from "./core.ts";
export { JsonStore, copyJson, sameJson, jsonIdentityBuilds, copyArgs, sameArgs, isNumbers, NUMBERS_KINDS, NUMBERS_SAY } from "./json.ts";
export type { Arg, Numbers, Json, JsonChange, JsonChanges, JsonCursor, JsonId, JsonStep, JsonPath, JsonTouched, JsonWriteSite } from "./json.ts";
export { Arrays, inheritanceProblem } from "./arrays.ts";
export { cellFromNothing, defaultValueByType, defaultValueProblem } from "./arrays.ts";
export type { OpenArrays, OpenArraysSession, OpenTable, OpenColumn, BoundReferrers } from "./arrays.ts";
export type { ArrayTable, ArraysCursor, CellsBefore, ColumnInheritance, ColumnSpec, DefaultValue, ColumnStore, ColumnType, KnownColumnType, ColumnInit, ReadonlyNumbers, TableChanges, TableTouched, RowsTouched, ArraysChanges, TouchView, ArraysWriteSite } from "./arrays.ts";
export { Blobs, RawBytes } from "./blobs.ts";
export type { WorkpieceBlob, BlobInside, BlobHost, BlobKind, BlobChange, BlobsChanges, BlobsCursor, BlobsWriteSite } from "./blobs.ts";
export { CommandTable, Gestures, CommandMisuseError, gestureMeta } from "./gestures.ts";
export type { Call, CommandComment, CommandDef, Gesture, GestureMeta } from "./gestures.ts";
export { show } from "./show.ts";
export { RangedBytes, RANGED_BYTES_AREA } from "./ranged-bytes.ts";
export type { RangedBytesChanges } from "./ranged-bytes.ts";
