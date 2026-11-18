// lib/file-format/paths.ts —— 工程文件里固定的路径、三个文件夹、契约的号和约定、条目路径的规矩（第 2 集刀 3 第二段乙）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）；从 decls.ts 拆出来（提案 5.3：只读的路要用，不能经 lib/undo-tables 的类型）。
// 施工单第二十二节第 9 条（三个文件夹）、第二十七节第 5 条（块的路径必须在 workpiece/ 下面）、第 11、12 条（名单的先后、padding）。
// · workpiece/ = 工件的块（公共的、每一块部件、每份几何、每张画）；workbench/ = 编辑器的桌面（数据层不解释，没交回 = 拒存）；
//   derived/ = 派生数据落盘的缓存（数据层不解释，没交回 = 丢掉）。根目录只剩 manifest.json、thumbnail.jpg。
// · 块的路径是 common 里各自 file 那一格的数据；这里只给新建时默认的写法和「合不合规矩」。
// 本文件不 import 任何东西。

/**
 * 契约的号。文件里写的不是它 = 明说打不开（第 28 条）。刀 5 乙（edited by Claude Opus 5.5 2026-11-17）：第四稿的表和第三稿不通（没有树了），
 * 号跟着换成 4（第三稿的文件只在测试里有过，app 还没接这一层）。
 * 第 3 集刀 1a（edited by Claude Opus 5.5 2026-11-18；施工单第十七节 Q10）：来历表 imports 取代 foreign 和 copied_from，号换成 5；不留读 4 的路（4 的文件只在测试里有）。
 */
export const CONTRACT = 5;

/** 第二节「约定」：写在清单里，读的时候和这里逐条比（第 64 条）。external_file = 外面的文件的地址从哪算起（统筹 11-18 定；edited by Claude Opus 5.5 2026-11-18）。 */
export const CONVENTIONS: Readonly<Record<string, string>> = Object.freeze({
  coordinates: "right-handed, +Z up, X red, Y green = north",
  length: "metre; a column's step is unit.<array> in its file's metadata",
  placement: "position (integer cells; the cell size is unit.<array> of that array, the integer width is its dtype, I32 or I64), rotation (axis, angle) and scale are separate optional tables on a part; applied as scale, then rotation, then translation; relative to the definition the part is in; a definition has no placement",
  rotation: "axis: the coordinate with the largest magnitude is 1 or -1; angle in degrees, 0 < angle <= 180; at 180 the first non-zero coordinate of the axis is positive",
  scale: "three numbers, none zero; only the first may be negative (a mirror); no shear",
  draw_frame: "origin, x axis, y axis, z axis; 3 numbers each",
  angle: "degree",
  color: "sRGB 0..1, straight (not premultiplied) alpha",
  mesh_face_front: "the side from which the corners run counter-clockwise",
  brep_face_sides: "side 0 = the side the plane normal points to, side 1 = the other side",
  brep_plane: "normal . point = offset; first non-zero coordinate of the normal is positive",
  brep_loops: "first loop is the outer one; seen from the normal side outer is counter-clockwise, holes clockwise",
  texture_coordinates: "origin at top-left, v grows downwards, unit = cell",
  indices: "start at 0; a row's number is its index within its table",
  // 行的先后：原来这一条 + 施工单第二十二节那条 row_order 并成一条（第二十四节，统筹 11-18；edited by Claude Opus 5.5 2026-11-18）
  rows: "a row's position is not content: in a block of tables, the order of the rows of a table this program knows means nothing and a writer may reorder them, except inside a table split by a range.<array>; an order that matters is a column of its own (shelf_item.order); a table a person added keeps the order its rows were written in",
  references: "ref.<array> = the table the array's values are row numbers of; range.<array> = the table it splits into runs (non-decreasing ends, the last equals that table's row count)",
  absent_value: "a sibling <array>.has of booleans; the value of a row without it is 0",
  absent_row: "entity.absent = true: only the GUID is meaningful, the entity lives in another block; resolved by GUID in workpiece/common.safetensors only, unresolved = a broken reference; in an embed block (imports/) the content of what is embedded from that file hangs on such rows, its identity and where it came from stay in workpiece/common.safetensors",
  omitted: "omitted.<array> = {\"dtype\", \"row_shape\", \"value\"} (JSON): the array is not written; its type, the shape of one row, and the one value of every element; its row count is that of the arrays written for the same table",
  text: "<array>.bytes (UTF-8) + <array>.end; a list of integers per row: <array>.data + <array>.end",
  padding: "a U8 array of zeros named padding only aligns what follows; readers ignore it",
  folders: "workpiece/ holds the work; imports/ holds what is embedded from other files, one embed block per file (its path is embed_block.file) and the blocks that content brings along; workbench/ holds the editor's state; derived/ holds caches computed from the work and may be dropped",
  external_file: "external_file.path is relative, with forward slashes, to the nearest folder holding a .catsupproject file, looking first in the folder this file is in and then outwards; with none, to the folder this file is in; each leading .. is one folder further out",
  slot_code: "face.material_slot and face.layout_slot in a geometry block are codes, not row numbers: the slot is the row of material_slot / layout_slot whose entity is this geometry's definition and whose code equals the value, in the block that holds the definition's content (workpiece/common.safetensors, or the embed block it was embedded with); a code with no such row is a problem",
  // 包（施工单第十九节、第二十一节第 4 件；edited by Claude Opus 5.5 2026-11-18）
  group: "face.group and edge.group (a bag) exist only in a hard-surface geometry block; the value is a row number of that block's group table, and no value (.has false) = in no bag; a bag does one thing: its faces and edges do not stick to faces and edges outside it, so each point is used by the faces and edges of one bag only, or only by those in no bag; bags do not nest and have no placement of their own",
  listing: "a table marked as a listing (material_slot, layout_slot, guide_line, guide_point, guide_circle, guide_sphere) may hold many rows for one entity; any other table holds at most one",
  layer: "a part without in_layer takes the layer of the part it is shown inside; none written all the way out = on no layer; there is no default layer",
});

