// 涂装车间 · 像素天：一格一个颜色的像素画天空盒（照宝可梦绿宝石开场的海边草地、金版标题下面的云海那种画法；颜色、形状是 AI 照参考图挑的，待 user 调）。
// created 2026-12-15 by Claude Opus 5.5（屏幕和画风工单第 47 件；user 12-15「这个说不定也能生成一个天空盒子」「云海也留一个预设吧，这两个都要像素的」
//   「云你胆子大一点画高柱子也可以」「这些天空盒别人也能用」）。
// 和程序海天不同的地方：pixel = true —— 后端按屏幕的像素密度烘（画面中心一个屏幕像素 = 一格，user「也许还是1:1」）、最近邻取样，
// 输出的是显示用的 sRGB 颜色（不过色调映射、不当光照用），所以每一格都是调色板里的一个颜色。
// 坐标：y 朝上（实验室坐标）；az = 方位角、e = 仰角（弧度），云和地面的花纹都按角度 / 地面坐标定，大小不随分辨率变。
import type { EnvRecipe } from "./index.ts";

const COMMON = /* glsl */`
  const float PI = 3.14159265;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 rgb(int r, int g, int b) { return vec3(float(r), float(g), float(b)) / 255.0; }
  float wrapDx(float a, float b) { return mod(a - b + PI, 2.0 * PI) - PI; }
  // 一朵积云（第 i 格）：一排底下的圆 + 上面一排 + 有的往上摞成高柱子；返回有向距离（< 0 = 在云里），底是平的
  float cumulus(vec2 p, float i, float cw, float tallChance, float base) {
    float hs = h1(i + 0.31);
    if (hs < 0.22) return 1e3;                                  // 这一格没有云
    float cx = (i + 0.5 + (h1(i + 1.7) - 0.5) * 0.5) * cw;
    float w = cw * (0.28 + 0.32 * h1(i + 2.9));
    float e0 = base + 0.03 * h1(i + 4.3);
    float dx = wrapDx(p.x, cx), d = 1e3;
    for (int k = 0; k < 5; k++) { float fk = float(k); float r = w * (0.26 + 0.14 * h1(i * 7.0 + fk)); d = min(d, length(vec2(dx - (fk - 2.0) * w * 0.3, p.y - e0 - r * 0.35)) - r); }
    for (int k = 0; k < 3; k++) { float fk = float(k); float r = w * (0.24 + 0.1 * h1(i * 11.0 + fk)); d = min(d, length(vec2(dx - (fk - 1.0) * w * 0.26, p.y - e0 - w * 0.42)) - r); }
    if (h1(i + 8.8) < tallChance) {                             // 高柱子：一串圆往上摞，越高越细一点、左右轻轻晃
      float n = 3.0 + floor(4.0 * h1(i + 9.9));
      for (int k = 0; k < 7; k++) { float fk = float(k); if (fk >= n) break; float r = w * (0.34 - 0.025 * fk); d = min(d, length(vec2(dx - sin(fk * 1.7 + i) * w * 0.12, p.y - e0 - w * 0.55 - fk * w * 0.42)) - r); }
    }
    return max(d, e0 - p.y);
  }
  float clouds(vec2 p, float tallChance, float base) {
    const float N = 26.0; float cw = 2.0 * PI / N, c = floor(p.x / cw), d = 1e3;
    for (int j = -2; j <= 2; j++) { float i = mod(c + float(j), N); d = min(d, cumulus(p, i, cw, tallChance, base)); }
    return d;
  }
  // 云的三档：受光的边（往左上挪一点就出了云）= 白；往左上挪远一点还在云里 = 背光的淡紫；底下一条 = 深一档的紫
  vec3 cloudShade(vec2 p, float tallChance, float base, vec3 lit, vec3 mid, vec3 dark) {
    vec2 L = normalize(vec2(-0.6, 1.0));
    if (clouds(p + L * 0.006, tallChance, base) > 0.0) return lit;
    if (clouds(p + L * 0.03, tallChance, base) > 0.0) return mid;
    return dark;
  }`;

/** 海边草地：浅蓝天（越近地平线越白，一档一档的）、积云（有的摞成高柱子）、地平线一道白、一条海、草地（远处平涂，近处一簇簇草）。 */
export const PIXEL_MEADOW: EnvRecipe = {
  kind: "env", name: "像素 · 海边草地", source: "照宝可梦绿宝石开场的海边草地画（参考图 user 12-15 给的）", fn: "envPixelMeadow", pixel: true,
  glsl: COMMON + /* glsl */`
  vec3 envPixelMeadow(vec3 d, vec3 sunDir) {
    float az = atan(d.z, d.x), e = asin(clamp(d.y, -1.0, 1.0));
    vec2 p = vec2(az, e);
    if (e > 0.0) {
      vec3 c = e > 0.42 ? rgb(104, 192, 248) : e > 0.2 ? rgb(120, 200, 248) : e > 0.09 ? rgb(136, 208, 248) : e > 0.04 ? rgb(168, 220, 248) : e > 0.015 ? rgb(196, 232, 248) : rgb(224, 244, 248);
      if (e < 0.004) c = rgb(248, 248, 248);                                       // 地平线那一道白
      if (clouds(p, 0.3, 0.02) < 0.0) c = cloudShade(p, 0.3, 0.02, rgb(248, 248, 248), rgb(232, 228, 248), rgb(208, 200, 236));
      return c;
    }
    float sea = 0.022 + 0.004 * h1(floor(az * 90.0));                             // 海的宽窄，近岸那条边一格一格地错
    if (-e < sea) {
      vec3 c = rgb(104, 144, 232);
      if (-e < 0.003) c = rgb(184, 208, 248);                                     // 远处亮一档
      float sp = h2(vec2(floor(az * 220.0), floor(e * 900.0)));
      if (sp > 0.93) c = rgb(144, 176, 240);                                       // 波光
      return c;
    }
    vec2 g = d.xz / max(-d.y, 1e-4);                                               // 投到眼睛下面一个单位的地面上：近处大、远处小
    float edge = sea + 0.006 + 0.004 * h1(floor(az * 160.0));
    if (-e < edge) return rgb(176, 224, 104);                                      // 岸边一圈亮草
    vec3 c = rgb(128, 168, 112);
    float dist = length(g);
    if (dist < 18.0) {                                                             // 近处的草簇（远了会碎成噪点，就平涂）
      vec2 t = g * 1.6, cell = floor(t), f = fract(t);
      if (h2(cell) > 0.62) {
        bool tuft = (f.y > 0.35 && f.y < 0.55 && (abs(f.x - 0.3) < 0.06 || abs(f.x - 0.5) < 0.06 || abs(f.x - 0.7) < 0.06)) || (f.y > 0.48 && f.y < 0.58 && abs(f.x - 0.5) < 0.26);
        if (tuft) c = rgb(104, 144, 96);
      }
    }
    return c;
  }`,
};

