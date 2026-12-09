import type { StoreUI } from "./library-store.ts";
/** 冲突面和 app 之间的几根线（由 src/app/library.ts 接）。 */
export declare const conflictGate: {
    /** 现在这一下存是自动保存。 */
    implicit: boolean;
    /** 自动保存撞上了云端的新版本，没弹面：app 说一句、给一颗「处理…」。 */
    onDeferred: ((name: string) => void) | null;
    /** 面弹出来了：人在看着，闸门的硬超时别打断。 */
    onFace: (() => void) | null;
    /** 闸门这一轮的逃生信号（罩子上的「先离线用」）；不在闸门里 = null。 */
    escapeProbe: (() => Promise<void> | null) | null;
};
export declare const storeUI: StoreUI;
