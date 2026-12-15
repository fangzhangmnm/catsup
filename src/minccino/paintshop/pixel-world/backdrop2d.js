// pixel-sky/backdrop2d.js —— 2D 像素背景板：一个深模块，一个口。纯 JS、不用显卡（user 12-15「能不能收成深模块、窄接口收，做」
//   「可以考虑连显卡都不用……这样更自由好些」）。created 2026-12-15 by Claude Opus 5.5。照 world.js 0.3.30 的 2D 那一份（FS2D）逐行搬成 JS，3D 留在 world.js（legacy）。
//
// 对外只有一个口：
//   PixelBackdrop.bake(天的数据, { w, h, radPerPx }) → Uint8ClampedArray（全景图的 RGBA，w × h，第 0 行 = 正上方；和实验室、三维烘全景的映射一样）
//   PixelBackdrop.accepts(天的数据) → 这份数据是不是 2D 背景板（clouds 是 classic 或者没有；地面是 meadow / flat_sea / gradient）
//   radPerPx = 画面中心一个屏幕像素多少弧度 = 2·tan(竖直视场角 ÷ 2) ÷ 屏幕的行数（= 三维 env-sky 的 1 ÷ 每弧度格数）。不给 = 参考屏（NDS 竖直 45°、192 行）。
//
// 2D = 只有方位角和仰角，没有透视、没有 mode 7（user「2d的关键是没有z，只有theta，没有y，只有phi」）。
// 按屏幕像素定大小（user「其实就是视场角的问题,2d要想一下屏幕的大小」）：天的数据里的角度都是「参考屏上的角度」；
//   真的屏一个像素 radPerPx 弧度 → 整张背景板照 radPerPx ÷ 参考 缩放：视场角窄了，云、碎光、小花在屏上照样那么大；
//   一圈的格子数跟着变（云按格摆，一圈 count ÷ 缩放 格，取整），接缝照样对上。
//
// 天的数据（和实验室 skies/*.js 一样的 JSON；字段的意思见各个天的文件和 CHANGELOG）：
//   sky:    { kind: "bands", bands: [{ above, color }], rest, line?: { below, color } } | { kind: "gradient", from, to, span, gamma }
//   clouds: null | 一层 | [几层，从后往前画]；一层 = { kind: "classic", zoom?（云再放大几倍，默认 1）, behindRim?（画在云海的锯齿顶后面）, seed, count, coverage, base, style?: "classic", scale, big?, bumps, jitter, squash, tallChance, neck, growth, tropopause, anvil, anvilSkew, colors: [亮, 中, 暗], litReach, midReach }
//   ground: { kind: "meadow", sea, shore, grass, tufts2d? } | { kind: "flat_sea", horizon, bands: [{ below, color }], rest, sparkle?, glints?, rim? } | { kind: "gradient", near, far, span, gamma }
//   glow?:  { halo: { color, strength, width }, core: { color, width, sharpness } }
(function () {
"use strict";
const TAU = 2 * Math.PI, REF = 2 * Math.tan(22.5 * Math.PI / 180) / 192;   // 参考屏：NDS 竖直 45°、192 行，画面中心一个像素多少弧度
// ── 随机数：和 world.js 的 GLSL 逐位一样（uint 运算）
const hu = (x) => { x = x >>> 0; x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0; x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0; x ^= x >>> 16; return x >>> 0; };
const h2i = (x, y) => hu((Math.imul(Math.floor(x) | 0, 0x9e3779b1) ^ hu((Math.floor(y) | 0) + 0x632be5ab)) >>> 0) / 4294967296;
const h1i = (x) => hu((Math.imul(Math.floor(x) | 0, 0x9e3779b1) + 0x7f4a7c15) >>> 0) / 4294967296;
// 摆云用：和 cloud-model.js 的 makeHash 原样一样
function mix32(x) { x |= 0; x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16; return x >>> 0; }
function makeHash(seed) { const s = mix32(Math.imul(seed | 0, 0x9e3779b1) ^ 0x5bd1e995); return (x) => mix32(Math.round(x * 4096) ^ s) / 4294967296; }
const hex = (h) => { if (!/^#[0-9a-fA-F]{6}$/.test(h)) throw new Error(`颜色要写成 #rrggbb：${h}`); const v = parseInt(h.slice(1), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ── 摆云：「方位角 × 仰角」上的圆（参考屏的弧度）。一圈 N 格（N = count ÷ 缩放），哪几格有云照黄金比例的序列挑。
//    每个圆 [方位, 仰角, 横半径, 竖着压成几分之几（0 = 正圆）]；每朵云 { cx, e0 云底, half 粗筛的半宽, top 削平的仰角（0 = 不削）, 圆的范围 }
function layout(k, N) {
  const h1 = makeHash(k.seed ?? 1), cw = TAU / k.count, clouds = [], circ = [], G = 0.6180339887;
  const [bMin, bMax] = k.bumps ?? [3, 5], e0 = k.base, jit = k.jitter ?? 0.15;
  for (let i = 0; i < N; i++) {
    if (((i * G) % 1) >= k.coverage) continue;
    const cx = (i + 0.5 + (h1(i + 1.7) - 0.5) * 2 * jit) * cw, start = circ.length;
    if (k.style === "classic") {   // 原版的样子（云海之上）：身子 5 + 3 个圆、柱子一串往上扭的圆
      const w = cw * (0.28 + 0.32 * h1(i + 2.9)) * (k.scale ?? 1);
      for (let q = 0; q < 5; q++) { const r = w * (0.26 + 0.14 * h1(i * 7 + q)); circ.push([cx + (q - 2) * w * 0.3, e0 + r * 0.35, r, 0]); }
      for (let q = 0; q < 3; q++) { const r = w * (0.24 + 0.1 * h1(i * 11 + q)); circ.push([cx + (q - 1) * w * 0.26, e0 + w * 0.42, r, 0]); }
      if (((i * G * 7.31) % 1) < (k.tallChance ?? 0)) { const n = 3 + Math.floor(4 * h1(i + 9.9));
        for (let q = 0; q < n; q++) circ.push([cx + Math.sin(q * 1.7 + i) * w * 0.12, e0 + w * 0.55 + q * w * 0.42, w * (0.34 - 0.025 * q), 0]); }
      clouds.push({ cx, e0, half: w * 1.2, top: 0, circ: circ.slice(start) });
      continue;
    }
    const big = k.big && h1(i + 40.7) < k.big.chance ? k.big.scale : 1;
    const w = cw * (k.scale ?? 0.4) * (0.85 + 0.3 * h1(i + 2.9)) * big;
    const n = bMin + 2 * Math.floor(h1(i + 5.1) * ((bMax - bMin) / 2 + 1)), m = (n - 1) / 2;
    const rs = []; for (let q = 0; q < n; q++) rs.push(1 - 0.22 * Math.abs(q - m) - 0.06 * h1(i * 13 + q));
    const R = 2 * w / (rs.reduce((a, r) => a + 2 * r, 0) * 0.78), sq = k.squash ?? 1;
    let x = cx - w;
    for (let q = 0; q < n; q++) { const r = rs[q] * R; x += r * 0.78; circ.push([x, e0 + r * 0.45 * sq, r, sq < 1 ? sq : 0]); x += r * 0.78; }
    let half = w * 1.3, top = 0;
    if (((i * G * 7.31) % 1) < (k.tallChance ?? 0)) {   // 塔：粗脖子一节节往上，长到对流层顶削平、摊成铁砧
      const r0 = rs[Math.floor(m)] * R, hw = r0 * (k.neck === "thin" ? 0.55 : 0.95), skew = k.anvilSkew ?? 0, wd = skew < 0 ? -1 : 1;
      const gr = k.growth ?? [3, 5], T = k.tropopause ?? e0 + 6 * r0, nSeg = gr[0] + Math.floor(h1(i + 9.9) * (gr[1] - gr[0] + 1));
      let tx = cx + (h1(i + 9.1) - 0.5) * w * 0.3, y = e0 + r0 * 0.9, topX = tx, topW = hw, reached = false;
      for (let s = 0; s < nSeg; s++) {
        const r = hw * (1 - 0.05 * s) * (0.9 + 0.2 * h1(i * 31 + s));
        circ.push([tx, y, r, 0]);
        for (const side of [-1, 1]) circ.push([tx + side * r * 0.7, y - r * 0.15, r * (0.5 + 0.15 * h1(i * 37 + s + side)), 0]);
        topX = tx; topW = r;
        if (y + r >= T) { reached = true; break; }
        y += r * 1.15; tx += wd * Math.abs(skew) * 0.12 * r;
      }
      if (reached) {
        top = T;
        const sym = 1 - Math.abs(skew), reach = 2 + 1.6 * (k.anvil ?? 0.7), up = 0.6 + (reach - 0.6) * sym, aL = -up * topW, aR = reach * topW;
        for (let j = 0; j < 12; j++) {
          const sj = i * 17.3 + j * 2.9, aj = aL + (aR - aL) * (j + 0.5 + (h1(sj) - 0.5) * 0.5) / 12;
          const tj = aj > 0 ? Math.min(aj / aR, 1) : Math.min(-aj / (up * topW), 1) * sym;
          const hj = topW * 0.36 * (1 - 0.4 * tj), cy = T - topW * 0.36 + topW * 0.45 * tj * tj;
          const rx = hj * (1.4 + 0.8 * h1(sj + 1.3)), ry = hj * (0.75 + 0.35 * h1(sj + 5.9));
          circ.push([topX + wd * aj, cy + (h1(sj + 2.7) - 0.6) * hj * 0.6, rx, ry / rx]);
        }
        half = Math.max(half, Math.abs(topX - cx) + (reach + 1) * topW);
      }
    }
    clouds.push({ cx, e0, half, top, circ: circ.slice(start) });
  }
  return clouds;
}

function accepts(spec) {
  return !!spec && !spec.raw && (!spec.clouds || [].concat(spec.clouds).every((c) => c.kind === "classic")) && !!spec.ground && ["meadow", "flat_sea", "gradient"].includes(spec.ground.kind)
    && !!spec.sky && (spec.sky.kind === "bands" || spec.sky.kind === "gradient");
}

function bake(spec, size) {
  if (!accepts(spec)) throw new Error("PixelBackdrop：这份数据不是 2D 背景板");
  const W = size.w, H = size.h, k = (size.radPerPx ?? REF) / REF;
  const layers = spec.clouds ? [].concat(spec.clouds) : [], C = layers[0], G = spec.ground, S = spec.sky;   // clouds 可以是几层（从后往前画）
  // 缩放：参考屏的坐标 = 真的角度 × s。一圈 N 格云、周期 P（参考坐标），s = P ÷ 2π（≈ 1 ÷ k）
  const N = C ? Math.max(1, Math.round(C.count / k)) : 1, P = C ? N * (TAU / C.count) : TAU / k, s = P / TAU;
  const wrap = (d) => d - P * Math.floor((d + P / 2) / P);
  // 天
  const sky = S.kind === "gradient" ? { grad: [hex(S.from), hex(S.to), S.span, S.gamma] } : { above: S.bands.map((b) => b.above), col: S.bands.map((b) => hex(b.color)), rest: hex(S.rest), line: S.line ? [S.line.below, hex(S.line.color)] : null };
  const skyAt = (e) => {
    if (sky.grad) return mix(sky.grad[0], sky.grad[1], Math.pow(smooth(0, sky.grad[2], e), sky.grad[3]));
    let c = sky.rest; for (let i = sky.above.length - 1; i >= 0; i--) if (e > sky.above[i]) c = sky.col[i];
    if (sky.line && e < sky.line[0]) c = sky.line[1];
    return c;
  };
  // 记号（碎光、碎草、小花）的参数：格子按仰角一排排，每排一圈整数格；格里一个记号，以像素为单位
  const M = G.kind === "flat_sea" ? G.glints : G.kind === "meadow" ? G.tufts2d : null;
  const mk = M && { px: M.px ?? 0.0041, w: M.cellW, h: M.cellH, from: M.from, to: M.to, chance: M.chance, tuft: M.kind === "tuft", len: M.len ?? 4,
    lighter: M.color === "lighter", col: M.color === "lighter" ? null : hex(M.color), fl: M.flower ? M.flower.chance : 0, flCol: M.flower ? hex(M.flower.color) : null, flCen: M.flower ? hex(M.flower.center) : null };
  // 地的底色：只跟俯角 b 有关（一行一个颜色）；lighterAt = 往地平线淡一级（「lighter」的记号用）
  let groundRow, lighterAt = null;
  if (G.kind === "gradient") { const g = [hex(G.near), hex(G.far), G.span, G.gamma]; groundRow = (b) => mix(g[0], g[1], Math.pow(smooth(0, g[2], b), g[3])); }
  else if (G.kind === "flat_sea") {
    const hb = G.horizon.band, hc = hex(G.horizon.color), below = G.bands.map((q) => q.below), bc = G.bands.map((q) => hex(q.color)), rest = hex(G.rest);
    const band = (b) => { let ib = below.length; for (let n = below.length - 1; n >= 0; n--) if (b < below[n]) ib = n; return ib; };
    groundRow = (b) => { if (b < hb) return hc; const ib = band(b); return ib < below.length ? bc[ib] : rest; };
    lighterAt = (b) => { const ib = band(b); return ib === 0 ? hc : bc[ib - 1]; };
  } else { const grass = hex(G.grass.color); groundRow = () => grass; }
  const rim = G.rim ? [G.rim.top, G.rim.jag[0], G.rim.jag[1], G.rim.freq[0], G.rim.freq[1], hex(G.rim.color)] : null;
  // ── 出图 = 画家算法（user「为什么不能是画家算法而还是查表？现在我们不是写shader啊」「关键是你从画家的思路看一下，就是填数组吧」「就是图元到像素而不是for像素问颜色」）：
  //   从下往上一层层往数组里填，每样东西自己算它盖住哪些像素：① 一行一个颜色的底（天、海的色带、草地、渐变）② 草原的海和岸（每一列算到哪个俯角，整段填）
  //   ③ 闪光（一格一格盖章）④ 云海的锯齿顶（每一列整段填）⑤ 云（每个圆每一行盖一段，整段填；再给云里的像素上明暗）⑥ 碎光、碎草、小花（一个一个盖章）。
  //   差不多就行、不追求和以前逐像素一样（user「差不多就行了，不需要像素精确」）。
  const glow = spec.glow ? { hs: spec.glow.halo.strength, hw: spec.glow.halo.width, hc: hex(spec.glow.halo.color), cw: spec.glow.core.width, cs: spec.glow.core.sharpness, cc: hex(spec.glow.core.color) } : null;
  const out = new Uint8ClampedArray(W * H * 4), o32 = new Uint32Array(out.buffer);
  const rowEa = new Float64Array(H), rowHalo = new Float64Array(H), rowCore = new Float64Array(H);
  for (let row = 0; row < H; row++) { const ea = Math.PI / 2 - (row + 0.5) / H * Math.PI, a = Math.abs(ea * s); rowEa[row] = ea;
    if (glow) { rowHalo[row] = glow.hs * Math.exp(-a / glow.hw); rowCore[row] = Math.exp(-Math.pow(a / glow.cw, glow.cs)); } }
  const pack = (c, row) => {   // 一个颜色（加上这一行的地平线光晕）→ 一个像素
    let r = c[0], gg = c[1], bb = c[2];
    if (glow) { const hf = rowHalo[row], cf = rowCore[row];
      r += (glow.hc[0] - r) * hf; gg += (glow.hc[1] - gg) * hf; bb += (glow.hc[2] - bb) * hf; r += (glow.cc[0] - r) * cf; gg += (glow.cc[1] - gg) * cf; bb += (glow.cc[2] - bb) * cf; }
    return (0xff000000 | (Math.round(bb * 255) << 16) | (Math.round(gg * 255) << 8) | Math.round(r * 255)) >>> 0;
  };
  const put = (col, row, c) => { if (row >= 0 && row < H) o32[row * W + (((col % W) + W) % W)] = pack(c, row); };
  // 坐标：x = 参考屏上的方位（−P/2…P/2），e = 参考屏上的仰角，b = −e；像素中心落在哪一列、哪一行
  const colAt = (x) => ((x / s + Math.PI / 2) / TAU + 0.5) * W - 0.5, rowAt = (e) => (Math.PI / 2 - e / s) / Math.PI * H - 0.5;
  const colX = (col) => { const ph = ((col + 0.5) / W - 0.5) * TAU; return Math.atan2(-Math.cos(ph), Math.sin(ph)) * s; };
  const fillRect = (x0, x1, e0, e1, c) => {   // 方位 [x0, x1) × 仰角 [e0, e1) 里像素中心落进来的格子
    for (let row = Math.ceil(rowAt(e1)); row <= Math.floor(rowAt(e0) - 1e-9); row++) for (let col = Math.ceil(colAt(x0)); col <= Math.ceil(colAt(x1)) - 1; col++) put(col, row, c);
  };
  // ① 底
  for (let row = 0; row < H; row++) { const e = rowEa[row] * s; o32.fill(pack(e >= 0 ? skyAt(e) : groundRow(-e), row), row * W, row * W + W); }
  const hRow = Math.floor(rowAt(0) - 1e-9);   // 地平线以下第一行的上一行（最后一行天）
  // ② 草原的海和岸：每一列算出海、岸到哪个俯角
  if (G.kind === "meadow") {
    const m = G, sea = hex(m.sea.color), far = hex(m.sea.farColor), spk = hex(m.sea.sparkleColor), shore = hex(m.shore.color);
    const seaW = new Float64Array(W);
    for (let col = 0; col < W; col++) {
      const x = colX(col), sw = m.sea.width + m.sea.jitter * h1i(x * m.sea.jitterFreq), shw = sw + m.shore.width + m.shore.jitter * h1i(x * m.shore.jitterFreq + 37);
      seaW[col] = sw;
      for (let row = hRow + 1; row < H; row++) { const b = -rowEa[row] * s; if (b >= shw) break; put(col, row, b < sw ? (b < m.sea.farBand ? far : sea) : shore); }
    }
    // ③ 海上的闪光：格子 (x·fx, e·fy) 一格一格，过了门槛的盖章（只盖在海上）
    const [fx, fy] = m.sea.sparkleFreq, bMax = m.sea.width + m.sea.jitter;
    for (let j = Math.floor(-bMax * fy); j < 0; j++) for (let i = Math.floor(-P / 2 * fx); i < Math.ceil(P / 2 * fx); i++) {
      if (h2i(i, j) <= m.sea.sparkleCut) continue;
      for (let row = Math.ceil(rowAt((j + 1) / fy)); row <= Math.floor(rowAt(j / fy) - 1e-9); row++) for (let col = Math.ceil(colAt(i / fx)); col <= Math.ceil(colAt((i + 1) / fx)) - 1; col++) {
        const cm = ((col % W) + W) % W; if (-rowEa[row] * s < seaW[cm]) put(cm, row, spk); }
    }
  }
  // ③ 海的闪光（纯色的海）：地平线那一道下面、band 以内，格子 (floor(x·fx), floor(e·fy)) 过了门槛的盖章
  if (G.kind === "flat_sea" && G.sparkle) {
    const sp = G.sparkle, spc = hex(sp.color), [fx, fy] = sp.freq, hb = G.horizon.band;
    for (let j = Math.floor(-sp.band * fy); j < 0; j++) for (let i = Math.floor(-P / 2 * fx); i < Math.ceil(P / 2 * fx); i++) {
      if (h2i(i, j) <= sp.cut) continue;
      fillRect(i / fx, (i + 1) / fx, Math.max(j / fy, -sp.band), Math.min((j + 1) / fy, -hb), spc);
    }
  }
  // ⑤ 云（一层）：每个圆在每一行盖住一段，整段填（在不在云里、归哪个圆 = 盖住它的最大的那个圆）；再给云里的像素上明暗
  //   这一层自己再放大 zoom 倍（user「要不还是用大的……压到头上的很近的云」）：云的坐标单独缩放，一圈 Nc 格；碎光、小花、色带不跟着放大
  const paintClouds = (C) => {
    const Z = C.zoom ?? 1, Nc = Math.max(1, Math.round(C.count / (k * Z))), sc = Nc * (TAU / C.count) / TAU;
    const clouds = layout(C, Nc), cc = C.colors.map(hex);   // [亮, 中, 暗]
    if (!clouds.length) return;
    const u = sc * TAU / W, rowC = (y) => (Math.PI / 2 - y / sc) / Math.PI * H - 0.5, colC = (x) => ((x / sc + Math.PI / 2) / TAU + 0.5) * W - 0.5;
    let Y0 = Infinity, Y1 = -Infinity;
    for (const cl of clouds) for (const c of cl.circ) { const ry = c[2] * (c[3] > 0 ? c[3] : 1); Y0 = Math.min(Y0, c[1] - ry); Y1 = Math.max(Y1, c[1] + ry); }
    const r0 = Math.max(0, Math.ceil(rowC(Y1))), r1 = Math.min(H - 1, Math.floor(rowC(Y0)))   /* 云可以画到地平线以下（近处的云底更低；user「parallex的话是不是高度可以不一样，就有区分」） */, RH = Math.max(0, r1 - r0 + 1);
    const inside = new Uint8Array(W * RH), own = new Float32Array(W * RH);
    for (const cl of clouds) for (const c of cl.circ) {
      const sy = c[3] > 0 ? c[3] : 1, m = Math.min(sy, 1), rr = c[2] * m;
      for (let row = Math.max(r0, Math.ceil(rowC(c[1] + c[2] * sy))); row <= Math.min(r1, Math.floor(rowC(c[1] - c[2] * sy))); row++) {
        const y = rowEa[row] * sc, dy = (y - c[1]) / sy; if (Math.abs(dy) >= c[2]) continue;
        const hw = Math.sqrt(c[2] * c[2] - dy * dy), okY = y > cl.e0 && (cl.top <= 0 || y < cl.top + 0.004), base = (row - r0) * W;
        for (let col = Math.ceil(colC(c[0] - hw)); col <= Math.floor(colC(c[0] + hw)); col++) { const n = base + (((col % W) + W) % W); if (rr > own[n]) own[n] = rr; if (okY) inside[n] = 1; }
      }
    }
    const L = [-0.6 / Math.hypot(0.6, 1), 1 / Math.hypot(0.6, 1)];
    const inAt = (col, row) => row < r0 || row > r1 ? 0 : inside[(row - r0) * W + (((col % W) + W) % W)];
    for (let row = r0; row <= r1; row++) for (let col = 0; col < W; col++) {   // 父亲光追：往光那边走「这一格归的那个圆的半径 × litReach / midReach」，走到的那一格不在云里 = 亮 / 中
      const n = (row - r0) * W + col; if (!inside[n]) continue;
      const o = own[n] / u;
      const t = !inAt(Math.round(col + L[0] * C.litReach * o), Math.round(row - L[1] * C.litReach * o)) ? 2 : !inAt(Math.round(col + L[0] * C.midReach * o), Math.round(row - L[1] * C.midReach * o)) ? 1 : 0;
      o32[row * W + col] = pack(cc[2 - t], row);
    }
  };
  // 多层的云（user「云海之上能加第二层parallex云吗，更大一些」「只是说你按照这个思路去画，还是静态的」）：从后往前画；写了 behindRim 的层画在云海的锯齿顶后面（云底藏进云海）
  for (const L of layers) if (L.behindRim) paintClouds(L);
  // ④ 云海的锯齿顶：每一列算出顶在哪，地平线到顶整段填
  if (rim) for (let col = 0; col < W; col++) { const x = colX(col), top = rim[0] + rim[1] * h1i(x * rim[3]) + rim[2] * h1i(x * rim[4]);
    for (let row = hRow; row >= 0 && rowEa[row] * s < top; row--) put(col, row, rim[5]); }
  for (const L of layers) if (!L.behindRim) paintClouds(L);
  // ⑥ 碎光、碎草、小花：一个记号一个记号盖章（格子按俯角一排排，每排一圈整数格，格里一个记号的位置随机）
  if (mk) for (let rr = Math.floor(mk.from / mk.h); rr * mk.h <= mk.to * 1.3; rr++) {
    const eR = (rr + 0.5) * mk.h, n = Math.max(1, Math.floor(P * Math.cos(eR / s) / mk.w + 0.5)), cw = P / n, gx = mk.w / mk.px, gy = mk.h / mk.px, pxX = cw / gx;
    for (let cl = 0; cl < n; cl++) {
      if (h2i(cl, rr) > mk.chance) continue;
      const flower = h2i(cl, rr + 15000) < mk.fl, sx = flower ? 3 : mk.tuft ? 5 : mk.len, sy = flower ? 3 : mk.tuft ? 2 : 1;
      const ox = Math.floor(h2i(cl, rr + 5000) * Math.max(gx - sx - 1, 0)), oy = Math.floor(h2i(cl, rr + 10000) * Math.max(gy - sy - 1, 0));
      const xm = -P / 2 + (cl + (ox + sx / 2) / gx) * cw, lim = mk.to * (0.7 + 0.3 * h1i(xm * 70) + 0.3 * h1i(xm * 23 + 5));   // 末端狗啃
      for (let qy = 0; qy < sy; qy++) {
        const b0 = rr * mk.h + (oy + qy) * mk.px; if (b0 < mk.from || b0 > lim) continue;
        for (let qx = 0; qx < sx; qx++) {
          let c;
          if (flower) c = qx === 1 && qy === 1 ? mk.flCen : qx === 1 || qy === 1 ? mk.flCol : null;
          else if (mk.tuft) c = (qy === 0 ? qx === 1 || qx === 3 : qx === 0 || qx === 2 || qx === 4) ? (mk.lighter ? groundRow(b0) : mk.col) : null;   // ʌʌ
          else c = mk.lighter ? lighterAt(b0) : mk.col;
          if (!c) continue;
          const x0 = -P / 2 + cl * cw + (ox + qx) * pxX;
          fillRect(x0, x0 + pxX, -(b0 + mk.px), -b0, c);
        }
      }
    }
  }
  return out;
}
globalThis.PixelBackdrop = { bake, accepts, REF_RAD_PER_PX: REF };
})();
