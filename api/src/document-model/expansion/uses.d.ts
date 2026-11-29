import type { Guid } from "../asset-workpiece/index.ts";
import type { DependencyGraph } from "../dependency/index.ts";
import { PartGraph } from "../../derived-data/part-graph/index.ts";
/** 哪一种用法。place = 它的一个部件摆着那样东西；mention = 它的 JSON 里别的地方指着那样东西。 */
export type UseKind = "place" | "mention";
export interface Use {
    readonly guid: Guid;
    readonly kind: UseKind;
    readonly count: number;
}
/** 分种类读法（这一刻）。 */
export interface UseReads {
    /** 它直接用到的（照 guid、再照种类排：摆在前、提到在后）。指着不在的东西也列着。 */
    uses(guid: Guid): readonly Use[];
    /** 直接在用它的（照 guid、再照种类排）。 */
    usedBy(guid: Guid): readonly Use[];
}
/** 这一刻的分种类读法。dep、parts 是接在同一个工件上的两张图；每一问都现问两张图（各自先把账上的补进来）。 */
export declare function usesAt(dep: DependencyGraph, parts: PartGraph): UseReads;
