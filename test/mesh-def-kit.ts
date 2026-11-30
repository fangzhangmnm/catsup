// test/mesh-def-kit.ts —— 测试用：建一个「几何类型是 mesh、还没有几何」的定义（上岸表第 99 件）。
// created 2026-11-29 by Claude Fable 5.2。
// 几何类型的规矩：mesh 的定义每一步落定时真相六列都在（可以一行都没有）。所以「先落定一个空的 mesh 定义、下一步才加几何」落不了定；
//   建定义的那一步要把六列一起建好。这里照元婴里 mesh 的登记（MESH_GEOMETRY_TYPE.truthColumns）拼：一条 asset.add + 每列一条 asset.addAttribute，都是元婴现成的底层命令。
import type { Call, Json } from "../src/document-model/undo/index.ts";
import type { AssetWriter, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import { MESH_GEOMETRY_TYPE } from "../src/document-model/geometry-type/index.ts";
import { POINT_POSITION_UNIT } from "../src/utilities/units/index.ts";

/** 真相六列各自的声明（行号列可以空着，和自由建模的底座建的一样）。 */
const SPECS = MESH_GEOMETRY_TYPE.truthColumns.map((c) => ({
  domain: c.domain,
  spec: { name: c.column, type: c.type, width: c.width, ...(c.of !== undefined ? { of: c.of, optional: true } : {}), ...(c.quantity === "length" ? { unit: POINT_POSITION_UNIT } : {}) },
}));
/** 一个手势里跑的几条命令：建一个 mesh 的定义，带着一行都没有的真相六列。properties = 别的 property（名字、部件……）。 */
export function emptyMeshCalls(guid: string, properties: Readonly<Record<string, Json>> = {}): Call[] {
  return [
    { name: "asset.add", args: { guid, type: "definitions", properties: { ...properties, geometry_type: "mesh" } } },
    ...SPECS.map(({ domain, spec }): Call => ({ name: "asset.addAttribute", args: { guid, domain, spec: spec as unknown as Json } })),
  ];
}
/** 同一件事做成一条测试命令（公共乱走一次只出一条命令）：testkit.newMesh { guid }。这样东西已经在 = 什么都不做。 */
export const NEW_MESH_REGISTRATION = Object.freeze({
  name: "testkit-new-mesh",
  commands(reg: CommandRegistry<AssetWriter>): void {
    reg.define({
      name: "testkit.newMesh", tier: "high", doc: "Test only: adds a definition whose geometry type is mesh, with its truth columns and no elements.",
      params: { guid: { shape: { kind: "guid" }, doc: "the new definition" } },
      run(w, p, a) {
        const g = a.guid as Guid;
        if (w.has(g)) return null;
        w.add(p, g, "definitions", { name: "mesh", geometry_type: "mesh" });
        for (const { domain, spec } of SPECS) {
          const t = w.table(g, domain);
          if (t) t.addColumn(p, spec as never); else w.addTable(p, g, domain, 0, [{ spec: spec as never, data: [] }]);
        }
        return null;
      },
    });
  },
});
