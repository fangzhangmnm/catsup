import { type Version } from "../../backward-compatibility/index.ts";
/** 定义上的 property：哪个语义 → 哪张图、照哪一列 UV。 */
export declare const IMAGE_MAPPING = "image_mapping";
export declare const IMAGE_MAPPING_VERSION: Version;
/** 一行一行放在值里的哪个键。 */
export declare const IMAGE_MAPPING_ITEMS = "items";
/** 一行里的键。 */
export declare const MAPPING_ROW: Readonly<{
    readonly image: "image";
    readonly uv: "uv";
}>;
/** 图上的 property：字节里的像素是哪种数。 */
export declare const COLOR_SETTINGS = "color_settings";
export declare const COLOR_SETTINGS_VERSION: Version;
/** 第一期唯一的语义：颜色（没有材质的面，显示直接读它）。 */
export declare const COLOR_SEMANTIC = "color";
/** 图这种 asset 类型的名字（元婴的名单里的那一个）。 */
export declare const IMAGE_ASSET_TYPE = "images";
/** 读出来的一行：语义的名字、照哪一列（角上的列名）、哪张图（这一行不带图 = null）。 */
export interface ImageMappingRow {
    readonly name: string;
    readonly uv: string;
    readonly image: string | null;
}
/** image_mapping 的值 → 一行一行，照语义的名字排好。没写、样子不对 = 空；读不懂的行不交。 */
export declare function readImageMapping(value: unknown): readonly ImageMappingRow[];
/** 给「交给显示的三角形和线」的读法（总接线递；显示不 import 绘制系统）：它读哪几个 property、怎么读成一行一行。 */
export declare const PAINT_IMAGE_MAPPING: {
    readonly keys: ReadonlySet<string>;
    read(properties: Readonly<Record<string, unknown>>): readonly ImageMappingRow[];
};
/** 读出来的 color_settings。 */
export interface ColorSettings {
    readonly data: string;
    readonly colorspace: string;
    readonly alphaMode: string;
}
/** color_settings 的值 → 三栏。没写、样子不对 = null。 */
export declare function readColorSettings(value: unknown): ColorSettings | null;
/** 这一版读得出像素的那一种：颜色、sRGB、不预乘。别的 = 这张图的像素这个程序读不了（显示不画，图原样带着）。 */
export declare const isReadableColor: (f: ColorSettings | null) => boolean;
/** 文档的登记单：两个 property 的定义。image_mapping 只住定义：部件的覆盖里写了不起作用，写覆盖的命令拒（和 modifiers 同一个做法）。 */
export declare const PAINT_REGISTRATION: Readonly<{
    name: "paint";
    properties: Readonly<{
        image_mapping: Version;
        color_settings: Version;
    }>;
    definitionOnly: readonly string[];
}>;
