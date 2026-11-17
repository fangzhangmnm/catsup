// lib/file-format/decls.ts —— 契约第三稿第四节的组件，写成 lib/undo-tables 的表声明（第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 契约 = ai-docs/20261117-file-contract-draft3.md；施工单 ai-docs/20261117-episode2-base-workorder.md 第十六、十九节。
// · 每一块（common、每棵树）都是同一套表：一张实体的表（entity：guid + absent）+ 每种组件一张表（都有一列 entity 指着本块实体的表）。
//   树的块里也声明了资源类的组件：文件里真出现了，读得进来，由契约的自检报「资源只能在 common」（第七节第 1 条）。
// · 这一刀不建：edit_settings（统筹 11-17 晚：设置先放桌面状态）、script、做游戏的人自己定的组件。文件里出现了 = 没理的东西。
// · 枚举照第一稿写名字（文字列）；这一刀只查 geometry.kind。
// 本文件只 import lib/undo-tables。

import type { ColumnDecl, TableDecl } from "../undo-tables/index.ts";

/** 契约的号。文件里写的不是它 = 明说打不开（第 28 条）。 */
export const CONTRACT = 3;

/** 第二节「约定」：写在清单里，读的时候和这里逐条比（第 64 条）。 */
export const CONVENTIONS: Readonly<Record<string, string>> = Object.freeze({
  coordinates: "right-handed, +Z up, X red, Y green = north",
  length: "metre; a column's step is unit.<array> in its file's metadata",
  placement: "position (integer cells of 1e-6 m), rotation (axis, angle) and scale are separate optional components; applied as scale, then rotation, then translation; relative to the parent",
  rotation: "axis: the component with the largest magnitude is 1 or -1; angle in degrees, 0 < angle <= 180; at 180 the first non-zero axis component is positive",
  scale: "three numbers, none zero; only the first may be negative (a mirror); no shear",
  draw_frame: "origin, x axis, y axis, z axis; 3 numbers each",
  angle: "degree",
  color: "sRGB 0..1, straight (not premultiplied) alpha",
  mesh_face_front: "the side from which the corners run counter-clockwise",
  brep_face_sides: "side 0 = the side the plane normal points to, side 1 = the other side",
  brep_plane: "normal . point = offset; first non-zero component of the normal is positive",
  brep_loops: "first loop is the outer one; seen from the normal side outer is counter-clockwise, holes clockwise",
  texture_coordinates: "origin at top-left, v grows downwards, unit = cell",
  indices: "start at 0; a row's number is its index within its table",
  rows: "a row's position is not content, except inside a table split by a range.<array>",
  references: "ref.<array> = the table the array's values are row numbers of; range.<array> = the table it splits into runs (non-decreasing ends, the last equals that table's row count)",
  absent_value: "a sibling <array>.has of booleans; the value of a row without it is 0",
  absent_row: "entity.absent = true: only the GUID is meaningful, the entity lives in another block; resolved by GUID in common.safetensors only, unresolved = a broken reference",
  omitted: "omitted.<array> = {\"dtype\", \"row_shape\", \"value\"} (JSON): the array is not written; its type, the shape of one row, and the one value of every element; its row count is that of the arrays written for the same table",
  text: "<array>.bytes (UTF-8) + <array>.end; a list of integers per row: <array>.data + <array>.end",
});

const ENTITY_COL: ColumnDecl = Object.freeze({ name: "entity", type: "i32", ref: "entity" });
const comp = (name: string, cols: readonly ColumnDecl[]): TableDecl => Object.freeze({ name, guid: false, columns: Object.freeze([ENTITY_COL, ...cols]) });

/** 实体的表：只有 GUID 和「不住在这一块」。 */
export const ENTITY_TABLE: TableDecl = Object.freeze({ name: "entity", guid: true, columns: Object.freeze([{ name: "absent", type: "bool" } as ColumnDecl]) });

/** 树里用的（第四节）。 */
export const TREE_COMPONENTS = Object.freeze(["parent", "position", "rotation", "scale", "use_geometry", "place_tree", "in_layer", "locked", "hidden"] as const);
/** 资源类的（第七节第 1 条）：一个实体最多带一种，只在 common。 */
export const RESOURCE_COMPONENTS = Object.freeze(["scene", "geometry", "material", "layer", "texture", "uv_layout"] as const);
/** 资源类的组件里，大块数据在另一个文件里的：file 那一格就是那个条目在工程文件里的路径（路径是数据，第 1.50 节）。 */
export const BLOCK_OWNERS = Object.freeze({ scene: "tree", geometry: "geometry", texture: "texture" } as const);
export type BlockKind = "common" | "tree" | "geometry" | "texture";

export const COMPONENT_TABLES: readonly TableDecl[] = Object.freeze([
  comp("parent", [{ name: "parent", type: "i32", ref: "entity" }]),
  comp("position", [{ name: "xyz", type: "f64", width: 3, grid: { unit: "1e-6 m", bits: 32 } }]),   // grid = 新建时的格子；装进来的照文件（第二段乙，提案 7.2）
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

/**
 * 一块（common 或一棵树）里名单用的数组，排在文件的最前面（契约第三稿第三节、施工单第二十节第 1 条）：取名单只解开头。
 * entity.guid、entity.absent = 哪些行是占位的、是谁（「这一块用到了外面的谁」）；place_tree.tree = 其中哪几个是被摆进来的树
 * （树摆树不许绕成圈要它）。后一个是小弟加的，统筹给的字面只有前两个，报统筹。
 */
export const NAMES_FIRST = Object.freeze(["entity.guid", "entity.absent", "place_tree.tree"] as const);

/** 一块（common 或一棵树）的全部表。 */
export const BLOCK_TABLES: readonly TableDecl[] = Object.freeze([ENTITY_TABLE, ...COMPONENT_TABLES]);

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

/** 工程文件里固定的路径。块的路径在 common 里各自的 file 那一格。 */
export const MANIFEST_PATH = "manifest.json";
export const COMMON_PATH = "common.safetensors";
export const THUMBNAIL_PATH = "thumbnail.jpg";
export const WORKBENCH_DIR = "workbench/";
/** 自己带压缩的（图片、ora）：存着不压；别的一律 deflate。 */
export const SELF_COMPRESSED = /\.(png|jpe?g|webp|gif|ora)$/i;
