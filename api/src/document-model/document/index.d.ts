import { AssetWorkpiece, type OpenTables, type AssetChanges, type VisibleChanges, type AssetDoc, type DocumentChangeSubscription, type AssetReader, type AssetWorkpieceOptions, type AssetWriter, type Guid, type Rule, type RuleProblem, type Sources } from "../asset-workpiece/index.ts";
import { type Arg, type Call, type ColumnInit, type CommandComment, type BlobKind, type StepParticipant, type WorkpieceBlob } from "../undo/index.ts";
import { CommandRegistry } from "../command-registry/index.ts";
import { type CheckpointDifference, type CheckpointPin } from "../checkpoint/index.ts";
import type { DependencyGraph, DepReads } from "../dependency/index.ts";
import type { Occurrences, OccurrenceTables, PartGraph, PartReads } from "../expansion/index.ts";
import type { DerivedDataPhoto, DerivedDataSubscribers } from "../../derived-data/subscribers.ts";
import type { DerivedData } from "../../derived-data/base.ts";
import type { Version } from "../../backward-compatibility/index.ts";
/** 一张登记单：一层或者一个部门交的。三样都可以没有。 */
export interface Registration {
    readonly name: string;
    /** 往登记册里登记命令。definitions = 各家交的定义收成的那一张表（2026-12-09 加：部件的命令要知道哪些 property 只认定义上的）。 */
    commands?(reg: CommandRegistry<AssetWriter>, definitions: Definitions): void;
    /** 交规矩。derived() 在文档建好之后才叫得到东西：规矩只许把它存着，到 check 里面再叫。 */
    rules?(derived: () => DocumentDerived): readonly Rule[];
    /** 建自己的表（建的时候表自己登记进工件的名单），交回要挂到 document 上的读法：一个名字一样，document.derived.get(名字) 拿得到。
     *  dependency / parts / instances 三个名字另有带类型的读法（document.dependency 等）。两张注册单交了同一个名字 = 抛。
     *  大刀第四十七刀（edited 2026-11-26 by Claude Opus 5.5，统筹定）：以前只许交那三个名字；别的也在这里登，和命令在同一张注册单里。
     *  上岸表第 78 件（edited 2026-11-29 by Claude Fable 5.2；user 11-29 同意拿掉）：「每样东西照戳留一份」的口 src.addPerAsset 没了——肉身的派生数据继承 src/derived-data/base.ts，自己订阅变动、自己登名单。 */
    derived?(src: DerivedSource): {
        readonly [name: string]: unknown;
    };
    /** 这一家定义的 property：名字 → 它的定义现在的号（上岸表第 171 件，user 2026-12-04：「谁定义谁交号」，不要中心的一张表）。
     *  给 property 定意思的那一家交（照它办事的那一家，不一定是写它的那一家）；定义写在那一家自己的文件里、名字常量旁边。
     *  没有人定义的 property 是公共的：没有号，谁都能读写。两张登记单定义了同一个名字 = 抛。文档的口只把它们收成一张表交出去，不比号。 */
    readonly properties?: Readonly<Record<string, Version>>;
    /** 这一家登记的几何类型：名字 → 现在的号。两张登记单交了同一个名字 = 抛。 */
    readonly geometryTypes?: Readonly<Record<string, Version>>;
    /** 这一家定义的 property 里只认定义上的那几个（2026-12-09，修改器收尾，试行）：部件的覆盖里写了不起作用，所以写覆盖的命令（document.part.add、document.part.set_property）拒。
     *  只许列自己 properties 里有的名字。文件里已经写在覆盖里的照样带着、不读（不替人删）。 */
    readonly definitionOnly?: readonly string[];
    /** 这一家交的「格式名 → 这种 blob 怎么新建」（绘制工单第 11 刀，2026-12-10；user 12-09 批）：document.asset.create_blob 照格式名找。
     *  元婴只把各家交的收成一张表、照格式名找，不看 blob 里面。两张登记单交了同一个格式名 = 抛。 */
    readonly blobKinds?: Readonly<Record<string, BlobKind>>;
    /** 读好的一样东西进门（文件协议收尾，2026-12-04）：放进工件之前，这一家可以把它整理成自己的规矩收得下的样子——只许补声明里没写的、挪声明里不认识的，
     *  不许改人写的值——交回整理过的那一份和要对人说的事（document.doorNotes 交出去）。不用整理 = null。照登记单的先后一家一家过。
     *  现在只有几何类型交：列的继承规则没写的照默认表补上。 */
    atDoor?<A extends LoadedAsset>(asset: A): {
        readonly asset: A;
        readonly notes: readonly DoorNote[];
    } | null;
}
/** 进门时要对人说的一件事（一小块普通数据：代号、哪样东西、几个字段）。 */
export type DoorNote = {
    readonly code: string;
    readonly guid: Guid;
    readonly [k: string]: string | number;
};
/** 各家交的定义收成的一张表：有定义的 property、登记过的几何类型，各自现在的号。 */
export interface Definitions {
    readonly properties: Readonly<Record<string, Version>>;
    readonly geometryTypes: Readonly<Record<string, Version>>; /** 只认定义上的 property（Registration.definitionOnly 收起来的）。 */
    readonly definitionOnly: ReadonlySet<string>; /** 格式名 → 这种 blob 怎么新建（Registration.blobKinds 收起来的）。 */
    readonly blobKinds: Readonly<Record<string, BlobKind>>;
}
/** 表建在什么上面：读的面、开账、听发布、名单。就是部件图、依赖图收的那个 src。 */
export interface DerivedSource {
    readonly reader: AssetReader;
    subscribeChanges(want: Parameters<AssetWorkpiece["subscribeChanges"]>[0]): DocumentChangeSubscription;
    onChanges(fn: (c: AssetChanges) => void): () => void;
    readonly derived: DerivedDataSubscribers;
}
/** 自带的三张登记单交出来的读法。 */
export interface DocumentDerived {
    readonly dependency: DependencyGraph;
    readonly parts: PartGraph;
    readonly occurrences: OccurrenceTables;
}
export interface DocumentOptions {
    readonly sources: Sources;
    /** 有哪些 asset 类型、每种能不能带表、能不能带内容（标准的那一份 = STANDARD_TYPES；上岸表第 117 件）。 */
    readonly types: AssetWorkpieceOptions["types"];
    readonly registrations: readonly Registration[];
    readonly quotaBytes?: number;
    readonly devChecks?: boolean;
    readonly unstamped?: AssetWorkpieceOptions["unstamped"];
}
/** 建文档时放进去的一样东西（读好的内容）：它的 JSON、表、表的说明、内容。 */
export interface LoadedAsset {
    readonly guid: Guid;
    readonly doc: AssetDoc;
    readonly domains: ReadonlyMap<string, {
        readonly rows: number;
        readonly columns: readonly ColumnInit[];
    }>;
    readonly notes: Readonly<Record<string, string>> | null;
    readonly blob: WorkpieceBlob | null;
}
/** 建文档时有一样东西放不进去：guid 是哪一样，cause 是工件说的原因。什么都没建。 */
export declare class DocumentLoadError extends Error {
    readonly guid: Guid;
    constructor(guid: Guid, cause: unknown);
}
/** 整条历史作废了（第 4 节）：谁、为什么；derived = 名单的 rebuildAll() 交回的那一份（error = null 是重算成了）；规矩从头查出来的。 */
export interface Broken {
    readonly who: string;
    readonly why: string;
    readonly derived: readonly {
        readonly name: string;
        readonly error: unknown | null;
    }[];
    /** 规矩从头查出来的；查的时候抛了 = null（错在 problemsError），不拿空的冒充「没有问题」。 */
    readonly problems: readonly RuleProblem[] | null;
    /** 规矩从头查时抛的错；查成了 = null。 */
    readonly problemsError: unknown | null;
}
/** 撤销历史里一步的身份（第五十刀，user 1.774 定名，暂定）：一个数，每落定一步给一个新的；只在内存里有意义，不进文件。同一步撤销再重做回来，还是原来的号。 */
export type HistoryStepId = number;
/** 接在最上面那一条后面被拒的两种（第五十九刀转手 src/document-model/undo 现成的；名字暂定）：站在历史中间 / 历史空着。 */
export type JoinRefused = {
    readonly refused: "notAtHistoryTop" | "historyEmpty";
};
/** 票：开着的这一步（绘制返工工单第 6 刀，2026-12-16 Claude Opus 5.5；user 12-16：「那我们也加上去」「票也批」）。
 *  往这一步里加命令、立记号、退回、发布一帧、落定、取消的口只长在它身上，文档上没有：一步开着时，只有拿着票的人（开这一步的人）插得进来。
 *  beginGesture / reopenGesture 交给开的人。这一步结束之后（落定、取消、没收尾整步取消）再用 = 抛，什么都没动，碰不到后来开的那一步。 */
