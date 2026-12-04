import type { Version } from "./version.ts";
export type Judgement = 
/** 读。不说话。 */
{
    readonly kind: "read";
}
/** 读看得懂的，看不懂的字段带着。提示一句。 */
 | {
    readonly kind: "read-with-notice";
}
/** 走「读旧 major」的代码：弹框，同意了才转。 */
 | {
    readonly kind: "read-old-major";
}
/** 拒读，原样带着，一个字节不动。提示一句。 */
 | {
    readonly kind: "not-read";
    readonly why: "older-major" | "newer-major";
}
/** 整份不开。 */
 | {
    readonly kind: "cannot-open";
    readonly why: "older-major" | "newer-major";
};
/** 判断时要知道的、这个客户自己声明的三件事。 */
export interface JudgedClient {
    /** 离不了的：从它一路到最外面的客户，每一层都声明了离不了下一层（容器、内核）。它拒读 = 整份不开。 */
    readonly essential: boolean;
    /** 客户声明的「老的 major 可以直接读」：是哪几个 major。 */
    readonly oldMajorsReadDirectly: readonly number[];
    /** 这个客户有「读旧 major」的代码的那几个 major。 */
    readonly oldMajorsWithReader: readonly number[];
}
export declare function judge(file: Version, program: Version, client: JudgedClient): Judgement;
/** 写的时候：客户交的「这份内容最低需要的号」不许比客户现在的号新，major 要一样。不对 = 程序写错了。 */
export declare function needsIsWritable(needs: Version, program: Version): boolean;
