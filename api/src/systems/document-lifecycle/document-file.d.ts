import { DirectoryClient, type AssetSource, type ContainerTenant, type FileSource, type Files, type Json, type PackageRead, type Problem, type Snapshot, type Thumbnail, type ZipCodec } from "../../catsup-file/index.ts";
import { type Carried, type CarriedEntry, type Conversion, type Notice } from "../../backward-compatibility/index.ts";
import { type AssetReader, type RuleProblem } from "../../document-model/asset-workpiece/index.ts";
import { type WorkpieceBlob } from "../../document-model/undo/index.ts";
import type { ApiCall } from "../api/index.ts";
import { type Definitions, type Document, type DocumentOptions, type DoorNote, type LoadedAsset } from "../../document-model/document/index.ts";
export { DirectoryClient };
export type { CarriedEntry, Conversion, ContainerTenant, FileSource, Json, Notice, Problem, Snapshot, Thumbnail, ZipCodec };
/** 一份要写的（Snapshot）→ 一个包的字节（zip）。上岸表第 132 件：家要的是字节。 */
export declare function packageBytes(snap: Snapshot, codec: ZipCodec): Promise<Uint8Array>;
/** 一个包（整份，Blob）里的缩略图：只读 zip 的目录、清单和那一张图（图库的卡片用；上岸表第 140 件）。不是 zip、没有缩略图 = null。 */
export declare function packageThumbnailOf(blob: Blob, codec: ZipCodec): Promise<Thumbnail | null>;
/** 一个包的字节（zip）→ 包里的文件。不是 zip = rejected。 */
export declare function packageSource(bytes: Uint8Array, codec: ZipCodec): Promise<FileSource>;
/** 这个模块向「文档」要的四样：读法、各家交的定义的表、检查点、问规矩。Document 满足它。 */
export interface FileSide {
    readonly reader: AssetReader;
    /** 每个有定义的 property、每种登记过的几何类型现在的号（文档的口从各家的登记单收的）。 */
    readonly definitions: Definitions;
    readonly checkpoint: Document["checkpoint"];
    checkRules(): readonly RuleProblem[];
    /** 读好的内容进门时元婴说的事（列的继承规则照默认补上了、列的声明里带着不认识的东西）。不给 = 没有。 */
    readonly doorNotes?: readonly DoorNote[];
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
/** 存、导出时交给 freeze / copy 的：顺手带上的客户的值、包里的缩略图（上岸表第 140 件；不给 = 包里没有缩略图）。 */
export interface WriteExtras {
    readonly writtenBy?: string;
    readonly tenants?: TenantValues;
    readonly thumbnail?: Thumbnail | null;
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
    /** 有要转的旧 major、还没有人同意：要转的每一处。不是空的 = 什么都没读，这扇门打不开（blocking 里也有）；问过人、同意了 = 带着 consented 再叫一次 inspectPackage。 */
    readonly needsConsent: readonly Conversion[];
    /** 人同意了、这一次做了的转换。只在内存里：打开之后不算改过，存的时候照现在的样子写。 */
    readonly converted: readonly Conversion[];
    /** 不开的。 */
    readonly blocking: readonly Problem[];
    /** 丢掉就能开的。at 是包里的路径：一个文件夹（以 "/" 结尾）或者一个文件。 */
    readonly droppable: readonly Problem[];
    /** 整份不开：起头的那一格（是谁、在哪、为什么；oldContract = 清单里是以前那个整数的契约号）。开得了 = null。 */
    readonly cannotOpen: PackageRead["cannotOpen"];
    /** 容器转租出去的别的客户读出来的值：是谁 → 值（文件里没有、没读的不在里面）。里面是什么这里不看。 */
    readonly tenants: ReadonlyMap<string, unknown>;
    /** 带着的东西的单子（版本不对拒读的、不认识的；是什么、多大）。不挡打开、不用人选；存的时候原样写回。
     *  放进文档里的那些（整样拒读的东西、拒读的 property）也在这张单子上。 */
    readonly carried: readonly CarriedEntry[];
    /** 要对人说一句的事（文件比程序新、有版本不对拒读的）。 */
    readonly notices: readonly Notice[];
    /** 列进门时元婴说的事（文件协议收尾，2026-12-04）：没写继承规则的列照默认补上了、继承规则不认识、列的种类不认识、声明里带着不认识的键。
     *  at = 那样东西在包里的文件夹。不挡打开、不用人选；补上的下次存的时候写进文件，带着的原样写回。 */
    readonly columnNotes: readonly (DoorNote & {
        readonly at: string;
    })[];
    /** 作品外面坏了的（号对得上、内容读不懂；工作台的一个模块、一个配置组）：at 是包里的路径。没读、没带着，存的时候换成这一版的。 */
    readonly damagedElsewhere: readonly Problem[];
    /** 打开。还有 blocking、或者 droppable 里有没写进 drop 的 = 抛 OpenRefusedError，什么都没打开。一个门只能成功打开一次。 */
    open(drop?: readonly string[]): DocumentFile<D>;
}
/** 整样拒读的一样东西的那包字节在元婴里的样子：它那个文件夹里的文件，原样。元婴不看里面；只有这个模块放进去、取出来。 */
export declare class NotReadFiles {
    readonly format = "not-read";
    readonly inside: null;
    readonly files: Files;
    constructor(files: Files);
    toBytes(): Promise<Uint8Array>;
    memoryBytes(): number;
    release(): void;
    /** 同一份（永远不变，两边共用也互不影响）。 */
    clone(): NotReadFiles;
}
/** 文档的读法 → 文件库写的时候要的读法。版本不对拒读的东西从元婴里取回来，原样交给文件库。 */
export declare function sourceOf(r: AssetReader): AssetSource;
/** 新建一份空的。conventions、writtenBy 都要给（这里不替人定默认）。 */
export declare function newDocumentFile<D extends FileSide>(opts: DocumentFileOptions<D>, manifest: {
    readonly conventions: Json;
    readonly writtenBy: string;
}): DocumentFile<D>;
/** 进门检查：读一个包，交回不开的、丢掉就能开的、和打开的口。读盘本身失败 = rejected。consented = 人同意了做「读旧 major」的转换（不给 = 没问过，有要转的就交 needsConsent）。 */
export declare function inspectPackage<D extends FileSide>(source: FileSource, opts: DocumentFileOptions<D>, o?: {
    readonly consented?: boolean;
}): Promise<PackageDoor<D>>;
/** 带着的单子上的一行（DocumentFile.carried() 现算的）。 */
export interface CarriedItem {
    /** 这一行的身份（这一份开着的文档里不重）。 */
    readonly id: string;
    /** 在哪：从包的最外面一路进来经过的每一格。 */
    readonly where: readonly string[];
    /** 这一格 / 这个字段 / 这个 property / 这一列的名字。 */
    readonly name: string;
    /** 是哪一种：整样拒读的东西、拒读的 property、不认识的种类的列、列的声明里带着的键、读这一份的人带着的一格（tenant）或者一个字段（field）。 */
    readonly kind: "not-read-asset" | "not-read-property" | "column-type" | "column-keys" | "tenant" | "field";
    /** 为什么没读（列的两种 = null）。 */
    readonly why: CarriedEntry["why"] | null;
    /** column-type = 文件里写的那个种类的词；column-keys = 带着的键的名字。 */
    readonly detail?: string;
    readonly bytes: number;
    /** 人清掉了、还没存（只有 tenant / field 会是 true：别的清了就不在单子上了）。 */
    readonly cleared: boolean;
    /** 怎么清：一串命令 = 跑成一步；"on-save" = clearCarried / restoreCarried；null = 这一版清不了。 */
    readonly clean: readonly ApiCall[] | "on-save" | null;
}
/** 一份开着的文档和它那个包的关系：约定、谁写的、改没改过、钉一份要写的、写成之后回话。 */
export declare class DocumentFile<D extends FileSide> {
    #private;
    readonly document: D;
    /** 这个文件里用（newDocumentFile / inspectPackage 造）；测试也直接造。 */
    constructor(document: D, manifest: {
        readonly conventions: Json;
        readonly writtenBy: string;
    }, tenants?: readonly ContainerTenant[], opened?: {
        readonly dropped?: readonly string[];
        readonly carried?: Carried;
    });
    get conventions(): Json;
    get writtenBy(): string;
    /** 改过没有 = 检查点说改过，或者打开时丢过东西还没存，或者清掉了带着的东西还没存。 */
    get dirty(): boolean;
    get pending(): Snapshot | null;
    differences(): readonly Difference[];
    /** 钉一份要写的（整个包）。tenants = 容器转租出去的别的客户的值（是谁 → 值），顺手带上；没给的客户 = 不写。带着的东西原样写回。
     *  一步开着、上一份还没回话 = 抛；有一样写不出来 = 抛 CannotWriteError；抛了 = 什么都没钉。 */
    freeze(opts?: WriteExtras): Snapshot;
    /** 整份照现在的样子排一份（导出一份副本用）：不钉、不动检查点、不影响改没改过。一步开着 = 读到的是那一步当中的样子，叫的人先看 gestureOpen。 */
    copy(opts?: WriteExtras): Snapshot;
    /** 带着的单子，现算（文件协议收尾工单第 5 刀）：这一刻这份文档里程序没读、原样带着的每一样。先后 = 元婴里的东西照 GUID，再是这里带着的。 */
    carried(): readonly CarriedItem[];
    /** 清掉这里带着的一样（单子上 clean 是 "on-save" 的一行）：从这一刻起存的时候不写回。不是这样的一行、已经清掉了 = 抛。 */
    clearCarried(id: string): void;
    /** 把清掉、还没存成的一样放回去。没清过（或者已经存成了）= 抛。 */
    restoreCarried(id: string): void;
    /** 回话：写成了。检查点挪到钉的那一刻；打开时丢过的那几样从此不算。 */
    confirm(snapshot: Snapshot): void;
    /** 回话：没写成。什么都不动。 */
    discard(snapshot: Snapshot): void;
}
