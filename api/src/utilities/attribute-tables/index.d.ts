import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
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
    /** unit = 带量纲的列写的单位那句话，别的列 = 没有。 */
    columns(domain: string): readonly {
        readonly name: string;
        readonly width: number;
        readonly unit?: string;
    }[];
    /** 整列（行号 × 宽 + 分量）；长度可能比行数 × 宽长，多出来的没有意义。 */
    column(domain: string, name: string): AttributeNumbers;
}
/** 从 asset 那一层读的面和一个 GUID 拼出一份只读的图元表：读到的就是元婴里存着的。
 *  拼出来的东西只在表没被写过的这一段里用（写过之后重新拼）。 */
export declare function attributeTablesOf(r: AssetReader, g: Guid): AttributeTables;
