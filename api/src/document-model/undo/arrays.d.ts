import type { WorkpieceComponent, Workpiece, WritePass } from "./core.ts";
import { type Json } from "./json.ts";
/** 列的种类（attribute-unit，上岸表第 97 件；user 2026-11-29 定的七种和名字。edited 2026-11-29 by Claude Fable 5.2）。
 *  一列是哪一种，写在这一列自己的声明（ColumnSpec.type）里；一格多大由种类定，不另写：
 *    bool = 一个字节，0 或 1；enum = 一个字节，数是 names 里的第几个；index = 32 位整数，别的表的行号（of）；
 *    float_with_unit / generic_float = 64 位浮点，有限的数；int_with_unit / generic_int = 32 位整数。
 *  带量纲的数（float_with_unit / int_with_unit）必须写 unit；无量纲也是明写的一句单位。generic 的两种是序号、句柄这类，不带单位。
 *  容器只查声明的样子（哪种带哪几栏），不解释 of、unit：原样带着、原样交出来。unit 是不是度量衡小库登记过的，由 src/document-model/attribute-unit 的规矩查。
 *  声明建了就不改：换单位、换种类没有直接改写的路。
 *  第八种 "unknown" = 不认识的种类（2026-12-04）：文件里那个种类的词这个程序不认识。一格多大看声明里的 store；词本身在 unknown_fields.type 里。
 *    容器照存法带着它、照常维护行，不解释它的数。 */
export type ColumnType = "bool" | "enum" | "index" | "float_with_unit" | "int_with_unit" | "generic_float" | "generic_int" | "unknown";
/** 认识的七种（"unknown" 之外的）。 */
export type KnownColumnType = Exclude<ColumnType, "unknown">;
/** 一格怎么存（文件里那个数组自己写着的那四种）。只有不认识的种类要在声明里写它；认识的种类存法由种类定。 */
export type ColumnStore = "f64" | "i32" | "u8" | "bool";
export interface ColumnSpec {
    readonly name: string;
    readonly type: ColumnType;
    /** 只在 type 是 "unknown" 时有，而且必须有：这一列的数怎么存。 */
    readonly store?: ColumnStore;
    /** 只在 type 是 "index" 时有，而且必须有：这一列的数是哪一种东西的行号。非空的字符串。容器不解释它，原样带着、原样交出来。 */
    readonly of?: string;
    /** 只在 type 是 "float_with_unit" / "int_with_unit" 时有，而且必须有：单位那句话。非空的字符串。容器不解释它。 */
    readonly unit?: string;
    /** 只在 type 是 "enum" 时有，而且必须有：几号是什么名字（第 i 个 = 数 i 的名字）。1..256 个、非空、不重复。格里的数必须小于它的长度。 */
    readonly names?: readonly string[];
    readonly tuple_size?: number;
    /** 列的继承规则（上岸表第 114 件，user 2026-11-30 批）：几行并成一行、凭空挨着长出来时这一列的值怎么取。哪种列都可以带；容器只查样子、原样带着，不解释。
     *  要不要必须带，由几何类型的规矩定（mesh 的四张表上除了真相列都必须带）。 */
    readonly inheritance?: ColumnInheritance;
    /** 一格是凭空来的、没有人给值时填什么（列的默认值工单，user 2026-12-17）：一个数组，长度 = 宽。每个分量和格子里存的是同一种数（bool 写 0 / 1，enum 写第几个名字的号，行号列只许 −1）；
     *  null = 这一格凭空时是 NaN（「没有」），只许写在存小数的两种列上。只在一格出生、没有人给值的那一下用；之后格子里存的就是那个数。
     *  建列时可以不写 = 容器照类型补上（defaultValueByType）；容器交出来的声明（columns()）一定带着。 */
    readonly default_value?: DefaultValue;
    /** 带着的键（2026-12-04）：这一列的声明里程序没读懂的键和值（一本 JSON 的字典），原样带着、原样交出来，容器不解释。
     *  type 是 "unknown" 时必须有 unknown_fields.type = 文件里写的那个种类的词（非空的字符串，不是认识的七种之一）。 */
    readonly unknown_fields?: {
        readonly [key: string]: Json;
    };
}
/** 声明里的 default_value：普通 JSON，一个分量一个有限的数，或者 null（= NaN）。 */
export type DefaultValue = readonly (number | null)[];
/** 列的继承规则的四栏（上岸表第 114 件；第四栏 = 绘制工单第 3 刀，2026-12-09，user 批；grown 收成两个词 = 列的默认值工单第 3 刀，2026-12-17，user 批；样子 = 绘制工单第 1 刀的数据契约那一页第二、五节）。
 *  merge：几行并成一行时取谁——all = 都有才算（都不是 0 才留第一个，不然取头一个是 0 的）/ any = 有一个就算 / first = 取第一个 / same = 一样才留、不一样填默认值。
 *  grown：凭空挨着长出来时——default_value = 填这一列的 default_value / neighbour = 跟旁边（照抄挨着的那一个；没有旁边 = 填 default_value）。
 *  differ：并的时候几行的值不一样要不要说一声——say / quiet。
 *  interpolation：夹在几个之间时——linear = 按各占多少混（只许写在存小数的两种列上）/ nearest = 取占得最多的那一个（一样多 = 先写的）。 */
