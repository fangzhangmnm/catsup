import type { AssetSource, Json, Manifest } from "./shapes.ts";
export interface Snapshot {
    /** true = 整份：包里原来的全不要，只留 files() 这些。false = 只有单子上写的那些。 */
    readonly full: boolean;
    /** 先从原来的包里删掉的：以 "/" 结尾的 = 这个文件夹下的全部；别的 = 这一个文件。照字典序，不重。full 时是空的。 */
    readonly remove: readonly string[];
    /** 再写进去的（路径 → 字节）。可以叫好几次，给同一份。有一样内容交不出字节 = rejected。 */
    files(): Promise<ReadonlyMap<string, Uint8Array>>;
}
/** 写的单子。 */
export interface WritePlan {
    readonly full: boolean;
    /** 要写的东西（GUID；都得在 source 里）。 */
    readonly write: readonly string[];
    /** 先删掉的路径（文件夹以 "/" 结尾）。full 时不看。 */
    readonly remove: readonly string[];
    readonly manifest: Manifest;
    /** 工作台的文件：模块名 → JSON，写成 workbench/<模块>.json。不是整份的单子给了这一栏 = 原来的 workbench/ 整个换成这几个。不给 = 不碰。 */
    readonly workbench?: Readonly<Record<string, Json>>;
    /** 注册的目录：目录 → 它下面的全部文件（包里的整条路径 → 字节；可以是还没到的）。给了一个目录 = 包里原来的这个目录整个换成这些。没给的目录 = 不碰（整份的 = 没有）。
     *  有一条路径不在它的目录下面、字节没交出来 = files() rejected。 */
    readonly registered?: Readonly<Record<string, RegisteredFiles | Promise<RegisteredFiles>>>;
}
export type RegisteredFiles = ReadonlyMap<string, Uint8Array>;
/** 照单子排好一份要写的。JSON、几何当场定；内容当场叫 toBytes（交出来的是这一下的字节）。有一样写不出来 = 抛 CannotWriteError，什么都没排。 */
export declare function snapshot(source: AssetSource, plan: WritePlan): Snapshot;
/** 照 Snapshot 的意思在一张「路径 → 字节」的表上做一遍，交出新的一张（不改 base）。 */
export declare function applySnapshot(base: ReadonlyMap<string, Uint8Array>, snapshot: Snapshot): Promise<Map<string, Uint8Array>>;
