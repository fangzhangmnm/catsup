/** 一类量。几何类型要求一列「必须是长度」时说的就是它。 */
export type Quantity = "length" | "dimensionless";
/** 登记册的一行。 */
export interface UnitEntry {
    /** 单位那句话：列的声明里、文件里原样写的就是它。 */
    readonly unit: string;
    /** 是哪一类量。 */
    readonly quantity: Quantity;
    /** 一个国际单位是多少格（长度 = 一米是多少格）：列里的数 ÷ 它 = 国际单位，国际单位 × 它 = 列里的数。无量纲 = 1。 */
    readonly perSI: number;
}
/** 登记册。 */
export declare const UNITS: readonly UnitEntry[];
/** 这句话登记过 = 它那一行；没登记 = undefined（不猜、不解析）。 */
export declare function unitEntry(unit: unknown): UnitEntry | undefined;
/** 自由建模新建点表时，点的位置那一列写的单位。别人读点的位置不和这一句比：照那一列自己写的单位查登记册。 */
export declare const POINT_POSITION_UNIT = "1e-6 m";
