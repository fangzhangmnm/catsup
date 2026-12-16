import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { type PaintingLayerColor } from "../../paint-blob/painting.ts";
/** 一个图层里的一种代表色：color = "#rrggbb"，texels = 归它的 texel 有几个。 */
export type PaintLayerColor = PaintingLayerColor;
/** 一个图层里最有代表的几种颜色（最多 count 种），占的 texel 多的在前；空的图层 = 空。这个语义没有能读的画、没有这个图层 = null。只读。 */
export declare function paintLayerColors(reader: AssetReader, asset: Guid, semantic: string, layer: number, count: number): readonly PaintLayerColor[] | null;
export declare const SPLIT_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"paint.split_layer_by_color", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly layer: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The layer to split (its id, as paintLayers / paint.add_layer gave it). It is gone afterwards.";
    };
    readonly parts: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "record";
                readonly fields: {
                    readonly color: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly doc: "The color, sRGB, as \"#rrggbb\".";
                    };
                    readonly name: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly doc: "The name of the new layer.";
                    };
                };
            };
        };
        readonly doc: "The colors to split into, bottom layer first.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof SPLIT_COMMANDS> {
    }
}
