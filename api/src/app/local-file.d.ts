export interface Writable {
    write(data: BlobPart): Promise<void>;
    close(): Promise<void>;
}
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
/** 认不认这个文件名（打开、拖进来、双击都看它）。 */
export declare const accepts: (name: string) => boolean;
export declare const canPickOpen: () => boolean;
export declare const canPickSave: () => boolean;
/** 选一个文件打开。null = 人取消了（取消就到此为止，不改成再弹一个选文件的框）。 */
export declare function pickOpen(): Promise<Picked | null>;
/** 读一个句柄（选的、拖的、双击的都走这里）。 */
export declare function readHandle(h: FileHandle): Promise<Picked>;
/** 问人存到哪。null = 人取消了。先问 canPickSave()；要在人的手势里叫。 */
export declare function pickSave(suggestedName: string): Promise<FileHandle | null>;
/** 把字节写进这个文件（整份覆盖；浏览器先写临时文件，close 时换上去）。 */
export declare function writeTo(h: FileHandle, bytes: Uint8Array): Promise<void>;
/** 句柄现在的修改时间。读不到 = null。 */
export declare function mtime(h: FileHandle): Promise<number | null>;
/** 上次看到的和现在的都知道、而且不一样 = 文件在外面被改过。有一边不知道 = 不算。 */
export declare const isStale: (seen: number | null, now: number | null) => boolean;
/** 拖进来的文件：必须在 drop 事件里同步叫（事件返回之后 dataTransfer.items 就空了）；读字节在 fromGrab 里。只认第一个认得的文件；没有 = null。 */
export interface Grab {
    file: File;
    handle: Promise<FileHandle | null>;
}
export declare function grabDrop(dt: DataTransfer): Grab | null;
export declare function fromGrab(gr: Grab): Promise<Picked>;
/** 装成 PWA 之后双击 .catsup 打开（manifest 的 file_handlers）。没装、不支持 = 什么都不做。 */
export declare function consumeLaunchFiles(cb: (h: FileHandle) => void): void;
