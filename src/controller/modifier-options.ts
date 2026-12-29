// src/controller/modifier-options.ts —— 每种修改器在界面上的样子：叫什么、用哪个图标、每个参数是哪种格子。
// created 2026-12-07 by Claude Fable 5.2（修改器工单第 7 刀）。
// 修改器系统（src/systems/modifiers/）住系统层，不知道界面（12-04：系统不知道 UX、UI）：它只说参数的 schema（号、类型、默认值、规矩）。
// 给人看的名字、几选一有哪几档、图标是界面的知识，只写在这一张表里；物件设置窗口的修改器那一页、右键「加对称」的马后炮都读它。
// 加一种修改器 = 这里加一行。表里没有的种类：窗里照参数的类型给最朴素的格子（数、开关、文字），名字用条目里的 type。
import { uiText } from "./ui-language.ts";
import type { FieldDef } from "./tool-options.ts";
import type { ApiCall } from "../systems/api/index.ts";

export interface ModifierFace {
  readonly label: string;
  readonly icon: string;
  /** 参数的名字 → 那一格的声明。 */
  readonly fields: { readonly [param: string]: FieldDef };
}
const XYZ = [{ id: "x", label: "X" }, { id: "y", label: "Y" }, { id: "z", label: "Z" }];
export const MODIFIER_FACES: { readonly [type: string]: ModifierFace } = {
  mirror: { label: "对称", icon: "modifier-mirror", fields: {
    axis: { kind: "enum", label: "镜像面垂直于", values: XYZ, def: "x", scope: "session", pinned: "bar" },
    // 留哪一半（2026-12-09，参数的号 1.1.0）：改了 = 照新的一侧再切一次、清掉另一半（setModifierCalls）
    keep: { kind: "enum", label: "留哪一半", values: [{ id: "positive", label: "坐标是正的那一半" }, { id: "negative", label: "坐标是负的那一半" }], def: "positive", scope: "session", pinned: "bar" },
  } },
  // 细分（工单第 6 刀，2026-12-08）。级数这一格的上限只是这个控件的：命令不设上限（工单第 3.4 节）；面数会很大时界面先问（下面 SUBDIVISION_ASK_FACES）。
  subdivision: { label: "细分", icon: "modifier-subdivision", fields: { levels: { kind: "number", label: "级数", def: 1, min: 1, max: 12, step: 1, scope: "session", pinned: "bar" } } },
  // 按角度平滑（平滑工单第 5 刀，2026-12-15）：两张面的法向夹角大于这个角度的边 = 棱。右键「着色 › 平直 / 平滑 / 按角度」写的就是这一格（0° / 180° / 30°）
  smooth_by_angle: { label: "按角度平滑", icon: "shade-auto-smooth", fields: { angle: { kind: "number", label: uiText("角度", "Angle"), unit: "°", def: 30, min: 0, max: 180, step: 1, scope: "session", pinned: "bar" } } },
};
/** 右键「着色 ›」三档（平滑工单第 5 刀；user 12-14「入口两处、同一个条目」）：每档 = 按角度平滑的角度。 */
export const SHADING_CHOICES = [
  { id: "flat", label: "平直", icon: "shade-flat", angle: 0 },
  { id: "smooth", label: uiText("平滑", "Smooth"), icon: "shade-smooth", angle: 180 },
  { id: "byAngle", label: "按角度", icon: "shade-auto-smooth", angle: 30 },
] as const;
/** 细分估计的面数过了这个数，界面先问再做（三维仓的规矩「慢的事先问、不为性能静默不做」）。估计由修改器自己交（modifierOutputRows 的 face 那一格）；命令不看它。 */
export const SUBDIVISION_ASK_FACES = 200000;
/** 「加对称」时留哪一半（user 11-14：「开：问一次留哪一半，在要留的那一半上点一下；沿面切开，另一半照它重做」）：马后炮里的那一格。 */
export const MIRROR_KEEP: FieldDef = { kind: "enum", label: "留哪一半", values: [{ id: "positive", label: "坐标是正的那一半" }, { id: "negative", label: "坐标是负的那一半" }], def: "positive", scope: "session", pinned: "bar" };
/** 「加对称」的马后炮里「清掉另一半」那一格（2026-12-09，修改器收尾，试行）：默认开着；关了 = 只切开、不清，存着的另一半留着（镜出来会叠着）。 */
export const MIRROR_CLEAR: FieldDef = { kind: "bool", label: "清掉另一半", def: true, scope: "session", pinned: "bar" };
/** 沿镜像面切开、清掉不留的那一半（clear = false：只切）。 */
const bisectCall = (asset: string, axis: string, keep: "positive" | "negative", clear = true): ApiCall =>
  ({ name: "mesh.bisect", args: { asset: asset, axis, ...(clear ? { clear: keep === "positive" ? "negative" : "positive" } : {}) } });
