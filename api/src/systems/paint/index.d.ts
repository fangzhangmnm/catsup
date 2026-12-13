export { COLOR_SEMANTIC, IMAGE_ASSET_TYPE, IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, IMAGE_MAPPING_VERSION, MAPPING_ROW, PAINT_IMAGE_MAPPING, PAINT_REGISTRATION, COLOR_SETTINGS, COLOR_SETTINGS_VERSION, isReadableColor, readImageMapping, readColorSettings, type ImageMappingRow, type ColorSettings } from "./properties.ts";
export { openPaintImagePixels, type ImagePixels, type ImageOnGraphics, type PaintImagePixels } from "./image-pixels.ts";
export { PAINT_COMMANDS } from "./commands.ts";
export { readyPaintImage } from "./image-pixels.ts";
export { openStrokeFeel, type StrokeFeel, type StrokeFeelPath, type StrokeFeelPlacer, type StrokeFeelSample, type KernelBrushPreset } from "./stroke-feel.ts";
export { REMAP_COMMANDS } from "./remap.ts";
import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
declare const ALL: readonly [import("../api/registry.ts").ApiCommandSpec<"paint.add_image", {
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
        readonly doc: "How the UV system unwraps this UV map (uv.unwrap_pack's method). Default: the method in the UV map's uv_policy entry; for a UV map made here, per_face.";
    };
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Texels per meter of surface (uv.unwrap_pack's texel_density). Default: the texel_density in the UV map's uv_policy entry.";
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
}>, import("../api/registry.ts").ApiCommandSpec<"paint.remap", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly uv_map: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The UV map the images follow now (a corner attribute in px).";
    };
    readonly to_uv_map: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The UV map the images will follow (a corner attribute in px).";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly optional: true;
        readonly doc: "The faces whose texels to move (element indices). Default: every face.";
    };
    readonly filter: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "How a texel is read where the faces are resampled: nearest (the texel the point falls in) or linear (the 2 × 2 texels around it, weighted). Required; there is no default.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.pack_remap", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly uv_map: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The UV map (a corner attribute in px).";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly optional: true;
        readonly doc: "The faces whose charts to pack (uv.pack's faces). Default: every face that has UVs.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.unwrap_pack_remap", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly uv_map: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The UV map (a corner attribute in px).";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly optional: true;
        readonly doc: "The faces to unwrap and pack (uv.unwrap_pack's faces). Default: every face that has no UVs in this UV map.";
    };
    readonly method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "uv.unwrap_pack's method.";
    };
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "uv.unwrap_pack's texel_density.";
    };
    readonly filter: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "How a texel is read where the faces are resampled: nearest (the texel the point falls in) or linear (the 2 × 2 texels around it, weighted). Required; there is no default.";
    };
}>];
/** paint 这个模块。号从 1.0.0 起：paint.add_image、paint.stroke。2.1.0（2026-12-12，绘制工单第 16 刀）：多 paint.remap、paint.pack_remap、paint.unwrap_pack_remap（./remap.ts）。2.2.0（2026-12-12，绘制工单第 23 刀）：paint.stroke 的行为变了——同一步里同一张图、同一支笔的几条续成一笔（./commands.ts 文件头）。 */
export declare const PAINT_API: ApiModule<CommandNamesOf<typeof ALL>>;
