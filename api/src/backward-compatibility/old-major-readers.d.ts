import type { Version } from "./version.ts";
/** 把一个客户某个旧 major 的内容，直接转成现在这个 major 的样子（不经过中间的 major）。 */
export interface OldMajorReader {
    /** 哪个客户。 */
    readonly who: string;
    /** 读哪个旧 major。 */
    readonly fromMajor: number;
    /** 旧的内容 → 现在这个 major 的内容，和它最低需要的号。旧的内容不许改动。 */
    convert(raw: unknown): {
        readonly raw: unknown;
        readonly version: Version;
    };
}
export declare const OLD_MAJOR_READERS: readonly OldMajorReader[];
