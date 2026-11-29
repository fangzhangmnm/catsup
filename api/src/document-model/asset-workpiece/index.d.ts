import { Gestures } from "../undo/index.ts";
import { DerivedList } from "../derived/index.ts";
import type { ArrayTable, ColumnInit, ColumnSpec, CommandTable, History, Json, JsonId, JsonPath, JsonTouched, TableChanges, TableTouched, WorkpieceBlob, WritePass } from "../undo/index.ts";
/** 保留的键（这一层自己写：类型、戳）。经放、插、删写不到；清单的 json 里写在它们上面的不列。 */
export declare const RESERVED_KEYS: ReadonlySet<string>;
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
 *    哪样东西 → 哪张表的哪一列（外加三个旗子：整张换了、加删过行、列有增删）/ JSON 的哪一处 / 字节块动过。不到行，不带内容，不分先后，同一处写多少次只有一笔。
 *  交出来的是按东西分好包的（一样东西一个 AssetTouched）。写的时候不跑订阅的人的代码：只记，等人来取。 */
export interface DocumentChangeSubscription {
    /** 交出来并清账（照 GUID 排好）。没有 = null。可以多报，不许漏（同底层的几本账）。只动了保留的键的东西不出现。 */
    take(): ReadonlyMap<Guid, AssetTouched> | null;
    /** 不再记。 */
    close(): void;
}
export type { JsonId, JsonPath, JsonStep, JsonTouched, TableChanges, TableTouched } from "../undo/index.ts";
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
    /** 这样东西在现在开着的这一步里，「算改过」的地方被写过没有（小刀「留着的数据照戳认」，统筹 11-26 起的名字，user 可以改）。
     *  照这一步的账答，和落定时换不换戳同一本账、同一个分法（translate 的 stamped）：开头到现在算改过的地方变了 = true；
     *  只写了不算改过的地方 = false；退回记号把那几笔退掉之后、账上没有了 = false；写了又写回去、和这一步开头一样 = false（账是比内容的，落定时也不换戳）。
     *  没有开着的步 = false。这样东西不在 = false。
     *  false 的意思（这个口的全部承诺）：这样东西算改过的那些地方，就是它的戳（_etag）说的那一份。
     *  代价：问一次 = 把这一步的账翻译一次，随这一步写过的地方涨，不随东西的多少涨；没有开着的步 = 不花。 */
    modifiedInStep(guid: Guid): boolean;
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
    addTable(pass: WritePass, guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): ArrayTable;
    removeTable(pass: WritePass, guid: Guid, domain: string): void;
    setBlob(pass: WritePass, guid: Guid, blob: WorkpieceBlob | undefined): void;
    /** 放上或者整个换成一份按范围改的字节（抄一份进去，之后改交进来的那份不影响它）。这样东西不在、类型不许带字节 = 抛，什么都没动（大刀第二十八刀，统筹 11-26 定的名字）。 */
    setBlobBytes(pass: WritePass, guid: Guid, format: string, bytes: Uint8Array): void;
    /** 从 offset 起写进 bytes。现在的字节得是按范围改的那一种，写的范围得整个在现在的长度以内；不是 / 越界 = 抛，什么都没动。 */
    writeBlobRange(pass: WritePass, guid: Guid, offset: number, bytes: Uint8Array): void;
    /** 改长度（变长补 0，变短截掉）。现在的字节得是按范围改的那一种；不是 = 抛，什么都没动。 */
    setBlobLength(pass: WritePass, guid: Guid, length: number): void;
    /** 写一条说明；value 给 undefined = 拿掉这一条（拿掉最后一条 = 这样东西没有说明了）。键叫 index_of = 抛（留给行号列的声明）。 */
    setTableNote(pass: WritePass, guid: Guid, key: string, value: string | undefined): void;
    /** 抄一样东西到一个新的 GUID：JSON、表、说明、字节（字节 = blob.clone()）；抄完两边互不影响。抄不了（字节不会抄）= 抛，什么都没动。 */
    copy(pass: WritePass, from: Guid, to: Guid): void;
}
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
export interface RuleProblem {
    readonly rule: string;
    readonly guid: Guid | null;
    readonly detail: string;
}
export interface Rule {
    readonly name: string;
    /** 它问名单上的哪几张表（可省；大刀第二十二刀第 2 节）。工件自己不看这一格；document 装到最后查：都在名单上、都承重。 */
    readonly asks?: readonly string[];
    /** reader = 现在的样子（一步开着时含这一步写的）。changes = 这一步开头到现在变了什么（why 是 "step"）；null = 从头查全部。 */
    check(reader: AssetReader, changes: AssetChanges | null): readonly RuleProblem[];
}
export declare class RuleRefusedError extends Error {
    readonly problems: readonly RuleProblem[];
    constructor(problems: readonly RuleProblem[]);
}
/** 一列里这些行（null = 全部活着的行）的每一格都指着 T 里活着的一行；不是 = 第一处的说法。 */
/** 乙 5（第五十八刀）：「这一列指着同一样东西里的哪张表」只在这一处说——行号列（type index）交回它声明的那种图元（of），别的列交回 null。
 *  落定前的规矩、写成字节的那一头、填洞都问它。 */
