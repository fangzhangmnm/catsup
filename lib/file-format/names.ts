// lib/file-format/names.ts —— 一个名字是程序的还是人的，只在这里判（第 2 集刀 3 第三段；施工单第三十六、三十七、三十八节）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// · 程序的（reserved）= 契约定义了的名字：表的块 = schema 展开出来的数组名 + padding；几何的块 = 下面这一份按几何种类列的保留名单（第三十七节第 13 条，
//   转换工具和这里共用一份）。保留的：解开、查规矩，写错了算毛病。
// · 人的（custom）= 别的一切：不解开、不查，照 custom.ts 分成几种带着、列进名单。
// · 文件写明是人的（说明里有 `custom.<名字>`）：说的那个名字，和它下面的（`<名字>.…`）都算人的。一张人的表写一条 `custom.<表名>` 就够，
//   写到一列（`custom.<表>.<列>`）也行（小弟定的：前缀的规矩，两种都认；报统筹）。程序认识、文件又写明是人的 = 文件赢，当人的，名单里注明撞名（第 1 条）。
// · 名字照写的字照字比，不归一（第 2 条）。
// 本文件只 import 本目录的 table-arrays.ts、paths.ts。

import { ALL_SPECS } from "./table-arrays.ts";
import { PADDING } from "./paths.ts";

/** 人的表里挂在实体上的那一列（第三十七节：叫 entity）。 */
export const ENTITY_HOOK = "entity";
/** 写明「这是人加的」的说明的种类：`custom.<名字>`。值是随便写的字，原样带着。 */
export const CUSTOM_META = "custom";

/** 几何块里边的标记（数组名 edge.<名字>，一个都没标的不写）。 */
export const MESH_MARKS = Object.freeze(["soft", "smooth", "uv_seam", "hide_edge", "sharp_edge"] as const);
export const BREP_MARKS = Object.freeze(["soft", "smooth", "fold", "hide_edge"] as const);
const GUIDE_ARRAYS = ["guide_line.point", "guide_line.direction", "guide_point.point", "guide_circle.center", "guide_circle.normal", "guide_circle.radius", "guide_sphere.center", "guide_sphere.radius"];
const SLOT_ARRAYS = ["face.material_index", "face.material_index.has", "material_slot.guid", "face.hide_poly", "point.position", "edge.point", "corner.point"];
const CURVE_PARAMS = ["center", "radius", "normal", "xaxis", "segments"].flatMap((n) => [`curve.${n}`, `curve.${n}.has`]);
/**
 * 硬表面的包（施工单第十九节；edited by Claude Opus 5.5 2026-11-18）：面和边各一列 group（值 = 本块 group 表的第几行，没有值 = 不属于任何包），
 * group 表一列名字、可以没有（文字带 .has；有几行就是几个包，行数看 group.name.end）。包没有自己的绘图轴。点属于哪个包不单存
 * （同一个点不许同时被两个包、或者包里和包外的面和边用到：geometry-check.ts）。
 */
export const BREP_GROUP_ARRAYS = Object.freeze(["face.group", "face.group.has", "edge.group", "edge.group.has", "group.name.bytes", "group.name.end", "group.name.has"]);

/**
 * 一份几何的块里程序认识的数组名，按几何的种类（common 里 definition.kind 那一格）列。
 * 哪些名字是保留的从这里来；保留的数组怎么读照旧照文件里的说明（第三十七节第 13 条改第十九节第 5 条）。
 */
export const GEOMETRY_ARRAYS: Readonly<Record<"mesh" | "brep", readonly string[]>> = Object.freeze({
  mesh: Object.freeze([...SLOT_ARRAYS, ...MESH_MARKS.map((m) => `edge.${m}`), "face.corner_end", "face.uv_set", "face.uv_set.has", "layout_slot.guid", "corner.uv_at", ...GUIDE_ARRAYS]),
  brep: Object.freeze([...SLOT_ARRAYS, ...BREP_MARKS.map((m) => `edge.${m}`), "plane.normal", "plane.offset", "face.plane", "face.loop_end", "loop.corner_end",
    "curve.kind.bytes", "curve.kind.end", "curve.closed", "curve.edge_end", "curve_edge.edge", ...CURVE_PARAMS, ...BREP_GROUP_ARRAYS, ...GUIDE_ARRAYS]),
});
const GEOMETRY_SETS = new Map(Object.entries(GEOMETRY_ARRAYS).map(([k, v]) => [k, new Set(v)]));

/** 表的块里这个数组名是契约定义的（padding 也算：读的人不理，不算人的）。 */
export const isReservedTableArray = (name: string): boolean => name === PADDING || ALL_SPECS.has(name);
/** 几何的块里这个数组名是这种几何的保留名字。种类不认识（不是 mesh / brep）= 只有 padding 是保留的。 */
export const isReservedGeometryArray = (kind: string | null, name: string): boolean => name === PADDING || (kind !== null && (GEOMETRY_SETS.get(kind)?.has(name) ?? false));

/** 一块的说明里写明是人的名字：`custom.<名字>` 的那些名字。 */
export function declaredCustom(meta: Readonly<Record<string, string>>): readonly string[] {
  const out: string[] = [];
  for (const k of Object.keys(meta)) if (k.startsWith(`${CUSTOM_META}.`) && k.length > CUSTOM_META.length + 1) out.push(k.slice(CUSTOM_META.length + 1));
  return out;
}
/** 这个名字（数组名、表名、列 `<表>.<列>`）文件写明是人的：等于写明的某个名字，或者在它下面（`<名字>.…`）。 */
export function isDeclaredCustom(declared: readonly string[], name: string): boolean {
  for (const p of declared) if (name === p || name.startsWith(`${p}.`)) return true;
  return false;
}
