/** 往一个文件里写。 */
export interface Writable {
    write(data: BlobPart): Promise<void>;
    close(): Promise<void>;
}
/** 硬盘上的一个文件的句柄：名字、读、写。浏览器里 = FileSystemFileHandle 用到的那三样。 */
export interface FileHandle {
    name: string;
    getFile(): Promise<File>;
    createWritable(): Promise<Writable>;
}
/** 拿到手的一个文件：字节、句柄（拿不到 = null）、打开那一刻的修改时间。 */
export interface Picked {
    name: string;
    bytes: Uint8Array;
    handle: FileHandle | null;
    mtime: number | null;
}
/** 行李牌：崩溃影子的库里一帧的名字，一份开着的文档一张。 */
export type LuggageTag = string;
/** 一帧上写的几样（不含字节）。 */
export interface CrashFrameMeta {
    state: "crash" | "pending-adoption";
    /** 给恢复的提示看的名字，不是身份。 */
    name: string;
    /** 拍的时刻（毫秒）。 */
    at: number;
    homeKind: "file" | "transient";
}
/** 崩溃影子的库里这一家用到的四个口。 */
export interface CrashStore {
    /** 同一张行李牌覆盖写，只留一帧。 */
    put(tag: LuggageTag, bytes: Blob, meta: CrashFrameMeta): Promise<void>;
    /** 人明说丢掉、存成了：删。 */
    discard(tag: LuggageTag): Promise<void>;
    /** 开机：留下来的每一帧上写的几样，新的在前。 */
    listAtBoot(): Promise<(CrashFrameMeta & {
        tag: LuggageTag;
    })[]>;
    /** 取走一帧（取和删是一下）。不在了 = null。 */
    adopt(tag: LuggageTag): Promise<Blob | null>;
}
