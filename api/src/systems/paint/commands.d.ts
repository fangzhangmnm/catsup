import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { type CommandContext } from "../api/registry.ts";
import type { Painting } from "../../paint-blob/painting.ts";
/** 一笔的一段：把一批 texel（每个的 coverage）一条 edit_blob 交给画的包装的 land（绘制工单第 82 刀：texel 和 coverage 走 buffers，类型化数组，不分块）。
 *  cells = 一个 texel 两个数（列、行）；amount 照 cells 的先后，是这一笔到现在为止的总数；pen 一样的续成一笔。
 *  had = 这些 texel 上开着的这一笔已经攒了多少（照 cells 的先后；不给 = 都当 0）：只交总数比它大的 texel——别的 texel 画的包装那边留大的，交了也不变。
 *  落下去四舍五入是 0 的也要交（下一段接着攒的时候要读到它）。
 *  交回 = 落下去看得见的 texel 有几个（每通道 8 位，四舍五入之后不是 0；数的是全部碰到的，不只是这一段涨了的）。 */
export declare function land(ctx: CommandContext, image: Guid, cells: Int32Array, amount: Float32Array, how: {
    readonly layer: number;
    readonly color: readonly number[];
    readonly erase: boolean;
    readonly pen: string;
}, had?: Float32Array): number;
/** 这几张存着的面要位置（叫 auto uv 铺），新得到位置的面落到的 texel 在照这个 UV map 画的每张图上清成空白、画布长到够大（搬 texel 的那个函数；这几张面 before 里没有位置，所以只有「清」）。
 *  auto uv 说这个 UV map 不归它铺 = 不铺，交回 false（它说的那一句已经算进这一条说的话里，APIRegistry）。paint.stroke、paint.fill 共用（2026-12-15 第 65 刀从 paint.stroke 里提出来的）。 */
export declare function layFaces(ctx: CommandContext, cmd: string, guid: Guid, column: string, faces: Iterable<number>): boolean;
/** 这一列占着的范围比画布大 = 画布长大（只往大长）。 */
export declare function growToUvMap(ctx: CommandContext, image: Guid, painting: Painting, owners: {
    readonly width: number;
    readonly height: number;
}): void;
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
                    readonly doc: "Pixel pen: a texel is either fully inside a tip or not at all; the texel a tip sits on is always inside.";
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
