import type { Guid } from "../asset-workpiece/index.ts";
import { type Version } from "../../backward-compatibility/index.ts";
import type { Json, JsonPath } from "../undo/index.ts";
/** 部件清单住的那个 property 的名字，和清单在它里面的那个字段。两个名字只写在这里。 */
export declare const PARTS = "parts", ITEMS = "items";
/** 部件清单在一样东西的 JSON 里的地址：写清单里的项（按 guid）都从这里起。 */
export declare const PARTS_AT: JsonPath;
/** property parts 的定义：名字 → 现在的号。 */
export declare const PARTS_DEFINITION: Readonly<Record<string, Version>>;
export interface PartItem {
    readonly guid: Guid;
    readonly asset: {
        readonly ref: Guid;
    };
    readonly override?: {
        readonly [name: string]: Json;
    };
    readonly [k: string]: Json | undefined;
}
export declare const isObj: (v: unknown) => v is {
    readonly [k: string]: Json;
};
/** 一项认不认得出：字典、guid 是非空的字符串（和命令点一个部件的要求对齐，第二十刀）、asset 是恰好一个键 ref 而且值是字符串的字典、override 没写或者是字典。 */
export declare function readableItem(v: unknown): v is PartItem;
/** 一份 JSON 的部件清单本身（parts 的 items）：没有 parts、parts 里没有 items = "none"；parts 不是字典、items 不是数组 = "unreadable"；不看里面的项。 */
export declare function partListIn(doc: {
    readonly [k: string]: Json;
} | undefined): readonly Json[] | "none" | "unreadable";
/** 一份 JSON 的 parts：没有这个 property、里面没有 items（或者没有这份 JSON）= 空的；认不出 = "unreadable"。交回的是活的。 */
export declare function partsIn(doc: {
    readonly [k: string]: Json;
} | undefined): readonly PartItem[] | "unreadable";
type PStep = string | {
    readonly by: string;
    readonly is: string | number;
};
export interface PartChanges {
    readonly roster: ReadonlySet<Guid>;
    readonly placing: ReadonlySet<Guid>;
    readonly items: ReadonlyMap<Guid, ReadonlySet<Guid> | "all">;
}
type Touch = {
    readonly at: readonly PStep[];
    readonly children: {
        readonly by: string | null;
        readonly ids: readonly (string | number)[];
        readonly sub: readonly PStep[];
    } | null;
};
/** 一份清单里，部件这件事上哪些主人变了。只看每样东西 json 那一栏里落在 parts 上的写的位置，不读任何值。
 *  roster = 部件的名单可能重了号：整样东西、parts 本身、parts 的 items 本身被写；某一项的 guid 被写（大刀第十六刀第 5.3 节收窄：插、删、换一项不算，容器当场就拒了重的）。
 *  placing = 摆着谁、认不认得出可能变了：roster 里的，加上某一项的 asset（它本身或者里面）、某一项的 override 这个键本身。
 *  items = 要重查的项：主人 → 那几项的 guid；"all" = 整张（整样东西、parts 本身、items 本身、认不出是哪一项、不是按 guid 写到的项；某一项的 guid 被写也算整张）。
 *  别的位置（override 里面更深的、项里别的键、parts 这个块里 items 之外的键）= 不算。可以多报，不许漏。代价：随这份清单里写的位置的条数。
 *  路的样子：["parts", "items", { by: "guid", is }, …]（2026-12-04 夜起清单住 parts 的 items 里，比原来多一步）。 */
export declare function partChanges(c: {
    readonly assets: ReadonlyMap<Guid, {
        readonly json: readonly Touch[];
    }>;
}): PartChanges;
/** 同 partChanges，吃一本账交出来的（东西 → 写过的地方；大刀第十六刀第 5.1 节，部件图补账用）。 */
export declare function partChangesIn(t: ReadonlyMap<Guid, readonly Touch[]>): PartChanges;
export {};
