// src/app/package-thumbnail.ts —— 包里的缩略图（上岸表第 140 件）：渲染引擎离屏拍的一块像素 → 正方形的 JPEG。
// created 2026-12-09 by Claude Opus 5.5。
// 样子照 11-16 user 定的「缩略图保持现状」：最长边 THUMB_LONG_EDGE（192）见方、JPEG、质量 THUMB_JPEG_QUALITY（80）；
//   编码用 vendored 的 jpeg-js（不走 canvas.toBlob；user 2026-09-20「自己 vendor jpeg 编码器吧」）。
// 永远是正方形，取屏幕正中间最大的那一块（user 2026-10-26：「thumb应该永远是1:1的而不是依照设备」）。
// 拍照现在的画风、不带网格、把手、标记（叫的人不递标记、叠加层，网格递 null；user 2026-12-10 要缩略图带画风）。
// 拍成两倍大（THUMB_SUPERSAMPLE）再四格平均：缩略图的一个像素算一个 CSS 像素，像素屏的块是整数个缩略图像素（渲染引擎 captureRgba 的 dpr）。
// 包里最后一个文件、最长边不超过 256（持久化整理页第七节，照 WeebPaint）：放在哪归文件库的容器，这里的 192 在上限之内。
// 这个文件不碰 DOM、不认识渲染引擎和相机的类：叫的人（总接线 src/app/boot.ts）递「照这个大小拍一张」的函数，和相机的两个数。
import encode from "../vendor/jpeg-js/encoder.js";
import { THUMB_JPEG_QUALITY, THUMB_LONG_EDGE } from "../config.ts";
import { atan, tan } from "../utilities/exact-math/index.ts";

/** 拍的边长 = 缩略图边长 × 这个数，再按它平均回去；叫渲染引擎的截图时当 dpr 递（拍出来的两个像素 = 缩略图一个像素 = 一个 CSS 像素）。 */
export const THUMB_SUPERSAMPLE = 2;

export interface PackageThumbnail { readonly type: "image/jpeg"; readonly bytes: Uint8Array }

/** 相机的竖直量：透视的竖直视场角、target 深度处的视野半高。相机的横向 = 竖直量 × 视口宽高比（src/view/camera.ts 的约定）。 */
interface Vertical { readonly fovY: number; readonly halfH: number }

/**
 * 屏幕正中间最大的那块正方形在正方形视口里的相机。屏幕横着（宽 ≥ 高）= 竖直量不变，正方形就是正中间那一块；
 * 竖着 = 竖直量按宽高比收窄（眼的位置不变：透视的眼距 = halfH / tan(fovY / 2)，两个一起收，比值不变）。
 * 交回的东西照原来的相机读（原型链），只盖 fovY、halfH 两格。
 */
export function centerSquare<C extends Vertical>(camera: C, screen: { readonly w: number; readonly h: number }): C {
  if (screen.w >= screen.h) return camera;
  const k = screen.w / screen.h;
  return Object.create(camera, {
    fovY: { value: 2 * atan(tan(camera.fovY / 2) * k), enumerable: true },
    halfH: { value: camera.halfH * k, enumerable: true },
  }) as C;
}

/** shoot(边长) = 照这个边长的正方形视口拍一张：RGBA、行序自上而下。拍成两倍大再四格平均（抗锯齿）。 */
export function packageThumbnail(shoot: (side: number) => Uint8Array): PackageThumbnail {
  const n = THUMB_LONG_EDGE, r = n * THUMB_SUPERSAMPLE;   // 下面的四格平均写死了 2
  const rgba = shoot(r);
  if (rgba.length < r * r * 4) throw new Error(`package-thumbnail: the shot has ${rgba.length} bytes, a ${r}×${r} RGBA image has ${r * r * 4}`);
  const out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, a = (2 * y * r + 2 * x) * 4, b = a + r * 4;
    for (let c = 0; c < 3; c++) out[i + c] = (rgba[a + c] + rgba[a + 4 + c] + rgba[b + c] + rgba[b + 4 + c]) >> 2;
    out[i + 3] = 255;
  }
  const jpeg = encode({ width: n, height: n, data: out }, THUMB_JPEG_QUALITY);
  return { type: "image/jpeg", bytes: jpeg.data instanceof Uint8Array ? jpeg.data : new Uint8Array(jpeg.data) };
}
