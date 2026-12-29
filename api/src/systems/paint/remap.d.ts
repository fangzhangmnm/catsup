import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { type CommandContext } from "../api/registry.ts";
import { PAINTING_WARP_FILTERS, type PaintingRegionIds, type PaintingRegionRect } from "../../paint-blob/painting.ts";
import { type Dict } from "./reads.ts";
import { type LayerPairingHow } from "./layer-pairing.ts";
import { type Rect } from "./region-rects.ts";
/** 取样方式（名字照 glTF、gamedev 的 filter mode；不叫 interpolation——那是 attribute 继承里的另一个概念）。 */
export type RemapFilter = (typeof PAINTING_WARP_FILTERS)[number];
/** 整格平移：存着的面 → 平移了几格；不在里面的点了名的面 = 没有平移。 */
export interface RemapShifts {
    readonly shifts: ReadonlyMap<number, readonly [number, number]>;
}
/** auto_uv.pack、auto_uv.receive 交回的 moved、shifts → 搬 texel 用的样子。 */
export declare function remapShiftsOf(out: Dict): RemapShifts;
/** 一张区号图：几个矩形，各指着 ids 里的一截（样子 = 画的底座的 warp 的 to、readable）。 */
export interface Regions {
    readonly ids: PaintingRegionIds;
    readonly rects: readonly PaintingRegionRect[];
}
/** 一条命令开头记下的 before：点了名的面在最后那一份上的这一列；要重采样的再加它们的 texel 归谁。只拷这几张面的（绘制返工工单第 12 刀，2026-12-16）。 */
export interface RemapBefore {
    readonly faceRows: number;
    /** 点了名的、有位置的小面（最后那一份的行号）→ 它在哪一块（how 是 "whole_texels" = 没问，都是 0）、它那一圈角的值（照圈的先后，u、v 两个一组）。不在里面 = before 里没有位置，或者没有点名。 */
    readonly faces: ReadonlyMap<number, {
        readonly block: number;
        readonly uv: Float64Array;
    }>;
    /** 每张小面在 before 里有没有位置（1 = 有），不管点没点名：搬的时候碰到有位置、却没有点名的 = 抛，不当成没画过的去清。 */
    readonly placed: Uint8Array;
    /** 源的区号图：盖住这几块的矩形里，before 的每一格归哪一块（没人 = nobody 那个数，没有一行会读它）。how 是 "whole_texels" = null。 */
    readonly regions: Regions | null;
}
/** 之后这几张面会怎么变："whole_texels" = 只会平移整数格、或者本来没有位置（不用抄 before 的归属）；"any" = 说不准，可能要重采样。 */
export type RemapHow = "whole_texels" | "any";
/** 搬了几张存着的面：原样拷贝、重采样、清成空白。 */
export interface RemapCounts {
    readonly copied: number;
    readonly resampled: number;
    readonly cleared: number;
}
/** 几个矩形，各要一截自己的 ids，一截接一截排。 */
export declare function stacked(rects: readonly Rect[], like?: new (cells: number) => PaintingRegionIds): Regions;
/** 这个定义的这一列现在的样子，拷下 faces（存着的面；null = 全部）的那几块：之后 remapTexels 点名的面、在这里有位置的，都要在 faces 里。
 *  how = 之后这几张面会怎么变；说 "whole_texels" 而碰到要重采样的 = remapTexels 抛。
 *  这几张面现在都没有位置 = 没有要拷的，也不去问「每一格归谁」。这一列不在、读不出 = null（这时每张面都算 before 里没有 uv）。 */
