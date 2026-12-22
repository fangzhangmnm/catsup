import { type AssetChange, type AssetReader, type AssetWriter, type CellsBefore, type Guid, type Rule } from "../asset-workpiece/index.ts";
import type { ColumnInheritance, ColumnInit, ColumnSpec, ColumnType, DefaultValue, WritePass } from "../undo/index.ts";
import type { Quantity } from "../../utilities/units/index.ts";
import { type Version } from "../../backward-compatibility/index.ts";
/** 定义的 property：这个定义是哪一种几何类型。 */
export declare const GEOMETRY_TYPE_KEY = "geometry_type";
/** 带几何类型的那种东西（asset 的类型）。 */
export declare const DEFINITION_ASSET_TYPE = "definitions";
export declare const GEOMETRY_TYPE_RULE_NAME = "geometry-type";
/** 一列真相：哪张表（domain）、哪一列、列的种类、宽；行号列指着哪种图元（of）；带量纲的列要求是哪一类量（quantity；要求的是一类量，不是一句死的单位）。 */
export interface TruthColumn {
    readonly domain: string;
    readonly column: string;
    readonly type: ColumnType;
    readonly tuple_size: number;
    /** 新建定义时这一列写的单位（带 quantity 的列要给；quantity 要求的是一类量，这一句是新建时写的那一个）。上岸表第 112 件。 */
    readonly newUnit?: string;
    readonly of?: string;
    readonly quantity?: Quantity;
    /** 新建时声明里写的 default_value（一格凭空来时填什么；列的默认值工单第 1 刀，2026-12-17）：宽度个数。 */
    readonly default_value: DefaultValue;
    /** 这一列进门时不在、可以照别的真相列恢复的才写（文件协议收尾工单第 2 刀，user 2026-12-04：「我记得真相六列里面有一列是可以推导的。如果这一列丢了可以自愈。我们承诺这个」
     *  「自动做，顶多提示里说一下」）。写了 = 这一列不是必须有的：打开文件时它不在（它那张表在），登记册叫这个口恢复、放进表里、说一声。
     *  read(表, 列) = 进门的那一份里这一列的数（不在 = null；数还没有人查过，行号可能指着不在的行）；rows(表) = 那张表几行（表不在 = 0）。
     *  交回这一列的数（它那张表的行数 × width 个）；恢复不了 = null（照旧算缺了这一列）。
     *  「是不是必须有」和「在的时候查不查」是两件事（user 同日：「可以没有，但是有了一定得对，算内核」「内核和必须有是两个正交的概念」）：恢复出来的、文件里写着的，进门之后照同一条规矩查。 */
    readonly restore?: (read: (domain: string, column: string) => ArrayLike<number> | null, rows: (domain: string) => number) => number[] | null;
}
/** 一列内置列：在哪几张表上（domains）、完整的声明（spec；同一个名字在这几张表上是同一份声明）。 */
export interface BuiltinColumn {
    readonly domains: readonly string[];
    readonly spec: ColumnSpec;
}
/** 一张内置的表（上岸表第 126 件，2026-12-02）：真相四张表之外、软件认得的表——表名（domain）和它每一列完整的声明。
 *  和内置列不同：整张表是这种类型自己的，没有「并成一行、凭空长出来」，所以列不带继承规则。建定义时和真相列一起建（addTruthColumns）；
 *  定义上没有这张表的（别处来的文件）= 用到的人第一次写的时候照这份声明补建。 */
