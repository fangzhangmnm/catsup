/** 取样的方式：只管缩小（导入模块不放大）。
 *  area = 每个输出像素照它盖住的那一块源像素按面积平均（照预乘的颜色平均，透明的像素的颜色不渗进来）；
 *  nearest = 取输出像素中心落到的那一个源像素（像素画）。名字照画画软件、三维 paint.resample 的词。 */
export declare const SAMPLINGS: readonly ["area", "nearest"];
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
export declare const DEFAULT_OUTPUT: RecipeOutput;
/** 配方里一格不对：交回一句英文的原因（给开发者看；给人看的话由用这个模块的 app 照 code 说），对 = null。 */
export declare function outputProblem(o: RecipeOutput): string | null;
/** 照配方输出多大：源图最长边不超过上限 = 源图的大小；超过 = 等比缩到最长边正好是上限，短边四舍五入、至少 1。 */
export declare function outputSize(r: Recipe): {
    readonly width: number;
    readonly height: number;
};
