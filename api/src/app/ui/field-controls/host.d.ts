import type { FieldDef, OptionValue } from "../../../controller/tool-options.ts";
import type { ControlChoice, ControlOverride, FieldControl } from "./contract.ts";
/** 宿主认识的一格（交互接口的字段就是这个形状；宿主不 import 交互接口）。 */
export interface HostField {
    readonly group: string;
    readonly key: string;
    readonly def: FieldDef;
    readonly value: OptionValue;
    readonly once?: boolean;
    readonly readOnly?: boolean; /** 这一刻用不上的原因：灰着、占着位置、点不动。 */
    readonly disabled?: string;
}
export interface FieldHostDeps {
    /** 一格用哪一块预制块（预制块表的 controlFor）。 */
    control(def: FieldDef, choice?: ControlOverride): {
        readonly control: FieldControl;
        readonly choice: ControlChoice;
    };
    set(f: HostField, value: OptionValue, changing: boolean): void;
    /** follow = 不开取色面板，本来就指着这一格的才跟过去；path = null 只和它一起来（合同 editPart）。 */
    editPart(f: HostField, path: readonly (string | number)[] | null, follow: boolean): void;
    /** false = 不画空心。 */
    readonly hollow?: boolean;
}
export interface FieldHost {
    /** 这一格的元素。choice = 容器换的那一块（不给 = 声明点名的，再没有 = 这种数据类型默认的）；scope = 同一个（配置组、键）在这个容器里出现几处时分开它们。 */
    cell(f: HostField, choice?: ControlOverride, scope?: string): HTMLElement;
    /** 这一格用的那一块预制块（容器照它的 layout、labeled 排版）。 */
    controlOf(f: HostField, choice?: ControlOverride): FieldControl;
    /** 这一格挂着就照新的值、声明更新，交回 true；没挂着 = 什么都不做。 */
    refresh(f: HostField, scope?: string): boolean;
    /** 这一轮（上一次 sweep 之后）没要过、没更新过的收掉。 */
    sweep(): void;
    clear(): void;
}
export declare function createFieldHost(deps: FieldHostDeps): FieldHost;
/** 把 parent 的孩子排成 want 这一串：已经在位置上的不动（挪一下节点 = 浏览器放掉指针捕获和焦点），多出来的拿走。容器重画时用。 */
export declare function placeChildren(parent: HTMLElement, want: readonly HTMLElement[]): void;
