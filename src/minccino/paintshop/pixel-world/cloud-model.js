// pixel-sky/cloud-model.js —— 云的模型：照参数把每朵云长成一张球（椭球）的清单。纯 JS，不碰网页、不碰显卡。
// created 2026-12-15 by Claude Opus 5.5（user：「能不能改一下架构，我们现在每次shader编译其实电脑有点难受」「我们云的模型可以做深模块窄接口了，以后飞到天空也可以用，可以做3d飞行都行」
//   「我说的就是分工，刷粒子，布置东西」）。长法照 v0.1.1 的 GLSL（generator.js 里的 pillarCumulus / growChain / ballF）逐行搬成 JS；随机数换成整数 hash（各家显卡、各台机器一样），所以骰子和 v0.1.1 不一样。
//
// 对外只有一个口：PixelSkyCloudModel.layout(shape, opts) → { clouds, prims, primCount, HT }
//   shape = 天的数据里 clouds 那一块（kind: "pillar"）；opts = { cloudBase 云底多高（米，默认 1000）}。
//   世界坐标：米，y 朝上，海面 y = 0，眼睛在 (0, eyeHeight, 0)；方位角 az = atan(z, x)（和天的数据一样，往右转变大）。
//   每朵云一套自己的坐标（x 向右、y 向上、z 朝向原点那边的看的人），原点在海面上；球的数在这套坐标里。
//   clouds[i] = { origin: [x, y, z] 世界, right: [x, z] 这朵云的 x 轴在世界里朝哪, D 离原点多远, e0 云底, bound: [x, y, z, r] 包住整朵云的球（云的坐标）, start, count 球在 prims 里的范围 }
//   prims = Float32Array，每个球 16 个数：中心 xyz、云底 e0（比它低的部分切成平底）、半径 xyz、顶 top（比它高的不要）、引导 A xyz、引导的权重、引导 B xyz、0。
//   引导 = 交点的法线往「交点离线段 A–B 最近那一点指向交点」混（A = B = 父亲的球心 → 往父亲混；A–B = 树枝 → 往树枝混）。
//
// 摆法（shape.placement）：{ kind: "ring" }（默认）= 一圈 26 格，每格一朵、距离在 cloudNear–cloudFar 之间按对数分布（v0.1.1 的摆法）；
//   { kind: "grid", spacing, radius, jitter } = 世界里的平面格子（单位 = 云底高），近处、头顶上也有云（user「接下来尝试一个头顶上，就是说明可以真3d渲染了」）；
//     grid 的一层：{ spacing 格子间距, radius 最远, clear 离看的人比自己水平半径的几倍还近就不要（默认 2；点名放的不管）, jitter, coverage（没写 = 天的 coverage）, scale 大小倍数, towers 长不长塔（默认长）,
//       gradient: { towardDeg, amount }（云量往那个方向线性变多）}；
//   { kind: "layers", layers: [ grid 的一层 或 { points: [[x, z], …], scale, towers（true 照骰子 / "always" 一定长塔、生长取最多）}（点名放几朵，比如特大的那一朵）, … ] } = 几层各自一套（远洋：近处到天边铺满的小积云 + 远处稀的塔；user「比较中性的high sea」）；
//   { kind: "at", points: [[x, z], …] } = 点名每一朵放在哪（试头顶、试很近的云用）。
(function () {
"use strict";
function mix32(x) { x |= 0; x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16; return x >>> 0; }
/** 一个种子一套骰子：h(x) ∈ [0, 1)，同一个 x 永远同一个数。x 照 1/4096 取整再混。 */
function makeHash(seed) { const s = mix32(Math.imul(seed | 0, 0x9e3779b1) ^ 0x5bd1e995); return (x) => mix32(Math.round(x * 4096) ^ s) / 4294967296; }
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const wrapDx = (a, b) => { const t = (a - b + Math.PI) % (2 * Math.PI); return (t < 0 ? t + 2 * Math.PI : t) - Math.PI; };
const norm2 = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

function layout(k, opts = {}) {
  const h1 = makeHash(k.seed ?? 1);
  const B = opts.cloudBase ?? k.cloudBase ?? 1000;           // 1 个「云底高」= 多少米
  const dirMode = k.light.mode === "directional";
  const RAD = Math.PI / 180, windAz = k.light.windAzDeg * RAD;
  const HB = 1, HT = k.tropopause;
  const N = 26, cw = 2 * Math.PI / N;                          // 云的大小照一圈 26 格定（两种摆法都用它当尺子）
  const RSPLIT = k.splitRadius;
  const out = []; const clouds = [];

  function oneCloud(i, cx, D, look = {}) {
    const start = out.length / 16;
    // 远处的小球法线往引导（树枝的轴、底座的中轴、父亲）多混：球在屏幕上越小混得越多，明暗成大块（user「海路里面这个为什么这么碎」）。
    // 角大小 = 半径 / 距离；比 smearAngle（默认 0.035 弧度 ≈ NDS 上 8 像素）小就往上加，最多到 0.9
    const SA = k.smearAngle ?? 0.035;
    const farSmear = (r) => Math.max(0, Math.min(1, (SA - r / Math.max(D, 1e-6)) / SA)) * (k.farSmearMax ?? 0.9);   // 最多混多少（user「这些也碎」：0.9 时剩下的 10% 在门槛附近来回跳成椒盐）
    // 每个球第 16 个数 = 标记：0 画、也给光线估算用；1 只画（拆出来的子球）；2 只给光线估算、不画（拆之前的父亲，完整大小）
    //（user「还记得我说的我们父亲机制可以提供光追估算吗，做」：量厚度只查父亲那一级，不被子球之间的缝骗）
    const P = (C, rad, e0, top, gA, gB, gw, fl = 0) => { gw = Math.max(gw, Math.min(rad[0], rad[1], rad[2]) && (gA !== C || gB !== C) ? farSmear(Math.max(rad[0], rad[1], rad[2])) : 0); out.push(C[0] * B, C[1] * B, C[2] * B, e0 * B, rad[0] * B, rad[1] * B, rad[2] * B, top * B, gA[0] * B, gA[1] * B, gA[2] * B, gw, gB[0] * B, gB[1] * B, gB[2] * B, fl); };
    const solid = (C, rad, e0, top) => P(C, rad, e0, top, C, C, 0);
    const ball = (C, r, e0, top) => solid(C, [r, r, r], e0, top);
    const ballG = (C, r, e0, top, gA, gB, gw, fl = 0) => P(C, [r, r, r], e0, top, gA, gB, gw, fl);
    // 大球拆成分形：只拆大于 splitRadius 的、只一层；中心 0.72 倍 + 3～6 个 0.2～0.6 倍的子球骑在表面上（有加有减）
    const D0 = [[-1, 0.1, 0.2], [1, 0.1, 0.2], [0, 1, 0.1], [-0.6, 0.7, 0.5], [0.6, 0.7, 0.5], [0, 0.2, 1]];
    const splitDir = (m, seed) => norm3([D0[m][0] + (h1(seed + m) - 0.5) * 0.5, D0[m][1] + (h1(seed + m + 3.1) - 0.5) * 0.5, D0[m][2] + (h1(seed + m + 6.2) - 0.5) * 0.5]);
    // 不拆的时候照给的引导（茎、正面补的球往树枝混）；拆的时候子球往父亲混（user「截图里那两个胖球为什么不分裂」：以前只有团和鼓包拆，茎和正面补的不拆）
    // 拆不拆照屏幕上多大：拆出来最小的子球（0.2 倍）在屏幕上要有 splitMinAngle 那么大（弧度，默认 0.06 ≈ NDS 上 14 像素的父亲、3 像素的子球）；
    // 远处的塔不拆，明暗保持大块（user「海路里面这个为什么这么碎」：以前门槛是固定的大小，几十公里外拆出来的小球只有两三个像素）
    const rSplit = Math.max(RSPLIT, D * (k.splitMinAngle ?? 0.06));
    // 分形（椭球也行）：子块保持原来的扁度。屏幕上还够大（rSplit）就接着拆，最多 splitDepth 层（离得近的拆得细；user「分形可以根据距离来吗，离得近的大舌头和它的底其实可以再分一次的」）。
    // 只有最顶上那一级的父亲留一份给光线估算（标记 2），再往下的都是只画（标记 1）
    const maxDepth = k.splitDepth ?? 1;
    function ellF(C, rad, e0, top, seed, gA = C, gB = C, gw = 0, depth = 0, fl = 0) {
      const size = Math.cbrt(rad[0] * rad[1] * rad[2]);
      if (size < rSplit || depth >= maxDepth) { P(C, rad, e0, top, gA, gB, gw, fl); return; }
      if (depth === 0) P(C, rad, e0, top, gA, gB, gw, 2);                                       // 父亲：只给光线估算
      P(C, rad.map((x) => x * 0.72), e0, top, C, C, k.childSmear, 1);
      for (let m = 0; m < 6; m++) {
        if (m >= 3 && h1(seed + m * 4.7) < 0.5) continue;
        const f = mix(0.2, 0.6, h1(seed + m + 9.3)), d = splitDir(m, seed);
        const cr = rad.map((x) => x * f), Cc = [0, 1, 2].map((a) => C[a] + d[a] * (rad[a] * 0.72 + cr[a] * 0.2));
        ellF(Cc, cr, e0, top, seed * 1.3 + m * 7.1, C, C, k.childSmear, depth + 1, 1);
      }
    }
    const ballF = (C, r, e0, top, seed, gA = C, gB = C, gw = 0) => ellF(C, [r, r, r], e0, top, seed, gA, gB, gw);
    const SPLIT_ALL = !!k.splitAll;                                                             // 砧、底座的扁椭球也拆（默认不拆）
    let gLean = 0;
    const topA = { Y: 0, X: 0, W: 0 };
    // 生长链：上升 → 膨胀（中心一团 + 一圈鼓包）→ 换一个斜上方重复；每一团的半宽 = 下面的 60%～80%；顶到对流层顶就停
    function growChain(e0, s, dir, n, hw, seed, neck) {
      for (let kk = 0; kk < 8; kk++) {
        if (kk >= n) break;
        const sd = seed + kk * 7.3;
        dir = norm2(dir[0] + (h1(sd) - 0.5) * 0.9 + gLean, dir[1] + 0.15);
        const cw2 = hw * (0.6 + 0.2 * h1(sd + 2.2)), R = cw2 / 1.3, L = cw2 * (1 + 0.4 * h1(sd + 1.1));
        const e = [s[0] + dir[0] * L, s[1] + dir[1] * L];
        if (e[1] + R > HT) e[1] = HT - R;
        const axA = [s[0], s[1], 0], axB = [e[0], e[1], 0];
        // 一节的球有多密（user「碎不是远的原因，而是不知道为什么间距特别密」）：chain = { stems 几个茎, frontBrush 正面补的（all / neck 只脖子 / none）, bumps 一圈几个鼓包, bumpOffset 离中心几倍半径, bumpSize [最小, 最大] 倍半径 }
        const CH = k.chain || {}, nStem = CH.stems ?? 3, brush = CH.frontBrush ?? "all";
        for (let m = 1; m <= nStem; m++) {
          const sm = [s[0] + (e[0] - s[0]) * m / (nStem + 1), s[1] + (e[1] - s[1]) * m / (nStem + 1)], rs = R * (kk === 0 ? neck : 0.4);
          ballF([sm[0], sm[1], -R * 0.2], rs, e0, HT, sd * 3.1 + m, axA, axB, k.branchSmear);                                                   // 茎
          if (brush === "all" || brush === "neck" && kk === 0)
            ballF([sm[0] + (h1(sd + m * 1.9) - 0.5) * rs * 0.8, sm[1], rs * 0.55], rs * (0.6 + 0.25 * h1(sd + m * 2.3)), e0, HT, sd * 3.7 + m, axA, axB, k.branchSmear);   // 正面多刷一层
        }
        ballF([e[0], e[1], 0], R, e0, HT, sd * 1.7, axA, axB, 0);                                                                  // 膨胀：中心一团（引导 = 这一节的树枝，近处不混、远处混）
        if (brush === "all") ballF([e[0] + (h1(sd + 8.1) - 0.5) * R * 0.6, e[1] - R * 0.25, R * 0.55], R * 0.55, e0, HT, sd * 4.3, axA, axB, k.branchSmear);     // 团的正面
        const a0 = Math.atan2(dir[1], dir[0]);
        const nB = CH.bumps ?? 5, bOff = CH.bumpOffset ?? 0.75, bS = CH.bumpSize ?? [0.45, 0.65];
        for (let m = 0; m < nB; m++) {                                                                                              // 一圈鼓包（扇形张开 2.8 弧度，个数多就挤）
          const ang = a0 + (nB > 1 ? (m / (nB - 1) - 0.5) * 2.8 : 0) + (h1(sd + 3 + m) - 0.5) * 0.4, rr = R * mix(bS[0], bS[1], h1(sd + 4 + m));
          ballF([e[0] + Math.cos(ang) * R * bOff, e[1] + Math.sin(ang) * R * bOff, (h1(sd + 6 + m) - 0.3) * R * 0.6], rr, e0, HT, sd * 2.3 + m, axA, axB, 0);
        }
        if (e[1] + R * 1.3 > topA.Y) { topA.Y = e[1] + R * 1.3; topA.X = e[0]; topA.W = cw2; }
        if (e[1] >= HT - R - 1e-3) break;
        s = [e[0] + dir[0] * R * 0.6, e[1] + dir[1] * R * 0.6]; hw = cw2;
      }
    }
    const big = h1(i + 2.9), isBig = big > 1 - k.bigShare;
    const w = (look.scale ?? 1) * cw * 52 * (0.44 + 0.32 * (big - 0.5) * (k.sizeVar ?? 1))   // sizeVar = 大小差异（1 = 以前的 0.28～0.6；卡通的云大小差不多，user「那个卡通的反而云大一些规整一些」） * (isBig ? (k.bigScale ?? 0.7 + 1.6 * Math.max(0, k.coverage - 0.5)) : 1);   // 大云放大多少：写了 bigScale 就用它（云量调稀、云不跟着变瘦；user 12-15「这次云瘦瘦的」），没写照以前跟着云量
    const e0 = HB * (1 + (k.baseJitter ?? 0.5) * h1(i + 4.3));   // 云底高度的起伏（草原的晴天积云 ≈ 0：凝结高度一样，底在同一高度）
    // 底座：四排宽扁椭球，最前一排更靠近看的人
    const bA = [-w * 0.9, e0 + w * 0.2, 0], bB = [w * 0.9, e0 + w * 0.2, 0];
    const baseStart = out.length / 16;
    // LOD（user「远处的小云太碎」）：整朵云在屏幕上小于 lodAngle（弧度，按 宽 / 距离）就用简化的长法：底座三个大扁椭球 + 顶上一个球，
    // 不然每个小椭球只有几个像素、各自分亮暗 = 碎。没写 lodAngle = 不简化
    const simple = k.lodAngle && w / Math.max(D, 1e-6) < k.lodAngle;
    if (simple) {
      for (let kk = 0; kk < 3; kk++) {
        const r = w * (0.42 + 0.1 * h1(i * 7 + kk));
        P([(kk - 1) * w * 0.55, e0 + r * 0.2, (h1(i * 7 + kk + 1.5) - 0.5) * r * 0.4], [r * k.baseWidth * 0.9, r * 0.7, r * k.baseDepth * 0.8], e0, HT, bA, bB, 1);   // 简化了的云：法线全按底座的轴（user「法线smear强度也可以随着lod强度提高」）
      }
    }
    for (let row = 0; row < (simple ? 0 : 4); row++) {
      const zr = k.baseFront * w * (1 - row * 0.67) + (row === 0 ? 0.35 * w : 0), yr = row === 3 ? -0.15 : 0, cnt = row === 1 ? 7 : 6;
      for (let kk = 0; kk < cnt; kk++) {
        const sb = i * 7 + row * 31 + kk, r = w * (0.26 + 0.14 * h1(sb));
        const x = (kk - (cnt - 1) * 0.5) * w * 0.3 * k.baseSpread + (h1(sb + 0.5) - 0.5) * w * 0.25;
        const bC = [x, e0 + r * (0.15 + yr), zr + (h1(sb + 1.5) - 0.5) * r * 0.6], bR = [r * k.baseWidth, r * 0.75, r * k.baseDepth];
        if (SPLIT_ALL) ellF(bC, bR, e0, HT, sb * 2.9, bA, bB, k.branchSmear); else P(bC, bR, e0, HT, bA, bB, k.branchSmear);
      }
    }
    // 底座上面再叠一层（user「base确实可以再长一层」）：小一点、往后一点、铺得窄一点，baseTiers = 2 时有
    for (let tier = 1; tier < (simple ? 1 : k.baseTiers ?? 1); tier++) {
      const cnt = 5;
      for (let kk = 0; kk < cnt; kk++) {
        const sb = i * 13 + tier * 57 + kk, r = w * (0.22 + 0.12 * h1(sb));
        const x = (kk - (cnt - 1) * 0.5) * w * 0.27 * k.baseSpread + (h1(sb + 0.5) - 0.5) * w * 0.25;
        const tC = [x, e0 + w * 0.22 * tier + r * 0.4, k.baseFront * w * 0.3 - tier * w * 0.12 + (h1(sb + 1.5) - 0.5) * r * 0.6], tR = [r * k.baseWidth * 0.85, r * 0.75, r * k.baseDepth * 0.8];
        if (SPLIT_ALL) ellF(tC, tR, e0, HT, sb * 3.3, bA, bB, k.branchSmear); else P(tC, tR, e0, HT, bA, bB, k.branchSmear);
      }
    }
    const baseEnd = out.length / 16;
    if (simple) ballG([0, e0 + w * 0.32, -w * 0.08], w * 0.36, e0, HT, bA, bB, 1);   // 顶上那个也按底座的轴：整朵是一个连续的形状在受光，重叠处换面也不跳档（以前它没有引导、用自己的法线 = 椒盐）
    else for (let kk = 0; kk < 3; kk++) { const r = w * (0.24 + 0.1 * h1(i * 11 + kk)); ball([(kk - 1) * w * 0.26, e0 + w * 0.36, -w * 0.12], r, e0, HT); }
    if (look.towers === "always" || look.towers !== false && h1(i + 8.8) < k.towerChance * (isBig ? 0.4 + 1.2 * big : 0.35 + 0.5 * big)) {
      // 方向模式 = 真实的风（user「海路当然要做到两个真实，不然参数都白调了」）：这朵云的坐标 x 轴就是下风方向（见下面 clouds.push 的 right），
      // 所以塔往 +x 歪、砧往 +x 伸，都是世界里真的方向；伪方向 = 坐标对着看的人，往 anvilSkew 的那一侧
      gLean = dirMode ? 0.18 * Math.abs(k.anvilSkew) : Math.sign(k.anvilSkew) * 0.18 * Math.abs(k.anvilSkew);
      const s0 = [(h1(i + 9.1) - 0.5) * w * 0.4, e0 + w * 0.45];
      const n = look.towers === "always" ? k.growth[1] : k.growth[0] + Math.floor((k.growth[1] - k.growth[0] + 1) * h1(i + 9.9));   // 点名一定长塔的那一朵：生长取最多那一档
      const hw0 = w * 0.95;
      if (k.neck === "twin") {
        growChain(e0, [s0[0] - w * 0.28, s0[1]], norm2(-0.15, 1), n, hw0 * 0.8, i * 3.7, 0.4);
        growChain(e0, [s0[0] + w * 0.28, s0[1]], norm2(0.15, 1), n - 1, hw0 * 0.75, i * 5.3 + 11, 0.4);
      } else {
        growChain(e0, s0, [0, 1], n, hw0, i * 3.7, k.neck === "fat" ? 0.95 : 0.4);
        if (h1(i + 20.3) < 0.4) growChain(e0, s0, norm2(h1(i + 21.7) < 0.5 ? -0.6 : 0.6, 1), n - 1, hw0 * 0.8, i * 5.3 + 11, 0.4);
      }
      if (topA.Y > HT - 0.5) {                                                       // 砧：一串宽扁椭球，顺风往一侧伸、中线往下风上飘、厚度往外渐薄到 60%
        const sk = dirMode ? Math.abs(k.anvilSkew) : k.anvilSkew;
        const wd = sk < 0 ? -1 : 1, sym = 1 - Math.abs(sk), reach = 2 + 1.6 * k.anvil, up = mix(0.6, reach, sym);
        const aL = -up * topA.W, aR = reach * topA.W;
        const zStretch = 1;
        for (let j = 0; j < 12; j++) {
          const sj = i * 17.3 + j * 2.9, aj = mix(aL, aR, (j + 0.5 + (h1(sj) - 0.5) * 0.5) / 12);
          const tj = aj > 0 ? clamp01(aj / aR) : clamp01(-aj / (up * topA.W)) * sym;
          const hj = topA.W * 0.36 * mix(1, 0.6, tj), cyj = HT - topA.W * 0.36 + topA.W * 0.45 * tj * tj;
          const anC = [topA.X + wd * aj, cyj + (h1(sj + 2.7) - 0.6) * hj * 0.6, (h1(sj + 3.9) - 0.5) * hj * 0.4];
          const anR = [hj * (1.4 + 0.8 * h1(sj + 1.3)) * k.anvilWidth, hj * (0.75 + 0.35 * h1(sj + 5.9)), hj * (1 + 0.4 * h1(sj + 7.7)) * k.anvilDepth * zStretch];
          if (SPLIT_ALL) ellF(anC, anR, e0, 1e6, sj * 1.9); else solid(anC, anR, e0, 1e6);
        }
      }
    }
    // 包住整朵云的球（云的坐标，米）
    const count = out.length / 16 - start;
    let lo = [1e30, 1e30, 1e30], hi = [-1e30, -1e30, -1e30];
    for (let p = start; p < start + count; p++) {
      const o = p * 16;
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], out[o + a] - out[o + 4 + a]); hi[a] = Math.max(hi[a], out[o + a] + out[o + 4 + a]); }
    }
    lo[1] = Math.max(lo[1], e0 * B);
    // 离得太近就整朵不要（user「为什么不能用云的类型半径来判断……比如进入云两倍半径就删」「这样小云反而能近一点」）：
    // 这朵云在水平面上的半径（从它的中轴量到最远的球边）× look.clear > 它离看的人多远 = 删。大云半径大、离得远才留；小积云半径小、可以很近
    if (look.clear) {
      // 量哪几个球：clearBy = "base" 只量底座（砧伸到头顶也留着；user「对，不算砧,算底座，改」），没写 = 整朵
      let rh = 0;
      const [q0, q1] = look.clearBy === "base" ? [baseStart, baseEnd] : [start, start + count];
      for (let p = q0; p < q1; p++) { const o = p * 16; rh = Math.max(rh, Math.hypot(out[o], out[o + 2]) + Math.max(out[o + 4], out[o + 6])); }
      if (D * B < look.clear * rh) { out.length = start * 16; return; }
    }
    const bc = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    clouds.push({ origin: [D * B * Math.cos(cx), 0, D * B * Math.sin(cx)], right: dirMode ? [Math.cos(windAz), Math.sin(windAz)] : [-Math.sin(cx), Math.cos(cx)], D: D * B, e0: e0 * B,
      bound: [...bc, Math.hypot(hi[0] - bc[0], hi[1] - bc[1], hi[2] - bc[2])], start, count });
  }

  const pl = k.placement || { kind: "ring" };
  // 世界里的平面格子：一层一套（间距、远近范围、大小、长不长塔、云量和它的分布）
  function gridLayer(L, salt) {
    const n = Math.ceil(L.radius / L.spacing);
    for (let gz = -n; gz <= n; gz++) for (let gx = -n; gx <= n; gx++) {
      const i = salt + (gz + n) * (2 * n + 1) + (gx + n);
      const x = (gx + (h1(i + 40.1) - 0.5) * L.jitter) * L.spacing, z = (gz + (h1(i + 41.3) - 0.5) * L.jitter) * L.spacing;
      const D = Math.hypot(x, z);
      if (D > L.radius || D < (L.from ?? 0)) continue;                 // from = 这一层从多远开始（和近处另一层接上，不重叠；不是「无云区」）
      // 云量的分布（笛卡尔：世界平面上的一个场，站在哪看都对；user「能做分布吗……方位角到某个方位角的插值好还是笛卡尔好」）：
      // 往 gradient.towardDeg 那个方向线性变多，到 radius 处多 amount、对面少 amount
      const G = L.gradient, cov = (L.coverage ?? k.coverage) + (G ? G.amount * (x * Math.cos(G.towardDeg * RAD) + z * Math.sin(G.towardDeg * RAD)) / L.radius : 0);
      if (h1(i + 0.31) < 1 - cov) continue;
      // 越远越大（user「远处由中等那层承担 嗯可以想一下lod，也是越远越大」）：这一层里云的大小从 from 处的 scale 连续变到 radius 处的 scaleFar
      const tD = Math.max(0, Math.min(1, (D - (L.from ?? 0)) / Math.max(L.radius - (L.from ?? 0), 1e-6)));
      const sc = (L.scale ?? 1) + ((L.scaleFar ?? L.scale ?? 1) - (L.scale ?? 1)) * tD;
      oneCloud(i, Math.atan2(z, x), D, { scale: sc, towers: L.towers !== false, clear: L.clear ?? 2, clearBy: L.clearBy });
    }
  }
  if (pl.kind === "grid") gridLayer(pl, 1000);
  // 每一层的随机数「盐」：写了 salt 就用它，没写按第几层（加一层不该动别的层的骰子：写明 salt）
  else if (pl.kind === "layers") pl.layers.forEach((L, j) => L.points
    ? L.points.forEach(([x, z], q) => oneCloud((L.salt ?? 100000 * (j + 1)) + q, Math.atan2(z, x), Math.hypot(x, z), { scale: L.scale ?? 1, towers: L.towers ?? true }))   // 点名的一层（特大的那一朵；towers: "always" = 一定长塔）
    : gridLayer(L, L.salt ?? 100000 * (j + 1)));
  else if (pl.kind === "at") {                                    // 点名摆：每一朵写 [x, z]（单位 = 云底高），不看云量
    pl.points.forEach(([x, z], j) => oneCloud(2000 + j, Math.atan2(z, x), Math.hypot(x, z)));
  } else {
    for (let i = 0; i < N; i++) {
      if (h1(i + 0.31) < 1 - k.coverage) continue;
      const cx = (i + 0.5 + (h1(i + 1.7) - 0.5) * 0.5) * cw;
      oneCloud(i, cx, k.cloudNear * Math.pow(k.cloudFar / k.cloudNear, h1(i + 30.1)));
    }
  }
  return { clouds, prims: new Float32Array(out), primCount: out.length / 16, HT: HT * B, metersPerBase: B };
}
// ── 2D 的云：照小孩子画画（user「2d的关键是没有z，只有theta，没有y，只有phi」「也不均匀……想一下小孩子是怎么画画的」）。
// 在「方位角 θ × 仰角 φ」的平面上摆圆（弧度），没有远近：
//   · 所有云坐在同一条线上：云底 = k.base（一个仰角），不抖。
//   · 一圈 count 格，哪几格有云照黄金比例的序列挑（低差异：有云的格子匀着散开，不扎堆、不留大空）；格里只挪一点（jitter × 格宽）。
//   · 一朵 = 平底 + 一排鼓包：中间最大、往两边小一档，鼓包挨着（照小孩子画的「三个包的云」）；包的个数 bumps[0..1]。
//   · 塔（tallChance，同样照序列挑）= 中间往上叠几个圆、正着叠，不歪。
// layout2d(k) → { clouds: [{ cx 方位, e0 云底仰角, half 半宽（查的时候先粗筛）, top 削平的仰角（0 = 不削）, start, count }], circles: Float32Array（每个圆：方位、仰角、横半径、竖着压成几分之几（0 = 正圆））}
function layout2d(k) {
  const h1 = makeHash(k.seed ?? 1), N = k.count, cw = 2 * Math.PI / N, clouds = [], circ = [], G = 0.6180339887;
  const [bMin, bMax] = k.bumps ?? [3, 5], e0 = k.base, jit = k.jitter ?? 0.15;
  for (let i = 0; i < N; i++) {
    if (((i * G) % 1) >= k.coverage) continue;
    const cx = (i + 0.5 + (h1(i + 1.7) - 0.5) * 2 * jit) * cw;
    if (k.style === "classic") {                                             // 原版的样子（云海之上 2D，user「尽量像」）：身子 5 + 3 个圆、柱子一串往上扭的圆，照原版的长法；只是底在同一个仰角上、匀着散开
      const w = cw * (0.28 + 0.32 * h1(i + 2.9)) * (k.scale ?? 1), start = circ.length / 4;
      for (let kk = 0; kk < 5; kk++) { const r = w * (0.26 + 0.14 * h1(i * 7 + kk)); circ.push(cx + (kk - 2) * w * 0.3, e0 + r * 0.35, r, 0); }
      for (let kk = 0; kk < 3; kk++) { const r = w * (0.24 + 0.1 * h1(i * 11 + kk)); circ.push(cx + (kk - 1) * w * 0.26, e0 + w * 0.42, r, 0); }
      if (((i * G * 7.31) % 1) < (k.tallChance ?? 0)) { const n = 3 + Math.floor(4 * h1(i + 9.9));
        for (let kk = 0; kk < n; kk++) circ.push(cx + Math.sin(kk * 1.7 + i) * w * 0.12, e0 + w * 0.55 + kk * w * 0.42, w * (0.34 - 0.025 * kk), 0); }
      clouds.push({ cx, e0, half: w * 1.2, top: 0, start, count: circ.length / 4 - start });
      continue;
    }
    const big = k.big && h1(i + 40.7) < k.big.chance ? k.big.scale : 1;      // 大云（user「2d 海的云可以宽一点啊……也许有大一点的圆」）：宽 big.scale 倍，鼓包的圆跟着变大
    const w = cw * (k.scale ?? 0.4) * (0.85 + 0.3 * h1(i + 2.9)) * big;        // 半宽
    const n = bMin + 2 * Math.floor(h1(i + 5.1) * ((bMax - bMin) / 2 + 1));   // 单数个包，中间一个最大
    const start = circ.length / 4, m = (n - 1) / 2;
    const rs = []; for (let kk = 0; kk < n; kk++) rs.push(1 - 0.22 * Math.abs(kk - m) - 0.06 * h1(i * 13 + kk));
    const sum = rs.reduce((a, r) => a + 2 * r, 0) * 0.78, R = 2 * w / sum;   // 包挨着（重叠 22%），整排宽 = 2w
    let x = cx - w;
    const sq = k.squash ?? 1;                                                 // 平的云（海岛）：鼓包竖着压成 squash
    for (let kk = 0; kk < n; kk++) { const r = rs[kk] * R; x += r * 0.78; circ.push(x, e0 + r * 0.45 * sq, r, sq < 1 ? sq : 0); x += r * 0.78; }
    let half = w * 1.3, top = 0;
    if (((i * G * 7.31) % 1) < (k.tallChance ?? 0)) {
      // 塔（照最早那版 2D 柱子云的长法，user「海路的话还是看一下脖子啊铁砧啊这些还是都可以学习它的经验的」）：
      //   一节一节往上长，每节一个大圆 + 两边两个小鼓包；脖子 neck = 每节比底下那一大包窄多少（fat 0.95 / thin 0.55）；
      //   长到对流层顶 tropopause（一个仰角）就停，削平，摊成铁砧：12 个压扁的圆往 anvilSkew 那一边伸，伸多远 = anvil。
      const r0 = rs[Math.floor(m)] * R, hw = r0 * (k.neck === "thin" ? 0.55 : 0.95), skew = k.anvilSkew ?? 0, wd = skew < 0 ? -1 : 1;
      const T = k.tropopause ?? e0 + 6 * r0, nSeg = (k.growth ?? [3, 5])[0] + Math.floor(h1(i + 9.9) * ((k.growth ?? [3, 5])[1] - (k.growth ?? [3, 5])[0] + 1));
      let x = cx + (h1(i + 9.1) - 0.5) * w * 0.3, y = e0 + r0 * 0.9, topX = x, topW = hw, reached = false;
      for (let s2 = 0; s2 < nSeg; s2++) {
        const r = hw * (1 - 0.05 * s2) * (0.9 + 0.2 * h1(i * 31 + s2));
        circ.push(x, y, r, 0);
        for (const side of [-1, 1]) circ.push(x + side * r * 0.7, y - r * 0.15, r * (0.5 + 0.15 * h1(i * 37 + s2 + side)), 0);
        topX = x; topW = r;
        if (y + r >= T) { reached = true; break; }
        y += r * 1.15; x += wd * Math.abs(skew) * 0.12 * r;
      }
      if (reached) {
        top = T;
        const sym = 1 - Math.abs(skew), reach = 2 + 1.6 * (k.anvil ?? 0.7), up = 0.6 + (reach - 0.6) * sym, aL = -up * topW, aR = reach * topW;
        for (let j = 0; j < 12; j++) {
          const sj = i * 17.3 + j * 2.9, aj = aL + (aR - aL) * (j + 0.5 + (h1(sj) - 0.5) * 0.5) / 12;
          const tj = aj > 0 ? Math.min(aj / aR, 1) : Math.min(-aj / (up * topW), 1) * sym;
          const hj = topW * 0.36 * (1 - 0.4 * tj), cy = T - topW * 0.36 + topW * 0.45 * tj * tj;
          const rx = hj * (1.4 + 0.8 * h1(sj + 1.3)), ry = hj * (0.75 + 0.35 * h1(sj + 5.9));
          circ.push(topX + wd * aj, cy + (h1(sj + 2.7) - 0.6) * hj * 0.6, rx, ry / rx);   // 第四格 = 竖着压成几分之几（0 = 正圆）
        }
        half = Math.max(half, Math.abs(topX - cx) + (reach + 1) * topW);
      } else top = 0;
    }
    clouds.push({ cx, e0, half, top, start, count: circ.length / 4 - start });
  }
  // 航迹云（user「航迹云要，然后为了让他2d，让他平着飞……斜着飞……斜率不高所以看不出曲线。画直线」）：
  //   「方位角 × 仰角」平面上一段直线，从 from（飞机那头）到 to（尾巴）；沿线一串圆，半径从 width[0] 线性长到 width[1]，尾巴那头的圆大小、上下稍微抖一点（散开）。算成一朵云，明暗和云一样。
  for (const t of k.contrail2d ? [k.contrail2d] : []) {
    const D = Math.PI / 180, a0 = t.from[0] * D, e0t = t.from[1] * D, a1 = t.to[0] * D, e1t = t.to[1] * D, start = circ.length / 4;
    const L = Math.hypot(a1 - a0, e1t - e0t), [w0, w1] = t.width, n = Math.ceil(L / (w0 * 0.6)) + 1;
    for (let j = 0; j <= n; j++) { const f = j / n, r = w0 + (w1 - w0) * f, jt = (h1(9000 + j) - 0.5) * r * 0.5 * f;
      circ.push(a0 + (a1 - a0) * f, e0t + (e1t - e0t) * f + jt, r * (0.85 + 0.3 * h1(9500 + j) * f), 0); }
    clouds.push({ cx: (a0 + a1) / 2, e0: -1, half: Math.abs(a1 - a0) / 2 + w1 * 2, top: 0, start, count: circ.length / 4 - start });
  }
  return { clouds, circles: new Float32Array(circ.length ? circ : [0, 0, 0, 0]) };
}
globalThis.PixelSkyCloudModel = { layout, layout2d, makeHash };
})();
