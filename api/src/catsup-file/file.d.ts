import type { AssetWorkpiece, Guid } from "../document-model/asset-workpiece/index.ts";
import type { Json } from "../document-model/undo/index.ts";
import { type FileOptions, type Manifest, type ReadAsset } from "./options.ts";
export interface Snapshot {
    /** true = 整份：包里原来的全不要，只留 files() 这些。false = 只有和存档点不一样的。 */
    readonly full: boolean;
    /** 先从原来的包里删掉的：以 "/" 结尾的 = 这个文件夹下的全部；别的 = 这一个文件。照字典序，不重。full 时是空的。 */
    readonly remove: readonly string[];
    /** 再写进去的（路径 → 字节）。可以叫好几次，给同一份。有一个 blob 交不出字节 = rejected。 */
    files(): Promise<ReadonlyMap<string, Uint8Array>>;
}
export interface Difference {
    readonly at: string;
    readonly guid: Guid | null;
    readonly how: "added" | "changed" | "removed" | "dropped";
}
export declare class CatsupFile {
    #private;
    /** 文件库里用（inspect / create 造）。 */
    constructor(aw: AssetWorkpiece, manifest: Manifest, assets: readonly ReadAsset[], dropped: readonly string[]);
    get workpiece(): AssetWorkpiece;
    get conventions(): Json;
    get writtenBy(): string;
    get dirty(): boolean;
    get pending(): Snapshot | null;
    differences(): readonly Difference[];
    freeze(opts?: {
        readonly full?: boolean;
        readonly writtenBy?: string;
    }): Snapshot;
    confirm(snapshot: Snapshot): void;
    discard(snapshot: Snapshot): void;
    close(): void;
}
/** 新建一份空的。conventions、writtenBy 都要给（文件库不替人定默认）。 */
export declare function create(opts: FileOptions, manifest: {
    readonly conventions: Json;
    readonly writtenBy: string;
}): CatsupFile;
/** 照 Snapshot 的意思在一张「路径 → 字节」的表上做一遍，交出新的一张（不改 base）。 */
export declare function applySnapshot(base: ReadonlyMap<string, Uint8Array>, snapshot: Snapshot): Promise<Map<string, Uint8Array>>;
