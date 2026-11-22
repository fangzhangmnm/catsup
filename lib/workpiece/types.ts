// lib/workpiece/types.ts —— 签名里的几样共用的类型（接口文档第八节）。created 2026-11-20 by Claude Opus 5.5（Catsup小弟，刀一之二）
// edited 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀）：Changes.workbench、ReportSink.workbench。
// edited 2026-11-20 by Claude Opus 5.5（Catsup小弟，第二刀）：清单换成第二刀施工单 2.2 的形状；上报口 ReportSink（2.1）；读出来的数组是真的那一条、类型上只读（2.5 第 1 条）。
import type { NumberType } from "../undo-tables/index.ts";
export type Guid = string;
export type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };
export interface Command { readonly name: string; readonly args?: Json }
/** 戳和时刻的来源：构造时交进来，工件这一层不碰时钟和随机数。 */
export interface Sources { mintEtag(): string; now(): string }
/** 只读的一串数：只有下标读和长度（写一格编译不过）。读出来的是真的那一条，只用到下一次变动为止。 */
export interface ReadonlyNumbers { readonly length: number; readonly [i: number]: number }
export interface ColumnInfo { readonly name: string; readonly type: NumberType; readonly width: number; readonly optional: boolean; readonly note: Json }
export interface Geometry {
  readonly note: Json;
  kinds(): readonly string[];
  rows(kind: string): number;
  alive(kind: string, row: number): boolean;
  columns(kind: string): readonly ColumnInfo[];
  /** 整列（行号 × width + 分量），真的那一条；长度可能比 rows × width 长，多出来的没有意义。 */
  column(kind: string, name: string): ReadonlyNumbers;
  has(kind: string, name: string): ReadonlyNumbers | null;
}

/** 行这一层动了什么（意思照撤销库 TableChanges）。 */
export interface RowsChange {
  readonly rows: ReadonlyNumbers; readonly added: ReadonlyNumbers; readonly removed: ReadonlyNumbers;
  readonly columns: readonly string[]; readonly columnsAdded: readonly string[]; readonly columnsRemoved: readonly string[];
}
export interface AssetChange {
  readonly properties: readonly string[];
  /** 按图元种类；只动了几何整块的说明 = 一张空的表（不是 null）。 */
  readonly geometry: ReadonlyMap<string, RowsChange> | null;
  readonly blob: boolean; readonly embedded: boolean;
  /** 它的孩子列表动了。 */
  readonly parts: boolean;
  /** 孩子的名单变了：多了、少了、换了先后（部件的 GUID 照先后排成的一串，这一段前后不一样）。只是某个孩子的格子、覆盖、摆的是谁、别的键变了 = false。弥补刀第一段第 8 条（edited 2026-11-21 by Claude Opus 5.5）。 */
  readonly partsOrder: boolean;
}
/** 第三刀之二第二节第 3 条：同一组（from、to、kind）在一份清单里至多一条；delta = 净多指了几次（不为零的整数，负的 = 少了几次）。 */
export interface RefDelta { readonly from: Guid; readonly to: Guid; readonly kind: string; readonly delta: number }
/** 变动清单：对外唯一的消息。 */
export interface Changes {
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo" | "open";
  readonly added: readonly Guid[];
  readonly removed: readonly Guid[];
  /** 不含 added、removed 里的。 */
  readonly changed: ReadonlyMap<Guid, AssetChange>;
  /** 部件的表。 */
  readonly parts: RowsChange | null;
  readonly refs: readonly RefDelta[];
  /** 第七刀 2.1：工作台这一段里真变了的名字（照名字排）；没有 = 空的（不是 undefined）。工作台不进 added / removed / changed / parts / refs。 */
  readonly workbench: readonly string[];
}

/** 收上报的那一头（sink）。每一样数据把「这一段里我这里哪些 asset 真变了、各变了什么」说给它。 */
export interface ReportSink {
  /** 只有元叫。 */
  added(guid: Guid): void; removed(guid: Guid): void;
  properties(guid: Guid, names: readonly string[]): void;
  /** attributes。 */
  rows(guid: Guid, kind: string, change: RowsChange): void;
  /** attributes：几何整块的说明变了（施工单没有这一句；见施工记录「和这一页不一样的地方」）。 */
  geometryNote(guid: Guid): void;
  /** owners = 孩子有任何变动的；ordered = 其中孩子的名单（GUID 照先后）这一段前后不一样的（弥补刀第一段第 8 条加的第三个参数）。 */
  parts(change: RowsChange, owners: readonly Guid[], ordered?: readonly Guid[]): void;
  blob(guid: Guid): void;
  embedded(guid: Guid): void;
  /** 谁多指了谁一次、少指了谁一次。 */
  /** 报净数（不为零的整数）；同一组报几次由收的那头合并。 */
  ref(from: Guid, to: Guid, kind: string, delta: number): void;
  /** 工作台（第七刀 2.1）：这个名字这一段里真变了。 */
  workbench(name: string): void;
}

/** 部件（第二刀施工单 3.4）：wp.parts。所有定义的孩子在一张表里，一行一个部件；owner、of 栏存句柄（带 GUID 那张表的行号）。 */
export interface PartsView {
  rows(): number; alive(row: number): boolean;
  guid(row: number): Guid; owner(row: number): Guid; of(row: number): Guid;
  rowOf(owner: Guid, part: Guid): number | undefined;
  /** 这个定义的孩子，按先后。 */
  rowsOf(owner: Guid): ReadonlyNumbers;
  /** 摆着它的那些行。 */
  placedBy(of: Guid): ReadonlyNumbers;
  /** 整栏，真的那一条；owner、of 是句柄。 */
  column(name: "owner" | "of" | "position" | "rotation_axis" | "rotation_angle" | "scale"): ReadonlyNumbers;
  has(name: "position" | "rotation" | "scale"): ReadonlyNumbers;
  override(row: number, name: string): Json | undefined; overrideNames(row: number): readonly string[];
  /** 这一项里不认识的键。 */
  extra(row: number, name: string): Json | undefined; extraNames(row: number): readonly string[];
  handle(guid: Guid): number | undefined; guidOf(handle: number): Guid;
}
export type Transform = { position?: [number, number, number]; rotation?: { axis: [number, number, number]; angle: number }; scale?: [number, number, number] };
