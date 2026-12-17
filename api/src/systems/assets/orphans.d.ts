import { type AssetReader, type Guid } from "../../document-model/asset-workpiece/index.ts";
/** 清理管的 asset 类型。 */
export declare const CLEANABLE_TYPES: readonly string[];
/** blocked = 为什么这一份现在不给清（null = 给清）；assets = 可以清的（照 GUID 排），不给清 = 空。 */
export interface CleanableOrphans {
    readonly blocked: "unreadableData" | null;
    readonly assets: readonly Guid[];
}
export declare function cleanableOrphans(reader: AssetReader): CleanableOrphans;
