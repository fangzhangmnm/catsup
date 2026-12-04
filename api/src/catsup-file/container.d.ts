import { Client, type AnyClient, type Parts, type ReadParts, type Version, type Written } from "../backward-compatibility/index.ts";
/** 包里的文件：路径 → 字节。客户拿到的是自己那个目录下面的（路径相对那个目录）。 */
export type Files = ReadonlyMap<string, Uint8Array>;
/** 容器转租出去的一个客户：占哪个目录（以 "/" 结尾）、是谁。它的 Raw = 那个目录下面的文件（Files）。 */
export interface ContainerTenant {
    readonly place: string;
    readonly client: AnyClient;
}
export declare const MANIFEST = "manifest.json";
/** 文件里写着的容器的号。没有清单、读不成三个数（以前的整数契约号也是）= null。 */
export declare function numberOf(raw: Files): Version | null;
/** 清单里有没有以前那个整数的契约号（只用来把「为什么不开」说清楚）。 */
export declare function oldContractOf(raw: Files): number | null;
/** 把容器这份内容最低需要的号写进清单（join 出来的那一份上）。 */
export declare function stamp(raw: Files, needs: Version): Map<string, Uint8Array>;
/** 读出来 / 要写的：是谁 → 这个客户的值。 */
export type ContainerValue = ReadonlyMap<string, unknown>;
export declare class ContainerClient extends Client<Files, ContainerValue> {
    #private;
    readonly who: "catsup-container";
    readonly version: Version;
    readonly tenants: readonly AnyClient[];
    readonly cannotDoWithout: readonly string[];
    /** essential = 离不了谁（是谁的名字）：它封着、文件里没有它 = 整份不开。 */
    constructor(tenants: readonly ContainerTenant[], essential: readonly string[]);
    part(raw: Files): Parts;
    join(pieces: Parts): Files;
    read(pieces: ReadParts): ContainerValue;
    write(value: ContainerValue): Written;
}
/** 一个目录原样交给它的主人的客户（注册的目录）：值 = 那个目录下面的文件，里面是什么文件库不看；是谁、号由注册的人交。 */
export declare class DirectoryClient extends Client<Files, Files> {
    readonly who: string;
    readonly version: Version;
    readonly fields: string[];
    constructor(who: string, version: Version);
    part(raw: Files): Parts;
    join(pieces: Parts): Files;
    read(pieces: ReadParts): Files;
    write(value: Files): Written;
}
