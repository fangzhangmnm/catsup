import type { ImageImportPort } from "../user-space/interaction/kernel.ts";
export interface ImageImportEntries {
    /** 交给交互内核的口（每个内核开的时候注册、关的时候注销）。 */
    readonly port: ImageImportPort;
    /** ☰「导入图片…」：选一个文件。 */
    pick(): void;
    /** 拖进来的、别处拿到的文件：认得出是图片的第一张导入。交回认没认（没有图片 = false，什么都不做）。 */
    fromFiles(files: readonly File[]): boolean;
}
/** say = 提示用户一句（做不了的事）。 */
export declare function openImageImportEntries(d: {
    readonly say: (text: string) => void;
}): ImageImportEntries;
