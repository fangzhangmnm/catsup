import { type ByteSink, type ByteSource, type ZipCodec } from "../utilities/binary-layout/index.ts";
/** 包里的文件，按路径读。用它的人不假设全在内存里。 */
export interface FileSource {
    /** 全部路径（只是名字）。 */
    paths(): Iterable<string>;
    /** 整个文件。没有这个路径、读不出来 = rejected。 */
    read(path: string): Promise<Uint8Array>;
}
export declare function memoryFiles(files: ReadonlyMap<string, Uint8Array>): FileSource;
export declare function zipFiles(source: ByteSource, codec: ZipCodec): Promise<FileSource>;
/** 照给的先后一个一个写进去（都压）。先后由交 files 的人定（包 = 容器定的：清单、别的照路径、缩略图最后；上岸表第 140 件之前这里照路径重排）。 */
export declare function writeZip(files: ReadonlyMap<string, Uint8Array>, sink: ByteSink, codec: ZipCodec): Promise<void>;
