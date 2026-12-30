import type { ZipCodec } from "../utilities/binary-layout/index.ts";
import type { Convention } from "./convention.ts";
import type { ExchangeNote, ExchangeScene } from "./scene.ts";
export interface ExchangeFile {
    readonly name: string;
    readonly bytes: Uint8Array;
}
/** 外面递进来的：压缩解压（浏览器和 Node 各有一份），写进文件里的「谁写的」。 */
export interface FormatTools {
    readonly codec: ZipCodec;
    readonly writtenBy: string;
}
export interface Written {
    /** 头一个是主文件；多于一个 = 要放在一起才完整。 */
    readonly files: readonly ExchangeFile[];
    readonly notes: readonly ExchangeNote[];
}
export interface Parsed {
    /** 坐标还是文件里的那一套。 */
    readonly scene: ExchangeScene;
    readonly convention: Convention;
    /** 单位是文件里写着的，还是照这种格式的习惯当的。 */
    readonly unitWritten: boolean;
    readonly notes: readonly ExchangeNote[];
}
export interface ExchangeFormat {
    readonly id: string;
    /** 不带点的扩展名。 */
    readonly extension: string;
    readonly mimeType: string;
    /** 写出去用的约定；write 收到的场景已经换成它了。 */
    readonly convention: Convention;
    write(scene: ExchangeScene, baseName: string, tools: FormatTools): Promise<Written>;
    /** 头一个是主文件，后面的是跟着它一起交进来的（贴图、.mtl）。 */
    read(files: readonly ExchangeFile[], tools: FormatTools): Promise<Parsed>;
}
/** 十进制，不用指数；最多 digits 位小数，末尾的零不写。 */
export declare function decimal(x: number, digits: number): string;
/** 给文件里面互相指着用的文件名：只留 ASCII 字母、数字、点、横线、下划线。 */
export declare function plainFileName(name: string, fallback: string): string;
export declare function imageExtension(mimeType: string): string;
export declare const utf8: (s: string) => Uint8Array;
