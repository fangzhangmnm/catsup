import type { Home } from "./home.ts";
/** none = 这把锁不管（还没有家）；locked = 锁着；unlocked = 这一次打开解着。 */
export type LockState = "none" | "locked" | "unlocked";
/** 锁着时改模型被拒，给人的那一句（提示行上说的、元婴的门交回的原因都是它）。 */
export declare const EDIT_LOCKED_SAY = "\u9501\u7740\uFF0C\u53EA\u80FD\u770B\uFF1A\u70B9\u300C\u63A5\u7740\u6539\u300D\u4E4B\u540E\u624D\u80FD\u6539";
export interface EditLock {
    state(): LockState;
    /** 「接着改」：解开现在开着的这个硬盘上的文件。只许在人的手势里叫。开着的不是硬盘上的文件、已经解着 = false。 */
    unlock(): boolean;
    /** 这个句柄算解着：新文档刚存成的文件（人自己那一下保存建出来的）。不是解锁的口：只许家的安家那一处叫，而且要在把家换成它之前、同一个同步段里叫。 */
    keepUnlocked(handle: object): void;
    /** 「锁上（先不改了）」。叫之前叫的人已经把改动存回去了。 */
    lock(): void;
    /** 换了一份文档：上一份的解锁到此为止。 */
    reset(): void;
}
export declare function createEditLock(d: {
    home(): Home;
}): EditLock;
