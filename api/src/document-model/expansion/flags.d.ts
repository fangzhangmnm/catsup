import type { Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
/** 部件盖了用盖的，没盖用 asset 自己的（整个 property 为单位）。 */
export declare const overridden: (ov: {
    readonly [name: string]: Json;
} | undefined, own: {
    readonly [k: string]: Json;
} | undefined, name: string) => Json | undefined;
export declare const I34: Float64Array<ArrayBuffer>;
/** display 里 hidden === true。 */
export declare const hiddenOf: (d: Json | undefined) => boolean;
/** display 里 layer 是恰好一个键 ref、值是字符串的字典 = 那一层；别的 = null。 */
export declare const layerOf: (d: Json | undefined) => Guid | null;
/** edit 里 locked === true。 */
export declare const lockedOf: (e: Json | undefined) => boolean;