/** 云海：深一点的蓝天（一档一档）、几根从云海里冒出来的高柱子；地平线以下整个是云海（一层层鼓起来的云团，受光的顶白、缝里淡紫）。 */
export const PIXEL_CLOUD_SEA: EnvRecipe = {
  kind: "env", name: "像素 · 云海", source: "照宝可梦金版标题画面下面那片云海画（参考图 user 12-15 给的）", fn: "envPixelCloudSea", pixel: true,
  glsl: COMMON + /* glsl */`
  vec3 envPixelCloudSea(vec3 d, vec3 sunDir) {
    float az = atan(d.z, d.x), e = asin(clamp(d.y, -1.0, 1.0));
    vec2 p = vec2(az, e);
    float top = 0.012 + 0.012 * h1(floor(az * 40.0)) + 0.006 * h1(floor(az * 130.0));   // 云海顶上那条起伏的边
    if (e > top) {
      vec3 c = e > 0.45 ? rgb(72, 128, 232) : e > 0.25 ? rgb(88, 144, 240) : e > 0.12 ? rgb(112, 168, 248) : e > 0.05 ? rgb(144, 192, 248) : rgb(184, 216, 248);
      if (clouds(p, 0.85, 0.0) < 0.0) c = cloudShade(p, 0.85, 0.0, rgb(255, 255, 255), rgb(224, 228, 248), rgb(192, 200, 240));
      return c;
    }
    if (e > 0.0) return rgb(248, 248, 255);                                         // 远处的云海顶
    vec2 g = d.xz / max(-d.y, 1e-4);
    float dist = length(g);
    if (dist > 40.0) return rgb(240, 244, 255);                                    // 太远：平涂
    vec2 t = g * 0.9, cell = floor(t), f = fract(t) - 0.5;
    f += (vec2(h2(cell), h2(cell + 7.3)) - 0.5) * 0.3;
    float r = 0.36 + 0.14 * h2(cell + 3.1), q = length(f);
    if (q < r) {                                                                   // 一团云：左上受光
      vec2 L = normalize(vec2(-0.6, -0.8));
      float lit = dot(f / r, L);
      return lit > 0.35 ? rgb(255, 255, 255) : lit > -0.25 ? rgb(236, 238, 252) : rgb(208, 212, 244);
    }
    return rgb(184, 192, 236);                                                     // 团和团之间的缝
  }`,
};

/** Y2K 银白（NDS）：白到银蓝的平滑渐变天、地平线一道白光（上下带一圈淡青的晕）、淡银灰的地面（离地平线越远越深）。
 *  NDS 是 18 位色，系统菜单那一代是平滑渐变，不是像素画的一档档色带（user 12-15「nds你确定是banding而不是gradient？」）：
 *  这里输出连续的颜色，量化交给设备的色深。没有云、没有噪声、地面不画花纹（天空盒在无限远，地上画格子会和场景的网格对不上）。 */
export const PIXEL_Y2K_SILVER: EnvRecipe = {
  kind: "env", name: "像素 · Y2K 银白", source: "照 2000 年代中期掌机开机画面、系统菜单那种银白（屏幕和画风工单第 48 件、天空盒工单第 9 件；user「nds可以照着y2k银白这个方向」）", fn: "envPixelY2kSilver", pixel: true,
  glsl: COMMON + /* glsl */`
  vec3 envPixelY2kSilver(vec3 d, vec3 sunDir) {
    float e = asin(clamp(d.y, -1.0, 1.0)), a = abs(e);
    if (a < 0.006) return rgb(255, 255, 255);                                      // 地平线那一道白光
    float glow = exp(-a / 0.025);                                                    // 贴着地平线的淡青晕
    vec3 c = e > 0.0
      ? mix(rgb(242, 246, 251), rgb(168, 184, 210), pow(smoothstep(0.0, 1.4, e), 0.7))   // 天：近地平线白 → 头顶银蓝
      : mix(rgb(230, 234, 240), rgb(172, 180, 194), pow(smoothstep(0.0, 1.2, a), 0.6));  // 地：远处亮 → 脚下深一点的银灰
    return mix(c, rgb(226, 242, 250), glow * 0.8);
  }`,
};