/** 「加上一个修改器」这一下交哪几条命令（右键「加对称」、物件设置窗口的「加修改器」都用这一份；2026-12-08）。
 *  mirror（考古 ai-docs/talks/20261207-mirror-cut-weld-archaeology.md 第五节第 1 条）：先把存着的几何沿镜像面切开、清掉不留的那一半（mesh.bisect），再加修改器；两条是一步。
 *  keep = 留哪一半，写进条目的参数（2026-12-09）；clear = false 只切不清（马后炮里「清掉另一半」关掉）。别的种类只有 modifier.add。 */
export function addModifierCalls(asset: string, type: string, guid: string, params: { readonly [k: string]: string | number | boolean } | undefined, keep: "positive" | "negative" = "positive", clear = true): ApiCall[] {
  if (type !== "mirror") return [{ name: "modifier.add", args: { asset, type, new_modifier: guid, ...(params ? { params } : {}) } }];
  const axis = typeof params?.axis === "string" ? params.axis : "x";
  return [bisectCall(asset, axis, keep, clear), { name: "modifier.add", args: { asset, type, new_modifier: guid, params: { ...(params ?? {}), axis, keep } } }];
}
/** 改一个已经在清单里的修改器（物件设置窗口的一格）交哪几条命令（2026-12-09，修改器收尾，试行）。
 *  mirror 改了轴、改了留哪一半、从关着打开（这之后它算着）= 同一步里沿新的镜像面再切一次、清掉不留的那一半，和「加对称」一样；
 *  存着的几何没有跨着面 = 切开那一条什么都不做（说一句「没有要切的」）。别的 = 只有 modifier.set。
 *  now = 条目现在的参数和开没开；change = 这一下改的。 */
export function setModifierCalls(asset: string, type: string, guid: string, now: { readonly params: { readonly [k: string]: unknown }; readonly enabled: boolean }, change: { readonly params?: { readonly [k: string]: string | number | boolean }; readonly enabled?: boolean }): ApiCall[] {
  const set: ApiCall = { name: "modifier.set", args: { asset, modifier: guid, ...(change.params ? { params: change.params } : {}), ...(change.enabled !== undefined ? { enabled: change.enabled } : {}) } };
  if (type !== "mirror") return [set];
  const params = { ...now.params, ...(change.params ?? {}) }, enabled = change.enabled ?? now.enabled;
  const axisChanged = change.params?.axis !== undefined && change.params.axis !== now.params.axis;
  const keepChanged = change.params?.keep !== undefined && change.params.keep !== (now.params.keep ?? "positive");
  const turnedOn = change.enabled === true && !now.enabled;
  if (!enabled || !(axisChanged || keepChanged || turnedOn)) return [set];
  const axis = typeof params.axis === "string" ? params.axis : "x", keep = params.keep === "negative" ? "negative" : "positive";
  return [bisectCall(asset, axis, keep), set];
}
/** 作用域在界面上的样子（user 12-07：「你需要报告是哪种，也有图标展示」）。 */
export const MODIFIER_SCOPE_FACES: { readonly [scope: string]: { readonly icon: string; readonly hint: string } } = {
  attributes: { icon: "modifier-scope-attributes", hint: "作用域：图元（吃进去点线面，吐出来点线面）" },
  parts: { icon: "modifier-scope-parts", hint: "作用域：部件（会摆出部件）" },
};
