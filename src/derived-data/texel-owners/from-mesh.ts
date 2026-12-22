// src/derived-data/texel-owners/from-mesh.ts —— 多边形网格交给「每一格归谁」（./index.ts）的那一份做法。
// created 2026-12-09 by Claude Fable 5.2（绘制工单第 6 刀）。
// 文件名写着 mesh，planar_brep 用的也是这一份（src/app/geometry-readings.ts）：这里没有两种几何不一样的分支，所以没有分文件。edited 2026-12-21 by Claude Code（BRep 第 25 刀）
// 这里知道的：这一列住在角那张表上（宽 2 的小数）；面的圈是真相六列定的（问几何类型的登记）。
// 这里不知道的：格子怎么算、留不留、谁在问、这一列是不是 UV（那是问的人从 image_mapping 读出来的）。
// 怎么分（touched）：四张表有加行 / 删行 / 列有增删、位置之外的真相列被写过、表的说明被写过、这一列被写过 = 要补（补的时候一张面一张面地比，./index.ts）；
//   只有 point.position 被写过 = 不用报（三角形的缓存会报动过，由它去补）；别的列 = 没关系。
import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import { MESH_GEOMETRY_TYPE } from "../../document-model/geometry-type/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { TexelOwnersKind } from "./index.ts";

const DOMAINS: ReadonlySet<string> = new Set(["point", "corner", "face", "edge"]);
const TRUTH: ReadonlySet<string> = new Set(MESH_GEOMETRY_TYPE.truthColumns.map((c) => `${c.domain}.${c.column}`));

function column(tables: AttributeTables, name: string): ArrayLike<number> | null {
  if (!tables.domains().includes("corner")) return null;
  const c = tables.columns("corner").find((x) => x.name === name);
  if (!c || c.tuple_size !== 2) return null;
  const v = tables.column("corner", name);
  return v instanceof Float64Array || v instanceof Float32Array ? v : null;
}

function touched(a: AssetTouched, name: string): boolean {
  if (a.notes) return true;
  for (const [domain, t] of a.tables) {
    if (!DOMAINS.has(domain)) continue;
    if (t.whole || t.rows || t.columnsChanged) return true;
    for (const c of t.columns) {
      if (domain === "point" && c === "position") continue;
      if (TRUTH.has(`${domain}.${c}`) || (domain === "corner" && c === name)) return true;
    }
  }
  return false;
}

/** 多边形网格（geometry_type = "mesh"）交给「每一格归谁」的那一份做法。 */
export const MESH_TEXEL_OWNERS: TexelOwnersKind = Object.freeze({ column, touched });
