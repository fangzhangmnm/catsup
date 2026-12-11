// src/systems/paint/properties.ts —— 绘制系统定义的两个 property：image_mapping（住 mesh 的定义）、color_settings（住图）。名字、号、值长什么样、怎么读。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 4 刀）。
// 样子 = 数据契约 ai-docs/20261209-paint-data-contract.md 第三、四节（user 12-09 看过）：
//   "image_mapping": { "items": { "color": { "image": { "own": "<图的 GUID>" }, "uv": "UVMap" }, "tile_uv": { "uv": "UVMap.001" } } }
//     · image 是归属的引用（绘制工单第 9 刀，2026-12-10；image_mapping 1.1.0）：一张照 UV 画的图只跟着一个定义的一行（「占着哪里」从这个定义的 UV 列算，
//       两个定义共用一张图会各自铺到同一块空地上）。元婴的规矩 one-owner 守着；抄定义时图跟着抄一份。
//       image 写成普通的引用 { "ref": … } 的行（1.0.0 的写法）= 读不懂的一行，不交、原样留在文件里；没有转换。
//     · items 里一个键 = 一个语义的名字；值 = 照角上的哪一列 UV（uv，必须写）、这个语义的像素在哪张图里（image，可以不写）。
//     · 多张图照语义的名字排，没有「第几张」（user 12-09：「不要用123位置来区分，而是image mapping里面排」）；读出来的行照名字排好，先后不作数。
//     · 带图的一行里，uv 那一列的数是那张图的像素坐标：原点左上、u 往右、v 往下、整数在像素的角上。这句话是 image_mapping 1.0.0 的定义的一部分。
//   "color_settings": { "data": "color", "colorspace": "sRGB", "alpha_mode": "STRAIGHT" }
//     · 说图的字节里的像素是哪种数。data 第一期只有 "color"；colorspace、alpha_mode 是 Blender 的 Image 上的两个名字和取值。
// 元婴只知道它们是 property（真相，进文件、进撤销），不知道意思。意思是绘制系统定的，所以定义（名字 → 号）写在这里，随登记单交给文档的口。
// 读到不对劲的不替人修：一行读不懂（不是字典、没有 uv、image 不是归属的引用）= 这一行不交，别的行照交；整个值的样子不对 = 一行都不交。
//   image 指着的东西在不在、是不是图，uv 写的列在不在，这里看不到（这里只有 property 的值）：列由「交给显示的三角形和线」看，图由 ./image-pixels.ts 看。
// 这个文件不碰浏览器，不 import 用户态，不认识显示和渲染引擎。
import { version, type Version } from "../../backward-compatibility/index.ts";

/** 定义上的 property：哪个语义 → 哪张图、照哪一列 UV。 */
export const IMAGE_MAPPING = "image_mapping";
export const IMAGE_MAPPING_VERSION: Version = version(1, 1, 0);   // 1.1.0（2026-12-10，绘制工单第 9 刀）：带图的行的 image 从引用改成归属的引用
/** 一行一行放在值里的哪个键。 */
export const IMAGE_MAPPING_ITEMS = "items";
/** 一行里的键。 */
export const MAPPING_ROW = Object.freeze({ image: "image", uv: "uv" } as const);
/** 图上的 property：字节里的像素是哪种数。 */
export const COLOR_SETTINGS = "color_settings";
export const COLOR_SETTINGS_VERSION: Version = version(1, 0, 0);
/** 第一期唯一的语义：颜色（没有材质的面，显示直接读它）。 */
export const COLOR_SEMANTIC = "color";
/** 图这种 asset 类型的名字（元婴的名单里的那一个）。 */
export const IMAGE_ASSET_TYPE = "images";

type Dict = { readonly [k: string]: unknown };
const isDict = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);

/** 读出来的一行：语义的名字、照哪一列（角上的列名）、哪张图（这一行不带图 = null）。 */
export interface ImageMappingRow { readonly name: string; readonly uv: string; readonly image: string | null }

/** image_mapping 的值 → 一行一行，照语义的名字排好。没写、样子不对 = 空；读不懂的行不交。 */
export function readImageMapping(value: unknown): readonly ImageMappingRow[] {
  if (!isDict(value) || !isDict(value[IMAGE_MAPPING_ITEMS])) return [];
  const items = value[IMAGE_MAPPING_ITEMS] as Dict, rows: ImageMappingRow[] = [];
  for (const name of Object.keys(items).sort()) {
    const raw = items[name];
    if (name === "" || !isDict(raw)) continue;
    const uv = raw[MAPPING_ROW.uv], image = raw[MAPPING_ROW.image];
    if (typeof uv !== "string" || uv === "") continue;
    if (image === undefined) { rows.push({ name, uv, image: null }); continue; }
    // 归属的引用 = 恰好一个键 own 的字典（元婴管引用的那一层认的就是这个样子）
    if (!isDict(image) || Object.keys(image).length !== 1 || typeof image.own !== "string") continue;
    rows.push({ name, uv, image: image.own });
  }
  return rows;
}

/** 给「交给显示的三角形和线」的读法（总接线递；显示不 import 绘制系统）：它读哪几个 property、怎么读成一行一行。 */
export const PAINT_IMAGE_MAPPING: { readonly keys: ReadonlySet<string>; read(properties: Readonly<Record<string, unknown>>): readonly ImageMappingRow[] } = Object.freeze({
  keys: new Set([IMAGE_MAPPING]) as ReadonlySet<string>,
  read: (properties: Readonly<Record<string, unknown>>) => readImageMapping(properties[IMAGE_MAPPING]),
});

/** 读出来的 color_settings。 */
export interface ColorSettings { readonly data: string; readonly colorspace: string; readonly alphaMode: string }
/** color_settings 的值 → 三栏。没写、样子不对 = null。 */
export function readColorSettings(value: unknown): ColorSettings | null {
  if (!isDict(value) || typeof value.data !== "string" || typeof value.colorspace !== "string" || typeof value.alpha_mode !== "string") return null;
  return { data: value.data, colorspace: value.colorspace, alphaMode: value.alpha_mode };
}
/** 这一版读得出像素的那一种：颜色、sRGB、不预乘。别的 = 这张图的像素这个程序读不了（显示不画，图原样带着）。 */
export const isReadableColor = (f: ColorSettings | null): boolean => f !== null && f.data === "color" && f.colorspace === "sRGB" && f.alphaMode === "STRAIGHT";

/** 文档的登记单：两个 property 的定义。image_mapping 只住定义：部件的覆盖里写了不起作用，写覆盖的命令拒（和 modifiers 同一个做法）。 */
export const PAINT_REGISTRATION = Object.freeze({
  name: "paint",
  properties: Object.freeze({ [IMAGE_MAPPING]: IMAGE_MAPPING_VERSION, [COLOR_SETTINGS]: COLOR_SETTINGS_VERSION }),
  definitionOnly: Object.freeze([IMAGE_MAPPING]),
});
