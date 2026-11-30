import { type AssetDoc, type AssetReader, type Guid } from "../document-model/asset-workpiece/index.ts";
import { type ColumnInit, type Json } from "../document-model/undo/index.ts";
export declare const WIDTH = 160;
/** 一个顶层对象（键的先后就是 entries 的先后）。 */
export declare function formatObject(entries: readonly (readonly [string, Json])[]): string;
/** 一样东西那份 JSON → 字节：没有 _type；_etag、_timestamp 不是 null 才写、写在最前面；别的键照内存里的先后。 */
export declare function writeMain(doc: AssetDoc): Uint8Array;
/** 字节 → 交给 load.asset 的那份。读不懂 = 交回原因（不抛）。 */
export declare function readMain(bytes: Uint8Array, type: string): AssetDoc | string;
/** 文件头里保留的键（上岸表第 97 件，契约 15）：每一列的声明。原来只管行号列的 index_of 并进来了。 */
export declare const ATTRIBUTES_KEY = "attributes";
export interface ReadGeometry {
    /** 文件头里的说明，原样（空的 = null）。 */
    readonly notes: Readonly<Record<string, string>> | null;
    /** 一种图元一张表（每一行都活着）。 */
    readonly domains: ReadonlyMap<string, {
        readonly rows: number;
        readonly columns: readonly ColumnInit[];
    }>;
}
/** 字节 → 几何。读不懂 = 交回原因（不抛）。 */
export declare function readGeometry(bytes: Uint8Array): ReadGeometry | string;
/** 写不出来（钉的时候抛的那一种）。 */
export declare class CannotWriteError extends Error {
    constructor(m: string);
}
/** 这样东西要不要写 geometry.safetensors：有至少一张表、或者有说明。 */
export declare function hasGeometry(r: AssetReader, guid: Guid): boolean;
/** 内存里一样东西的几何 → 字节。每一列都写（上岸表第 95 件：原来按类型跳过 derivedEditTime 列的 skip 没有了），不算改过的列也照写（大刀第三十五刀：选区进文件；以前按 aw.unstamped 跳过）。
 *  写不出来 = 抛 CannotWriteError（点名哪样东西、哪一列、哪一行）。 */
export declare function writeGeometry(r: AssetReader, guid: Guid): Uint8Array;
