import type { WpReferenceWindow, RefPanelRect, RefImportQuestion, RefImportChoice, RefLowResMode } from "@internal/reference-window";
/** 牌组在包里的目录（库照 app 的名字定的；以 "/" 结尾）。 */
export declare const REFERENCE_DIRECTORY: string;
/** 参考窗在容器的清单里那一行写的名字（参考窗是容器转租出去的一个客户）。清单里不写号、这里也不编号（user 2026-12-04：号归客户自己管）：
 *  牌组的格式和号归参考窗的库，读不读得了由库说（见上面「读不了的」）。 */
export declare const REFERENCE_CLIENT: Readonly<{
    who: "reference_window";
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
/** 参考窗眼前的样子：开没开、摆在哪（这一页上没摆过 = null）、收没收成小图标、打码的档位和样子。 */
export interface ReferenceWindowLook {
    readonly open: boolean;
    readonly rect: RefPanelRect | null;
    readonly minimized: boolean;
    readonly lowRes: number;
    readonly lowResMode: RefLowResMode;
}
export interface ReferenceWindowHost {
    /** 换了一份文档。 */
    load(files: ReferenceFiles): void;
    files(): Promise<ReferenceFiles>;
    rev(): number;
    /** 牌组变了（rev 换了）、窗开了关了、卡的张数变了的时候叫（只接一个）。 */
    onChange(fn: () => void): void;
    /** 开着 = 关，关着 = 开。 */
    toggle(): void;
    /** 要开着没有（宿主记着的；不是「现在显示着没有」：弹窗开着时被窗口系统先藏起，照旧答 true）。 */
    isOpen(): boolean;
    /** 窗口系统拨这扇窗的开关用（只有它叫；总接线交给 ui/float-host.ts 的 joinWindowStack）：设参考窗库的 open。藏起时记着收没收成小图标，放回来时还原。 */
    show(on: boolean): void;
    /** 「要不要开着」变了告诉谁（总接线接到窗口系统的 setWanted）。没接 = 宿主自己直接设开关。 */
    bindSwitch(set: (wanted: boolean) => void): void;
    /** 键表里的一个动作（reference.play / prevFrame / nextFrame / paste）。taken = 做了；browser = 要浏览器接着给 paste 事件；null = 这张卡上没有这件事。 */
    act(action: string, repeat: boolean): "taken" | "browser" | null;
    /** 窗眼前的样子（2026-12-09；总接线把它存进工作台的视图，宿主不认识工作台）。 */
    look(): ReferenceWindowLook;
    /** 照存着的样子开、摆（文档装上时；不算人动的）。摆完钳回视口（库的 reclamp）。rect = null = 位置不动；lowResMode 不是库认得的样子 = 不动。 */
    restore(s: {
        readonly open: boolean;
        readonly rect: Partial<RefPanelRect> | null;
        readonly minimized: boolean;
        readonly lowRes: number;
        readonly lowResMode: unknown;
    }): void;
    /** 拿着吸管没有：true = 笔、鼠标、手指在窗里按下就取色（库的 pick 属性）；false = 照平常（按住 = 平移；手指长按照样取色，归库）。 */
    sampling(on: boolean): void;
    /** 取到颜色时叫谁（只接一个；null = 不接）："#rrggbb" 或者 null（那里是透明的）；done = 松手了。取的是窗里看到的像素（打着码 = 打码之后的）。 */
    onColor(fn: ((color: string | null, done: boolean) => void) | null): void;
    /** 显示着的牌组有几张（带着没显示的 = 0）。 */
    count(): number;
    /** 导入（菜单、拖放、粘贴的文件都走这一条）。 */
    importFiles(files: File[]): Promise<void>;
    readonly el: WpReferenceWindow;
}
export declare function createReferenceWindowHost(d: ReferenceWindowHostDeps): ReferenceWindowHost;
