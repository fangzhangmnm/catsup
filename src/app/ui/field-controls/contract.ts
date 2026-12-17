// src/app/ui/field-controls/contract.ts —— 预制块画的一半的合同（UI 预制件工单第 1 刀；user 12-15 / 12-16 定的形状，名字由施工的会话定）。
// created 2026-12-16 by Claude Fable 5.2。
// 用语：字段的数据类型 = 声明里的 kind（管值合不合法）；预制块 = 一种交互输入的方案。一种数据类型可以有几块预制块，一块预制块只改一种数据类型。
// 一块预制块 = 这个文件夹里的一个文件，登记在预制块表（../field-control.ts）。它只知道：值、声明、自己的参数、字；不知道自己在哪个容器里、改了之后交给谁。
// 容器（窗、弹窗、抽屉、工具仪表盘、快捷面板、推子组）不直接碰预制块，经宿主（./host.ts）。
// 跟三维无关的那一半（挂上、更新、交值带「手还没松」、收掉）= 界面零件库的 value-control，库的零件照它写（UI 预制件工单第 5 刀）；这里多的 = 字段的声明、状态、排版、editPart。
import type { FieldDef, OptionValue } from "../../../controller/tool-options.ts";
import type { BlockKeys } from "../../../user-space/input-abstraction/index.ts";

/** 点名用哪一块预制块，带它自己的参数（声明里的 control，或者容器换的那一块）。 */
export interface ControlChoice {
  readonly name: string;
  /** 步进、横滑条：多一颗「0」归零钮（马后炮和窗里用；0 不在范围里 = 不出）。 */
  readonly zero?: boolean;
  /** 横滑条：轨道从左到右的颜色。 */
  readonly colors?: readonly string[];
}
/** 容器换的：换一块（name），或者只给这一格用的那一块加参数。 */
export type ControlOverride = Partial<ControlChoice>;
/** 这一刻的状态（不是值，也不是声明）。 */
export interface ControlState {
  /** 给人看的名字。 */
  readonly label: string;
  readonly readOnly: boolean;
  /** 空心：只管这一下的值。 */
  readonly once: boolean;
  readonly choice: ControlChoice;
}
export interface FieldControlHost {
  /** 交值。changing = 手还没松（拖着、按着方向键）；false = 这一下定了。宿主管「手没松时一帧最多交一次」。 */
  emit(value: OptionValue, changing: boolean): void;
  /** 请宿主用另一块预制块改这个值里的一部分。path 照值的 JSON 结构（读写 = src/controller/field-parts.ts）；空 = 整个值（色块：请宿主开取色面板指着这一格）。
   *  follow = 不开：这一块里点着的那一部分换了（null = 一个都没点着），取色面板本来就指着这一格的话跟过去，不然什么都不变。什么时候说都行，宿主保证排在已经交出去的值后面。 */
  editPart(path: readonly (string | number)[], follow?: false): void;
  editPart(path: readonly (string | number)[] | null, follow: true): void;
}
export interface MountedControl<D extends FieldDef = FieldDef> {
  readonly el: HTMLElement;
  /** 换声明、换值、换状态：不重建 el。手还按着、正在打字的时候来的值由这一块自己定什么时候照它画。 */
  update(def: D, value: OptionValue, state: ControlState): void;
  /** 这一块要哪些键、收到一下做什么（没有 = 不要键）。不许自己在元素上听键盘、要焦点（打字的框除外）：键由宿主登记、输入闸定归谁——在浮窗里最后按下的是这一块才送来，
   *  管到指针离开这扇窗；常驻的条上的不送。送过按下的一定再送一次抬起。里面的零件会换的写成 getter。 */
  readonly keyboard?: BlockKeys | undefined;
  dispose(): void;
}
export interface FieldControl<K extends FieldDef["kind"] = FieldDef["kind"]> {
  readonly name: string;
  /** 改哪种数据类型。 */
  readonly kind: K;
  /** row = 一行里的一格；block = 占满标签和控件两列的一块，高度自己定。 */
  readonly layout: "row" | "block";
  /** 名字已经写在这一块上了（容器不用在旁边另写标签）。 */
  readonly labeled: boolean;
  /** 只调一次。 */
  mount(host: FieldControlHost): MountedControl<Extract<FieldDef, { readonly kind: K }>>;
}
