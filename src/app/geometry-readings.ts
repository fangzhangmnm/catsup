// src/app/geometry-readings.ts —— 产品里「几何类型 → 读法」的那张表：总接线在建文档时递给派生数据（configureGeometryReading）。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 1 刀）。原来这张表写死在 src/derived-data/of-document.ts 里（{ mesh: … }）。
// 每种几何类型三份做法：怎么切三角形、怎么做吸附对象、怎么做交给显示的三角形和线。做法文件不搬，还住在各自产出的那样派生数据旁边
//   （11-28 的目录规矩：src/derived-data/<一样派生数据>/from-<来源>.ts）；这里只是把它们拼成一行交出去。
// 交这张表的是总接线，不是任何一家编辑引擎：没有编辑引擎的文档照样画得出、吸得到。
// 加一种几何类型 = 三个目录里各写一份做法 + 这里加一行。
import { configureGeometryReading, derivedAttributesOf, finalTriMeshOf, texelOwnersOf, type GeometryReading } from "../derived-data/of-document.ts";
import { MESH_TRI_MESH } from "../derived-data/tri-mesh/from-mesh.ts";
import { MESH_SNAP_TARGET, MESH_SNAP_TARGET_TOUCHED } from "../derived-data/snap-target/from-mesh.ts";
import { MESH_TEXEL_OWNERS } from "../derived-data/texel-owners/from-mesh.ts";
import { MODIFIER_STEPS } from "../systems/modifiers/index.ts";
import { PAINT_IMAGE_MAPPING, type PaintReads } from "../systems/paint/index.ts";
import type { Guid } from "../document-model/asset-workpiece/index.ts";
import { MESH_DISPLAY_GEOMETRY, MESH_DISPLAY_GEOMETRY_KEYS, MESH_DISPLAY_GEOMETRY_TOUCHED } from "../derived-data/display-geometry/from-mesh.ts";

/** 几何类型（geometry_type 的名字）→ 读法。 */
export const GEOMETRY_READINGS: Readonly<Record<string, GeometryReading>> = Object.freeze({
  mesh: Object.freeze({
    tris: MESH_TRI_MESH,
    snap: Object.freeze({ from: MESH_SNAP_TARGET, touched: MESH_SNAP_TARGET_TOUCHED }),
    display: Object.freeze({ from: MESH_DISPLAY_GEOMETRY, touched: MESH_DISPLAY_GEOMETRY_TOUCHED, keys: MESH_DISPLAY_GEOMETRY_KEYS, imageMapping: PAINT_IMAGE_MAPPING }),
    texels: MESH_TEXEL_OWNERS,   // 「每一格归谁」的做法（绘制工单第 6 刀）   // imageMapping（绘制工单第 4 刀）：mesh 的定义上「哪个语义 → 哪张图、照哪一列 UV」的读法，绘制系统交
  }),
});

/** 一样东西的清单从哪来（存着的 attribute 和别人看到的 attribute 之间的那一串步骤）：现在只有修改器系统交的一个（修改器工单第 2 刀）。 */
export const GEOMETRY_STEP_SOURCES = Object.freeze([MODIFIER_STEPS]);

/** 给一份刚建好的文档递上产品的那张表，交回这份文档（建文档的地方包一层用）。 */
export function withGeometryReadings<D extends Parameters<typeof configureGeometryReading>[0]>(doc: D): D {
  configureGeometryReading(doc, GEOMETRY_READINGS, GEOMETRY_STEP_SOURCES);
  return doc;
}

/** 绘制系统的命令要读的两样派生数据，从一份文档上读（绘制工单第 11 刀，2026-12-10 Claude Fable 5.2）：每一格归谁、最后那一份的表面。
 *  系统层的命令的上下文里没有派生数据，所以由总接线每份文档建一份递给绘制系统的模块（paintApi）；绘制系统不 import 派生数据是怎么从文档上取的。
 *  最后那一份的面 → 存着的哪张面 = derived attributes 的来历（和 derived query「最后那一份上的落点」同一个读法）。 */
export function paintReadsOf(doc: Parameters<typeof texelOwnersOf>[0]): PaintReads {
  return Object.freeze({
    texelOwners: (asset: Guid, column: string) => texelOwnersOf(doc).of(asset, column),
    finalSurface(asset: Guid, column: string) {
      const mesh = finalTriMeshOf(doc, asset);
      if (mesh === null || typeof mesh === "string") return null;
      const d = derivedAttributesOf(doc).get(asset), origin = d.origin("final", "face");
      return { mesh, uv: MESH_TEXEL_OWNERS.column(d.final, column), storedFace: (face: number) => (origin ? (face < origin.length ? origin[face] : -1) : face) };
    },
  });
}
