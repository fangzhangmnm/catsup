// lib/file-format/schema.ts —— 契约第三稿第四节的组件：每一块（common、每棵树）有哪些表、哪些列（第 2 集刀 3；第二段乙从 decls.ts 改成普通的数据）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 为什么是普通的数据（施工单第二十八节第 1 条）：只读的路也要整块解开、查规矩，它不许碰 lib/undo-tables（连 import type 也不许）。
// 这里的类型和 lib/undo-tables 的 TableDecl / ColumnDecl 结构上一样（只是少几样可选的键）：能改的那条路把同一份声明直接递给 Doc，
// 对不上的话类型检查在递的那一处就红（project-file.ts 里的 TABLE_DECLS）。
// · 每一块都是同一套表：一张实体的表（entity：guid + absent）+ 每种组件一张表（都有一列 entity 指着本块实体的表）。
//   树的块里也声明了资源类的组件：文件里真出现了，读得进来，由规矩的检查报「资源只能在 common」（第七节第 1 条）。
// · 这一刀不建：edit_settings（统筹 11-17 晚：设置先放桌面状态）、script、做游戏的人自己定的组件。文件里出现了 = 没理的东西。
// · 格子（整数格的列）：unit 的字怎么读只在 cellSize 一处（lib/undo-tables 不认米，第二段乙）。
// 本文件不 import 任何东西。

/** bytes = 每格一段字节：只给人的变长列（custom.ts），契约自己的列不用。 */
export type SchemaColumnType = "f64" | "i32" | "u8" | "bool" | "guid" | "text" | "ints" | "bytes";
/** 一列的格子：unit 原样的字（"1e-6 m"），step = 一格多少米，bits = 文件里的整数宽度（32 = I32、64 = I64）。 */
export interface SchemaGrid { readonly unit: string; readonly step: number; readonly bits: 32 | 64 }
export interface SchemaColumn {
  readonly name: string;
  readonly type: SchemaColumnType;
  readonly width?: number;
  readonly optional?: boolean;
  /** 引用列指着同一块里的哪张表（行号）。 */
  readonly ref?: string;
  readonly unit?: string;
  readonly fill?: number | string | null;
  /** 整数格的列：内存里放 f64 的整数格数；这里写的是新建时的格子，装进来的照文件。 */
  readonly grid?: SchemaGrid;
  /** 人的列：文件里原来怎么写（custom.ts 的 CustomColumnMeta 放在 custom 键下）。契约自己的列没有。 */
  readonly meta?: Readonly<Record<string, unknown>>;
}
export interface SchemaTable { readonly name: string; readonly guid: boolean; readonly columns: readonly SchemaColumn[] }

const CELL_UNIT = /^(\S+) m$/;
/** 格子的单位 "<正的有限数> m" → 一格多少米；不合 = null。读文件的 unit.<数组>、建新的格子都经这里（只有这一处）。 */
export function cellSize(unit: unknown): number | null {
  if (typeof unit !== "string") return null;
  const m = CELL_UNIT.exec(unit);
  if (!m) return null;
  const v = Number(m[1]);
  return Number.isFinite(v) && v > 0 ? v : null;
}
/** 照 unit 的字造一个格子（unit 不合 = 抛：只给声明和测试用，文件里的不合走 BlockFormatError）。 */
export function makeGrid(unit: string, bits: 32 | 64): SchemaGrid {
  const step = cellSize(unit);
  if (step === null) throw new Error(`grid unit "${unit}" is not "<positive finite number> m"`);
  return Object.freeze({ unit, step, bits });
}

const ENTITY_COL: SchemaColumn = Object.freeze({ name: "entity", type: "i32", ref: "entity" });
const comp = (name: string, cols: readonly SchemaColumn[]): SchemaTable => Object.freeze({ name, guid: false, columns: Object.freeze([ENTITY_COL, ...cols]) });

/** 实体的表：只有 GUID 和「不住在这一块」。 */
export const ENTITY_TABLE: SchemaTable = Object.freeze({ name: "entity", guid: true, columns: Object.freeze([{ name: "absent", type: "bool" } as SchemaColumn]) });

