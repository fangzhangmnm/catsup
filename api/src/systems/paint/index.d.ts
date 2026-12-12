export { COLOR_SEMANTIC, IMAGE_ASSET_TYPE, IMAGE_MAPPING, IMAGE_MAPPING_ITEMS, IMAGE_MAPPING_VERSION, MAPPING_ROW, PAINT_IMAGE_MAPPING, PAINT_REGISTRATION, COLOR_SETTINGS, COLOR_SETTINGS_VERSION, isReadableColor, readImageMapping, readColorSettings, type ImageMappingRow, type ColorSettings } from "./properties.ts";
export { openPaintImagePixels, type ImagePixels, type ImageOnGraphics, type PaintImagePixels } from "./image-pixels.ts";
export { PAINT_COMMANDS } from "./commands.ts";
export { readyPaintImage } from "./image-pixels.ts";
import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { PAINT_COMMANDS } from "./commands.ts";
/** paint 这个模块。号从 1.0.0 起：paint.add_image、paint.stroke。 */
export declare const PAINT_API: ApiModule<CommandNamesOf<typeof PAINT_COMMANDS>>;
