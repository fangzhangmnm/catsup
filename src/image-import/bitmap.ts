// src/image-import/bitmap.ts —— 导入模块进出的像素：解好码的位图。
// created 2026-12-18 by Claude Opus 5.5（导入工单第一期第 2 刀）。
//
// RGBA、每格 8 位、逐行从左上开始、不预乘（和三维 paint.add_layer 的 pixels 同一种，导入工单第七节第 1 刀）。
// 导入模块不解码：PNG、JPEG 的字节 → 位图由用它的 app 照口 `Decode` 递进来（浏览器里 = app 壳；Node 里 = 测试自己给）。

export interface Bitmap {
  readonly width: number;
  readonly height: number;
  /** 4 × width × height 个字节。 */
  readonly data: Uint8ClampedArray;
}

/** 解码的口：一张图的字节（和可以有的 MIME 类型）→ 位图。解不了 = 抛（或者交回的 Promise 被拒）。 */
export type Decode = (bytes: Uint8Array, mimeType?: string) => Promise<Bitmap>;

/** 位图的样子对不对：宽高是正整数、字节数是 4 × 宽 × 高。对 = null。 */
export function bitmapProblem(b: Bitmap): string | null {
  if (!(Number.isInteger(b.width) && b.width >= 1 && Number.isInteger(b.height) && b.height >= 1)) return `width and height are whole numbers, at least 1 (got ${b.width} × ${b.height})`;
  if (!(b.data instanceof Uint8ClampedArray)) return "data is a Uint8ClampedArray";
  if (b.data.length !== 4 * b.width * b.height) return `data has 4 × width × height bytes (want ${4 * b.width * b.height}, got ${b.data.length})`;
  return null;
}

/** 有没有不是完全不透明的像素。 */
export function hasAlpha(b: Bitmap): boolean {
  const d = b.data;
  for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) return true;
  return false;
}
