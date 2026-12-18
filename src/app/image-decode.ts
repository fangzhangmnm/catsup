// src/app/image-decode.ts —— 浏览器里导入模块的解码口（导入工单第一期第 2 刀）：一张图的字节 → 不预乘的 RGBA 位图。
// created 2026-12-18 by Claude Opus 5.5。
//
// 导入模块不碰浏览器（src/image-import/），解码由 app 壳照口 `Decode` 递进去；总接线到第 3 刀（入关的弹窗）才接。
// 做法照画画软件 src/shell/image-io.ts 的 decodeImageFile + imageSourceToBytes：先 createImageBitmap，抛了退回 Image + objectURL
// （某些 Windows、浏览器配置下 createImageBitmap 会抛）；画进一张 2d 画布、读回一次。
// 已知的：2d 画布里存的是预乘的颜色，半透明像素读回来颜色有取整误差（完全透明的读回来颜色是 0）。画画软件的 PNG 走 UPNG 逐字节解，
// 三维里画画内核那一份只有画的底座能 import；PNG 要逐字节 = 以后把解 PNG 的放进导入模块（随它提成家族的库），这里先不做。

import type { Bitmap, Decode } from "../image-import/index.ts";

async function decodeToSource(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try { return await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" }); }
  catch {
    return await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob), img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("the browser could not decode this image")); };
      img.src = url;
    });
  }
}

export const decodeImageInBrowser: Decode = async (bytes, mimeType) => {
  const src = await decodeToSource(new Blob([bytes as BlobPart], mimeType ? { type: mimeType } : {}));
  try {
    const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width, h = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
    if (!(w >= 1 && h >= 1)) throw new Error("the image has no pixels");
    const canvas = new OffscreenCanvas(w, h), cx = canvas.getContext("2d", { willReadFrequently: true });
    if (!cx) throw new Error("no 2d canvas to read the pixels back");
    cx.drawImage(src, 0, 0);
    const bitmap: Bitmap = { width: w, height: h, data: cx.getImageData(0, 0, w, h).data };
    return bitmap;
  } finally {
    if (!(src instanceof HTMLImageElement)) src.close();
  }
};
