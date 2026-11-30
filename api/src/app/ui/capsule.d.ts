import { type PopupMenuItem } from "./popup-menu.ts";
export type CapsuleItem = {
    readonly kind: "sep";
} | {
    readonly kind: "button";
    readonly id: string;
    readonly icon: string;
    readonly label: string;
    readonly hint?: string;
    readonly disabled?: boolean;
    /** 钉在哪一头、永远不折（user 11-30「胶囊最左边最右边是-+」）。 */
    readonly pin?: "start" | "end";
    /** 放不下时谁先折（大 = 先折）；缺省 = 位置（越靠右越先折）。 */
    readonly foldPriority?: number;
    /** 有 = 带变体的钮：点开弹出这几行（一层；行里的 children 不看）。 */
    readonly variants?: readonly PopupMenuItem<string>[];
};
export interface CapsuleSpec {
    readonly items: readonly CapsuleItem[];
    /** 「…」里固定放的几行（可以带一层子菜单）。 */
    readonly more?: readonly PopupMenuItem<string>[];
    /** 「…」那颗钮的名字（无障碍名 / 悬停提示）。 */
    readonly moreLabel?: string;
    /** 点了一颗钮、或者弹出菜单里的一行（id 照表里的；钮本身带变体的不叫，点的是它弹出来的那一行）。 */
    onPick(id: string): void;
    /** 胶囊最宽多少（CSS 像素）；缺省 = 窗口宽减两边各 8。 */
    readonly maxWidth?: number;
}
export interface CapsuleHandle {
    readonly el: HTMLElement;
    dispose(): void;
}
type Btn = Extract<CapsuleItem, {
    kind: "button";
}>;
/** 放不下时先折哪几颗（纯函数）：没钉住的钮按 foldPriority 大的先、缺省按位置靠右的先，一颗一颗折，直到 fits(剩下的) 为真或者没得折。交回折掉的那些（按表里原来的先后）。 */
export declare function foldPlan(items: readonly CapsuleItem[], fits: (folded: ReadonlySet<Btn>) => boolean): Btn[];
export declare function mountCapsule(host: HTMLElement, spec: CapsuleSpec): CapsuleHandle;
export {};
