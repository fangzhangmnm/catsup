import { type PinnedPageSide } from "./pinned-page-placement.ts";
export interface ScreenPin {
    readonly x: number;
    readonly y: number;
    readonly r: number;
}
export declare abstract class PinnedPage {
    private readonly frame;
    /** 页的元素（position: fixed；子类往里装东西）。 */
    protected readonly el: HTMLDivElement;
    private pin;
    private readonly ro;
    private readonly onResize;
    /** frame = 钉子的坐标是相对谁的（画布）；页可以待的那一块 = 整个窗口。 */
    constructor(frame: HTMLElement, className: string);
    /** 先试贴在哪一边、再试哪一边。 */
    protected abstract prefer: readonly PinnedPageSide[];
    /** 钉子出了视口：不出，还是贴在视口边上。 */
    protected abstract readonly offscreen: "hide" | "clamp";
    /** 页和钉子的圆之间留多少（CSS 像素）。 */
    protected readonly gap: number;
    /** 页和窗口的边之间留多少（CSS 像素）。 */
    protected readonly margin: number;
    /** 钉子此刻在屏幕上的样子（frame 本地的 CSS 像素）；null = 这一刻不出。 */
    setPin(pin: ScreenPin | null): void;
    /** 页的元素在不在这一下事件的路上（子类判「按在外面」用）。 */
    contains(path: readonly EventTarget[]): boolean;
    private place;
    dispose(): void;
}
/** 小页上的一个钮。 */
export interface ActionPageItem {
    readonly id: string;
    readonly label: string;
    readonly icon?: string;
    readonly hint?: string;
    readonly disabled?: string;
}
/** 几个钮的小页：一排图标钮，点一个 = onPick(那一个的 id)。贴在钉子中心的右上方、紧挨着（user 2026-12-02「delete是不是放在中心右上会舒服一点」：贴在包围球外面离选的东西太远，
 *  手要跑一大段；所以不看球的半径，只看中心），放不下再换边；钉子出了视口就不出。 */
export declare class ActionPage extends PinnedPage {
    private readonly onPick;
    protected prefer: readonly PinnedPageSide[];
    protected readonly gap = 14;
    /** 先试贴在哪一边（右上 / 右下）；别的三边照旧是放不下时的后手。 */
    setSide(side: "right-above" | "right-below"): void;
    setPin(pin: ScreenPin | null): void;
    protected readonly offscreen: "hide";
    private shown;
    constructor(frame: HTMLElement, onPick: (id: string) => void);
    /** 换成这几个钮（和上次一样 = 不重画）。 */
    setItems(items: readonly ActionPageItem[]): void;
}
