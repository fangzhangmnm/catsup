import { Client, type AnyClient, type Parts, type ReadParts, type Version, type Written } from "../backward-compatibility/index.ts";
import { type ReadGeometry } from "./format.ts";
import type { Files } from "./container.ts";
import type { Json } from "./shapes.ts";
/** 叫的人递进来的：什么样的名字算 GUID；每种 property、每种登记过的几何类型现在的号（文件库不认识这些名字）。 */
export interface KernelFormat {
    isGuid(s: string): boolean;
    readonly properties: Readonly<Record<string, Version>>;
    readonly geometryTypes: Readonly<Record<string, Version>>;
}
export declare const KERNEL_HEADER = "kernel.json";
export declare const GEOMETRY_FILE = "geometry.safetensors";
/** 几何的值：读出来 = 表（parsed）；写的时候交的 = 钉的那一刻已经排好的字节（bytes）。 */
export type GeometryValue = {
    readonly parsed: ReadGeometry;
} | {
    readonly bytes: Uint8Array;
};
/** 一样东西读出来 / 要写的样子。 */
export interface AssetValue {
    readonly etag: string | null;
    readonly timestamp: string | null;
    /** property，照文件里（内存里）的先后。封着的不在里面。 */
    readonly properties: readonly (readonly [string, Json])[];
    /** 名单上没有的 property 在小表里的那一行（原样的字符串）。没有那一行的不在里面。 */
    readonly rows: ReadonlyMap<string, string>;
    /** 几何。没有 geometry.safetensors = null。 */
    readonly geometry: GeometryValue | null;
    /** 写的时候：这份几何跟着哪种几何类型的那一行。读出来的不看这一格。 */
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
export interface KernelValue {
    readonly conventions: Json;
    readonly writtenBy: string;
    readonly assets: readonly KernelAsset[];
}
export declare class KernelClient extends Client<Files, KernelValue> {
    #private;
    readonly who: "catsup-kernel";
    readonly version: Version;
    readonly fields: string[];
    readonly tenants: readonly AnyClient[];
    constructor(format: KernelFormat);
    part(raw: Files): Parts;
    join(pieces: Parts): Files;
    read(pieces: ReadParts): KernelValue;
    write(value: KernelValue): Written;
}
