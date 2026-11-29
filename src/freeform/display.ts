// src/freeform/display.ts —— 自由建模的形状怎么画：显示那一层拿的把手（形状 = src/workpiece-view/scene-source.ts 的 ShapeDisplay），名字 "ShapeDisplay"。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十七刀「几何引擎收窄·下」）。从 scene-source.ts 原样搬来：认不认得是形状（definition_type 是 mesh）、
// 交给引擎的几何（切好的那一份 + displayGeometry）、几何读哪几张表 / 哪几列 / 哪几个 property（原来的 PRIMS / READS / smooth_default / definition_type）。
// 几何现算、不留（和搬之前一样）；第六十一刀丙（edited 2026-11-27 by Claude Opus 5.5）：读名单上照戳留着的 MeshRead（mesh-read.ts）+ 底座的读，不再有切好的那一份。
// 第 62 刀第 5 步（退场，edited 2026-11-27 by Claude Opus 5.5）：MeshRead 退了，直接开底座（meshViewOrWhy：只查三圈的列在不在，读不懂的原因问从头建）。
// 上岸表第 10 件（edited 2026-11-28 by Claude Fable 5.2）：三角形读这份文档的三角形缓存（src/derived-data/tri-mesh），不再自己切。
import type { AssetDoc, AssetReader, Guid } from "../document-model/asset-workpiece/index.ts";
import { edgeRowsProblem, meshTablesOf } from "../../lib/mesh/index.ts";
import type { ShapeDisplay } from "../workpiece-view/scene-source.ts";
import { displayGeometry, READ_COLUMNS } from "./display-geometry.ts";
import { meshViewOrWhy } from "./kernel/edit-mesh-on-asset.ts";
import type { DerivedTriMeshes } from "../derived-data/tri-mesh/index.ts";

/** 四种图元的表：加了、没了、行有增删 = 几何要重拿；每种表里显示读的那几列。 */
const TABLES: ReadonlyMap<string, ReadonlySet<string>> = (() => {
  const m = new Map<string, Set<string>>();
  for (const k of ["point", "corner", "face", "edge"]) m.set(k, new Set());
  for (const x of READ_COLUMNS) { const [k, c] = x.split("."); m.get(k)?.add(c); }
  return m;
})();
const KEYS: ReadonlySet<string> = new Set(["smooth_default", "definition_type"]);
const SELF_KEYS: ReadonlySet<string> = new Set(["definition_type"]);

export function openShapeDisplay(reader: AssetReader, tris: DerivedTriMeshes): ShapeDisplay {
  const isShape = (g: Guid): boolean => (reader.find(g, []) as AssetDoc | undefined)?.definition_type === "mesh";
  return Object.freeze({
    isShape,
    geometry(g: Guid) {
      if (!isShape(g)) return null;
      // 上岸表第 95 件：边表自己的三条（有两头、两头是两个不同的活着的点、一对点最多一行边）显示自己问网格小库；不过 = 不画（原来不在编辑态时借底座顺手查）
      const geo = meshTablesOf(reader, g);
      const res = displayGeometry(geo, (reader.find(g, []) as AssetDoc | undefined)?.smooth_default, edgeRowsProblem(geo) ?? meshViewOrWhy(reader, g), tris.get(g));
      return res.kind === "drawn" ? res.geometry : null;
    },
    reads: Object.freeze({ tables: TABLES, keys: KEYS, selfKeys: SELF_KEYS }),
  });
}
