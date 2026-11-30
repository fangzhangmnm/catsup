import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Call } from "../../document-model/undo/index.ts";
import type { PickHit } from "../pick/index.ts";
export type SelectMode = "replace" | "toggle";
/** 画的时候要的选区（交给 src/workpiece-view selectionMarks）：读不出这个编辑器场景 = null。
 *  parts = selected 里要整个标的那些：站在一个选中的部件里面（active_path 以它开头）时它不整个标——这一层自己的图元选区要看得见；数据里它照样选着。
 *  这一层走不通（active_path 断了）= 图元的行都是空的。 */
export declare function selectionView(reader: AssetReader, scene: Guid): {
    parts: readonly (readonly string[])[];
    layerPath: readonly string[];
    face: number[];
    edge: number[];
    point: number[];
} | null;
export declare function clickCalls(reader: AssetReader, scene: Guid, hit: PickHit | null, mode: SelectMode): readonly Call[];
/** 进到 path 那一层：active_path = path。走不通 = 抛。已经在那一层 = []。 */
export declare function enterCalls(reader: AssetReader, scene: Guid, path: readonly string[]): readonly Call[];
/** 退一层：active_path 去掉最后一段。已经在根上 = []。 */
export declare function exitCalls(reader: AssetReader, scene: Guid): readonly Call[];
/** 全选 / 全不选 / 反选 → 要跑的命令（2026-11-29 Claude Opus 5.5；键表 select.all / select.none / select.invert：Ctrl+A、Alt+A、Ctrl+I，自由建模里 A）。
 *  范围 = 这一层：这一层自己的点 / 边 / 面三张表里活着的行，加上这一层的直接部件（view_layer.selected）；别的层的选区一律不碰。
 *  canSelect(路径) = 那一个摆放选不选得中（调的人照摆放表 src/derived-data/placements 答：画着并且能选）；这一层自己选不中 = 它的图元不选，选不中的直接部件不选。
 *  全不选、反选清掉选着的不看 canSelect（清不受锁的拦）。 */
export declare function wholeLayerCalls(reader: AssetReader, scene: Guid, op: "all" | "none" | "invert", canSelect: (path: readonly string[]) => boolean): readonly Call[];
/** 框选 / 套索 → 要跑的命令（2026-11-28 Claude Opus 5.5，上岸表第 15 件）。rows = 框进来的这一层自己的点 / 边 / 面（行号）。
 *  replace：先清这一层的（三张表里选着的、selected 里这一层的直接部件），再选框进来的；add：框进来的加上；subtract：框进来的去掉。别的层的选区一律不碰。 */
export declare function areaCalls(reader: AssetReader, scene: Guid, rows: {
    readonly point: readonly number[];
    readonly edge: readonly number[];
    readonly face: readonly number[];
}, mode: "replace" | "add" | "subtract"): readonly Call[];
