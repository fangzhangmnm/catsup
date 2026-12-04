export type Json = null | boolean | number | string | readonly Json[] | {
    readonly [key: string]: Json;
};
/** 一样东西自己那份 JSON 在内存里的样子：头三个键是 _type、_etag、_timestamp，别的照文件里的先后。 */
export interface MainDoc {
    readonly _type: string;
    readonly _etag: string | null;
    readonly _timestamp: string | null;
    readonly [property: string]: Json;
}
/** 列的种类：文件头 attributes 里 type 那一栏这个程序认识的七个词，加 "unknown" = 不认识的种类（文件里写的是别的词；那个词在 carried.type 里）。 */
export type ColumnType = "bool" | "enum" | "index" | "floatWithUnit" | "genericFloat" | "intWithUnit" | "genericInt" | "unknown";
/** 不认识的种类的列怎么存：照文件里那个数组自己写的类型（F64 / I32 / U8 / BOOL）。 */
export type ColumnStore = "f64" | "i32" | "u8" | "bool";
/** 一列的声明：文件头 attributes 里写的那几栏，加上从数组的形状读出来的 width。inherit 的三栏文件库只带着，不解释。
 *  carried（文件协议收尾，2026-12-04）= 这一条声明里这个程序没读懂的键和值，原样：不认识的键；不认识的种类的词（carried.type）；
 *  样子不认识的继承规则（carried.inherit）。写的时候原样写回，盖在程序自己写的同名的键上面。 */
export interface ColumnDeclaration {
    readonly name: string;
    readonly type: ColumnType;
    /** 只在 type 是 "unknown" 时有。 */
    readonly store?: ColumnStore;
    readonly carried?: {
        readonly [key: string]: Json;
    };
    readonly of?: string;
    readonly unit?: string;
    readonly names?: readonly string[];
    readonly width?: number;
    readonly inherit?: {
        readonly merge: string;
        readonly grown: string;
        readonly differ: string;
    };
}
/** 读出来的一列：声明、数。 */
export interface ReadColumn {
    readonly spec: ColumnDeclaration;
    readonly data: ArrayLike<number>;
}
/** 读出来的一样东西。 */
export interface ReadAsset {
    /** 它在包里的文件夹（以 "/" 结尾）。 */
    readonly folder: string;
    readonly guid: string;
    readonly type: string;
    readonly doc: MainDoc;
    readonly domains: ReadonlyMap<string, {
        readonly rows: number;
        readonly columns: readonly ReadColumn[];
    }>;
    readonly notes: Readonly<Record<string, string>> | null;
    readonly content: {
        readonly format: string;
        readonly bytes: Uint8Array;
    } | null;
    /** 没有定义的 property 在文件小表里带着的那一行（property 名 → 原样的字符串）：存的时候原样递回来（WritePlan.rows）。 */
    readonly rows: ReadonlyMap<string, string>;
    /** 版本不对拒读的 property（名字、原样的值、小表里它那一行的号、为什么）：不在 doc 里；由叫的人放进文档（它占着这个名字），存的时候原样递回来。 */
    readonly notRead: readonly {
        readonly name: string;
        readonly value: Json;
        readonly row: string | null;
        readonly why: string;
    }[];
}
/** 内核的头里的两样：约定、谁写的。 */
export interface Manifest {
    readonly conventions: Json;
    readonly writtenBy: string;
}
/** 写的时候向调的人要的一张表（步与步之间的样子：没有死行）。 */
export interface TableSource {
    readonly end: number;
    readonly count: number;
    readonly dead: number;
    columns(): readonly ColumnDeclaration[];
    column(name: string): ArrayLike<number>;
}
/** 写的时候向调的人要的读法：照 GUID 问一样东西的 JSON、表、表的说明、内容。 */
export interface AssetSource {
    doc(guid: string): MainDoc | undefined;
    domains(guid: string): readonly string[];
    table(guid: string, domain: string): TableSource | undefined;
    tableNotes(guid: string): Readonly<Record<string, string>> | undefined;
    /** 这样东西是整样拒读的吗：是 = 它的类型的名字和那个文件夹里的文件（原样写回去，别的口不问）。不给这个口 = 都不是。 */
    notReadAsset?(guid: string): {
        readonly type: string;
        readonly files: ReadonlyMap<string, Uint8Array>;
    } | undefined;
    /** 这样东西上拒读的 property（名字、原样的值、小表里它那一行的号）：原样写回去。不给这个口 = 没有。 */
    notReadProperties?(guid: string): readonly {
        readonly name: string;
        readonly value: Json;
        readonly row: string | null;
    }[];
    /** 它说自己是哪种几何类型（名字；没说 = null）。它带着表、表的说明的时候才问。不给这个口 = 都没说。 */
    geometryType?(guid: string): string | null;
    /** 它带的内容：格式名，和交出字节（调的那一下把样子定下来）。 */
    content(guid: string): {
        readonly format: string;
        toBytes(): Promise<Uint8Array>;
    } | undefined;
}
