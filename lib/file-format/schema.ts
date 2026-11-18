// lib/file-format/schema.ts —— 契约的表：每一块（common、每一块部件）有哪些表、哪些列（第 2 集刀 3；第二段乙从 decls.ts 改成普通的数据）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 刀 5 乙（edited by Claude Opus 5.5 2026-11-17）：照契约第四稿第四节换成「定义 + 部件」：没有存着的树、没有 parent / use_geometry / place_tree；
// 定义（definition）挂几何、自成一块（part_block）或住在别的定义那一块（lives_in）、入口记号（scene）；部件（part：in、of）住在存部件的块里。
// 词照第四稿第〇节：表 = 定义属性、部件属性在文件里的样子；部件是存着的一行，物体是展开之后出现的东西（文件里没有）。
// 为什么是普通的数据（施工单第二十八节第 1 条）：只读的路也要整块解开、查规矩，它不许碰 lib/undo-tables（连 import type 也不许）。
// 这里的类型和 lib/undo-tables 的 TableDecl / ColumnDecl 结构上一样（只是少几样可选的键）：能改的那条路把同一份声明直接递给 Doc，
// 对不上的话类型检查在递的那一处就红（project-file.ts 里的 TABLE_DECLS）。
// · 每一块都是同一套表：一张身份的表（entity：guid + absent）+ 每种属性一张表 + 每种明细一张表（都有一列 entity 指着本块身份的表）。
//   属性 = 一样东西最多一行；明细（listing）= 可以很多行（施工单第十八节，edited by Claude Opus 5.5 2026-11-18）。
//   存部件的块里也声明了资源类的表：文件里真出现了，读得进来，由规矩的检查报「资源只能在 common」（第七节第 1 条）。
// · 这一刀不建：edit_settings（统筹 11-17 晚：设置先放桌面状态）、script（第四十节第 12 处）、LOD 的最粗一档（列没定）。文件里出现了 = 自定义属性块。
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
/**
 * listing = 明细（施工单第十八节第 1 条；edited by Claude Opus 5.5 2026-11-18）：这张表允许一样东西占很多行。不写 = 属性（property），一样最多一行，
 * 同一个实体两行 = duplicate-property。别的都一样：带令牌才能写、撤销、落定前查规矩、人能加列、行跟着归谁的那样东西走。
 */
export interface SchemaTable { readonly name: string; readonly guid: boolean; readonly columns: readonly SchemaColumn[]; readonly listing?: true }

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
const prop = (name: string, cols: readonly SchemaColumn[]): SchemaTable => Object.freeze({ name, guid: false, columns: Object.freeze([ENTITY_COL, ...cols]) });
const listing = (name: string, cols: readonly SchemaColumn[]): SchemaTable => Object.freeze({ name, guid: false, columns: Object.freeze([ENTITY_COL, ...cols]), listing: true as const });

/** 身份的表（代码里叫 entity）：只有 GUID 和「不住在这一块」。 */
export const ENTITY_TABLE: SchemaTable = Object.freeze({ name: "entity", guid: true, columns: Object.freeze([{ name: "absent", type: "bool" } as SchemaColumn]) });

/**
 * 只挂在部件上的（第四节「部件用的」、第七节第 2 条）：资源（含定义）一样都不许带，在 common 里出现 = 毛病。
 * 刀 5 丙（edited by Claude Opus 5.5 2026-11-17；施工单第四十五节第 3 条）：in_layer、locked、hidden 和位置一样，资源带了也算毛病；以前另有一份只含位置的名单，并掉了。
 */
export const PART_TABLES = Object.freeze(["part", "position", "rotation", "scale", "in_layer", "locked", "hidden"] as const);
/**
 * 资源类的（第七节第 1 条）：一个身份最多带一种，只在 common。script 这一刀不建。
 * 第 3 集刀 1a（edited by Claude Opus 5.5 2026-11-18；契约第十一节第 3 条）：foreign 拿掉。从别处来的东西（alien）不带资源的表，
 * 只带一行来历（imports，how = link / embed）；追加来的就是普通的自己的资源，多一行来历。来历表不算资源（追加的带着它也只是一种资源）。
 */
