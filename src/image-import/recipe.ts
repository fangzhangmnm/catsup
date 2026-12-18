// src/image-import/recipe.ts —— 导入模块的真相：一份配方（导入工单第二节第 2 条）。
// created 2026-12-18 by Claude Opus 5.5（导入工单第一期第 2 刀）。
//
// 导入模块是另一个星球（导入工单第二节第 1 条）：这个文件夹不 import 文件夹外面的任何东西（守卫 test/image-import-guard.test.ts），
// 不认识文档、mesh、UV、图层。以后要做透视时整个提出来成家族的库（第二节第 4 条），所以名字、样子都不带三维的词。
//
// 配方 = 一份小的 JSON：源图是哪一张 + 输出多大、怎么取样。源图的字节不在配方里（只住一次导入的内存里，第二节第 6 条）。
// 第一天只有两格（工单第四节第 2 刀）：source、output。往后加裁剪、透视、调色 = 这里多一格、develop.ts 多一步。

/** 取样的方式：只管缩小（导入模块不放大）。
 *  area = 每个输出像素照它盖住的那一块源像素按面积平均（照预乘的颜色平均，透明的像素的颜色不渗进来）；
 *  nearest = 取输出像素中心落到的那一个源像素（像素画）。名字照画画软件、三维 paint.resample 的词。 */
export const SAMPLINGS = ["area", "nearest"] as const;
export type Sampling = (typeof SAMPLINGS)[number];

/** 源图：只记认得出它的几样，不带字节。width、height = 解码之后的像素数。 */
export interface RecipeSource {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

/** 输出：最长边上限（像素；null = 不限，照源图的大小）和取样。源图最长边不超过上限 = 原样，不放大。 */
export interface RecipeOutput {
  readonly longest_edge: number | null;
  readonly sampling: Sampling;
}

export interface Recipe {
  readonly source: RecipeSource;
  readonly output: RecipeOutput;
}

/** 新开一张图时的输出：不限大小、按面积平均。 */
export const DEFAULT_OUTPUT: RecipeOutput = { longest_edge: null, sampling: "area" };

/** 配方里一格不对：交回一句英文的原因（给开发者看；给人看的话由用这个模块的 app 照 code 说），对 = null。 */
export function outputProblem(o: RecipeOutput): string | null {
  if (o.longest_edge !== null && !(Number.isInteger(o.longest_edge) && o.longest_edge >= 1)) return `longest_edge is a whole number of pixels, at least 1, or null (got ${JSON.stringify(o.longest_edge)})`;
  if (!(SAMPLINGS as readonly string[]).includes(o.sampling)) return `sampling is one of ${SAMPLINGS.join(", ")} (got ${JSON.stringify(o.sampling)})`;
  return null;
}

/** 照配方输出多大：源图最长边不超过上限 = 源图的大小；超过 = 等比缩到最长边正好是上限，短边四舍五入、至少 1。 */
export function outputSize(r: Recipe): { readonly width: number; readonly height: number } {
  const { width: w, height: h } = r.source, cap = r.output.longest_edge, longest = Math.max(w, h);
  if (cap === null || longest <= cap) return { width: w, height: h };
  const scale = cap / longest;
  return w >= h ? { width: cap, height: Math.max(1, Math.round(h * scale)) } : { width: Math.max(1, Math.round(w * scale)), height: cap };
}
