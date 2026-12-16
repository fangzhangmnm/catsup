// minccino/paintshop/ —— 涂装车间：程序生成的环境（天空盒）和表面纹理（砂铸、铜绿…）的「配方」——半代码半资源：一段 GLSL + 出处。
// 引擎的后端照配方生成（环境图）或在着色器里调用（表面纹理），风格只按 id 引用、按顺序叠。user 10-29 深夜「做一个涂装车间的文件夹，procedural的天空盒，
// 以后的procedural 纹理，放里面……你看一下要不要热加载热插拔。以及严格控制体重」。created 2026-10-29 by Claude Opus 5.5
//
// 插拔：加一个配方 = 这个文件夹里一个文件 + 下面表里一行；扔一个 = 删文件 + 删行。单测（test/minccino-preset.test.ts）盯「风格引用的 id 都在表里」。
// 热加载：现在不做运行时热加载——整个车间是几 KB 的着色器字符串，单独拆包省不了什么，反而要动打包（拆块）和离线壳（多缓存几个文件）。
// 等车间里出现**烤好的二进制资源**（天空图、贴图集、烘好的程序纹理）时，那些按 id 用到才下载、带哈希（和模型包同一套），那才是热加载的点。
// 不碰 three、不碰 DOM：只有字符串和纯函数（守卫 ② ③）；后端照着跑。
import { SKY_SEA } from "./sky-sea.ts";
import { PIXEL_MEADOW, PIXEL_CLOUD_SEA, PIXEL_Y2K_SILVER, PIXEL_OCEAN, PIXEL_ISLAND } from "./pixel-sky.ts";
import { LAB_SKIES } from "./pixel-world/index.ts";
import { SAND_CAST } from "./sand-cast.ts";
import { PATINA } from "./patina.ts";
export { projectSH } from "./sh.ts";

/** 环境配方：`fn` = `vec3 fn(vec3 dir, vec3 sunDir)`，线性 HDR；坐标按实验室 y 朝上（后端读的时候转）。
 *  pixel = 像素天：输出显示用的 sRGB（调色板里的颜色），后端按屏幕的像素密度烘（画面中心一个屏幕像素 = 一格）、最近邻取样，只当背景画、不当光照（2026-12-15）。
 *  world = 从 Shader 实验室取货的天（pixel-world/）：一份 2D 背景板的数据，后端交给 PIXEL_BACKDROP.bake（纯 JS）烘；以前是照 PIXEL_WORLD 先排数据再用固定的 shader 画；这时 glsl、fn 是空的（2026-12-15）。 */
export interface EnvRecipe { readonly kind: "env"; readonly name: string; readonly source: string; readonly glsl: string; readonly fn: string; readonly pixel?: boolean; readonly world?: object }
/** 表面配方：`fn` = `void fn(inout Surface s, float amount, vec3 color)`，改 s 里的法线 / 底色（线性）/ 粗糙 / 金属；s.occl 是世界空间遮蔽（0 全挡…1）。 */
export interface SurfaceRecipe { readonly kind: "surface"; readonly name: string; readonly source: string; readonly glsl: string; readonly fn: string }

/** 表面配方共用的：Surface 结构 + 值噪声（实验室 core.js GLSL.NOISE 原式）。P = 场景半径 = 1 的坐标（实验室的模型先归一化）。 */
export const SURFACE_PRELUDE = /* glsl */`
  struct Surface { vec3 P; vec3 N; vec3 base; float rough; float metal; float occl; };
  float hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float vnoise3(vec3 p) {
    vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), u.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), u.x), u.y),
               mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), u.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), u.x), u.y), u.z);
  }`;

/** 实验室的一个天 → 配方（名字、出处照天的数据）。 */
const labSky = (id: string): EnvRecipe => {
  const spec = LAB_SKIES[id] as { name: string; source?: string };
  if (!spec) throw new Error(`实验室取货里没有这个天：${id}`);
  return { kind: "env", name: spec.name, source: `Shader 实验室 pixel-sky-v0.3.54 · ${id}${spec.source ? ` · ${spec.source}` : ""}`, glsl: "", fn: "", pixel: true, world: spec };
};

export const ENV_RECIPES = { "sky_sea": SKY_SEA, "pixel_meadow": PIXEL_MEADOW, "pixel_cloud_sea": PIXEL_CLOUD_SEA, "pixel_y2k_silver": PIXEL_Y2K_SILVER, "pixel_ocean": PIXEL_OCEAN, "pixel_island": PIXEL_ISLAND,
  // 2026-12-15 从实验室取货（pixel-world/）：2D 背景板五张；3D 海路拿掉了（user「3d全都变成legacy……三维里面3d拿掉」，3D 留在实验室研究）
  "pixel_meadow_2d": labSky("pixel_meadow_2d"), "pixel_ocean_2d": labSky("pixel_ocean_2d"), "pixel_cloud_sea_2d": labSky("pixel_cloud_sea_2d"), "pixel_island_2d": labSky("pixel_island_2d"),
  "pixel_y2k_silver_2d": labSky("pixel_y2k_silver"),
  // 2026-12-16 柔的天（PSP 那一代；pixel-world/soft-sky.js，走显卡）：也只当背景、不当光照，所以同样带 pixel = true；后端看 SOFT_SKY.accepts 认它
  "soft_leek_green": labSky("psp_circles_flat"), "soft_ice_blue": labSky("psp_breath_silver"), "soft_pale_blood": labSky("pale_blood_hide_pale") } as const satisfies Record<string, EnvRecipe>;
export const SURFACE_RECIPES = { "sand_cast": SAND_CAST, patina: PATINA } as const satisfies Record<string, SurfaceRecipe>;
export type EnvRecipeId = keyof typeof ENV_RECIPES;
export type SurfaceRecipeId = keyof typeof SURFACE_RECIPES;