export const RESOURCE_TABLES = Object.freeze(["definition", "material", "layer", "texture", "uv_layout"] as const);
/**
 * 口岸块里许放的表（刀 1c；提案 2.2 + 统筹定）：嵌入的东西的内容（资源行和挂在它们上面的属性、明细），挂在占位行上。
 * 摆放那几张在它带的部件块里；身份、来历、外面的文件、货架、口岸块的路径、入口、层都只在 common。
 */
export const EMBED_TABLES = Object.freeze(["definition", "part_block", "lives_in", "name", "mirror", "smooth_default", "material", "texture", "uv_layout",
  "material_slot", "layout_slot", "guide_line", "guide_point", "guide_circle", "guide_sphere"] as const);
/** 只挂在定义上（第七节第 5 条）。 */
export const ON_DEFINITION_ONLY = Object.freeze(["part_block", "lives_in", "scene", "material_slot", "layout_slot", "guide_line", "guide_point", "guide_circle", "guide_sphere"] as const);

/** 新建的文件里位置的格子：1 微米、32 位（第二十一节第 1 条：明着写进文件；读的时候照文件）。 */
export const NEW_POSITION_GRID: SchemaGrid = makeGrid("1e-6 m", 32);

/**
 * 属性表（property table）：一样东西最多一行（同一个实体两行 = duplicate-property）。表的总称就叫 table。
 * 以前那个总称的词在新线里退役（user，总账 1.167；edited by Claude Opus 5.5 2026-11-18；新旧对照在这一刀的提交说明里，守卫 test/file-format-guard.test.ts ⑧）。
 */
export const PROPERTY_TABLES: readonly SchemaTable[] = Object.freeze([
  prop("part", [{ name: "in", type: "i32", ref: "entity" }, { name: "of", type: "i32", ref: "entity" }]),
  prop("position", [{ name: "xyz", type: "f64", width: 3, grid: NEW_POSITION_GRID }]),
  prop("rotation", [{ name: "axis", type: "f64", width: 3 }, { name: "angle", type: "f64", unit: "1 deg" }]),
  prop("scale", [{ name: "xyz", type: "f64", width: 3 }]),
  prop("in_layer", [{ name: "layer", type: "i32", ref: "entity" }]),
  prop("locked", []),
  prop("hidden", []),
  prop("name", [{ name: "text", type: "text" }]),
  prop("definition", [
    { name: "kind", type: "text" },
    { name: "coplanar_tolerance", type: "f64", optional: true, unit: "1 m" },
    { name: "draw_frame", type: "f64", width: 12, optional: true, unit: "1 m" },
    { name: "file", type: "text", optional: true },
  ]),
  prop("part_block", [{ name: "file", type: "text" }]),
  prop("lives_in", [{ name: "block", type: "i32", ref: "entity" }]),
  prop("scene", []),
  prop("mirror", [{ name: "mode", type: "text" }, { name: "axis", type: "text" }]),
  prop("smooth_default", [{ name: "mode", type: "text" }, { name: "angle", type: "f64", unit: "1 deg" }]),
  prop("material", [{ name: "color", type: "f64", width: 3 }, { name: "color_texture", type: "i32", ref: "entity", optional: true }]),
  prop("layer", [{ name: "visible", type: "bool" }]),
  prop("texture", [
    { name: "value", type: "text" },
    { name: "content", type: "text" },
    { name: "media_type", type: "text" },
    { name: "size", type: "f64", width: 2, optional: true, unit: "1 m" },
    { name: "uv_layout", type: "i32", ref: "entity", optional: true },
    { name: "file", type: "text" },
  ]),
  prop("uv_layout", [
    { name: "width", type: "i32", unit: "1 cell" },
    { name: "height", type: "i32", unit: "1 cell" },
    { name: "cells_per_meter", type: "f64", unit: "1 cell/m" },
    { name: "fit", type: "text" },
    { name: "freed", type: "ints", unit: "1 cell" },
  ]),
  // 来历表（契约第十一节第 3 条，取代 foreign 和 copied_from）：这边是谁（entity）；哪份文件（file，指着带 external_file 的那一行；同一份文件里抄的没有）；
  // 那边的 GUID（remote_guid：列名 guid 只留给这一行自己的身份，施工单第四十四节）；怎么拿的（how）；当什么用（as，链接和嵌入写）；
  // 带进来时那边的戳和这一份的封条（stamp、seal，只有嵌入写）。
  prop("imports", [
    { name: "file", type: "i32", ref: "entity", optional: true },
    { name: "remote_guid", type: "guid" },
    { name: "how", type: "text" },
    { name: "as", type: "text", optional: true },
    { name: "stamp", type: "text", optional: true },
    { name: "seal", type: "text", optional: true },
  ]),
  prop("external_file", [{ name: "path", type: "text" }]),
  // 口岸块的路径（刀 1c，提案 2.2；edited by Claude Opus 5.5 2026-11-18）：挂在外面的文件那一行上，和 part_block 一个样子。只在 common。
  prop("embed_block", [{ name: "file", type: "text" }]),
  prop("shelf_folder", [{ name: "parent_folder", type: "i32", ref: "entity", optional: true }]),
  prop("shelf_item", [
    { name: "kind", type: "text" },
    { name: "target", type: "i32", ref: "entity" },
    { name: "folder", type: "i32", ref: "entity", optional: true },
    { name: "order", type: "i32" },
  ]),
]);

