import type { ExchangeFile, Parsed } from "../format.ts";
/** 图照扩展名认；浏览器解不开的（tga、dds、exr……）= null。 */
export declare function imageMimeType(file: string): string | null;
export declare const lastPart: (path: string) => string;
/** 一起交进来的文件里找一个：只比最后那一截名字，不分大小写。文件里写着的路径是别人机器上的，不能照着找。 */
export declare function companion(files: readonly ExchangeFile[], path: string): ExchangeFile | undefined;
export declare function readObj(files: readonly ExchangeFile[]): Promise<Omit<Parsed, "convention" | "unitWritten">>;
