import type { Workpiece, WorkpieceComponent, WritePass } from "./core.ts";
import type { Numbers } from "./json.ts";
/** blob：不知道里面是什么的一样东西。它自己没有「整块写」的口。 */
export interface WorkpieceBlob {
    /** 格式名：这个 blob 里面是什么（"png"、"ora"）。一辈子不变。非空，不含 "/"。Blobs 不解释它（大刀第五刀第 1 节）。 */
    readonly format: string;
    /** 交出字节。调的那一下把样子定下来（之后再改不影响这一份）；等的只是编。 */
    toBytes(): Promise<Uint8Array>;
    /** 估它在内存里占多少字节（历史里的记录拿着它时算额度）。 */
    memoryBytes(): number;
    /** 再也没有人拿着它了。Blobs 叫，一个 blob 只叫一次。 */
    release(): void;
    /** 抄一份：交回一个新的、还没放进任何 Blobs 的 blob。它的样子 = 调的那一下的样子（一步开着时含这一步写的），格式名一样；
     *  之后两边各改各的，互不影响。当场交回，不等。新的那一份没有历史。不会抄 = 抛（大刀第二十三刀第 4 节）。 */
    clone(): WorkpieceBlob;
    /** 里面能改的 blob 才有。null = 里面永远不变。 */
    readonly inside: BlobInside | null;
}
/** 里面能改的 blob 守的那一份。每个口的意思和 WorkpieceComponent 的同名口一样；changes 多一条：报变了的是哪几块。 */
export interface BlobInside<R = unknown> extends Omit<WorkpieceComponent<R>, "name" | "changes"> {
    /** 第一次放进 Blobs 时叫一次。host 跟着这个 blob 走。 */
    bind(host: BlobHost): void;
    /** 同 WorkpieceComponent.changes；areas = 变了的是哪几块（这个 blob 自己的词）：不许空，可以多报，不许漏。 */
    changes(since: "step" | "publish" | "mark"): ({
        readonly areas: readonly string[];
    } & object) | null;
    /** 改里面（绘制工单第 11 刀，2026-12-10；user 12-09 批）：上面的「改里面」那条命令把参数里的 edit 原样交进来。edit 是什么意思归这种 blob 自己（它自己查、自己拒）；
     *  元婴不看。写之前照旧经 host.beforeWrite(pass, …)。交回的东西 = 那条命令交回的。没有这个口的 blob = 那条命令拒。
     *  read（绘制工单第 28 刀，2026-12-13；user 批）= 那条命令的 read 点名的另外几样东西的内容，照点名的先后，没点名 = 空的。只许读、只在这一次调用里用：
     *  不许写它们、不许留着它们或者它们里面的任何引用（读走的是值）。它们是不是自己读得懂的那一种由这种 blob 自己认、自己拒；元婴不看。
     *  buffers（绘制工单第 82 刀，2026-12-15；user 批）= 那条命令的 buffers：名字 → 数的数组（NUMBERS_KINDS 里的一种类型化数组），大块的数走这里，edit 照名字用它；没给 = 空的字典。
     *  和 read 同一条规矩：只许读、只在这一次调用里用，不许写、不许留着引用（这几个数组归记参数的手势）。哪些名字、各是哪一种、多长、里面的数对不对由这种 blob 自己认、自己拒；元婴不看。 */
    edit?(pass: WritePass, edit: unknown, read: readonly WorkpieceBlob[], buffers: {
        readonly [name: string]: Numbers;
    }): unknown;
}
/** 一种 blob 怎么新建（绘制工单第 11 刀，2026-12-10；user 12-09 批）：上面的「新建内容」那条命令照格式名找到它、把参数里的 spec 原样交进来。
 *  spec 是什么意思归这种 blob 自己（它自己查、自己拒）；元婴只存「格式名 → 这一样」的表，不看里面。交回的 blob 的 format 要等于那个格式名。 */