/**
 * 明细表（listing；施工单第十八节第 2 条，edited by Claude Opus 5.5 2026-11-18）：都在 common，entity = 归哪个定义（只挂在定义上）。
 * · 材质槽：代号（code，面上写的就是它）+ 哪个材质；排法槽：代号 + 哪个排法。同一个定义里同一张槽表代号不重（slot-code-twice）。
 * · 参考线、参考点、参考圆、参考球：列照以前几何块里那几组数组。点的坐标和几何里点的位置同一种格子（1 微米、32 位）；方向不归一；半径是米。
 * 几何的块里不再有指着外面的东西：面上只写代号，「这一块用到了外面的谁」从这几张表来（rules.ts blockLinks）。
 */
export const LISTING_TABLES: readonly SchemaTable[] = Object.freeze([
  listing("material_slot", [{ name: "code", type: "i32" }, { name: "material", type: "i32", ref: "entity" }]),
  listing("layout_slot", [{ name: "code", type: "i32" }, { name: "uv_layout", type: "i32", ref: "entity" }]),
  listing("guide_line", [{ name: "point", type: "f64", width: 3, grid: NEW_POSITION_GRID }, { name: "direction", type: "f64", width: 3 }]),
  listing("guide_point", [{ name: "point", type: "f64", width: 3, grid: NEW_POSITION_GRID }]),
  listing("guide_circle", [{ name: "center", type: "f64", width: 3, grid: NEW_POSITION_GRID }, { name: "normal", type: "f64", width: 3 }, { name: "radius", type: "f64", unit: "1 m" }]),
  listing("guide_sphere", [{ name: "center", type: "f64", width: 3, grid: NEW_POSITION_GRID }, { name: "radius", type: "f64", unit: "1 m" }]),
]);
/**
 * 槽的明细和几何里写它代号的那一列（施工单第十八节）：面上的值是这张明细的 code，找的是这个几何所属的定义的那几行。
 * 几何的块里没有槽的表，那一列也不写 ref.（不是本块里的行号）。那一列不在这种几何的保留名单里（网格体以外的 face.layout_slot）= 人的，不查。
 */