/** 树里用的（第四节）。 */
export const TREE_COMPONENTS = Object.freeze(["parent", "position", "rotation", "scale", "use_geometry", "place_tree", "in_layer", "locked", "hidden"] as const);
/** 资源类的（第七节第 1 条）：一个实体最多带一种，只在 common。 */
export const RESOURCE_COMPONENTS = Object.freeze(["scene", "geometry", "material", "layer", "texture", "uv_layout"] as const);

/** 新建的文件里位置的格子：1 微米、32 位（第二十一节第 1 条：明着写进文件；读的时候照文件）。 */
export const NEW_POSITION_GRID: SchemaGrid = makeGrid("1e-6 m", 32);

export const COMPONENT_TABLES: readonly SchemaTable[] = Object.freeze([
  comp("parent", [{ name: "parent", type: "i32", ref: "entity" }]),
  comp("position", [{ name: "xyz", type: "f64", width: 3, grid: NEW_POSITION_GRID }]),
  comp("rotation", [{ name: "axis", type: "f64", width: 3 }, { name: "angle", type: "f64", unit: "1 deg" }]),
  comp("scale", [{ name: "xyz", type: "f64", width: 3 }]),
  comp("use_geometry", [{ name: "geometry", type: "i32", ref: "entity" }]),
  comp("place_tree", [{ name: "tree", type: "i32", ref: "entity" }]),
  comp("in_layer", [{ name: "layer", type: "i32", ref: "entity" }]),
  comp("locked", []),
  comp("hidden", []),
  comp("name", [{ name: "text", type: "text" }]),
  comp("scene", [{ name: "file", type: "text" }]),
  comp("geometry", [
    { name: "kind", type: "text" },
    { name: "coplanar_tolerance", type: "f64", optional: true, unit: "1 m" },
    { name: "draw_frame", type: "f64", width: 12, optional: true, unit: "1 m" },
    { name: "file", type: "text" },
  ]),
  comp("mirror", [{ name: "mode", type: "text" }, { name: "axis", type: "text" }]),
  comp("smooth_default", [{ name: "mode", type: "text" }, { name: "angle", type: "f64", unit: "1 deg" }]),
  comp("material", [{ name: "color", type: "f64", width: 3 }, { name: "color_texture", type: "i32", ref: "entity", optional: true }]),
  comp("layer", [{ name: "visible", type: "bool" }]),
  comp("texture", [
    { name: "value", type: "text" },
    { name: "content", type: "text" },
    { name: "media_type", type: "text" },
    { name: "size", type: "f64", width: 2, optional: true, unit: "1 m" },
    { name: "uv_layout", type: "i32", ref: "entity", optional: true },
    { name: "file", type: "text" },
  ]),
  comp("uv_layout", [
    { name: "width", type: "i32", unit: "1 cell" },
    { name: "height", type: "i32", unit: "1 cell" },
    { name: "cells_per_meter", type: "f64", unit: "1 cell/m" },
    { name: "fit", type: "text" },
    { name: "freed", type: "ints", unit: "1 cell" },
  ]),
  comp("shelf_folder", [{ name: "parent_folder", type: "i32", ref: "entity", optional: true }]),
  comp("shelf_item", [
    { name: "kind", type: "text" },
    { name: "target", type: "i32", ref: "entity" },
    { name: "folder", type: "i32", ref: "entity", optional: true },
    { name: "order", type: "i32" },
  ]),
]);

/** 一块（common 或一棵树）的全部表。 */
export const BLOCK_TABLES: readonly SchemaTable[] = Object.freeze([ENTITY_TABLE, ...COMPONENT_TABLES]);

/** 引用列指着的东西该带哪种组件（第七节第 4 条）。parent 另说（本块的物体，或者这一块所属的场景）。 */
export const REF_TARGETS: Readonly<Record<string, string>> = Object.freeze({
  "use_geometry.geometry": "geometry",
  "place_tree.tree": "scene",
  "in_layer.layer": "layer",
  "material.color_texture": "texture",
  "texture.uv_layout": "uv_layout",
  "shelf_folder.parent_folder": "shelf_folder",
  "shelf_item.folder": "shelf_folder",
});

/** geometry.kind 的名字。 */
export const GEOMETRY_KINDS = Object.freeze(["mesh", "brep"] as const);

/** 这几个组件只能挂在带 geometry 的实体上（第七节第 9 条）。 */
export const ON_GEOMETRY_ONLY = Object.freeze(["mirror", "smooth_default"] as const);