export interface BlobKind {
    create(spec: unknown): WorkpieceBlob;
}
/** 写之前交给核心的 where：哪一个（key）、它里面的哪一块（area；整个换 = null）。 */
export interface BlobsWriteSite {
    readonly key: string;
    readonly area: string | null;
}
export interface BlobHost {
    /** blob 里面要写之前叫：通行证对不对、写在它里面的哪一块（area，它自己的词）；记成这一步碰过的。blob 现在不在 Blobs 里 = 抛。 */
    beforeWrite(pass: WritePass, area: string, what: string): void;
    /** 我的记录不能再用了：整条历史作废。 */
    voidHistory(why: string): void;
}
export interface BlobChange {
    readonly key: string;
    readonly before: WorkpieceBlob | undefined;
    readonly after: WorkpieceBlob | undefined;
    /** before === after 时：这个 blob 自己的 changes() 报的那一份。别的时候 null。 */
    readonly inside: ({
        readonly areas: readonly string[];
    } & object) | null;
}
export interface BlobsChanges {
    readonly changed: readonly BlobChange[];
}
/** 一本账：take 交「上一次 take 到现在」写过的名字（没有 = null），交完清掉；close 之后不再记。 */
export interface BlobsCursor {
    take(): ReadonlySet<string> | null;
    close(): void;
}
type B = WorkpieceBlob;
type Val = B | undefined;
/** 一份记录：对调时这些名字放回这些 blob；这些 blob 里面各自对调这一份。 */
interface Rec {
    readonly names: Map<string, Val>;
    readonly inner: Map<B, unknown>;
}
export declare class Blobs implements WorkpieceComponent<Rec> {
    readonly name: string;
    private readonly _wp;
    private readonly _cur;
    /** 在 Blobs 里的 blob → 它的名字。 */
    private readonly _keyOf;
    /** 有人拿着的 blob → 几份。 */
    private readonly _refs;
    /** 这一步的写的日志：每个名字每一段第一次写之前是谁。 */
    private _log;
    private _marks;
    private _seg;
    /** 这一步里里面被写过的 blob。 */
    private readonly _touched;
    /** 上一次发布到现在：每个名字第一次被动之前是谁。 */
    private _pub;
    /** 上一次发布到现在里面可能变了的 blob（被写过、回到记号、对调过）。 */
    private _pubTouched;
    /** 开着的账（第二十三刀第 1 节）。 */
    private readonly _cursors;
    constructor(wp: Workpiece, name: string);
    /** 第二十三刀第 1 节：开一本「哪几个名字写过」的账。没有账开着 = 一点不多花。 */
    openCursor(): BlobsCursor;
    private _noteCur;
    get(key: string): B | undefined;
    has(key: string): boolean;
    keys(): IterableIterator<string>;
    /** 打开文件时放进去：不是一步，不进历史。有一步开着、名字已经有了、这个 blob 已经在别的名字下 = 抛。 */
    load(key: string, blob: B): void;
    /** 这个名字下放一个、换一个、拿掉（undefined）。同一个 blob 已经在别的名字下 = 抛，什么都没动。 */
    set(pass: WritePass, key: string, blob: B | undefined): void;
    private _checkPlace;
    /** 第一次放进来：认它、给它 host。 */
    private _bind;
    private _beforeInner;
    /** 名字下换人（记发布的账、数谁拿着）。先加后减，减到 0 = release。pub = false：打开文件时放进去，不进发布的账。 */
    private _put;
    private _inc;
    private _dec;
    private _recRefs;
    /** 这一步里每个名字开头是谁。 */
    private _stepBase;
    /** 最近一个记号那一刻每个名字下是谁（只列那之后换过人的；上岸表第 112 件）。 */
    private _markBase;
    markRefusal(): string | null;
    mark(): void;
    rewindTo(k: number): void;
    seal(): {
        readonly rec: Rec;
    } | null;
    swap(rec: Rec): Rec;
    bytes(rec: Rec): number;
    dispose(rec: Rec): void;
    changes(since: "step" | "publish" | "mark"): BlobsChanges | null;
}
/** 原样字节：里面永远不变。 */
export declare class RawBytes implements WorkpieceBlob {
    readonly bytes: Uint8Array;
    readonly format: string;
    readonly inside: null;
    /** 不抄。交进来之后不许再改这一份字节。format 不查（放进 Blobs 时查）。 */
    constructor(bytes: Uint8Array, format: string);
    /** 就是那一份。 */
    toBytes(): Promise<Uint8Array>;
    memoryBytes(): number;
    /** 没有要还的。 */
    release(): void;
    /** 同一份字节（它永远不变，两边共用也互不影响）。 */
    clone(): RawBytes;
}
export {};
