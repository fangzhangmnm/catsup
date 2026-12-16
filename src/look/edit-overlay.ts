// src/look/edit-overlay.ts —— 编辑叠加层：正在编辑的那一层上的编辑线、全部点、软边淡线，和选中的边、点、面。交的是词和「哪一份摆放」，不带坐标。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 4 刀）。
// 以前这几样是渲染引擎一帧输入上的四格（编辑叠加层开没开、编辑线、软边淡线、点），引擎自己知道「正在编辑的那一层要画编辑线」；
// 现在和把手、高亮、外框一样：这里说词，长什么样在画风的函数里（src/look/ux/answer.ts），渲染引擎只收「照这份摆放的边 / 点，用给的样子画一遍」。
// 来处 = 派生数据「选中的标记」（src/derived-data/selection-marks）：editingLayer（「现在在哪一层」那份摆放）和 marks 里点名哪几行的那几条（整个摆放变淡的不在这里）。
// 画不画（模式、视图设置的「叠加层」）由总接线定：不画 = 不叫这个函数。
// 选中的边第 5 刀起从这里交（以前是渲染引擎的标记槽）。选中的面也交：画风答成一圈边的（Tron）照它画；答成涂的现在还走标记槽，翻译那一头跳过（第 6 刀改）。
import type { UxItem, UxPlacement } from "./ux/words.ts";

/** 派生数据「选中的标记」的一条（只读这里用得着的几格）。 */
interface SelectionMarkLike { readonly pool: string; readonly id: number; readonly domain: string; readonly rows?: readonly number[]; readonly material: string }

/** 正在编辑的那一层的编辑线、软边淡线、全部点；选中的边、点、面和 Active Selection 的那一个。editing = null = 没有在编辑的那一层：只有选中的那几条。 */
export function editOverlayAux(editing: UxPlacement | null, marks: readonly SelectionMarkLike[]): UxItem[] {
  const out: UxItem[] = [];
  if (editing) {
    out.push({ geometry: "placement", word: "edit_edge", id: "edit/edges", placement: editing, element: "edges" });
    out.push({ geometry: "placement", word: "soft_edge", id: "edit/soft_edges", placement: editing, element: "smooth_edges" });
    out.push({ geometry: "placement", word: "edit_point", id: "edit/points", placement: editing, element: "points" });
  }
  for (const m of marks) {
    if (!m.rows) continue;
    const word = m.material.endsWith("Selected") ? "selected" : m.material.endsWith("Active") ? "active" : null;
    const element = m.domain === "edge" ? "edges" : m.domain === "point" ? "points" : m.domain === "face" ? "faces" : null;
    if (word && element) out.push({ geometry: "placement", word, id: `${word}/${element}/${m.pool}#${m.id}`, placement: { pool: m.pool, id: m.id }, element, rows: m.rows });
  }
  return out;
}
