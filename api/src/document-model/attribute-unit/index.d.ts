import type { ColumnSpec, ColumnType } from "../undo/index.ts";
import { type Quantity } from "../../utilities/units/index.ts";
export type { ColumnType } from "../undo/index.ts";
/** 列的种类，照 user 定的先后。 */
export declare const COLUMN_TYPES: readonly ColumnType[];
/** 这一种带不带单位。 */
export declare const hasUnit: (type: ColumnType) => boolean;
/** 这一列是哪一类量：带量纲、单位登记过 = 那一类；别的（不带单位的种类、单位没登记）= null。几何类型要求「这一列必须是长度」时问它。 */
export declare function quantityOf(spec: ColumnSpec): Quantity | null;
