// paintshop/pixel-world/ —— 从 Shader 实验室取货的像素天：2D 背景板（标签 pixel-sky-v0.3.39）。
// created 2026-12-15 by Claude Opus 5.5（user：「catsup 天空盒收一下货……就搬一下几个2d的」；同一晚「能不能收成深模块、窄接口收，做」「可以考虑连显卡都不用……这样更自由好些」「三维里面3d拿掉」）。
//
// backdrop2d.js = 实验室 pixel-sky/backdrop2d.js 原样拷来（只把 window 换成 globalThis，node 里也能跑），一个深模块、一个口：
//   PIXEL_BACKDROP.bake(天的数据, { w, h, radPerPx }) → 全景图的 RGBA（第 0 行 = 正上方）。纯 JS、不用显卡。
//   radPerPx = 画面中心一个屏幕像素多少弧度（= 1 ÷ env-sky 的每弧度格数）：背景板按屏幕像素定大小，视场角窄了云不放大（user「其实就是视场角的问题,2d要想一下屏幕的大小」）。
// skies.ts = 用到的几个天的数据（实验室 skies/*.js 的 JSON 原样）。
// 再取货 = node scripts/pull-pixel-sky.mjs pixel-sky-v<号>；这里不手改。3D 的天留在实验室（legacy，研究用）。
import "./backdrop2d.js";
export { LAB_SKIES } from "./skies.ts";

export interface PixelBackdrop {
  /** 这份天的数据是不是 2D 背景板。 */
  accepts(spec: object): boolean;
  /** 烘一张全景（w × h 的 RGBA，第 0 行 = 正上方）；radPerPx 不给 = 参考屏（NDS 竖直 45°、192 行）。 */
  bake(spec: object, size: { readonly w: number; readonly h: number; readonly radPerPx?: number }): Uint8ClampedArray;
}
export const PIXEL_BACKDROP: PixelBackdrop = (globalThis as unknown as { PixelBackdrop: PixelBackdrop }).PixelBackdrop;
