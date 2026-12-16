import { type InteractionField, type InteractionSection } from "../interaction/ui-interface.ts";
/** 点一项、改一格交给谁。 */
export interface SectionHost {
    act(id: string): void;
    set(group: string, key: string, value: string | number | boolean): void;
}
export interface SectionPane {
    readonly el: HTMLElement;
    /** 照这几节重画。lead = 放在最前面的一行（物件设置的「盯着的是谁」）；fresh = 换了一份东西，正在打字也照新的画。 */
    set(sections: readonly InteractionSection[], host: SectionHost, o?: {
        readonly lead?: HTMLElement;
        readonly fresh?: boolean;
    }): void;
    /** 上一次 set 因为正在打字、拖滑条没画。 */
    readonly waiting: boolean;
    clear(): void;
}
/** 几格字段，一格一行，没有节（大纲窗的抽屉）。 */
export declare function fieldRows(fields: readonly InteractionField[], host: SectionHost): HTMLElement;
/** 一块窗格。blocks = 有标题的节画成块（能折，折没折只在这块窗格里记着，不进视图、不进文件）。 */
export declare function createSectionPane(o?: {
    readonly blocks?: true;
}): SectionPane;
