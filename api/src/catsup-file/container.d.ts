import { Client, type AnyClient, type Parts, type ReadParts, type TenantNames, type Version, type Written } from "../backward-compatibility/index.ts";
/** 包里的文件：路径 → 字节。客户拿到的是自己那个目录下面的（路径相对那个目录）。 */
export type Files = ReadonlyMap<string, Uint8Array>;
/** 容器转租出去的一个客户：占哪个目录（以 "/" 结尾）、是谁。它的 Raw = 那个目录下面的文件（Files）。 */
export interface ContainerTenant {
    readonly place: string;
    readonly client: AnyClient;
}
export declare const MANIFEST = "manifest.json";
/** 清单里有没有以前那个整数的契约号（只用来把「为什么不开」说清楚）。 */
export declare function oldContractOf(raw: Files): number | null;
/** 只读包里的缩略图（图库的卡片用；上岸表第 140 件后一半，2026-12-09 Claude Opus 5.5）：读清单、取清单写的那一个文件，别的不解开。
 *  清单读不出来、没写缩略图、写的不是根上一张 .jpg / .png、那个文件不在 = null（和打开时宽的读法一样；缩略图是派生的，不说为什么）。 */
export declare function readThumbnail(source: {
    paths(): Iterable<string>;
    read(path: string): Promise<Uint8Array>;
}): Promise<Thumbnail | null>;
/** 包里的缩略图：图的种类 + 字节。 */
export interface Thumbnail {
    readonly type: ThumbnailType;
    readonly bytes: Uint8Array;
}
export type ThumbnailType = "image/jpeg" | "image/png";
/** 读出来 / 要写的：每个租客（是谁 → 它的值）、缩略图（没有 = null）。 */
export interface ContainerValue {
    readonly tenants: ReadonlyMap<string, unknown>;
    readonly thumbnail: Thumbnail | null;
}
export declare class ContainerClient extends Client<Files, ContainerValue> {
    #private;
    readonly who: "catsup-container";
    readonly version: Version;
    readonly fields: string[];
    readonly tenants: readonly AnyClient[];
    readonly cannotDoWithout: readonly string[];
    /** essential = 离不了谁（是谁的名字）：它拒读、它坏了、文件里没有它 = 整份不开。 */
    constructor(tenants: readonly ContainerTenant[], essential: readonly string[]);
    numberOf(raw: Files): Version | null;
    part(raw: Files, current: TenantNames): Parts;
    join(pieces: Parts, needs: Version | null): Files;
    read(pieces: ReadParts): ContainerValue;
    write(value: ContainerValue): Written;
}
/** 一个目录原样交给它的主人的客户（注册的目录）：值 = 那个目录下面的文件。没有号的概念：格式和号由它的主人自己管，
 *  文件库不看里面、不编号；读不读得了由主人拿到文件之后自己说。 */
export declare class DirectoryClient extends Client<Files, Files> {
    readonly who: string;
    readonly version: null;
    readonly fields: string[];
    constructor(who: string);
    part(raw: Files): Parts;
    join(pieces: Parts): Files;
    read(pieces: ReadParts): Files;
    write(value: Files): Written;
}
