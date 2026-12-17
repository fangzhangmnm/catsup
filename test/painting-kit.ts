// test/painting-kit.ts —— 测试里画画内核的显卡接口：内核自带的软件的那一个（不带浏览器）。画的包装的 PaintingGraphics 的 Node 版。
// created 2026-12-10 by Claude Fable 5.2（绘制工单第 11 刀）。产品里浏览器的那一个 = src/paint-blob/painting-graphics.ts。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { SoftGl2Port } from "../src/paint/kernel/src/backend/soft-gl2-port.ts";
import type { PaintingGraphics, PaintingRect } from "../src/paint-blob/painting.ts";

/** 一个软件的显卡接口；薄层 = 一张和画布一样大的字节（软件的显卡照引用读）。 */
export function softPaintingGraphics(): PaintingGraphics {
  const port = new SoftGl2Port();
  return Object.freeze({
    port,
    wrap(pixels: Uint8Array, rect: PaintingRect, canvasWidth: number, canvasHeight: number) {
      const full = new Uint8Array(4 * canvasWidth * canvasHeight);
      const put = (px: Uint8Array, r: PaintingRect): void => { for (let y = 0; y < r.h; y++) full.set(px.subarray(4 * y * r.w, 4 * (y + 1) * r.w), 4 * ((r.y + y) * canvasWidth + r.x)); };
      put(pixels, rect);
      return { tex: port.wrapExternal({ pixels: full, w: canvasWidth, h: canvasHeight, prec: "u8" }), put, free(): void {} };
    },
  });
}
