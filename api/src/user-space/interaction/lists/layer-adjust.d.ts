import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import type { OptionDef, OptionValue } from "../../../controller/tool-options.ts";
import type { LastStepEdit } from "../../tools/tool.ts";
interface Target {
    readonly asset: Guid;
    readonly semantic: string;
    readonly layer: number;
}
type Values = Readonly<Record<string, OptionValue>>;
interface LayerAdjustment {
    /** 「…」里那一项的 id。 */
    readonly id: string;
    readonly title: string;
    readonly fields: readonly {
        readonly key: string;
        readonly def: OptionDef;
    }[];
    call(t: Target, v: Values): ApiCall;
}
export declare const LAYER_ADJUSTMENTS: readonly LayerAdjustment[];
/** 对着一个图层的一种调色要开的弹窗（和马后炮同一个形状）。每次都从「不变」开始。 */
export declare const layerAdjustEdit: (a: LayerAdjustment, t: Target, layerName: string) => LastStepEdit;
export {};
