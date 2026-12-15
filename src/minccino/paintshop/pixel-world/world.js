// pixel-sky/world.js —— 真 3D 的像素天：JS 布置（云的球清单、海面的图块、航迹云的粒子），一段固定的 shader 只管画。
// created 2026-12-15 by Claude Opus 5.5（user：「能不能改一下架构，我们现在每次shader编译其实电脑有点难受」「地面海面是Mode 5 加自定义采样甚至可以是两个」
//   「主要是不像shader太复杂太难编译」「顺便默认高度不应该是1m吧，看一下一般的视线高度」）。v0.2.0 起深蓝的海路、夏天的海岛走这里；草原、云海、Y2K 照旧走 generator.js 拼 GLSL。
//
// 分工：
//   · prepare(spec) —— 纯 JS：云 = cloud-model.js 的 layout；海面的花纹烘成一张小图块（图块 16×16，Voronoi 144×144，都能无缝铺）；航迹云的粒子排成一张表。参数都变成 uniform。
//   · FS —— 一段固定的片元着色器：渐变的天、海面（视线和平面 y = 0 求交 = mode 7，查图块、远处换放大过的那一档）、对云的清单求交、明暗分档、云底按厚度、航迹云合成后映射色板、地平线柔光。
//     换天、调参数都不重新编译，只换数据。
//   · bind(gl, prog, prepared) —— 把数据交给显卡。shade(eye, dir) 对任何眼睛位置都成立（以后飞起来直接用），烘全景时眼睛在 (0, 眼高, 0)。
// 单位：米。眼高 spec.eyeHeight（默认 1.6 m = 一般成年人站着时眼睛的高度）；云底 clouds.cloudBase（默认 1000 m，云的别的长度都按「云底高 = 1」写）；
//   海面图块 ground.tileSize（米；1.6 = 眼高 1 时 tileSize 1 的样子）。
// 随机数：布置在 JS 里用整数 hash；shader 里剩下的（海面的闪光）也是整数 hash。各家显卡一样（愿望单第 24 件）。
(function () {
"use strict";
const PS = globalThis.PixelSky;
const CM = globalThis.PixelSkyCloudModel;
const accepts = (spec) => !spec.raw && (!spec.clouds || spec.clouds.kind === "pillar" || spec.clouds.kind === "classic") && spec.ground && ["ocean", "meadow", "flat_sea", "gradient"].includes(spec.ground.kind)
  && (spec.clouds ? spec.clouds.kind === "classic" || spec.ground.kind !== "gradient" : true);
const NO_CLOUDS = { kind: "classic", count: 0, coverage: 0, base: 0, colors: ["#000000", "#000000", "#000000"], litReach: 0, midReach: 0 };   // 没有云的天（Y2K）也走 2D
// 草原的地面（user 12-15「然后我们把草原的云更新一下」：草原搬进 3D）：照 generator.js 里 meadow 的画法搬过来，随机数换成整数 hash；海的那几样给不用的默认
const OCEAN_DUMMY = { horizon: { band: 0, color: "#000000" }, bands: [], rest: "#000000", sparkle: { band: 0, freq: [1, 1], cut: 2, color: "#000000" },
  pattern: { kind: "tile", rows: Array(16).fill("................") }, tileSize: 1.6, mip: { axis: "min", power: 1, target: 0.9, step: 1.25 }, ink: { light: "#000000", white: "#000000", darkFactor: 1, weakMix: 0 } };
const hex = (h) => { if (!/^#[0-9a-fA-F]{6}$/.test(h)) throw new Error(`颜色要写成 #rrggbb：${h}`); const v = parseInt(h.slice(1), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
const TEX_W = 1024;

// ── 海面的花纹 → 一张代码图（0 没有、1 亮线、2 白、3 深、4 弱的亮线）
function patternCodes(pat) {
  if (pat.kind === "tile") {
    const rows = pat.darkUnder ? PS.withDarkUnder(pat.rows, pat.darkUnder[0], pat.darkUnder[1]) : pat.rows;
    if (rows.length !== 16 || rows.some((r) => r.length !== 16)) throw new Error("海面的图块要 16 行 × 16 列");
    const code = { L: 1, W: 2, D: 3 }, a = new Uint8Array(256);
    rows.forEach((r, y) => [...r].forEach((c, x) => { a[y * 16 + x] = code[c] || 0; }));
    const up = pat.upscale || 1;
    if (up === 1) return { n: 16, data: a };
    if (![2, 4, 8].includes(up)) throw new Error("海面图块的 upscale 只能是 1、2、4、8");
    // 放大成 16·up 见方（愿望单第 25 件）：Scale2x 一遍遍做（像素画的放大法：斜着的 1 像素线放大后还连着、台阶变顺；user「为什么月牙没有连起来」）。在环面上做，铺开无缝。
    let cur = a, n = 16;
    for (let f = 1; f < up; f *= 2) {
      const m = n * 2, o = new Uint8Array(m * m), g = (x, y) => cur[((y + n) % n) * n + (x + n) % n];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const P = g(x, y), A = g(x, y - 1), B = g(x + 1, y), C = g(x - 1, y), D = g(x, y + 1);
        o[(2 * y) * m + 2 * x] = C === A && C !== D && A !== B ? A : P;
        o[(2 * y) * m + 2 * x + 1] = A === B && A !== C && B !== D ? B : P;
        o[(2 * y + 1) * m + 2 * x] = D === C && D !== B && C !== A ? C : P;
        o[(2 * y + 1) * m + 2 * x + 1] = B === D && B !== A && D !== C ? D : P;
      }
      cur = o; n = m;
    }
    const base = a, out = cur;
    return { n: 16, data: base, hi: { n, data: out, up } };   // 远处照 16×16 那一套换档；近处细图块的一格盖得住一个屏幕像素的地方用细的
  }
  if (pat.kind === "crescent") {
    // 月牙的公式（user「你为什么就不能把里面的数学看懂然后自己生成呢」「月牙只要保证是连着的脖子不要太细就行了，不用完美拟合」）：
    // 图块转 45°：a = (x + y) / 2 沿对角线、b = (x − y) / 2 横过对角线（单位 = 16 格图块的一格）。
    // 外沿 b = A·cos θ + c0，θ = 2π(a − a0) / 16（「y = x + sin x，xy 对称」）；往 b 大的一侧长厚：厚度 = t0 + t1·((1 − cos(θ − φ)) / 2)^p。
    // t0 = 最细处（脖子）多厚，连着不断。深的那一层 = 同一个月牙挪开 darkUnder（格），只画在亮的外面。
    // 照量出来的 16×16 拟合过：A 1.8、c0 −1、t0 0.7、t1 2、φ π/8、p 1、a0 1（256 格差 9 格）。
    const res = 16 * (pat.upscale || 1);
    const inside = (x, y) => {                                         // x, y 在 0..16 的连续坐标里，环面
      for (const dx of [-16, 0, 16]) for (const dy of [-16, 0, 16]) {
        const X = x + dx, Y = y + dy, a = (X + Y) / 2, b = (X - Y) / 2, th = 2 * Math.PI * (a - pat.a0) / 16;
        const bL = pat.A * Math.cos(th) + pat.c0, t = pat.t0 + pat.t1 * Math.pow((1 - Math.cos(th - pat.phi)) / 2, pat.p);
        if (b >= bL && b <= bL + t) return true;
      }
      return false;
    };
    const grid = (n) => { const o = new Uint8Array(n * n), [ux, uy] = pat.darkUnder || [8, 8];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const X = (x + 0.5) * 16 / n, Y = (y + 0.5) * 16 / n;
        o[y * n + x] = inside(X, Y) ? 1 : inside((X - ux + 16) % 16, (Y - uy + 16) % 16) ? 3 : 0;
      }
      return o; };
    return res === 16 ? { n: 16, data: grid(16) } : { n: 16, data: grid(16), hi: { n: res, data: grid(res), up: res / 16 } };
  }
  if (pat.kind === "voronoi") {                       // 两层 Voronoi 的边：格子 cellLight / cellWeak 个图元，铺满 144 = 9 × 16 能无缝
    const n = 144, a = new Uint8Array(n * n), h = CM.makeHash(7);
    const edge = (x, y, cell, salt) => {
      const m = Math.round(n / cell), qx = x / cell, qy = y / cell, cx = Math.floor(qx), cy = Math.floor(qy);
      let f1 = 1e9, f2 = 1e9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const ox = cx + i, oy = cy + j, wx = ((ox % m) + m) % m, wy = ((oy % m) + m) % m, key = salt + wx * 131 + wy * 7919;
        const d = Math.hypot(ox + 0.15 + 0.7 * h(key) - qx, oy + 0.15 + 0.7 * h(key + 0.5) - qy);
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
      }
      return (f2 - f1) * cell * 0.5;
    };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      a[y * n + x] = edge(x + 0.5, y + 0.5, pat.cellLight, 0) < pat.width / 2 ? 1 : edge(x + 0.5, y + 0.5, pat.cellWeak, 100000) < pat.width / 2 ? 4 : 0;
    }
    return { n, data: a };
  }
  throw new Error(`3D 的海面还不认识这种花纹：${pat.kind}`);
}

