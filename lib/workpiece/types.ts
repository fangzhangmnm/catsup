// lib/workpiece/types.ts —— 签名里的几样共用的类型（接口文档第八节）。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
export type Guid = string;
export type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };
export interface Command { readonly name: string; readonly args?: Json }
/** 戳和时刻的来源：构造时交进来，工件这一层不碰时钟和随机数。 */
export interface Sources { mintEtag(): string; now(): string }
export interface ColumnInfo { readonly name: string; readonly type: "f64" | "i32" | "u8"; readonly width: number; readonly optional: boolean; readonly note: Json }
export interface Geometry {
  readonly note: Json;
  kinds(): readonly string[];
  rows(kind: string): number;
  alive(kind: string, row: number): boolean;
  columns(kind: string): readonly ColumnInfo[];
  column(kind: string, name: string): Float64Array | Int32Array | Uint8Array;
  has(kind: string, name: string): Uint8Array | null;
}
/** 变动清单：对外唯一的消息。 */
export interface Changes {
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo";
  readonly added: readonly Guid[];
  readonly removed: readonly Guid[];
  readonly changed: readonly Guid[];
}
