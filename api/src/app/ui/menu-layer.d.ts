import type { AnchorRule } from "./anchored-placement.ts";
import { type MenuTicket } from "../../user-space/input-abstraction/index.ts";
/** 一个现成的弹层（画和摆归别人，比如界面零件库的分类下拉）登记成一层。 */
export declare function adoptMenuLayer(o: {
    readonly label: string;
    readonly el: HTMLElement;
    readonly opener: HTMLElement; /** 它里面又开出来的、没有单独登记的一层。 */
    readonly inner?: () => HTMLElement | null;
    readonly back?: () => boolean;
    readonly onClose: () => void;
}): MenuTicket;
export interface MenuLayer {
    readonly el: HTMLElement;
    readonly opener: HTMLElement;
    close(): void;
    isOpen(): boolean; /** 里面换了东西：重新摆一次。 */
    place(): void;
}
export interface MenuLayerOpts {
    readonly label: string;
    /** 打开它的钮，或者上一层菜单的那一行：贴着它摆，开着时它带 is-open。 */
    readonly opener: HTMLElement;
    /** 先试贴在哪一边。 */
    readonly rules: readonly AnchorRule[];
    readonly className: string;
    /** 和钮之间留多少（CSS 像素）。 */
    readonly gap?: number;
    /** 往里装东西。抛了 = 这一层收掉，页面上、名册上都不留。 */
    fill(layer: MenuLayer): void;
    /** 收了（选了、按在外面、Esc、快捷键、被别的菜单顶掉）：只叫一次。 */
    onClose?(): void;
}
/** 这颗钮打开的那一层（没开着 = null）。 */
export declare const menuLayerOn: (opener: HTMLElement) => MenuLayer | null;
export declare function openMenuLayer(o: MenuLayerOpts): MenuLayer;
/** 同一颗钮再点一次 = 收起（交回 null）。 */
export declare function toggleMenuLayer(o: MenuLayerOpts): MenuLayer | null;
export declare const markPopupPage: (el: HTMLElement) => void;
export declare const onPopupPage: (where: unknown) => boolean;