// ── 航迹云的粒子：沿一段大圆弧，一格一个、两股；年龄定大小、透明度、抖动、掉点（照 v0.1.1 的 contrailGlsl）
function trailParticles(k) {
  const r = Math.PI / 180, tilt = k.tilt * r, az = k.az * r, h = CM.makeHash(11);
  const kn = [-Math.sin(tilt) * Math.cos(az + Math.PI / 2), Math.cos(tilt), -Math.sin(tilt) * Math.sin(az + Math.PI / 2)];
  const ku = [Math.cos(az), 0, Math.sin(az)];
  const kv = [ku[1] * kn[2] - ku[2] * kn[1], ku[2] * kn[0] - ku[0] * kn[2], ku[0] * kn[1] - ku[1] * kn[0]];
  const SP = 0.0045, k0 = k.from * r, k1 = k.to * r, iMin = Math.floor(k0 / SP) - 1, iMax = Math.floor(k1 / SP) + 1;
  const mixf = (a, b, t) => a + (b - a) * t, ss = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const data = new Float32Array((iMax - iMin + 1) * 2 * 4);
  for (let i = iMin; i <= iMax; i++) for (let em = 0; em < 2; em++) {
    const o = ((i - iMin) * 2 + em) * 4, pphi = (i + 0.5) * SP;
    if (pphi < k0 || pphi > k1) continue;
    const side = em === 0 ? 1 : -1, size = em === 0 ? 1 : 0.55, age = (k1 - pphi) / (k1 - k0), seed = i * 1.37 + em * 91.7;
    if (h(seed + 3.3) < age * age * 0.85) continue;
    const sep = mixf(0.0025, 0.016, age), jit = (h(seed + 7.1) - 0.5) * mixf(0, 0.016, age);
    const rad = Math.max(size * mixf(0.0045, 0.018, age) * (0.8 + 0.4 * h(seed + 1.9)), 0.005);
    data[o] = pphi + (h(seed + 5.5) - 0.5) * SP; data[o + 1] = side * sep + jit; data[o + 2] = rad; data[o + 3] = mixf(0.85, 0.3, age) * ss(0, 0.06, age);
  }
  return { kn, ku, kv, SP, k0, k1, iMin, iMax, data };
}

// ── 云的阴影图（user「云的阴影可以计算吗，是用笛卡尔还是用极坐标」「云的阴影图 做」）：太阳是平行光，阴影落在世界的平面上 = 笛卡尔的一张图。
// N×N 格铺在世界平面上（±ext 米）；每格朝太阳打一条线，量穿过多少云（只查父亲那一级：标记 0、2）。每朵云取它挡住的最厚处，不同的云相加。
// 两层：海面（y = 0）一层；云底高度一层，另外记挡得最多的是哪一朵和它挡了多厚（云底查的时候自己挡自己的不算，那部分归云底厚度管）。
// 每格 4 个数：[海面的厚度, 云底那一层的厚度, 挡得最多的云的编号 + 1, 它挡的厚度]（米）
function shadowMap(lay, Lw, N, baseH) {
  let ext = 0;
  for (const q of lay.clouds) ext = Math.max(ext, q.D + q.bound[3]);
  ext += lay.HT / Math.max(Lw[1], 0.2) * Math.hypot(Lw[0], Lw[2]);         // 影子被太阳斜着投出去的那一段
  const cell = 2 * ext / N, P = lay.prims, out = new Float32Array(N * N * 4), hs = [0, baseH];
  lay.clouds.forEach((q, j) => {
    const [ox, oy, oz] = q.origin, [rx, rz] = q.right;                       // 这朵云的坐标：右 = (rx, 0, rz)，朝看的人 = (−rz, 0, rx)
    const Ll = [Lw[0] * rx + Lw[2] * rz, Lw[1], -Lw[0] * rz + Lw[2] * rx];
    for (let L = 0; L < 2; L++) {
      const h = hs[L], touched = new Map();
      for (let p = q.start; p < q.start + q.count; p++) {
        const o = p * 16, fl = P[o + 15];
        if (fl > 0.5 && fl < 1.5) continue;                                  // 子球不查
        const C = [P[o], P[o + 1], P[o + 2]], Rd = [P[o + 4], P[o + 5], P[o + 6]];
        if (C[1] + Rd[1] <= h - oy) continue;
        const Cw = [ox + C[0] * rx - C[2] * rz, oy + C[1], oz + C[0] * rz + C[2] * rx];
        const sl = (Cw[1] - h) / Lw[1], fx = Cw[0] - Lw[0] * sl, fz = Cw[2] - Lw[2] * sl, rr = Math.max(Rd[0], Rd[1], Rd[2]) / Lw[1];
        const i0 = Math.max(0, Math.floor((fx - rr + ext) / cell)), i1 = Math.min(N - 1, Math.ceil((fx + rr + ext) / cell));
        const k0 = Math.max(0, Math.floor((fz - rr + ext) / cell)), k1 = Math.min(N - 1, Math.ceil((fz + rr + ext) / cell));
        const v = [Ll[0] / Rd[0], Ll[1] / Rd[1], Ll[2] / Rd[2]], A = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
        for (let kz = k0; kz <= k1; kz++) for (let ix = i0; ix <= i1; ix++) {
          const X = (ix + 0.5) * cell - ext - ox, Z = (kz + 0.5) * cell - ext - oz;
          const xl = X * rx + Z * rz, zl = -X * rz + Z * rx;                  // 这一格换进云的坐标
          const ov = [(xl - C[0]) / Rd[0], (h - oy - C[1]) / Rd[1], (zl - C[2]) / Rd[2]];
          const tc = -(ov[0] * v[0] + ov[1] * v[1] + ov[2] * v[2]) / A;
          const hp0 = ov[0] + v[0] * tc, hp1 = ov[1] + v[1] * tc, hp2 = ov[2] + v[2] * tc, qq = 1 - (hp0 * hp0 + hp1 * hp1 + hp2 * hp2);
          if (qq <= 0) continue;
          const sq = Math.sqrt(qq / A), t0 = tc - sq, t1 = tc + sq;
          if (t1 <= 0) continue;
          const chord = t1 - Math.max(t0, 0), idx = kz * N + ix;
          if (chord > (touched.get(idx) || 0)) touched.set(idx, chord);
        }
      }
      for (const [idx, ch] of touched) {
        out[idx * 4 + L] += ch;
        if (L === 1 && ch > out[idx * 4 + 3]) { out[idx * 4 + 3] = ch; out[idx * 4 + 2] = j + 1; }
      }
    }
  });
  return { N, ext, data: out };
}

