import { type PopupMenuOpts } from "./popup-menu.ts";
import { type PanelPos } from "./float-host.ts";
/** 第一次开想摆在哪：start / end = 在钮下面、左 / 右对齐；beside = 在它（一整列挂件）的左边、after = 在它的右边，都顶对齐——不盖住它。那里已经有开着的窗 = 挪开（float-host 的 firstSpot）。 */
export type Align = "start" | "end" | "beside" | "after";
export type MenuSpec<Id extends string> = Pick<PopupMenuOpts<Id>, "items" | "onPick" | "tabs" | "tabKey">;
export interface MenuWindowSpec<Id extends string> {
    /** 窗的身份（位置按它记；探针按 data-win 找）。 */
    id: string;
    title: string;
    /** 菜单（每次刷新现取：页签可能跟现状变，比如修复页只在硬表面体里有）。 */
    menu: () => MenuSpec<Id>;
    /** 位置记在哪（CatsUp = 这台设备）。null = 没记过 → 第一次开挨着钮。 */
    store: {
        get(id: string): PanelPos | null;
        set(id: string, pos: PanelPos): void;
    };
    /** 开关的回声（钮的按下态）。 */
    onOpenChange?(open: boolean): void;
}
export interface MenuWindowHandle {
    /** 开（开着 = 置顶）；tab = 直接停在这一页；anchor = 第一次开挨着谁。 */
    open(anchor: HTMLElement, align?: Align, tab?: string): void;
    /** 开着 = 关，关着 = 开。 */
    toggle(anchor: HTMLElement, align?: Align): void;
    close(): void;
    isOpen(): boolean;
    /** 现状可能变了：内容变了才重画。force = 从这扇窗里开出来的下拉自己要求的（下拉开着也重画，摘要跟着变）；不给 = 界面例行刷新（下拉开着就先不动，免得抽掉正在用的下拉）。 */
    refresh(force?: boolean): void;
    readonly el: HTMLElement;
}
/** 一扇带标题栏的浮窗（内容随调用方放：菜单窗 = 下面的 createMenuWindow；步行设置 = 参数区搬进来）。 */
export interface FloatWin {
    readonly el: HTMLElement;
    /** 内容区（标题栏下面，自己滚）。 */
    readonly body: HTMLElement;
    /** 要不要开着（说几遍都一样；窗口系统 ui/float-host.ts ④ 照它拨开关）。anchor = 没摆过的窗露出来时挨着谁摆（之后按记下的位置）。 */
    setWanted(open: boolean, anchor?: HTMLElement, align?: Align): void;
    /** = setWanted(true, …)。 */
    open(anchor: HTMLElement, align?: Align): void;
    /** = setWanted(false)。 */
    close(): void;
    toggle(anchor: HTMLElement, align?: Align): void;
    /** 要开着没有（不是「现在显示着没有」：弹窗开着时被藏起的窗照旧答 true）。 */
    isOpen(): boolean;
    /** 内容变了：重钳回屏。 */
    clamp(): void;
    /** 换标题字（没有页签的窗）。 */
    setTitle(text: string): void;
    /** 换页签（有页签的窗）：几页、现在哪一页。只有一页 = 画成普通标题。样子一样就不动。 */
    setTabs(tabs: readonly FloatTab[], current: string): void;
}
/** 标题栏里的一个页签（只有字，不带图标）。 */
export interface FloatTab {
    readonly id: string;
    readonly label: string;
    readonly hint?: string;
}
/** 标题栏 = 页签（2026-12-10 user：「hierarchy，object，display 的下拉这个范式不大好，还是想要tab」；替掉 10-30 的「标题 = 下拉」）。
 *  10-30 改成下拉是因为「两个大按钮太占地方了」：所以页签只有字、就住在标题栏里，标题栏不变高。
 *  拖窗 = 最左边那一排小点的把手（照参考窗：把手在左上；画法 = 两列三排的点，只换光标、没有悬停底色）和页签后面的空白；页签只管点着换页，按住拖什么都不做
 *  （user 12-10：「拖动标签页拖动这个很反直觉，浏览器里面拖动标签页都是摘出去的」）。
 *  放不下 = 末尾一颗「»」，点开列出没露出来的几页；现在那一页永远露着。不横着滚（在拖窗的那一条上滚和拖是同一个手势）。 */
export interface TitleTabs {
    pick(id: string): void;
}
export declare function createFloatWin(spec: {
    id: string;
    title: string;
    store: MenuWindowSpec<string>["store"];
    /** 这扇窗露出来了 / 藏起来了（开关真的拨了；弹窗开着时被藏起也叫）。 */
    onOpenChange?(open: boolean): void;
    /** 人点了窗上的 ×。给了 = 壳不关窗，由主人定（交回开关这扇窗的动作，下一次同步再说要不要开着）；不给 = 这扇窗自己是主人，× = 不要开着了。 */
    onUserClose?(): void;
    bodyClass?: string;
    bodyRole?: string;
    tabs?: TitleTabs;
    /** 能拖右下角改大小（画布小窗，施工单十六）：最小多大。大小不记（每次打开回到 CSS 的默认大小）。 */
    resize?: {
        min: {
            w: number;
            h: number;
        };
    };
    winClass?: string;
    /** 弹窗开着时这扇窗留着（不写 = 藏起、关了复原；float-host ④）。 */
    keepDuringDialog?: true;
    /** 标题栏上关闭钮左边的几颗钮：宿主建好递进来，点了做什么归宿主；按在它们上面不拖窗。只放管整扇窗的钮；只属于某一页的钮放进那一页里（2026-12-10 user：「那么应该在tab里面而不是借tab的空间，这样容易误导」）。 */
    tools?: readonly HTMLElement[];
}): FloatWin;
export declare function createMenuWindow<Id extends string>(spec: MenuWindowSpec<Id>): MenuWindowHandle;
