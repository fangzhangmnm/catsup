// src/workpiece-view/selection-marks.ts —— 选区照数据算成标记（大刀第三十五刀第 4 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十五刀）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十三刀）：标记认摆放的 id（上游的实例 id），不认第几个。
// 每次发布之后现算，不留。读数据的那一半在 src/select（selectionView：哪些部件整个标、这一层的路、这一层三张表里选着的行）；
//   这里只拿路径和行号对上摆放：出自己文件夹不 import 任何东西（显示那一头只许五个出口）。
//   这一层自己的图元只标在 layerPath 对着的那一份摆放上：面、边 = 第三十三刀的高亮槽，rows = 选着的行；点没有槽可画 = 交回「哪份摆放、哪几行」，调的人自己画。
//   parts 里每一条路下面的每一份摆放整个标（面整份 faceSelected）。路径断了 = 不标。
import type { AssetSceneSource } from "./scene-source.ts";

/** 读出来的选区（src/select selectionView 交的就是这个样子）。 */
export interface SelectionInput {
  readonly parts: readonly (readonly string[])[];
  readonly layerPath: readonly string[];
  readonly face: readonly number[];
  readonly edge: readonly number[];
  readonly point: readonly number[];
}
/** 和引擎的 Mark 同形（pool = 那份几何的 GUID）：这里不引引擎的接口文件。 */
export interface SelectionMark { readonly pool: string; readonly id: number; readonly domain: "face" | "edge"; readonly rows?: readonly number[]; readonly material: "faceSelected" | "edgeSelected" }
export interface SelectionMarks {
  readonly marks: readonly SelectionMark[];
  readonly points: readonly { readonly pool: string; readonly id: number; readonly rows: readonly number[] }[];
}

export function selectionMarks(source: AssetSceneSource, sel: SelectionInput | null): SelectionMarks {
  const marks: SelectionMark[] = [], points: { pool: string; id: number; rows: readonly number[] }[] = [];
  if (!sel) return { marks, points };
  for (const pl of source.placementsUnder(sel.parts)) marks.push({ pool: pl.pool, id: pl.id, domain: "face", material: "faceSelected" });
  const pl = sel.face.length || sel.edge.length || sel.point.length ? source.placementOf(sel.layerPath) : null;
  if (pl) {
    if (sel.face.length) marks.push({ pool: pl.pool, id: pl.id, domain: "face", rows: sel.face, material: "faceSelected" });
    if (sel.edge.length) marks.push({ pool: pl.pool, id: pl.id, domain: "edge", rows: sel.edge, material: "edgeSelected" });
    if (sel.point.length) points.push({ pool: pl.pool, id: pl.id, rows: sel.point });
  }
  return { marks, points };
}