export interface ColumnInheritance {
    readonly merge: "all" | "any" | "first" | "same";
    readonly grown: "default_value" | "neighbour";
    readonly differ: "say" | "quiet";
    readonly interpolation: "linear" | "nearest";
}
/** 继承规则的样子对不对：对 = null，不对 = 原因。type = 这一列的种类（给了才查「只许写在存小数的两种列上」的 linear）。几何类型整理进门的表时也问它。 */
export declare function inheritanceProblem(x: unknown, type?: ColumnType): string | null;
/** 写之前交给核心的 where：这一下写在哪张表的哪一列。不是对着一列的写 = column 是 null。 */
export interface ArraysWriteSite {
    readonly table: string;
    readonly column: string | null;
}
export interface ReadonlyNumbers {
    readonly length: number;
    readonly [i: number]: number;
}
export interface ColumnInit {
    readonly spec: ColumnSpec;
    readonly data: ArrayLike<number>;
}
/** 声明没写 default_value 时照类型补什么：行号列 −1（不指着任何一行），别的 0。凭空时是「没有」（null）的列得自己写，不从别的栏里猜。
 *  「补什么」全仓只写在这里：容器整理声明、打开文件进门、加列的命令都问它。宽不是 1..64 的整数 = null（声明本身不对，留给容器拒）。 */
export declare function defaultValueByType(spec: Pick<ColumnSpec, "type" | "tuple_size">): DefaultValue | null;
/** default_value 的样子对不对：对 = null，不对 = 原因。spec 别的几栏先查过是对的。几何类型整理进门的表时也问它。 */
export declare function defaultValueProblem(x: unknown, spec: ColumnSpec): string | null;
/** 一格是凭空来的（加列时已经在的每一行；加行时没给值的列；继承规则说「填默认值」的时候）填什么：这一列的 default_value，宽度个数（null = NaN）。
 *  要知道空格填什么的都问它，不自己照类型判。声明没写（还没进过容器的）= 照类型补的那一份。
 *  （grown: "neighbour" 的列容器照旧填它：「旁边」是谁容器不知道，跟旁边由知道的那一层给值。） */
export declare function cellFromNothing(spec: Pick<ColumnSpec, "type" | "tuple_size" | "default_value">): readonly number[];
/** 一列里被动过的格原来的值（Arrays.cellsBefore 交的；上岸表第 112 件）。rows 照行号排；values 一行 width 个数。 */
export interface CellsBefore {
    readonly rows: Int32Array;
    readonly values: ReadonlyNumbers;
    readonly width: number;
}
export interface TableChanges {
    readonly rows: Int32Array;
    readonly added: Int32Array;
    readonly removed: Int32Array;
    readonly columns: readonly string[];
    readonly columnsAdded: readonly string[];
    readonly columnsRemoved: readonly string[];
    /** 落定时填洞搬过的行，一对一对：[从哪一行, 到哪一行, …]。只在落定之后那一次发布里有；撤销、重做不带（照 rows / added / removed 读）。 */
    readonly moved?: Int32Array;
}
/** 成批直接改的视图（ArrayTable.touch 交出来的）。 */
export interface TouchView {
    readonly column: string;
    readonly width: number;
    /** 声明的行：去过重，照给的先后。每次读交回同一个数组，调的人不许改它（表的账不靠这一份）。 */
    readonly rows: Int32Array;
    readonly valid: boolean;
    /** 可以直接写的整列（end × width 个数）。只许写 rows 里的行。失效之后读它 = 抛。 */
    readonly data: Float64Array;
}
/** 账上一张表的那一份（第二十三刀第 1 节）。 */
export interface TableTouched {
    /** 整张加了、拿掉了、换了（打开文件放进来的也算）：true = 整张重新看。 */
    readonly whole: boolean;
    /** 活着的行变了（加行、删行；回到记号 / 对调换了活不活的也算）：true = 每一列都当变了。 */
    readonly rows: boolean;
    /** 列加了、删了（删了又加回一个同名的也算）。 */
    readonly columnsChanged: boolean;
    /** 写过的列的名字：去过重、照字符串排好。 */
    readonly columns: readonly string[];
    /** 哪几行（BRep 工单第 23 刀）。只有订了行号的账才有；whole 或 columnsChanged 是 true 时没有（整张重看）。 */
    readonly rowsTouched?: RowsTouched;
}
/** 账上一张表动过的行。可以多报，不许漏；只交行号，不交旧值、新值、先后。行号可能已经不活、可能在表的末尾之外。
 *  一个行号前后可以是两个不同的元素（填洞把末尾的行搬进洞里，删掉的号以后再发）：拿到一行 = 照现在的表把留着的、关于这一行的东西整行重看一遍。
 *  只报这一行自己的格和死活：点挪了，指着它的边那一行没被写 = 不报。 */
