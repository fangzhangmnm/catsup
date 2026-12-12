import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { type AssetReader, type Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../document-model/undo/index.ts";
import { modifierCommands } from "./commands.ts";
import type { ClipPlaneOf } from "./modifier.ts";
import { ModifierRegistry } from "./registry.ts";
export { Modifier } from "./modifier.ts";
export { mirrorKeep } from "./mirror.ts";
export type { ClipPlaneOf, ModifierDomainResult, ModifierParams, ModifierParamValues, ModifierResult, ModifierScope } from "./modifier.ts";
export { MODIFIERS, MODIFIER_ITEMS, readModifiers } from "./property.ts";
export type { ModifierItem, ModifierSlot } from "./property.ts";
export { ModifierRegistry } from "./registry.ts";
export type { ModifierStanding } from "./registry.ts";
/** 产品里有哪几种修改器。 */
export declare const MODIFIER_REGISTRY: ModifierRegistry;
/** modifier 这个模块。号从 1.0.0 起；1.1.0 = 加了 modifier.apply（工单第 5 刀，2026-12-08）；1.2.0 = 加了 modifier.move（工单第 6 刀，2026-12-08）。 */
export declare const MODIFIERS_API: ApiModule<CommandNamesOf<ReturnType<typeof modifierCommands>>>;
/** 清单从哪来（递给 derived attributes）。 */
export declare const MODIFIER_STEPS: import("../../derived-data/derived-attributes/step.ts").StepSource;
/** 一样东西挪点时夹在哪几个坐标面上（递给管几何的那一家；它不认识修改器）：清单里这一刻算的每个修改器交的 clipPlanes 合起来。人关着的、不算的不交。 */
export declare function modifierClipPlanes(reader: {
    find(asset: string, at: readonly []): unknown;
}, asset: string): readonly ClipPlaneOf[];
/** 一样东西上放这一种修改器、用这份参数，吐出来大约有多少行（图元的种类 → 行数）：照存着的那一份估，不真算。这一种不交估计、参数不对、东西不在 = null。
 *  界面在会很大的时候先问一句用（工单第 6 刀）。 */
export declare function modifierOutputRows(reader: AssetReader, asset: Guid, type: string, params: {
    readonly [k: string]: Json;
}): {
    readonly [domain: string]: number;
} | null;
type Dict = {
    readonly [k: string]: Json;
};
/** 文档的登记单：modifiers 的定义；读好的一样东西进门时，清单里不算的条目（人关着的不算在内）各说一句（代号 modifierNotRun），东西原样不动。 */
export declare const MODIFIERS_REGISTRATION: Readonly<{
    name: "modifiers";
    properties: Readonly<{
        modifiers: import("../../backward-compatibility/version.ts").Version;
    }>;
    /** 修改器挂在定义上（工单第 3.1 节）：部件的覆盖里写 modifiers 不起作用，写覆盖的命令拒（2026-12-09，试行）。 */
    definitionOnly: readonly string[];
    atDoor<A extends {
        readonly guid: string;
        readonly doc: Dict;
    }>(asset: A): {
        readonly asset: A;
        readonly notes: readonly {
            readonly code: string;
            readonly guid: string;
            readonly [k: string]: string | number;
        }[];
    } | null;
}>;
