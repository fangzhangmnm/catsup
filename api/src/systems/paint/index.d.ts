export { COLOR_SEMANTIC, IMAGE_ASSET_TYPE, IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, IMAGE_MAPPING_VERSION, MAPPING_ROW, PAINT_IMAGE_MAPPING, PAINT_REGISTRATION, PIXEL_FORMAT, PIXEL_FORMAT_VERSION, isReadableColor, readImageMapping, readPixelFormat, type ImageMappingRow, type PixelFormat } from "./properties.ts";
export { openPaintImagePixels, type ImagePixels, type ImageOnGraphics, type PaintImagePixels } from "./image-pixels.ts";
export { PAINT_COMMANDS } from "./commands.ts";
export { readyPaintImage } from "./image-pixels.ts";
import type { ApiModule } from "../api/registry.ts";
/** paint 这个模块。号从 1.0.0 起：paint.addImage、paint.stroke。 */
export declare const PAINT_API: ApiModule;
