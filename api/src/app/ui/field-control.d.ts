import type { FieldDef } from "../../controller/tool-options.ts";
import type { ControlChoice, ControlOverride, FieldControl } from "./field-controls/contract.ts";
import { type FieldHost, type FieldHostDeps } from "./field-controls/host.ts";
export type { ControlChoice, ControlOverride, FieldControl } from "./field-controls/contract.ts";
export { placeChildren, type FieldHost, type HostField } from "./field-controls/host.ts";
/** 预制块表。名字 = 声明里 control.name 写的那个词。 */
export declare const FIELD_CONTROLS: readonly FieldControl[];
/** 每种数据类型默认的那一块。 */
export declare const DEFAULT_CONTROL: Readonly<Record<FieldDef["kind"], string>>;
/** 这一格用哪一块、带哪些参数。点名的那一块不在表里、或者改的不是这种数据类型 = 抛（声明写错了）。 */
export declare function controlFor(def: FieldDef, override?: ControlOverride): {
    readonly control: FieldControl;
    readonly choice: ControlChoice;
};
/** 开一个宿主（一个容器一个）。 */
export declare const fieldHost: (deps: Omit<FieldHostDeps, "control">) => FieldHost;
