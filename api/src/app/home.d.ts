import type { FileHandle } from "./local-file.ts";
export type Home = {
    readonly kind: "library";
    readonly identifier: string;
} | {
    readonly kind: "file";
    readonly handle: FileHandle;
    readonly mtime: number | null;
} | {
    readonly kind: "none";
    readonly pendingFolder?: string | null;
};
/** switch 落到这里 = Home 加了一种、这一处没跟上。 */
export declare function assertNever(x: never): never;
export type SaveOutcome = {
    readonly k: "blank";
} | {
    readonly k: "written";
    readonly name: string;
} | {
    readonly k: "stored";
    readonly name: string;
    readonly pushed: boolean; /** 没传上去的原因（同步库说的）。 */
    readonly why?: string; /** 这一下是第一次进图库。 */
    readonly born?: true;
} | {
    readonly k: "tookCloud";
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
    readonly name: string; /** 图库里：云端旧名字的那一份留着。 */
    readonly oldKept?: boolean;
} | {
    readonly k: "same";
} | {
    readonly k: "fileHome";
    readonly name: string;
} | {
    readonly k: "taken";
} | {
    readonly k: "cancelled";
};
/** 要写的一份，从钉住到回话。 */
export interface PinnedBytes {
    bytes(): Promise<Uint8Array>;
    confirm(): void;
    discard(): void;
}
/** 同步库那一侧的口（接库：上岸表第 137 件）。家只知道这几样，不认识同步库。 */
export interface LibraryPorts {
    /** 现在挂着图库没有（登录了网盘，或者选了本地文件夹）。 */
    attached(): boolean;
    /** 图库现在开着的夹（"" = 最外面）：新的东西放这里。 */
    folder(): string;
    /** 夹和不带后缀的名字拼成身份；从身份里取不带后缀的名字。 */
    join(folder: string, stem: string): string;
    stemOf(identifier: string): string;
    /** 这个身份被占着没有（本机或者云端）。 */
    occupied(identifier: string): Promise<boolean>;
    /** 写进同步库：本机一定落（落不了 = 抛）。create = 这个身份的第一次写（撞名不覆盖）；implicit = 自动保存（撞上云端的新版本不弹面，留给人处理）；
     *  push = 这一下要不要顺手传（能不能传由同步库那一侧定）。tookCloud = 人在面里选了「云端覆盖本地」。 */
    write(identifier: string, bytes: Uint8Array, o: {
        readonly create: boolean;
        readonly implicit: boolean;
        readonly push: boolean;
    }): Promise<{
        readonly pushed: boolean;
        readonly why?: string;
        readonly tookCloud?: boolean;
    }>;
    /** 改身份（撞名不覆盖）。 */
    rename(from: string, to: string): Promise<{
        readonly ok: true;
        readonly oldKept?: boolean;
    } | {
        readonly ok: false;
        readonly why: "taken" | "cancelled";
    }>;
    /** 开着的换了：现在开着的是图库里的哪一份（null = 不是图库里的）。 */
    active(identifier: string | null): void;
}
export interface HomePorts {
    readonly file: {
        canPickSave(): boolean;
        pickSave(suggestedName: string): Promise<FileHandle | null>;
        writeTo(h: FileHandle, bytes: Uint8Array): Promise<void>;
        mtime(h: FileHandle): Promise<number | null>;
        isStale(seen: number | null, now: number | null): boolean;
    };
    /** 同步库的口。不给 = 这一页没有图库。 */
    readonly library?: LibraryPorts;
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
    /** 撞名时加在名字后面的短码（四位十六进制）。 */
    fresh?(): string;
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
    /** 存 = 回家。人按的要在人的手势里叫；implicit = 自动保存（只对图库里的一份有意义）；push = false = 只落本机。 */
    save(o?: {
        readonly implicit?: boolean;
        readonly push?: boolean;
    }): Promise<SaveOutcome>;
    /** 存进图库的这个夹（还没有家的、硬盘上的文件都可以；已经在图库里 = 照常存）。名字沿用，撞名加短码。 */
    intoLibrary(folder: string, o?: {
        readonly implicit?: boolean;
    }): Promise<SaveOutcome>;
    /** 改名：硬盘上的文件改不了（去文件管理器里改）；还没有家 = 改下次存的名字；图库里的 = 改身份（撞名不覆盖）。 */
    rename(raw: string): Promise<RenameOutcome>;
    /** 离开这一份（新建、打开别的）：图库里的先存（自动保存的东西没什么可丢）；别的改过没存先问。true = 可以离开。 */
    leave(what: string): Promise<boolean>;
    /** 图库里的这一份在图库那一头被挪了、改了名：换成新的身份。不在图库里、不是这一份 = 什么都不做。 */
    moved(from: string, to: string): void;
    /** 放下图库里的身份（这一份在图库那一头进了回收站、退出了登录）→ 还没有家。不在图库里 = 什么都不做。 */
    release(): void;
}
export declare function createHome(init: {
    readonly home: Home;
    readonly name: string;
}, ports: HomePorts): HomeKeeper;
