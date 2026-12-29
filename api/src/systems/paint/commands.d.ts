import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { CommandComment } from "../../document-model/undo/index.ts";
import { type CommandContext } from "../api/registry.ts";
import { Painting } from "../../paint-blob/painting.ts";
/** 这几张存着的面要位置（叫 auto uv 铺），新得到位置的面落到的 texel 在照这个 UV map 画的每张图上清成空白、画布长到够大（搬 texel 的那个函数；这几张面 before 里没有位置，所以只有「清」）。
 *  交回铺上了哪几张。auto uv 说这个 UV map 不归它铺 = 不铺，交回 null（它说的那一句已经算进这一条说的话里，APIRegistry）。paint.stroke、paint.fill 共用（2026-12-15 第 65 刀从 paint.stroke 里提出来的）。 */
export declare function layFaces(ctx: CommandContext, cmd: string, guid: Guid, column: string, faces: Iterable<number>): readonly number[] | null;
/** 这个图层锁着不透明度吗。锁着 = 往上画只改已有的 texel 的颜色，没有位置的面上本来就没有可以改色的，所以不替它们铺 uv（绘制工单第 90 刀）。橡皮不归这一条：锁不管它。 */
export declare const alphaLocked: (painting: Painting, layer: number) => boolean;
/** 锁着的图层上碰到了没有位置的面：一张都不铺，说一句 paintLayerLocked。toLay 就地清空。paint.stroke、paint.fill 共用。 */
export declare function skipUnplaced(comment: (c: CommandComment) => void, cmd: string, guid: Guid, layer: number, toLay: Set<number>): void;
/** 这一列占着的范围比画布大 = 画布长大（只往大长）。 */
export declare function growToUvMap(ctx: CommandContext, image: Guid, painting: Painting, owners: {
    readonly width: number;
    readonly height: number;
}): void;
/** 照这个 UV map 画的每张图的每个图层。 */
export declare function layersAlong(ctx: CommandContext, guid: Guid, column: string): {
    readonly image: Guid;
    readonly layer: number;
}[];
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
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof PAINT_COMMANDS> {
    }
}