// 2D 背景板上的小记号（海的碎光、草地的碎草和小花）：按「方位角 × 仰角」排格子，每格最多一个记号，没有远近。
//   { px 一个记号像素多少弧度, cellW 格宽（弧度，横着量的是屏幕上的宽 = 方位角 × cos 仰角）, cellH 格高, from / to 俯角从哪到哪, chance 有记号的机会,
//     color, kind: "dash"（碎光：一道横线，长 len 个像素）| "tuft"（草：ʌʌ 两排五个像素）, flower: { chance, color, center } }
function marks2d(m) {
  if (!m) return null;
  return { px: m.px ?? 0.0035, w: m.cellW, h: m.cellH, from: m.from, to: m.to, chance: m.chance, col: hex(m.color === "lighter" ? "#000000" : m.color), lighter: m.color === "lighter" ? 1 : 0, kind: m.kind === "tuft" ? 1 : 0, len: m.len ?? 4,
    fl: m.flower ? m.flower.chance : 0, flCol: hex(m.flower ? m.flower.color : "#000000"), flCen: hex(m.flower ? m.flower.center : "#000000") };
}
function prepare(spec) {
  const c = spec.clouds || NO_CLOUDS, gm = spec.ground.kind === "meadow" ? spec.ground : null, gg = spec.ground.kind === "gradient" ? spec.ground : null, flat = spec.ground.kind === "flat_sea" || !!gg, eyeH = spec.eyeHeight ?? 1.6;
  // 纯色的海（2D 的海路，user「海路2d都不需要倒影，关键是好算」「也许也不需要贴图？纯色」）：只用地平线、几档色带、rest，别的照默认
  const g = gm ? OCEAN_DUMMY : gg ? OCEAN_DUMMY : flat ? { ...OCEAN_DUMMY, horizon: spec.ground.horizon, bands: spec.ground.bands, rest: spec.ground.rest, sparkle: spec.ground.sparkle ?? OCEAN_DUMMY.sparkle } : spec.ground;
  // 2D 的云（classic；user「2D…基于圆的在屏幕上画的」「2d关键还是一个高度，没有透视」）：JS 在「方位角 × 仰角」上摆圆，shader 只查圆；3D 的那一套空着
  const is2d = c.kind === "classic";
  if (is2d && !c.light) c.light = { mode: "pseudo", sunAzDeg: 0, sunElevationDeg: 45 };
  const lay = is2d ? { clouds: [], prims: new Float32Array(16), primCount: 0, HT: 1, metersPerBase: 1 } : CM.layout(c);
  const l2 = is2d ? CM.layout2d(c) : null;
  const RAD = Math.PI / 180, se = c.light.sunElevationDeg * RAD, sa = c.light.sunAzDeg * RAD;
  // 云的表：每朵 4 格 —— [原点 xyz, D] [右 x, 右 z, e0, 0] [包围球 xyz, r] [第一个球, 几个, 0, 0]
  const cl = new Float32Array(lay.clouds.length * 16);
  lay.clouds.forEach((q, j) => cl.set([...q.origin, q.D, q.right[0], q.right[1], q.e0, 0, ...q.bound, q.start, q.count, 0, 0], j * 16));
  const cl2 = is2d ? new Float32Array(Math.max(1, l2.clouds.length) * 16) : null;     // 2D 的云：[方位, 云底仰角, 半宽, 0] … [第一个圆, 几个, 0, 0]
  if (is2d) l2.clouds.forEach((q, j) => cl2.set([q.cx, q.e0, q.half, q.top, 0, 0, 0, 0, 0, 0, 0, 0, q.start, q.count, 0, 0], j * 16));
  const sg = spec.sky.kind === "gradient" ? spec.sky : null;   // 平滑渐变的天（Y2K）
  if (!sg && (spec.sky.kind !== "bands" || spec.sky.bands.length > 8) || g.bands.length > 8) throw new Error("world.js 的天：bands（最多 8 档）或 gradient；海面最多 8 档");
  const sunW = [Math.cos(se) * Math.cos(sa), Math.sin(se), Math.cos(se) * Math.sin(sa)];
  const shOn = c.light.mode === "directional" && c.light.cloudShadow;
  const sh = shOn ? shadowMap(lay, sunW, c.light.shadowMapSize ?? 512, (c.cloudBase ?? 1000) * 1.1) : { N: 1, ext: 1, data: new Float32Array(4) };
  const st = spec.sky.stars ? globalThis.PixelSkyStars.visible(spec.sky.stars) : [];
  const starData = new Float32Array(Math.max(1, st.length) * 4);
  st.forEach((x, i) => starData.set([...x.dir, x.bright], i * 4));
  return {
    fresnel: g.fresnel ? 1 : 0, debugShadow: spec.debugShadow ? 1 : 0, specOn: g.specular ? 1 : 0, reflMode: { steps: 0, dither: 1, warp: 2 }[(g.reflect || {}).mode] ?? 0, crescent: g.bumpMode === "smooth" && g.pattern.kind === "crescent" ? g.pattern : null, shadow: sh, shadowOn: shOn ? 1 : 0, shadowCut: c.light.shadowCut ?? 0.5,
    meadow: gm, eye: [0, eyeH, 0], stars: { n: st.length, data: starData, lift: spec.sky.stars ? spec.sky.stars.lift ?? 2 : 2 }, counts: is2d ? { prims: l2.circles.length / 4, clouds: l2.clouds.length, stars: st.length } : { prims: lay.primCount, clouds: lay.clouds.length, stars: st.length },
    prims: is2d ? l2.circles : lay.prims, clouds: is2d ? cl2 : cl, flatSea: flat ? 1 : 0,
    is2d,
    c2d: is2d ? { litReach: c.litReach, midReach: c.midReach } : null,
    rim: flat && spec.ground.rim ? spec.ground.rim : null,
    vor: flat && spec.ground.voronoi ? spec.ground.voronoi : null,
    marks: marks2d(flat ? spec.ground.glints : gm && is2d ? gm.tufts2d : null), tile: patternCodes(g.pattern), trail: c.contrail ? trailParticles(c.contrail) : null,
    f: {                                                         // 一个数的 uniform
      uSeaShadowLen: c.light.seaShadowLength ?? 200, uShadow: c.light.shadow ?? 0, uTrans: c.light.translucency ?? 0, uTransLen: (c.light.transLength ?? 3) * (c.cloudBase ?? 1000), uRim: c.light.rim ?? 0, uHT: lay.HT, uLightMode: c.light.mode === "directional" ? 1 : 0, uLitCut: c.litCut, uMidCut: c.midCut, uHeightRamp: c.heightRamp,
      uHaze: c.hazeDistance * lay.metersPerBase, uBaseThin: c.baseThin ?? 0.12, uBaseThick: c.baseThick ?? 0.45,
      uLineBelow: spec.sky.line ? spec.sky.line.below : -1, uHorBand: g.horizon.band, uSpBand: g.sparkle.band, uSpCut: g.sparkle.cut,
      uTexel: g.tileSize / 16, uMipTarget: g.mip.target, uMipPower: g.mip.power, uMipStep: g.mip.step, uMipAxis: g.mip.axis === "min" ? 0 : 1,
      uBump: g.bump ?? 0, uRough: g.roughness ?? 0, uReflGain: (g.reflect || {}).gain ?? 4, uReflSteps: (g.reflect || {}).steps ?? 5, uReflDist: (g.reflect || {}).distortion ?? 1, uReflShuffle: (g.reflect || {}).shuffle ?? 0, uReflWarp: (g.reflect || {}).warp ?? 4, uSpecDist: (g.specular || {}).distortion ?? 2, uFresPow: (g.reflect || {}).fresnelPower ?? 5, uSpecPow: (g.specular || {}).power ?? 32, uSpecStr: (g.specular || {}).strength ?? 3, uSpecCut: (g.specular || {}).cut ?? 0.5, uSwellAmp: (g.swell || {}).amp ?? 0, uSwellLen: (g.swell || {}).length ?? 40, uSwellDir: ((g.swell || {}).dirDeg ?? 30) * Math.PI / 180, uDarkFactor: g.ink.darkFactor, uWeakMix: g.ink.weakMix, uEyeH: eyeH,
      uHaloS: spec.glow ? spec.glow.halo.strength : 0, uHaloW: spec.glow ? spec.glow.halo.width : 1, uCoreW: spec.glow ? spec.glow.core.width : 1e-6, uCoreSharp: spec.glow ? spec.glow.core.sharpness : 1, uCoreOn: spec.glow ? 1 : 0,
    },
    v: {                                                         // 颜色、向量
      uSunW: [Math.cos(se) * Math.cos(sa), Math.sin(se), Math.cos(se) * Math.sin(sa)],
      uSkyRest: hex(sg ? sg.to : spec.sky.rest), uLineCol: hex(spec.sky.line ? spec.sky.line.color : "#000000"), uHorCol: hex(g.horizon.color), uGndRest: hex(g.rest), uSpCol: hex(g.sparkle.color),
      uDeepCol: hex(g.deep ?? g.rest), uInkLight: hex(g.ink.light), uInkWhite: hex(g.ink.white),
      uHaloC: hex(spec.glow ? spec.glow.halo.color : "#000000"), uCoreC: hex(spec.glow ? spec.glow.core.color : "#000000"),
    },
    sky: sg ? { above: [], col: [] } : { above: spec.sky.bands.map((b) => b.above), col: spec.sky.bands.map((b) => hex(b.color)) },
    grad: { sky: sg ? [hex(sg.from), hex(sg.to), sg.span, sg.gamma] : null, gnd: gg ? [hex(gg.near), hex(gg.far), gg.span, gg.gamma] : null },
    gnd: { below: g.bands.map((b) => b.below), col: g.bands.map((b) => hex(b.color)) },
    spFreq: g.sparkle.freq, cloudCol: [0, 1, 2, 3].map((m) => hex(c.colors[m] ?? c.colors[2])),
  };
}

