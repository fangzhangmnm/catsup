/** 一根推子：键、它的元素。 */
export interface Fader {
    readonly key: string;
    readonly el: HTMLElement;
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
    readonly toggle: (open: boolean) => void;
}): FaderBank;
