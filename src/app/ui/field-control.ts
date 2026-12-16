// field-control.ts —— 预制块表：字段的一格用哪一块预制块画（UI 预制件工单第 1 刀，2026-12-16 Claude Fable 5.2；这之前是一个函数、照声明的 kind 一长串分支，2026-10-25 Claude Opus 5.5）。
// 用语：字段的数据类型 = 声明里的 kind（管值合不合法，现成的 coerceOption）；预制块 = 一种交互输入的方案。一种数据类型可以有几块预制块，一块预制块只改一种数据类型。
// 一块一行、一块一个文件（./field-controls/）；合同 = ./field-controls/contract.ts；容器经宿主 ./field-controls/host.ts 挂，不直接碰预制块。
// 用哪一块的先后：容器换的（推子组 = 竖推子、窗里的开关 = 勾选框）→ 声明点名的（control: { name }）→ 这种数据类型默认的那一块。不照声明的样子猜。
// 加一块预制块 = ./field-controls/ 里一个文件 + 这张表一行；步骤和给做预制块的人的三条建议 = ai-docs/20261215-ui-panel-conventions.md 第四节。
// 老程序的两处（src/app/context-bar.ts、src/app/vcb.ts）还写着这个文件以前的函数名，它们不进构建、不进类型检查，没有跟着改。
/** 带分类、能展开收起的下拉（界面零件库 0.9.2 的 select-field；视图设置的「画风」「模拟屏幕」两格用；2026-12-14 user：「因为屏幕和画风解耦所以屏也需要category……做一个深模块」）。
 *  弹层的一生（挂 body、点外面关、Esc、钳视口）归库的 popup-menu：它不在三维的「开着的菜单的名册」（open-menus.ts）里，点画布关弹层的那一下画布照样收到。 */
export { createSelectField as createTreeSelectField, type SelectItem as TreeSelectItem } from "@internal/workbench-elements";
import type { FieldDef } from "../../controller/tool-options.ts";
import type { ControlChoice, ControlOverride, FieldControl } from "./field-controls/contract.ts";
import { createFieldHost, type FieldHost, type FieldHostDeps } from "./field-controls/host.ts";
import { stepper } from "./field-controls/stepper.ts";
import { slider } from "./field-controls/slider.ts";
import { fader } from "./field-controls/fader.ts";
import { iconSelect, select } from "./field-controls/select.ts";
import { checkbox, iconToggle, toggle } from "./field-controls/toggles.ts";
import { swatch } from "./field-controls/swatch.ts";
import { text } from "./field-controls/text.ts";
import { curve, ramp } from "./field-controls/curve-ramp.ts";
import { colorChips } from "./field-controls/color-chips.ts";

export type { ControlChoice, ControlOverride, FieldControl } from "./field-controls/contract.ts";
export { placeChildren, type FieldHost, type HostField } from "./field-controls/host.ts";

/** 预制块表。名字 = 声明里 control.name 写的那个词。 */
export const FIELD_CONTROLS: readonly FieldControl[] = [
  stepper,      // 数值：− 值 +（默认）
  slider,       // 数值：横滑条 · 数值
  fader,        // 数值：竖推子（推子组）
  select,       // 几选一：下拉（默认）
  iconSelect,   // 几选一：只露图标的下拉
  toggle,       // 开关：一颗亮 / 灭的钮（默认）
  checkbox,     // 开关：勾选框（窗里）
  iconToggle,   // 开关：图标开关（字段条上带图标的开关）
  swatch,       // 颜色：色块（默认）
  text,         // 文字：一个框（默认）
  curve,        // 曲线：曲线编辑器（默认）
  ramp,         // 色带：色带编辑器（默认）
  colorChips,   // 色板：一排色块，只看（默认）
] as FieldControl[];
/** 每种数据类型默认的那一块。 */
export const DEFAULT_CONTROL: Readonly<Record<FieldDef["kind"], string>> = { number: "stepper", enum: "select", bool: "toggle", color: "swatch", text: "text", curve: "curve", ramp: "ramp", palette: "color_chips" };
const BY_NAME = new Map(FIELD_CONTROLS.map((c) => [c.name, c]));

/** 这一格用哪一块、带哪些参数。点名的那一块不在表里、或者改的不是这种数据类型 = 抛（声明写错了）。 */
export function controlFor(def: FieldDef, override?: ControlOverride): { readonly control: FieldControl; readonly choice: ControlChoice } {
  const declared: ControlOverride = "control" in def && def.control ? def.control : {};
  const name = override?.name ?? declared.name ?? DEFAULT_CONTROL[def.kind], control = BY_NAME.get(name);
  if (!control) throw new Error(`controlFor: no field control named ${name}`);
  if (control.kind !== def.kind) throw new Error(`controlFor: field control ${name} edits ${control.kind}, the field is ${def.kind}`);
  return { control, choice: { ...declared, ...override, name } };
}
/** 开一个宿主（一个容器一个）。 */
export const fieldHost = (deps: Omit<FieldHostDeps, "control">): FieldHost => createFieldHost({ ...deps, control: controlFor });
