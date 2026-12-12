export type OnScreenModifier = "shift" | "ctrl" | "alt";
export interface HeldModifiers {
    readonly shift: boolean;
    readonly ctrl: boolean;
    readonly alt: boolean;
}
/** 一颗修饰键在键盘事件里的名字（KeyboardEvent.key / code 的写法）。 */
export declare const MODIFIER_KEY: Readonly<Record<OnScreenModifier, {
    readonly key: string;
    readonly code: string;
}>>;
/** 点一下就算的钮（不是按住）。menu = 「…」，交成右键音位。 */
export type OnScreenTap = "menu";
export declare class OnScreenKeys {
    private readonly count;
    private readonly listeners;
    /** 一处按下了这颗键（钮锁住）。 */
    press(key: OnScreenModifier): void;
    /** 一处松开了这颗键。没按着的松开不算。 */
    release(key: OnScreenModifier): void;
    /** 全部松开（页面到后台、失焦：按着的状态不能卡住）。 */
    releaseAll(): void;
    /** 这一刻按着哪几颗。 */
    held(): HeldModifiers;
    /** 一颗键从松开变按着、从按着变松开时叫（输入模块的接线听它，交出一下键）。交回拆掉。 */
    listen(fn: (key: OnScreenModifier, down: boolean) => void): () => void;
    /** 点了一下这颗钮（「…」）。 */
    tap(key: OnScreenTap): void;
    /** 点一下的钮被点时叫（输入模块的接线听它，交出那个音位）。交回拆掉。 */
    listenTap(fn: (key: OnScreenTap) => void): () => void;
    private readonly tapListeners;
    private emit;
}
