import { type Bitmap, type Decode } from "./bitmap.ts";
import { type Developed } from "./develop.ts";
import { type Recipe, type RecipeOutput } from "./recipe.ts";
export type { Bitmap, Decode } from "./bitmap.ts";
export { hasAlpha } from "./bitmap.ts";
export type { Developed, DevelopNotes } from "./develop.ts";
export { develop } from "./develop.ts";
export type { Recipe, RecipeOutput, RecipeSource, Sampling } from "./recipe.ts";
export { DEFAULT_OUTPUT, SAMPLINGS, outputSize } from "./recipe.ts";
/** 做不了的事：code 给用它的 app 照着说给人听，message 给开发者。 */
export type ImageImportCode = "decodeFailed" | "notABitmap" | "recipeNotRight" | "closed";
export declare class ImageImportError extends Error {
    readonly code: ImageImportCode;
    constructor(code: ImageImportCode, message: string);
}
/** 一张要导入的图：字节、名字（文件名；粘贴进来的由叫的人起）、可以有的 MIME 类型。 */
export interface ImageImportInput {
    readonly bytes: Uint8Array;
    readonly name: string;
    readonly mimeType?: string;
}
export interface ConfirmedImport extends Developed {
    readonly recipe: Recipe;
}
export interface ImageImport {
    /** 现在的配方（JSON，可以原样存下来）。 */
    recipe(): Recipe;
    setOutput(change: Partial<RecipeOutput>): Recipe;
    preview(longestEdge: number): Developed;
    confirm(): ConfirmedImport;
    close(): void;
}
/** 打开一张图：解码、查位图的样子，配方的输出照 DEFAULT_OUTPUT。 */
export declare function openImageImport(input: ImageImportInput, decode: Decode): Promise<ImageImport>;
/** 已经是位图的（测试；以后从别的口来的像素）：不解码，别的同 openImageImport。位图要不要拷一份归叫的人；这里不改它。 */
export declare function openFromBitmap(source: Bitmap, name: string): ImageImport;