export interface BuiltinTable {
    readonly domain: string;
    readonly columns: readonly ColumnSpec[];
    /** 建定义时这张表建几行（格都是那一列的默认值：行号列 −1）。建定义时就建好，之后写那几格只是写格——加表、加行算改过、写入的门不放行，写格可以登记成不算改过。 */
    readonly rows: number;
}
/** 一种几何类型的登记：名字、真相列、内置列、内置的表、规矩。 */
export interface GeometryTypeEntry {
    readonly name: string;
    /** 这种几何类型现在的号（文件协议：几何的文件没有自己的号，跟着这样东西的小表里这种几何类型的那一行；升哪一位看文件协议大局图第二组）。 */
    readonly version: Version;
    readonly truthColumns: readonly TruthColumn[];
    /** 内置列的声明（上岸表第 114 件）。没有 = 这种类型没有内置列。 */
    readonly builtinColumns?: readonly BuiltinColumn[];
    /** 内置的表的声明（上岸表第 126 件）。没有 = 这种类型没有内置的表。 */
    readonly builtinTables?: readonly BuiltinTable[];
    /** 默认的继承规则（文件协议收尾，2026-12-04）：这种类型的定义上，一列进门时没写继承规则该补什么（哪张表、这一列的声明 → 三栏）；
     *  这张表不归这种类型管 = null。没有这个口 = 这种类型不要求继承规则，不补。 */
    defaultInheritance?(domain: string, spec: ColumnSpec): ColumnInheritance | null;
    /** 这种类型「表和表之间怎么连」的规矩。叫它之前真相列已经查过都在、种类都对。change = 这一步里这样东西变了什么（只查碰过的行）；null = 整份查。
     *  before = 读这样东西的一张表的一列里被动过的格原来的值（上岸表第 112 件；change 是 null 时没有）。
     *  交回第一处毛病（一句话），都成立 = null。不抛、不写。 */
    check?(reader: AssetReader, guid: Guid, change: AssetChange | null, before?: (domain: string, column: string) => CellsBefore | null): string | null;
}
/** 进门时要对人说的一件事（一小块普通数据：代号、哪样东西、几个字段）。代号现在八个：defaultValueDefaulted（没写 default_value，照类型补上了）、defaultValueNotRecognized（写着的 default_value 这个程序不认识，原样带着、照类型补的那一份办）、interpolationDefaulted（继承规则只缺 interpolation 那一栏，照默认补上了：interpolation）、truthColumnRestored（一列真相列文件里没有，照别的真相列恢复了）、inheritDefaulted（没写继承规则，照默认补上了：merge / grown / differ / interpolation）、
 *  inheritNotRecognized（继承规则这个程序不认识，原样带着）、columnTypeNotKnown（列的种类不认识，照存法带着：type）、columnKeysCarried（声明里带着不认识的键：keys）。 */
export type DoorNote = {
    readonly code: string;
    readonly guid: Guid;
    readonly [k: string]: string | number;
};
export type { MeshDomain } from "./mesh.ts";
export { MESH_GEOMETRY_TYPE, MESH_BUILTIN_COLUMNS, MESH_ACTIVE_TABLE, meshDefaultInheritance, type MeshBuiltinName } from "./mesh.ts";
export { ACTIVE_SELECTION_TABLE, activeSelectionOf, type ActiveSelection } from "./active-selection.ts";
export { PLANAR_BREP_GEOMETRY_TYPE, PLANAR_BREP_GRID } from "./planar-brep.ts";
/** empty：算一种。没有真相列。 */
export declare const EMPTY_GEOMETRY_TYPE: GeometryTypeEntry;
/** 这种类型在这张表上叫这个名字的内置列的声明；没有 = null。 */
export declare function builtinColumnOf(entry: GeometryTypeEntry, domain: string, name: string): ColumnSpec | null;
/** 这种类型叫这个名字的内置的表的声明；没有 = null。 */
export declare function builtinTableOf(entry: GeometryTypeEntry, domain: string): BuiltinTable | null;
/** property geometry_type 的值里写着的几何类型的名字：值 = { "value": 名字 }（只有一个值的 property；user 2026-12-04：property 的值是字典）。
 *  没写、不是这个样子、名字不是字符串 = null。文件那一侧也用这一个读法（app 壳递给文件库：几何的字节跟着哪种几何类型）。 */
