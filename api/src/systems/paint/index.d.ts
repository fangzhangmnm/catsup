export { COLOR_SEMANTIC, IMAGE_ASSET_TYPE, IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, IMAGE_MAPPING_VERSION, MAPPING_ROW, PAINT_IMAGE_MAPPING, PAINT_REGISTRATION, COLOR_SETTINGS, COLOR_SETTINGS_VERSION, isReadableColor, readImageMapping, readColorSettings, type ImageMappingRow, type ColorSettings } from "./properties.ts";
export { openPaintImagePixels, type ImagePixels, type ImageOnGraphics, type PaintImagePixels } from "./image-pixels.ts";
export { PAINT_COMMANDS } from "./commands.ts";
export { configureStrokeCoverage, prepareToPaint, type StrokeCoverageMaker } from "./base/stroke-coverage.ts";
export { strokeCoverageGraphics } from "./base/stroke-coverage-graphics.ts";
export { FILL_COMMANDS } from "./fill.ts";
export { FLOOD_FILL_COMMANDS } from "./flood-fill.ts";
export { ADJUST_COMMANDS } from "./adjust.ts";
export { SPLIT_COMMANDS, paintLayerColors, type PaintLayerColor } from "./split.ts";
export { paintImageForOthers, readyPaintImage } from "./image-pixels.ts";
export { openStrokeFeel, type StrokeFeel, type StrokeFeelPath, type StrokeFeelPlacer, type StrokeFeelSample, type KernelBrushPreset } from "./stroke-feel.ts";
export { REMAP_COMMANDS, RESAMPLE_FILTERS, RESAMPLE_MOST_TEXELS } from "./remap.ts";
export { pairLayers, type LayerPairing, type LayerPairingHow, type LayerPairingRow, type PairingLayer } from "./layer-pairing.ts";
export { ARRIVE_COMMANDS, arrivalImages, arrivalLayerDifferences, arrivalNewImages, arrivalPairs, type ArrivalPair } from "./arrive.ts";
export { paintTargetState, sampleImageColor, surfaceTexelAt, surfaceTexelLength, uvMapCanvas, type PaintTargetState } from "./brush-reads.ts";
import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
export { GROUP_BLEND_MODES, LAYER_BLEND_MODES, LAYER_COMMANDS, layerCount, layerPath, MAX_LAYERS, NEW_IMAGE_BACKGROUND, paintBackground, paintLayerPath, paintLayers, paintLayerState, paintLayerTree, paintReferenceLayer, paintUnreadableNodes, type PaintBackground, type PaintLayer, type PaintLayerNode, type PaintUnreadableNode } from "./layers.ts";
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
        readonly doc: "How this UV map is unwrapped (auto_uv.unwrap_pack's method). Default: the method auto uv remembers for the UV map; for a UV map made here, per_face.";
    };
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Texels per meter of surface (auto_uv.unwrap_pack's texel_density). Default: the texel_density auto uv remembers for the UV map.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.delete_uv_map", {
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
            readonly allowEmpty: true;
        };
        readonly doc: "The tips in order, 5 numbers each: x, y, z of the center (the definition's own coordinates, meters), radius (meters), flow (0 to 1). Empty = nothing new (a call that only changes the tail, or only ends the stroke).";
    };
    readonly unfinished: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = more of this stroke follows in a later call. Default: false (the stroke ends here and lands in the layer).";
    };
    readonly tail: {
        readonly schema: {
            readonly kind: "numbers";
            readonly allowEmpty: true;
        };
        readonly optional: true;
        readonly doc: "Tips after the given ones that may still change, laid out like tips: shown now, replaced by the next call, never landed. Only together with unfinished: true.";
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
                    readonly doc: "Pixel pen: a texel is either fully inside a tip or not at all; the texel a tip sits on is always inside.";
                };
                readonly pixel_size: {
                    readonly schema: {
                        readonly kind: "number";
                    };
                    readonly optional: true;
                    readonly doc: "Pixel pen only: how many texels wide. 1 = just the texel each tip sits on. More = also a sphere around the tip whose radius is worked out where the tip lands, from how long a texel really is there (the shorter way); the radius in tips is then only used to find the surface. Not given = the spheres in tips as they are.";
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
        readonly doc: "How a texel is read where the faces are resampled: nearest (the texel the point falls in), linear (the 2 × 2 texels around it, weighted), bicubic, or spline (prefiltered cubic B-spline; stays sharpest when resampled again and again). A face only reads its own texels. Required; there is no default.";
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
        readonly doc: "The faces whose charts to pack (auto_uv.pack's faces). Default: every face that has UVs.";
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
        readonly doc: "The faces to unwrap and pack (auto_uv.unwrap_pack's faces). Default: every face that has no UVs in this UV map.";
    };
    readonly method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "auto_uv.unwrap_pack's method.";
    };
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "auto_uv.unwrap_pack's texel_density.";
    };
    readonly filter: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "How a texel is read where the faces are resampled: nearest (the texel the point falls in), linear (the 2 × 2 texels around it, weighted), bicubic, or spline (prefiltered cubic B-spline; stays sharpest when resampled again and again). A face only reads its own texels. Required; there is no default.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.repack", {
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
}>, import("../api/registry.ts").ApiCommandSpec<"paint.resample", {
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
    readonly texel_density: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The new density, texels per meter of surface. A positive number.";
    };
    readonly filter: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "How texels are read: one of paint.remap's filters, or area (for shrinking: in steps of half, averaging, so thin lines are not skipped; linear when enlarging). Required.";
    };
    readonly allow_large_canvas: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = do it even if the canvas becomes larger than 16777216 texels (slow, and it can run out of memory). Without it the command then does nothing and says canvasTooBig with the size. Default: false.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.scale_atlas", {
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
    readonly width: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The new width of the canvas, a whole number of texels.";
    };
    readonly filter: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "How texels are read: one of paint.remap's filters, or area (for shrinking: in steps of half, averaging, so thin lines are not skipped; linear when enlarging). Required.";
    };
    readonly allow_large_canvas: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = do it even if the canvas becomes larger than 16777216 texels (slow, and it can run out of memory). Without it the command then does nothing and says canvasTooBig with the size. Default: false.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.set_texel_density_scale", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition (a mesh).";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly doc: "The faces (element indices).";
    };
    readonly times: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Multiplies the density scale each face has now: 2 = four times the texels.";
    };
    readonly texel_density_scale: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "The density scale every face given gets; 1 = the same density as the rest.";
    };
    readonly filter: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "How texels are read: one of paint.remap's filters, or area (for shrinking: in steps of half, averaging, so thin lines are not skipped; linear when enlarging). Required.";
    };
    readonly allow_large_canvas: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = do it even if the canvas becomes larger than 16777216 texels (slow, and it can run out of memory). Without it the command then does nothing and says canvasTooBig with the size. Default: false.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.faces_arrived", {
    readonly from: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition the faces came from.";
    };
    readonly dest: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition they are in now.";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "number";
            };
            readonly allowEmpty: true;
        };
        readonly doc: "The faces in dest (element indices).";
    };
    readonly moved: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly doc: "true = the faces are gone from the source (separate); false = the source still has them (duplicate, explode).";
    };
    readonly options: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly optional: true;
        readonly doc: "{ new_images?: guids for images that have to be made in dest; layers?: by_name (default) or all_new }.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.faces_changed", {
    readonly asset: {
        readonly schema: {
            readonly kind: "guid";
        };
        readonly doc: "The definition.";
    };
    readonly born: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
            readonly allowEmpty: true;
        };
        readonly doc: "The faces the command added (element indices); empty when it only joined faces.";
    };
    readonly joined: {
        readonly schema: {
            readonly kind: "json";
        };
        readonly doc: "The faces made by joining faces: a list of { face, corners, positions, pieces: [{ points, positions, values: { corner attribute: numbers } }] } (JoinedFaceJson in src/systems/api/registry.ts). Positions in meters; a piece is a face as it was when the command started.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.add_layer", {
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
    readonly name: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The name of the new layer (not empty; names need not be unique).";
    };
    readonly above: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Put the new layer right above this layer or layer group, in the group that one is in. Default: on top of all layers.";
    };
    readonly pixels: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "u8";
        };
        readonly optional: true;
        readonly doc: "What is on the new layer: a decoded bitmap, not a PNG or JPEG file (decoding is the caller's). RGBA row by row, straight (not premultiplied) alpha, 4 × rect.w × rect.h numbers from 0 to 255; a Uint8ClampedArray or Uint8Array goes in as it is. Outside rect the layer is blank. Goes with rect.";
    };
    readonly rect: {
        readonly schema: {
            readonly kind: "record";
            readonly fields: {
                readonly x: {
                    readonly schema: {
                        readonly kind: "number";
                    };
                };
                readonly y: {
                    readonly schema: {
                        readonly kind: "number";
                    };
                };
                readonly w: {
                    readonly schema: {
                        readonly kind: "number";
                    };
                };
                readonly h: {
                    readonly schema: {
                        readonly kind: "number";
                    };
                };
            };
        };
        readonly optional: true;
        readonly doc: "Where pixels goes, in texels of the image: x, y = its top left corner (0, 0 = the top left of the image), w, h = its size. Whole numbers, w and h at least 1, all inside the image; nothing is cropped for you. Goes with pixels.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.remove_layer", {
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
        readonly doc: "The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.set_layer", {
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
        readonly doc: "The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.";
    };
    readonly name: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The new name (not empty).";
    };
    readonly visible: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Whether the layer shows in the composited image.";
    };
    readonly opacity: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "0 to 1.";
    };
    readonly mode: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: `How its colors mix with what is below it in the same image (the words of W3C Compositing and Blending; source-over = normal): ${string}. A layer group also takes pass-through: what is in it mixes directly with what is below the group.`;
    };
    readonly clipping_mask: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = the layer shows only where the layer it is clipped to has paint: the first one below it that has no clipping mask itself, is visible and is not blank. With no such layer it does not show at all.";
    };
    readonly lock_alpha: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = painting (paint.stroke, paint.fill) recolors what is already on the layer and never changes its alpha, so blank texels stay blank; the eraser still erases. Commands that move or rescale texels, clear or merge do not look at it.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.set_reference_layer", {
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
        readonly doc: "The layer (its id, as paintLayers / paint.add_layer gave it). Not given = no reference layer.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.move_layer", {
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
        readonly doc: "The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.";
    };
    readonly to: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The place it ends up at among its siblings, counted from the bottom: 0 = the bottom, (number of siblings, itself included, − 1) = the top.";
    };
    readonly into_group: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Put it into this layer group. Default: it stays in the group it is in.";
    };
    readonly to_outermost: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = put it on the outermost level, in no group. Not together with into_group.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.duplicate_layer", {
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
        readonly doc: "The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.clear_layer", {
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
        readonly doc: "The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.merge_layer_down", {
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
        readonly doc: "The layer: its id as paintLayers / paint.add_layer gave it. An id means something only while this image stays open (undo and redo keep it; saving and reopening, or copying the image, gives new ids).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.merge_all_to_new_layer", {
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
    readonly name: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The name of the new layer (not empty; names need not be unique).";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.add_group", {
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
    readonly name: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly doc: "The name of the new group (not empty; names need not be unique).";
    };
    readonly above: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "Put the new group right above this layer or layer group, in the group that one is in. Default: on top of all layers.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.ungroup", {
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
    readonly group: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The layer group: its id as paintLayerTree / paint.add_group gave it. An id means something only while this image stays open.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.merge_group", {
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
    readonly group: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The layer group: its id as paintLayerTree / paint.add_group gave it. An id means something only while this image stays open.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.move_into_group", {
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
        readonly doc: "The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.";
    };
    readonly group: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The layer group: its id as paintLayerTree / paint.add_group gave it. An id means something only while this image stays open.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.move_out_of_group", {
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
        readonly doc: "The layer or the layer group: its id as paintLayerTree / paint.add_layer / paint.add_group gave it. An id means something only while this image stays open.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.set_background", {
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
    readonly color: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "The color, sRGB, as \"#rrggbb\".";
    };
    readonly visible: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Whether the background shows.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.fill", {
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
        readonly doc: "The layer of the image to fill in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer.";
    };
    readonly faces: {
        readonly schema: {
            readonly kind: "numbers";
            readonly of: "i32";
        };
        readonly doc: "The faces to fill (element indices of the stored mesh).";
    };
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
        readonly optional: true;
        readonly doc: "sRGB, each from 0 to 1. Not given only together with erase: true.";
    };
    readonly erase: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = clear the texels to blank instead (like the eraser, it does not look at lock_alpha); give no color. Default: false.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.flood_fill", {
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
        readonly doc: "The layer of the image to fill in (its id, as paintLayers / paint.add_layer gave it). Default: the top layer.";
    };
    readonly face: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly doc: "The face to start on (element index of the stored mesh).";
    };
    readonly texel: {
        readonly schema: {
            readonly kind: "tuple";
            readonly of: readonly [{
                readonly kind: "number";
            }, {
                readonly kind: "number";
            }];
        };
        readonly optional: true;
        readonly doc: "The texel to start from, [x, y]: whole numbers, from the top left of the image. Not given, or the face has no UVs yet = any texel of the face.";
    };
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
        readonly optional: true;
        readonly doc: "sRGB, each from 0 to 1. Not given only together with erase: true.";
    };
    readonly erase: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "true = clear the texels to blank instead (like the eraser, it does not look at lock_alpha); give no color. Default: false.";
    };
    readonly tolerance: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "0 to 100: how far a texel's color may be from the starting texel's and still be filled (OKLab distance; alpha counts too). Default: 20.";
    };
    readonly gap: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "A whole number of texels, 0 to 64: the flood does not pass through openings narrower than this, counted in the texels of the face the opening is on. 0 = off. Default: 0.";
    };
    readonly expand: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "A whole number of texels, 0 to 32: after the flood, grow the area by this many texels whatever their colors, diagonals included, so the half-transparent edge of a line gets covered. It grows across UV seams but not past the edges the flood stops at. It also covers a line in the same layer that is no wider than this. Default: 0.";
    };
    readonly stop_at_sharp: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Stop at sharp edges, as evaluated. Default: true.";
    };
    readonly stop_at_uv_seam: {
        readonly schema: {
            readonly kind: "boolean";
        };
        readonly optional: true;
        readonly doc: "Stop at edges marked as UV seams. Default: true.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.hue_saturation", {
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
        readonly doc: "The layer to change (its id, as paintLayers / paint.add_layer gave it).";
    };
    readonly hue: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: "How far the hue turns, in whole degrees, -180 to 180. Default: 0 (no change).";
    };
    readonly saturation: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: `${string} -100 to 100. Default: 0 (no change).`;
    };
    readonly brightness: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: `${string} -100 to 100. Default: 0 (no change).`;
    };
    readonly contrast: {
        readonly schema: {
            readonly kind: "number";
        };
        readonly optional: true;
        readonly doc: `${string} -100 to 100. Default: 0 (no change).`;
    };
    readonly saturation_method: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "linear (every texel by the same factor) or vibrance (texels that are already saturated change less). Default: linear.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.color_balance", {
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
        readonly doc: "The layer to change (its id, as paintLayers / paint.add_layer gave it).";
    };
    readonly shadows: {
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
        readonly optional: true;
        readonly doc: `${string}: [cyan to red, magenta to green, yellow to blue], each -100 to 100. Default: [0, 0, 0] (no change).`;
    };
    readonly midtones: {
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
        readonly optional: true;
        readonly doc: `${string}: [cyan to red, magenta to green, yellow to blue], each -100 to 100. Default: [0, 0, 0] (no change).`;
    };
    readonly highlights: {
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
        readonly optional: true;
        readonly doc: `${string}: [cyan to red, magenta to green, yellow to blue], each -100 to 100. Default: [0, 0, 0] (no change).`;
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.curves", {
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
        readonly doc: "The layer to change (its id, as paintLayers / paint.add_layer gave it).";
    };
    readonly rgb: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "record";
                readonly fields: {
                    readonly t: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The old value, 0 to 1.";
                    };
                    readonly v: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The new value, 0 to 1.";
                    };
                    readonly in_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: `The tangent on the side of the key before: ${string}. Default: clamped_auto.`;
                    };
                    readonly out_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: "The tangent on the side of the key after. Default: clamped_auto.";
                    };
                    readonly in_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for in_mode free. Default: 0.";
                    };
                    readonly out_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for out_mode free. Default: 0.";
                    };
                    readonly in_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "How far the handle reaches, as a part of the way to the key before, 0.05 to 1. Left out = not weighted.";
                    };
                    readonly out_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The same toward the key after.";
                    };
                };
            };
        };
        readonly optional: true;
        readonly doc: `${string}: keys in order of t. Default: no change.`;
    };
    readonly red: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "record";
                readonly fields: {
                    readonly t: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The old value, 0 to 1.";
                    };
                    readonly v: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The new value, 0 to 1.";
                    };
                    readonly in_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: `The tangent on the side of the key before: ${string}. Default: clamped_auto.`;
                    };
                    readonly out_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: "The tangent on the side of the key after. Default: clamped_auto.";
                    };
                    readonly in_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for in_mode free. Default: 0.";
                    };
                    readonly out_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for out_mode free. Default: 0.";
                    };
                    readonly in_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "How far the handle reaches, as a part of the way to the key before, 0.05 to 1. Left out = not weighted.";
                    };
                    readonly out_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The same toward the key after.";
                    };
                };
            };
        };
        readonly optional: true;
        readonly doc: `${string}: keys in order of t. Default: no change.`;
    };
    readonly green: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "record";
                readonly fields: {
                    readonly t: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The old value, 0 to 1.";
                    };
                    readonly v: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The new value, 0 to 1.";
                    };
                    readonly in_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: `The tangent on the side of the key before: ${string}. Default: clamped_auto.`;
                    };
                    readonly out_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: "The tangent on the side of the key after. Default: clamped_auto.";
                    };
                    readonly in_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for in_mode free. Default: 0.";
                    };
                    readonly out_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for out_mode free. Default: 0.";
                    };
                    readonly in_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "How far the handle reaches, as a part of the way to the key before, 0.05 to 1. Left out = not weighted.";
                    };
                    readonly out_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The same toward the key after.";
                    };
                };
            };
        };
        readonly optional: true;
        readonly doc: `${string}: keys in order of t. Default: no change.`;
    };
    readonly blue: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "record";
                readonly fields: {
                    readonly t: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The old value, 0 to 1.";
                    };
                    readonly v: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The new value, 0 to 1.";
                    };
                    readonly in_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: `The tangent on the side of the key before: ${string}. Default: clamped_auto.`;
                    };
                    readonly out_mode: {
                        readonly schema: {
                            readonly kind: "string";
                        };
                        readonly optional: true;
                        readonly doc: "The tangent on the side of the key after. Default: clamped_auto.";
                    };
                    readonly in_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for in_mode free. Default: 0.";
                    };
                    readonly out_tangent: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The slope dv/dt for out_mode free. Default: 0.";
                    };
                    readonly in_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "How far the handle reaches, as a part of the way to the key before, 0.05 to 1. Left out = not weighted.";
                    };
                    readonly out_weight: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly optional: true;
                        readonly doc: "The same toward the key after.";
                    };
                };
            };
        };
        readonly optional: true;
        readonly doc: `${string}: keys in order of t. Default: no change.`;
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.gradient_map", {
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
        readonly doc: "The layer to change (its id, as paintLayers / paint.add_layer gave it).";
    };
    readonly stops: {
        readonly schema: {
            readonly kind: "list";
            readonly of: {
                readonly kind: "record";
                readonly fields: {
                    readonly t: {
                        readonly schema: {
                            readonly kind: "number";
                        };
                        readonly doc: "The brightness, 0 to 1.";
                    };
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
                };
            };
        };
        readonly doc: "The color stops, in order of t (two may be at the same t). Before the first and after the last the color stays.";
    };
    readonly interpolation: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Between two stops: linear, constant (the color of the stop before) or ease. Default: linear.";
    };
    readonly color_space: {
        readonly schema: {
            readonly kind: "string";
        };
        readonly optional: true;
        readonly doc: "Where colors are mixed: srgb or oklab. Default: srgb.";
    };
}>, import("../api/registry.ts").ApiCommandSpec<"paint.split_layer_by_color", {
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
/** paint 这个模块。号从 1.0.0 起：paint.add_image、paint.stroke。2.1.0（2026-12-12，绘制工单第 16 刀）：多 paint.remap、paint.pack_remap、paint.unwrap_pack_remap（./remap.ts）。2.2.0（2026-12-12，绘制工单第 23 刀）：paint.stroke 的行为变了——同一步里同一张图、同一支笔的几条续成一笔（./commands.ts 文件头）。2.3.0（2026-12-13，绘制工单第 29 刀）：多 paint.repack。 2.5.0（2026-12-14，绘制工单第 32 刀）：多 paint.add_layer、paint.remove_layer、paint.set_layer、paint.move_layer，paint.stroke 多可以省的 layer。2.6.0（2026-12-15，绘制工单第 65 刀）：多 paint.fill。2.7.0（2026-12-15，绘制工单第 63 刀）：多 paint.hue_saturation、paint.color_balance。2.8.0（2026-12-15，绘制工单第 61 刀）：多 paint.set_background；paint.add_image 新建的画带背景的初值。2.9.0（2026-12-15，绘制工单第 64 刀）：多 paint.split_layer_by_color。 2.10.0（2026-12-15，绘制工单第 76 刀）：多 paint.curves、paint.gradient_map（./adjust.ts）。
 *  3.0.0（2026-12-16，绘制返工工单第 2 刀，user 批）：paint.stroke 一条就是完整的一笔（同一步里的几条不再自己续成一笔）；笔尖分几次给 = 写 unfinished、可以带 tail。 3.1.0（2026-12-16，绘制返工工单第 10 刀）：paint.stroke 收笔时把自己铺过、最后没画到的 face 的 uv 删掉。 3.2.0（2026-12-16，texel 的映射第 6 刀）：paint.stroke 的 brush 多可以省的 pixel_size（像素笔几格宽）。 3.3.0（2026-12-16，绘制返工工单第 4 刀，user 批）：paint.stroke 的 cells 只在收笔那一条交；写了 unfinished 的交空的。 3.4.0（2026-12-17，绘制工单第 88 刀）：多 paint.duplicate_layer、paint.clear_layer、paint.merge_layer_down、paint.merge_all_to_new_layer，paint.set_layer 多可以省的 mode。 3.5.0（2026-12-17，绘制工单第 89 刀）：多 paint.resample、paint.scale_atlas（改分辨率）。 3.6.0（2026-12-17，绘制工单第 90 刀）：paint.set_layer 多可以省的 clipping_mask、lock_alpha；锁着不透明度的图层上 paint.stroke、paint.fill 不替没有位置的面铺 uv。 */
export declare const PAINT_API: ApiModule<CommandNamesOf<typeof ALL>>;
