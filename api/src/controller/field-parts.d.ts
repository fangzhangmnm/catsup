import type { FieldDef, OptionDef, OptionValue } from "./tool-options.ts";
export type PartPath = readonly (string | number)[];
export interface FieldPart {
    readonly def: OptionDef;
    readonly value: OptionValue;
}
/** 值里的这一部分；这种数据类型没有可以单独改的一部分、路径指空 = null。 */
export declare const partOf: (def: FieldDef, value: OptionValue, path: PartPath) => FieldPart | null;
/** 换掉值里的这一部分，交回整个值；路径指空、next 不合法 = null。 */
export declare function withPart(def: FieldDef, value: OptionValue, path: PartPath, next: OptionValue): OptionValue | null;
