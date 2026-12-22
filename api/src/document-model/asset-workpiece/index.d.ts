import { Gestures } from "../undo/index.ts";
import { DerivedDataSubscribers } from "../../derived-data/subscribers.ts";
import type { BoundReferrers, OpenColumn, OpenTable } from "../undo/index.ts";
import type { CellsBefore, ArrayTable, ColumnInit, ColumnSpec, CommandTable, History, Json, JsonId, JsonPath, JsonTouched, TableChanges, TableTouched, WorkpieceBlob, WritePass } from "../undo/index.ts";
/** 保留的键（这一层自己写：类型、戳、版本不对拒读的东西）。经放、插、删写不到；清单的 json 里写在它们上面的不列。 */
export declare const RESERVED_KEYS: ReadonlySet<string>;
/** 只有一个值的 property，那一个字段的名字。 */
export declare const VALUE = "value";
/** 只有一个值的 property 的那个值；不是这个样子 = undefined。 */
export declare function valueIn(v: Json | undefined): Json | undefined;
/** 只有一个值的 property 的值的写法。 */
export declare function single(x: Json): {
    readonly value: Json;
};
/** 一个名字能不能当 property 的名字：字符串、不是保留的键、不以下划线开头。 */
export declare const isPropertyName: (name: unknown) => name is string;
/** 一样东西上版本不对拒读的东西（doc._not_read 的样子）。 */
export interface NotRead {
    readonly asset?: Json;
    readonly properties?: Readonly<Record<string, Json>>;
}
/** 这样东西上版本不对拒读的东西；没有 = undefined。 */
export declare function notReadOf(reader: AssetReader, guid: Guid): NotRead | undefined;
/** 这样东西是不是整样拒读的。 */
export declare const isNotReadAsset: (reader: AssetReader, guid: Guid) => boolean;
/** 账上一样东西的那一份（大刀第二十三刀第 2 节）。没要的那一栏是空的（json 空、tables 空、notes / blob false）。 */
export interface AssetTouched {
    /** JSON 的哪里被写过（保留的键上的不列）。 */
    readonly json: readonly JsonTouched[];
    /** domain → 那张表写过哪里（照 domain 排好）。 */
    readonly tables: ReadonlyMap<string, TableTouched>;
    /** 表的说明写过（跟着 tables 要）。 */
    readonly notes: boolean;
    /** blob 换过、拿掉过、里面被写过。 */
    readonly blob: boolean;
}
/** 一份订阅（一本账；大刀第十六刀第 2 节，第二十三刀扩到表和字节）：从订阅（或者上一次 take）到现在，哪些东西的哪里被写过。
 *  2026-11-29 edited by Claude Fable 5.2（上岸表第 76 件；user：「Subscription 可以」「元婴那边一起改名…可以」）：原来叫 AssetCursor / cursor()，纯改名，行为不变。
 *  账上最小的一笔叫 DocumentChangeAtom（user 11-29 起的名字；是概念名，没有单独的类型）= 一处「被写过」：
 *    哪样东西 → 哪张表的哪一列（外加三个旗子：整张换了、加删过行、列有增删）/ JSON 的哪一处 / 字节块动过。不带内容，不分先后，同一处写多少次只有一笔。
 *    平常不到行；订的时候要了 rows（BRep 工单第 23 刀，2026-12-22 Claude Code）= 每张表那一份多一栏 rowsTouched：这一列、这张表的死活可能动过哪几行。
 *  交出来的是按东西分好包的（一样东西一个 AssetTouched）。写的时候不跑订阅的人的代码：只记，等人来取。 */
