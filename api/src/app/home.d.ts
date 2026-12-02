import type { FileHandle } from "./local-file.ts";
export type Home = {
    readonly kind: "file";
    readonly handle: FileHandle;
    readonly mtime: number | null;
} | {
    readonly kind: "none";
};
/** switch 落到这里 = Home 加了一种、这一处没跟上。 */
export declare function assertNever(x: never): never;
export type SaveOutcome = {
    readonly k: "blank";
} | {
    readonly k: "written";
    readonly name: string;
} | {
    readonly k: "downloaded";
    readonly name: string;
} | {
    readonly k: "locked";
} | {
    readonly k: "declined";
} | {
    readonly k: "cancelled";
};
export type RenameOutcome = {
    readonly k: "renamed";
    readonly name: string;
} | {
    readonly k: "same";
} | {
    readonly k: "fileHome";
    readonly name: string;
};
/** 要写的一份，从钉住到回话。 */
export interface PinnedBytes {
    bytes(): Promise<Uint8Array>;
    confirm(): void;
    discard(): void;
}
export interface HomePorts {
    readonly file: {
        canPickSave(): boolean;
        pickSave(suggestedName: string): Promise<FileHandle | null>;
        writeTo(h: FileHandle, bytes: Uint8Array): Promise<void>;
        mtime(h: FileHandle): Promise<number | null>;
        isStale(seen: number | null, now: number | null): boolean;
    };
    /** 钉一份要写的。 */
    pin(): PinnedBytes;
    /** 改过没存。 */
    dirty(): boolean;
    /** 新建之后一笔没动。 */
    blank(): boolean;
    /** 修改锁锁着没有（上岸表第 134 件）。不给 = 不锁。还没有家的不归锁管。 */
    locked?(): boolean;
    /** 新文档刚存成了硬盘上的一个文件：这个句柄生来解着（上岸表第 134 件）。在把家换成它之前、同一个同步段里叫。 */
    onFileBorn?(h: FileHandle): void;
    /** 文件名的后缀（".catsup"）。 */
    readonly suffix: string;
    readonly ask: {
        /** 改过没存，要离开：true = 丢掉继续。 */
        discard(what: string): Promise<boolean>;
        /** 文件在外面被改过：true = 照样覆盖。 */
        overwriteStale(fileName: string): Promise<boolean>;
        /** 拿不到句柄：出下载的面板。true = 人点了下载或者分享；false = 关了。 */
        download(bytes: Uint8Array, fileName: string): Promise<boolean>;
    };
    /** 存成了。 */
    onSaved(): void;
    /** 家换了。 */
    onHome(prev: Home, next: Home): void;
    /** 名字换了。 */
    onName(): void;
}
export interface HomeKeeper {
    readonly home: Home;
    /** 带后缀的文件名（硬盘上的文件 = 句柄的名字）。 */
    fileName(): string;
    /** 换一份文档：整个家换掉。换家只有这一个口。name = 不带后缀的名字（还没有家时下次存用它）。 */
    load(home: Home, name: string): void;
    /** 存 = 回家。要在人的手势里叫。 */
    save(): Promise<SaveOutcome>;
    /** 改名：硬盘上的文件改不了（去文件管理器里改）；还没有家 = 改下次存的名字。 */
    rename(raw: string): RenameOutcome;
    /** 离开这一份（新建、打开别的）：改过没存先问。true = 可以离开。 */
    leave(what: string): Promise<boolean>;
}
export declare function createHome(init: {
    readonly home: Home;
    readonly name: string;
}, ports: HomePorts): HomeKeeper;
