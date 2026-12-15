// pixel-sky/generator.js —— 像素天的数据协议和生成器：一个天 = 一份数据（JSON 那样的对象），生成器把它拼成一段 GLSL（配方）。
// created 2026-12-15 by Claude Opus 5.5（像素天空盒实验室；交接 = 三维仓 ai-docs/20261215-pixel-sky-lab-handoff.md；user「全量的参数都可以调，让那个agent设计一个数据驱动的协议」
//   「不止这些，全量，到时候云海，草原，海岛，海，都可以配置」；归 Shader 实验室、在这边复制一份 = user 12-15「我是建议在那边复制vendor一份，不移除我们的，以后拷回去」）。
// 来历：三维仓分支 pixel-sky-lab 的 src/minccino/paintshop/pixel-sky-spec.ts（TS，去掉类型）；三维 main 上的 pixel-sky.ts 没动。拷回三维 = 把这里的改动搬回那个 TS 文件。
// 普通 <script>：挂在 globalThis.PixelSky 上（双击 index.html 就能开）。
// v0.2.0 起：柱子云 + 海（深蓝的海路、夏天的海岛）不走这里，走 cloud-model.js（JS 布置）+ world.js（一段固定的 shader）；这里只剩草原、云海、Y2K 拼 GLSL 的那条路。
// 下面的协议里 pillar、ocean、contrail 那几段照旧是数据的样子（world.js 读）；另外多了 eyeHeight（米，默认 1.6）、clouds.seed、clouds.cloudBase（米，默认 1000）、clouds.placement（cloud-model.js 文件头），ground.tileSize 改成米。
//
// 配方 = { kind: "env", name, source, fn, glsl, pixel: true }：glsl 里定义 vec3 fn(vec3 dir, vec3 sunDir)，dir 是 y 朝上的方向，交显示用的 sRGB（每一格是色板里的一个颜色）。
//
// ── 一个天的数据（SkySpec）──  角度都是弧度，除非字段名写着 Deg；颜色都是 "#rrggbb"；地面、云底按「眼睛离那个平面一个单位」投。
// { name, source,
//   sky:    { kind: "bands", bands: [{ above: 仰角, color }…从上往下], rest: 最后一档, line?: { below, color } 地平线那一道 }
//         | { kind: "gradient", from: 地平线色, to: 头顶色, span: 多高到头, gamma }
//   clouds?:{ kind: "classic", coverage 0..1, count 一圈几格, tallChance, base 云底仰角, colors: [受光, 中间, 暗面], litReach, midReach（往左上挪多远还出云）}
//         | { kind: "pillar", coverage, towerChance, growth: [最少节, 最多节], tropopause 对流层顶（云底 = 1）, bigShare, neck: thin|fat|twin, anvil 0..1, anvilSkew −1..1,
//             litCut, midCut（法线·光的两道门槛）, heightRamp 越高越亮, hazeDistance 比这远的暗部提成中间色,
//             3D（三维 v0.23.176–178 搬来，2026-12-15 user「A. 搬家，从现在起在实验室里改」）：baseSpread 底座铺多宽、baseFront 前排往前、baseWidth / baseDepth 底座椭球沿 x / z 拉长、
//             splitRadius 大于这个的球拆成分形（只一层、子球 0.2～0.6 倍）、childSmear 子球法线往父亲混、branchSmear 茎 / 团 / 底座法线往树枝 / 中轴线混、
//             anvilWidth / anvilDepth 砧沿 x / z 拉长（方向模式下 z 再乘 1 + |cos Δ风|）、cloudNear / cloudFar 云的距离（对数分布；云底高 = 1）,
//             云底 = 影子：按交点正上方的厚度（0 = 薄、1 = 到对流层顶）分档——< baseThin 中间色、< baseThick 暗面、再厚 = colors[3] 最深（没写 = 暗面）,
//             light: { mode: pseudo|directional, sunAzDeg, sunElevationDeg, windAzDeg }, colors: [受光, 中间, 暗面], contrail?: { tilt, az, from, to }（度）}
//   ground: { kind: "meadow", sea: { width, jitter, jitterFreq, color, farBand, farColor, sparkleFreq: [横, 竖], sparkleCut, sparkleColor },
//             shore: { width, jitter, jitterFreq, color }, grass: { color, tuftColor, tuftScale, tuftChance, tuftFar } }
//         | { kind: "cloudSea", edge: { base, a1, f1, a2, f2 }, topColor, farColor, farDistance, scale, jitter, radius, radiusJitter, light: [x, y], litCut, midCut, colors: [亮, 中, 暗], gapColor }
//         | { kind: "ocean", horizon: { band, color }, bands: [{ below: 俯角, color }…从远到近], rest, sparkle: { band, freq: [横, 竖], cut, color },
//             pattern: { kind: "tile", rows: 16 行 × 16 列（L 浅 W 白 D 深 . 透明）, darkUnder?: [dx, dy] } | { kind: "voronoi", cellLight, cellWeak, width } | { kind: "waves", layers: [{ A, lambda, P, phase?, width?, ink? }] },
//             tileSize 一块图块在海面上多大, mip: { axis: min|max, power, target, step }, ink: { light, white, darkFactor, weakMix } }
//         | { kind: "gradient", near: 地平线色, far: 脚下色, span, gamma }
//   glow?:  { halo: { color, strength, width }, core: { color, width, sharpness } } 地平线的柔光，盖在天和地上 }
//
// 方向模式（交接第三节，user「方向就是伪方向乘个三角函数」）：只管 pillar 云。pseudo = 光、高空风固定在每朵云身上（光永远左上偏前，砧照 anvilSkew）；
// directional = 太阳、风有真实的方位角。Δ = 太阳（风）方位 − 这朵云的方位：光在云的板上横向 ∝ sin Δ、朝着看的人 ∝ −cos Δ（太阳在看的人背后 = 顺光）；
// 砧和脖子的偏向 = |anvilSkew| × sin Δ（风朝着或背着看的人吹 = 看上去对称）。方位角 az = atan(dir.z, dir.x)，往右转 az 变大。
// pseudo 的光照 = directional 里 Δ = −143°、仰角 41° 的那一朵。
//
// 规矩（三维仓天空盒工单第一节、交接第四节）：像素画风 = unlit + toon + 描边，光照是画的假光照；细节不比一个屏幕像素小；守色板；一次改一样、和上一版并排看。
(function () {
"use strict";
const SKY_ENUMS = { neck: ["thin", "fat", "twin"], mode: ["pseudo", "directional"], axis: ["min", "max"] };
const n = (x) => {
  if (!Number.isFinite(x)) throw new Error(`像素天的参数不是有限的数：${x}`);
  const s = String(x);
  return /[.e]/.test(s) ? s : s + ".0";
};
const rgb = (hex) => {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error(`像素天的颜色要写成 #rrggbb：${hex}`);
  const v = parseInt(hex.slice(1), 16);
  return `rgb(${v >> 16 & 255}, ${v >> 8 & 255}, ${v & 255})`;
};
const COMMON = (
  /* glsl */
  `
  const float PI = 3.14159265;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 rgb(int r, int g, int b) { return vec3(float(r), float(g), float(b)) / 255.0; }
  float wrapDx(float a, float b) { return mod(a - b + PI, 2.0 * PI) - PI; }
`
);
function skyExpr(s) {
  if (s.kind === "gradient") return `mix(${rgb(s.from)}, ${rgb(s.to)}, pow(smoothstep(0.0, ${n(s.span)}, e), ${n(s.gamma)}))`;
  return s.bands.map((b) => `e > ${n(b.above)} ? ${rgb(b.color)} : `).join("") + rgb(s.rest);
}
const classicCloudsGlsl = (k) => (
  /* glsl */
  `
  float cumulus(vec2 p, float i, float cw, float tallChance, float base) {
    float hs = h1(i + 0.31);
    if (hs < ${n(1 - k.coverage)}) return 1e3;
    float cx = (i + 0.5 + (h1(i + 1.7) - 0.5) * 0.5) * cw;
    float w = cw * (0.28 + 0.32 * h1(i + 2.9));
    float e0 = base + 0.03 * h1(i + 4.3);
    float dx = wrapDx(p.x, cx), d = 1e3;
    for (int k = 0; k < 5; k++) { float fk = float(k); float r = w * (0.26 + 0.14 * h1(i * 7.0 + fk)); d = min(d, length(vec2(dx - (fk - 2.0) * w * 0.3, p.y - e0 - r * 0.35)) - r); }
    for (int k = 0; k < 3; k++) { float fk = float(k); float r = w * (0.24 + 0.1 * h1(i * 11.0 + fk)); d = min(d, length(vec2(dx - (fk - 1.0) * w * 0.26, p.y - e0 - w * 0.42)) - r); }
    if (h1(i + 8.8) < tallChance) {
      float n = 3.0 + floor(4.0 * h1(i + 9.9));
      for (int k = 0; k < 7; k++) { float fk = float(k); if (fk >= n) break; float r = w * (0.34 - 0.025 * fk); d = min(d, length(vec2(dx - sin(fk * 1.7 + i) * w * 0.12, p.y - e0 - w * 0.55 - fk * w * 0.42)) - r); }
    }
    return max(d, e0 - p.y);
  }
  float clouds(vec2 p, float tallChance, float base) {
    const float N = ${n(k.count)}; float cw = 2.0 * PI / N, c = floor(p.x / cw), d = 1e3;
    for (int j = -2; j <= 2; j++) { float i = mod(c + float(j), N); d = min(d, cumulus(p, i, cw, tallChance, base)); }
    return d;
  }
  vec3 cloudShade(vec2 p, float tallChance, float base, vec3 lit, vec3 mid, vec3 dark) {
    vec2 L = normalize(vec2(-0.6, 1.0));
    if (clouds(p + L * ${n(k.litReach)}, tallChance, base) > 0.0) return lit;
    if (clouds(p + L * ${n(k.midReach)}, tallChance, base) > 0.0) return mid;
    return dark;
  }`
);
const cloudsGlsl = (k) => !k ? "" : classicCloudsGlsl(k);
const cloudsInSky = (k) => !k ? "" : `      if (clouds(p, ${n(k.tallChance)}, ${n(k.base)}) < 0.0) c = cloudShade(p, ${n(k.tallChance)}, ${n(k.base)}, ${rgb(k.colors[0])}, ${rgb(k.colors[1])}, ${rgb(k.colors[2])});`;
const withDarkUnder = (tile, dx, dy) => tile.map((row, y) => [...row].map((c, x) => {
  if (c !== ".") return c;
  const src = tile[(y - dy + 16) % 16][(x - dx + 16) % 16];
  return src === "L" ? "D" : ".";
}).join(""));
function groundGlsl(g) {
  if (g.kind === "meadow") return { decl: "", skyFloor: "0.0", body: (
    /* glsl */
    `
    float sea = ${n(g.sea.width)} + ${n(g.sea.jitter)} * h1(floor(az * ${n(g.sea.jitterFreq)}));
    if (-e < sea) {
      vec3 c = ${rgb(g.sea.color)};
      if (-e < ${n(g.sea.farBand)}) c = ${rgb(g.sea.farColor)};
      float sp = h2(vec2(floor(az * ${n(g.sea.sparkleFreq[0])}), floor(e * ${n(g.sea.sparkleFreq[1])})));
      if (sp > ${n(g.sea.sparkleCut)}) c = ${rgb(g.sea.sparkleColor)};
      return c;
    }
    vec2 g = d.xz / max(-d.y, 1e-4);
    float edge = sea + ${n(g.shore.width)} + ${n(g.shore.jitter)} * h1(floor(az * ${n(g.shore.jitterFreq)}));
    if (-e < edge) return ${rgb(g.shore.color)};
    vec3 c = ${rgb(g.grass.color)};
    float dist = length(g);
    if (dist < ${n(g.grass.tuftFar)}) {
      vec2 t = g * ${n(g.grass.tuftScale)}, cell = floor(t), f = fract(t);
      if (h2(cell) > ${n(1 - g.grass.tuftChance)}) {
        bool tuft = (f.y > 0.35 && f.y < 0.55 && (abs(f.x - 0.3) < 0.06 || abs(f.x - 0.5) < 0.06 || abs(f.x - 0.7) < 0.06)) || (f.y > 0.48 && f.y < 0.58 && abs(f.x - 0.5) < 0.26);
        if (tuft) c = ${rgb(g.grass.tuftColor)};
      }
    }
    return c;`
  ) };
  if (g.kind === "cloudSea") return { decl: "", skyFloor: `${n(g.edge.base)} + ${n(g.edge.a1)} * h1(floor(az * ${n(g.edge.f1)})) + ${n(g.edge.a2)} * h1(floor(az * ${n(g.edge.f2)}))`, body: (
    /* glsl */
    `
    if (e > 0.0) return ${rgb(g.topColor)};
    vec2 g = d.xz / max(-d.y, 1e-4);
    float dist = length(g);
    if (dist > ${n(g.farDistance)}) return ${rgb(g.farColor)};
    vec2 t = g * ${n(g.scale)}, cell = floor(t), f = fract(t) - 0.5;
    f += (vec2(h2(cell), h2(cell + 7.3)) - 0.5) * ${n(g.jitter)};
    float r = ${n(g.radius)} + ${n(g.radiusJitter)} * h2(cell + 3.1), q = length(f);
    if (q < r) {
      vec2 L = normalize(vec2(${n(g.light[0])}, ${n(g.light[1])}));
      float lit = dot(f / r, L);
      return lit > ${n(g.litCut)} ? ${rgb(g.colors[0])} : lit > ${n(g.midCut)} ? ${rgb(g.colors[1])} : ${rgb(g.colors[2])};
    }
    return ${rgb(g.gapColor)};`
  ) };
  if (g.kind === "gradient") return { decl: "", skyFloor: "0.0", body: `
    return mix(${rgb(g.near)}, ${rgb(g.far)}, pow(smoothstep(0.0, ${n(g.span)}, abs(e)), ${n(g.gamma)}));` };
  throw new Error(`生成器不认识这种地面：${g.kind}（海走 world.js）`);
}
const glowGlsl = (gl) => !gl ? "" : `
    { float a = abs(e);                                                            // 地平线的柔光：外圈宽的晕、里面窄的光，都是平滑衰减
      c = mix(c, ${rgb(gl.halo.color)}, ${n(gl.halo.strength)} * exp(-a / ${n(gl.halo.width)}));
      c = mix(c, ${rgb(gl.core.color)}, exp(-pow(a / ${n(gl.core.width)}, ${n(gl.core.sharpness)}))); }`;
function skyRecipe(spec, fn = "envPixelSky") {
  if (spec.clouds && spec.clouds.kind === "pillar") throw new Error("柱子云的天走 world.js（JS 布置、固定的 shader），不拼 GLSL");
  const g = groundGlsl(spec.ground);
  const line = spec.sky.kind === "bands" && spec.sky.line ? `      if (e < ${n(spec.sky.line.below)}) c = ${rgb(spec.sky.line.color)};
` : "";
  const glsl = COMMON + cloudsGlsl(spec.clouds) + g.decl + /* glsl */
  `
  vec3 ${fn}Ground(vec3 d, float az, float e, vec2 gAll, vec2 fwG) {${g.body}
  }
  vec3 ${fn}(vec3 d, vec3 sunDir) {
    float az = atan(d.z, d.x), e = asin(clamp(d.y, -1.0, 1.0));
    vec2 gAll = d.xz / max(-d.y, 1e-3), fwG = fwidth(gAll);                        // 一个像素在地面上盖住多大（在任何分支之前求导）
    vec2 p = vec2(az, e);
    vec3 c;
    if (e > ${g.skyFloor}) {
      c = ${skyExpr(spec.sky)};
${line}${cloudsInSky(spec.clouds)}
    } else c = ${fn}Ground(d, az, e, gAll, fwG);${glowGlsl(spec.glow)}
    return c;
  }`;
  return { kind: "env", name: spec.name, source: spec.source, fn, glsl, pixel: true };
}
const root = globalThis;
const PS = root.PixelSky || (root.PixelSky = {});
Object.assign(PS, { SKY_ENUMS, withDarkUnder, skyRecipe, skies: PS.skies || {} });
/** 登记一个天：spec = 数据（会被生成器拼成配方）；或者 { raw: { name, source, fn, glsl } } = 写死的一段 GLSL（原版那种，不参数化）。 */
PS.sky = (id, spec) => { PS.skies[id] = spec; };
})();