export declare function rowNumberTarget(spec: ColumnSpec): string | null;
/** 一种类型里不算改过的地方：只动了它们不换戳；门不让时它们照样能写。 */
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
/** 一种类型里derivedEditTime 列（第 62 刀，2026-11-27 Claude Opus 5.5；名字暂定）：从真相算得出来、只在程序开着时有的几列。
 *  在戳这件事上是普通的列（写了照样换戳；和 unstamped 两张清单互不相干）。第 66 刀起：打开文件不建，进编辑态（enterEditTime）时从真相建、出编辑态时拿掉，都不是一步。
 *  名单上按类型一行（derivedEditTime:<类型>，承重）：拍照 = photo(现在表里的这几列)，从头算 = photo(build())；两边都没有这几列 = null。 */
export interface DerivedEditTimeSpec {
    /** 这几列："<domain>.<列名>"。 */
    readonly columns: readonly string[];
    /** 从真相从头算：按 domain 交那几列（长度照那张表现在的末尾）；那张表在、登记了的列就都得交；表不在的 domain 不交。
     *  读不懂 = 一句原因（不装这几列；东西照样在）。只许读 reader 里的真相，不许读这几列自己。
     *  null = 这一样东西没有这几列（同一类型里不是每一样都有：第 62 刀第 2 步，定义里只有网格体有邻接）；不算读不懂。 */
    build(reader: AssetReader, guid: Guid): Readonly<Record<string, readonly ColumnInit[]>> | string | null;
    /** 拍照：cells(domain, 列名) = 那一列的格（没有这一列 = null）。普通的 JSON；同样的内容拍出来逐字一样。 */
    photo(reader: AssetReader, guid: Guid, cells: (domain: string, column: string) => DerivedEditTimeCells | null): Json;
}
/** 一列的格：data 照行号 × 宽；has = 带「有没有」的列每行一格，不带 = null。 */
export interface DerivedEditTimeCells {
    readonly data: ArrayLike<number>;
    readonly has: ArrayLike<number> | null;
}
export interface AssetWorkpieceOptions {
    readonly sources: Sources;
    /** 类型的名字（第八刀第 1 节：只是名字的清单；哪种类型能带什么，这一层不管）。 */
    readonly types: readonly string[];
    /** 按类型：不算改过的地方。没给 = 每一处都算改过。类型没登记、样子不对 = 构造时抛。 */
    readonly unstamped?: Readonly<Record<string, UnstampedSpec>>;
    /** 按类型：derivedEditTime 列（见 DerivedEditTimeSpec）。没给 = 没有。类型没登记、样子不对、和 unstamped 的列重了 = 构造时抛。 */
    readonly derivedEditTime?: Readonly<Record<string, DerivedEditTimeSpec>>;
    /** 按类型：内置列（"<domain>.<列名>"；user 2026-11-28 定名，Claude Fable 5.2）——这种类型的东西读不读得懂靠的那几列。
     *  这一层只管一件事：删不掉（removeColumn = 拒，和在不在编辑态无关；类型也就改不了，改类型只有删了再加一条路）。整张表拿掉不拦。
     *  不保证「一定有」：缺了由读它的那一层说读不懂。类型没登记、样子不对、和 derivedEditTime 的列重了 = 构造时抛。 */
    readonly builtinColumns?: Readonly<Record<string, readonly string[]>>;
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
    readonly derived: DerivedList;
    /** 窄的读法（大刀第四十三刀）：照戳留着的数据算的时候用，只读得到 guid 这一样东西里算改过的地方；close() 之后作废。名单那一层（document 的 derived.addPerAsset）用。 */
    narrowReader(guid: Guid): {
        readonly reader: AssetReader;
        close(): void;
    };
    /** 打开文件时放进去：不是一步，不进历史，不换戳，不发布；JSON 那一份往每本开着的账记一笔「整个加」。有一步开着 = 抛。 */
    readonly load: {
        asset(guid: Guid, doc: AssetDoc): void;
        table(guid: Guid, domain: string, rows: number, columns: readonly ColumnInit[]): void;
        blob(guid: Guid, blob: WorkpieceBlob): void;
        tableNotes(guid: Guid, notes: Readonly<Record<string, string>>): void;
    };
    /** 按类型：不算改过的地方（构造时给的那一份，冻住的）。 */
    readonly unstamped: Readonly<Record<string, UnstampedSpec>>;
    /** 第 62 刀：按类型，derivedEditTime 列名（"<domain>.<列名>"；构造时给的那一份）。写出文件的那一层照它跳过。 */
    readonly derivedEditTime: Readonly<Record<string, readonly string[]>>;
    /** 按类型，内置列名（"<domain>.<列名>"；构造时给的那一份）。 */
    readonly builtinColumns: Readonly<Record<string, readonly string[]>>;
    constructor(opts: AssetWorkpieceOptions);
    /** 门：交回原因 = 不让，null = 让。只拦算改过的（写，和改过的那一条历史的撤销重做）。
     *  它只是问话：不算改过的写也会问到它（先问门、不让才看算不算改过），所以它不许有别的动作。 */
    get gate(): ((what: string) => string | null) | null;
    set gate(g: ((what: string) => string | null) | null);
    /** 订阅「变了什么」。每次发布叫一次，交按「东西」排好的那一份（每次发布只翻译一次，几个订阅的人拿到同一个对象）。
     *  空的清单底盘不叫，这里也不叫；订阅的人抛了 = 照旧是底盘的 ListenerError（别人照样叫到）。交回退订的函数。 */
    onChanges(fn: (c: AssetChanges) => void): () => void;
    /** @internal 大刀第四十六刀开头：和 onChanges 交同一份翻译好的，只是排在这一次发布的全部订阅之后（底盘的 _onAfterListeners）。只给文档的开发检查用，不对外。 */
    _afterChanges(fn: (c: AssetChanges) => void): () => void;
    /** 有一步开着。 */
    get busy(): boolean;
    /** 进编辑态：没有一步开着才能叫（开着 = 抛）。从真相建它的派生列放进表（不是一步、不进账）；建不出来 = 不进、一列不装，交回原因。已经在 = 什么都不做。锁着的也能进。 */
    enterEditTime(guid: Guid): string | null;
    /** 出编辑态：没有一步开着才能叫。从单子拿掉，派生列从表里拿掉（不是一步、不进账）。不在 = 什么都不做。 */
    leaveEditTime(guid: Guid): void;
    /** 现在单子上有谁（照 GUID 排）。 */
    editTimeThings(): Guid[];
    /** 大刀第十六刀第 2 节、第二十三刀第 2 节：开一本「哪些东西的哪里被写过」的账。want 说要哪几栏（至少一样）：
     *  json = JSON（保留的键上的不列）；tables = 表和表的说明；blob = 字节。没要的那几个容器不开账、不花钱。
     *  四个容器各开各的账，take 时按东西并起来；表名照 <GUID>/<domain> 翻成东西和 domain（只在这个文件里拼）。 */
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
        readonly blob?: boolean;
    }): DocumentChangeSubscription;
    /** 从头查全部规矩（打开文件之后用）。 */
    problems(): readonly RuleProblem[];
}
