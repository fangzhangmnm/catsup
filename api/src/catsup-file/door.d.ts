import { type FileOptions } from "./options.ts";
import { CatsupFile } from "./file.ts";
import type { FileSource } from "./files.ts";
export interface Problem {
    readonly at: string;
    readonly reason: string;
}
export declare class OpenRefusedError extends Error {
    readonly problems: readonly Problem[];
    constructor(problems: readonly Problem[]);
}
/** 进门检查的结果。读只读这一遍。 */
export interface Door {
    /** 不开的。 */
    readonly blocking: readonly Problem[];
    /** 丢掉就能开的。at 是包里的路径：一个文件夹（以 "/" 结尾）或者一个文件。 */
    readonly droppable: readonly Problem[];
    /** 打开。还有 blocking、或者 droppable 里有没写进 drop 的 = 抛 OpenRefusedError，什么都没打开。一个 Door 只能成功打开一次。 */
    open(drop?: readonly string[]): CatsupFile;
}
export declare function inspect(source: FileSource, opts: FileOptions): Promise<Door>;
