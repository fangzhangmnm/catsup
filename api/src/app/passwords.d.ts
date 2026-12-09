import type { SealPorts } from "../systems/document-lifecycle/document-lifecycle.ts";
/** 开机叫一次：问口令的面板、在这台设备上记住。 */
export declare function wirePasswords(): void;
/** 开机、挂上图库之后：试这台设备记着的口令（对了 = 不用再输；对不上 = 忘掉、说一句）。 */
export declare function restorePasswordAtBoot(): Promise<void>;
/** 用一个验法解锁：手上的口令先试，不对就问人（错了再问，取消 = false）。name = 这份文件（个别文件自己的口令记在它名下）。 */
export declare function ensureUnlocked(name: string, verify: (pw: string) => Promise<boolean>, title?: string): Promise<boolean>;
/** 这次要口令会不会走「设新的」：没解锁、也没有验证器。要在 ensureNewPassword 之前取。 */
export declare const isFreshPasswordSetup: () => boolean;
/** 第一次设的口令一份都没加密成：验证器、内存一起撤掉。只在 isFreshPasswordSetup() 是真的时候叫。 */
export declare function rollbackFreshPassword(): void;
/** 要一个用来加密的口令：手上有 = 用它；验证器在 = 输入并校验；都没有 = 设新的（输两遍，设成了就落验证器）。null = 取消。 */
export declare function ensureNewPassword(): Promise<string | null>;
/** 文档的生命周期要的加密的容器的口（硬盘上的文件、下载、导出、崩溃影子；图库里的一份由同步库自己包）。 */
export declare const sealPorts: SealPorts;
/** 手上有没有这一份的口令（不问人）。 */
export declare const hasPasswordFor: (name: string) => boolean;
/** ☰ 里的项：手上有口令 = 「忘掉口令」；这台设备记着 = 「忘记这台设备记着的口令」。 */
export declare function passwordMenuItems(): readonly {
    id: string;
    label: string;
    icon?: string;
    hint?: string;
    sectionBefore?: string;
}[];
export declare const passwordMenuVersion: () => number;
/** 点了「口令」那一段的一项。不是这一段的 = false。 */
export declare function passwordMenuAct(id: string): boolean;
