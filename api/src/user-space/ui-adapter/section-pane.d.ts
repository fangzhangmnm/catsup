import { type InteractionField, type InteractionSection } from "../interaction/ui-interface.ts";
/** 点一项、改一格交给谁。 */
export interface SectionHost {
    act(id: string): void;
    set(group: string, key: string, value: string | number | boolean, changing?: boolean): void;
}
export interface SectionPane {
    readonly el: HTMLElement;
    /** 照这几节画。lead = 放在最前面的一行（物件设置的「盯着的是谁」）；fresh = 换了一份东西：上一份挂着的预制块（连同里面打到一半的字）都收掉，从头搭。 */
    set(sections: readonly InteractionSection[], host: SectionHost, o?: {
        readonly lead?: HTMLElement;
        readonly fresh?: boolean;
    }): void;
    clear(): void;
}
/** 几格字段，一格一行，没有节（大纲窗的抽屉）。scope = 这几格属于谁（哪一行）：同一个（配置组、键）在几行的抽屉里各是各的。 */
export interface FieldRows {
    /** 现搭这几行（已经挂着的预制块搬进来）。 */
    rows(fields: readonly InteractionField[], scope: string): HTMLElement;
    /** 这几行长什么样的记号（值不在里面）：记号没变 = 不用重搭，叫 refresh 就行。 */
    shape(fields: readonly InteractionField[]): string;
    /** 值变了：只更新挂着的。 */
    refresh(fields: readonly InteractionField[], scope: string): void;
    /** 一轮画完：这一轮没搭过、没更新过的收掉。 */
    sweep(): void;
    clear(): void;
}
export declare function createFieldRows(host: SectionHost): FieldRows;
/** 一块窗格。blocks = 有标题的节画成块（能折，折没折只在这块窗格里记着，不进视图、不进文件）。 */
export declare function createSectionPane(o?: {
    readonly blocks?: true;
}): SectionPane;
