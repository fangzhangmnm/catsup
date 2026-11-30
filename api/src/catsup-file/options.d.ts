import { AssetWorkpiece, type AssetDoc, type AssetWorkpieceOptions, type Guid } from "../document-model/asset-workpiece/index.ts";
import { type ColumnInit, type Json, type WorkpieceBlob } from "../document-model/undo/index.ts";
export interface FileOptions extends Omit<AssetWorkpieceOptions, "types"> {
    /** 格式名 → 怎么从字节建回一个 blob。没登记的格式 = new RawBytes(bytes, format)。建出来的 blob 的 format 不等于这个格式名 = 抛。 */
    readonly blobs?: Readonly<Record<string, (bytes: Uint8Array) => WorkpieceBlob>>;
}
export declare const folderOf: (type: string, guid: Guid) => string;
/** 读进来的一样东西（进门那一遍读出来的，打开时放进工件）。 */
export interface ReadAsset {
    readonly folder: string;
    readonly guid: Guid;
    readonly type: string;
    readonly doc: AssetDoc;
    readonly domains: ReadonlyMap<string, {
        readonly rows: number;
        readonly columns: readonly ColumnInit[];
    }>;
    readonly notes: Readonly<Record<string, string>> | null;
    readonly content: {
        readonly format: string;
        readonly bytes: Uint8Array;
    } | null;
}
export interface Manifest {
    readonly conventions: Json;
    readonly writtenBy: string;
}
/** 文件库自己的工件：类型 = 九行的名字（哪种能带什么，钉的时候文件库自己查；第八刀第 4 节），行号的规矩是工件自带的。opts 不对 = 抛（AssetWorkpiece 的构造查）。 */
export declare function makeWorkpiece(opts: FileOptions): AssetWorkpiece;
/** 内容文件的字节 → blob（照工厂；没登记 = RawBytes）。格式名对不上 = 抛。 */
export declare function makeBlob(opts: FileOptions, format: string, bytes: Uint8Array): WorkpieceBlob;
/** 照读进来的东西放进一份工件（这里不查规矩）。trial = 进门时试的那一份：内容文件一律放 RawBytes（不叫工厂，免得建一个用完就扔的画）。 */
export declare function loadAll(aw: AssetWorkpiece, assets: Iterable<ReadAsset>, opts: FileOptions, trial?: boolean): void;