export declare function geometryTypeNameIn(value: unknown): string | null;
/** 这个定义写着的几何类型的名字，原样：没写、写的不是字符串、这样东西不在 = null。不查登没登记过（派生数据按名字挑自己的做法时用它）。 */
export declare function geometryTypeName(reader: AssetReader, guid: Guid): string | null;
/** 登记册。 */
export declare class GeometryTypes {
    #private;
    /** 登记一种。名字重了、样子不对 = 抛。 */
    register(entry: GeometryTypeEntry): this;
    /** 照名字拿；没登记 = undefined。 */
    get(name: string): GeometryTypeEntry | undefined;
    /** 登记过的名字，照登记的先后。 */
    names(): string[];
    /** 这样东西是哪一种：登记过的那一条；没写或者写的不是登记过的名字 = "unknown"（unknown_type）；不是定义、不在 = undefined。 */
    of(reader: AssetReader, guid: Guid): GeometryTypeEntry | "unknown" | undefined;
    /** 这种几何类型的定义上，这一列进门时该补的继承规则；不补 = null：这一列已经写了、是真相列、这种类型没登记或者没有默认表、这张表不归它管。 */
    defaultInheritance(typeName: string | null, domain: string, spec: ColumnSpec): ColumnInheritance | null;
    /** 继承规则写了、只缺 interpolation 那一栏（这一栏出来之前写的声明；绘制工单第 3 刀，2026-12-09）：照默认表补上这一栏，交回补齐的四栏。
     *  不补 = null：没写继承规则、这一栏已经在、是真相列、这种类型没登记或者没有默认表、这张表不归它管。别的三栏原样（对不对由叫的人问 inheritanceProblem：补完还不对 = 整本当成不认识的，原样带着，不往里补）。 */
    withInterpolation(typeName: string | null, domain: string, spec: ColumnSpec): ColumnInheritance | null;
    /** 一个定义的表进门（打开文件时读好的内容放进文档之前）：把每一列的声明整理成元婴收得下的样子，交回整理过的表和要对人说的事。文件里写着的数不动。
     *  · 这种几何类型的一列真相列不在、登记里写了怎么恢复（TruthColumn.restore）、它那张表在：照别的真相列恢复、放进表里，说一声。恢复不了 = 不放（进门之后照旧算缺了这一列）。
     *  · 继承规则的词容器不认识：那一份原样放进这一列的 carried.inheritance（存的时候原样写回），这一列当成没写。
     *  · 没写继承规则、这种几何类型有默认表：照表补上，写进声明。
     *  · 继承规则只缺 interpolation 那一栏、这种几何类型有默认表：照表补上这一栏，写进声明，说一声（interpolationDefaulted）。
     *  · 没写 default_value（不管哪种几何类型、哪张表）：照类型补上（defaultValueByType），写进声明，说一声。写着、样子不对：和继承规则同一个做法——那一份原样放进 unknown_fields.default_value，当成没写。
     *  · 不认识的种类、声明里带着不认识的键：不动，说一声。
     *  什么都没动、没什么可说 = null。 */
    tablesAtDoor(guid: Guid, typeName: string | null, domains: ReadonlyMap<string, {
        readonly rows: number;
        readonly columns: readonly ColumnInit[];
    }>): {
        readonly domains: ReadonlyMap<string, {
            readonly rows: number;
            readonly columns: readonly ColumnInit[];
        }>;
        readonly notes: readonly DoorNote[];
    } | null;
    /** 给一个定义建它那种几何类型的真相列（一行都没有）和内置的表（带登记的那几行，格都是默认值）；已经在的表、列不动。不是定义、unknown_type、这种类型没有真相列 = 什么都不做。
     *  带量纲的列写登记的 newUnit。上岸表第 112 件（2026-11-30，Claude Fable 5.2；user：「建 mesh 定义怎么过规矩 可以」）：
     *  规矩挂在每条指令之后，建定义的那条命令之后真相列就得在——document.asset.add 建完叫这个；别的会新建定义的命令（不是抄一份的）自己叫。 */
    addTruthColumns(w: AssetWriter, pass: WritePass, guid: Guid): void;
}
/** 标准的那一本：mesh、planar_brep、empty。每次叫交回新的一本（要扩充就在它上面接着登记）。 */
export declare function standardGeometryTypes(): GeometryTypes;
/** 这一本登记册的规矩。changes = null 从头查全部；不是 = 只查这一步碰过的东西。一样东西点名第一处。 */
export declare function geometryTypeRule(types: GeometryTypes): Rule;
/** property geometry_type 的定义：名字 → 现在的号（定这个 property 的意思的是这一家）。 */
export declare const GEOMETRY_TYPE_PROPERTY_DEFINITIONS: Readonly<Record<string, Version>>;
/** 交给文档的口的登记单：规矩；这一家定义的 property（geometry_type）；登记过的每种几何类型的号。 */
/** 读好的一样东西（文档的口收的样子里这一层用到的那几栏）。 */
interface AtDoor {
    readonly guid: Guid;
    readonly doc: {
        readonly [k: string]: unknown;
    };
    readonly domains: ReadonlyMap<string, {
        readonly rows: number;
        readonly columns: readonly ColumnInit[];
    }>;
}
export declare function geometryTypeRegistration(types: GeometryTypes): {
    readonly name: string;
    rules(): readonly Rule[];
    readonly properties: Readonly<Record<string, Version>>;
    readonly geometryTypes: Readonly<Record<string, Version>>;
    atDoor<A extends AtDoor>(asset: A): {
        readonly asset: A;
        readonly notes: readonly DoorNote[];
    } | null;
};
