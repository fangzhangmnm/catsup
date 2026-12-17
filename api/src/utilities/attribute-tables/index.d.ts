import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ColumnInheritance, DefaultValue } from "../../document-model/undo/index.ts";
/** 读出来的一列：行号 × 宽 + 分量。只读。 */
export interface AttributeNumbers {
    readonly length: number;
    readonly [i: number]: number;
}
/** 一份只读的图元表。domain = 图元的种类（多边形网格 = point、corner、face、edge；别的几何类型有自己的几种）。 */
export interface AttributeTables {
    domains(): readonly string[];
    /** 这种表有几行（含死的）。 */
    rows(domain: string): number;
    alive(domain: string, row: number): boolean;
    /** unit = 带量纲的列写的单位那句话，别的列 = 没有。of = 这一列的数是行号：指着哪一种图元的行（不指着任何一行 = −1）；别的列 = 没有
     *  （2026-12-08 加的，修改器工单第 6 刀：凭空长出来的行在行号列里要填 −1，不是 0）。
     *  inheritance = 这一列自己声明的继承规则，原样（2026-12-09 加的，绘制工单第 3 刀：照来历带列的人读它）；没声明的列、不是存着的表 = 没有。
     *  default_value = 这一列自己声明的「一格凭空来时填什么」，原样（null = NaN；2026-12-17 加的，列的默认值工单第 1 刀）；不是存着的表 = 没有。 */
    columns(domain: string): readonly {
        readonly name: string;
        readonly tuple_size: number;
        readonly unit?: string;
        readonly of?: string;
        readonly inheritance?: ColumnInheritance;
        readonly default_value?: DefaultValue;
    }[];
    /** 整列（行号 × 宽 + 分量）；长度可能比行数 × 宽长，多出来的没有意义。 */
    column(domain: string, name: string): AttributeNumbers;
}
/** 从 asset 那一层读的面和一个 GUID 拼出一份只读的图元表：读到的就是元婴里存着的。
 *  拼出来的东西只在表没被写过的这一段里用（写过之后重新拼）。 */
export declare function attributeTablesOf(r: AssetReader, g: Guid): AttributeTables;
/** 一份表的 JSON：每种图元的行数、死的行号、每一列的宽和数（行数 × 宽，死的行也占位）。
 *  数里的 NaN 写成 null（JSON 里没有 NaN；JSON.stringify 自己也是这么写的），读回来是 NaN（绘制工单第 3 刀，2026-12-09：default_value 里有 null 的列里 NaN = 「没有」）。 */
export type AttributeTablesJson = {
    readonly [domain: string]: {
        readonly rows: number;
        readonly dead: readonly number[];
        readonly columns: {
            readonly [name: string]: {
                readonly tuple_size: number;
                readonly values: readonly (number | null)[];
            };
        };
    };
};
export declare function tablesToJson(t: AttributeTables): AttributeTablesJson;
/** JSON 读回成一份只读的表；样子不对 = 一句英文。 */
export declare function tablesFromJson(j: unknown): AttributeTables | string;
/** 一种图元要怎么改：先加列（声明由改的人定）、再加行、再写格子、最后删行。 */
export interface TableEdits {
    readonly domain: string;
    readonly addColumns: readonly string[];
    readonly addRows: number;
    readonly set: readonly {
        readonly name: string;
        readonly rows: readonly number[];
        readonly values: readonly number[];
    }[];
    readonly removeRows: readonly number[];
}
/** 存着的那一份（stored）要怎么改才成为给的那一份（to）。
 *  · 行：to 多出来的在末尾加；to 里死的、stored 里活着的 = 删；stored 多出来的活着的 = 删；stored 里死、to 里活 = 改不成（一句英文）。
 *  · 列：to 有、stored 没有 = 加；宽不一样 = 改不成。stored 有、to 没有 = 改不成（不替人删列）。
 *  · 格子：只写和 stored 不一样的、新加的行；死的行不写。
 *  · to 有、stored 没有的图元种类 = 改不成。没有要改的种类不出现在结果里。 */
export declare function tableEdits(stored: AttributeTables, to: AttributeTables): readonly TableEdits[] | string;
