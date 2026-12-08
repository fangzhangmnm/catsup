import type { FieldDef } from "./tool-options.ts";
export interface ModifierFace {
    readonly label: string;
    readonly icon: string;
    /** 参数的名字 → 那一格的声明。 */
    readonly fields: {
        readonly [param: string]: FieldDef;
    };
}
export declare const MODIFIER_FACES: {
    readonly [type: string]: ModifierFace;
};
/** 作用域在界面上的样子（user 12-07：「你需要报告是哪种，也有图标展示」）。 */
export declare const MODIFIER_SCOPE_FACES: {
    readonly [scope: string]: {
        readonly icon: string;
        readonly hint: string;
    };
};