export interface RowsTouched {
    /** 这一列可能写过的行：升序、不重。columns 里有这一列而这里交 null = 太多了（或者说不出是哪几行），整列重看。columns 里没有的列 = 空的。 */
    cells(column: string): Int32Array | null;
    /** 死活可能变过的行：升序、不重。rows 是 true 而这里是 null = 整张重看。rows 是 false = 空的。新活过来的行每一列都要看（不另在 cells 里报）。 */
    readonly alive: Int32Array | null;
}
/** 一本账：take 交「上一次 take 到现在」写过的（没有 = null），交完清掉；close 之后不再记。 */
export interface ArraysCursor {
    take(): ReadonlyMap<string, TableTouched> | null;
    close(): void;
}
/** 一本订了行号的账里，一列（或者一张表的死活）攒的行号。可以重复，取账时才排好去重；过了门槛就停（full）。 */
declare class RowPile {
    #private;
    constructor(tab: Tab);
    add(r: number): void;
    addMany(rows: Int32Array): void;
    /** 升序、不重的一份；太多 = null。交出去之后这一堆不再用。 */
    sorted(): Int32Array | null;
}
export interface ArraysChanges {
    readonly tables: ReadonlyMap<string, TableChanges>;
    readonly tablesAdded: readonly string[];
    readonly tablesRemoved: readonly string[];
}
type Typed = Float64Array | Int32Array | Uint8Array;
interface Col {
    readonly spec: ColumnSpec;
    readonly w: number;
    data: Typed;
    readonly tab: Tab; /** 写之前交给核心的 where。 */
    readonly site: ArraysWriteSite; /** 按行的号，一种账一条（这一步开头的 / 上一次发布以来的 / 回到记号用的）；第一次被碰到时才分配。 */
    readonly stamps: Stamps; /** 行号列：指着哪张表（名字）；别的列 = null。 */
    readonly to: string | null; /** 反查：用到才建，null = 没建。 */
    rev: Rev | null;
}
/** 一个行号列的反查。格 = 行 × 宽 + 第几个分量。at[格] = 它现在挂在哪一行的串上 + 1（0 = 没挂）；next / prev[格] = 同一串的下一格 / 上一格 + 1（0 = 没有）；
 *  head[被指的行] = 串头那一格 + 1。head 的长度 = 建的那一刻被指的表的容量（表不在 = 0）：指着这之外的格不挂。 */