export interface DocumentGesture {
    /** 这一步还开着。落定被门拒了 = 照旧开着。 */
    readonly open: boolean;
    appendCommand(name: string, args?: Arg): unknown;
    /** 开着的命令（元婴返工工单第 3 刀，2026-12-18；名字是工作叫法）：跑一段递进来的程序，程序拿到点名的那几样东西的表的把手（OpenTables）。
     *  别的和 appendCommand 一样：跑完查规矩、算一条命令（insertMark() 多一）；抛了 = 回到这一条之前、原样往外抛。
     *  程序里面不许再叫命令、不许动这一步、不许读派生数据（抛）；交回 thenable = 抛。 */
    runOpen<T>(assets: readonly Guid[], program: (tables: OpenTables) => T): T;
    insertMark(): number;
    rollbackToMark(mark: number): void;
    publishFrame(): void;
    /** 向这一步登记一个不交记录的参与者（合同 = src/document-model/undo 的 StepParticipant；绘制返工工单第 1 刀）：它不是真相，不进历史；
     *  跟着这一步的记号走（立了记号、回到记号时被叫），落定之前被问「收尾了吗」，这一步结束时离开名册。名字重了 = 抛。
     *  有参与者没收尾就落定 = 这一步不落定、整步取消，commit 抛 UnfinishedParticipantError。 */
    registerParticipant(p: StepParticipant): void;
    /** 不跑命令，立一个记号（之后 insertMark() 多一）。参与者的样子是照记号记的：
     *  两条命令之间只有参与者变了时，叫的人立这个记号，之后才退得回这一刻。 */
    mark(): number;
    commit(): "committed" | "nothing";
    cancel(): void;
}
export interface Document {
    /** 开一步，交回票。joinTopHistoryStep: true（第五十九刀，转手 src/document-model/undo 的同名选项，名字暂定）= 这一笔落定时接在历史最上面那一条后面（topHistoryStep 不变，撤销一次连它一起退）；
     *  站在历史中间 / 历史空着 = 交回 { refused }，不开、什么都没跑、不抛。接着的那一笔不许改内容（改了 = 落定时抛、退回去）。 */
    beginGesture(label: string, opts: {
        readonly joinTopHistoryStep: true;
    }): DocumentGesture | JoinRefused;
    beginGesture(label: string, opts?: {
        readonly joinTopHistoryStep?: false;
    }): DocumentGesture;
    /** joinTopHistoryStep 同 beginGesture：被拒 = 交回 { refused }，一条命令都没跑。 */
    runGesture(commands: readonly Call[], opts: {
        readonly label?: string;
        readonly joinTopHistoryStep: true;
    }): unknown[] | JoinRefused;
    runGesture(commands: readonly Call[], opts?: {
        readonly label?: string;
        readonly joinTopHistoryStep?: false;
    }): unknown[];
    readonly gestureOpen: boolean;
    /** 照名字查开着的这一步的名册。没有这个名字、没有手势开着 = undefined。 */
    stepParticipant(name: string): StepParticipant | undefined;
    /** 最近一次叫命令（appendCommand / runGesture 里的每一条、runOpen，谁最后跑算谁；runOpen 什么都不说）时它说了什么（第四十九刀；runOpen 那一句 = 元婴返工工单第 4 刀）：冻住的，没说 = 空。
     *  下一次叫命令就换掉；那一次叫抛了 = 空；退回不碰它；不进历史、不进文件、不留清单。 */
    lastComments(): readonly CommandComment[];
    /** 把历史最上面那一条重新打开成手势（转手 src/document-model/undo 现成的 reopen；名字 user 定的，第二十四刀第 0 节）：撤掉它，开一个空的手势——
     *  样子 = 那一步做之前，insertMark() = 0；不重跑任何东西（手势工单，2026-12-15）。
     *  打开了 = 交回票：之后照平常用（加命令、回到记号、落定、取消）。取消、落定出来没有换成新的一步 = 原来那一条原样回来（还是原来的号）。
     *  打不开 = null，什么都没动（没有历史、最上面那一条不是手势落定的、有手势开着、被门拒了）。src/document-model/undo 抛的原样抛；
     *  抛的时候手势已经开了（撤的那一下订阅的人抛了）= 票交不出去，所以先取消（原来那一条回来）再抛，不留一步没有主人的。 */
    reopenGesture(): DocumentGesture | null;
    thingsWithRowReferrers(): Guid[];
    releaseRowReferrers(guid: Guid): void;
    undo(): boolean;
    redo(): boolean;
    canUndo(): boolean;
    canRedo(): boolean;
    /** 撤销历史最上面是哪一步；没有 = null（第五十刀）。落定之后要这一步的身份就问它（commit 的返回不改）。 */
    topHistoryStep(): HistoryStepId | null;
    /** 清空撤销、重做两头（第五十一刀；开机建好场景之后叫一次）。数据不动、不发布、不算作废（不叫 onBroken）。
     *  有手势开着 = 抛。之后 canUndo / canRedo = false、topHistoryStep = null；清空前的号不会再出现。 */
    clearHistory(): void;
    /** 把最上面那一步换成这一串命令重做（第五十刀；落定后改参数的小窗用）。
     *  step 不是最上面那一步 = 抛；有手势开着 = 抛；最上面那一步不是手势落定的（打不开）= 抛。
     *  新的一串跑出来什么都没变 = 原来那一步原样留着，交回 null。
     *  成了 = 新的那一步顶替原来那一步（历史里不多出一步），交回新的号；落定时发布一次。
     *  中间抛了 = 回到原来那一步还在最上面的样子，原样往外抛。lastComments() = 新的那一串里最后跑的那条说的。 */
    adjustLastGesture(step: HistoryStepId, commands: readonly Call[]): HistoryStepId | null;
    /** 装写入的门 / 拿掉（null）。passes = 门不让时照样放行的地方（按类型，样子同 unstamped）；没给 = 一处都不放行。
     *  哪些地方放行由装门的那一层定，和「不算改过的地方」没关系（上岸表第 116 件，user 2026-11-30）。 */
    setWriteLock(fn: ((what: string) => string | null) | null, passes?: AssetWorkpieceOptions["unstamped"]): void;
    /** 锁着没有（第六十刀，名字暂定，edited 2026-11-27 by Claude Opus 5.5）：setWriteLock 交了门 = true，交 null = false。
     *  只是问；拦照旧是写入的门、落定的门、撤销重做的门各自拦，不靠问的人。 */
    readonly writeLocked: boolean;
    /** 各家登记单交的定义收成的一张表：有定义的 property、登记过的几何类型，各自现在的号（上岸表第 171 件）。这里不比号；谁要比去问 src/backward-compatibility。 */
    readonly definitions: Definitions;
    /** 建这份文档时，读好的内容进门那一下各家说的事（列的继承规则照默认补上了、带着不认识的键……）。空的 = 没什么可说。建好之后不再变。 */
    readonly doorNotes: readonly DoorNote[];
    readonly reader: AssetReader;
    readonly dependency: DepReads;
    readonly parts: PartReads;
    /** 检查点（上岸表第 116 件；名字 user 2026-11-30 定）：建文档的那一刻是第一个检查点。
     *  dirty = 现在和检查点比有没有东西不一样（只动了不算改过的地方不算）；differences() = 哪些东西不一样；
     *  pin() = 钉一份等回话的，交回这一刻要带走的东西；confirm(pin) = 成了，检查点挪到钉的那一刻；discard(pin) = 没成，不动。 */
    readonly checkpoint: {
        readonly dirty: boolean;
        readonly pending: CheckpointPin | null;
        differences(): readonly CheckpointDifference[];
        pin(): CheckpointPin;
        confirm(pin: CheckpointPin): void;
        discard(pin: CheckpointPin): void;
    };
    /** 派生数据的名单（转手 DerivedDataSubscribers）。元婴的行号反查不是 DerivedData，不在这张名单上、没有照片（上岸表第 93、95 件）。
     *  list / photos 两样都交、照名字排；photos = 每一行拍两张（第二十二刀第 3 节）。
     *  add（大刀第四十三刀）：肉身自己的派生数据建的时候登记进同一张名单（只收 DerivedData），devChecks 开着时每次发布照样比。 */
    readonly derived: {
        list(): readonly {
            readonly name: string;
            readonly fault: {
                readonly error: unknown;
            } | null;
        }[];
        photos(): readonly DerivedDataPhoto[];
        /** 登记一样派生数据（它建的时候自己叫）。名字重了 = 抛。交回拿掉这一行的函数。 */
        add(derived: DerivedData<any, any>): () => void;
        /** 照名字拿注册单的 derived 钩子交回的那一样（大刀第四十七刀）。没有这个名字 = 抛。类型归用的人那一头。 */
        get(name: string): unknown;
        /** 把留着的派生数据全部扔掉（上岸表第 94 件，user 2026-11-29「加」）：名单上每一样留着的每一份；元婴的行号反查顺手整个放掉（不进交回的结果）。
         *  下一次问到从头算；读的人看不出差别，只会慢（派生数据的前提二）——occurrence 的表里每一行的 id 会全部换，它的账交 null，照「全部重来」跟。
         *  和历史作废时做的是同一个动作，只是不查规矩、不叫 onBroken。哪一样抛了记下它的错、接着做下一样；交回每一样的结果（照名字排，error = null 是成了）。
         *  有一步开着时也能叫（行号反查那一行那时不动）。给公共乱走当验收用；平时没有人该叫它。 */
        rebuildAll(): readonly {
            readonly name: string;
            readonly error: unknown | null;
        }[];
    };
    /** 规矩从头查一遍（第二十二刀第 3 节）。 */
    checkRules(): readonly RuleProblem[];
    /** 登记了的命令的名字（照登记的先后）。每条命令对外怎么叫（说明、参数的 schema）不归这里：那是 API 的事（src/systems/api；部件引擎工单第 2 刀，2026-12-05）。 */
    commandNames(): readonly string[];
    onChanges(fn: (c: AssetChanges) => void): () => void;
    /** 「看得见的变了」：一次发布里真相变了、或者有不交记录的参与者报了看得见的变化，就叫一次（绘制返工工单第 1 刀）。给显示用；派生数据的账不看它。 */
    onVisibleChanges(fn: (c: VisibleChanges) => void): () => void;
    /** 开一本「哪些东西的哪里被写过」的账（工件的 subscribeChanges，want 原样往下传；第二十三刀第 2 节）。 */
    subscribeChanges(want: Parameters<AssetWorkpiece["subscribeChanges"]>[0]): DocumentChangeSubscription;
    onBroken(fn: (e: Broken) => void): () => void;
    /** 这个根的实例化物体的表（第五十二刀；一个根一张，第一次问才建，名单上一行 Instances、照片里一个根一格；根不在工件里了，下一次问别的根时放掉）。没有登记单交 instances = 抛。 */
    occurrences(root: Guid): Occurrences;
}
/** 建一份文档。contents 没给 = 空的；给了 = 照这批读好的内容建（不查规矩：要查的人建完叫 checkRules()）。
 *  有一样东西放不进去 = 抛 DocumentLoadError（带着是哪一样），什么都没建。建完的这一刻是第一个检查点。 */
export declare function createDocument(opts: DocumentOptions, contents?: Iterable<LoadedAsset>): Document;
export { STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED } from "./standard.ts";
export type { OpenTables, OpenTable, OpenColumn, BoundReferrers } from "../asset-workpiece/index.ts";
export type { CheckpointDifference, CheckpointPin } from "../checkpoint/index.ts";
