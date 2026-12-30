import type { ModelImportPort } from "../user-space/interaction/kernel.ts";
export interface ModelImportEntries {
    readonly port: ModelImportPort;
    /** ☰「导入模型…」：选文件（能选几个）。 */
    pick(): void;
    /** 拖进来的：里面有认得的模型 = 导入、交回 true；没有 = false，什么都不做。 */
    fromFiles(files: readonly File[]): boolean;
}
export declare function openModelImportEntries(): ModelImportEntries;
