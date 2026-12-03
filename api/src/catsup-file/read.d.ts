import type { Json, Manifest, ReadAsset } from "./shapes.ts";
import type { FileSource } from "./files.ts";
export interface Problem {
    readonly at: string;
    readonly reason: string;
}
/** 读一个包的结果。 */
export interface PackageRead {
    /** 不开的（文件本身的）。at 是包里的路径。 */
    readonly blocking: readonly Problem[];
    /** 丢掉就能开的（文件本身的）。at 是包里的路径：一个文件夹（以 "/" 结尾）或者一个文件。 */
    readonly droppable: readonly Problem[];
    /** manifest 读得懂 = 它；读不懂、没有 = null（blocking 里有一条）。 */
    readonly manifest: Manifest | null;
    /** 读得懂的东西（结构上没毛病、GUID 不重的）。放不放得进文档、过不过规矩，这里不知道。 */
    readonly assets: readonly ReadAsset[];
    /** workbench/<模块>.json：模块名 → 解出来的 JSON。里面是什么文件库不看。 */
    readonly workbench: ReadonlyMap<string, Json>;
    /** 注册的目录：目录 → 它下面的文件（包里的整条路径 → 字节）。单子上的每个目录都有一项（包里没有 = 空的）。里面是什么文件库不看。 */
    readonly registered: ReadonlyMap<string, ReadonlyMap<string, Uint8Array>>;
    /** workpiece/ 外面没读的（不认识的路径、解不成 JSON 的工作台文件）。不是毛病：不挡打开、不用人选；存的时候不写回。 */
    readonly unread: readonly Problem[];
}
/** 读的选项。isGuid：什么样的名字算 GUID——这个判法的主人是元婴，由调的人递进来，文件库不另写一份。 */
export interface ReadOptions {
    isGuid(s: string): boolean;
    /** 注册的目录（以 "/" 结尾；规矩见 types.ts 的 checkRegisteredDirectories）。不给 = 没有。 */
    readonly registered?: readonly string[];
}
export declare function readPackage(source: FileSource, opts: ReadOptions): Promise<PackageRead>;
