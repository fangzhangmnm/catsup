import { type Build, type ContainerTenant, type FileSide, type Json, type PackageDoor, type Problem, type Thumbnail, type ZipCodec } from "./document-file.ts";
import { type HomePorts, type LibraryPorts, type SaveOutcome } from "./home.ts";
import type { Picked } from "./ports.ts";
import { type LockState } from "./edit-lock.ts";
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
    /** 这一份文档里有没有带着的东西（装上的那一刻、每次看过带着的单子之后各数一次；有 = ☰ 里出「带着的东西…」）。 */
    readonly carried: boolean;
}
/** 带着的单子上给人看的一行（文件协议收尾工单第 5 刀）：label = 在哪；note = 是什么、多大、点一下会怎样；blocked = 这一行点不了的原因。 */
export interface CarriedRow {
    readonly id: string;
    readonly label: string;
    readonly note: string;
    readonly blocked: string | null;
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
/** 同步库那一侧递给文档的生命周期的口：家要的那几样（LibraryPorts），加上读、快进、叫出冲突面、开图库页。 */
export interface LibraryDeps extends LibraryPorts {
    /** 读图库里的一份（同步库在本机的那一份；本机没有就向云端要）。拿不到 = null；打不开的原因说得出 = 抛一句人话。 */
    read(identifier: string): Promise<Uint8Array | null>;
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
    readonly codec: ZipCodec;
    /** 怎么照一批读好的内容建一份文档。每建一份叫一次（每份文档自己的戳的来源）。 */
    build(): Build<Document>;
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
    runStep(doc: Document, commands: readonly {
        readonly name: string;
        readonly args?: unknown;
    }[], label: string): void;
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
        /** 整份拒开：说为什么（why = 给人的一段话，problems = 每一条）。 */
        refused(fileName: string, why: string, problems: readonly Problem[]): Promise<void>;
        /** 改名：问新的名字（now = 现在不带后缀的名字）。null = 取消。 */
        rename(now: string): Promise<string | null>;
        /** 带着的单子：列给人看（more = 没列出来的还有几样）。交回人点的那一行的 id；null = 关了。 */
        carried(fileName: string, rows: readonly CarriedRow[], more: number): Promise<string | null>;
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
}
export interface DocumentLifecycle {
    state(): DocumentState;
    /** 开一本账：take() = 上次取过以后 state 变过没有（改过没存那一格跟着文档变的不算，读的人自己听文档）。 */
    cursor(): {
        take(): boolean;
        close(): void;
    };
    /** 只有界面才有的两个动作：doc.carried（带着的单子那张面板）、doc.gallery（图库页）。别的 doc.* 在 API 里（./api.ts 的 doc 模块），不经这里。不认识的 = 抛。 */
    act(id: string): void;
    /** 「接着改」：解开开着的这个硬盘上的文件。只许在人的手势里叫（doc.unlock 这个动作）。 */
    unlock(): void;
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
    /** 带着的单子：列出这一份里程序没读、原样带着的每一样；人点一行 = 清掉（或者把清掉还没存的放回去），点完再列，直到人关掉。 */
    carriedList(): Promise<void>;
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
export declare const INTERFACE_ACTIONS: readonly ["doc.carried", "doc.gallery"];
/** 图库里的一份：文档多久没再写才自动存（毫秒；和老程序、画画的无地标准同一个数）。 */
export declare const LIBRARY_AUTOSAVE_IDLE_MS = 30000;
/** 整份拒开时给人的一段话：为什么打不开。refused = 起头的那一格（容器、内核的号对不上、读不出来、坏了）；没有 = 别的原因。 */
export declare function explainRefusal(problems: readonly Problem[], refused?: PackageDoor<FileSide>["cannotOpen"]): string;
export declare function openDocumentLifecycle<Document extends LifecycleDocument>(d: LifecycleDeps<Document>): DocumentLifecycle;
