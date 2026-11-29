import type { AssetChanges, DocumentChangeSubscription, AssetReader, AssetWorkpiece, AssetWorkpieceOptions, AssetWriter, Guid, Rule, RuleProblem, DerivedEditTimeSpec, Sources } from "../asset-workpiece/index.ts";
import { type Arg, type Call, type CommandComment, type Json } from "../undo/index.ts";
import { CommandRegistry, type CommandInfo } from "../command-registry/index.ts";
import { type CatsupFile, type FileOptions, type FileSource, type Problem } from "../catsup-file/index.ts";
import type { DependencyGraph, DepReads } from "../dependency/index.ts";
import type { InstancedObjects, InstanceTables, PartGraph, PartReads } from "../expansion/index.ts";
import type { DerivedDataPhoto, DerivedDataSubscribers } from "../../derived-data/subscribers.ts";
import type { DerivedData } from "../../derived-data/base.ts";
/** 一张登记单：一层或者一个部门交的。三样都可以没有。 */
export interface Registration {
    readonly name: string;
    /** 往登记册里登记命令。 */
    commands?(reg: CommandRegistry<AssetWriter>): void;
    /** 交规矩。derived() 在文档建好之后才叫得到东西：规矩只许把它存着，到 check 里面再叫。 */
    rules?(derived: () => DocumentDerived): readonly Rule[];
    /** 建自己的表（建的时候表自己登记进工件的名单），交回要挂到 document 上的读法：一个名字一样，document.derived.get(名字) 拿得到。
     *  dependency / parts / instances 三个名字另有带类型的读法（document.dependency 等）。两张注册单交了同一个名字 = 抛。
     *  大刀第四十七刀（edited 2026-11-26 by Claude Opus 5.5，统筹定）：以前只许交那三个名字；别的也在这里登，和命令在同一张注册单里。
     *  上岸表第 78 件（edited 2026-11-29 by Claude Fable 5.2；user 11-29 同意拿掉）：「每样东西照戳留一份」的口 src.addPerAsset 没了——肉身的派生数据继承 src/derived-data/base.ts，自己订阅变动、自己登名单。 */
    derived?(src: DerivedSource): {
        readonly [name: string]: unknown;
    };
    /** 第 62 刀（2026-11-27 Claude Opus 5.5；名字暂定）：按类型，这张注册单的derivedEditTime 列（见 AssetWorkpiece 的 DerivedEditTimeSpec），原样转给工件。两张注册单登了同一种类型 = 抛。 */
    readonly derivedEditTime?: Readonly<Record<string, DerivedEditTimeSpec>>;
    /** 按类型，这张注册单的内置列（见 AssetWorkpiece 的 builtinColumns；2026-11-28 Claude Fable 5.2），原样转给工件。两张注册单登了同一种类型 = 抛。 */
    readonly builtinColumns?: Readonly<Record<string, readonly string[]>>;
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
    readonly instances: InstanceTables;
}
export interface DocumentOptions {
    readonly sources: Sources;
    readonly registrations: readonly Registration[];
    readonly quotaBytes?: number;
    readonly devChecks?: boolean;
    readonly unstamped?: AssetWorkpieceOptions["unstamped"];
    readonly blobs?: FileOptions["blobs"];
}
export interface DocumentDoor {
    readonly blocking: readonly Problem[];
    readonly droppable: readonly Problem[];
    open(drop?: readonly string[]): Document;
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
export interface Document {
    /** joinTopHistoryStep: true（第五十九刀，转手 src/document-model/undo 的同名选项，名字暂定）= 这一笔落定时接在历史最上面那一条后面（topHistoryStep 不变，撤销一次连它一起退）；
     *  站在历史中间 / 历史空着 = 交回 { refused }，不开、什么都没跑、不抛。接着的那一笔不许改内容（改了 = 落定时抛、退回去）。 */
    beginGesture(label: string, opts: {
        readonly joinTopHistoryStep: true;
    }): void | JoinRefused;
    beginGesture(label: string, opts?: {
        readonly joinTopHistoryStep?: false;
    }): void;
    appendCommand(name: string, args?: Arg): unknown;
    modifyPreviousCommand(name: string, args?: Arg): unknown;
    insertMark(): number;
    rollbackToMark(mark: number): void;
    publishFrame(): void;
    commitGesture(): "committed" | "nothing";
    cancelGesture(): void;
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
    /** 开着的手势里现在的那张命令清单（没有手势开着 = null）。 */
    readonly gestureCommands: readonly Call[] | null;
    /** 最近一次叫命令（appendCommand / modifyPreviousCommand / runGesture 里的每一条，谁最后跑算谁）时它说了什么（第四十九刀）：冻住的，没说 = 空。
     *  下一次叫命令就换掉；那一次叫抛了 = 空；退回、重跑不碰它；不进历史、不进文件、不留清单。 */
    lastComments(): readonly CommandComment[];
    /** 把历史最上面那一条重新打开成手势（转手 src/document-model/undo 现成的 reopen；名字 user 定的，第二十四刀第 0 节）：撤掉它、照记下来的命令重跑一遍、每条后面一个记号。
     *  打开了 = true：gestureOpen 是 true，gestureCommands 就是那几条，之后照平常用（改上一条、回到记号、落定、取消）。
     *  打不开 = false，什么都没动（没有历史、最上面那一条不是命令的手势、有手势开着、被门拒了）。src/document-model/undo 抛的原样抛。
     *  取消 = 原来那一条回来（src/document-model/undo 现成的）。 */
    reopenGesture(): boolean;
    enterEditTime(guid: Guid): string | null;
    leaveEditTime(guid: Guid): void;
    editTimeThings(): Guid[];
    undo(): boolean;
    redo(): boolean;
    canUndo(): boolean;
    canRedo(): boolean;
    /** 撤销历史最上面是哪一步；没有 = null（第五十刀）。落定之后要这一步的身份就问它（commitGesture 的返回不改）。 */
    topHistoryStep(): HistoryStepId | null;
    /** 清空撤销、重做两头（第五十一刀；开机建好场景之后叫一次）。数据不动、不发布、不算作废（不叫 onBroken）。
     *  有手势开着 = 抛。之后 canUndo / canRedo = false、topHistoryStep = null；清空前的号不会再出现。 */
    clearHistory(): void;
    /** 把最上面那一步换成这一串命令重做（第五十刀；落定后改参数的小窗用）。
     *  step 不是最上面那一步 = 抛；有手势开着 = 抛；最上面那一步不是命令的手势（打不开）= 抛。
     *  新的一串和那一步记下的一字不差 = 什么都不做，交回原来的 step。
     *  新的一串跑出来什么都没变 = 原来那一步原样留着，交回 null。
     *  成了 = 新的那一步顶替原来那一步（历史里不多出一步），交回新的号；落定时发布一次。
     *  中间抛了 = 回到原来那一步还在最上面的样子，原样往外抛。lastComments() = 新的那一串里最后跑的那条说的。 */
    adjustLastGesture(step: HistoryStepId, commands: readonly Call[]): HistoryStepId | null;
    setWriteLock(fn: ((what: string) => string | null) | null): void;
    /** 锁着没有（第六十刀，名字暂定，edited 2026-11-27 by Claude Opus 5.5）：setWriteLock 交了门 = true，交 null = false。
     *  只是问；拦照旧是写入的门、落定的门、撤销重做的门各自拦，不靠问的人。 */
    readonly writeLocked: boolean;
    readonly reader: AssetReader;
    readonly dependency: DepReads;
    readonly parts: PartReads;
    readonly file: Omit<CatsupFile, "workpiece">;
    /** 派生数据的名单（转手 DerivedDataSubscribers），加上 document 另外拿着的那几行（编辑态的列、行号反查：不是 DerivedData，不上名单；上岸表第 93 件）。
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
        /** 把留着的派生数据全部扔掉（上岸表第 94 件，user 2026-11-29「加」）：名单上每一样留着的每一份、加上 document 另外拿着的那几行（行号反查）。
         *  下一次问到从头算；读的人看不出差别，只会慢（派生数据的前提二）——实例化物体的表里每一行的 id 会全部换，它的账交 null，照「全部重来」跟。
         *  和历史作废时做的是同一个动作，只是不查规矩、不叫 onBroken。哪一样抛了记下它的错、接着做下一样；交回每一样的结果（照名字排，error = null 是成了）。
         *  有一步开着时也能叫（行号反查那一行那时不动）。给公共乱走当验收用；平时没有人该叫它。 */
        rebuildAll(): readonly {
            readonly name: string;
            readonly error: unknown | null;
        }[];
    };
    /** 规矩从头查一遍（第二十二刀第 3 节）。 */
    checkRules(): readonly RuleProblem[];
    commands(): readonly CommandInfo[];
    onChanges(fn: (c: AssetChanges) => void): () => void;
    /** 开一本「哪些东西的哪里被写过」的账（工件的 subscribeChanges，want 原样往下传；第二十三刀第 2 节）。 */
    subscribeChanges(want: Parameters<AssetWorkpiece["subscribeChanges"]>[0]): DocumentChangeSubscription;
    onBroken(fn: (e: Broken) => void): () => void;
    /** 这个根的实例化物体的表（第五十二刀；一个根一张，第一次问才建，名单上一行 Instances、照片里一个根一格；根不在工件里了，下一次问别的根时放掉）。没有登记单交 instances = 抛。 */
    instances(root: Guid): InstancedObjects;
}
/** 新建一份空的文档。 */
export declare function createDocument(opts: DocumentOptions, manifest: {
    readonly conventions: Json;
    readonly writtenBy: string;
}): Document;
/** 进门检查；open 交回文档。blocking、droppable、open(drop) 的意思照文件库的 Door。 */
export declare function inspectDocument(source: FileSource, opts: DocumentOptions): Promise<DocumentDoor>;
export { STANDARD_REGISTRATIONS, STANDARD_UNSTAMPED } from "./standard.ts";
/** 历史的两个动作（命令清单的第三段；施工单「第二十一刀」第 3 节、补第 3 件）。它们不是编辑命令：是 document 的 undo / redo 两个口。 */
export declare const HISTORY_ACTIONS: readonly {
    readonly name: string;
    readonly doc: string;
}[];
