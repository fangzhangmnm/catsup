import { type Carried, type Skipped } from "../backward-compatibility/index.ts";
import type { AssetSource, Manifest } from "./shapes.ts";
import { type PackageFormat } from "./read.ts";
import type { Thumbnail } from "./container.ts";
export interface Snapshot {
    /** 整个包的文件（路径 → 字节；先后 = 写进 zip 的先后，由容器定：清单、别的照路径、缩略图最后）。可以叫好几次，给同一份。有一样内容、一个客户的值交不出来 = rejected。 */
    files(): Promise<ReadonlyMap<string, Uint8Array>>;
    /** files() 交出来之后：让给带着的东西、没写进文件的每一格（拒读的一个字节不动）。之前 = 空的。 */
    skipped(): readonly Skipped[];
}
/** 写的单子。 */
export interface WritePlan {
    /** 要写的东西（GUID；都得在 source 里）= 这个包里的全部东西。 */
    readonly write: readonly string[];
    readonly manifest: Manifest;
    /** 容器转租出去的别的客户的值：是谁 → 值（可以是还没到的）。没给的客户 = 不写（它那一格带着东西的照旧放回去）。 */
    readonly tenants?: Readonly<Record<string, unknown>>;
    /** 带着的东西（读的时候交出来的那一份）。新建的不用给。 */
    readonly carried?: Carried;
    /** 包里的缩略图（上岸表第 140 件；可以是还没到的）。不给、null = 这个包里没有缩略图。 */
    readonly thumbnail?: Thumbnail | null | Promise<Thumbnail | null>;
}
/** 照单子排好一份要写的。property、几何当场定；内容当场叫 toBytes（交出来的是这一下的字节）。有一样写不出来 = 抛 CannotWriteError，什么都没排。 */
export declare function snapshot(source: AssetSource, format: PackageFormat, plan: WritePlan): Snapshot;
