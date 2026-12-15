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
//   clouds: null | { kind: "classic", zoom?（云再放大几倍，默认 1）, seed, count, coverage, base, style?: "classic", scale, big?, bumps, jitter, squash, tallChance, neck, growth, tropopause, anvil, anvilSkew, colors: [亮, 中, 暗], litReach, midReach }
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
  return !!spec && !spec.raw && (!spec.clouds || spec.clouds.kind === "classic") && !!spec.ground && ["meadow", "flat_sea", "gradient"].includes(spec.ground.kind)
    && !!spec.sky && (spec.sky.kind === "bands" || spec.sky.kind === "gradient");
}

function bake(spec, size) {
  if (!accepts(spec)) throw new Error("PixelBackdrop：这份数据不是 2D 背景板");
  const W = size.w, H = size.h, k = (size.radPerPx ?? REF) / REF;
  const C = spec.clouds, G = spec.ground, S = spec.sky;
  // 缩放：参考屏的坐标 = 真的角度 × s。一圈 N 格云、周期 P（参考坐标），s = P ÷ 2π（≈ 1 ÷ k）
  const N = C ? Math.max(1, Math.round(C.count / k)) : 1, P = C ? N * (TAU / C.count) : TAU / k, s = P / TAU;
  const wrap = (d) => d - P * Math.floor((d + P / 2) / P);
  // 云自己再放大 zoom 倍（user「要不还是用大的，真的很impressive，其实这个就是一开始做3d的初衷就是压到头上的很近的云」）：
  //   云的坐标单独缩放，一圈 Nc 格、周期 Pc；碎光、小花、色带不跟着放大
  const Z = C ? C.zoom ?? 1 : 1, Nc = C ? Math.max(1, Math.round(C.count / (k * Z))) : 1, Pc = C ? Nc * (TAU / C.count) : TAU, sc = Pc / TAU;
  const wrapC = (d) => d - Pc * Math.floor((d + Pc / 2) / Pc);
  // 天
  const sky = S.kind === "gradient" ? { grad: [hex(S.from), hex(S.to), S.span, S.gamma] } : { above: S.bands.map((b) => b.above), col: S.bands.map((b) => hex(b.color)), rest: hex(S.rest), line: S.line ? [S.line.below, hex(S.line.color)] : null };
  const skyAt = (e) => {
    if (sky.grad) return mix(sky.grad[0], sky.grad[1], Math.pow(smooth(0, sky.grad[2], e), sky.grad[3]));
    let c = sky.rest; for (let i = sky.above.length - 1; i >= 0; i--) if (e > sky.above[i]) c = sky.col[i];
    if (sky.line && e < sky.line[0]) c = sky.line[1];
    return c;
  };
  // 记号（碎光、碎草、小花）：格子按仰角一排排，每排一圈整数格；格里一个记号，以像素为单位
  const M = G.kind === "flat_sea" ? G.glints : G.kind === "meadow" ? G.tufts2d : null;
  const mk = M && { px: M.px ?? 0.0041, w: M.cellW, h: M.cellH, from: M.from, to: M.to, chance: M.chance, tuft: M.kind === "tuft", len: M.len ?? 4,
    lighter: M.color === "lighter", col: M.color === "lighter" ? null : hex(M.color), fl: M.flower ? M.flower.chance : 0, flCol: M.flower ? hex(M.flower.color) : null, flCen: M.flower ? hex(M.flower.center) : null };
  const marks = (az, e, base, lighter) => {
    const b = -e;
    if (!mk || b < mk.from || b > mk.to * (0.7 + 0.3 * h1i(az * 70) + 0.3 * h1i(az * 23 + 5))) return base;   // 只画地平线附近一窄条，末端狗啃
    const row = Math.floor(b / mk.h), eR = (row + 0.5) * mk.h;
    const n = Math.max(1, Math.floor(P * Math.cos(eR / s) / mk.w + 0.5)), u = (az + P / 2) / P * n, col = Math.floor(u);
    if (h2i(col, row) > mk.chance) return base;
    const lx = (u - col) * mk.w / mk.px, ly = (b - row * mk.h) / mk.px, gx = mk.w / mk.px, gy = mk.h / mk.px;
    const flower = h2i(col, row + 15000) < mk.fl;
    const sx = flower ? 3 : mk.tuft ? 5 : mk.len, sy = flower ? 3 : mk.tuft ? 2 : 1;
    const qx = Math.floor(lx - Math.floor(h2i(col, row + 5000) * Math.max(gx - sx - 1, 0))), qy = Math.floor(ly - Math.floor(h2i(col, row + 10000) * Math.max(gy - sy - 1, 0)));
    if (qx < 0 || qy < 0 || qx >= sx || qy >= sy) return base;
    const ink = mk.lighter ? lighter : mk.col;
    if (flower) return qx === 1 && qy === 1 ? mk.flCen : qx === 1 || qy === 1 ? mk.flCol : base;
    if (mk.tuft) return (qy === 0 ? qx === 1 || qx === 3 : qx === 0 || qx === 2 || qx === 4) ? ink : base;   // ʌʌ
    return ink;
  };
  // 地
  let groundAt;
  if (G.kind === "gradient") { const g = [hex(G.near), hex(G.far), G.span, G.gamma]; groundAt = (az, e) => mix(g[0], g[1], Math.pow(smooth(0, g[2], -e), g[3])); }
  else if (G.kind === "flat_sea") {
    const hb = G.horizon.band, hc = hex(G.horizon.color), below = G.bands.map((b) => b.below), bc = G.bands.map((b) => hex(b.color)), rest = hex(G.rest), sp = G.sparkle;
    const spc = sp ? hex(sp.color) : null;
    groundAt = (az, e) => {
      const b = -e;
      if (b < hb) return hc;
      let ib = below.length; for (let i = below.length - 1; i >= 0; i--) if (b < below[i]) ib = i;
      const c = ib < below.length ? bc[ib] : rest, up = ib === 0 ? hc : bc[ib - 1];   // up = 往地平线淡一级
      if (sp && b < sp.band && h2i(Math.floor(az * sp.freq[0]), Math.floor(e * sp.freq[1])) > sp.cut) return spc;
      return marks(az, e, c, up);
    };
  } else {
    const m = G, sea = hex(m.sea.color), far = hex(m.sea.farColor), spk = hex(m.sea.sparkleColor), shore = hex(m.shore.color), grass = hex(m.grass.color);
    groundAt = (az, e) => {
      const seaW = m.sea.width + m.sea.jitter * h1i(az * m.sea.jitterFreq);
      if (-e < seaW) return h2i(az * m.sea.sparkleFreq[0], e * m.sea.sparkleFreq[1]) > m.sea.sparkleCut ? spk : -e < m.sea.farBand ? far : sea;
      if (-e < seaW + m.shore.width + m.shore.jitter * h1i(az * m.shore.jitterFreq + 37)) return shore;
      return marks(az, e, grass, grass);
    };
  }
  const rim = G.rim ? [G.rim.top, G.rim.jag[0], G.rim.jag[1], G.rim.freq[0], G.rim.freq[1], hex(G.rim.color)] : null;
  // 云：一列（同一个方位）只查附近的几朵；仰角在云的上下界之外不查
  const clouds = C ? layout(C, Nc) : [], cc = C ? C.colors.map(hex) : [];   // [亮, 中, 暗]
  const L = [-0.6 / Math.hypot(0.6, 1), 1 / Math.hypot(0.6, 1)];
  let maxR = 0, eLo = Infinity, eHi = -Infinity;
  for (const cl of clouds) { eLo = Math.min(eLo, cl.e0); for (const c of cl.circ) { maxR = Math.max(maxR, c[2]); eHi = Math.max(eHi, c[1] + c[2] * Math.max(1, c[3] || 1)); } }
  const reach = C ? Math.max(C.litReach, C.midReach) * maxR : 0;
  const field = (x, y, near) => {   // 带符号的距离（< 0 = 在云里）、这一点归哪个圆（埋得最深的那个）的半径
    let d = 1e3, deep = 0, own = 0;
    for (const cl of near) {
      if (Math.abs(wrapC(x - cl.cx)) > cl.half + 0.05) continue;
      let dc = 1e3;
      for (const c of cl.circ) { const sy = c[3] > 0 ? c[3] : 1, dx = wrapC(x - c[0]), dy = (y - c[1]) / sy, di = (Math.hypot(dx, dy) - c[2]) * Math.min(sy, 1);
        if (di < dc) dc = di; if (-di > deep) { deep = -di; own = c[2] * Math.min(sy, 1); } }
      dc = Math.max(dc, cl.e0 - y);
      if (cl.top > 0) dc = Math.max(dc, y - cl.top - 0.004);
      if (dc < d) d = dc;
    }
    return [d, own];
  };
  const tone = (x, y, near) => {   // 2 亮、1 中、0 暗；不在云里 = −1（父亲光追：往光那边走多远 = 这一点归的那个圆的半径 × litReach / midReach）
    const [d, own] = field(x, y, near);
    if (d >= 0) return -1;
    if (field(x + L[0] * C.litReach * own, y + L[1] * C.litReach * own, near)[0] > 0) return 2;
    if (field(x + L[0] * C.midReach * own, y + L[1] * C.midReach * own, near)[0] > 0) return 1;
    return 0;
  };
  const glow = spec.glow ? { hs: spec.glow.halo.strength, hw: spec.glow.halo.width, hc: hex(spec.glow.halo.color), cw: spec.glow.core.width, cs: spec.glow.core.sharpness, cc: hex(spec.glow.core.color) } : null;

  const out = new Uint8ClampedArray(W * H * 4);
  const near = [];
  for (let col = 0; col < W; col++) {
    const ph = ((col + 0.5) / W - 0.5) * TAU, az = Math.atan2(-Math.cos(ph), Math.sin(ph)), x = az * s;
    near.length = 0;
    const xc = az * sc;   // 云的坐标
    for (const cl of clouds) if (Math.abs(wrapC(xc - cl.cx)) <= cl.half + 0.05 + reach) near.push(cl);
    for (let row = 0; row < H; row++) {
      const th = (row + 0.5) / H * Math.PI, ea = Math.PI / 2 - th, e = ea * s;   // ea = 真的仰角，e = 参考屏上的
      let c = ea >= 0 ? skyAt(e) : groundAt(x, e);
      if (rim && ea >= 0 && e < rim[0] + rim[1] * h1i(x * rim[3]) + rim[2] * h1i(x * rim[4])) c = rim[5];   // 云海的锯齿顶
      const ec = ea * sc;
      if (ea > 0 && near.length && ec >= eLo - 0.01 && ec <= eHi + reach) { const t = tone(xc, ec, near); if (t >= 0) c = cc[2 - t]; }
      if (glow) { const a = Math.abs(e); c = mix(c, glow.hc, glow.hs * Math.exp(-a / glow.hw)); c = mix(c, glow.cc, Math.exp(-Math.pow(a / glow.cw, glow.cs))); }
      const o = (row * W + col) * 4;
      out[o] = Math.round(c[0] * 255); out[o + 1] = Math.round(c[1] * 255); out[o + 2] = Math.round(c[2] * 255); out[o + 3] = 255;
    }
  }
  return out;
}
globalThis.PixelBackdrop = { bake, accepts, REF_RAD_PER_PX: REF };
})();
