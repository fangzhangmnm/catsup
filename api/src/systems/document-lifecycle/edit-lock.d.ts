import type { Home } from "./home.ts";
/** none = 这把锁不管（还没有家）；locked = 锁着；unlocked = 这一次打开解着。 */
export type LockState = "none" | "locked" | "unlocked";
export interface EditLock {
    state(): LockState;
    /** 「接着改」：解开现在开着的这个硬盘上的文件。只许在人的手势里叫。开着的不是硬盘上的文件、已经解着 = false。图库里的作品不经这里（同步库的口）。 */
    unlock(): boolean;
    /** 这个句柄算解着：新文档刚存成的文件（人自己那一下保存建出来的）。不是解锁的口：只许家的安家那一处叫，而且要在把家换成它之前、同一个同步段里叫。 */
    keepUnlocked(handle: object): void;
    /** 「锁上（先不改了）」。叫之前叫的人已经把改动存回去了。 */
    lock(): void;
    /** 换了一份文档：上一份的解锁到此为止。 */
    reset(): void;
}
/** 图库里的作品的锁：同步库回答（上岸表第 138 件）。 */
export interface LibraryLockState {
    /** 这个图库的作品默认锁着没有（同步库的 lockByDefault）。没开 = 图库里的作品不归锁管。 */
    byDefault(): boolean;
    /** 这一份此刻有没有活着的解锁（这台设备上、没过期）。 */
    unlocked(identifier: string): boolean;
}
export declare function createEditLock(d: {
    home(): Home; /** 图库里的作品的锁。不给 = 图库里的不归锁管。 */
    readonly library?: LibraryLockState;
}): EditLock;
