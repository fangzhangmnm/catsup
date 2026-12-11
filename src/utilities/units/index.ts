// src/utilities/units/index.ts —— 度量衡小库：单位的登记册（上岸表第 62 件立；第 97 件 attribute-unit 改成一张表）。
// created 2026-11-28 by Claude Fable 5.2（user 11-28：「有一个专门管度量衡/单位的库」）。
// edited 2026-11-29 by Claude Fable 5.2（上岸表第 97 件；user 11-29 定的：登记册做成一张表；列上写的单位那句话必须是这里登记过的；
//   几何类型要求的是一类量、不是一句死的单位，读的一方照列上写的那句读）。
// 不 import 任何东西。带量纲的列（float_with_unit / int_with_unit）上写的单位那句话，只认这张表里有的；谁要把列里的数换成国际单位，从这里查，不自己写 1e6。
// 表里只登记现在用到的；别的量（角度、时间、光……）进文件时在这里加一行。一句话登记了就不改它的意思（要变 = 登记新的一句）。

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
export const UNITS: readonly UnitEntry[] = Object.freeze([
  Object.freeze({ unit: "1e-6 m", quantity: "length", perSI: 1e6 } as const),   // 一格 = 百万分之一米
  Object.freeze({ unit: "1", quantity: "dimensionless", perSI: 1 } as const),    // 无量纲：明写的一句单位
]);
const BY_UNIT: ReadonlyMap<string, UnitEntry> = new Map(UNITS.map((u) => [u.unit, u]));
/** 这句话登记过 = 它那一行；没登记 = undefined（不猜、不解析）。 */
export function unitEntry(unit: unknown): UnitEntry | undefined { return typeof unit === "string" ? BY_UNIT.get(unit) : undefined; }

/** 自由建模新建点表时，点的位置那一列写的单位。别人读点的位置不和这一句比：照那一列自己写的单位查登记册。 */
export const POINT_POSITION_UNIT = "1e-6 m";
