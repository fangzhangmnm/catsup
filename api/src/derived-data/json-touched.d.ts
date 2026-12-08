import type { AssetTouched } from "../document-model/asset-workpiece/index.ts";
/** root = 整个（加了 / 没了 / 换了）；keys = 顶上那一层的哪几个键（写在它们里面也算）。 */
export declare function jsonTouched(a: AssetTouched): {
    readonly root: boolean;
    readonly keys: ReadonlySet<string>;
};