export const MANIFEST_PATH = "manifest.json";
export const THUMBNAIL_PATH = "thumbnail.jpg";
export const WORKPIECE_DIR = "workpiece/";
/** 嵌入的东西（刀 1c，edited by Claude Opus 5.5 2026-11-18；提案 2.2）：一份外面的文件一块口岸块，加上它带的几何、部件、贴图块。 */
export const IMPORTS_DIR = "imports/";
export const WORKBENCH_DIR = "workbench/";
export const DERIVED_DIR = "derived/";
export const COMMON_PATH = `${WORKPIECE_DIR}common.safetensors`;
/** 自己带压缩的（图片、ora）：存着不压；别的一律 deflate。 */
export const SELF_COMPRESSED = /\.(png|jpe?g|webp|gif|ora)$/i;

/**
 * 一块（common 或一块部件）里名单用的数组，排在文件的最前面：取名单只解开头（契约第三稿第三节、施工单第二十节第 1 条）。
 * 先后按每个数的字节数从大到小（第二十七节第 11 条）：五个 I32、entity.guid（U8，每行 16 个）、entity.absent（BOOL），
 * 后面接 PADDING 把别的数组垫到 8 的倍数。刀 5 乙：部件的 in、of 和它在哪一层（谁里面摆着谁、用着哪一层，孤儿要按定义分开数），
 * 加上把它们对到身份那一行的 entity 列。
 */
export const NAMES_FIRST = Object.freeze(["part.entity", "part.in", "part.of", "in_layer.entity", "in_layer.layer", "entity.guid", "entity.absent"] as const);
/** 填充数组的名字（第二十七节第 12 条）：U8 全零，用不着就不写；读的人不理，也不算不认识的东西。 */
export const PADDING = "padding";

/** embed = 口岸块（刀 1c）：一份外面的文件嵌进来的东西的内容，挂在占位行上；只整块换（ProjectFile.replaceEmbed）。 */
export type BlockKind = "common" | "parts" | "geometry" | "texture" | "embed";
/**
 * 哪张表的 file 那一格是一块的路径（路径是数据），那一块是哪一种（第四稿第三节：一个定义可以同时有几何和存部件的块）。
 * definition.file 带 .has：空的定义没有几何的块。
 * embed_block（刀 1c）：挂在外面的文件那一行上，只在 common；别的三张在 common（自己的）和口岸块（嵌入的，它带的块在 imports/ 下面）都有。
 */
export const BLOCK_OWNERS = Object.freeze({ definition: "geometry", part_block: "parts", texture: "texture", embed_block: "embed" } as const);

/**
 * 块的身份 = 哪一种 + 谁的（施工单第四十节第 1 条；刀 5 甲，edited by Claude Opus 5.5 2026-11-17）：`<种类>:<所属那一行的 GUID>`。
 * common 只有一份，就叫 common。一个 GUID 可以有好几种块（契约第四稿：一个定义既有几何又自成一块），所以身份里一定带种类；不用路径（路径是数据，会改）。
 * 只在这里拼（blockId）、只在这里拆（blockOwner / blockKindOf）；别处不许自己切字符串。身份不写进文件，文件里照旧只有 common 的 file 那一格。
 */
