import { type Carried, type CarriedEntry, type Conversion, type Notice, type NotReadWhy, type Version } from "../backward-compatibility/index.ts";
import { ContainerClient, type ContainerTenant, type Files, type Thumbnail } from "./container.ts";
import type { Json, Manifest, ReadAsset } from "./shapes.ts";
import type { FileSource } from "./files.ts";
export interface Problem {
    readonly at: string;
    readonly reason: string;
}
/** 包的样子，读和写用同一份；都由叫的人递进来（文件库不认识 property 的名字、不 import 元婴）：
 *  什么样的名字算 GUID；每个有定义的 property、每种登记过的几何类型现在的号；容器除了三维内核之外还转租给谁。 */
export interface PackageFormat {
    isGuid(s: string): boolean;
    /** property 名 → 它的定义现在的号。不在里面的 property = 没有定义的：没有号，值原样交出去。 */
    readonly properties: Readonly<Record<string, Version>>;
    /** 几何类型 → 现在的号。 */
    readonly geometryTypes: Readonly<Record<string, Version>>;
    /** 说「这样东西的几何是哪一种」的那个 property：名字（得是有定义的），和从它的值里读出几何类型的名字的读法。
     *  几何的号住在这个 property 的值里。不给 = 没有哪份几何跟着登记过的几何类型。 */
    readonly geometryTypeProperty?: {
        readonly name: string;
        nameIn(value: Json): string | null;
    };
    readonly tenants?: readonly ContainerTenant[];
}
/** 照包的样子搭出最外面的客户。 */
export declare function containerOf(format: PackageFormat): ContainerClient;
/** 整样拒读的一样东西（号这个程序不认识、号读不出来、类型不认识）：它的文件夹、GUID、类型的名字、文件夹里的文件（原样）、为什么。 */
export interface NotReadAsset {
    readonly folder: string;
    readonly guid: string;
    readonly type: string;
    readonly files: Files;
    readonly why: NotReadWhy;
    readonly detail?: string;
}
/** 读一个包的结果。 */
export interface PackageRead {
    /** 整份不开：起头的那一格（是谁、在哪、为什么）。开了 = null。 */
    readonly cannotOpen: (Notice & {
        readonly oldContract: number | null;
    }) | null;
    /** 有要转的旧 major、还没有人同意：要转的每一处。不是空的 = 这一次什么都没读，别的各栏都是空的。 */
    readonly needsConsent: readonly Conversion[];
    /** 人同意了、这一次做了的转换（只在内存里做，包不动）。 */
    readonly converted: readonly Conversion[];
    /** 不开的（文件本身的）。at 是包里的路径。整份不开、等人同意时也有一条（英文的原因）。 */
    readonly blocking: readonly Problem[];
    /** 内核的头读出来的；整份不开 = null。 */
    readonly manifest: Manifest | null;
    /** 读得懂的东西（GUID 不重的）。放不放得进文档、过不过规矩，这里不知道。 */
    readonly assets: readonly ReadAsset[];
    /** 整样拒读的东西（GUID 不重的）：由叫的人放进文档（它占着它的 GUID），存的时候原样递回来。 */
    readonly notReadAssets: readonly NotReadAsset[];
    /** 坏了的（号对得上、内容读不懂）：at 是包里的路径（一个文件夹以 "/" 结尾，或者一个文件），reason 是哪里读不懂。没读、没带着。 */
    readonly damaged: readonly Problem[];
    /** 容器转租出去的别的客户读出来的值：是谁 → 值（文件里没有、没读的不在里面）。里面是什么文件库不看。 */
    readonly tenants: ReadonlyMap<string, unknown>;
    /** 包里的缩略图（上岸表第 140 件）；没有、整份不开 = null。是派生的：打开的人不用它，存的时候现拍一张。 */
    readonly thumbnail: Thumbnail | null;
    /** 带着的东西（由读这一份的人拿着的那些）：存的时候原样递回来。 */
    readonly carried: Carried;
    /** 带着的东西的单子（是什么、多大）。 */
    readonly carriedList: readonly CarriedEntry[];
    /** 要对人说一句的事（文件比程序新、有拒读的）。 */
    readonly notices: readonly Notice[];
}
/** consented = 人同意了做「读旧 major」的转换。不给 = 没问过：有要转的就交回单子（needsConsent），不读。 */
export declare function readPackage(source: FileSource, format: PackageFormat, o?: {
    readonly consented?: boolean;
}): Promise<PackageRead>;