export declare function remapBefore(ctx: CommandContext, guid: Guid, column: string, faces?: ReadonlySet<number> | null, how?: RemapHow): RemapBefore | null;
/** image_mapping 里照这一列画的每一张 image（去重，照行的先后）。 */
export declare function imagesOn(r: AssetReader, guid: Guid, column: string): Guid[];
/** 有几张面的 texel 在搬之前住在另一张 image 里（绘制工单第 28 刀）：这些面是从别的定义搬进这个定义的，uv 的数照抄过来、还没有 texel 跟着。
 *  faces = 这几张存着的面（要在点了名的面里）；images = 要跟的每张 image（这个定义的）→ 这几张面的 texel 现在住的那张 image。没有对着的源的 image 上，这几张面落到的格清成空白。
 *  这些面只许是整格位移（auto uv 收下的时候只平移整数个 texel，filter 那一格交 RemapShifts）：逐字节拷贝；不是整格 = 整条不做。两张 image 的图层照 layer-pairing.ts 配。 */
export interface RemapFrom {
    readonly faces: ReadonlySet<number>;
    readonly images: ReadonlyMap<Guid, Guid>; /** 图层怎么配（不给 = 照名字合）。 */
    readonly layers?: LayerPairingHow; /** 这一下刚新建的 image：源的参考层跟过来（layer-pairing.ts 第 4 条）。 */
    readonly fresh?: ReadonlySet<Guid>;
}
/** 一张 image 从另一张收 texel 时图层是怎么配的：进了现成的图层的有几层、新建了几层、配上了而混合模式或者不透明度不一样的图层的名字（照目的那一层的设置并的）。 */
export interface RemapLayers {
    readonly image: Guid;
    readonly from: Guid;
    readonly matched: number;
    readonly created: number;
    readonly differing: readonly string[];
}
/** 照 before 和这一列现在的值搬 texel：faces = 点名的存着的面（null = 全部）；images = 要跟的 image（每张都先读得出、摊开着，否则整条不做）。
 *  filter = 重采样的面怎么读；交 RemapShifts = 这几张面都是整格平移、各平移几格，没有重采样。
 *  命令的上下文里叫；写只经 document.asset.edit_blob。交回搬了几张存着的面。 */
export declare function remapTexels(ctx: CommandContext, cmd: string, guid: Guid, before: RemapBefore | null, column: string, faces: ReadonlySet<number> | null, images: readonly Guid[], filter: RemapFilter | RemapShifts, from?: RemapFrom): RemapCounts & {
    readonly layers?: readonly RemapLayers[];
};
/** 一个区怎么搬：哪一种、读源的哪个区（−1 = 不看）、六个数。 */
export type Row = readonly [kind: number, read: number, by: readonly number[]];
export declare const KEEP: Row, CLEAR: Row;
export declare const NO_REGIONS: Regions;
export declare const rowBuffers: (rows: readonly Row[]) => {
    kind: Uint8Array<ArrayBuffer>;
    read: Int32Array<ArrayBuffer>;
    by: Float64Array<ArrayBuffer>;
};
/** 一张面都不点。 */
export declare const NO_FACES: ReadonlySet<number>;
/** 改分辨率、改密度倍数之后画布超过这么多 texel（4096 × 4096）= 先不做、说 canvasTooBig，叫的人问过人再带着 allow_large_canvas 叫一次（user 2026-12-17：「需要和其他的护栏对齐，其他的都是yes no的」）。
 *  数是【AI 定的】：重采样另拼的区号图、新的图块照格子数占内存，再大 iPad 上可能被系统关掉。一边超过 PAINTING_MAX_SIDE = 存不了，问也没用，说 canvasCannotHold。 */
export declare const RESAMPLE_MOST_TEXELS: number;
/** 改分辨率的几种取样，照画画软件「画布重采样」的先后，第一个 = 默认。 */
export declare const RESAMPLE_FILTERS: readonly ["bicubic", "area", "linear", "spline", "nearest"];
/** 绘制系统搬 texel 的七条命令。 */
export declare const REMAP_COMMANDS: readonly [import("../api/registry.ts").ApiCommandSpec<"paint.remap", {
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
}>];
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof REMAP_COMMANDS> {
    }
}