export interface DocumentChangeSubscription {
    /** 交出来并清账（照 GUID 排好）。没有 = null。可以多报，不许漏（同底层的几本账）。只动了保留的键的东西不出现。 */
    take(): ReadonlyMap<Guid, AssetTouched> | null;
    /** 不再记。 */
    close(): void;
}
export type { JsonId, JsonPath, JsonStep, JsonTouched, RowsTouched, TableChanges, TableTouched } from "../undo/index.ts";
export type Guid = string;
export interface Sources {
    mintEtag(): string;
    now(): string;
}
/** 什么算 GUID 的样子（小写 8-4-4-4-12）：新的线里只有这一处（大刀第十八刀第 1 节；登记册、文件库都用它）。 */
export declare const isGuid: (g: unknown) => g is Guid;
export interface AssetDoc {
    readonly _type: string;
    readonly _etag: string | null;
    readonly _timestamp: string | null;
    readonly [property: string]: Json;
}
/** 读的面：谁都能拿。 */
export interface AssetReader {
    has(guid: Guid): boolean;
    guids(): IterableIterator<Guid>;
    /** 照地址读：path 从这样东西的 JSON 的根起；空的路 = 整份（大刀第二十八刀戊起 doc(guid) 拿掉了，读整份就照空的路读）。走不通（含这样东西不在）= undefined。 */
    find(guid: Guid, path: JsonPath): Json | undefined;
    domains(guid: Guid): readonly string[];
    table(guid: Guid, domain: string): ArrayTable | undefined;
    /** 谁指着这样东西的这张表的这一行：每一格叫一次 each（哪张表、哪一列、哪一行、第几个分量）。容器的反查原样转上来（行号列只指着同一样东西的表）。
     *  算谁：活着的行里、有值的格。先后没有意思。each 里不许写。写过之后马上问就是对的。
     *  代价：指着它的列数 + 交出来的格数；某一列第一次被问到时过一遍那一列（之后顺手改，不进文件、不进撤销记录）。2026-11-28 Claude Opus 5.5（九列变一列）。 */
    referrers(guid: Guid, domain: string, row: number, each: (domain: string, column: string, row: number, part: number) => void): void;
    blob(guid: Guid): WorkpieceBlob | undefined;
    /** 这样东西的表的说明；没有 = undefined。冻住的。 */
    tableNotes(guid: Guid): Readonly<Record<string, string>> | undefined;
}
/** 写的面：命令拿到的 w，和直接写的手势用的。每个写都要通行证。上面没有核心的工件、那一步、历史、手势。 */
export interface AssetWriter extends AssetReader {
    add(pass: WritePass, guid: Guid, type: string, properties?: Readonly<Record<string, Json>>): void;
    remove(pass: WritePass, guid: Guid): void;
    /** 放、插、删：意思照 JSON 组件的同名口，at 从这样东西的 JSON 的根起（空的路 = 它最上面那个字典）。
     *  这样东西不在 = 抛。头三个保留的键（_type、_etag、_timestamp）不许经这三个口写。 */
    put(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], values: readonly Json[], opts?: {
        readonly by?: string;
        readonly sub?: JsonPath;
    }): void;
    insert(pass: WritePass, guid: Guid, at: JsonPath, items: readonly Json[], opts: {
        readonly by: string;
        readonly before?: JsonId;
    }): void;
    delete(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], opts?: {
        readonly by?: string;
        readonly sub?: JsonPath;
    }): void;
    /** 清掉这样东西上版本不对拒读的 property（文件协议收尾工单第 5 刀，2026-12-04）：那包不看的内容整个拿掉，名字空出来，之后照常能写。
     *  names 里每一个都得是被拒读的东西占着的名字（一个不是 = 抛，什么都没动）。进撤销：撤了 = 那包内容原样回来、名字又被占着。整样拒读的东西不走这里（删 = remove）。 */
    deleteNotReadProperties(pass: WritePass, guid: Guid, names: readonly string[]): void;
    addTable(pass: WritePass, guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): ArrayTable;
    removeTable(pass: WritePass, guid: Guid, domain: string): void;
    setBlob(pass: WritePass, guid: Guid, blob: WorkpieceBlob | undefined): void;
    /** 放上或者整个换成一份按范围改的字节（抄一份进去，之后改交进来的那份不影响它）。这样东西不在、类型不许带字节 = 抛，什么都没动（大刀第二十八刀，统筹 11-26 定的名字）。 */
    setBlobBytes(pass: WritePass, guid: Guid, format: string, bytes: Uint8Array): void;
    /** 从 offset 起写进 bytes。现在的字节得是按范围改的那一种，写的范围得整个在现在的长度以内；不是 / 越界 = 抛，什么都没动。 */
    writeBlobRange(pass: WritePass, guid: Guid, offset: number, bytes: Uint8Array): void;
    /** 改长度（变长补 0，变短截掉）。现在的字节得是按范围改的那一种；不是 = 抛，什么都没动。 */
    setBlobLength(pass: WritePass, guid: Guid, length: number): void;
    /** 写一条说明；value 给 undefined = 拿掉这一条（拿掉最后一条 = 这样东西没有说明了）。键叫 attributes = 抛（留给每一列的声明）。 */
    setTableNote(pass: WritePass, guid: Guid, key: string, value: string | undefined): void;
    /** 抄一样东西到一个新的 GUID：JSON、表、说明、字节（字节 = blob.clone()）；抄完两边互不影响。抄不了（字节不会抄）= 抛，什么都没动。 */
    copy(pass: WritePass, from: Guid, to: Guid): void;
}
/** 开着的命令拿到的把手（元婴返工工单第 3 刀，2026-12-18 Claude Opus 5.5；提案 = ai-docs/20261218-yuanying-open-command-proposal.d.ts ②）：
 *  只绑着开的时候点名的那几样东西的表。程序返回（或者抛）之后它和从它拿到的每样东西都失效，再用 = 抛。
 *  没有：加删 asset、写 property、写 blob、写表的说明（那些照旧走文件模型 API 的命令，在开着的命令外面叫）。 */
