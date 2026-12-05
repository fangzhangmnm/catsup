import { Client, type AnyClient, type Lease, type NotReadWhy, type Parts, type ReadParts, type TenantNames, type Version, type Written } from "../backward-compatibility/index.ts";
import { type ReadGeometry } from "./format.ts";
import type { Files } from "./container.ts";
import type { Json } from "./shapes.ts";
/** 叫的人递进来的：什么样的名字算 GUID；每个有定义的 property、每种登记过的几何类型现在的号（文件库不认识这些名字）。 */
export interface KernelFormat {
    isGuid(s: string): boolean;
    readonly properties: Readonly<Record<string, Version>>;
    readonly geometryTypes: Readonly<Record<string, Version>>;
    /** 说「这样东西的几何是哪一种」的那个 property：名字（得是有定义的），和从它的值里读出几何类型的名字的读法（没说 = null）。
     *  不给 = 没有哪份几何跟着登记过的几何类型（都照 unknown-type 读写）。 */
    readonly geometryTypeProperty?: {
        readonly name: string;
        nameIn(value: Json): string | null;
    };
}
export declare const KERNEL_HEADER = "kernel.json";
export declare const GEOMETRY_FILE = "geometry.safetensors";
/** 文件里的号的键（user 2026-12-04：「内部的号用下划线」）：主 JSON 最上面 = 这样东西的类型的号；一个有定义的 property 的值里 = 这个 property 的号。 */
export declare const VERSION_KEY = "_version";
/** 说几何是哪一种的那个 property 的值里：geometry.safetensors 跟着的那种几何类型的号。 */
export declare const GEOMETRY_VERSION_KEY = "_geometry_version";
/** 几何的值：读出来 = 表（parsed）；写的时候交的 = 钉的那一刻已经排好的字节（bytes）。 */
export type GeometryValue = {
    readonly parsed: ReadGeometry;
} | {
    readonly bytes: Uint8Array;
};
/** 版本不对拒读的一个 property：名字、原样的值（连同里面的号）、为什么没读。 */
export interface NotReadProperty {
    readonly name: string;
    readonly value: Json;
    readonly why: NotReadWhy;
}
/** 一样东西读出来 / 要写的样子。 */
export interface AssetValue {
    readonly etag: string | null;
    readonly timestamp: string | null;
    /** property，照文件里（内存里）的先后；每个值是一个字典。有定义的不带号（号只在文件里）；没有定义的原样。拒读的不在里面。 */
    readonly properties: readonly (readonly [string, Json])[];
    /** 版本不对拒读的 property：原样交出去，存的时候原样递回来。 */
    readonly notRead: readonly NotReadProperty[];
    /** 几何。没有 geometry.safetensors = null。 */
    readonly geometry: GeometryValue | null;
    /** 写的时候：这份几何跟着哪种几何类型（登记过的名字，或者 unknown-type）。读出来的不看这一格。 */
    readonly geometryType?: string;
    readonly content: {
        readonly format: string;
        readonly bytes: Uint8Array;
    } | null;
}
/** 内核里的一样东西。 */
export interface KernelAsset extends AssetValue {
    readonly type: string;
    readonly guid: string;
}
/** 整样拒读的一样东西：类型的名字（可以是这个程序不认识的）、GUID、它那个文件夹里的文件（原样）、为什么没读。 */
export interface NotReadAsset {
    readonly type: string;
    readonly guid: string;
    readonly files: Files;
    readonly why: NotReadWhy;
    readonly detail?: string;
}
export interface KernelValue {
    readonly conventions: Json;
    readonly writtenBy: string;
    readonly assets: readonly KernelAsset[];
    /** 整样拒读的东西：原样交出去（由叫的人放进元婴，占着它的 GUID），存的时候原样递回来。 */
    readonly notRead: readonly NotReadAsset[];
}
export declare class KernelClient extends Client<Files, KernelValue> {
    #private;
    readonly who: "catsup-kernel";
    readonly version: Version;
    readonly fields: string[];
    readonly tenants: readonly AnyClient[];
    constructor(format: KernelFormat);
    numberOf(raw: Files): Version | null;
    /** 整样没读的东西（一个 <类型>/<GUID>/ 文件夹）内核自己拿着，交给叫的人放进元婴；别的路径由读这一份的人带着。 */
    keeps(lease: Lease): boolean;
    part(raw: Files, current: TenantNames): Parts;
    join(pieces: Parts, needs: Version | null): Files;
    read(pieces: ReadParts): KernelValue;
    write(value: KernelValue): Written;
}
