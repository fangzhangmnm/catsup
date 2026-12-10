// src/app/package-thumbnail.ts —— 包里的缩略图（上岸表第 140 件）：渲染引擎离屏拍的一块像素 → 正方形的 JPEG。
// created 2026-12-09 by Claude Opus 5.5。
// 样子照 11-16 user 定的「缩略图保持现状」：最长边 THUMB_LONG_EDGE（192）见方、JPEG、质量 THUMB_JPEG_QUALITY（80）；
//   编码用 vendored 的 jpeg-js（不走 canvas.toBlob；user 2026-09-20「自己 vendor jpeg 编码器吧」）。
// 永远是正方形，取屏幕正中间最大的那一块（user 2026-10-26：「thumb应该永远是1:1的而不是依照设备」）。
// 拍照现在的画风、不带网格、把手、标记（叫的人不递标记、叠加层，网格递 null；user 2026-12-10 要缩略图带画风）。
// 拍成两倍大（THUMB_SUPERSAMPLE）再四格平均：缩略图的一个像素算一个 CSS 像素，像素屏的块是整数个缩略图像素（渲染引擎 captureRgba 的 dpr）。
// 包里最后一个文件、最长边不超过 256（持久化整理页第七节，照 WeebPaint）：放在哪归文件库的容器。边长 ≤ 192（thumbnailPlan：整数个像素一格，可能比 192 小几个像素）。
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

/** 拍一张：正方形视口的边长（CSS 像素）、按几倍的设备像素比拍。 */
export interface ThumbShot { readonly side: number; readonly dpr: number }
/** 怎么拍：shot = 视口；out = 缩略图边长（拍出来的 side × dpr 大于它就区域平均缩下去）；cell = 拍的那一下把画风的像素那一格临时换成「铺满、一格 cell 个像素」（null = 照画风原样拍）。 */
export interface ThumbPlan { readonly shot: ThumbShot; readonly out: number; readonly cell: number | null }
/** 缩略图里格子至少几个（太少认不出东西；屏的短边更少的照短边，比如方块机 10）。 */
export const THUMB_MIN_CELLS = 16;
/**
 * 试用（2026-12-10 Opus，user「你前面打的那个表算出来的像素大小，我觉得是蛮合理的，可以试一下」）：一个真机像素看上去多大（CSS 像素）= 2687 × 点距 ÷ 观看距离、取整，
 * 表照讨论日记 ai-docs/talks/20261210-screens-and-presets.md 第二、七轮。现在按屏幕轴的种类对上设备；设备表进程序之后搬过去（第十一轮：设备是预设、填像素那一格）。
 */
export const SCREEN_PIXEL_CSS: Readonly<Record<string, number>> = { brick: 36, casio: 3, gb: 3, gba: 2, tft: 2, "crt-tv": 3, "crt-pc": 2 };

/**
 * 缩略图怎么拍（第十轮第 3 节的原则：缩略图里一个画面像素看上去和屏幕上一样大；卡片永远正方形，user 12-10「卡片的话还是正方形的比例，不用真机的屏幕比例比较舒服」）：
 * · 一格 s 个缩略图像素：铺满 N = N；固定屏 = 屏幕轴那种屏的 SCREEN_PIXEL_CSS（没有屏效果的固定屏 = 让短边整个放得下）。
 * · 格数 n = round(192 / s)，夹在 [min(16, 短边), 短边] 里（铺满没有短边），不超过 192；每格 c = floor(192 / n)，缩略图边长 n × c（整数个像素一格，不糊）。
 * · 拍屏幕正中的正方形视野，像素那一格临时换成「铺满 c」：画 n × n 格、屏效果按放大 c 倍画；没有塑料壳（铺满没有壳）、没有残影。
 * · 原生、没有屏效果（不走屏幕那条路）的画风照旧：192 见方、拍两倍大四格平均（会话 20260601-pwaprojects-31 做的）。
 * 固定屏的画面范围和屏幕上不一样（屏幕上是真机分辨率的整块屏，缩略图是正方形视野按 n 格画）。
 */
export function thumbnailPlan(pixel: { readonly mode: "fill"; readonly sizePx: number } | { readonly mode: "fixed"; readonly width: number; readonly height: number }, screenKind: string): ThumbPlan {
  const T = THUMB_LONG_EDGE;
  if (pixel.mode === "fill" && pixel.sizePx <= 1 && screenKind === "none") return { shot: { side: T, dpr: THUMB_SUPERSAMPLE }, out: T, cell: null };
  const short = pixel.mode === "fixed" ? Math.max(1, Math.round(Math.min(pixel.width, pixel.height))) : Infinity;
  const s = pixel.mode === "fill" ? Math.max(1, Math.round(pixel.sizePx)) : SCREEN_PIXEL_CSS[screenKind] ?? T / Math.min(short, T);
  const n = Math.max(1, Math.min(T, short, Math.max(Math.min(THUMB_MIN_CELLS, short), Math.round(T / s))));
  const c = Math.max(1, Math.floor(T / n));
  return { shot: { side: n * c, dpr: 1 }, out: n * c, cell: c };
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

/** shoot(plan) = 照 plan.shot 的正方形视口、设备像素比拍一张（plan.cell 不是 null = 拍的那一下像素那一格换成铺满 cell）：RGBA、行序自上而下、边长 side × dpr。plan = thumbnailPlan 算的。 */
export function packageThumbnail(shoot: (plan: ThumbPlan) => Uint8Array, plan: ThumbPlan = { shot: { side: THUMB_LONG_EDGE, dpr: THUMB_SUPERSAMPLE }, out: THUMB_LONG_EDGE, cell: null }): PackageThumbnail {
  const r = plan.shot.side * plan.shot.dpr, n = plan.out;
  const rgba = shoot(plan);
  if (rgba.length < r * r * 4) throw new Error(`package-thumbnail: the shot has ${rgba.length} bytes, a ${r}×${r} RGBA image has ${r * r * 4}`);
  const out = shrink(rgba, r, n);
  const jpeg = encode({ width: n, height: n, data: out }, THUMB_JPEG_QUALITY);
  return { type: "image/jpeg", bytes: jpeg.data instanceof Uint8Array ? jpeg.data : new Uint8Array(jpeg.data) };
}
