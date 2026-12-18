// src/image-import/index.ts —— 导入模块的唯一入口：一次导入的四个口（导入工单第一期第 2 刀）。
// created 2026-12-18 by Claude Opus 5.5。
//
// 导入模块是另一个星球（导入工单第二节第 1 条）：进去的是一张图的字节，出来的是一张图的像素和几样说明。
// 这个文件夹不 import 外面的任何东西、不碰浏览器的全局（守卫 test/image-import-guard.test.ts）；解码由用它的 app 照口 `Decode` 递。
// 用它的 app 只从这个文件拿东西。
//
// 四个口：
//   1. 打开一张图   openImageImport(字节, 解码的口) → 一次导入（原图解好码、拿在这一次导入的内存里）
//   2. 改配方       setOutput(要改的几格) → 新的配方（不对 = 抛 ImageImportError "recipeNotRight"，配方不变）
//   3. 要一张预览   preview(最长边) → 照配方、再缩到不超过这个最长边的图（只给眼睛看，快）
//   4. 确定         confirm() → 照配方的图、说明、配方（配方是合同：存下来、交回去都是它）
// close() = 放掉原图；之后再叫哪个口都抛 "closed"。什么时候放归用它的人（三维：马后炮收起时，导入工单第二节第 6 条）。

import { type Bitmap, type Decode, bitmapProblem } from "./bitmap.ts";
import { type Developed, develop } from "./develop.ts";
import { DEFAULT_OUTPUT, type Recipe, type RecipeOutput, outputProblem } from "./recipe.ts";

export type { Bitmap, Decode } from "./bitmap.ts";
export { hasAlpha } from "./bitmap.ts";
export type { Developed, DevelopNotes } from "./develop.ts";
export { develop } from "./develop.ts";
export type { Recipe, RecipeOutput, RecipeSource, Sampling } from "./recipe.ts";
export { DEFAULT_OUTPUT, SAMPLINGS, outputSize } from "./recipe.ts";

/** 做不了的事：code 给用它的 app 照着说给人听，message 给开发者。 */
export type ImageImportCode = "decodeFailed" | "notABitmap" | "recipeNotRight" | "closed";
export class ImageImportError extends Error {
  readonly code: ImageImportCode;
  constructor(code: ImageImportCode, message: string) { super(`${code}: ${message}`); this.code = code; this.name = "ImageImportError"; }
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
export async function openImageImport(input: ImageImportInput, decode: Decode): Promise<ImageImport> {
  let source: Bitmap;
  try { source = await decode(input.bytes, input.mimeType); }
  catch (e) { throw new ImageImportError("decodeFailed", `could not decode ${JSON.stringify(input.name)}: ${e instanceof Error ? e.message : String(e)}`); }
  const bad = bitmapProblem(source);
  if (bad) throw new ImageImportError("notABitmap", `the decoder gave back something that is not a bitmap: ${bad}`);
  return openFromBitmap(source, input.name);
}

/** 已经是位图的（测试；以后从别的口来的像素）：不解码，别的同 openImageImport。位图要不要拷一份归叫的人；这里不改它。 */
export function openFromBitmap(source: Bitmap, name: string): ImageImport {
  const bad = bitmapProblem(source);
  if (bad) throw new ImageImportError("notABitmap", bad);
  let held: Bitmap | null = source;
  let recipe: Recipe = { source: { name, width: source.width, height: source.height }, output: DEFAULT_OUTPUT };
  let full: Developed | null = null;   // 照现在的配方算过的整张；配方变了就扔
  const live = (): Bitmap => { if (!held) throw new ImageImportError("closed", "this import was closed"); return held; };
  const developed = (): Developed => (full ??= develop(live(), recipe));
  return {
    recipe: () => { live(); return recipe; },
    setOutput(change) {
      live();
      const output: RecipeOutput = { ...recipe.output, ...change };
      const why = outputProblem(output);
      if (why) throw new ImageImportError("recipeNotRight", why);
      if (output.longest_edge !== recipe.output.longest_edge || output.sampling !== recipe.output.sampling) { recipe = { ...recipe, output }; full = null; }
      return recipe;
    },
    preview(longestEdge) {
      const src = live();
      if (!(Number.isInteger(longestEdge) && longestEdge >= 1)) throw new ImageImportError("recipeNotRight", `preview's longest edge is a whole number of pixels, at least 1 (got ${longestEdge})`);
      const cap = recipe.output.longest_edge;
      if (cap !== null && cap <= longestEdge) return developed();
      if (cap === null && Math.max(src.width, src.height) <= longestEdge) return developed();
      return develop(src, { ...recipe, output: { ...recipe.output, longest_edge: longestEdge } });
    },
    confirm: () => ({ ...developed(), recipe }),
    close() { held = null; full = null; },
  };
}
