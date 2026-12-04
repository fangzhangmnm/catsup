import { type Carried, type CarriedEntry, type Notice, type Version } from "../backward-compatibility/index.ts";
import { ContainerClient, type ContainerTenant } from "./container.ts";
import type { Manifest, ReadAsset } from "./shapes.ts";
import type { FileSource } from "./files.ts";
export interface Problem {
    readonly at: string;
    readonly reason: string;
}
/** 包的样子，读和写用同一份；都由叫的人递进来（文件库不认识 property 的名字、不 import 元婴）：
 *  什么样的名字算 GUID；每种 property、每种登记过的几何类型现在的号；容器除了三维内核之外还转租给谁。 */
export interface PackageFormat {
    isGuid(s: string): boolean;
    /** property 名 → 现在的号。不在里面的 property = 不认识的：值照旧交出去，它在小表里的那一行原样带着。 */
    readonly properties: Readonly<Record<string, Version>>;
    /** 几何类型 → 现在的号。 */
    readonly geometryTypes: Readonly<Record<string, Version>>;
    readonly tenants?: readonly ContainerTenant[];
}
/** 照包的样子搭出最外面的客户。 */
export declare function containerOf(format: PackageFormat): ContainerClient;
/** 读一个包的结果。 */
export interface PackageRead {
    /** 整份不开：起头的那一格（是谁、在哪、为什么）。开了 = null。 */
    readonly refused: (Notice & {
        readonly oldContract: number | null;
    }) | null;
    /** 不开的（文件本身的）。at 是包里的路径。整份不开时也有一条（英文的原因）。 */
    readonly blocking: readonly Problem[];
    /** 内核的头读出来的；整份不开 = null。 */
    readonly manifest: Manifest | null;
    /** 读得懂的东西（GUID 不重的）。放不放得进文档、过不过规矩，这里不知道。 */
    readonly assets: readonly ReadAsset[];
    /** 容器转租出去的别的客户读出来的值：是谁 → 值（文件里没有、封着的不在里面）。里面是什么文件库不看。 */
    readonly tenants: ReadonlyMap<string, unknown>;
    /** 带着的东西：存的时候原样递回来。 */
    readonly carried: Carried;
    /** 带着的东西的单子（是什么、多大）。 */
    readonly carriedList: readonly CarriedEntry[];
    /** 要对人说一句的事（文件比程序新、有封着带走的）。 */
    readonly notices: readonly Notice[];
}
export declare function readPackage(source: FileSource, format: PackageFormat): Promise<PackageRead>;
