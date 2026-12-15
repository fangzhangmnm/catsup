// experiments/20261215-pixel-sky/ocean-tiles.mjs —— 「深蓝的海路」换几种海面花纹并排看（不进程序；挑中的再写进 pixel-sky.ts）。
// created 2026-12-15 by Claude Opus 5.5（user 12-15「tile的东西也许不对……再尝试几个」「宝可梦那种是连续的」「关键是y=x+sinx大概这样（但是xy对称的）」）。
// 用法：node experiments/20261215-pixel-sky/ocean-tiles.mjs <输出文件夹>
import { ENV_RECIPES } from "../../src/minccino/paintshop/index.ts";
import { oceanRecipe, oceanWaves, oceanWaveLayers, withDarkUnder, OCEAN_TILE_CRESCENT } from "../../src/minccino/paintshop/pixel-sky.ts";

// [id, 花纹, 海面上 16 格多大]；oceanWaves(A 振幅, λ 沿对角线的波长, P 线距)，单位都是海面上的像素格
// 另一种水：Voronoi（Worley 噪声 F2 − F1 的边）——一个个小格、浅色的 Y 形线，像浅水底下的焦散（user 12-15 第三张图「那是不同的水质」「应该给tropic beach之类的」）
// 两层：浅色的线一层、深一档的线一层，格子大小和种子都错开（user 12-15「voronoi不知道你有没有注意有两层哈哈」）
const voronoi = (cellL, cellD, w) => ({ glsl: /* glsl */`
    vec2 vh(vec2 c) { return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453); }
    float edge(vec2 qp, float cell, float seed) {                                  // 到最近一条 Voronoi 边有多远（像素）
      vec2 q = qp / cell + seed, c = floor(q);
      float f1 = 1e9, f2 = 1e9;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 o = c + vec2(float(i), float(j)); float dd = length(o + 0.15 + 0.7 * vh(o) - q);
        if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
      }
      return (f2 - f1) * cell * 0.5;
    }
    int wave(ivec2 qi) {
      vec2 q = vec2(qi) + 0.5;
      if (edge(q, ${cellL.toFixed(2)}, 0.0) < ${w.toFixed(2)}) return 1;
      if (edge(q, ${cellD.toFixed(2)}, 37.3) < ${w.toFixed(2)}) return 3;
      return 0;
    }` });
export const VARIANTS = (process.env.ONLY ? (v) => v.filter((x) => process.env.ONLY.split(",").includes(x[0])) : (v) => v)([
  ["ocean_w1", oceanWaves(5, 32, 12), 1.5],
  ["ocean_w2", oceanWaves(5, 32, 12), 0.75],
  ["ocean_w3", oceanWaves(3, 24, 10), 1.0],
  ["ocean_w4", oceanWaves(6, 40, 16), 1.0],
  ["ocean_c1", oceanWaves(4, 40, 12), 1.0],
  ["ocean_c2", oceanWaves(5, 36, 12), 1.0],
  ["ocean_c3", oceanWaves(3, 28, 10), 1.0],
  ["ocean_c4", oceanWaves(3, 24, 10), 1.0],
  // 浅层 C1 + 一层独立的深水纹（自己的振幅、波长、线距、相位），线宽 1 / 1.5 / 2 格
  ...[1, 1.5, 2].map((w, i) => [`ocean_l${i + 1}`, oceanWaveLayers([
    { A: 4, lambda: 40, P: 12, width: w, ink: 1 },
    { A: 5, lambda: 52, P: 17, phase: 6.5, width: w, ink: 3 },
  ]), 1.0]),
  // 照宝可梦的海重来：一个 16×16 的方框里只有一道斜边（线距 16 = 一格），边是一整个 S（沿对角线的波长 32 = 走完一个方框），线宽 2～3 格
  ...[[2, 2], [2.5, 2.5], [3, 3], [2, 3]].map(([A, w], i) => [`ocean_p${i + 1}`, oceanWaveLayers([{ A, lambda: 32, P: 16, width: w, ink: 1 }]), 1.0]),
  // 月牙 + 深月牙，mipmap 的放大换几种幂律（user 12-15「波长长得太快……也许换一个数学」）
  ["ocean_m1", withDarkUnder(OCEAN_TILE_CRESCENT, 8, 8), 1.0, { axis: "max", power: 1 }],
  ["ocean_m2", withDarkUnder(OCEAN_TILE_CRESCENT, 8, 8), 1.0, { axis: "max", power: 0.7 }],
  ["ocean_m3", withDarkUnder(OCEAN_TILE_CRESCENT, 8, 8), 1.0, { axis: "max", power: 0.5 }],
  ["ocean_m4", withDarkUnder(OCEAN_TILE_CRESCENT, 8, 8), 1.0, { axis: "min", power: 1 }],
  ["ocean_v1", voronoi(9, 12, 0.5), 1.0],
  ["ocean_v2", voronoi(12, 16, 0.5), 1.5],
]);
for (const [id, pat, size, mip] of VARIANTS) ENV_RECIPES[id] = oceanRecipe(pat, size, "env_" + id, mip);
process.argv = [process.argv[0], "run.mjs", process.argv[2], ...VARIANTS.map((v) => v[0])];
await import("./run.mjs");