export type BlockId = "common" | `${Exclude<BlockKind, "common">}:${string}`;
export const COMMON_BLOCK = "common" as const satisfies BlockId;
export function blockId(kind: Exclude<BlockKind, "common">, owner: string): BlockId { return `${kind}:${owner}`; }
/** 这一块是谁的（所属那一行的 GUID）；common = null。不是块的身份的写法 = null。 */
export function blockOwner(id: string): string | null {
  const i = id.indexOf(":");
  return id === COMMON_BLOCK || i < 0 ? null : id.slice(i + 1);
}
/** 这一块是哪一种；不是块的身份的写法 = null。 */
export function blockKindOf(id: string): BlockKind | null {
  if (id === COMMON_BLOCK) return "common";
  const k = id.slice(0, Math.max(0, id.indexOf(":")));
  return k === "parts" || k === "geometry" || k === "texture" || k === "embed" ? k : null;
}

/**
 * 新建的块默认的路径（只是默认；块的路径是 file 那一格的数据）。口岸块 = imports/<外面的文件那一行的 GUID>.safetensors；
 * 嵌入的东西带的块（under = "imports"）= imports/<geometry|parts|textures>/<GUID>.<ext>；自己的 = workpiece/ 下面同样的写法。
 */
export function defaultBlockPath(kind: Exclude<BlockKind, "common">, guid: string, ext = "safetensors", under: BlockFolder = kind === "embed" ? "imports" : "workpiece"): string {
  if (kind === "embed") return `${IMPORTS_DIR}${guid}.${ext}`;
  const dir = kind === "parts" ? "parts" : kind === "geometry" ? "geometry" : "textures";
  return `${under === "imports" ? IMPORTS_DIR : WORKPIECE_DIR}${dir}/${guid}.${ext}`;
}
/** 一块住在哪个文件夹：自己的在 workpiece/，口岸块和嵌入的东西带的块在 imports/（提案 2.6）。 */
export type BlockFolder = "workpiece" | "imports";

/** 条目路径的写法（不分文件夹）：不空、相对、正斜杠、没有空段和 . / .. 段。合 = null。 */
export function entryPathProblem(p: string): string | null {
  if (!p) return "empty";
  if (p.startsWith("/") || p.includes("\\")) return "must be relative with forward slashes";
  if (p.split("/").some((s) => s === "" || s === "." || s === "..")) return "has an empty, . or .. segment";
  return null;
}

/**
 * 一块的路径（file 那一格）：条目路径的写法 + 在该在的文件夹下面 + 不是 common 自己。合 = null。
 * 自己的块在 workpiece/，口岸块和嵌入的东西带的块在 imports/（刀 1c，提案 2.6）：放错 = 毛病。只查前缀，不卡文件名（路径是数据）。
 */
export function pathProblem(p: string, under: BlockFolder = "workpiece"): string | null {
  const bad = entryPathProblem(p);
  if (bad) return bad;
  const dir = under === "imports" ? IMPORTS_DIR : WORKPIECE_DIR;
  if (!p.startsWith(dir)) return `is not under ${dir}`;
  if (p === COMMON_PATH) return "is a reserved name";
  return null;
}

/**
 * 外面的文件的地址（external_file.path）只查写法（契约第十一节第 5 条；第 3 集刀 1a，edited by Claude Opus 5.5 2026-11-18）：
 * 相对、正斜杠；最前面可以有几个 ..（一个往外走一层文件夹）；后面至少一段普通的，普通的段里没有空段、. 段、.. 段；
 * 第一个普通的段里没有冒号（盘符 C:、网址的 https: 都不是相对的写法）。合 = null。
 * 从哪儿算起（最近的项目根，没有就是这份文件所在的文件夹）、走没走出家，要知道这份文件在家里哪，归 lib/definition-graph，这里不管。
 * 和块的路径是两套规矩（不要求在 workpiece/ 下面）。
 */
export function externalPathProblem(p: string): string | null {
  if (!p) return "empty";
  if (p.startsWith("/") || p.includes("\\")) return "must be relative with forward slashes";
  const segs = p.split("/");
  let i = 0;
  while (i < segs.length && segs[i] === "..") i++;
  const rest = segs.slice(i);
  if (!rest.length) return "names no file after its leading .. segments";
  if (rest.some((s) => s === "" || s === "." || s === "..")) return "has an empty or . segment, or a .. segment that is not at the front";
  if (rest[0].includes(":")) return "has a colon in its first segment (a drive letter or a scheme); it must be a relative address";
  return null;
}

/** 桌面的条目（workbench/…、thumbnail.jpg）：数据层不解释，没交回 = 拒存。 */
export const isDeskPath = (p: string): boolean => p === THUMBNAIL_PATH || (p.startsWith(WORKBENCH_DIR) && entryPathProblem(p) === null && p.length > WORKBENCH_DIR.length);
/** 派生数据的条目（derived/…）：数据层不解释，没交回 = 丢掉。 */
export const isDerivedPath = (p: string): boolean => p.startsWith(DERIVED_DIR) && entryPathProblem(p) === null && p.length > DERIVED_DIR.length;
