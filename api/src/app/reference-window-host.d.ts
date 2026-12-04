import "@internal/reference-window";
import type { WpReferenceWindow, RefPanelRect, RefImportQuestion, RefImportChoice } from "@internal/reference-window";
/** 牌组在包里的目录（库照 app 的名字定的；以 "/" 结尾）。 */
export declare const REFERENCE_DIRECTORY: string;
/** 参考窗在容器的清单里那一行：是谁、号（上岸表第 165 件：参考窗是容器转租出去的一个客户）。
 *  这个号管的是「这个目录是一份牌组」；牌组的清单里库自己还有一个格式的号，读不读得了由库定（见上面「读不了的」）。 */
export declare const REFERENCE_CLIENT: Readonly<{
    who: "reference-window";
    version: import("../backward-compatibility/version.ts").Version;
}>;
/** 单张超过这么多字节先问（家族的提醒线）。 */
export declare const ASK_ABOVE: number;
/** 目录里的文件：包里的整条路径 → 字节。 */
export type ReferenceFiles = ReadonlyMap<string, Uint8Array>;
export interface ReferenceWindowHostDeps {
    info(text: string): void;
    error(text: string): void;
    /** 浮窗不往上越过的线（CSS px）。 */
    topFloor(): number;
    /** 这一页上第一次开窗放哪。 */
    defaultRect(): RefPanelRect;
    /** 超过 ASK_ABOVE：问 存进文件 / 只放内存 / 不要。 */
    askImport(q: RefImportQuestion): Promise<RefImportChoice>;
    /** 关窗、Esc 之后焦点还给画布。 */
    focusCanvas(): void;
}
export interface ReferenceWindowHost {
    /** 换了一份文档。 */
    load(files: ReferenceFiles): void;
    files(): Promise<ReferenceFiles>;
    rev(): number;
    /** 牌组变了（rev 换了）、窗开了关了、卡的张数变了的时候叫（只接一个）。 */
    onChange(fn: () => void): void;
    /** 开 = 顺手给焦点（开窗 → Ctrl+V 一步到位）；关 = 焦点回画布。 */
    toggle(): void;
    isOpen(): boolean;
    hasFocus(): boolean;
    /** 显示着的牌组有几张（带着没显示的 = 0）。 */
    count(): number;
    /** 导入（菜单、拖放、粘贴的文件都走这一条）。 */
    importFiles(files: File[]): Promise<void>;
    readonly el: WpReferenceWindow;
}
export declare function createReferenceWindowHost(d: ReferenceWindowHostDeps): ReferenceWindowHost;
