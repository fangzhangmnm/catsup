import type { Version } from "./version.ts";
/** 把一个客户某个旧 major 的内容，直接转成现在这个 major 的样子（不经过中间的 major）。 */
export interface OldMajorReader {
    /** 哪个客户。 */
    readonly who: string;
    /** 读哪个旧 major。 */
    readonly fromMajor: number;
    /** 给人看的说明，写在弹框里：这一条转换改文件里的什么、不改什么。一段中文，由登记的人写；号不用写（弹框自己写从哪一版到哪一版）。 */
    readonly said: string;
    /** 旧的内容 → 现在这个 major 的内容，和它最低需要的号。旧的内容不许改动。旧的内容读不懂 = 抛 Unreadable（这一格算坏了，和别的读不懂的一样办）。 */
    convert(raw: unknown): {
        readonly raw: unknown;
        readonly version: Version;
    };
}
export declare const OLD_MAJOR_READERS: readonly OldMajorReader[];
