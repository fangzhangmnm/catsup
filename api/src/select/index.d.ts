import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Call } from "../../lib/undo/index.ts";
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
