export { COLOR_SEMANTIC, IMAGE_ASSET_TYPE, IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, IMAGE_MAPPING_VERSION, MAPPING_ROW, PAINT_IMAGE_MAPPING, PAINT_REGISTRATION, PIXEL_FORMAT, PIXEL_FORMAT_VERSION, isReadableColor, readImageMapping, readPixelFormat, type ImageMappingRow, type PixelFormat } from "./properties.ts";
export { openPaintImagePixels, type ImagePixels, type PaintImagePixels } from "./image-pixels.ts";
export { paintCommands, type PaintFinalSurface, type PaintReads } from "./commands.ts";
export { readyPaintImage } from "./image-pixels.ts";
import type { ApiModule } from "../api/registry.ts";
import { type PaintReads } from "./commands.ts";
/** paint 这个模块（一份文档一个：命令带着这份文档的两样派生数据的读法）。号从 1.0.0 起：paint.addImage、paint.stroke。 */
export declare function paintApi(reads: PaintReads): ApiModule;
