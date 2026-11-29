import type { Rule } from "../asset-workpiece/index.ts";
import { PartGraph } from "../../derived-data/part-graph/index.ts";
export declare const PART_GUID_UNIQUE = "part-guid-unique";
export declare const NO_PLACE_LOOP = "no-place-loop";
/** 部件的规矩。交给 AssetWorkpiece 的 rules。parts = 用的人那一张部件图，或者交回它的函数（部件图要等工件建好才建得出来）。 */
export declare function partRules(partsOf: PartGraph | (() => PartGraph)): readonly Rule[];
