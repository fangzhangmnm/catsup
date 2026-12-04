import { DirectoryClient, type AssetSource, type ContainerTenant, type FileSource, type Json, type PackageFormat, type PackageRead, type Problem, type Snapshot, type ZipCodec } from "../catsup-file/index.ts";
import type { Carried, CarriedEntry, Notice } from "../backward-compatibility/index.ts";
import { type AssetReader, type RuleProblem } from "../document-model/asset-workpiece/index.ts";
import { type WorkpieceBlob } from "../document-model/undo/index.ts";
import { type Document, type DocumentOptions, type LoadedAsset } from "../document-model/document/index.ts";
export { DirectoryClient };
export type { CarriedEntry, ContainerTenant, FileSource, Json, Notice, Problem, Snapshot, ZipCodec };
/** 一份要写的（Snapshot）→ 一个包的字节（zip）。上岸表第 132 件：家要的是字节。 */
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
    /** 容器除了三维内核之外还转租给谁（工作台、注册的目录……）：占哪个目录、是哪个客户。这里不看里面、不认识是谁。 */
    readonly tenants?: readonly ContainerTenant[];
}
/** 存、导出的时候顺手带上的：容器转租出去的别的客户的值（是谁 → 值，可以是还没到的）。没给的客户 = 不写。 */
export type TenantValues = Readonly<Record<string, unknown>>;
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
    /** 整份不开：起头的那一格（是谁、在哪、为什么；oldContract = 清单里是以前那个整数的契约号）。开得了 = null。 */
    readonly refused: PackageRead["refused"];
    /** 容器转租出去的别的客户读出来的值：是谁 → 值（文件里没有、封着的不在里面）。里面是什么这里不看。 */
    readonly tenants: ReadonlyMap<string, unknown>;
    /** 带着的东西的单子（封着的、不认识的；是什么、多大）。不挡打开、不用人选；存的时候原样写回。 */
    readonly carried: readonly CarriedEntry[];
    /** 要对人说一句的事（文件比程序新、有封着带走的）。 */
    readonly notices: readonly Notice[];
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
    /** 这个文件里用（newDocumentFile / inspectPackage 造）；测试也直接造。 */
    constructor(document: D, manifest: {
        readonly conventions: Json;
        readonly writtenBy: string;
    }, format?: PackageFormat, opened?: {
        readonly dropped?: readonly string[];
        readonly carried?: Carried;
        readonly rows?: ReadonlyMap<string, ReadonlyMap<string, string>>;
    });
    get conventions(): Json;
    get writtenBy(): string;
    /** 改过没有 = 检查点说改过，或者打开时丢过东西还没存。 */
    get dirty(): boolean;
    get pending(): Snapshot | null;
    differences(): readonly Difference[];
    /** 钉一份要写的（整个包）。tenants = 容器转租出去的别的客户的值（是谁 → 值），顺手带上；没给的客户 = 不写。带着的东西原样写回。
     *  一步开着、上一份还没回话 = 抛；有一样写不出来 = 抛 CannotWriteError；抛了 = 什么都没钉。 */
    freeze(opts?: {
        readonly writtenBy?: string;
        readonly tenants?: TenantValues;
    }): Snapshot;
    /** 整份照现在的样子排一份（导出一份副本用）：不钉、不动检查点、不影响改没改过。一步开着 = 读到的是那一步当中的样子，叫的人先看 gestureOpen。 */
    copy(opts?: {
        readonly writtenBy?: string;
        readonly tenants?: TenantValues;
    }): Snapshot;
    /** 回话：写成了。检查点挪到钉的那一刻；打开时丢过的那几样从此不算。 */
    confirm(snapshot: Snapshot): void;
    /** 回话：没写成。什么都不动。 */
    discard(snapshot: Snapshot): void;
}
