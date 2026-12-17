// over-pixel —— 把一个颜色照一个浓度盖到一个像素上（source-over，直值 RGBA 字节）。纯函数，零依赖。
// 从 Selection.fillOnLayer 里原样提出来（v0.6.41 的字节版，算式一个字没改）；2026-12-17 Claude Opus 5.5，三维绘制返工工单第 26 刀，只在 catsup-version 分支。
// 叫它的：Selection.fillOnLayer、plugins/fill-by-regions.ts。（brush.ts 的 _pixelBlendSpan 里另有同一条算式的一份，没有动。）

/** buf 里从 o 起的四个字节，盖上 (cr, cg, cb)（0–255），浓度 as（0–1，大于 0）。 */
export function overPixel(buf: Uint8ClampedArray, o: number, cr: number, cg: number, cb: number, as: number): void {
  const ab = buf[o + 3] / 255;
  const ao = as + ab * (1 - as);
  buf[o]     = Math.round((cr * as + buf[o]     * ab * (1 - as)) / ao);
  buf[o + 1] = Math.round((cg * as + buf[o + 1] * ab * (1 - as)) / ao);
  buf[o + 2] = Math.round((cb * as + buf[o + 2] * ab * (1 - as)) / ao);
  buf[o + 3] = Math.round(ao * 255);
}
