import type { AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { type PartItem } from "./parts-read.ts";
/** 部件和展开这一家定义的 property：名字 → 现在的号（parts、transform、hidden、locked、select_locked、layer）。每个定义写在它的名字常量旁边。 */
export declare const PART_PROPERTY_DEFINITIONS: Readonly<{
    [x: string]: import("../../backward-compatibility/version.ts").Version;
}>;
export { HIDDEN, LOCKED, SELECT_LOCKED, hiddenOf, lockedOf, selectLockedOf } from "./flags.ts";
export type { PartItem } from "./parts-read.ts";
export { PartGraph, type PartReads, type PartSource } from "../../derived-data/part-graph/index.ts";
export { usesAt, type Use, type UseKind, type UseReads } from "./uses.ts";
export { partRules, PART_GUID_UNIQUE, NO_PLACE_LOOP } from "./part-rules.ts";
export { registerPartCommands } from "./part-commands.ts";
export { InstanceTables, type InstancedObjects, type InstanceId, type InstanceChanges, type InstanceCursor, type InstanceColumns } from "../../derived-data/instanced-objects/index.ts";
/** 一样东西的部件，照先后。这样东西不在 = 空的。读出来的是活的：不许留、不许改。 */
export declare function partsOf(r: AssetReader, guid: Guid): readonly PartItem[] | "unreadable";
export interface ExpandedObject {
    readonly depth: number;
    readonly owner: Guid | null;
    readonly part: Guid | null;
    readonly asset: Guid;
    readonly matrix: Float64Array;
    readonly hidden: boolean;
    readonly locked: boolean;
    readonly selectLocked: boolean;
    readonly layer: Guid | null;
    readonly missing: boolean;
    readonly looped: boolean;
    /** 从根下来的部件 guid；根 = 空的。要的时候才拼。 */
    path(): Guid[];
}
export type Answer = "descend" | "skip" | "stop";
/** 一个物体的一个 property：部件盖了用盖的，没盖用它摆的那个 asset 自己的（整个 property 为单位，不往里补）。根：owner、part 给 null。
 *  owner 的 parts 认不出、或者里面没有这个部件 = 当没盖。transform 经 placement.ts 那一处。 */
export declare function effectiveProperty(r: AssetReader, owner: Guid | null, part: Guid | null, asset: Guid, name: string): Json | undefined;
/** 从 root 往下走：深度优先，孩子照部件的先后，每到一个物体问一次 onObject。
 *  into 给了：到一个孩子之前先拿它摆的是谁问 into；答 false = 这个孩子连同它下面都不走，不为它算任何东西，不问 onObject。
 *  没有孩子的三种（答往下也没有）：找不到的；那个 asset 的 parts 认不出的；没有部件的。绕回来的照样问、照样能往下：停不停是来的人的事。 */
export declare function walk(r: AssetReader, root: Guid, onObject: (o: ExpandedObject) => Answer, opts?: {
    readonly into?: (asset: Guid) => boolean;
}): void;
