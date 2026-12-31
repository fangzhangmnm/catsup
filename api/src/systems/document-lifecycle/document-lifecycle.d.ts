import { type BlobFactories, type Build, type ContainerTenant, type Conversion, type FileSide, type Json, type PackageDoor, type Problem, type Thumbnail, type ZipCodec } from "./document-file.ts";
import type { ApiCall } from "../api/index.ts";
import { type HomePorts, type LibraryPorts, type SaveOutcome } from "./home.ts";
import type { Picked } from "./ports.ts";
import { type LibraryLockState, type LockState } from "./edit-lock.ts";
import { type Leftover, type ShadowPorts } from "./crash-shadow.ts";
export type { Leftover };
export type OpenOutcome = {
    readonly k: "opened";
    readonly name: string;
    readonly dropped: readonly string[]; /** 没读的每一条：带着的东西（版本不对拒读的、不认识的，存的时候原样写回）、工作台里值不合法的。 */
    readonly unread: readonly string[];
} | {
    readonly k: "refused";
    readonly name: string;
    readonly problems: readonly Problem[];
} | {
    readonly k: "cancelled";
};
/** 给交互内核的：这一刻文档的状态。 */
export interface DocumentState {
    /** 带后缀的文件名。 */
    readonly name: string;
    readonly home: "file" | "none" | "library";
    /** 图库：off = 这一页没有图库的口；none = 有口、还没挂（没登录网盘、没选文件夹）；attached = 挂着。 */
    readonly library: "off" | "none" | "attached";
    /** 家在图库里时，最近一次存有没有传上去；别的家、还没存过 = null。 */
    readonly pushed: boolean | null;
    /** 改过没存。 */
    readonly dirty: boolean;
    /** 新建之后一笔没动。 */
    readonly blank: boolean;
    /** 刚才那一件事的结果（n 每说一句换一个数）；还没说过 = null。 */
    readonly note: {
        readonly n: number;
        readonly text: string;
    } | null;
    /** 修改锁：none = 不归锁管（还没有家）；locked = 锁着；unlocked = 这一次打开解着。 */
    readonly lock: LockState;
    /** 锁着时人按了存、被拒的次数（每拒一次加一；界面看到变大了让门闪一下）。 */
    readonly lockFlash: number;
    /** 这一份文档里有没有带着的东西（装上的那一刻、每次看过带着的单子之后各数一次；有 = 大纲窗「资源」页里出「读不了的数据」那一组）。 */
    readonly carried: boolean;
    /** 有没有文件可以回（回到文件的样子）：硬盘上的文件、图库里的一份 = 有；还没有家 = 没有。 */
    readonly revertable: boolean;
    /** 加密：off = 这一页没有加密；sealed = 开着的这一份是加密的；plain = 不是。 */
    readonly crypt: "off" | "sealed" | "plain";
    /** 图库里的一份、同步库管锁：能「存一版」「存一版再改」。 */
    readonly versions: boolean;
}
/** 带着的单子上给人看的一行（文件协议收尾工单第 5 刀）：label = 在哪；note = 是什么、多大、点一下会怎样；blocked = 这一行点不了的原因。 */
/** 「读不了的数据」里的一行（大纲窗那一页照它画）：label = 在哪；note = 是什么、多大、点了会怎样；blocked = 这一版清不了的原因（清不了 = 不是 null）；
 *  cleared = 清掉了、还没存（再点一下 = 放回去）。 */
export interface CarriedRow {
    readonly id: string;
    readonly label: string;
    readonly note: string;
    readonly blocked: string | null;
    readonly cleared: boolean;
}
/** 生命周期向「文档」要的：文件那一侧的三样，加上「一步开着没有」和「开一本文档写过没有的账」（崩溃影子用：take() 不是 null = 上次取过之后写过）。Document 满足它。 */
export type LifecycleDocument = FileSide & {
    readonly gestureOpen: boolean;
    subscribeChanges(want: {
        readonly json: true;
        readonly tables: true;
        readonly blob: true;
    }): {
        take(): unknown;
        close(): void;
    };
};
/** 注册的目录的文件：包里的整条路径 → 字节。 */
export type RegisteredFiles = ReadonlyMap<string, Uint8Array>;
/** 一个注册的目录：包里由注册的人管的一个目录，容器把它转租给注册的人（上岸表第 165 件：容器的清单里一行 = 占哪里、是谁、号）。
 *  文档的生命周期和文件库只拿到这几样，不认识注册的是谁、不看字节；格式和号由注册的人自己管。 */
