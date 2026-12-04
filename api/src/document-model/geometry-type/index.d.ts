import type { AssetChange, AssetReader, AssetWriter, CellsBefore, Guid, Rule } from "../asset-workpiece/index.ts";
import type { ColumnSpec, ColumnType, WritePass } from "../undo/index.ts";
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
    readonly width: number;
    /** 新建定义时这一列写的单位（带 quantity 的列要给；quantity 要求的是一类量，这一句是新建时写的那一个）。上岸表第 112 件。 */
    readonly newUnit?: string;
    readonly of?: string;
    readonly quantity?: Quantity;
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
    /** 这种类型「表和表之间怎么连」的规矩。叫它之前真相列已经查过都在、种类都对。change = 这一步里这样东西变了什么（只查碰过的行）；null = 整份查。
     *  before = 读这样东西的一张表的一列里被动过的格原来的值（上岸表第 112 件；change 是 null 时没有）。
     *  交回第一处毛病（一句话），都成立 = null。不抛、不写。 */
    check?(reader: AssetReader, guid: Guid, change: AssetChange | null, before?: (domain: string, column: string) => CellsBefore | null): string | null;
}
export type { MeshDomain } from "./mesh.ts";
export { MESH_GEOMETRY_TYPE, MESH_BUILTIN_COLUMNS, MESH_ACTIVE_TABLE, activeSelectionOf, type ActiveSelection, type MeshBuiltinName } from "./mesh.ts";
/** brep：只登记名字。真相列的单子是空的，没有规矩（做 brep 的时候再填）。 */
export declare const BREP_GEOMETRY_TYPE: GeometryTypeEntry;
/** empty：算一种。没有真相列。 */
export declare const EMPTY_GEOMETRY_TYPE: GeometryTypeEntry;
/** 这种类型在这张表上叫这个名字的内置列的声明；没有 = null。 */
export declare function builtinColumnOf(entry: GeometryTypeEntry, domain: string, name: string): ColumnSpec | null;
/** 这种类型叫这个名字的内置的表的声明；没有 = null。 */
export declare function builtinTableOf(entry: GeometryTypeEntry, domain: string): BuiltinTable | null;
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
    /** 这样东西是哪一种：登记过的那一条；没写或者写的不是登记过的名字 = "unknown"（unknown-type）；不是定义、不在 = undefined。 */
    of(reader: AssetReader, guid: Guid): GeometryTypeEntry | "unknown" | undefined;
    /** 给一个定义建它那种几何类型的真相列（一行都没有）和内置的表（带登记的那几行，格都是默认值）；已经在的表、列不动。不是定义、unknown-type、这种类型没有真相列 = 什么都不做。
     *  带量纲的列写登记的 newUnit。上岸表第 112 件（2026-11-30，Claude Fable 5.2；user：「建 mesh 定义怎么过规矩 可以」）：
     *  规矩挂在每条指令之后，建定义的那条命令之后真相列就得在——asset.add 建完叫这个；别的会新建定义的命令（不是抄一份的）自己叫。 */
    addTruthColumns(w: AssetWriter, pass: WritePass, guid: Guid): void;
}
/** 标准的那一本：mesh、brep、empty。每次叫交回新的一本（要扩充就在它上面接着登记）。 */
export declare function standardGeometryTypes(): GeometryTypes;
/** 这一本登记册的规矩。changes = null 从头查全部；不是 = 只查这一步碰过的东西。一样东西点名第一处。 */
export declare function geometryTypeRule(types: GeometryTypes): Rule;
/** property geometry_type 的定义：名字 → 现在的号（定这个 property 的意思的是这一家）。 */
export declare const GEOMETRY_TYPE_PROPERTY_DEFINITIONS: Readonly<Record<string, Version>>;
/** 交给文档的口的登记单：规矩；这一家定义的 property（geometry_type）；登记过的每种几何类型的号。 */
export declare function geometryTypeRegistration(types: GeometryTypes): {
    readonly name: string;
    rules(): readonly Rule[];
    readonly properties: Readonly<Record<string, Version>>;
    readonly geometryTypes: Readonly<Record<string, Version>>;
};
