import type { FieldDef, OptionValue } from "../../controller/tool-options.ts";
/** 一格：键、声明、现在的值、是不是空心。 */
/** readOnly = 只披露、点不了（值照常亮，没有钮的样子；不是灰着）。 */
export interface StripField {
    readonly key: string;
    readonly def: FieldDef;
    readonly value: OptionValue;
    readonly once?: boolean;
    readonly readOnly?: boolean;
}
export interface FieldStripInput {
    readonly title: string;
    /** 标题画成空心（快捷工具）。 */
    readonly titleOnce?: boolean;
    readonly bar: readonly StripField[];
    readonly more: readonly StripField[];
    /** 「…」展开着。 */
    readonly open: boolean;
    /** 数值格多一颗「0」归零钮（马后炮；field-control.ts opts.zero）。 */
    readonly zero?: boolean;
    /** 标题后面的一句小字（马后炮：这一步做了什么）。 */
    readonly note?: string | null;
    /** 最右边那颗钮画成「确定」（勾）而不是「关掉」（叉）：马后炮——那一步已经做了，点了只是收起。 */
    readonly confirm?: boolean;
}
export interface FieldStripCallbacks {
    onChange(f: StripField, value: OptionValue): void;
    /** 点了一格颜色的色块（宿主去开取色面板、让它指着这一格）。不给 = 色块点不动。 */
    onPickColor?(f: StripField): void;
    /** 点了「…」：要展开 = true。 */
    onToggle(open: boolean): void;
    /** 有这个 = 条的最右边画一个关掉的钮。 */
    onDismiss?(): void;
}
/** 小窗里的分节（规则 ①）。导出给测试。 */
export declare function sectionsOf(fields: readonly StripField[]): {
    readonly title: string | null;
    readonly fields: readonly StripField[];
}[];
/** 一节里的行（规则 ②③）：连着的开关一排，别的一格一行。导出给测试。 */
export declare function rowsOf(fields: readonly StripField[]): readonly (readonly StripField[])[];
export declare function renderFieldStrip(root: HTMLElement, d: FieldStripInput, cb: FieldStripCallbacks): boolean;