export interface OpenTables {
    /** 这样东西的这张表；没有 = undefined。asset 不在点名的里面 = 抛。 */
    table(asset: Guid, domain: string): OpenTable | undefined;
    /** 加一张空表（0 行），交回它。asset 不在点名的里面、这种类型不带表、已经有这张表 = 抛。 */
    addTable(asset: Guid, domain: string, columns: readonly ColumnSpec[]): OpenTable;
}
export type { OpenTable, OpenColumn, BoundReferrers };
/** 一样东西在这一段里变了什么（第九刀）。可以多报，不许漏。 */
export interface AssetChange {
    /** 它那份 JSON 写过的地方，地址从这份 JSON 的根起（样子同 JsonTouched）。
     *  整份放进来、整份拿掉、整份换 = 里面有一条 at 是空的、children 是 null。
     *  头三个保留的键（_type、_etag、_timestamp）上的写不列在这里。没写过 = 空的。 */
    readonly json: readonly JsonTouched[];
    /** 它的表：domain → 那张表变了什么（样子同 TableChanges）。这一段里加的、拿掉的表不在这里，在下面两栏。 */
    readonly tables: ReadonlyMap<string, TableChanges>;
    readonly tablesAdded: readonly string[];
    readonly tablesRemoved: readonly string[];
    /** 它的表的说明变没变。 */
    readonly notes: boolean;
    /** 它带的 blob：没动 = null；整个换了（放上、拿掉、换成另一个）= replaced 是 true、areas 是空的；
     *  还是同一个、里面改了 = replaced 是 false、areas 是改了的那几块。 */
    readonly blob: {
        readonly replaced: boolean;
        readonly areas: readonly string[];
    } | null;
    /** 这一段里它有没有算改过的地方（只动了不算改过的地方 = false）。 */
    readonly stamped: boolean;
}
/** 这一段里变了的东西（第九刀）。一样东西现在在不在，自己问 reader.has()。冻住的；assets 照 GUID 排，每样东西的 tables 照 domain 排。 */
export interface AssetChanges {
    readonly why: "commit" | "cancel" | "undo" | "redo" | "frame" | "step";
    readonly assets: ReadonlyMap<Guid, AssetChange>;
}
/** 「看得见的变了」（绘制返工工单第 1 刀，2026-12-16）：一次发布的两栏合成的一份，给显示用。
 *  truth = 真相那一栏变没变（变了什么照旧听 onChanges、subscribeChanges）；participants = 不交记录的参与者的名字 → 它报的（看得见、不是真相；样子由它自己定）。 */
export interface VisibleChanges {
    readonly why: AssetChanges["why"];
    readonly truth: boolean;
    readonly participants: ReadonlyMap<string, object>;
}
export interface RuleProblem {
    readonly rule: string;
    readonly guid: Guid | null;
    readonly detail: string;
}
/** 规矩读「这一格原来的值」的口（上岸表第 112 件，2026-11-30；user 批）：guid 这样东西的 domain 表的 column 列里，
 *  changes 那一段里被动过、而且那一段开头时活着的格——行号（照行号排）和那时候的值。这张表、这一列是那一段里才有的，或者没有格被动过 = null。 */
