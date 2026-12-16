// src/user-space/interaction/face-region.ts —— 「从一张面出发的一片面」是多大：把范围（FaceRange）换成「哪些边要停」，交给引擎的走法。
// created 2026-12-15 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 84 刀；规矩 user 12-15 定 = ai-docs/talks/20261215-bucket-stop-edges-and-auxiliary.md）。
//   · 边上的标记照修改器算过之后的认（evaluatedEdgeMark）：来自文档，不来自画风——关掉线、换画风、开 X 光都不改变是哪一片。
//   · 点了名的几种边，碰到任何一种就停（并集）。
//   · auxiliary 的边永远不停：宿主里不存在的边，只因为 mesh 得把宿主的一张面拆成几张。「这一张面」= 只停在不是 auxiliary 的边上。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { evaluatedEdgeMark } from "../../derived-data/evaluated-edge-mark/index.ts";
import type { FaceRange, FaceRegion } from "../tools/face-region.ts";

type Doc = Parameters<typeof evaluatedEdgeMark>[0];
/** walk = 管这种几何的那一家引擎的走法。交回存着的面，从小到大；这张面不在、不是这一家的几何 = null。 */
export function faceRegionIn(doc: Doc, walk: FaceRegion, asset: Guid, face: number, range: FaceRange): readonly number[] | null {
  if (range.kind === "all") return walk(doc.reader, asset, face, null);
  const marked = (column: string): ReadonlySet<number> => evaluatedEdgeMark(doc, asset, column), auxiliary = marked("auxiliary");
  if (range.kind === "face") return walk(doc.reader, asset, face, (e) => !auxiliary.has(e));
  const stops = [...(range.stopAt.sharp ? [marked("sharp_edge")] : []), ...(range.stopAt.uvSeam ? [marked("uv_seam")] : [])];
  return walk(doc.reader, asset, face, (e) => !auxiliary.has(e) && stops.some((m) => m.has(e)));
}
