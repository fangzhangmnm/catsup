// test/mesh-def-kit.ts —— 测试用：建一个「几何类型是 mesh、还没有几何」的定义（上岸表第 99 件）。
// created 2026-11-29 by Claude Fable 5.2。
// 几何类型的规矩：mesh 的定义每条命令之后真相六列都在（可以一行都没有）。上岸表第 112 件（2026-11-30）起标准的登记单里 document.asset.add 在同一条命令里把六列建好，
//   emptyMeshCalls 只剩那一条 document.asset.add；testkit.newMesh 给不走 document.asset.add 的测试命令用（自己建，已经在的不动）。
import { defineChecked, type CheckedSpec } from "./checked-command-kit.ts";
import type { Json } from "../src/document-model/undo/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import type { AssetWriter, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import { MESH_GEOMETRY_TYPE } from "../src/document-model/geometry-type/index.ts";
import { POINT_POSITION_UNIT } from "../src/utilities/units/index.ts";

/** 真相六列各自的声明（行号列可以空着，和自由建模的底座建的一样）。 */
const SPECS = MESH_GEOMETRY_TYPE.truthColumns.map((c) => ({
  domain: c.domain,
  spec: { name: c.column, type: c.type, tuple_size: c.tuple_size, ...(c.of !== undefined ? { of: c.of } : {}), ...(c.quantity === "length" ? { unit: POINT_POSITION_UNIT } : {}) },
}));
/** 一个手势里跑的几条命令：建一个 mesh 的定义，带着一行都没有的真相六列。properties = 别的 property（名字、部件……）。 */
export function emptyMeshCalls(guid: string, properties: Readonly<Record<string, Json>> = {}): Extract<ApiCall, { readonly name: "document.asset.add" }>[] {
  return [
    // 上岸表第 112 件（2026-11-30）：标准的登记单里 document.asset.add 在同一条命令里照几何类型的登记建真相六列，不用再跟六条 document.asset.add_attribute
    { name: "document.asset.add", args: { asset: guid, type: "definitions", properties: { ...properties, geometry_type: { value: "mesh" } } } },
  ];
}
/** 往写的面上建一个 mesh 的定义（真相六列在、一行都没有）。这样东西已经在 = 什么都不做，交回 false。 */
export function newMeshInto(w: AssetWriter, p: Parameters<AssetWriter["add"]>[0], g: Guid): boolean {
  if (w.has(g)) return false;
  w.add(p, g, "definitions", { name: { value: "mesh" }, geometry_type: { value: "mesh" } });
  for (const { domain, spec } of SPECS) {
    const t = w.table(g, domain);
    if (t) t.addColumn(p, spec as never); else w.addTable(p, g, domain, 0, [{ spec: spec as never, data: [] }]);
  }
  return true;
}
/** 同一件事做成一条测试命令（公共乱走一次只出一条命令）：testkit.newMesh { guid }。这样东西已经在 = 什么都不做。 */
export const NEW_MESH_REGISTRATION = Object.freeze({
  name: "testkit-new-mesh",
  commands(reg: CommandRegistry<AssetWriter>): void {
    defineChecked(reg, {
      name: "testkit.new_mesh", tier: "high", doc: "Test only: adds a definition whose geometry type is mesh, with its truth columns and no elements.",
      params: { guid: { schema: { kind: "guid" }, doc: "the new definition" } },
      run(w, p, a) { newMeshInto(w, p, a.guid as Guid); return null; },
    });
  },
});
