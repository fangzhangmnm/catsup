// src/document-model/attribute-unit/index.ts —— attribute-unit（列的单位）：元婴里管「每一列是哪一种、带量纲的数是什么单位」的那一层（上岸表第 97 件）。
// created 2026-11-29 by Claude Fable 5.2。
// user 11-29：「一个数据类型要不要带单位，我觉得要……归元婴，而且不是geometry type，而是加一个attribute-unit的规则，在geometry type下面，也许是和引用 命令这些平行」。
// 位置：元婴里，几何类型的下面，和管引用的（src/document-model/dependency）、底层的命令（src/document-model/asset-commands）并排。
// 只 import src/document-model/asset-workpiece、src/document-model/undo 的类型和度量衡小库（src/utilities/units）。
//
// 定了的（user 11-29）：
//   列的种类七种：bool、enum、index、float_with_unit、int_with_unit、generic_float、generic_int（以后可能有 string）。
//   只有带量纲的数（float_with_unit / int_with_unit）要单位；无量纲是明写的一句单位；单位那句话必须是度量衡小库登记过的。
//   几何类型的真相列能要求单位，要求的是一类量（比如长度）；文件里写的是哪一句，读的一方就照那一句读。
//   已经有数的列，单位不能直接改写。
// 分工：
//   一列是哪一种、它的 of / unit / names，写在这一列自己的声明里（ColumnSpec，src/document-model/undo/arrays.ts）；声明的样子（哪种带哪几栏、枚举的数在不在名字表里）由容器当场查。
//   列的声明建了就不改，所以「已经有数的列单位不能直接改写」不用另拦；换单位的那个明着的动作现在没有人用，没有做。
// 2026-12-04（文件协议收尾工单第 2 刀，Claude Fable 5.2）：规矩 attribute-unit（单位那句话必须登记过；不过 = 这样东西过不了规矩）拿掉了，别再找 ATTRIBUTE_UNIT_RULE。
//   user 12-04：「程序对不认识的列应该是不做检查的，因为他不知道是谁在用」；问「一列写成带量纲的种类、单位那句话程序没登记过，是照旧过不了规矩，还是照数读、单位那句话原样带着」，user：「原样带着」。
//   现在：单位那句话程序没登记过的列照常能加、能开、能改，数照原样读，那句话原样带着、原样写回（quantityOf 对它交 null）。
//   内核的列里带单位的只有 mesh 的 point.position：它必须是长度，由几何类型查（真相列的 quantity），照旧。上面「单位那句话必须是度量衡小库登记过的」那一句（11-29）以这一段为准。
import type { ColumnSpec, ColumnType } from "../undo/index.ts";
import { unitEntry, type Quantity } from "../../utilities/units/index.ts";

export type { ColumnType } from "../undo/index.ts";
/** 列的种类，照 user 定的先后。 */
export const COLUMN_TYPES: readonly ColumnType[] = Object.freeze(["bool", "enum", "index", "float_with_unit", "int_with_unit", "generic_float", "generic_int"] as const);
/** 这一种带不带单位。 */
export const hasUnit = (type: ColumnType): boolean => type === "float_with_unit" || type === "int_with_unit";
/** 这一列是哪一类量：带量纲、单位登记过 = 那一类；别的（不带单位的种类、单位没登记）= null。几何类型要求「这一列必须是长度」时问它。 */
export function quantityOf(spec: ColumnSpec): Quantity | null { return hasUnit(spec.type) ? unitEntry(spec.unit)?.quantity ?? null : null; }