export type RuleBefore = (guid: Guid, domain: string, column: string) => CellsBefore | null;
export type { CellsBefore };
export interface Rule {
    readonly name: string;
    /** reader = 现在的样子（一步开着时含这一步写的）。
     *  changes = 要查的那一段里变了什么（why 是 "step"）：每条命令之后 = 这条命令（最近一个记号到现在）；不是命令跑出来的一步落定前 = 这一步开头到现在。
     *  规矩可以假定那一段开头时全部规矩都成立。null = 从头查全部。before = 读那一段开头时的值（changes 是 null 时没有）。 */
    check(reader: AssetReader, changes: AssetChanges | null, before?: RuleBefore): readonly RuleProblem[];
}
export declare class RuleRefusedError extends Error {
    readonly problems: readonly RuleProblem[];
    constructor(problems: readonly RuleProblem[]);
}
/** 一列里这些行（null = 全部活着的行）的每一格要么是 −1（不指着任何一行；上岸表第 127 件），要么指着 T 里活着的一行；不是 = 第一处的说法。 */
/** 乙 5（第五十八刀）：「这一列指着同一样东西里的哪张表」只在这一处说——行号列（type index）交回它声明的那种图元（of），别的列交回 null。
 *  落定前的规矩、写成字节的那一头、填洞都问它。 */
export declare function rowNumberTarget(spec: ColumnSpec): string | null;
/** 一种类型里的一批地方（列、JSON 里的路、blob 里的块）。两处用同一个样子、各是各的清单：
 *  构造时的 unstamped = 不算改过的地方（只动了它们不换戳）；setGate 的 passes = 门不让时照样放行的地方。 */
export interface UnstampedSpec {
    /** 表里的列："<domain>.<列名>"。 */
    readonly columns?: readonly string[];
    /** JSON 里的地方：从这样东西的 JSON 的根起的一条路。一步 = 字典的键，或者 { by } = 对着 by 的清单里的每一项。至少一步；第一步不许是头三个保留的键。 */
    readonly paths?: readonly (readonly (string | {
        readonly by: string;
    })[])[];
    /** 它带的 blob 里面的哪几块。 */
    readonly areas?: readonly string[];
}
/** 一种 asset 类型能带什么（上岸表第 117 件，user 2026-11-30 批：「可以，也可以给更复杂的」）。
 *  tables = 能不能带表（连同表的说明）；blob = 能不能带内容。往不能带的类型上放 = 写的当场抛。 */
