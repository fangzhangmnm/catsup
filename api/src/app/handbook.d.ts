export type HandbookLang = "zh" | "en";
export interface HandbookSection {
    readonly id: string;
    readonly title: string;
    readonly body: string;
}
export declare const HANDBOOK: Readonly<Record<HandbookLang, readonly HandbookSection[]>>;
