// paintshop/pixel-world/ —— 从 Shader 实验室取货的像素天（标签 pixel-sky-v0.3.30）：JS 先排数据（云的圆 / 球、星、海面图块），一段固定的 shader 只画。
// created 2026-12-15 by Claude Opus 5.5（user：「catsup 天空盒收一下货，还没完全完工，但是没关系，首先是不要3d的，就搬一下几个2d的，然后gba是草原2d，nds是y2k」
//   「算了，也搬一个tentative的3d海路，看一下效果，虽然这个很卡」）。
//
// 这个文件夹里的四个 .js = 实验室 pixel-sky/ 的 generator.js、cloud-model.js、stars.js、world.js 原样拷来，只把 window. 换成 globalThis.（node 里也能跑）。
//   它们是 IIFE，挂在 globalThis.PixelSky / PixelSkyCloudModel / PixelSkyStars 上；这里按依赖的先后 import 一次，再把 world 那一份交出去。
//   改天空盒在实验室里改，调好重新取货（拷四个文件 + 重新生成 skies.ts），这里不手改。
// 和老的配方（pixel-sky.ts，一段 GLSL）不同：后端要先 prepare 出数据纹理和 uniform，再用 FS / FS2D 画（providers/three/env-sky.ts 的 PixelSky 烘这一种时
//   在一块自己的 WebGL2 画布上照实验室的做法画好、读回、交给 three）。
// 不碰 three、不碰 DOM：bind 收的 gl 由叫的人给。
import "./generator.js";
import "./cloud-model.js";
import "./stars.js";
import "./world.js";
export { LAB_SKIES } from "./skies.ts";

/** prepare 交回的数据（形状归实验室的 world.js；这里只认 is2d：2D 用 FS2D、3D 用 FS）。 */
export interface PixelWorldData { readonly is2d: boolean }
export interface PixelWorld {
  /** 这份天的数据 world.js 画不画得了。 */
  accepts(spec: object): boolean;
  /** 纯 JS：云、星、海面图块、uniform。 */
  prepare(spec: object): PixelWorldData;
  /** 把 prepare 的数据交给显卡（纹理单元 1–7）；交回的函数删掉这些纹理。 */
  bind(gl: WebGL2RenderingContext, prog: WebGLProgram, data: PixelWorldData): () => void;
  /** 3D 的片元着色器（GLSL 300 es，main 写 oColor；uniform uSize = 全景图的宽高）。 */
  readonly FS: string;
  /** 2D 的（同一份源码多一行 #define MODE_2D）。 */
  readonly FS2D: string;
}
export const PIXEL_WORLD: PixelWorld = (globalThis as unknown as { PixelSky: { world: PixelWorld } }).PixelSky.world;
