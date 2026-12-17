import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
/** auto uv 自己建这一列时用的名字（条目里明写着，文件里叫别的也行）。 */
export declare const TEXEL_DENSITY_SCALE = "texel_density_scale";
/** 这一列的声明：凭空 = 1；新长出来的面抄旁边；几张面并成一张 = 头一张的；夹在几张之间 = 占得最多的那一张的（不混出半截的倍数）。 */
export declare const densityScaleSpec: (name: string) => {
    readonly name: string;
    readonly type: "generic_float";
    readonly tuple_size: 1;
    readonly default_value: readonly [1];
    readonly inheritance: {
        readonly merge: "first";
        readonly grown: "neighbour";
        readonly differ: "quiet";
        readonly interpolation: "nearest";
    };
};
/** 面上的这一列；不在、不是一个面一个小数 = null。 */
export declare function densityScaleColumn(reader: AssetReader, asset: Guid, name: string): Float64Array | null;
export declare const isDensityScale: (v: number) => boolean;
/** 一张存着的面在一个 UV map 上的密度倍数：没有指派 = 1；指派了而列不在、数不对 = null。只读，给用户态（右键的读数、画笔估没铺过的面一个 texel 多大）。 */
export declare function texelDensityScaleOf(reader: AssetReader, asset: Guid, column: string, face: number): number | null;