interface Rev {
    readonly head: Int32Array;
    readonly at: Int32Array;
    readonly next: Int32Array;
    readonly prev: Int32Array;
}
/** 一样东西（一列、一张表的活不活、位置）按行的号：一种账一条，带着是哪一代的。 */
declare class Stamps {
    gen: number;
    readonly k: (Int32Array | null)[];
}
/** 一列在一本账里。 */
declare class CellBook {
    readonly col: Col;
    readonly kind: number;
    id: number;
    n: number;
    rows: Int32Array<ArrayBuffer>;
    vals: Typed;
    /** 头一次碰一行时还要往哪几堆记（订了行号的账，一本一堆）；没人订 = null。只有当前这一段的账有；每次取账都换段，所以这一份的一辈子里堆不会换。 */
    readonly sinks: readonly RowPile[] | null;
    constructor(col: Col, kind: number, id: number);
    /** 这一格在这本账里还没记过 = 记下它现在的值。 */
    note(r: number): void;
    /** 一批行（不许重复）在这本账里还没记过的记下来（成批直接改那一下用；第二十五刀第 1 段）。和一行一行叫 note 记成一样：
     *  同样的先后、同样的数，号的数组长成一样大，账里的数组长成一样大。号的数组只取一次；先数要记几行、数组一次长够；
     *  连着的一段没记过的行整段抄。quiet = 不往订了行号的账记（只有给不活的行清 0 用）。 */
    noteMany(rows: Int32Array, quiet?: boolean): void;
    noted(r: number): boolean;
    /** 合起来看用：别的一段这一列记着的全部（不许重复）照 take 一格一格抄进来的结果，号的数组只取一次、账的数组一次长够（第 8 刀）。 */
    takeAll(src: CellBook): void;
    /** 换一轮号：换成新号，记过的行重新盖上。 */
    restamp(id: number): void;
    /** 这一本的号的数组（够装到容量）。开着的一段的把手拿着它，自己比号（第 3 刀）。 */
    stampsNow(): Int32Array;
    /** 记下第 r 行现在的值：调的人已经比过号、这一行在这本账里没记过，并且已经把号盖上。d、w = 这一列现在的数组和宽（调的人手上有，省两次取）。 */
    push(r: number, d: Typed, w: number): void;
    /** 账的两个数组长一倍。 */
    grow(): void;
}
type LogEntry = {
    t: "addRows";
    tab: Tab;
    rows: number[];
} | {
    t: "removeRows";
    tab: Tab;
    rows: Int32Array;
} | {
    t: "addCol";
    tab: Tab;
    col: Col;
} | {
    t: "removeCol";
    tab: Tab;
    col: Col;
    order: string[];
} | {
    t: "addTable";
    name: string;
    tab: Tab;
} | {
    t: "removeTable";
    name: string;
    tab: Tab;
    order: string[];
};
interface Rec {
    tables: {
        name: string;
        tab: Tab | undefined;
    }[];
    tableOrder: string[] | null;
    per: {
        tab: Tab;
        cols: {
            name: string;
            col: Col | undefined;
        }[];
        colOrder: string[] | null;
        cells: {
            col: Col;
            rows: Int32Array;
            vals: Typed;
        }[];
        alive: {
            rows: Int32Array;
            bits: Uint8Array;
        } | null;
    }[];
}
export declare class Arrays implements WorkpieceComponent<Rec> {
    readonly name: string;
    /** @internal */ readonly _wp: Workpiece;
    /** @internal */ _tables: Map<string, Tab>;
    private _log;
    private _marks;
    /** @internal 按行的号这一代是第几代（换一轮加一）。 */ _gen: number;
    /** 账的号数到哪了（每个 Arrays 自己数）。 */
    private _seq;
    /** 一串段（第 5 刀；见 K_CUR 那一段说明）：最后一段 = 当前这一段，写只记它。 */
    private _chain;
    /** 这一步开头那一段在第几个（这一步里还没碰过账 = −1）。 */
    private _stepFrom;
    /** 上一次发布之后的第一段在第几个。 */
    private _pubFrom;
    /** 第 i 个记号（从 1 数）之后的第一段在第几个：_markSeg[i - 1]。 */
    private _markSeg;
    /** 已经落定过的那一步（落定之后、核心关掉它之前，写不再算进这一步）。 */
    private _sealedOf;
    /** 还有效的成批改的视图。 */
    private _views;
    /** 开着的账（第二十三刀第 1 节）。 */
    private readonly _cursors;
    /** 其中有几本订了行号（0 = 底账那几处只多问这一句）。 */
    private _rowCursors;
    /** @internal 开发和测试用的自查开着没有。 */ readonly _devChecks: boolean;
    /** devChecks（开发和测试用）：每次发布之前查有没有人绕过表直接改了数组；表长大时换下来的旧数组整条填毒值。 */
    /** indexTarget：行号列指着哪张表——（这一列所在的表名, 它声明的 of）→ 表名。没给 = of 就是表名。只在造列时问一次。 */
    constructor(wp: Workpiece, name: string, opts?: {
        devChecks?: boolean;
        indexTarget?: (table: string, of: string) => string;
    });
    /** @internal */ readonly _target: (table: string, of: string) => string;
    /** 挂着的行号列，按它指着的表名。 */
    private readonly _ixTo;
    /** @internal 一列挂上（on）/ 拿掉：挂着的行号列进名册；两头都把它的反查扔掉。 */
    _ixCol(col: Col, on: boolean): void;
    private _ixTable;
    /** @internal 一张表（名字）换了、挂上了、拿掉了、容量长了：指着它的列的反查扔掉（串头是照它的容量开的）。 */
    _revDropTo(name: string): void;
    private _revOf;
    /** @internal 这一列这一行的格子、死活刚变过：把它每一格在串上的位置对到现在的样子。没建反查的列在叫之前就挡掉。 */
    _sync(col: Col, r: number): void;
    /** 谁指着这张表的这一行：每一格叫一次 each（哪张表、哪一列、哪一行、第几个分量）。先后没有意思，不许靠它。写过之后马上问就是对的。
     *  each 里不许写表。代价 = 指着这张表的行号列的列数 + 交出来的格数（某一列第一次被问到时过一遍那一列）。 */
    referrers(table: string, row: number, each: (table: string, column: string, row: number, part: number) => void): void;
    /** @internal 现在建着反查的列在哪几张表里（表名，排好、不重）。只给上一层登记名单、对账用。代价 = 挂着的行号列的列数。 */
    _revBuilt(): string[];
    /** @internal 扔掉反查：drop(表名) 说扔的那些表里，每个行号列建着的那一份放掉（下次问到重建，答案不变）。没有一步开着才能叫。
     *  上一层说放的时候叫（工件的 releaseRowReferrers；上岸表第 95 件：什么时候放由壳说，这里和工件都不认识「编辑态」）。代价 = 挂着的行号列的列数。 */
    _revDropWhere(drop: (table: string) => boolean): void;
    /** devChecks：建着的每一份反查 = 从这一列从头数出来的。 */
    private _checkReverse;
    /** 上一次发布以来填洞搬过的行（表 → [从, 到, …]）。 */
    private _movedPub;
    /** 最近一次落定填洞之前，每张表在 _movedPub 里已经记了多少个数（发布之后 = null）。
     *  落定之后、发布之前这一步又被撤回（别的组件落定时抛了，核心把封了的对调回去；自己落定抛在填洞之后，核心叫回到开头）= 这一次填洞搬的行也回去了，
     *  照这里记的把 _movedPub 退回去，不然取消的那一次发布会报一批并没有搬的行。（2026-12-04，Claude Fable 5.2：公共的随机乱走换了一条路之后走到。） */
    private _movedSealStart;
    private _undoSealMoves;
    /** 这一步里删过行的每张挂着的表：洞（号小于活行数的死行，从小到大）拿末尾的活行（从大到小）填上，指着被搬行的格照反查改过去，末尾收到活行数。
     *  全是记账的普通写。只看这一步活不活的账上的行和末尾那一截，不扫整张表。 */
    private _compact;
    /** devChecks：步与步之间表里没有死行——挂着的每一张表（不只是这一下碰过的），活的行数 = 末尾。落定之后、每一次对调之后查。 */
    private _checkNoDeadRows;
    /** 开一本新账：号快用完了先换一轮。 */
    private _book;
    private _outsideSeg;
    /** 写算不算这一步里的：这一步已经碰过账，或者一步开着、还没落定。 */
    private _inStep;
    /** 当前这一段（写只记它）：一步里头一次碰账 = 立这一步开头那一段；这一步之外的写接在一步里的段后面 = 另立一段。 */
    private _cur;
    /** 当前这一段空着（不是只给发布看的那种）= 就用它，不然另立一段。 */
    private _fresh;
    /** 一个边界（记号、发布）：从这里起另一段。交回那一段在第几个。 */
    private _boundary;
    /** 从第 from 段起合起来看：每样东西照最早记着它的那一段。gaps = 只给发布看的段算不算。
     *  不抄的两种（第 8 刀，2026-12-18）：
     *  ① 只有一段记着东西、它后面的段（整串里）都空着、它的号没被截掉的段盖过（!stale）= 它的号还是好的，就交它；
     *  ② 发布问的、最早的一段就是只给发布看的那一段 = 后面的合进它自己（它记的本来就是「发布那一刻的值」，早的为准；发布完就清空）。
     *  别的抄进一本新的（号 K_VIEW，只在这一次问的当中用）。only = 只合这张表（和这一列）。 */
    private _view;
    private _stepView;
    private _pubView;
    /** 落定的后半当中：写不算这一步的。 */
    private _sealing;
    private _markFrom;
    /** 前面没人再看的段扔掉（这一步开头、上一次发布都在它们后面），记着的位置跟着挪。 */
    private _trim;
    /** 退回到第 T 段、越过了上一次发布：只给发布看的一段——发布那一刻每样东西的值。
     *  发布之后的段里记着的就是（早的为准，连上一个只给发布看的段）；退回去的段里发布之前碰过的 = 现在的值（发布之后没再动过）。 */
    private _gapFor;
    /** 换一轮号：代数加一、号从头数；整串段照先后换新号、把记过的行重新盖上（晚的段后盖，和平常一样晚的盖住早的），
     *  再盖落定当中拿着的那一份底账（_held）。别的按行的号代数对不上，下次被碰到时清掉。行为不变。
     *  第 8 刀（2026-12-18）：不是当前的那一段也会被直接交出去当底账（_view），所以每一段都要盖；第 5 刀只盖当前这一段和只给发布看的段，
     *  落定当中另立一段时正好换一轮 = 正在用的那一份「记过没有」「那时活不活」答错。被截掉的段已经不在了，重新盖过之后号又能问（stale 清掉）。 */
    private _rollover;
    /** 落定当中拿着的底账（seal 到 _sealTail 之间会另立段，可能正好换一轮号）。 */
    private _held;
    /** @internal 测试用（写明的例外，第五刀之二第 5 节）：把账的号拨到 n，好在测试里走到「快用完」那一下。 */
    _setBookSeqForTest(n: number): void;
    /** devChecks：上一次发布时每一列的样子（按列对象记；之后才有的列、行不查）。 */
    private _photo;
    private _alivePhoto;
    private _takeAlivePhoto;
    /** 「什么都没变」的落定之后：每张表活不活那一列和这一步开始时逐字节一样，末尾也一样。 */
    private _checkAliveAsAtStart;
    private _takePhoto;
    /** devChecks：和上一次发布时不一样、又不在账上的格 = 有人绕过表改了数组，抛。pub = 上一次发布以来合起来看的那一份。 */
    private _checkPhoto;
    /** 甲（第五十八刀）：落定时，这一步碰过的每张表（挂着的、被拿掉的），这一步活不活记过账、现在不活的行，在「现在挂着的 + 这一步开头挂着的」每一列上清 0；
     *  这一步里新挂上的列，末尾以内不活的行都清（加列时给的是到末尾的每一行）；这一步里被拿掉的列，这一步里写过、开头不活的行也清。
     *  不变量：没有一步开着时，任何一张表的对象（挂着的、被记录拿着的）不活的行每格是 0（行号列也是 0：不活的行里的数没有意思，不进反查）。
     *  交回每张表清过哪几行、哪几列（开发检查用）。 */
    private _zeroDead;
    /** 一列的几行清 0，照片里这几行同一下清 0。是表自己搬家（不活的行谁都读不到），不报「这一列变了」。
     *  发布的账上先记下清之前的值（记过的不再记）：这几行这一段里要是又活回来（落定失败、对调回去），比的是清之前的值，不会把对调回去报成变了；
     *  发布时比的只有前后都活着的行，所以记了也不会把这一列报成变了。不记这一步的账：这一步的账在 seal 里还要读。 */
    private _zeroRows;
    /** devChecks（第五十八刀甲 6）：这张表末尾以内不活的行、加上这一下碰过的行，在给的每一列上每格是 0。 */
    private _checkDeadZero;
    /** 第二十三刀第 1 节：开一本「哪张表的哪一列写过」的账。没有账开着 = 一点不多花。
     *  want.rows = 还要知道是哪几行（BRep 工单第 23 刀；见文件头「行级的账」）。一段开着的命令里取这种账 = 抛。 */
    openCursor(want?: {
        readonly rows?: boolean;
    }): ArraysCursor;
    /** @internal 新开的一本底账（一列；col = null = 这张表的死活）头一次碰一行时往哪几堆记。没人订行号 = null。 */
    _rowSinksFor(tab: Tab, col: Col | null): readonly RowPile[] | null;
    /** 不过底账的几处（退回记号放回去的、视图失效时）：直接往订了行号的账记。 */
    private _pileRows;
    /** @internal 往每本开着的账上记一笔：哪张表、哪一样（整张 / 活着的行 / 列加删 / 写了一列）。 */
    _noteCur(table: string, what: "whole" | "rows" | "cols" | "col", column?: string): void;
    names(): readonly string[];
    table(name: string): ArrayTable | undefined;
    /** 打开文件时放进去：不是一步，不进历史。 */
    loadTable(name: string, rows: number, columns: readonly ColumnInit[]): void;
    /** 一步里整张进来。 */
    addTable(pass: WritePass, name: string, rows: number, columns: readonly ColumnInit[]): void;
    /** 一步里整张拿掉。 */
    removeTable(pass: WritePass, name: string): void;
    private _build;
    /** @internal */ _noteTable(name: string): void;
    /** @internal */ _noteTableOrder(): void;
    /** @internal */ _noteAlive(tab: Tab, row: number): void;
    /** @internal */ _noteCol(tab: Tab, name: string): void;
    /** @internal */ _noteCell(col: Col, row: number): void;
    private _rewinding;
    private _setTable;
    private _reorderTables;
    /** @internal 一下写进日志。 */
    _logPush(e: LogEntry): void;
    /** @internal 交出一个成批改的视图：这些行（不重复）记进账，一趟。 */
    _touch(col: Col, rows: Int32Array): Touch;
    /** @internal 一批行（不重复）记进账（当前这一段），一趟（成批直接改、普通的一批写都走这里）。 */
    _noteCells(col: Col, rows: Int32Array): void;
    /** 开着的一段（还没关的那一个；一次只有一个）。 */
    private _open;
    /** 开一段：交回绑在这张通行证上的把手，关了之后它和从它拿到的每样东西都失效。已经有一段开着、通行证不是开着那一步的 = 抛。 */
    open(pass: WritePass): OpenArraysSession;
    /** @internal 一段关了。 */
    _openClosed(s: OpenArraysImpl): void;
    /** @internal 一列在当前这一段里的那一本，没有就开。只在一步开着时叫（一段开着时当前这一段不换）。 */
    _openBook(col: Col): CellBook;
    /** @internal 当前这一段里这一列的那一本（没有 = undefined）。开发时对账用。 */
    _segBook(col: Col): CellBook | undefined;
    /** @internal 一列的反查（没建就建）。 */
    _revFor(col: Col): Rev;
    /** @internal 测试用（写明的例外）：把「太多」的门槛调小，走到退成 null。交回放回去的函数。 */
    static _setTouchedRowsLimitForTest(least: number, part: number): () => void;
    /** @internal 测试用（写明的例外）：这一串现在有几段。看「没人订行号时不多立边界」。 */
    _segmentsForTest(): number;
    /** @internal 测试用（写明的例外）：账里一共记着几格（每一段每列记过的行数加起来）。看「写一千遍和写一遍一样大」。 */
    _bookedRowsForTest(): number;
    /** @internal 视图失效：tab 给了 = 只是那张表的，没给 = 全部。 */
    _dropViews(tab?: Tab): void;
    markRefusal(): string | null;
    mark(): void;
    rewindTo(k: number): void;
    /** 从最后一组往回（一组 = 一个记号到下一个记号之间的几段）：先把这一组账上的格放回去（晚的段先放，最后剩下早的），再倒着撤这一组的结构。
     *  只给发布看的段、这一步之外的段、填洞的段不放回去。放回去的写不记账（_rewinding）。 */
    private _rewindSegs;
    private _undoOne;
    seal(): {
        readonly rec: Rec;
    } | null;
    private _seal;
    /** seal 的后半：清死行（记在这一步之外的段里，「这一步开头」看不到它）、开发检查，最后这一步才算完（只留上一次发布之后的段，发布要看）。 */
    private _sealTail;
    swap(rec: Rec): Rec;
    bytes(rec: Rec): number;
    dispose(_rec: Rec): void;
    /** 一张表的一列里，这一段里被动过、而且这一段开头时活着的格：行号和那时候的值（一行 width 个数）。
     *  since："mark" = 最近一个记号到现在，"step" = 这一步开头到现在。照行号排；抄出来的，之后不变。可以多报（写回了原值的也在）。
     *  这张表、这一列在这一段开头时不在（这一段里加的、换的），或者没有格被动过 = null。只在一步开着时问。上岸表第 112 件（2026-11-30，Claude Fable 5.2；user 批）。 */
    cellsBefore(since: "step" | "mark", table: string, column: string): CellsBefore | null;
    changes(since: "step" | "publish" | "mark"): ArraysChanges | null;
    /** 发布了：从这里起另一段；只给发布看的段没人看了（清空，号不再用）；前面没人看的段扔掉。 */
    private _published;
}
export interface ArrayTable {
    readonly name: string;
    readonly end: number;
    readonly count: number;
    /** 死行数：这一步里删掉的行（号到这一步落定填洞之前留着）。没有一步开着时是 0。便宜，随时问。 */
    readonly dead: number;
    /** 一行占多少字节（活不活一格 + 每一列宽 × 每格字节）。不看容量；随列数涨，不随行数涨。 */
    readonly rowBytes: number;
    alive(row: number): boolean;
    columns(): readonly ColumnSpec[];
    /** 读出来的整列（end × width 个数）。有效期：只保到这张表下一次加行、加列之前，也只保到这一列下一次被开着的命令整列写（writable）之前；之后重新拿。只读，不许改。 */
    column(name: string): ReadonlyNumbers;
    /** 加 count 行，交回行号（从 end 往后发，不找洞；这一步里删掉的号这一步里不再发，落定时填洞）。values：列名 → 数（长度 = count × 那一列的宽，照交回的行号的先后）。
     *  没给的列 = 填那一列的 default_value（cellFromNothing）。
     *  给了不在的列、长度不对、数不合那一列的类型 = 抛，什么都没动。 */
    addRows(pass: WritePass, count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number[];
    removeRows(pass: WritePass, rows: ArrayLike<number>): void;
    set(pass: WritePass, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void;
    /** 不带 data = 每一行填这一列的 default_value（cellFromNothing）；带 = end × 宽个数。 */
    addColumn(pass: WritePass, spec: ColumnSpec, data?: ArrayLike<number>): void;
    removeColumn(pass: WritePass, name: string): void;
    /** 成批直接改：先说要碰哪些行，表把这些行现在的值记进账，交出可以直接写的整列。只给 f64 的列。
     *  进门：这一列是 f64；每一行活着。写之前和 set 一样先经工件问一次（这一列的写的口，第八刀第 2 节）。 */
    touch(pass: WritePass, column: string, rows: ArrayLike<number>): TouchView;
}
/** 成批改的视图。 */
declare class Touch implements TouchView {
    /** @internal */ readonly _a: Arrays;
    /** @internal */ readonly _col: Col;
    private readonly _rows;
    private readonly _data;
    /** @internal */ _valid: boolean;
    constructor(a: Arrays, col: Col, rows: Int32Array);
    get column(): string;
    get width(): number;
    get rows(): Int32Array;
    get valid(): boolean;
    get data(): Float64Array;
}
declare class Tab implements ArrayTable {
    readonly name: string;
    private readonly _a;
    /** @internal */ _alive: Uint8Array;
    /** @internal */ _cols: Map<string, Col>;
    private _cap;
    private _end;
    private _count;
    /** 死行数（活不活那一格 = 2 的行；只在一步之内有）。 */
    private _dead;
    /** @internal 活不活的账：按行的号和在那本账里的位置，一种账一条。 */ readonly _aliveStamps: Stamps;
    /** @internal */ readonly _alivePos: Stamps;
    /** @internal 按行的号现在是哪一代。 */ _gen(): number;
    /** @internal */ _capacity(): number;
    /** @internal 见 Arrays._rowSinksFor。 */ _rowSinks(col: Col | null): readonly RowPile[] | null;
    /** @internal 写之前交给核心的 where（表那一级：column = null）。 */ readonly _site: ArraysWriteSite;
    constructor(a: Arrays, name: string, rows: number);
    get end(): number;
    get count(): number;
    /** 死行数：这一步里删掉的行。 */
    get dead(): number;
    /** 一行占多少字节：活不活一格 + 每一列（宽 × 每格字节）。不看容量。 */
    get rowBytes(): number;
    alive(row: number): boolean;
    columns(): readonly ColumnSpec[];
    column(name: string): ReadonlyNumbers;
    private _col;
    /** @internal 现在挂在 arrays 里叫这个名字的那张表（落定时查用）。 */
    _a_tables(): Tab | undefined;
    private _live;
    /** 写之前：交核心这一下写在哪（表那一级的 = 表自己那一份；对着一列的 = 那一列自己那一份）。 */
    private _before;
    private _rowsOk;
    /** 一步之内行号只增：新行的号 = 末尾往后，不找洞；删掉的号这一步里不让出来，落定时填洞（见文件头）。新行的格 = values 给的；没给的列 = 默认值（上岸表第 127 件）。 */
    addRows(pass: WritePass, count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number[];
    removeRows(pass: WritePass, rows: ArrayLike<number>): void;
    set(pass: WritePass, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void;
    touch(pass: WritePass, column: string, rows: ArrayLike<number>): TouchView;
    /** 每格的数就是 src 里那一段：行号严格递增时直接抄，连着的一段 typed array 整段抄（和逐格赋值同一套转换）。 */
    private _writeCells;
    addColumn(pass: WritePass, spec: ColumnSpec, data?: ArrayLike<number>): void;
    removeColumn(pass: WritePass, name: string): void;
    /** @internal 造一列：data 的长度 = end × width。 */
    _makeCol(spec: ColumnSpec, data: ArrayLike<number>): Col;
    /** @internal */ _putCol(name: string, col: Col | undefined, order: string[] | null): void;
    /** @internal */ _reorderCols(order: readonly string[]): void;
    /** @internal 活不活那一格（第五十七刀）：0 = 没发过、1 = 活、2 = 死（删掉、号没让出来）。末尾 = 最后一个不是 0 的行之后——
     *  从这一格（真相）和撤销记录（它逐行记这一格的前后值）就算得出来，没有别的账。0 只出现在末尾之后：
     *  0 只由撤掉一次加行写回来，撤销照先后倒着来，撤的总是最后发的那几个号（devChecks 查）。 */
    _setAlive(r: number, v: number): void;
    /** @internal 收回一个没留下记录的号（落定时那一步什么都没留下；见 seal）。不记账：那一步的账随即扔掉。 */
    _unissue(r: number): void;
    /** @internal devChecks：0 只出现在末尾之后。 */
    _checkZerosAtTail(): void;
    /** @internal 容量至少 n 行（只长；所有现有的列一起长。缩只在填洞之后，见 _shrink）。 */
    _fit(n: number, extra?: Col): void;
    private _fitCol;
    /** @internal */ _bytes(): number;
}
/** 一段的把手：只绑着这一段。 */
export interface OpenArrays {
    /** 这张表；没有 = undefined。 */
    table(name: string): OpenTable | undefined;
}
/** 开的人手上的那一份：多一个关。check = 开发检查开着时对账（程序抛了的那一次不对账）；对不上 = 抛。关两次 = 第二次什么都不做。 */
export interface OpenArraysSession extends OpenArrays {
    close(check: boolean): void;
}
export interface OpenTable {
    /** 行数的上界（最大的活行 + 1）；这一条命令里删掉的行号还占着。 */
    readonly end: number;
    alive(row: number): boolean;
    /** 这张表现在挂着的列的声明（和读的面上那张表的 columns() 同一份；先后同）。这一段里加的列也在里面。 */
    columns(): readonly ColumnSpec[];
    /** 一列的柄（同一列交同一个）。没有这一列 = 抛。拿一次，之后读写不再查名字。 */
    column(name: string): OpenColumn;
    /** 加一列（每一行填这一列的 default_value），交回它的柄。 */
    addColumn(spec: ColumnSpec): OpenColumn;
    /** 加 count 行，交回第一行的号（连着发，从 end 往后，不找洞）。values 同 ArrayTable.addRows；没给的列 = default_value。 */
    addRows(count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number;
    removeRows(rows: ArrayLike<number>): void;
    /** 先留够地方：之后再加不超过 extraRows 行，各列的数组不换内存，已经拿到手的 data 不过期。 */
    reserve(extraRows: number): void;
}
export interface OpenColumn {
    readonly spec: ColumnSpec;
    /** 一格几个数。 */
    readonly width: number;
    /** 读：这一列现在的整个数组（长度 ≥ end × width，第 r 行在 [r × width, (r + 1) × width)）。类型是只读的，不许写。加行、先留够地方让容量长了之后过期，重新拿。 */
    readonly data: ReadonlyNumbers;
    /** 写一行的一格（宽 1 的列），或者一行的第 part 个数。 */
    set(row: number, value: number, part?: number): void;
    /** 写一行的全部 width 个数，从 values 的 offset 起读。 */
    setRow(row: number, values: ArrayLike<number>, offset?: number): void;
    /** 写一批行：values 一行 width 个数，照 rows 的先后。先全部查过再写：有一个不对 = 抛，一格都没写。 */
    setMany(rows: ArrayLike<number>, values: ArrayLike<number>): void;
    /** 第二条写的路：这一列整列写。第一次叫 = 过门、整列抄一份；交回这一列现在的数组，原生地写（写和记分开：关的时候、表那一级动之前比出来进账）。
     *  这一段里叫过 set / setRow / setMany 的列 = 抛；叫过之后再叫那三个 = 抛。加行、先留够地方让容量长了之后过期，重新叫（不重抄）。
     *  是行号列的话，之后这一段里 referrers = 抛（反查要到比完才对）。 */
    writable(): Float64Array | Int32Array | Uint8Array;
    /** 只有行号列有：谁指着它指着的那张表的这一行，只看这一列。 */
    readonly referrers: BoundReferrers | undefined;
}
/** 绑在一个行号列上的反查。用法：for (let c = r.first(t); c !== 0; c = r.next(c)) { 行 = r.row(c) }。先后没有意思；不分配、不回调。
 *  走一串的当中不许写这一列、不许加行（串会变）：先收完再写。 */
export interface BoundReferrers {
    first(targetRow: number): number;
    next(cursor: number): number;
    /** 这个游标是这一列的哪一行、那一行的第几个数。 */
    row(cursor: number): number;
    part(cursor: number): number;
}
declare class OpenArraysImpl implements OpenArraysSession {
    #private;
    /** @internal */ readonly _a: Arrays;
    /** @internal */ readonly _pass: WritePass;
    /** @internal */ _live: boolean;
    /** @internal 表那一级动过一下（加行、删行、加列、先留够地方）加一：柄照它重新取号的数组。 */
    _epoch: number;
    /** 走整列那一条路的列（叫过 writable 的）。 */
    readonly _whole: Set<OpenColumnImpl>;
    constructor(a: Arrays, pass: WritePass);
    /** @internal */ _check(what: string): void;
    table(name: string): OpenTable | undefined;
    /** 关：之后每样东西都失效。check = 开发检查开着时对账（程序抛了的那一次不对账：这一段整个要退回去）。对不上 = 抛。 */
    close(check: boolean): void;
    /** @internal 表那一级要动这张表了：它上面走整列的列先比、进账。查不过 = 这一段要退回，没进账的放回去、抛（之后程序抛出去，close(false)）。 */
    _beforeTableOp(tab: Tab): void;
    /** @internal 这一列在这一段里走的是整列那一条吗（通用的反查照它拦）。 */
    _wholeCol(col: Col): boolean;
    /** @internal 表那一级动完了：它上面走整列的列重新抄。 */
    _afterTableOp(tab: Tab): void;
}
declare class OpenColumnImpl implements OpenColumn {
    #private;
    constructor(s: OpenArraysImpl, col: Col);
    get spec(): ColumnSpec;
    get width(): number;
    get data(): ReadonlyNumbers;
    /** @internal */ get _tab(): Tab;
    writable(): Float64Array | Int32Array | Uint8Array;
    /** @internal 整列那一条：和抄的那一份比，变了的格先全部查，过了照抄的值记进账、抄的那一份跟上现在的样子。查不过 = 抛，什么都没记（放回去归叫的人）。 */
    _flush(): void;
    /** @internal 整列那一条：没进账的格照抄的那一份放回去（这一段要整个退回；退回只认账）。 */
    _restore(): void;
    /** @internal 表那一级动完了：重新抄（容量可能长了、新行有了默认值）。 */
    _resnap(): void;
    /** @internal 是不是这一列。 */
    _isCol(col: Col): boolean;
    /** @internal 一段关了（比完或者放回去之后）：抄的那一份和数组逐位一样，换成这一列的数组；交出去过的数组作废，开发检查开着时填毒值。
     *  之后留着的数组再写，写的是废掉的那一块，真相不受影响。读的约定跟着：读出来的整列也只保到这一列下一次被整列写。 */
    _swap(): void;
    set(row: number, value: number, part?: number): void;
    setRow(row: number, values: ArrayLike<number>, offset?: number): void;
    setMany(rows: ArrayLike<number>, values: ArrayLike<number>): void;
    /** @internal 这一列走的是整列那一条（反查要到比完才对）。 */
    get _whole(): boolean;
    get referrers(): BoundReferrers | undefined;
}
export {};
