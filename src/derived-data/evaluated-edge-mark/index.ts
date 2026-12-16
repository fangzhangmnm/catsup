// src/derived-data/evaluated-edge-mark/index.ts —— derived query「一条存着的边，在修改器算过之后带不带某个标记」。
// created 2026-12-15 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 65 刀：油漆桶停在的棱要和画面上看到的棱是同一份）。
//
// derived query（见 ../in-part-tree）：不存任何东西，每次问都当场从输入答；不订阅、不上名单。
// 读的只有 derived attributes 的最后那一份：边上那一列布尔，加它的来历（最后那一份的边 → 存着的哪条边）。
// 一条存着的边长出几条（mirror、细分）= 有一条带着就算带着，和显示的线同一个判法（../display-geometry 的 hardFromFinal）。
// 列不在、这样东西没有边 = 一条都不带。不认识：棱是什么、谁在问、拿去干什么。
import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "../base.ts";
import { derivedAttributesOf } from "../of-document.ts";

type Src = { readonly reader: AssetReader; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): DocumentChangeSubscription; readonly derived: DerivedDataList };

/** 这一列（边上的布尔）是 1 的存着的边。拿到就用，不留着。 */
export function evaluatedEdgeMark(doc: Src, asset: Guid, column: string): ReadonlySet<number> {
  const out = new Set<number>(), d = derivedAttributesOf(doc).get(asset), t = d.final;
  if (!t.domains().includes("edge") || !t.columns("edge").some((c) => c.name === column)) return out;
  const marks = t.column("edge", column), origin = d.origin("final", "edge");
  for (let e = 0, n = t.rows("edge"); e < n; e++) {
    if (!t.alive("edge", e) || !marks[e]) continue;
    const stored = origin ? origin[e] : e;
    if (stored >= 0) out.add(stored);
  }
  return out;
}
