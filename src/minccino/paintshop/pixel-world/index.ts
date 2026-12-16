// paintshop/pixel-world/ —— 从 Shader 实验室取货的像素天：2D 背景板（标签 pixel-sky-v0.3.54）。
// created 2026-12-15 by Claude Opus 5.5（user：「catsup 天空盒收一下货……就搬一下几个2d的」；同一晚「能不能收成深模块、窄接口收，做」「可以考虑连显卡都不用……这样更自由好些」「三维里面3d拿掉」）。
//
// backdrop2d.js = 实验室 pixel-sky/backdrop2d.js 原样拷来（只把 window 换成 globalThis，node 里也能跑），一个深模块、一个口：
//   PIXEL_BACKDROP.bake(天的数据, { w, h, radPerPx }) → 全景图的 RGBA（第 0 行 = 正上方）。纯 JS、不用显卡。
//   radPerPx = 画面中心一个屏幕像素多少弧度（= 1 ÷ env-sky 的每弧度格数）：背景板按屏幕像素定大小，视场角窄了云不放大（user「其实就是视场角的问题,2d要想一下屏幕的大小」）。
// soft-sky.js = 实验室 pixel-sky/soft-sky.js 原样拷来：柔的天（「葱绿之歌」「冰蓝之光」「苍白之血」，PSP 那一代），走显卡，和像素天是两套画法（2026-12-16，Claude Opus 5.5；
//   user 12-16「另外一种完全不同的画风……开一个新的」「可以先推一下，我到实际上看一下效果」）：SOFT_SKY.prepare(天的数据, { w, h, fovY }) → 一段固定的 shader + uniform，后端（env-sky.ts）烘。
//   fovY = **屏里看到的竖直视场角**（视口 = 屏，所以 = 相机的 fov_y），不拿 radPerPx 换：图案大小照它定，分辨率只管清晰度（user「市场角的问题，上次被坑过，我们这次小心点」）。
// skies.ts = 用到的几个天的数据（实验室 skies/*.js 的 JSON 原样）。
// 再取货 = node scripts/pull-pixel-sky.mjs pixel-sky-v<号>；这里不手改。3D 的天留在实验室（legacy，研究用）。
import "./backdrop2d.js";
import "./soft-sky.js";
export { LAB_SKIES } from "./skies.ts";

export interface PixelBackdrop {
  /** 这份天的数据是不是 2D 背景板。 */
  accepts(spec: object): boolean;
  /** 烘一张全景（w × h 的 RGBA，第 0 行 = 正上方）；radPerPx 不给 = 参考屏（NDS 竖直 45°、192 行）。 */
  bake(spec: object, size: { readonly w: number; readonly h: number; readonly radPerPx?: number }): Uint8ClampedArray;
}
export const PIXEL_BACKDROP: PixelBackdrop = (globalThis as unknown as { PixelBackdrop: PixelBackdrop }).PixelBackdrop;

/** 柔的天烘一张要的东西：key 一样的 shader 只编译一次；fs 带着「#version 300 es」那一行。 */
export interface SoftSkyBake {
  readonly key: string; readonly fs: string;
  readonly uniforms: Readonly<Record<string, number | readonly number[]>>;
  readonly ints: Readonly<Record<string, number>>;
  /** 一张只读的 RGBA32F 小贴图（圆的清单）；没有 = 这个天不用。 */
  readonly texture?: { readonly name: string; readonly w: number; readonly h: number; readonly data: Float32Array };
}
export interface SoftSky {
  accepts(spec: object): boolean;
  /** w × h = 全景图多大（只管清晰度）；fovY = 屏里看到的竖直视场角（弧度，图案大小照它定）。 */
  prepare(spec: object, size: { readonly w: number; readonly h: number; readonly fovY: number }): SoftSkyBake;
}
export const SOFT_SKY: SoftSky = (globalThis as unknown as { SoftSky: SoftSky }).SoftSky;
