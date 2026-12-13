import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { type CommandContext } from "../api/registry.ts";
/** 取样方式（名字照 glTF、gamedev 的 filter mode；不叫 interpolation——那是 attribute 继承里的另一个概念）。 */
export type RemapFilter = "nearest" | "linear";
/** 一条命令开头记下的 before：最后那一份的这一列（拷贝）和它的「每一格归谁」里要用的几样（拷贝）。 */
export interface RemapBefore {
    readonly faceRows: number;
    readonly uv: Float64Array;
    readonly width: number;
    readonly height: number;
    /** before 的每一格归哪一块多边形（−1 = 没人）。 */
    readonly owner: Int32Array;
    /** 最后那一份的面 → before 里它的那一块多边形；没有 = −1。 */
    readonly polygonOfFace: Int32Array;
}
/** 搬了几张存着的面：原样拷贝、重采样、清成空白。 */
export interface RemapCounts {
    readonly copied: number;
    readonly resampled: number;
    readonly cleared: number;
}
/** 这个定义的这一列现在的样子，拷一份。这一列不在、读不出 = null（这时每张面都算 before 里没有 uv）。 */
export declare function remapBefore(ctx: CommandContext, guid: Guid, column: string): RemapBefore | null;
/** image_mapping 里照这一列画的每一张 image（去重，照行的先后）。 */
export declare function imagesOn(r: AssetReader, guid: Guid, column: string): Guid[];
/** 照 before 和这一列现在的值搬 texel：faces = 点名的存着的面（null = 全部）；images = 要跟的 image（每张都先读得出、摊开着，否则整条不做）。
 *  命令的上下文里叫；写只经 document.asset.edit_blob。交回搬了几张存着的面。 */
export declare function remapTexels(ctx: CommandContext, cmd: string, guid: Guid, before: RemapBefore | null, column: string, faces: ReadonlySet<number> | null, images: readonly Guid[], filter: RemapFilter): RemapCounts;
/** 绘制系统搬 texel 的三条命令。 */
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
declare module "../api/registry.ts" {
    interface ApiCommandMap extends CommandMapOf<typeof REMAP_COMMANDS> {
    }
}
