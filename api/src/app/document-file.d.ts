import { type AssetSource, type FileSource, type Json, type Problem, type Snapshot, type ZipCodec } from "../catsup-file/index.ts";
import { type AssetReader, type RuleProblem } from "../document-model/asset-workpiece/index.ts";
import { type WorkpieceBlob } from "../document-model/undo/index.ts";
import { type Document, type DocumentOptions, type LoadedAsset } from "../document-model/document/index.ts";
export type { FileSource, Json, Problem, Snapshot, ZipCodec };
/** 一份要写的（Snapshot，整份的）→ 一个包的字节（zip）。上岸表第 132 件：家要的是字节。不是整份的 = 抛（硬盘上的文件每次都整份写）。 */
export declare function packageBytes(snap: Snapshot, codec: ZipCodec): Promise<Uint8Array>;
/** 一个包的字节（zip）→ 包里的文件。不是 zip = rejected。 */
export declare function packageSource(bytes: Uint8Array, codec: ZipCodec): Promise<FileSource>;
/** 这个模块向「文档」要的三样：读法、检查点、问规矩。Document 满足它。 */
export interface FileSide {
    readonly reader: AssetReader;
    readonly checkpoint: Document["checkpoint"];
    checkRules(): readonly RuleProblem[];
}
/** 照一批读好的内容建一份（空的 = 新的）。有一样放不进去 = 抛 DocumentLoadError。 */
export type Build<D extends FileSide> = (contents: readonly LoadedAsset[]) => D;
/** 格式名 → 怎么从字节建回一个 blob。没登记的格式 = new RawBytes(bytes, format)。建出来的 blob 的 format 不等于这个格式名 = 抛。 */
export type BlobFactories = Readonly<Record<string, (bytes: Uint8Array) => WorkpieceBlob>>;
export interface DocumentFileOptions<D extends FileSide> {
    readonly build: Build<D>;
    readonly blobs?: BlobFactories;
    /** 注册的目录（契约 20；以 "/" 结尾）：打开时这些目录下的文件原样挂在门上（door.registered）。这里不看里面、不认识是谁注册的。 */
    readonly registered?: readonly string[];
}
/** 注册的目录的文件：包里的整条路径 → 字节。 */
export type RegisteredFiles = ReadonlyMap<string, Uint8Array>;
/** 存、导出的时候顺手带上的：工作台的文件、注册的目录的文件（可以是还没到的）。 */
export interface Carried {
    readonly workbench?: Readonly<Record<string, Json>>;
    readonly registered?: Readonly<Record<string, RegisteredFiles | Promise<RegisteredFiles>>>;
}
/** 产品用的 build：照选项建 Document。建之前把两张表对一遍：元婴的类型名单里的每一种，文件库都得知道在包里怎么放，
 *  而且两边说的「能不能带表」「能不能带内容」一样（上岸表第 117 件：元婴收得下的，文件库都存得出去）。对不上 = 当场抛。 */
export declare function documentBuild(opts: DocumentOptions): Build<Document>;
export declare class OpenRefusedError extends Error {
    readonly problems: readonly Problem[];
    constructor(problems: readonly Problem[]);
}
/** 一处和上次存的不一样：at = 包里的路径；dropped = 打开时丢掉的（guid 是 null）。 */
export interface Difference {
    readonly at: string;
    readonly guid: string | null;
    readonly how: "added" | "changed" | "removed" | "dropped";
}
/** 进门检查的结果。读只读这一遍。 */
export interface PackageDoor<D extends FileSide> {
    /** 不开的。 */
    readonly blocking: readonly Problem[];
    /** 丢掉就能开的。at 是包里的路径：一个文件夹（以 "/" 结尾）或者一个文件。 */
    readonly droppable: readonly Problem[];
    /** workbench/<模块>.json 解出来的 JSON（模块名 → JSON）。里面是什么这里不看，交给工作台。 */
    readonly workbench: ReadonlyMap<string, Json>;
    /** 注册的目录：目录 → 它下面的文件。单子上的每个目录都有一项（包里没有 = 空的）。 */
    readonly registered: ReadonlyMap<string, RegisteredFiles>;
    /** workpiece/ 外面没读的。不挡打开、不用人选；存的时候不写回。 */
    readonly unread: readonly Problem[];
    /** 打开。还有 blocking、或者 droppable 里有没写进 drop 的 = 抛 OpenRefusedError，什么都没打开。一个门只能成功打开一次。 */
    open(drop?: readonly string[]): DocumentFile<D>;
}
/** 文档的读法 → 文件库写的时候要的读法。 */
export declare function sourceOf(r: AssetReader): AssetSource;
/** 新建一份空的。conventions、writtenBy 都要给（这里不替人定默认）。 */
export declare function newDocumentFile<D extends FileSide>(opts: DocumentFileOptions<D>, manifest: {
    readonly conventions: Json;
    readonly writtenBy: string;
}): DocumentFile<D>;
/** 进门检查：读一个包，交回不开的、丢掉就能开的、和打开的口。读盘本身失败 = rejected。 */
export declare function inspectPackage<D extends FileSide>(source: FileSource, opts: DocumentFileOptions<D>): Promise<PackageDoor<D>>;
/** 一份开着的文档和它那个包的关系：约定、谁写的、改没改过、钉一份要写的、写成之后回话。 */
export declare class DocumentFile<D extends FileSide> {
    #private;
    readonly document: D;
    /** 这个文件里用（newDocumentFile / inspectPackage 造）。 */
    constructor(document: D, manifest: {
        readonly conventions: Json;
        readonly writtenBy: string;
    }, dropped: readonly string[], unread: readonly string[]);
    get conventions(): Json;
    get writtenBy(): string;
    /** 改过没有 = 检查点说改过，或者打开时丢过东西还没存。 */
    get dirty(): boolean;
    get pending(): Snapshot | null;
    differences(): readonly Difference[];
    /** 钉一份要写的。full = 整份；不给 = 只有和上次存的不一样的（加上只动过不算改过的地方的，顺手带上）。
     *  workbench = 工作台的文件（模块名 → JSON），顺手带上；不给 = 包里的 workbench/ 不碰（整份的 = 没有）。
     *  registered = 注册的目录的文件（目录 → 文件），顺手带上；没给的目录 = 不碰（整份的 = 没有）。
     *  一步开着、上一份还没回话 = 抛；有一样写不出来 = 抛 CannotWriteError；抛了 = 什么都没钉。 */
    freeze(opts?: {
        readonly full?: boolean;
        readonly writtenBy?: string;
    } & Carried): Snapshot;
    /** 整份照现在的样子排一份（导出一份副本用）：不钉、不动检查点、不影响改没改过。一步开着 = 读到的是那一步当中的样子，叫的人先看 gestureOpen。 */
    copy(opts?: {
        readonly writtenBy?: string;
    } & Carried): Snapshot;
    /** 回话：写成了。检查点挪到钉的那一刻；打开时丢过的那几样从此不算。 */
    confirm(snapshot: Snapshot): void;
    /** 回话：没写成。什么都不动。 */
    discard(snapshot: Snapshot): void;
}
