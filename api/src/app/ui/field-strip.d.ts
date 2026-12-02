import type { OptionDef, OptionValue } from "../../controller/tool-options.ts";
/** 一格：键、声明、现在的值、是不是空心。 */
export interface StripField {
    readonly key: string;
    readonly def: OptionDef;
    readonly value: OptionValue;
    readonly once?: boolean;
}
export interface FieldStripInput {
    readonly title: string;
    /** 标题画成空心（快捷工具）。 */
    readonly titleOnce?: boolean;
    readonly bar: readonly StripField[];
    readonly more: readonly StripField[];
    /** 「…」展开着。 */
    readonly open: boolean;
}
export interface FieldStripCallbacks {
    onChange(f: StripField, value: OptionValue): void;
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
/** 画一条进 root（整条重画）。root 里正在打字 = 不重画，交回 false（宿主下一次再画）。 */
export declare function renderFieldStrip(root: HTMLElement, d: FieldStripInput, cb: FieldStripCallbacks): boolean;
