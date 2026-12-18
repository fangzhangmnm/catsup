// src/image-import/develop.ts —— 配方 → 像素：纯函数，Node 里能跑（导入工单第二节第 2 条）。
// created 2026-12-18 by Claude Opus 5.5（导入工单第一期第 2 刀）。
//
// develop(源图, 配方) 交回一张图和几样说明。同样的源图和配方 = 逐字节一样的结果。不改源图。
// 第一天只有「缩到最长边不超过上限」这一步；往后的裁剪、透视、调色 = 在这里按配方的先后多几步，每一步也是纯函数。

import { type Bitmap, bitmapProblem, hasAlpha } from "./bitmap.ts";
import { type Recipe, outputProblem, outputSize } from "./recipe.ts";

/** 和图一起交回的说明（导入工单第二节第 1 条）。实长、建议的取样第一天还没有：配方里没有能定它们的格。 */
export interface DevelopNotes {
  readonly width: number;
  readonly height: number;
  readonly source_width: number;
  readonly source_height: number;
  /** 输出的图里有没有不是完全不透明的像素。 */
  readonly has_alpha: boolean;
}

export interface Developed {
  readonly image: Bitmap;
  readonly notes: DevelopNotes;
}

export function develop(source: Bitmap, recipe: Recipe): Developed {
  const bad = bitmapProblem(source) ?? outputProblem(recipe.output);
  if (bad) throw new Error(`develop: ${bad}`);
  if (source.width !== recipe.source.width || source.height !== recipe.source.height) throw new Error(`develop: the recipe is for a ${recipe.source.width} × ${recipe.source.height} image, the pixels given are ${source.width} × ${source.height}`);
  const { width, height } = outputSize(recipe);
  const image = width === source.width && height === source.height ? { width, height, data: new Uint8ClampedArray(source.data) }
    : recipe.output.sampling === "nearest" ? nearest(source, width, height) : area(source, width, height);
  return { image, notes: { width, height, source_width: source.width, source_height: source.height, has_alpha: hasAlpha(image) } };
}

/** 每个输出像素取它中心落到的那个源像素。 */
function nearest(src: Bitmap, w: number, h: number): Bitmap {
  const W = src.width, H = src.height, s = src.data, out = new Uint8ClampedArray(4 * w * h);
  const xs = new Int32Array(w);
  for (let x = 0; x < w; x++) xs[x] = Math.min(W - 1, Math.floor(((x + 0.5) * W) / w));
  for (let y = 0; y < h; y++) {
    const sy = Math.min(H - 1, Math.floor(((y + 0.5) * H) / h));
    for (let x = 0; x < w; x++) {
      const i = 4 * (sy * W + xs[x]!), o = 4 * (y * w + x);
      out[o] = s[i]!; out[o + 1] = s[i + 1]!; out[o + 2] = s[i + 2]!; out[o + 3] = s[i + 3]!;
    }
  }
  return { width: w, height: h, data: out };
}

/** 一条边上：第 o 个输出格盖住源格的 [o·N/n, (o+1)·N/n)；交回每个输出格盖住的源格和各盖住多长。 */
function boxes(N: number, n: number): { readonly first: Int32Array; readonly count: Int32Array; readonly weight: Float64Array; readonly start: Int32Array } {
  const first = new Int32Array(n), count = new Int32Array(n), start = new Int32Array(n + 1), weights: number[] = [];
  for (let o = 0; o < n; o++) {
    const a = (o * N) / n, b = ((o + 1) * N) / n, i0 = Math.floor(a), i1 = Math.min(N, Math.ceil(b));
    first[o] = i0; count[o] = i1 - i0; start[o] = weights.length;
    for (let i = i0; i < i1; i++) weights.push(Math.min(b, i + 1) - Math.max(a, i));
  }
  start[n] = weights.length;
  return { first, count, weight: Float64Array.from(weights), start };
}

/** 按面积平均：照预乘的颜色加权求和，最后除回去（完全透明的格不带颜色进来）。一次只留一行输出的累加，内存只随输出的宽涨。 */
function area(src: Bitmap, w: number, h: number): Bitmap {
  const W = src.width, H = src.height, s = src.data, out = new Uint8ClampedArray(4 * w * h);
  const bx = boxes(W, w), by = boxes(H, h), cell = (W / w) * (H / h), acc = new Float64Array(4 * w);
  for (let y = 0; y < h; y++) {
    acc.fill(0);
    for (let k = 0; k < by.count[y]!; k++) {
      const sy = by.first[y]! + k, wy = by.weight[by.start[y]! + k]!, row = sy * W;
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        for (let j = 0; j < bx.count[x]!; j++) {
          const i = 4 * (row + bx.first[x]! + j), wx = bx.weight[bx.start[x]! + j]!, al = s[i + 3]! * wx;
          r += s[i]! * al; g += s[i + 1]! * al; b += s[i + 2]! * al; a += al;
        }
        const o = 4 * x;
        acc[o] += r * wy; acc[o + 1] += g * wy; acc[o + 2] += b * wy; acc[o + 3] += a * wy;
      }
    }
    for (let x = 0; x < w; x++) {
      const i = 4 * x, o = 4 * (y * w + x), a = acc[i + 3]!;
      out[o + 3] = Math.round(a / cell);
      if (a > 0) { out[o] = Math.round(acc[i]! / a); out[o + 1] = Math.round(acc[i + 1]! / a); out[o + 2] = Math.round(acc[i + 2]! / a); }
    }
  }
  return { width: w, height: h, data: out };
}