export const SLOT_TABLES: readonly { readonly table: "material_slot" | "layout_slot"; readonly faces: string }[] = Object.freeze([
  Object.freeze({ table: "material_slot" as const, faces: "face.material_slot" }),
  Object.freeze({ table: "layout_slot" as const, faces: "face.layout_slot" }),
]);

/** 一块（common 或一块部件）的全部表。 */
export const BLOCK_TABLES: readonly SchemaTable[] = Object.freeze([ENTITY_TABLE, ...PROPERTY_TABLES, ...LISTING_TABLES]);

/**
 * 引用列指着的东西该是什么（第七节第 3 条等）：可以是哪几种。"alien:<as>" = 从别处来的、as 是那一种（链接的、嵌入的；第 3 集刀 1a 起，以前叫 foreign:<as>）。
 * 追加来的就是自己的资源，按它自己的资源表算。
 * 指着不是资源的表（文件夹、外面的文件）的，看那个身份带不带那张表。
 * 第七节第 8 条（刀 5 丙，施工单第四十五节第 1 条；契约第十一节第 8 条）：用定义、材质、贴图的地方三种拿法都收（部件摆的定义、材质用的贴图；
 * 材质槽同样，施工单第十八节起是 common 里的明细）。part.in、lives_in 说的是住在本文件哪个定义里，不是用它，只收本文件自己的定义（追加来的算自己的）。
 * 刀 1c（统筹定）：用排法的两处（排法槽、贴图的排法）也收 alien:uv_layout。规矩一句话：用定义、材质、贴图、排法的地方，alien 都收。
 * 口岸块和它带的部件块里面（刀 1c）：同一份外面的文件嵌进来的东西按内容的种类算（嵌入的定义算 definition……），别的照 common 看（rules.ts checkBlock 的 resolve）。
 */
export const REF_TARGETS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "part.in": Object.freeze(["definition"]),
  "part.of": Object.freeze(["definition", "alien:definition"]),
  "lives_in.block": Object.freeze(["definition"]),
  "in_layer.layer": Object.freeze(["layer"]),
  "material.color_texture": Object.freeze(["texture", "alien:texture"]),
  "material_slot.material": Object.freeze(["material", "alien:material"]),
  "layout_slot.uv_layout": Object.freeze(["uv_layout", "alien:uv_layout"]),
  "texture.uv_layout": Object.freeze(["uv_layout", "alien:uv_layout"]),
  "imports.file": Object.freeze(["external_file"]),
  "shelf_folder.parent_folder": Object.freeze(["shelf_folder"]),
  "shelf_item.folder": Object.freeze(["shelf_folder"]),
});

/** 有几何的定义的种类（几何的块里哪些名字是保留的跟着它）。 */
export const GEOMETRY_KINDS = Object.freeze(["mesh", "brep"] as const);
/** definition.kind 的名字：有几何的那几种 + 空的（第四节：多一种 empty；空的定义没有 file）。实例群还没有代码。 */
export const DEFINITION_KINDS = Object.freeze(["empty", ...GEOMETRY_KINDS] as const);
/**
 * imports.as 的名字（契约第十一节第 3 条：当定义、材质还是贴图用）。
 * 第 3 集刀 1c（edited by Claude Opus 5.5 2026-11-18；统筹定，施工单第二十三节）：加排法——我的面用别人的贴图，贴图坐标照那张贴图的排法写，排法槽就得指着那边的排法。
 */
export const ALIEN_AS = Object.freeze(["definition", "material", "texture", "uv_layout"] as const);
/** imports.how 的名字（契约第十一节第 3 条）：链接、嵌入、追加。 */
export const TAKE_MODES = Object.freeze(["link", "embed", "append"] as const);

/** 这几张表只挂在有几何的定义上（第七节第 6 条）：程序定的定义属性，部件不能盖。 */
export const ON_GEOMETRY_ONLY = Object.freeze(["mirror", "smooth_default"] as const);
