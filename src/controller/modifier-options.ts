// src/controller/modifier-options.ts —— 每种修改器在界面上的样子：叫什么、用哪个图标、每个参数是哪种格子。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 7 刀）。
// 修改器系统（src/systems/modifiers/）住系统层，不知道界面（12-04：系统不知道 UX、UI）：它只说参数的样子（号、类型、默认值、规矩）。
// 给人看的名字、几选一有哪几档、图标是界面的知识，只写在这一张表里；物件设置窗口的修改器那一页、右键「加对称」的马后炮都读它。
// 加一种修改器 = 这里加一行。表里没有的种类：窗里照参数的类型给最朴素的格子（数、开关、文字），名字用条目里的 type。
import type { FieldDef } from "./tool-options.ts";

export interface ModifierFace {
  readonly label: string;
  readonly icon: string;
  /** 参数的名字 → 那一格的声明。 */
  readonly fields: { readonly [param: string]: FieldDef };
}
const XYZ = [{ id: "x", label: "X" }, { id: "y", label: "Y" }, { id: "z", label: "Z" }];
export const MODIFIER_FACES: { readonly [type: string]: ModifierFace } = {
  mirror: { label: "对称", icon: "modifier-mirror", fields: { axis: { kind: "enum", label: "镜像面垂直于", values: XYZ, def: "x", scope: "session", onBar: true } } },
};
/** 作用域在界面上的样子（user 12-07：「你需要报告是哪种，也有图标展示」）。 */
export const MODIFIER_SCOPE_FACES: { readonly [scope: string]: { readonly icon: string; readonly hint: string } } = {
  attributes: { icon: "modifier-scope-attributes", hint: "作用域：图元（吃进去点线面，吐出来点线面）" },
  parts: { icon: "modifier-scope-parts", hint: "作用域：部件（会摆出部件）" },
};
