// pixel-sky/stars.js —— 星星的模型：一份星表（方向 + 星等），按天亮度筛出看得见的那几颗。纯 JS，不碰网页和显卡。
// created 2026-12-15 by Claude Opus 5.5（user：「星星太tm多了哈哈哈，思考一下星等的分布，然后和亮度的压制比算概率」「以后星星也做成深模块，然后也是有一个专门的天亮度控制压」）。
//
// 对外一个口：PixelSkyStars.visible(stars) → [{ dir: [x, y, z]（y 朝上）, mag, bright（比极限亮多少等）}]
//   stars = 天的数据里 sky.stars 那一块：
//     { seed, count 全天一共几颗（到 magMax 为止）, magMax 最暗那一等,
//       limit: { zenith 头顶看得到的极限星等, horizon 地平线的极限星等, gamma 从地平线到头顶怎么过渡 } ← 天亮度：天越亮极限越低，压掉的越多 }
//   星等的分布照真实的天：比 m 亮的星的个数 ∝ 10^(0.6 m)（暗一等多约 4 倍；全天到 6.5 等约 9000 颗）。抽法 = 累积分布的反函数：m = magMax + log10(u) / 0.6。
//   方向在球面上均匀。看不看得见：星等 < 这个仰角上的极限星等（地平线以下的不要）。
//   所以「有多少星」= 星等分布 × 天亮度的压制，不是随手给的密度。白天的天把极限压到 1～2 等以下，全天只剩十来颗。
(function () {
"use strict";
function visible(k) {
  const h = (globalThis.PixelSkyCloudModel || globalThis.PixelSkyCloudModel).makeHash(k.seed ?? 3);
  const L = k.limit, out = [];
  for (let i = 0; i < k.count; i++) {
    const m = k.magMax + Math.log10(Math.max(h(i * 3 + 0.1), 1e-9)) / 0.6;
    const y = 2 * h(i * 3 + 1.1) - 1, phi = 2 * Math.PI * h(i * 3 + 2.1), r = Math.sqrt(1 - y * y);
    if (y <= 0) continue;
    const e = Math.asin(y), lim = L.horizon + (L.zenith - L.horizon) * Math.pow(e / (Math.PI / 2), L.gamma ?? 1);
    if (m < lim) out.push({ dir: [r * Math.cos(phi), y, r * Math.sin(phi)], mag: m, bright: lim - m });
  }
  return out;
}
globalThis.PixelSkyStars = { visible };
})();
