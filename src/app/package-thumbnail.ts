// src/app/package-thumbnail.ts —— 包里的缩略图（上岸表第 140 件）：渲染引擎离屏拍的一块像素 → 正方形的 JPEG。
// created 2026-12-09 by Claude Opus 5.5。
// 样子照 11-16 user 定的「缩略图保持现状」：最长边 THUMB_LONG_EDGE（192）见方、JPEG、质量 THUMB_JPEG_QUALITY（80）；
//   编码用 vendored 的 jpeg-js（不走 canvas.toBlob；user 2026-09-20「自己 vendor jpeg 编码器吧」）。
// 永远是正方形，取屏幕正中间最大的那一块（user 2026-10-26：「thumb应该永远是1:1的而不是依照设备」）。
// 拍照现在的画风、不带网格、把手、标记（叫的人不递标记、叠加层，网格递 null；user 2026-12-10 要缩略图带画风）。
// 拍成两倍大（THUMB_SUPERSAMPLE）再四格平均：缩略图的一个像素算一个 CSS 像素，像素屏的块是整数个缩略图像素（渲染引擎 captureRgba 的 dpr）。
// 包里最后一个文件、最长边不超过 256（持久化整理页第七节，照 WeebPaint）：放在哪归文件库的容器。边长：铺满 192；固定屏随设备（144–256，thumbnailPlan，2026-12-10 Opus）。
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

/** 包里缩略图边长的上限（文件库的容器：包里最后一个文件、最长边不超过 256）。 */
export const THUMB_MAX_EDGE = 256;
/** 长边 ÷ 短边到这个数 = 长条的屏（方块机、卡西欧、GBA、PSP）：缩略图放整块屏，不取正方形（user 12-10「对于方块机这种特别长条的频，我们得稍微护栏一下」；1.5 是 AI 定的）。 */
export const THUMB_STRIP_RATIO = 1.5;
/** 拍一张：正方形视口的边长（CSS 像素）、按几倍的设备像素比拍。 */
export interface ThumbShot { readonly side: number; readonly dpr: number }
/** 怎么拍、拍完缩成多大（out = 缩略图的边长，拍出来的 side × dpr 大于它就区域平均缩下去）。 */
export interface ThumbPlan { readonly shot: ThumbShot; readonly out: number }

/**
 * 缩略图怎么拍（user 12-10 定了「固定屏用你的方案」+ 长条的屏要护栏、屏效果进缩略图；讨论日记 ai-docs/talks/20261210-screens-and-presets.md 第七轮）：
 * · 铺满（fixed = null）：192 见方，拍两倍大、四格平均——缩略图的一个像素算一个 CSS 像素，像素 ×n 的块是 n 个缩略图像素（会话 20260601-pwaprojects-31 做的）。
 * · 固定屏、不长：屏正中最大的正方形 = 短边 × 放得下 256 的最大整数倍，一个真机像素 = 整数个缩略图像素（GB 144、NDS 192）；短边超过 256（VGA 480）= 照铺满那样拍 192（1:1 取中间）。
 * · 固定屏、长条：整块屏连塑料壳放进正方形，边长 = 长边 × 放得下 256 的最大整数倍（方块机 10×20 → 240 见方、屏 120×240；卡西欧 256、GBA 240）；
 *   长边超过 256（PSP 480）= 整块屏按 1 倍拍、区域平均缩到 192（会糊一点）。
 * 固定屏的放大倍数、居中、壳都是渲染引擎照「画布 = 拍的这一张」自己算的（styledK：放得下的最大整数倍）。
 */
export function thumbnailPlan(fixed: { readonly width: number; readonly height: number } | null): ThumbPlan {
  const fill: ThumbPlan = { shot: { side: THUMB_LONG_EDGE, dpr: THUMB_SUPERSAMPLE }, out: THUMB_LONG_EDGE };
  if (!fixed) return fill;
  const long = Math.max(fixed.width, fixed.height), short = Math.min(fixed.width, fixed.height);
  if (long / short >= THUMB_STRIP_RATIO) {
    const k = Math.floor(THUMB_MAX_EDGE / long);
    return k >= 1 ? { shot: { side: long * k, dpr: 1 }, out: long * k } : { shot: { side: long, dpr: 1 }, out: THUMB_LONG_EDGE };
  }
  const k = Math.floor(THUMB_MAX_EDGE / short);
  return k >= 1 ? { shot: { side: short * k, dpr: 1 }, out: short * k } : fill;
}

/** 正方形的 RGBA（行序自上而下）区域平均缩到 out 见方（out ≥ 原边长 = 原样）。 */
function shrink(rgba: Uint8Array, r: number, out: number): Uint8Array {
  if (out >= r) return rgba;
  const o = new Uint8Array(out * out * 4), f = r / out;
  for (let y = 0; y < out; y++) for (let x = 0; x < out; x++) {
    const y0 = Math.floor(y * f), y1 = Math.max(y0 + 1, Math.floor((y + 1) * f)), x0 = Math.floor(x * f), x1 = Math.max(x0 + 1, Math.floor((x + 1) * f));
    const sum = [0, 0, 0]; let n = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const s = (yy * r + xx) * 4; sum[0] += rgba[s]!; sum[1] += rgba[s + 1]!; sum[2] += rgba[s + 2]!; n++; }
    const t = (y * out + x) * 4; o[t] = Math.round(sum[0]! / n); o[t + 1] = Math.round(sum[1]! / n); o[t + 2] = Math.round(sum[2]! / n); o[t + 3] = 255;
  }
  return o;
}

/** shoot(怎么拍) = 照这个边长的正方形视口、这个设备像素比拍一张：RGBA、行序自上而下、边长 side × dpr。fixed = 画风的像素那一格是固定屏时的宽高（铺满 = null）。 */
export function packageThumbnail(shoot: (shot: ThumbShot) => Uint8Array, fixed: { readonly width: number; readonly height: number } | null = null): PackageThumbnail {
  const plan = thumbnailPlan(fixed), r = plan.shot.side * plan.shot.dpr, n = plan.out;
  const rgba = shoot(plan.shot);
  if (rgba.length < r * r * 4) throw new Error(`package-thumbnail: the shot has ${rgba.length} bytes, a ${r}×${r} RGBA image has ${r * r * 4}`);
  const out = shrink(rgba, r, n);
  const jpeg = encode({ width: n, height: n, data: out }, THUMB_JPEG_QUALITY);
  return { type: "image/jpeg", bytes: jpeg.data instanceof Uint8Array ? jpeg.data : new Uint8Array(jpeg.data) };
}