export interface AssetTypeSpec {
    readonly tables: boolean;
    readonly blob: boolean;
}
export interface AssetWorkpieceOptions {
    readonly sources: Sources;
    /** 类型的名单：名字 → 这种类型能带什么（上岸表第 117 件；第八刀到第 116 件之间只是名字的清单）。 */
    readonly types: Readonly<Record<string, AssetTypeSpec>>;
    /** 按类型：不算改过的地方。没给 = 每一处都算改过。类型没登记、样子不对 = 构造时抛。 */
    readonly unstamped?: Readonly<Record<string, UnstampedSpec>>;
    readonly commands: CommandTable<AssetWriter>;
    readonly rules?: readonly Rule[];
    readonly quotaBytes?: number;
    readonly devChecks?: boolean;
}
export declare class AssetWorkpiece {
    #private;
    readonly reader: AssetReader;
    readonly writer: AssetWriter;
    readonly gestures: Gestures<AssetWriter>;
    readonly history: History;
    /** 大刀第十七刀第 1 节：接在这个工件上的算出来的表的名单（表建的时候自己登记）。工件只拿着，不叫里面的任何东西。 */
    readonly derived: DerivedDataSubscribers;
    /** 打开文件时放进去：不是一步，不进历史，不换戳，不发布；JSON 那一份往每本开着的账记一笔「整个加」。有一步开着 = 抛。 */
    readonly load: {
        asset(guid: Guid, doc: AssetDoc): void;
        table(guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): void;
        blob(guid: Guid, blob: WorkpieceBlob): void;
        tableNotes(guid: Guid, notes: Readonly<Record<string, string>>): void;
    };
    /** 按类型：不算改过的地方（构造时给的那一份，冻住的）。 */
    readonly unstamped: Readonly<Record<string, UnstampedSpec>>;
    constructor(opts: AssetWorkpieceOptions);
    /** 门：交回原因 = 不让，null = 让。它只是问话：每一下写、落定、撤销重做都会问到它，所以它不许有别的动作。
     *  门不让时拦什么：不在放行清单里的写、动过放行清单外面的地方的落定、动过放行清单外面的地方的那一条历史的撤销重做。 */
    get gate(): ((what: string) => string | null) | null;
    /** 装门 / 拿掉门（null）。passes = 门不让时照样放行的地方（按类型，样子同 unstamped）；没给 = 一处都不放行。
     *  和「不算改过的地方」没关系：放行的地方写了照样可以换戳，不算改过的地方门不让时照样被拦（上岸表第 116 件，user 2026-11-30）。 */
    setGate(g: ((what: string) => string | null) | null, passes?: Readonly<Record<string, UnstampedSpec>>): void;
    /** 订阅「变了什么」。每次发布叫一次，交按「东西」排好的那一份（每次发布只翻译一次，几个订阅的人拿到同一个对象）。
     *  空的清单底盘不叫，这里也不叫；订阅的人抛了 = 照旧是底盘的 ListenerError（别人照样叫到）。交回退订的函数。 */
    onChanges(fn: (c: AssetChanges) => void): () => void;
    /** 订阅「看得见的变了」：一次发布里真相变了、或者有不交记录的参与者报了看得见的变化，就叫一次；排在 onChanges 的人之后。交回退订的函数。
     *  派生数据不订这个（它们的账只看真相）。 */
    onVisibleChanges(fn: (c: VisibleChanges) => void): () => void;
    /** @internal 大刀第四十六刀开头：和 onChanges 交同一份翻译好的，只是排在这一次发布的全部订阅之后（底盘的 _onAfterListeners）。只给文档的开发检查用，不对外。 */
    _afterChanges(fn: (c: AssetChanges) => void): () => void;
    /** 有一步开着。 */
    get busy(): boolean;
    /** 现在哪几样东西建着行号反查（照 GUID 排，不重）。代价 = 挂着的行号列的列数。 */
    thingsWithRowReferrers(): Guid[];
    /** 放掉这一样东西的行号反查（它名下每张表的每个行号列建着的那一份）。没有一步开着才能叫（开着 = 抛）；没建着、东西不在 = 什么都不做。 */
    releaseRowReferrers(guid: Guid): void;
    /** @internal 整个放掉（每样东西的）：document 在历史作废、全部扔掉时叫。有一步开着 = 什么都不做。
     *  行号反查不是 DerivedData、不上名单，也没有可比的照片（内容对不对由容器自己的开发检查比），所以只有这一个动作（user 11-29：收成只剩「扔掉」）。 */
    _releaseAllRowReferrers(): void;
    /** 大刀第十六刀第 2 节、第二十三刀第 2 节：开一本「哪些东西的哪里被写过」的账。want 说要哪几栏（至少一样）：
     *  json = JSON（保留的键上的不列）；tables = 表和表的说明；blob = 字节。没要的那几个容器不开账、不花钱。
     *  rows = 表那一栏还要行号（TableTouched.rowsTouched；要和 tables 一起要，单独要 = 抛）。user 2026-12-21 批的口，设计 = ai-docs/20261221-yuanying-row-level-subscription-design.md。
     *  四个容器各开各的账，take 时按东西并起来；表名照 <GUID>/<domain> 翻成东西和 domain（只在这个文件里拼）。 */
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
        readonly blob?: boolean;
        readonly rows?: boolean;
    }): DocumentChangeSubscription;
    /** 从头查全部规矩（打开文件之后用）。 */
    problems(): readonly RuleProblem[];
    /** @internal 开着的命令的程序开头叫（document 的票的 runOpen 里，在手势的 runOpen 跑着时）：交回点名的那几样东西的表的把手。
     *  close(check) 在程序返回或者抛了之后叫，check = 程序没抛（开发检查对账；对不上 = 抛）。assets 不是一串 GUID = 抛。 */
    _openTables(pass: WritePass, assets: readonly Guid[]): {
        readonly tables: OpenTables;
        close(check: boolean): void;
    };
}
