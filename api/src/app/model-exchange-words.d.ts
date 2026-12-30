import { type ExchangeNote, type FormatId } from "../model-exchange/index.ts";
/** 「导出…」里的四项，先后就是菜单里的先后。 */
export declare const FORMAT_WORDS: readonly {
    readonly id: FormatId;
    readonly label: string;
    readonly tip: string;
}[];
/** notes → 几句话，没有 = 空串。 */
export declare function notesSaid(notes: readonly ExchangeNote[]): string;
export declare const problemSaid: (e: unknown) => string;
