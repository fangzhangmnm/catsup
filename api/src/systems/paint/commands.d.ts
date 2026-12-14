/** 绘制系统的命令。 */
export declare const PAINT_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"paint.add_image", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly new_image: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The GUID of the new image.";
    };
    readonly semantic: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The name of the semantic (an entry of image_mapping). Default: color.";
    };
    readonly uv_map: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The UV map (a corner attribute) to paint along (texel coordinates of the image; unit px). Default: the UV map of the first entry of image_mapping; if there is no entry, a new column UVMap (UVMap.001, … if taken).";
    };
    readonly method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "How this UV map is unwrapped (auto_uv.unwrap_pack's method). Default: the method auto uv remembers for the UV map; for a UV map made here, per_face.";
    };
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Texels per meter of surface (auto_uv.unwrap_pack's texel_density). Default: the texel_density auto uv remembers for the UV map.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.stroke", {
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
        readonly optional: true;
        readonly doc: "The layer of the image the stroke lands in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer.";
    };
    readonly tips: {
        readonly schema: {
            readonly kind: "numbers";
        };
        readonly doc: "The tips in order, 5 numbers each: x, y, z of the center (the definition's own coordinates, meters), radius (meters), flow (0 to 1).";
    };
    readonly brush: {
        readonly schema: {
            readonly kind: "record";
            readonly fields: {
                readonly color: {
                    readonly schema: {
                        readonly kind: "tuple";
                        readonly of: readonly [{
                            readonly kind: "number";
                        }, {
                            readonly kind: "number";
                        }, {
                            readonly kind: "number";
                        }];
                    };
                    readonly doc: "sRGB, each from 0 to 1.";
                };
                readonly hardness: {
                    readonly schema: {
                        readonly kind: "number";
                    };
                    readonly doc: "0 to 1: how much of the radius is the hard core.";
                };
                readonly accumulate: {
                    readonly schema: {
                        readonly kind: "string";
                    };
                    readonly doc: "Within the stroke: max (each texel keeps the most any tip gave it) or over (tips build up one over another).";
                };
                readonly erase: {
                    readonly schema: {
                        readonly kind: "boolean";
                    };
                    readonly optional: true;
                    readonly doc: "Eraser.";
                };
                readonly pixel: {
                    readonly schema: {
                        readonly kind: "boolean";
                    };
                    readonly optional: true;
                    readonly doc: "Pixel pen: a texel is either fully inside a tip or not at all.";
                };
            };
        };
        readonly doc: "The brush.";
    };
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof PAINT_COMMANDS> {
    }
}