export interface RegisteredDirectory {
    /** 包里的目录，以 "/" 结尾（"plugin/data/"）。 */
    readonly dir: string;
    /** 是谁：容器的清单里这一行写的名字。这个目录里的格式和号归注册的人自己管（清单里不写号，这里不判断）。 */
    readonly who: string;
    /** 换了一份文档：这个目录下读到的文件（整条路径 → 字节；新建的、文件里没有 = 空的）。这一下不算变了。 */
    load(files: RegisteredFiles): void;
    /** 现在这个目录的全部文件（存、导出、崩溃影子拍的时候要）。叫的那一刻的样子。 */
    files(): Promise<RegisteredFiles>;
    /** 每变一次换一个数（load 不算）。和上次存的那一刻的数不一样 = 改过没存。 */
    rev(): number;
    /** 变了的时候叫 changed（只接一个）。 */
    listen(changed: () => void): void;
}
/** 图库里的作品的锁、存一版（上岸表第 138 件）：同步库那一侧的口。解锁的口只许文档的生命周期在人点的那一下叫。 */
export interface LibraryLocks extends LibraryLockState {
    unlock(identifier: string): Promise<void>;
    lock(identifier: string): Promise<void>;
    /** 存一版：同夹复制一份、生来锁着。交回新那一版的身份；没成 = null（原因由那一侧说）。 */
    saveVersion(identifier: string): Promise<string | null>;
    /** 先存一版，成了才解锁。 */
    saveVersionThenUnlock(identifier: string): Promise<boolean>;
    /** 解锁变了（解、锁、过期、改名）叫 changed（只接一个）。 */
    watch(changed: () => void): void;
}
/** 图库里的作品的加密（上岸表第 139 件）：同步库做，先本机后云端。 */
export interface LibraryCrypt {
    encrypted(identifier: string): Promise<boolean>;
    /** 明文 → 加密。offline = 要在线做；locked = 手上没口令。 */
    encrypt(identifier: string): Promise<"done" | "deferred" | "offline" | "locked">;
    decrypt(identifier: string): Promise<"done" | "offline" | "locked">;
}
/** 加密的容器（上岸表第 139 件）：包、解、问口令。这个文件不认识口令；口令只在 app 壳的内存里。 */
export interface SealPorts {
    /** 这份字节是不是加密的容器。 */
    isContainer(bytes: Uint8Array): Promise<boolean>;
    /** 解开一个加密的容器：先用手上的口令，不对就问人。null = 人取消了。 */
    open(bytes: Uint8Array, fileName: string): Promise<Uint8Array | null>;
    /** 用手上的口令包成加密的容器，不问人。手上没有口令 = null。 */
    pack(plain: Uint8Array, fileName: string): Promise<Uint8Array | null>;
    /** 手上没有口令时问人要（设过图库口令 = 校验）。false = 人取消了。 */
    ensure(): Promise<boolean>;
    /** 手上有没有这一份的口令（不问人；name = 文件名或者图库里的身份）。 */
    has(name: string): boolean;
    /** 要加密一份：手上有口令 = 用它；没有 = 问人（没设过就设一个新的）。null = 人取消了；done(用上了没有)：新设的口令一份都没用上 = 撤掉。 */
    begin(): Promise<{
        done(used: boolean): void;
    } | null>;
}
/** 同步库那一侧递给文档的生命周期的口：家要的那几样（LibraryPorts），加上读、快进、叫出冲突面、开图库页。 */
export interface LibraryDeps extends LibraryPorts {
    /** 读图库里的一份（同步库在本机的那一份；本机没有就向云端要；加密的 = 解开的明文，手上没口令先问人）。拿不到 = null；打不开的原因说得出 = 抛一句人话。
     *  quiet = 不问人（开机回到上次那一份）：加密的、手上没口令 = 抛。 */
    read(identifier: string, o?: {
        readonly quiet?: boolean;
    }): Promise<Uint8Array | null>;
    /** 锁、存一版（上岸表第 138 件）。不给 = 图库里的作品不归锁管。 */
    readonly locks?: LibraryLocks;
    /** 加密（上岸表第 139 件）。不给 = 图库里的作品不能加密。 */
    readonly crypt?: LibraryCrypt;
    /** 开机回到上次开着的那一份：开着的换成图库里的哪一份（null = 换成了别的）。不给 = 不记。 */
    remember?(identifier: string | null): void;
    /** 干净快进：本机这一份没有没传的改动、云端有更新 = 换成云端的。true = 换了（叫的人整份重读）。
     *  dirty = 内存里有没有没存的改动（同步库只知道存过的字节）：等云端的那一会儿落了笔 = 不许换。 */
    pull(identifier: string, o: {
        dirty(): boolean;
    }): Promise<boolean>;
    /** 这一份没同步好，人要处理：同步库弹它的面三选一。tookCloud = 人选了「云端覆盖本地」而且换成了；别的 = 交回要说的一句。 */
    resolve(identifier: string): Promise<{
        readonly tookCloud: boolean;
        readonly said: string;
    }>;
    /** 开图库页（没挂图库 = 页上让人选一个家）。 */
    show(): void;
}
export interface ShowStart {
    readonly activePath?: readonly string[]; /** 包里读到的工作台的值（工作台的客户读出来的；这个文件不看里面）。 */
    readonly workbench?: unknown;
}
export interface LifecycleDeps<Document extends LifecycleDocument> {
    readonly englishUI?: boolean;
    readonly codec: ZipCodec;
    /** 怎么照一批读好的内容建一份文档。每建一份叫一次（每份文档自己的戳的来源）。 */
    build(): Build<Document>;
    /** 内容的字节怎么建回 blob：格式名 → 工厂（绘制工单第 4 刀，2026-12-09；原样递给把元婴和文件库接起来的 DocumentFile）。不给、没登记的格式 = 一段字节。
     *  产品里总接线递画的那一种（ora → 画的包装），这一家不认识。 */
    readonly blobs?: BlobFactories;
    /** 新文件的「约定」和「谁写的」。 */
    readonly manifest: {
        readonly conventions: Json;
        readonly writtenBy: string;
    };
    /** 新建：往一份空的文档里放开局的东西（一个编辑器场景、一个根、根里一个方块），交回一开始站在哪一层。放的这一步不进撤销历史。 */
    seed(doc: Document): {
        readonly activePath: readonly string[];
    };
    /** 在这一份文档上跑一串命令 = 一步、进撤销（带着的单子上清掉元婴里的东西用）。被拒 = 抛，什么都没变。
     *  叫命令只经 APIRegistry 这一个门（部件引擎工单第 2 刀）：这个文件不认识它，由总接线递。 */
    runStep(doc: Document, commands: readonly ApiCall[], label: string): void;
    /** 这一份能不能装到页面上。不能 = 一句为什么（英文，同别的 Problem）。 */
    fits(doc: Document): string | null;
    /** 把一份文档装到页面上；收掉装着的那一份（没装着 = 什么都不做）。
     *  start.workbench = 包里读到的工作台的值（新建的、文件里没有的 = 不给）。交回读工作台时没读的每一条（哪里：为什么）。 */
    show(doc: Document, start: ShowStart): readonly string[];
    hide(): void;
    /** 装着的那一份的工作台的值：存、导出的时候顺手带上（交给 workbenchTenant 的客户去写）。 */
    workbench(): unknown;
    /** 工作台在容器里占哪个目录、是哪个客户。这个文件不看里面。 */
    readonly workbenchTenant: ContainerTenant;
    readonly file: HomePorts["file"] & {
        pickOpen(): Promise<Picked | null>;
    };
    readonly ask: HomePorts["ask"] & {
        /** 包里有丢掉就能开的：列给人看。true = 丢掉这些、打开。 */
        droppable(fileName: string, problems: readonly Problem[]): Promise<boolean>;
        /** 文件是上一个大版本存的，打开要转换：says = 要转的每一种，一种一段话。true = 转换并打开。不给 = 没有人可问：不打开。 */
        convert?(fileName: string, says: readonly string[]): Promise<boolean>;
        /** 整份拒开：说为什么（why = 给人的一段话，problems = 每一条）。 */
        refused(fileName: string, why: string, problems: readonly Problem[]): Promise<void>;
        /** 改名：问新的名字（now = 现在不带后缀的名字）。null = 取消。 */
        rename(now: string): Promise<string | null>;
        /** 回到文件的样子：问人（changed = 内存里改过）。revert = 回；exportFirst = 先导出一份副本再回；null = 取消。不给 = 直接回。 */
        revert?(fileName: string, changed: boolean): Promise<"revert" | "exportFirst" | null>;
        /** 加密的文档导出一份副本：加密的（默认）还是明文的。null = 取消。不给 = 加密的。 */
        exportForm?(fileName: string): Promise<"sealed" | "plain" | null>;
        /** 解除加密：问人（inLibrary = 图库里的，本机和云端都会变回明文）。不给 = 照做。 */
        decrypt?(fileName: string, inLibrary: boolean): Promise<boolean>;
    };
    /** 导出一份副本：把这份字节交给人（下载或者分享）。交回要说的一句；人取消了 = null。 */
    deliver(bytes: Uint8Array, fileName: string): Promise<string | null>;
    /** 新文档的默认名（不带后缀）。 */
    defaultName(): string;
    /** 导出的名字里的时刻。 */
    stamp(): string;
    readonly suffix: string;
    /** 报错的入口（不给 = console.error）。 */
    report?(what: string, e: unknown): void;
    /** 同步库的口（上岸表第 137 件）。不给 = 这一页没有图库。 */
    readonly library?: LibraryDeps;
    /** 此刻（毫秒；自动保存数空闲用）。不给 = Date.now。 */
    now?(): number;
    /** 撞名时加在名字后面的短码。 */
    fresh?(): string;
    /** 崩溃影子的口（库、行李牌、时刻；上岸表第 135 件）。不给 = 没有崩溃影子。 */
    readonly crash?: ShadowPorts;
    /** 注册的目录。不给 = 没有。 */
    readonly directories?: readonly RegisteredDirectory[];
    /** 装着的那一份现在的缩略图（存、导出的那一下叫，同步）。不给、交回 null = 包里不放缩略图。 */
    thumbnail?(): Thumbnail | null;
    /** 等到拍缩略图要用的东西齐了（画解开了）。导出一份副本之前等它；存不等（关页那一下的存等不了）。不给 = 不用等。不会 rejected。2026-12-30 Claude Code。 */
    thumbnailReady?(): Promise<void>;
    /** 加密的容器（上岸表第 139 件）。不给 = 这一页没有加密。 */
    readonly seal?: SealPorts;
}
export interface DocumentLifecycle {
    state(): DocumentState;
    /** 开一本账：take() = 上次取过以后 state 变过没有（改过没存那一格跟着文档变的不算，读的人自己听文档）。 */
    cursor(): {
        take(): boolean;
        close(): void;
    };
    /** 只有界面才有的动作：doc.gallery（图库页；读不了的数据 2026-12-10 搬进大纲窗，走 carriedRows / carriedToggle）。别的 doc.* 在 API 里（./api.ts 的 doc 模块），不经这里。不认识的 = 抛。 */
    act(id: string): void;
    /** 「接着改」：解开开着的这一份（硬盘上的文件；图库里的作品经同步库）。只许在人的手势里叫（doc.unlock 这个动作）。 */
    unlock(): Promise<void>;
    /** 「存一版再改」：图库里锁着的作品先存一版，成了才解锁。只许在人的手势里叫。 */
    unlockWithVersion(): Promise<void>;
    /** 「存一版」：图库里的作品复制一份（同夹、生来锁着）。 */
    saveVersion(): Promise<void>;
    /** 回到文件的样子（上岸表第 154 件）：问过人之后重读硬盘上的文件 / 图库里存着的那一份。 */
    revert(): Promise<void>;
    /** 加密保护（上岸表第 139 件）。 */
    encrypt(): Promise<void>;
    /** 解除加密。 */
    decrypt(): Promise<void>;
    /** 开机：图库挂上之后，照上次记下的打开图库里的那一份（开着的还是一笔没动的新文档才开；不问人）。 */
    reopenLast(identifier: string): Promise<void>;
    /** 图库那一头给一份加了密、解了密（卡片菜单）：开着的是它 = 跟着改。 */
    libraryCrypt(identifier: string, sealed: boolean): void;
    /** 「锁上（先不改了）」：有没存的改动先存回去，存成了才锁。 */
    lockUp(): Promise<void>;
    /** 开机：一份新文档。 */
    start(): void;
    newDocument(): Promise<void>;
    /** 选一个文件打开。要在人的手势里叫。 */
    open(): Promise<OpenOutcome | null>;
    /** 打开拿到手的一个文件（拖进来的、双击的）。 */
    openPicked(p: Picked): Promise<OpenOutcome | null>;
    /** 存 = 回家。要在人的手势里叫。null = 没轮到做（上一件没做完、一步开着、出错）。 */
    save(): Promise<SaveOutcome | null>;
    exportCopy(): Promise<void>;
    /** 改名。给了 name = 照它改、不问人；没给 = 问人（取消 = 不改）。 */
    rename(name?: string): Promise<void>;
    /** 读不了的数据（2026-12-10 从 ☰ 的面板搬进大纲窗的一页）：这一份里程序没读、原样带着的每一样，一样一行。没开着文档 = 空。 */
    carriedRows(): readonly CarriedRow[];
    /** 清掉这一行（清掉了还没存的 = 放回去）。只许在人的手势里叫。 */
    carriedToggle(id: string): Promise<void>;
    /** 开图库页。 */
    gallery(): void;
    /** 把手上这一份（还没有家的、硬盘上的文件）存进图库现在开着的夹。 */
    intoGallery(): Promise<SaveOutcome | null>;
    /** 打开图库里的一份。 */
    openFromLibrary(identifier: string): Promise<OpenOutcome | null>;
    /** 图库的自动保存：隔一会儿叫一次（一秒）；页面要到后台了叫 libraryFlush（马上落本机、不传）。 */
    libraryTick(): Promise<void>;
    libraryFlush(): Promise<void>;
    /** 图库刚挂上（开机、登录落地）：开着的是一份还没有家、一笔没动的新文档 = 让它等着安家。 */
    libraryAttached(): void;
    /** 图库那一头把一份挪了、改了名 / 把一份送进了回收站、退出了登录（identifier = null：不管是哪一份都放下）。开着的不是它 = 什么都不做。 */
    libraryMoved(from: string, to: string): void;
    libraryGone(identifier: string | null): void;
    /** 回到前台、登录落地：开着的是图库里的一份、没有没存的改动、云端有更新 = 换成云端的。 */
    libraryRefresh(): Promise<void>;
    /** 开着的这一份没同步好，人点了「处理…」：同步库弹面三选一。 */
    libraryResolve(): Promise<void>;
    /** 崩溃影子：隔一会儿叫一次（一秒）；页面要到后台了叫 shadowFlush。拍不拍、删不删由 src/app/crash-shadow.ts 定。 */
    shadowTick(): Promise<void>;
    shadowFlush(): Promise<void>;
    /** 开机：上次没存就关了、崩了留下来的帧，新的在前。 */
    leftovers(): Promise<readonly Leftover[]>;
    /** 恢复一帧：成了 = 一份新的、还没有家的、改过没存的文档。没成（人不让离开、整份拒开、出错）= 那一帧放回去。那一帧不在了 = cancelled。 */
    recover(l: Leftover): Promise<OpenOutcome | null>;
    /** 人明说丢掉一帧。 */
    forget(l: Leftover): Promise<void>;
}
/** 只有界面才有的两个动作（act 收的）。 */
export declare const INTERFACE_ACTIONS: readonly ["doc.gallery"];
/** 图库里的一份：文档多久没再写才自动存（毫秒；和老程序、画画的无地标准同一个数）。 */
export declare const LIBRARY_AUTOSAVE_IDLE_MS = 30000;
/** 整份拒开时给人的一段话：为什么打不开。refused = 起头的那一格（容器、内核的号对不上、读不出来、坏了）；没有 = 别的原因。 */
export declare function explainRefusal(problems: readonly Problem[], refused?: PackageDoor<FileSide>["cannotOpen"], englishUI?: boolean): string;
/** 要转的旧 major，一种一段话：哪一种从哪一版到哪一版、改什么（登记转换的那一方写的）。好几样东西要做同一种 = 合成一段、写明几处。 */
export declare function conversionsSaid(conversions: readonly Conversion[]): string[];
export declare function openDocumentLifecycle<Document extends LifecycleDocument>(d: LifecycleDeps<Document>): DocumentLifecycle;