const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 uSize; uniform vec3 uEye; uniform float uEyeH;
uniform sampler2D uStarTex; uniform int uStarN, uStarLift;
uniform int uSkyN; uniform float uSkyAbove[8]; uniform vec3 uSkyCol[8]; uniform vec3 uSkyRest; uniform float uLineBelow; uniform vec3 uLineCol;
uniform float uHorBand; uniform vec3 uHorCol; uniform int uGndN; uniform float uGndBelow[8]; uniform vec3 uGndCol[8]; uniform vec3 uGndRest;
uniform float uSpBand; uniform vec2 uSpFreq; uniform float uSpCut; uniform vec3 uSpCol;
uniform highp usampler2D uTile, uTileHi; uniform int uTileN, uHiN; uniform float uUp; uniform float uTexel, uMipTarget, uMipPower, uMipStep; uniform int uMipAxis;
uniform vec3 uInkLight, uInkWhite; uniform float uDarkFactor, uWeakMix;
uniform int uSkyGrad, uGndGrad; uniform vec3 uSkyG0, uSkyG1, uGndG0, uGndG1; uniform vec2 uSkyGP, uGndGP;   // 渐变：两端颜色、(span, gamma)
uniform int uVorOn, uVorL1; uniform float uVorFrom, uVorTo, uVorRef, uVorC1, uVorC2, uVorPx; uniform vec3 uVorCol1;   // 2D 海面的 Voronoi 光纹（海岛）
uniform int uRimOn; uniform float uRimTop, uRimJ1, uRimJ2, uRimF1, uRimF2; uniform vec3 uRimCol;
uniform int uCloud2D, uFlatSea, uMkOn, uMkKind, uMkLighter; uniform float uMkPx, uMkW, uMkH, uMkFrom, uMkTo, uMkChance, uMkLen, uMkFl; uniform vec3 uMkCol, uMkFlCol, uMkFlCen; uniform float uLitReach, uMidReach;
uniform sampler2D uPrims, uClouds; uniform int uCloudN; uniform float uHT; uniform int uLightMode; uniform vec3 uSunW;
uniform int uFresnel, uReflMode; uniform int uSpecOn; uniform float uReflWarp, uReflShuffle, uReflDist, uSpecDist, uFresPow, uSpecPow, uSpecStr, uSpecCut;
uniform float uBump, uRough, uReflGain, uReflSteps, uSwellAmp, uSwellLen, uSwellDir; uniform vec3 uDeepCol;
uniform int uMeadow; uniform float uMSeaW, uMSeaJ, uMSeaJF, uMFarBand, uMSpFx, uMSpFy, uMSpCut, uMShoreW, uMShoreJ, uMShoreJF, uMTuftScale, uMTuftChance, uMTuftFar;
uniform vec3 uMSeaCol, uMFarCol, uMSpCol, uMShoreCol, uMGrassCol, uMTuftCol;
uniform float uSeaShadowLen; uniform int uDebugShadow;
uniform sampler2D uShadowTex; uniform float uShadowExt, uShadowN, uShadowCut; uniform int uShadowOn;
uniform float uShadow, uTrans, uTransLen, uRim, uLitCut, uMidCut, uHeightRamp, uHaze, uBaseThin, uBaseThick; uniform vec3 uCloudCol[4];
uniform int uTrail; uniform vec3 uKn, uKu, uKv; uniform float uK0, uK1, uSP; uniform int uIMin, uIMax; uniform sampler2D uTrailTex;
uniform float uHaloS, uHaloW, uCoreW, uCoreSharp, uCoreOn; uniform vec3 uHaloC, uCoreC;
out vec4 oColor;
const float PI = 3.14159265;
uint hu(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
float h2i(vec2 p) { ivec2 q = ivec2(floor(p)); return float(hu(uint(q.x) * 0x9e3779b1u ^ hu(uint(q.y) + 0x632be5abu))) / 4294967296.0; }
#ifndef MODE_2D
// 世界平面上一点 xz（米）在阴影图里的那一格；图外 = 没有影子
vec4 shadowAt(vec2 xz) {
  vec2 uv = (xz + uShadowExt) / (2.0 * uShadowExt);
  if (uShadowOn == 0 || any(lessThan(uv, vec2(0.0))) || any(greaterThanEqual(uv, vec2(1.0)))) return vec4(0.0);
  return texelFetch(uShadowTex, ivec2(uv * uShadowN), 0);
}
#endif
vec4 fetch(sampler2D s, int idx) { return texelFetch(s, ivec2(idx % ${TEX_W}, idx / ${TEX_W}), 0); }

#ifndef MODE_2D
// ── 云：一朵云一套坐标；视线换进这套坐标后和每个球求交（照 v0.1.1 的 solidG）
struct Hit { bool hit; float t; vec3 n; vec3 P; bool base; vec3 g; vec3 axis; };
vec3 guideN(vec3 P, vec3 gA, vec3 gB) { vec3 ab = gB - gA; float t = dot(ab, ab) > 1e-6 ? clamp(dot(P - gA, ab) / dot(ab, ab), 0.0, 1.0) : 0.0; return normalize(P - (gA + ab * t) + 1e-5); }
void prim(inout Hit h, vec3 O, vec3 dl, int i) {
  if (fetch(uPrims, i * 4 + 3).w > 1.5) return;                       // 只给光线估算的父亲球，不画
  vec4 a = fetch(uPrims, i * 4), b = fetch(uPrims, i * 4 + 1);
  vec3 C = a.xyz, rad = b.xyz; float e0 = a.w, top = b.w;
  // 数值稳定的求交（user「这些也碎」：小椭球离得远时 B² − A·C 是两个大数相减，32 位浮点吃掉了差，靠边的像素时中时不中 = 椒盐）：
  // 先找视线上离中心最近的那一点 tc，再从那一点往两边量
  vec3 o = (O - C) / rad, v = dl / rad;
  float A = dot(v, v), tc = -dot(o, v) / A;
  vec3 hp = o + v * tc; float q = 1.0 - dot(hp, hp);
  if (q < 0.0) return;
  float sq = sqrt(q / A), t0 = tc - sq, t1 = tc + sq;
  if (t1 < 0.0 || t0 > h.t) return;
  vec3 P = O + dl * t0; vec3 n = normalize((P - C) / (rad * rad)); bool onBase = false; vec3 g = n; vec3 axis = C;
  if (P.y < e0) {                                                     // 从下面先碰到平底：法线按上下压扁到 0.35 的同心椭球、整体朝下
    if (dl.y <= 0.0) return;
    float tp = (e0 - O.y) / dl.y;
    if (tp > t1 || tp < t0) return;
    t0 = tp; P = O + dl * tp; onBase = true;
    vec3 s3 = rad * vec3(1.0, 0.35, 1.0);
    n = normalize(normalize((P - C) / (s3 * s3)) + vec3(0.0, -0.6, 0.0));
  } else {
    vec4 c = fetch(uPrims, i * 4 + 2); vec3 gB = fetch(uPrims, i * 4 + 3).xyz;
    if (c.xyz != C || gB != C) { g = guideN(P, c.xyz, gB); vec3 ab = gB - c.xyz; float ta = dot(ab, ab) > 1e-6 ? clamp(dot(P - c.xyz, ab) / dot(ab, ab), 0.0, 1.0) : 0.0; axis = c.xyz + ab * ta; }              // 整根树枝 / 整片底座的法线（沿着轴连续）：逆光的银边用它，只落在外轮廓上
    if (c.w > 0.0) n = normalize(mix(n, g, c.w));
  }
  if (P.y > top || t0 < 0.0) return;
  if (t0 < h.t) { h.hit = true; h.t = t0; h.n = n; h.P = P; h.base = onBase; h.g = g; h.axis = axis; }
}
// 从 P 往 dir 走，还要穿过这朵云多厚（米）：父亲那一级的球（标记 0、2）里，dir 方向上最远的出口。
// 云底厚度（dir = 正上方）和自阴影 / 背光透光（dir = 太阳）是同一个量（user「看看和云底是不是一个算法」）
float depthAlong(vec3 P, vec3 dir, int s, int n) {
  float far = 0.0;
  for (int i = s; i < s + n; i++) {
    if (fetch(uPrims, i * 4 + 3).w > 0.5 && fetch(uPrims, i * 4 + 3).w < 1.5) continue;   // 子球不查
    vec4 a = fetch(uPrims, i * 4), b = fetch(uPrims, i * 4 + 1);
    vec3 o = (P - a.xyz) / b.xyz, v = dir / b.xyz;
    float A = dot(v, v), B = dot(o, v), C = dot(o, o) - 1.0, disc = B * B - A * C;
    if (disc < 0.0) continue;
    float t1 = (-B + sqrt(disc)) / A;
    if (t1 <= 0.0) continue;
    if (dir.y > 1e-4) t1 = min(t1, max(0.0, (b.w - P.y) / dir.y));      // 顶以上不算
    far = max(far, t1);
  }
  return far;
}
struct Look { bool hit; float t; vec3 n; float D; float hgt; float thick; vec3 L; vec3 dl; vec3 g; float sun; bool shaded; };
Look cloudsHit(vec3 eye, vec3 d) {
  Look best; best.hit = false; best.t = 1e30; best.thick = -1.0;
  vec3 Lp = normalize(vec3(-0.45, 0.65, 0.6));                         // 伪方向：每朵云的左上偏前
  for (int j = 0; j < uCloudN; j++) {
    vec4 c0 = fetch(uClouds, j * 4), c1 = fetch(uClouds, j * 4 + 1), c2 = fetch(uClouds, j * 4 + 2), c3 = fetch(uClouds, j * 4 + 3);
    vec3 rel = eye - c0.xyz; vec3 R = vec3(c1.x, 0.0, c1.y), T = vec3(-c1.y, 0.0, c1.x);   // 右、朝着原点那边的看的人
    vec3 O = vec3(dot(rel, R), rel.y, dot(rel, T)), dl = vec3(dot(d, R), d.y, dot(d, T));
    vec3 oc = O - c2.xyz; float bb = dot(oc, dl), cc = dot(oc, oc) - c2.w * c2.w, disc = bb * bb - cc;   // 包围球
    if (disc < 0.0) continue;
    float tn = -bb - sqrt(disc);
    if (tn > best.t || -bb + sqrt(disc) < 0.0) continue;
    Hit h; h.hit = false; h.t = best.t;
    int s = int(c3.x), n = int(c3.y);
    for (int i = s; i < s + n; i++) prim(h, O, dl, i);
    if (!h.hit) continue;
    float e0 = c1.z;
    best.hit = true; best.t = h.t; best.n = h.n; best.D = c0.w; best.hgt = clamp((h.P.y - e0) / (uHT - e0), 0.0, 1.0); best.thick = -1.0;
    best.L = uLightMode == 1 ? vec3(dot(uSunW, R), uSunW.y, dot(uSunW, T)) : Lp; best.dl = dl; best.g = h.g;
    if (h.base) best.thick = depthAlong(h.P + vec3(0.0, 1.0, 0.0), vec3(0.0, 1.0, 0.0), s, n) / (uHT - e0);   // 云底 = 影子：正上方有多厚
    best.shaded = false;
    if (h.base) {                                                       // 别的云投到这片云底上的影子（阴影图的云底那一层；自己挡自己的不算）
      vec4 sw = shadowAt((c0.xyz + R * h.P.x + T * h.P.z).xz);
      float other = int(sw.z + 0.5) == j + 1 ? sw.y - sw.w : sw.y;
      best.shaded = exp(-other / uTransLen) < uShadowCut;
    }
    // 往太阳那边量厚度的起点 = 这个球所在那一节树枝的轴上离它最近的点（没有引导 = 球心）：同一节树枝上连续变化，
    // 不在相邻像素之间跳（user「这里还是碎，方位0，反而0.3.9没那么碎」：以前从表面那一点出发，相邻像素打中不同的小球，厚度来回跳）
    best.sun = uShadow > 0.0 || uTrans > 0.0 ? depthAlong(h.axis, best.L, s, n) : 0.0;                // 往太阳那边还要穿过多厚
  }
  return best;
}
vec3 cloudShade(Look h) {
  float ndl = dot(h.n, h.L) + uHeightRamp * h.hgt;
  // 自阴影和背光透光（user「暗部不看occlusion而是看厚度」「不要直接变暗，而是同样的先动color ramp根据厚度」「越高越薄的云比如那个舌头，底也应该亮一点」）：
  // 透过来的光 T = exp(−往太阳那边的厚度 / 透光长度)；照不到的（1 − T）把明暗阶梯往暗推；背着太阳的那一面按 T 加回一点（薄的地方透亮）
  // 朝着太阳的面：被挡住多少就往暗推多少（本该亮、被云挡了 = 自阴影）；背着太阳的面：不再扣，按透过来的光加亮（第一版两边都扣，砧底扣了两遍、亮不起来）
  float Tsun = exp(-h.sun / uTransLen), nl = dot(h.n, h.L);
  ndl += nl > 0.0 ? -uShadow * (1.0 - Tsun) : uTrans * Tsun * (-nl);
  // 逆光的银边（真实光照才有）：视线越对着太阳、交点越在整根树枝 / 整片底座的外轮廓上（轴的法线和视线快要垂直），越亮。
  // 用轴的法线不用球的法线：球和球之间的边不算轮廓（第一版用球的法线，塔身上一圈圈圆环）
  if (uLightMode == 1) { float back = max(0.0, dot(h.dl, h.L)), edge = 1.0 - clamp(dot(h.g, -h.dl), 0.0, 1.0); ndl += uRim * back * edge * edge; }
  int tone = ndl > uLitCut ? 2 : ndl > uMidCut ? 1 : 0;
  if (h.D > uHaze && tone == 0) tone = 1;                              // 空气透视：远的云暗部提亮
  if (uDebugShadow == 1 && h.shaded) return vec3(1.0, 0.0, 1.0);        // 调试：云底被别的云挡住 = 洋红
  if (h.thick >= 0.0) { tone = h.thick < uBaseThin ? 1 : h.thick < uBaseThick ? 0 : 3; if (h.shaded) tone = tone == 1 ? 0 : 3; }   // 被别的云挡住：往暗走一档
  return uCloudCol[tone == 2 ? 0 : tone == 1 ? 1 : tone == 0 ? 2 : 3];
}
int cloudTone(Look h) {
  float ndl = dot(h.n, h.L) + uHeightRamp * h.hgt;
  // 自阴影和背光透光（user「暗部不看occlusion而是看厚度」「不要直接变暗，而是同样的先动color ramp根据厚度」「越高越薄的云比如那个舌头，底也应该亮一点」）：
  // 透过来的光 T = exp(−往太阳那边的厚度 / 透光长度)；照不到的（1 − T）把明暗阶梯往暗推；背着太阳的那一面按 T 加回一点（薄的地方透亮）
  // 朝着太阳的面：被挡住多少就往暗推多少（本该亮、被云挡了 = 自阴影）；背着太阳的面：不再扣，按透过来的光加亮（第一版两边都扣，砧底扣了两遍、亮不起来）
  float Tsun = exp(-h.sun / uTransLen), nl = dot(h.n, h.L);
  ndl += nl > 0.0 ? -uShadow * (1.0 - Tsun) : uTrans * Tsun * (-nl);
  // 逆光的银边（真实光照才有）：视线越对着太阳、交点越在整根树枝 / 整片底座的外轮廓上（轴的法线和视线快要垂直），越亮。
  // 用轴的法线不用球的法线：球和球之间的边不算轮廓（第一版用球的法线，塔身上一圈圈圆环）
  if (uLightMode == 1) { float back = max(0.0, dot(h.dl, h.L)), edge = 1.0 - clamp(dot(h.g, -h.dl), 0.0, 1.0); ndl += uRim * back * edge * edge; }
  int tone = ndl > uLitCut ? 2 : ndl > uMidCut ? 1 : 0;
  if (h.D > uHaze && tone == 0) tone = 1;                              // 空气透视：远的云暗部提亮
  if (h.thick >= 0.0) { tone = h.thick < uBaseThin ? 1 : h.thick < uBaseThick ? 0 : 3; if (h.shaded) tone = tone == 1 ? 0 : 3; }   // 被别的云挡住：往暗走一档
  return tone;
}

#endif
// ── 航迹云：粒子先合成、再映射到色板（背景、暗面、中间色）
vec3 trail(vec3 d, vec3 c) {
  if (uTrail == 0) return c;
  float kphi = atan(dot(d, uKv), dot(d, uKu)), ks = asin(clamp(dot(d, uKn), -1.0, 1.0));
  if (kphi < uK0 - 0.05 || kphi > uK1 + 0.01) return c;
  float A = 0.0; int ci = int(floor(kphi / uSP));
  for (int j = -7; j <= 7; j++) { int i = ci + j; if (i < uIMin || i > uIMax) continue;
    for (int em = 0; em < 2; em++) { vec4 p = fetch(uTrailTex, (i - uIMin) * 2 + em);
      if (p.w <= 0.0) continue;
      float q = length(vec2(kphi - p.x, ks - p.y)) / p.z;
      if (q < 1.0) A = A + p.w * (1.0 - q * q) * (1.0 - A);
    } }
  if (A <= 0.0) return c;
  vec3 comp = mix(c, vec3(1.0), A), pal[3] = vec3[3](c, uCloudCol[2], uCloudCol[1]), bc = c; float bd = 1e9;
  for (int m = 0; m < 3; m++) { vec3 e3 = comp - pal[m]; float dd = dot(e3, e3); if (dd < bd) { bd = dd; bc = pal[m]; } }
  return bc;
}

vec3 sky(float e) {
  if (uSkyGrad == 1) return mix(uSkyG0, uSkyG1, pow(smoothstep(0.0, uSkyGP.x, e), uSkyGP.y));
  vec3 c = uSkyRest;
  for (int i = uSkyN - 1; i >= 0; i--) if (e > uSkyAbove[i]) c = uSkyCol[i];
  if (e < uLineBelow) c = uLineCol;
  return c;
}
// 星（愿望单第 19 件）：星表和天亮度的压制在 stars.js 里算好，这里只画留下来的几颗（uStarTex：方向 xyz、比极限亮多少等）。
// 一颗 = 全景图上的一行、横着 round(1 / sin θ) 格（越靠头顶全景图横向越密，这样在屏幕上还是一个像素；user「星星为什么会有双和三像素的」）。
// 颜色 = 往下（更亮）数 uStarLift 档的天色，不出色板（user「比第二深要亮一点，这样第二深也能看见」）。按星等算亮度等夜空再说。
// 注意：这是照烘全景的像素对的；以后直接按视角画（飞起来）要换成按屏幕像素对。
vec2 gPix;                                                             // 这一格在全景图上的像素（main 里填）
vec3 stars(vec3 d, float e, vec3 c) {
  for (int i = 0; i < uStarN; i++) {
    vec4 st = fetch(uStarTex, i);
    float th = acos(clamp(st.y, -1.0, 1.0)), ph = atan(st.x, -st.z);
    float sx = floor((ph / 6.2831853 + 0.5) * uSize.x), sy = floor(th / 3.14159265 * uSize.y);
    if (floor(gPix.y) != sy) continue;
    float k = max(1.0, floor(1.0 / max(sin(th), 1e-3) + 0.5)), dx = mod(floor(gPix.x) - sx + floor((k - 1.0) * 0.5) + uSize.x, uSize.x);
    if (dx >= k) continue;
    int band = uSkyN;
    for (int j = uSkyN - 1; j >= 0; j--) if (e > uSkyAbove[j]) band = j;
    int t = band + uStarLift;
    return t < uSkyN ? uSkyCol[t] : uSkyRest;
  }
  return c;
}
#ifndef MODE_2D
// ── 海面 = mode 7：视线和平面 y = 0 求交，查图块；远处按一个像素在海面上盖多大换放大过的那一档（最近邻，不越狱色板）
// 月牙的平滑高度（图块的一格 = 1；和 world.js 里 crescent 花纹同一个公式）：亮月牙 = 浪尖，按离带子中线的距离高斯鼓起；深月牙 = 浪谷，往下凹 0.6
uniform int uSmoothBump; uniform float uCA, uCc0, uCt0, uCt1, uCphi, uCp, uCa0; uniform vec2 uCdark;
float crestH(vec2 u) {
  float hs = 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 uu = mod(k == 0 ? u : u - uCdark, 16.0); float best = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 X = uu + vec2(float(i), float(j)) * 16.0; float a = (X.x + X.y) * 0.5, b = (X.x - X.y) * 0.5, th = 6.2831853 * (a - uCa0) / 16.0;
      float bL = uCA * cos(th) + uCc0, t = uCt0 + uCt1 * pow((1.0 - cos(th - uCphi)) * 0.5, uCp);
      float m = (b - (bL + t * 0.5)) / max(t * 0.5, 0.35); best = max(best, exp(-m * m));
    }
    hs += k == 0 ? best : -0.6 * best;
  }
  return hs;
}
uint codeHi(ivec2 q) { return texelFetch(uTileHi, ivec2(((q.x % uHiN) + uHiN) % uHiN, ((q.y % uHiN) + uHiN) % uHiN), 0).r; }
float bumpH(uint w) { return w == 1u || w == 2u ? 1.0 : w == 3u ? -1.0 : 0.0; }   // 亮的月牙 = 浪尖、深的 = 浪谷
vec3 Look2Color(Look h);
vec3 rampCol(int i) {                                                  // 海的色阶，见 sea()
  if (i <= 0) return uGndRest * uDarkFactor;
  if (i == 1) return uGndRest;
  if (i <= uGndN + 1) return uGndCol[uGndN + 1 - i];
  return i == uGndN + 2 ? uHorCol : uSpCol;
}
vec3 sea(vec3 eye, vec3 d, float az, float e, vec2 gAll, vec2 fwG) {
  float b = -e;
  if (b < uHorBand) return uHorCol;
  int ib = uGndN;
  for (int i = uGndN - 1; i >= 0; i--) if (b < uGndBelow[i]) ib = i;
  float fp0 = (uMipAxis == 0 ? min(fwG.x, fwG.y) : max(fwG.x, fwG.y)) / uTexel;
  int reflLift = 0; bool specHit = false;
  bool nearHi = uUp > 1.0 && fp0 <= uMipTarget && fp0 * uUp <= uMipTarget;
  if (uFresnel == 1 && b >= uSpBand) {
    // 海的颜色算出来（user「fresnel的公式显然你比我更清楚」「可以直接从海面上的那一点沿反射方向对云求交」）：
    // 深水色和反射看到的（3D 的云，没打中 = 那个方向的天）按 Fresnel（Schlick，水 F0 = 0.02）混合，再映射到海原有的几档里最近的一档（守色板）。
    // 越贴着海面 F 越接近 1、反射的是地平线附近很亮的天 = 远处自动发白；脚下 F ≈ 2% = 深水色。近处用月牙花纹当高度歪一下法线（凹凸）
    // 法线：每一档都按那一档的图块求斜率（第一版只在近处做，远处是平的 = 镜子；user「你的反射不行，太光滑了」），
    // 再按波纹格子随机歪一点（粗糙度）：倒影被打碎、往竖直方向拉长
    float sc0 = uTexel * pow(uMipStep, max(0.0, ceil(log(pow(max(fp0 / uMipTarget, 1.0), uMipPower)) / log(uMipStep))));
    bool hi = nearHi; float cellM = hi ? uTexel / uUp : sc0;
    ivec2 q = ivec2(floor(gAll / cellM));
    float hx, hz;
    if (hi) { hx = bumpH(codeHi(q + ivec2(1, 0))) - bumpH(codeHi(q - ivec2(1, 0))); hz = bumpH(codeHi(q + ivec2(0, 1))) - bumpH(codeHi(q - ivec2(0, 1))); }
    else {
      #define CODE(qq) texelFetch(uTile, ivec2((((qq).x % uTileN) + uTileN) % uTileN, (((qq).y % uTileN) + uTileN) % uTileN), 0).r
      hx = bumpH(CODE(q + ivec2(1, 0))) - bumpH(CODE(q - ivec2(1, 0))); hz = bumpH(CODE(q + ivec2(0, 1))) - bumpH(CODE(q - ivec2(0, 1)));
    }
    if (uSmoothBump == 1) {                                             // 平滑的月牙高度场（user「还是老老实实算一个比较平滑的月牙函数然后用fresnel」）：斜率按这一档的尺度换算
      vec2 u = gAll / sc0, ex = vec2(0.25, 0.0), ez = vec2(0.0, 0.25);
      hx = (crestH(u + ex) - crestH(u - ex)) * 2.0 * uBump; hz = (crestH(u + ez) - crestH(u - ez)) * 2.0 * uBump;
    }
    // 长涌浪（可选）：几道长波长的正弦，倒影在中距离也断成横条；一个像素盖住的海面比波长宽时按比例淡掉（横向不出比像素细的碎点）
    // （user「fresnel是横向不碎纵向碎」「重新想一下法线贴图怎么生成」）
    if (uSwellAmp > 0.0) {
      float foot = max(fwG.x, fwG.y);
      for (int k = 0; k < 3; k++) {
        float ang = uSwellDir + float(k) * 1.1, lam = uSwellLen * (1.0 - 0.25 * float(k));
        vec2 kv = vec2(cos(ang), sin(ang)) * 6.2831853 / lam;
        float fade = 1.0 - smoothstep(0.15, 0.5, foot / lam);
        float dh = uSwellAmp * fade * cos(dot(gAll, kv) + float(k) * 2.3);
        hx += dh * kv.x * lam; hz += dh * kv.y * lam;               // 斜率（按波长归一，和月牙的斜率同一个量级）
      }
    }
    ivec2 cellR = ivec2(floor(gAll / (uTexel * 4.0)));                // 粗糙度：每 4 格一个随机的歪
    vec2 jit = vec2(h2i(vec2(cellR)) - 0.5, h2i(vec2(cellR) + 17.0) - 0.5) * uRough;
    vec3 nrm = normalize(vec3(-hx * uBump + jit.x, 1.0, -hz * uBump + jit.y));
    // 底色照原来的色带（按俯角，已经画进了「越远越反射天」）；反射只做加亮（user「菲涅尔效应和你手打的海的颜色算重了，菲涅尔效应可以查色表而不是真的颜色吗」
    //「一个是看多大概率拿上面的颜色，或者上面的颜色和海插值的颜色，两档」）：
    // 反射看到的查「有多白」（受光 1、中间 0.75、暗面 0.45、最深 0.3；天 = 0，天已经算在色带里）× Fresnel × 增益 = 强度；
    // 分档：过 t1 上一档、过 t2 上两档；抖动：强度 × 2 当概率，4×4 Bayer 决定拿不拿上一 / 两档
    // 照 user 的 MobileWaterToon（user「实在不行就去考古那我做的那个vr chat的渲染包」）：反射和高光各用一份法线——
    // 反射几乎是平的（只混 reflDistortion，倒影横向连得住、只轻轻晃）；高光混得很重（specDistortion，专门出碎光）。
    // Fresnel = (1 − n·v)^fresnelPower（那边是 10，比 Schlick 陡：近处几乎不反射）。
    vec3 up = vec3(0.0, 1.0, 0.0);
    vec3 nR = normalize(mix(up, nrm, uReflDist)), nS = normalize(mix(up, nrm, uSpecDist));
    vec3 r = reflect(d, nR); r.y = abs(r.y);
    // 竖直方向洗牌（user「反正目的就是横向连贯，但是打碎的不是很能看出来，但是能看出大概的区域」「能看出体积，但是轮廓被shuffle了」「你现在这个还是能看出很强的镜像形状的」）：
    // 每一条波纹按月牙的高度（横向连贯）给反射光线的仰角加一个偏移，相邻的波纹采到倒影里高低不同的地方 = 轮廓打乱、亮的那一片还在
    if (uReflShuffle > 0.0) {
      float hh = uSmoothBump == 1 ? crestH(gAll / sc0) : bumpH(hi ? codeHi(q) : CODE(q));
      float el = asin(clamp(r.y, 0.0, 1.0)) + uReflShuffle * (hh * 2.0 - 0.5);
      el = clamp(el, 0.002, 1.5); float hl = length(r.xz);
      r = vec3(r.x / max(hl, 1e-5) * cos(el), sin(el), r.z / max(hl, 1e-5) * cos(el));
    }
    float F = pow(1.0 - clamp(dot(-d, nR), 0.0, 1.0), uFresPow);
    float Fs = pow(1.0 - clamp(dot(-d, nS), 0.0, 1.0), uFresPow);
    specHit = uSpecOn == 1 && uLightMode == 1 && pow(max(dot(nS, normalize(uSunW - d)), 0.0), uSpecPow) * Fs * uSpecStr > uSpecCut;   // 太阳在水面上的碎光
    Look rh = cloudsHit(vec3(gAll.x, 0.5, gAll.y), r);
    float white = 0.0;
    if (rh.hit) { int tn = cloudTone(rh); white = tn == 2 ? 1.0 : tn == 1 ? 0.75 : tn == 0 ? 0.45 : 0.3; }
    float S = white * min(1.0, F * uReflGain);
    // 反射 = 在海的色阶上往亮挪几格（user「看一下反射里面到底会加多少颜色，能不能统一整理一下，而且在不同光照下也不太bug」）：
    // 格数 = 强度 × reflSteps（分档 = 四舍五入；抖动 = 小数部分按 4×4 Bayer 当概率）；挪到顶 = 闪光色
    float v = S * uReflSteps;
    if (uReflMode == 2) {
      // 推歪色带的等高线（user「像素的时候，光不应该是加算，而是扭曲色块的等高线」「如果我画的话我就会在云对应的地方左右瞎涂」）：
      // 强度越大，这个像素就当成离地平线越近（俯角缩小），用那里的色带——亮云底下，较亮的那几档往下鼓；
      // 鼓多少再乘一个按波纹高度（横向连贯）起伏的系数，边界成一条条横着涂开的
      float wob = 0.6 + 0.8 * (uSmoothBump == 1 ? crestH(gAll / sc0) : 0.5);
      float bEff = b / (1.0 + uReflWarp * S * wob);
      ib = uGndN;
      for (int i = uGndN - 1; i >= 0; i--) if (bEff < uGndBelow[i]) ib = i;
      if (bEff < uHorBand) ib = -1;
    } else if (uReflMode == 0) reflLift = int(floor(v + 0.5));
    else { ivec2 bp = ivec2(gPix) & 3; const float BAYER[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
      reflLift = int(floor(v)) + (fract(v) > (BAYER[bp.y * 4 + bp.x] + 0.5) / 16.0 ? 1 : 0); }
  }

  // 海的色阶（从暗到亮）：0 = 最深 × 深的系数、1 = 最深、2.. = 各档海色（近 → 远）、uGndN + 2 = 地平线色、uGndN + 3 = 闪光色。
  // 底色、阴影、反射都只是在这条色阶上挪位置
  int rTop = uGndN + 3;
  int ri = ib < 0 ? uGndN + 2 : ib >= uGndN ? 1 : uGndN + 1 - ib;
  vec3 c = rampCol(ri);
  // 云的影子落在海上：往深走一个色阶（user「然后海面是往下走一个色阶」）；最深那一档再深 = 乘深的系数
  vec3 lit = c;
  // 阴影：往暗一格。海面用自己的透光长度（seaShadowLength，默认 200 m：真的积云几百米就不透光了；云自己的自阴影那 5 km 是为了好看调宽的）
  // （user「云影是现实中的这个场景也看不出来吗？」：近处的小积云的影子现实里看得到）
  bool seaShaded = exp(-shadowAt(gAll).x / uSeaShadowLen) < uShadowCut;   // 地平线下那条窄带里也算（远处的云影 = 地平线下一条暗带）
  if (seaShaded) { ri = max(ri - 1, 0); c = rampCol(ri); }
  if (uDebugShadow == 1 && seaShaded) return vec3(1.0, 0.0, 0.0);       // 调试：海面在云影里 = 红（user「云影你能不能给我推图红色标出来区域」）
  if (reflLift > 0) { ri = min(ri + reflLift, rTop); c = rampCol(ri); }          // 反射：往亮几格
  if (specHit) { ri = rTop; c = rampCol(ri); reflLift = max(reflLift, 1); }      // 太阳的碎光 = 色阶的顶
  bool reflBright = reflLift > 0 && ri >= uGndN + 1;                     // 反射已经比波纹亮：不盖波纹
  if (b < uSpBand) { if (!seaShaded && uSpecOn == 0 && h2i(vec2(az * uSpFreq.x, b * uSpFreq.y)) > uSpCut) c = uSpCol; return c; }   // 开了太阳的碎光，就不再随机撒闪光
  float fp = (uMipAxis == 0 ? min(fwG.x, fwG.y) : max(fwG.x, fwG.y)) / uTexel;
  float grow = pow(max(fp / uMipTarget, 1.0), uMipPower);
  float level = grow <= 1.0 ? 0.0 : ceil(log(grow) / log(uMipStep));
  uint w;
  if (uUp > 1.0 && level == 0.0 && fp * uUp <= uMipTarget) {           // 近处：细图块（愿望单第 25 件）
    ivec2 q = ivec2(floor(gAll / (uTexel / uUp)));
    w = texelFetch(uTileHi, ivec2(((q.x % uHiN) + uHiN) % uHiN, ((q.y % uHiN) + uHiN) % uHiN), 0).r;
  } else {
    ivec2 q = ivec2(floor(gAll / (uTexel * pow(uMipStep, level))));
    w = texelFetch(uTile, ivec2(((q.x % uTileN) + uTileN) % uTileN, ((q.y % uTileN) + uTileN) % uTileN), 0).r;
  }
  if (c != lit && w == 1u) w = 0u;                                     // 影子里没有亮的波纹
  if (reflBright) w = 0u;
  if (w == 2u) c = uInkWhite; else if (w == 1u) c = uInkLight; else if (w == 3u) c = c * uDarkFactor; else if (w == 4u) c = mix(c, uInkLight, uWeakMix);
  return c;
}
vec3 Look2Color(Look h) { return cloudShade(h); }
#endif
float h1i(float x) { return float(hu(uint(int(floor(x))) * 0x9e3779b1u + 0x7f4a7c15u)) / 4294967296.0; }
// ── 2D 的云：方位角 × 仰角平面上的圆，没有透视。clouds2D = 带符号的距离（< 0 = 在云里，底是平的 e0）；
//    明暗照 classic：往光那边（左上）挪 litReach 已经出了云 = 亮、挪 midReach 出了云 = 中、都在里面 = 暗
float wrapA(float a, float b) { float d = a - b; return d - 6.2831853 * floor((d + 3.14159265) / 6.2831853); }
float clouds2D(vec2 p, out float own) {                                // own = 这一点归哪个圆（埋得最深的那个）的半径
  float d = 1e3, deep = 0.0; own = 0.0;
  for (int j = 0; j < uCloudN; j++) {
    vec4 c0 = fetch(uClouds, j * 4);
    if (abs(wrapA(p.x, c0.x)) > c0.z + 0.05) continue;
    vec4 c3 = fetch(uClouds, j * 4 + 3);
    float dc = 1e3; int s = int(c3.x), n = int(c3.y);
    for (int i = s; i < s + n; i++) { vec4 ci = fetch(uPrims, i); float sy = ci.w > 0.0 ? ci.w : 1.0;   // 压扁的圆 = 椭圆（距离照竖轴放大后的近似）
      float di = (length(vec2(wrapA(p.x, ci.x), (p.y - ci.y) / sy)) - ci.z) * min(sy, 1.0);
      dc = min(dc, di); if (-di > deep) { deep = -di; own = ci.z * min(sy, 1.0); } }
    dc = max(dc, c0.y - p.y);
    if (c0.w > 0.0) dc = max(dc, p.y - c0.w - 0.004);   // 对流层顶：塔削平
    d = min(d, dc);
  }
  return d;
}
// 明暗 = 父亲光追（user「用父亲光追的思路，我们也能解决云的亮部画多宽的问题」）：从这一点往光那边走，走多远 = 它归的那个圆的半径 × litReach / midReach，
// 走出整片云 = 亮 / 中，不然暗。所以大包的亮部宽、小包的窄，不是全天一个固定的宽度。
int cloud2DTone(vec2 p) {                                              // 2 亮、1 中、0 暗；不在云里 = −1
  float own, o2;
  if (clouds2D(p, own) >= 0.0) return -1;
  vec2 L = normalize(vec2(-0.6, 1.0));
  if (clouds2D(p + L * uLitReach * own, o2) > 0.0) return 2;
  if (clouds2D(p + L * uMidReach * own, o2) > 0.0) return 1;
  return 0;
}
// 2D 的记号：格子一排一排按仰角分，每排一圈整数个格（横着的格宽在屏幕上一样宽，接缝处不断）；格里一个记号，位置随机、以像素为单位画
vec4 marks2D(float az, float e, vec3 base, vec3 lighter) {             // 返回 (颜色, 画没画)；color = "lighter" 时记号用 lighter（比所在那一档淡一级）
  float b = -e;
  if (uMkOn == 0 || b < uMkFrom || b > uMkTo * (0.7 + 0.3 * h1i(az * 70.0) + 0.3 * h1i(az * 23.0 + 5.0))) return vec4(base, 0.0);   // 末端狗啃（只画地平线附近那一窄条；user「几个2d不用画很下面的小点点，就画视平线比较平的一块」）
  float row = floor(b / uMkH), eR = (row + 0.5) * uMkH;
  float n = max(1.0, floor(6.2831853 * cos(eR) / uMkW + 0.5));
  float u = (az + 3.14159265) / 6.2831853 * n, col = floor(u);
  vec2 cell = vec2(col, row);
  if (h2i(cell) > uMkChance) return vec4(base, 0.0);
  vec2 local = vec2(fract(u) * uMkW, b - row * uMkH) / uMkPx;           // 格里的像素坐标（往右、往下）
  vec2 gridN = vec2(uMkW, uMkH) / uMkPx;
  bool flower = h2i(cell + vec2(0.0, 15000.0)) < uMkFl;
  vec2 sz = flower ? vec2(3.0) : uMkKind == 1 ? vec2(5.0, 2.0) : vec2(uMkLen, 1.0);
  vec2 o = floor(vec2(h2i(cell + vec2(0.0, 5000.0)), h2i(cell + vec2(0.0, 10000.0))) * max(gridN - sz - 1.0, vec2(0.0)));
  vec2 q = floor(local - o);
  if (q.x < 0.0 || q.y < 0.0 || q.x >= sz.x || q.y >= sz.y) return vec4(base, 0.0);
  if (flower) { if (q == vec2(1.0)) return vec4(uMkFlCen, 1.0); if (q.x == 1.0 || q.y == 1.0) return vec4(uMkFlCol, 1.0); return vec4(base, 0.0); }
  if (uMkKind == 1) { bool on = q.y == 0.0 ? (q.x == 1.0 || q.x == 3.0) : (q.x == 0.0 || q.x == 2.0 || q.x == 4.0); return on ? vec4(uMkLighter == 1 ? lighter : uMkCol, 1.0) : vec4(base, 0.0); }   // ʌʌ
  return vec4(uMkLighter == 1 ? lighter : uMkCol, 1.0);
}
// Voronoi 的边：在「方位角 × 俯角」上铺格子（格宽 cell 弧度，一圈整数格、接缝不断），离最近两点的距离差 < 一个像素 = 边
// 透视压缩（user「voronoi的关键是透视压缩」）：纵坐标 = ln(俯角)，格子的高 ∝ 俯角（越靠地平线越扁），横着不变；俯角 uVorRef 处格子是方的。
bool vorEdge(vec2 p, float cell) {                                       // 两遍：先找最近的点，再量到每条中垂线的距离（到边的真距离）
  float nx = floor(6.2831853 / cell + 0.5);
  vec2 q = vec2((p.x + 3.14159265) / 6.2831853 * nx, log(p.y) * uVorRef / cell), iq = floor(q), mr = vec2(0.0), mg = vec2(0.0);
  float md = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j), c = iq + g, cw = vec2(mod(c.x, nx), c.y);
    vec2 r = g + vec2(h2i(cw), h2i(cw + vec2(0.0, 7000.0))) - fract(q);
    float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; }
  }
  md = 9.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(i, j), c = iq + g, cw = vec2(mod(c.x, nx), c.y);
    vec2 r = g + vec2(h2i(cw), h2i(cw + vec2(0.0, 7000.0))) - fract(q);
    if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return md * cell * min(1.0, p.y / uVorRef) < uVorPx * 0.5;            // 边宽 ≥ 一个屏幕像素（照压得最扁的那个方向量）
}
vec3 flatSea(float az, float e) {                                       // 纯色的海：地平线一道、几档色带、rest；地平线下一窄条闪光 + 往下撒碎光
  float b = -e;
  if (uGndGrad == 1) return mix(uGndG0, uGndG1, pow(smoothstep(0.0, uGndGP.x, b), uGndGP.y));   // 平滑渐变的地面（Y2K）
  if (b < uHorBand) return uHorCol;
  int ib = uGndN;
  for (int i = uGndN - 1; i >= 0; i--) if (b < uGndBelow[i]) ib = i;
  vec3 c = ib < uGndN ? uGndCol[ib] : uGndRest, up = ib == 0 ? uHorCol : uGndCol[ib - 1];   // up = 往地平线淡一级
  if (b < uSpBand && h2i(vec2(floor(az * uSpFreq.x), floor(e * uSpFreq.y))) > uSpCut) return uSpCol;
  float vj = h1i(az * 70.0) * 0.6 + h1i(az * 23.0 + 5.0) * 0.6;           // 狗啃（user「海岛的线的消失也有点突兀，这个也应该有狗啃」）：起止线沿方位角一小格一小格随机进退
  if (uVorOn == 1 && b > uVorFrom * (0.6 + vj) && b < uVorTo * (0.85 + 0.25 * vj)) {                                   // 两层光纹：大格的亮、小格的淡一级（照原版 cellLight / cellWeak）
    if (vorEdge(vec2(az, b), uVorC1)) return uVorL1 == 1 ? up : uVorCol1;
    if (vorEdge(vec2(az, b) + vec2(1.3, 0.37), uVorC2)) return up;
  }
  return marks2D(az, e, c, up).rgb;
}
vec3 meadow(vec3 d, float az, float e, vec2 gAll) {
  float sea = uMSeaW + uMSeaJ * h1i(az * uMSeaJF);
  if (-e < sea) {
    vec3 c = -e < uMFarBand ? uMFarCol : uMSeaCol;
    if (h2i(vec2(az * uMSpFx, e * uMSpFy)) > uMSpCut) c = uMSpCol;
    return c;
  }
  if (-e < sea + uMShoreW + uMShoreJ * h1i(az * uMShoreJF + 37.0)) return uMShoreCol;
  vec3 c = uMGrassCol;
  if (uCloud2D == 1) return marks2D(az, e, c, c).rgb;                      // 2D 背景板：碎草、小花按格子撒
#ifndef MODE_2D
  vec2 gg = gAll / uEyeH;                                               // 原来按「眼高 = 1」画，换成米之后除回去
  if (uCloud2D == 0 && length(gg) < uMTuftFar) {                       // 2D 的背景板（user「2D草和海都不用mode 7」）：不画投到地面上的草簇
    vec2 t = gg * uMTuftScale, cell = floor(t), f = fract(t);
    if (h2i(cell) > 1.0 - uMTuftChance) {
      bool tuft = (f.y > 0.35 && f.y < 0.55 && (abs(f.x - 0.3) < 0.06 || abs(f.x - 0.5) < 0.06 || abs(f.x - 0.7) < 0.06)) || (f.y > 0.48 && f.y < 0.58 && abs(f.x - 0.5) < 0.26);
      if (tuft) c = uMTuftCol;
    }
  }
#endif
  return c;
}
vec3 shade(vec3 eye, vec3 d) {
  float az = atan(d.z, d.x), e = asin(clamp(d.y, -1.0, 1.0));
  float tg = d.y < 0.0 ? eye.y / -d.y : 1e30;
  vec2 gAll = eye.xz + d.xz * (eye.y / max(-d.y, 1e-3)), fwG = fwidth(gAll);   // 视线落在海面上哪一点；求导要在任何分支之前
#ifdef MODE_2D
  vec3 c = d.y >= 0.0 ? trail(d, stars(d, e, sky(e))) : uMeadow == 1 ? meadow(d, az, e, gAll) : flatSea(az, e);
#else
  vec3 c = d.y >= 0.0 ? trail(d, stars(d, e, sky(e))) : uMeadow == 1 ? meadow(d, az, e, gAll) : uFlatSea == 1 ? flatSea(az, e) : sea(eye, d, az, e, gAll, fwG);
#endif
  if (uRimOn == 1 && d.y >= 0.0 && e < uRimTop + uRimJ1 * h1i(az * uRimF1) + uRimJ2 * h1i(az * uRimF2)) c = uRimCol;   // 地平线往上一条锯齿的边（云海的顶；照原版）
#ifdef MODE_2D
  if (d.y > 0.0) { int t2 = cloud2DTone(vec2(az, e)); if (t2 >= 0) c = uCloudCol[2 - t2]; }
#else
  Look h = cloudsHit(eye, d); if (h.hit && h.t < tg) c = cloudShade(h);
#endif
  float a = abs(e);
  c = mix(c, uHaloC, uHaloS * exp(-a / uHaloW));
  if (uCoreOn > 0.5) c = mix(c, uCoreC, exp(-pow(a / uCoreW, uCoreSharp)));
  return c;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSize; gPix = gl_FragCoord.xy;
  float ph = (uv.x - 0.5) * 6.2831853, th = uv.y * 3.14159265, st = sin(th);
  oColor = vec4(shade(uEye, vec3(st * sin(ph), cos(th), -st * cos(ph))), 1.0);
}`;

// ── 交给显卡（纹理单元 1–4；用完退回 0）
function dataTex(gl, unit, arr, texels) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  const w = TEX_W, h = Math.max(1, Math.ceil(texels / w)), full = new Float32Array(w * h * 4); full.set(arr);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, full);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  return t;
}
function bind(gl, prog, D) {
  const U = (n) => gl.getUniformLocation(prog, n);
  const texs = [dataTex(gl, 1, D.prims, D.counts.prims * 4), dataTex(gl, 2, D.clouds, D.counts.clouds * 4), dataTex(gl, 3, D.trail ? D.trail.data : new Float32Array(4), D.trail ? D.trail.data.length / 4 : 1)];
  const tt = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tt);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, D.tile.n, D.tile.n, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, D.tile.data);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  texs.push(tt);
  const hi = D.tile.hi || { n: 1, data: new Uint8Array(1), up: 1 };
  const th = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, th);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, hi.n, hi.n, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, hi.data);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  texs.push(th);
  texs.push(dataTex(gl, 6, D.stars.data, Math.max(1, D.stars.n)));
  { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);       // 云的阴影图
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, D.shadow.N, D.shadow.N, 0, gl.RGBA, gl.FLOAT, D.shadow.data);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    texs.push(t); gl.uniform1i(U("uShadowTex"), 7); gl.uniform1f(U("uShadowExt"), D.shadow.ext); gl.uniform1f(U("uShadowN"), D.shadow.N);
    gl.uniform1i(U("uShadowOn"), D.shadowOn); gl.uniform1f(U("uShadowCut"), D.shadowCut); }
  gl.uniform1i(U("uStarTex"), 6); gl.uniform1i(U("uStarN"), D.stars.n); gl.uniform1i(U("uFresnel"), D.fresnel); gl.uniform1i(U("uReflMode"), D.reflMode);
  { const M = D.marks; gl.uniform1i(U("uMkOn"), M ? 1 : 0);
    if (M) { gl.uniform1i(U("uMkKind"), M.kind); gl.uniform1i(U("uMkLighter"), M.lighter); for (const [n, v] of [["uMkPx", M.px], ["uMkW", M.w], ["uMkH", M.h], ["uMkFrom", M.from], ["uMkTo", M.to], ["uMkChance", M.chance], ["uMkLen", M.len], ["uMkFl", M.fl]]) gl.uniform1f(U(n), v);
      gl.uniform3fv(U("uMkCol"), M.col); gl.uniform3fv(U("uMkFlCol"), M.flCol); gl.uniform3fv(U("uMkFlCen"), M.flCen); } }
  { const G = D.grad; gl.uniform1i(U("uSkyGrad"), G.sky ? 1 : 0); gl.uniform1i(U("uGndGrad"), G.gnd ? 1 : 0);
    if (G.sky) { gl.uniform3fv(U("uSkyG0"), G.sky[0]); gl.uniform3fv(U("uSkyG1"), G.sky[1]); gl.uniform2f(U("uSkyGP"), G.sky[2], G.sky[3]); }
    if (G.gnd) { gl.uniform3fv(U("uGndG0"), G.gnd[0]); gl.uniform3fv(U("uGndG1"), G.gnd[1]); gl.uniform2f(U("uGndGP"), G.gnd[2], G.gnd[3]); } }
  { const V = D.vor; gl.uniform1i(U("uVorOn"), V ? 1 : 0);
    if (V) { gl.uniform1f(U("uVorFrom"), V.from); gl.uniform1f(U("uVorTo"), V.to ?? 9); gl.uniform1f(U("uVorRef"), V.ref ?? 0.3); gl.uniform1f(U("uVorC1"), V.cells[0]); gl.uniform1f(U("uVorC2"), V.cells[1]); gl.uniform1f(U("uVorPx"), V.px ?? 0.0041);
      gl.uniform1i(U("uVorL1"), V.color === "lighter" ? 1 : 0); gl.uniform3fv(U("uVorCol1"), hex(V.color === "lighter" ? "#000000" : V.color)); } }
  { const M = D.rim; gl.uniform1i(U("uRimOn"), M ? 1 : 0);
    if (M) { gl.uniform1f(U("uRimTop"), M.top); gl.uniform1f(U("uRimJ1"), M.jag[0]); gl.uniform1f(U("uRimJ2"), M.jag[1]); gl.uniform1f(U("uRimF1"), M.freq[0]); gl.uniform1f(U("uRimF2"), M.freq[1]); gl.uniform3fv(U("uRimCol"), hex(M.color)); } }
  gl.uniform1i(U("uCloud2D"), D.c2d ? 1 : 0); gl.uniform1i(U("uFlatSea"), D.flatSea); if (D.c2d) { gl.uniform1f(U("uLitReach"), D.c2d.litReach); gl.uniform1f(U("uMidReach"), D.c2d.midReach); }
  { const M = D.meadow; gl.uniform1i(U("uMeadow"), M ? 1 : 0);
    if (M) { const f = (n, v) => gl.uniform1f(U(n), v), c3 = (n, h) => gl.uniform3fv(U(n), hex(h));
      f("uMSeaW", M.sea.width); f("uMSeaJ", M.sea.jitter); f("uMSeaJF", M.sea.jitterFreq); f("uMFarBand", M.sea.farBand); f("uMSpFx", M.sea.sparkleFreq[0]); f("uMSpFy", M.sea.sparkleFreq[1]); f("uMSpCut", M.sea.sparkleCut);
      f("uMShoreW", M.shore.width); f("uMShoreJ", M.shore.jitter); f("uMShoreJF", M.shore.jitterFreq); f("uMTuftScale", M.grass.tuftScale); f("uMTuftChance", M.grass.tuftChance); f("uMTuftFar", M.grass.tuftFar);
      c3("uMSeaCol", M.sea.color); c3("uMFarCol", M.sea.farColor); c3("uMSpCol", M.sea.sparkleColor); c3("uMShoreCol", M.shore.color); c3("uMGrassCol", M.grass.color); c3("uMTuftCol", M.grass.tuftColor); } } gl.uniform1i(U("uDebugShadow"), D.debugShadow); gl.uniform1i(U("uSpecOn"), D.specOn);
  { const C = D.crescent; gl.uniform1i(U("uSmoothBump"), C ? 1 : 0); if (C) { gl.uniform1f(U("uCA"), C.A); gl.uniform1f(U("uCc0"), C.c0); gl.uniform1f(U("uCt0"), C.t0); gl.uniform1f(U("uCt1"), C.t1); gl.uniform1f(U("uCphi"), C.phi); gl.uniform1f(U("uCp"), C.p); gl.uniform1f(U("uCa0"), C.a0); gl.uniform2fv(U("uCdark"), C.darkUnder || [8, 8]); } } gl.uniform1i(U("uStarLift"), D.stars.lift); gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(U("uTileHi"), 5); gl.uniform1i(U("uHiN"), hi.n); gl.uniform1f(U("uUp"), D.tile.hi ? hi.up : 1);
  gl.uniform1i(U("uPrims"), 1); gl.uniform1i(U("uClouds"), 2); gl.uniform1i(U("uTrailTex"), 3); gl.uniform1i(U("uTile"), 4);
  gl.uniform3fv(U("uEye"), D.eye); gl.uniform1i(U("uCloudN"), D.counts.clouds); gl.uniform1i(U("uTileN"), D.tile.n);
  for (const [k, v] of Object.entries(D.f)) { if (k === "uLightMode" || k === "uMipAxis") gl.uniform1i(U(k), v); else gl.uniform1f(U(k), v); }
  for (const [k, v] of Object.entries(D.v)) gl.uniform3fv(U(k), v);
  gl.uniform1i(U("uSkyN"), D.sky.above.length); gl.uniform1fv(U("uSkyAbove"), pad(D.sky.above, 8)); gl.uniform3fv(U("uSkyCol"), pad(D.sky.col.flat(), 24));
  gl.uniform1i(U("uGndN"), D.gnd.below.length); gl.uniform1fv(U("uGndBelow"), pad(D.gnd.below, 8)); gl.uniform3fv(U("uGndCol"), pad(D.gnd.col.flat(), 24));
  gl.uniform2fv(U("uSpFreq"), D.spFreq); gl.uniform3fv(U("uCloudCol"), D.cloudCol.flat());
  const T = D.trail;
  gl.uniform1i(U("uTrail"), T ? 1 : 0);
  if (T) { gl.uniform3fv(U("uKn"), T.kn); gl.uniform3fv(U("uKu"), T.ku); gl.uniform3fv(U("uKv"), T.kv); gl.uniform1f(U("uK0"), T.k0); gl.uniform1f(U("uK1"), T.k1); gl.uniform1f(U("uSP"), T.SP); gl.uniform1i(U("uIMin"), T.iMin); gl.uniform1i(U("uIMax"), T.iMax); }
  gl.activeTexture(gl.TEXTURE0);
  return () => texs.forEach((t) => gl.deleteTexture(t));
}
function pad(a, n) { const o = new Float32Array(n); o.set(a.slice(0, n)); return o; }

// 2D 的天（classic 的云）用精简版：同一份源码多一行 MODE_2D，3D 的云求交、海面 mode 7 和反射、云影、草簇都不编译（user「2d应该编译快省性能」）
const FS2D = FS.replace("#version 300 es\n", "#version 300 es\n#define MODE_2D\n");
PS.world = { accepts, prepare, bind, FS, FS2D };
})();
