import { type ByteSink, type ByteSource, type ZipCodec } from "../../utilities/binary-layout/index.ts";
/** 包里的文件，按路径读。用它的人不假设全在内存里。 */
export interface FileSource {
    /** 全部路径（只是名字）。 */
    paths(): Iterable<string>;
    /** 整个文件。没有这个路径、读不出来 = rejected。 */
    read(path: string): Promise<Uint8Array>;
}
export declare function memoryFiles(files: ReadonlyMap<string, Uint8Array>): FileSource;
export declare function zipFiles(source: ByteSource, codec: ZipCodec): Promise<FileSource>;
/** 照路径的字典序一个一个写进去（都压）。 */
export declare function writeZip(files: ReadonlyMap<string, Uint8Array>, sink: ByteSink, codec: ZipCodec): Promise<void>;
