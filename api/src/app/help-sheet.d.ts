import { keyDocs, type Binding, type Layer } from "../controller/keymap.ts";
import { type HandbookLang } from "./handbook.ts";
/** 手册里的快捷键表（守卫也读它）。 */
export declare function handbookKeys(lang: HandbookLang): ReturnType<typeof keyDocs>;
/** 手册露出来的每一条（层、绑的那一条）：守卫照它查英文齐不齐。 */
export declare const handbookBindings: () => {
    readonly layer: Layer;
    readonly binding: Binding;
}[];
/** 整份手册的 HTML（正文各节 + 快捷键表）。 */
export declare function handbookHtml(lang: HandbookLang): string;
/** 接上页面里现成的 #helpSheet；交回「打开」。 */
export declare function initHelpSheet(): () => void;
