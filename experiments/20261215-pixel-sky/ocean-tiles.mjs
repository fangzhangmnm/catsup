// experiments/20261215-pixel-sky/ocean-tiles.mjs —— 「深蓝的海路」换几种海面花纹并排看（不进程序；挑中的再写进 pixel-sky.ts）。
// created 2026-12-15 by Claude Opus 5.5（user 12-15「tile的东西也许不对……再尝试几个」「宝可梦那种是连续的」「关键是y=x+sinx大概这样（但是xy对称的）」）。
// 用法：node experiments/20261215-pixel-sky/ocean-tiles.mjs <输出文件夹>
import { ENV_RECIPES } from "../../src/minccino/paintshop/index.ts";
import { oceanRecipe, oceanWaves } from "../../src/minccino/paintshop/pixel-sky.ts";

// [id, 花纹, 海面上 16 格多大]；oceanWaves(A 振幅, λ 沿对角线的波长, P 线距)，单位都是海面上的像素格
// 另一种水：Voronoi（Worley 噪声 F2 − F1 的边）——一个个小格、浅色的 Y 形线，像浅水底下的焦散（user 12-15 第三张图「那是不同的水质」「应该给tropic beach之类的」）
const voronoi = (cell, w) => ({ glsl: /* glsl */`
    vec2 vh(vec2 c) { return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453); }
    int wave(ivec2 qi) {
      vec2 q = (vec2(qi) + 0.5) / ${cell.toFixed(2)}, c = floor(q);
      float f1 = 1e9, f2 = 1e9;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 o = c + vec2(float(i), float(j)); float dd = length(o + 0.15 + 0.7 * vh(o) - q);
        if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
      }
      return (f2 - f1) * ${cell.toFixed(2)} < ${w.toFixed(2)} ? 1 : 0;
    }` });
export const VARIANTS = [
  ["ocean_w1", oceanWaves(5, 32, 12), 1.5],
  ["ocean_w2", oceanWaves(5, 32, 12), 0.75],
  ["ocean_w3", oceanWaves(3, 24, 10), 1.0],
  ["ocean_w4", oceanWaves(6, 40, 16), 1.0],
  ["ocean_v1", voronoi(9, 1.1), 1.0],
  ["ocean_v2", voronoi(14, 1.1), 1.5],
];
for (const [id, pat, size] of VARIANTS) ENV_RECIPES[id] = oceanRecipe(pat, size, "env_" + id);
process.argv = [process.argv[0], "run.mjs", process.argv[2], ...VARIANTS.map((v) => v[0])];
await import("./run.mjs");
