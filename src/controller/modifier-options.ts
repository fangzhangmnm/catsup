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
  // 细分（工单第 6 刀，2026-12-08）。级数这一格的上限只是这个控件的：命令不设上限（工单第 3.4 节）；面数会很大时界面先问（下面 SUBDIVISION_ASK_FACES）。
  subdivision: { label: "细分", icon: "modifier-subdivision", fields: { levels: { kind: "number", label: "级数", def: 1, min: 1, max: 12, step: 1, scope: "session", onBar: true } } },
};
/** 细分估计的面数过了这个数，界面先问再做（三维仓的规矩「慢的事先问、不为性能静默不做」）。估计由修改器自己交（modifierOutputRows 的 face 那一格）；命令不看它。 */
export const SUBDIVISION_ASK_FACES = 200000;
/** 「加对称」时留哪一半（user 11-14：「开：问一次留哪一半，在要留的那一半上点一下；沿面切开，另一半照它重做」）：马后炮里的那一格。 */
export const MIRROR_KEEP: FieldDef = { kind: "enum", label: "留哪一半", values: [{ id: "positive", label: "坐标是正的那一半" }, { id: "negative", label: "坐标是负的那一半" }], def: "positive", scope: "session", onBar: true };
/** 「加上一个修改器」这一下交哪几条命令（右键「加对称」、物件设置窗口的「加修改器」都用这一份；2026-12-08）。
 *  mirror（考古 ai-docs/talks/20261207-mirror-cut-weld-archaeology.md 第五节第 1 条）：先把存着的几何沿镜像面切开、清掉不留的那一半（mesh.bisect），再加修改器；两条是一步。
 *  keep = 留哪一半；别的种类只有 modifier.add。 */
export function addModifierCalls(asset: string, type: string, guid: string, params: { readonly [k: string]: string | number | boolean } | undefined, keep: "positive" | "negative" = "positive"): { readonly name: string; readonly args: { readonly [k: string]: unknown } }[] {
  const add = { name: "modifier.add", args: { asset, type, guid, ...(params ? { params } : {}) } };
  if (type !== "mirror") return [add];
  const axis = typeof params?.axis === "string" ? params.axis : "x";
  return [{ name: "mesh.bisect", args: { guid: asset, axis, clear: keep === "positive" ? "negative" : "positive" } }, add];
}
/** 作用域在界面上的样子（user 12-07：「你需要报告是哪种，也有图标展示」）。 */
export const MODIFIER_SCOPE_FACES: { readonly [scope: string]: { readonly icon: string; readonly hint: string } } = {
  attributes: { icon: "modifier-scope-attributes", hint: "作用域：图元（吃进去点线面，吐出来点线面）" },
  parts: { icon: "modifier-scope-parts", hint: "作用域：部件（会摆出部件）" },
};
