import type { NumberOption } from "../../controller/tool-options.ts";
/** 一根推子：键、声明（数值的选项）、现在的值、是不是空心（只管这一下）。 */
export interface Fader {
    readonly key: string;
    readonly def: NumberOption;
    readonly value: number;
    readonly once?: boolean;
}
export interface FaderBankInput {
    readonly faders: readonly Fader[]; /** 「…」展开着。 */
    readonly open: boolean;
}
export interface FaderBank {
    set(input: FaderBankInput): void;
    close(): void;
}
/** 不展开时露几根。 */
export declare const SHOWN = 2;
export declare function mountFaderBank(parent: HTMLElement, on: {
    readonly change: (key: string, v: number) => void;
    readonly toggle: (open: boolean) => void;
}): FaderBank;
