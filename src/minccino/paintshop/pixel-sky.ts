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
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);   // 值噪声（0..1）
    return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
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

/** Y2K 银白（NDS）：白到银蓝的平滑渐变天、地平线一道柔光（窄的白光外面一圈宽的淡青晕，没有硬边）、淡银灰的地面（离地平线越远越深）。
 *  NDS 是 18 位色，系统菜单那一代是平滑渐变，不是像素画的一档档色带（user 12-15「nds你确定是banding而不是gradient？」）：
 *  这里输出连续的颜色，量化交给设备的色深。没有云、没有噪声、地面不画花纹（天空盒在无限远，地上画格子会和场景的网格对不上）。 */
export const PIXEL_Y2K_SILVER: EnvRecipe = {
  kind: "env", name: "像素 · Y2K 银白", source: "照 2000 年代中期掌机开机画面、系统菜单那种银白（屏幕和画风工单第 48 件、天空盒工单第 9 件；user「nds可以照着y2k银白这个方向」）", fn: "envPixelY2kSilver", pixel: true,
  glsl: COMMON + /* glsl */`
  vec3 envPixelY2kSilver(vec3 d, vec3 sunDir) {
    float e = asin(clamp(d.y, -1.0, 1.0)), a = abs(e);
    vec3 c = e > 0.0
      ? mix(rgb(242, 246, 251), rgb(168, 184, 210), pow(smoothstep(0.0, 1.4, e), 0.7))   // 天：近地平线白 → 头顶银蓝
      : mix(rgb(230, 234, 240), rgb(172, 180, 194), pow(smoothstep(0.0, 1.2, a), 0.6));  // 地：远处亮 → 脚下深一点的银灰
    // 地平线的光：没有硬边（user 12-15「白条加一点bloom，不要这么生硬像是屏幕坏了」）——外圈一层宽的淡青晕，里面一层窄的白光，都是平滑衰减
    c = mix(c, rgb(226, 242, 250), 0.75 * exp(-a / 0.05));
    c = mix(c, rgb(255, 255, 255), exp(-pow(a / 0.012, 1.4)));
    return c;
  }`,
};

/** 深蓝的海路（12-15 由「启程的海」改名，user「深蓝的海路 好，用这个，暗示宝可梦」）：天原样抄「启程的草原」（积云、一档档的浅蓝）；地平线以下整个是海——越近越深的几档蓝（远处映着天、亮；脚下看进水里、深），
 *  地平线一道亮边带闪光，近处的浪花是一块 16×16 的图块平铺在海面上（mode 7 那种平面贴图，跟着透视走），远了只剩平涂。 */
/** 海面上平铺的一块图块：16 行 × 16 列的字，L = 浅蓝、W = 白、D = 深一档的蓝、. = 透明（user 12-15「浪花改成用一个mode 5 overlay上去」「tile的东西也许不对……再尝试几个」）。 */
export type OceanTile = readonly string[];
/** 现在用的图块：两道错开的短浪花，下面浅蓝、顶上白。 */
export const OCEAN_TILE_DASHES: OceanTile = [
  "................", "................", "..WWW...........", ".LLLLLL.........",
  "................", "................", "................", "................",
  "................", "................", "..........WWW...", ".........LLLLLL.",
  "................", "................", "................", "................",
];
/** 照宝可梦的水面量出来的图块：每块一个月牙——上尖、往下变粗、底部拐向右，尾巴越过右边、从左下角绕回来（平铺时接成一道道弯）。
 *  量法：user 12-15 发的截图（一块 24×24，16 像素的图块放大 1.5 倍），按面积缩回 16×16、过半算线（user「每个tile一个月牙，然后会画到uv wrap里面」）。 */
export const OCEAN_TILE_CRESCENT: OceanTile = [
  "..L.............", "..L.............", "...L............", "...LL...........",
  "....LL..........", "....LL..........", "....LLL.........", "....LLLL........",
  "....LLLL........", "....LLLLL.......", ".....LLLLLL.....", ".....LLLLLLLL...",
  "......LLLLLLLLL.", "L........LLLLLLL", "LL.............L", ".LL.............",
];
/** 把一块图块挪开 (dx, dy) 当成深一档的一层垫在下面（浅的盖住深的；user 12-15「下面加一个深的试一下。要错开」）。 */
export const withDarkUnder = (tile: OceanTile, dx: number, dy: number): OceanTile => tile.map((row, y) => [...row].map((c, x) => {
  if (c !== ".") return c;
  const src = tile[(y - dy + 16) % 16]![(x - dx + 16) % 16];
  return src === "L" ? "D" : ".";
}).join(""));
const tileMask = (tile: OceanTile, ch: string): string => tile.map((row) => [...row].reduce((m, c, x) => (c === ch ? m | (1 << x) : m), 0)).join(", ");
/** 照一块图块做「海」的配方：天抄启程的草原，海面上平铺这块图块（mode 7 那种平面贴图：跟着透视走、最近邻取样）。
 *  size = 一块图块在海面上多大（眼睛离海面 1）。 */
/** 海面的花纹：一块图块平铺，或者一段 GLSL（\`int wave(ivec2 q)\`：q = 海面上的第几个像素，整片连续；交 0 = 透明、1 = 浅蓝、2 = 白、3 = 深一档、4 = 很弱的减淡）。 */
export type OceanPattern = { readonly tile: OceanTile } | { readonly glsl: string };
const patternGlsl = (pat: OceanPattern): string => "glsl" in pat ? pat.glsl : /* glsl */`
    const int WAVE_L[16] = int[16](${tileMask(pat.tile, "L")});
    const int WAVE_W[16] = int[16](${tileMask(pat.tile, "W")});
    const int WAVE_D[16] = int[16](${tileMask(pat.tile, "D")});
    int wave(ivec2 q) {
      ivec2 t = ivec2(q.x & 15, q.y & 15);
      return ((WAVE_W[t.y] >> t.x) & 1) == 1 ? 2 : ((WAVE_L[t.y] >> t.x) & 1) == 1 ? 1 : ((WAVE_D[t.y] >> t.x) & 1) == 1 ? 3 : 0;
    }`;
/** 海面 mipmap 的放大：axis = 按一个像素盖住的海面哪个方向量（max = 沿视线、min = 横向），power = α（放大倍数 = 盖住几格的 α 次方）。
 *  默认 = 横向、α = 1（user 12-15「横向a=1好」）：一个像素落在海面上的脚印横向宽 ≈ r·Δθ、沿视线长 ≈ (1 + r²)·Δθ；按横向放大 =
 *  屏幕上浪的横向宽度不变、高度按 1/r 变扁（水平面的透视缩短），远处成一道道横着的闪光。显卡的各向异性 mipmap 也按短边选层级，
 *  再沿长边多取几次平均；这里不平均、直接最近邻，颜色守在色板里。试过的：沿视线 α = 1（平方律，远处大色块）、0.7、0.5（碎）。 */
export interface OceanMip { readonly axis: "max" | "min"; readonly power: number }
export const oceanRecipe = (pattern: OceanTile | OceanPattern, size = 1.5, fn = "envPixelOcean", mip: OceanMip = { axis: "min", power: 1 }, palette: OceanPalette = OCEAN_PALETTE_MEADOW, name = "像素 · 海"): EnvRecipe => oceanFrom(Array.isArray(pattern) ? { tile: pattern as OceanTile } : pattern as OceanPattern, size, fn, mip, palette, name);
/** 海的一套颜色（都是 "#rrggbb"）：天从头顶到地平线六档、地平线那一道、云三档（受光 / 中间 / 暗面）、
 *  海的地平线亮边、海从远到近六档、远处的闪光、海面花纹的浅色和白色（深一档 = 底色 × 0.86；弱的减淡 = 往浅色混 30%）。 */
/** 一个天的云长什么样（user 12-15「另外的场景我们加一个可以条云的垂直生长和云的coverage」）：coverage = 天上多少格有云（0..1）；
 *  towerChance = 有云的格里多少朵长成柱子；growth = 柱子长几节 [最少, 最多]；tropopause = 对流层顶的高度（云底高 = 1），塔长到这里削平、摊成砧。
 *  地平线、头顶的云以后另说。 */
export interface OceanCloudShape { readonly coverage: number; readonly towerChance: number; readonly growth: readonly [number, number]; readonly tropopause: number;
  /** 多少比例的云按云量放大（0..1） */ readonly bigShare: number; /** 第一个脖子：细 / 胖 / 两股上升气流 */ readonly neck: "thin" | "fat" | "twin"; /** 砧伸多长（0..1） */ readonly anvil: number; /** 砧的偏向 −1..1：−1 = 全往左伸、0 = 对称、+1 = 全往右伸（符号 = 高空风往哪吹） */ readonly anvilSkew: number }
export const CLOUD_SHAPE_DEFAULT: OceanCloudShape = { coverage: 0.78, towerChance: 0.3, growth: [2, 4], tropopause: 22, bigShare: 0.25, neck: "fat", anvil: 0.5, anvilSkew: -0.75 };   // 胖脖子（user 12-15「胖脖子好」）
export interface OceanPalette {
  readonly sky: readonly [string, string, string, string, string, string]; readonly skyHorizon: string;
  readonly cloud: readonly [string, string, string]; readonly cloudShape?: OceanCloudShape;
  readonly seaHorizon: string; readonly sea: readonly [string, string, string, string, string, string]; readonly sparkle: string;
  readonly waveLight: string; readonly waveWhite: string;
  /** 航迹云（可选）：天球上一段大圆弧。tilt = 那个大圆最高升到多少度；az = 它从哪个方位升起（度）；from / to = 弧上从哪到哪（度，0 = 地平线、90 = 最高点）；
   *  头在 to 那一端，往 from 那一端变宽变淡、被侵蚀噪声啃散；一粗一细两条平行的尾迹；颜色用云的三档（航迹云也是云，统一好调；user 12-15「可以复用云的颜色，统一好调」「航迹云也是云」）
   *  （user 12-15「夏天的海岛先整一个航迹云」「应该没那么实，然后能不能一粗一细能隐隐约约看出……也许我们和云一样需要色板……也许用一个corrotion噪音」）。 */
  readonly contrail?: { readonly tilt: number; readonly az: number; readonly from: number; readonly to: number };
}
/** 航迹云的 GLSL（插在天的分支里、云之前：高空的航迹云被积云挡住）。芯 = 白，外圈 = 云的中间色，守在色板里。 */
const contrailGlsl = (k: NonNullable<OceanPalette["contrail"]>, cloud: OceanPalette["cloud"]): string => {
  const r = Math.PI / 180, tilt = k.tilt * r, az = k.az * r;
  const n = [-Math.sin(tilt) * Math.cos(az + Math.PI / 2), Math.cos(tilt), -Math.sin(tilt) * Math.sin(az + Math.PI / 2)];
  const f = (x: number) => x.toFixed(5);
  // 粒子特效（user 12-15「还是觉得碎，用粒子特效试一下呢？」）：沿弧每隔 SP 发射一团烟，年龄 = 离头多远；
  // 越老越大、越淡（三档色板从亮到淡）、位置抖得越开、掉得越多。每团是实心的圆，中心亮一档；重叠时年轻（亮）的盖住老的。
  // 两个发射器 = 一粗一细两条尾迹。一团最小也有一像素，尾巴上的团有好几像素，不碎。
  return /* glsl */`
      {                                                                            // 航迹云
        vec3 kn = vec3(${f(n[0]!)}, ${f(n[1]!)}, ${f(n[2]!)});
        vec3 ku = vec3(${f(Math.cos(az))}, 0.0, ${f(Math.sin(az))});              // 弧上 0° = 方位 az 的地平线
        vec3 kv = cross(ku, kn);                                                 // 朝上（叉乘顺序反了弧就画到地下去了）
        float kphi = atan(dot(d, kv), dot(d, ku)), ks = asin(clamp(dot(d, kn), -1.0, 1.0));   // 沿弧的角、离大圆的有符号角距
        float k0 = ${f(k.from * r)}, k1 = ${f(k.to * r)};
        const float SP = 0.0045;                                                   // 发射间距（弧度，约一像素）
        if (kphi > k0 - 0.05 && kphi < k1 + 0.01) {
          // 粒子先按 alpha 合成（半透明、软边，叠在一起自然），合成完再映射到色板里最近的一格（这一格的天色 + 云的三档）
          // （user 12-15「担心你alpha合成的时候弄出了很多种不同的颜色，应该合成之后做一个颜色映射」）
          float A = 0.0;                                                           // 合成后的不透明度（只往白里合，所以顺序无关）
          for (int em = 0; em < 2; em++) {                                         // 两个发射器：0 = 粗、1 = 细
            float side = em == 0 ? 1.0 : -1.0, size = em == 0 ? 1.0 : 0.55;
            float ci = floor(kphi / SP);
            for (int j = -7; j <= 7; j++) {
              float i = ci + float(j), pphi = (i + 0.5) * SP;
              if (pphi < k0 || pphi > k1) continue;
              float age = (k1 - pphi) / (k1 - k0);                                 // 0 = 刚发射（头）、1 = 最老（尾）
              float seed = i * 1.37 + float(em) * 91.7;
              if (h1(seed + 3.3) < age * age * 0.85) continue;                     // 越老掉得越多（散掉）
              float sep = mix(0.0025, 0.016, age);                                 // 两条尾迹离中线多远：头上挨在一起（中心只差约一像素），往尾巴和宽度一起发散（user 12-15「两个筷子的间距……像是两架飞机并排飞，宽度间距也会发散的吧」）
              float jit = (h1(seed + 7.1) - 0.5) * mix(0.0, 0.016, age);           // 越老抖得越开
              float rad = max(size * mix(0.0045, 0.018, age) * (0.8 + 0.4 * h1(seed + 1.9)), 0.005);   // 半径下限 0.005 弧度 = 直径约 2 像素（user「最小2像素」）
              vec2 dp = vec2(kphi - pphi - (h1(seed + 5.5) - 0.5) * SP, ks - side * sep - jit);
              float q = length(dp) / rad;
              if (q < 1.0) {
                float a = mix(0.85, 0.3, age) * (1.0 - q * q) * smoothstep(0.0, 0.06, age);   // 一团的不透明度：越老越淡、边缘软；最前面一小段从 0 升上来，头收成一个尖（user「最后应该是收一个点」）
                A = A + a * (1.0 - A);
              }
            }
          }
          if (A > 0.0) {
            vec3 comp = mix(c, vec3(1.0), A);                                      // 合成：天色往白里合
            // 候选 = 天色 + 云的暗面 + 亮部（云的中间色）；不用受光白：两种白统一成一个亮部，从头到尾一样，不会交替发碎
            // （user 12-15「是不是不用受光白，这两个统一成亮部，就不碎了」）
            vec3 pal[3] = vec3[3](c, ${glslRgb(cloud[2])}, ${glslRgb(cloud[1])});
            vec3 bestc = c; float bd = 1e9;
            for (int m = 0; m < 3; m++) { vec3 e3 = comp - pal[m]; float dd = dot(e3, e3); if (dd < bd) { bd = dd; bestc = pal[m]; } }
            c = bestc;                                                             // 映射到色板里最近的一格
          }
        }
      }`;
};
/** 海的天专用的云（草原、云海的原版不动，user「原版也帮我保留一下」）。假光照（user 12-15 的规矩：像素画风 = unlit + toon + 描边、光照是画的）。
 *  试过「主体受光、背光一侧一条带」（亮部 43%～65%），user：「还是这个明暗比较舒服」，退回原版的明暗，等 user 教。 */
const oceanCloudsGlsl = (k: OceanCloudShape): string => /* glsl */`
  // 柱子云 = 底座 + 一条（有时两条）生长链（user 12-15 教的：「先一个base，然后一个地方的气流上升，上升一段距离和base差不多分开的时候膨胀，
  // 然后看你想不想重复了，也可以是分叉和树」「往上一个方向走一顿炸一圈然后歪歪扭扭换一个斜上方重复」「是膨胀和生长，但是算法可能就是普通的spawn」）。
  // 一步 = 沿方向放几个小圆当茎（上升）→ 端点生成一团（中心圆 + 一圈卫星圆 = 膨胀）→ 方向随机偏一点、仍朝上 → 下一节缩小。
  // 透视（user 12-15「往上要透视正确，然后我们也有对流层顶的概念」）：每朵云是立在距离 D 上的一块板，方向换算成板上的真实坐标
  // Q = (横向, 高度)：横向 = D·tan(Δaz)，高度 = D·tan(e) / cos(Δaz)。云底在同一个真实高度 HB、对流层顶在同一个真实高度 HT（世界单位），
  // 所以越远的云越小、云底越贴地平线、能长到的仰角越低；高处按 atan 压缩。
  // 生长链（user 教的）：上升一段（茎）→ 膨胀一团（半宽 = 下面的 60%～80%）→ 歪歪扭扭换斜上方 → 下一节；碰到对流层顶就停、往两边摊成砧。
  const float HB = 1.0, HT = ${k.tropopause.toFixed(2)};
  float growChain(vec2 q, vec2 s, vec2 dir, float n, float hw, float seed, float neck, inout float topY, inout float topX, inout float topW) {
    float d = 1e3;
    for (int k = 0; k < 8; k++) { float fk = float(k); if (fk >= n) break;
      float sd = seed + fk * 7.3;
      dir = normalize(dir + vec2((h1(sd) - 0.5) * 0.9, 0.15));
      float cw2 = hw * (0.6 + 0.2 * h1(sd + 2.2));                                 // 这一团的半宽 = 下面的 60%～80%
      float R = cw2 / 1.3;
      float L = cw2 * (1.0 + 0.4 * h1(sd + 1.1));                                  // 上升一段
      vec2 e = s + dir * L;
      if (e.y + R > HT) { e.y = HT - R; }                                          // 对流层顶：再往上长不上去
      for (int m = 1; m <= 3; m++) d = min(d, length(q - (s + (e - s) * float(m) / 4.0)) - R * (k == 0 ? neck : 0.4));   // 茎；第一节的粗细 = neck（user「第一个脖子太窄」）
      d = min(d, length(q - e) - R);
      float a0 = atan(dir.y, dir.x);
      for (int m = 0; m < 5; m++) { float fm = float(m);
        float ang = a0 + (fm - 2.0) * 0.7 + (h1(sd + 3.0 + fm) - 0.5) * 0.4;
        d = min(d, length(q - e - vec2(cos(ang), sin(ang)) * R * 0.75) - R * (0.45 + 0.2 * h1(sd + 4.0 + fm)));
      }
      if (e.y + R * 1.3 > topY) { topY = e.y + R * 1.3; topX = e.x; topW = cw2; }
      if (e.y >= HT - R - 1e-3) break;                                             // 顶到了：不再往上
      s = e + dir * R * 0.6; hw = cw2;
    }
    return d;
  }
  float pillarCumulus(vec2 p, float i, float cw, float base) {
    float hs = h1(i + 0.31);
    if (hs < ${(1 - k.coverage).toFixed(3)}) return 1e3;                           // 覆盖率：多少格有云
    float cx = (i + 0.5 + (h1(i + 1.7) - 0.5) * 0.5) * cw;
    float da = wrapDx(p.x, cx);
    if (abs(da) > 1.2) return 1e3;
    float D = mix(35.0, 80.0, h1(i + 30.1));                                       // 这朵云多远（世界单位；云底高 HB = 1）
    vec2 q = vec2(D * tan(da), D * tan(max(p.y, -0.2)) / cos(da));                // 板上的真实坐标
    float big = h1(i + 2.9);                                                      // 这朵云多大（0..1）
    bool isBig = big > ${(1 - k.bigShare).toFixed(3)};                            // 按云量放大的那一份（bigShare；user「云量大的时候团子也要大」「但是也有普通大小的团子」）
    float w = cw * 52.0 * (0.28 + 0.32 * big) * (isBig ? ${(0.7 + 1.6 * Math.max(0, k.coverage - 0.5)).toFixed(3)} : 1.0);   // 底座宽（世界单位）
    float e0 = HB * (1.0 + 0.5 * h1(i + 4.3)), d = 1e3;
    for (int k = 0; k < 5; k++) { float fk = float(k); float r = w * (0.26 + 0.14 * h1(i * 7.0 + fk)); d = min(d, length(vec2(q.x - (fk - 2.0) * w * 0.3, q.y - e0 - r * 0.35)) - r); }
    for (int k = 0; k < 3; k++) { float fk = float(k); float r = w * (0.24 + 0.1 * h1(i * 11.0 + fk)); d = min(d, length(vec2(q.x - (fk - 1.0) * w * 0.26, q.y - e0 - w * 0.42)) - r); }
    if (h1(i + 8.8) < ${k.towerChance.toFixed(3)} * (isBig ? 0.4 + 1.2 * big : 0.35 + 0.5 * big)) {   // 多少朵长成塔：大云才容易（user「是不是要大很多的云才能有塔」）
      vec2 s0 = vec2((h1(i + 9.1) - 0.5) * w * 0.4, e0 + w * 0.45);
      float n = ${k.growth[0].toFixed(1)} + floor(${(k.growth[1] - k.growth[0] + 1).toFixed(1)} * h1(i + 9.9));
      float hw0 = w * 0.95, topY = 0.0, topX = 0.0, topW = 0.0;
${k.neck === "twin" ? `      // 第一个脖子 = 两股上升气流：从底座并排升起两条，合起来是一根粗柱子（user「云量多的时候有两个上升气流」）
      d = min(d, growChain(q, s0 - vec2(w * 0.28, 0.0), normalize(vec2(-0.15, 1.0)), n, hw0 * 0.8, i * 3.7, 0.4, topY, topX, topW));
      d = min(d, growChain(q, s0 + vec2(w * 0.28, 0.0), normalize(vec2(0.15, 1.0)), n - 1.0, hw0 * 0.75, i * 5.3 + 11.0, 0.4, topY, topX, topW));` : `      d = min(d, growChain(q, s0, vec2(0.0, 1.0), n, hw0, i * 3.7, ${k.neck === "fat" ? "0.95" : "0.4"}, topY, topX, topW));   // 第一个脖子：${k.neck === "fat" ? "胖（接近第一团的宽）" : "细"}
      if (h1(i + 20.3) < 0.4) d = min(d, growChain(q, s0, normalize(vec2(h1(i + 21.7) < 0.5 ? -0.6 : 0.6, 1.0)), n - 1.0, hw0 * 0.8, i * 5.3 + 11.0, 0.4, topY, topX, topW));`}
      float anv = 1e3;
      if (topY > HT - 0.5) {
        // 砧有方向：顺着高空风往一侧伸出去，越往下风越薄、收成尖；迎风那一侧只稍微探出一点（user 12-15「砧是有一个方向的而不是均匀的……对称的砧反而都是灾难型的吧」）
        float sk = ${k.anvilSkew.toFixed(2)};                                       // 砧的偏向 −1..1：−1 = 全往左、0 = 对称、+1 = 全往右（user 12-15「为什么不用-1 - 1」）
        float wd = sk < 0.0 ? -1.0 : 1.0, sym = 1.0 - abs(sk);
        float u = (q.x - topX) * wd / topW;                                          // 沿下风方向量（以团的半宽为单位）
        float reach = 2.0 + 1.6 * ${k.anvil.toFixed(2)};                             // 往下风伸多远
        float up = mix(0.6, reach, sym);                                             // 迎风一侧伸多远：偏到底 = 只探出 0.6 个半宽、0 = 和下风一样（对称）
        float t = u < 0.0 ? clamp(-u / up, 0.0, 1.0) * sym : clamp(u / reach, 0.0, 1.0);
        float hh = topW * 0.36 * mix(1.0, 0.6, t);                                   // 越往外越薄，但有最小厚度（末端是中间的 60%，user「砧末端不应该这么细还是有一个最小膨胀度的」）
        float cy = HT - topW * 0.36 + topW * 0.45 * t * t;                           // 越往下风中线越往上飘（user「应该往上飘吧」）
        float ax = u < 0.0 ? -u / up : u / reach;
        // 胶囊形：中段按当地厚度 hh，两头是半径 hh 的圆头（椭圆的两头一定收尖，user「砧末端不应该这么细」）
        float a = (q.x - topX) * wd;                                                 // 沿下风的有符号距离（世界单位）
        float ex = a > 0.0 ? a - (reach * topW - hh) : -a - (up * topW - hh);
        anv = length(vec2(max(ex, 0.0), q.y - cy)) - hh;
        // 下沿不规则地往下鼓：沿砧的长度挂一串团，位置、大小随机，大小跟着那一段的厚度（user 12-15「砧 应该有不规则往下膨胀的，而不是一条很光滑的stroke」）
        float aL = -up * topW, aR = reach * topW;
        for (int j = 0; j < 10; j++) { float fj = float(j), sj = i * 17.3 + fj * 2.9;
          float aj = mix(aL, aR, (fj + 0.5 + (h1(sj) - 0.5) * 0.6) / 10.0);
          float tj = aj > 0.0 ? clamp(aj / aR, 0.0, 1.0) : clamp(-aj / (up * topW), 0.0, 1.0) * sym;
          float hj = topW * 0.36 * mix(1.0, 0.6, tj);
          float cyj = HT - topW * 0.36 + topW * 0.45 * tj * tj;
          float rj = hj * (0.6 + 0.6 * h1(sj + 1.3));
          if (h1(sj + 4.1) < 0.75) anv = min(anv, length(q - vec2(topX + wd * aj, cyj - hj * (0.7 + 0.7 * h1(sj + 2.7)))) - rj);   // 团的中心在砧下沿以下，鼓得出来
        }
      }
      d = max(d, q.y - HT);                                                         // 塔顶削平（砧在后面并上，可以往上飘过对流层顶）
      d = min(d, anv);                                                         // 对流层顶：上面削平
    }
    return max(d, e0 - q.y) / D;                                                   // 云底平；换回角度量（明暗按角度挪）
  }
  float oceanClouds(vec2 p) {
    const float N = 26.0; float cw = 2.0 * PI / N, c = floor(p.x / cw), d = 1e3;
    for (int j = -2; j <= 2; j++) { float i = mod(c + float(j), N); d = min(d, pillarCumulus(p, i, cw, 0.02)); }
    return d;
  }
  vec3 oceanCloudShade(vec2 p, vec3 lit, vec3 mid, vec3 dark) {                  // 明暗照原版（user 12-15「还是这个明暗比较舒服，待会我教你明暗」）
    vec2 L = normalize(vec2(-0.6, 1.0));                                           // 光从左上来
    if (oceanClouds(p + L * 0.006) > 0.0) return lit;                              // 往左上挪一点就出了云 = 受光的边
    if (oceanClouds(p + L * 0.03) > 0.0) return mid;                               // 挪远一点出了云 = 中间
    return dark;                                                                    // 其余 = 背光
  }`;
const glslRgb = (hex: string): string => { const n = parseInt(hex.slice(1), 16); return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`; };
/** 原来抄启程的草原的那一套（12-15 晚之前「深蓝的海路」的样子）。 */
export const OCEAN_PALETTE_MEADOW: OceanPalette = {
  sky: ["#68c0f8", "#78c8f8", "#88d0f8", "#a8dcf8", "#c4e8f8", "#e0f4f8"], skyHorizon: "#f8f8f8",
  cloud: ["#f8f8f8", "#e8e4f8", "#d0c8ec"],
  seaHorizon: "#c8e0f8", sea: ["#88b8f8", "#6898f0", "#5080e8", "#406cd8", "#345cc8", "#2c50b8"], sparkle: "#b8d8f8",
  waveLight: "#78a8f8", waveWhite: "#e8f4ff",
};
const oceanFrom = (pat: OceanPattern, size: number, fn: string, mip: OceanMip, P: OceanPalette, name: string): EnvRecipe => ({
  kind: "env", name, source: "天的形状、云的画法抄 PIXEL_MEADOW；海照宝可梦红蓝宝石的海路画（user 12-15「先抄草原的……体现出深蓝广阔的宝可梦感」）；颜色由 OceanPalette 给", fn, pixel: true,
  glsl: COMMON + oceanCloudsGlsl(P.cloudShape ?? CLOUD_SHAPE_DEFAULT) + patternGlsl(pat) + /* glsl */`
  vec3 ${fn}(vec3 d, vec3 sunDir) {
    float az = atan(d.z, d.x), e = asin(clamp(d.y, -1.0, 1.0));
    vec2 gAll = d.xz / max(-d.y, 1e-3), fwG = fwidth(gAll);                        // 一个像素在海面上盖住多大（在任何分支之前求导）
    vec2 p = vec2(az, e);
    if (e > 0.0) {
      vec3 c = e > 0.42 ? ${glslRgb(P.sky[0])} : e > 0.2 ? ${glslRgb(P.sky[1])} : e > 0.09 ? ${glslRgb(P.sky[2])} : e > 0.04 ? ${glslRgb(P.sky[3])} : e > 0.015 ? ${glslRgb(P.sky[4])} : ${glslRgb(P.sky[5])};
      if (e < 0.004) c = ${glslRgb(P.skyHorizon)};                                       // 地平线那一道白
${P.contrail ? contrailGlsl(P.contrail, P.cloud) : ""}
      if (oceanClouds(p) < 0.0) c = oceanCloudShade(p, ${glslRgb(P.cloud[0])}, ${glslRgb(P.cloud[1])}, ${glslRgb(P.cloud[2])});
      return c;
    }
    float b = -e;
    if (b < 0.003) return ${glslRgb(P.seaHorizon)};                                     // 地平线一道亮边
    vec3 c = b < 0.012 ? ${glslRgb(P.sea[0])} : b < 0.03 ? ${glslRgb(P.sea[1])} : b < 0.07 ? ${glslRgb(P.sea[2])} : b < 0.16 ? ${glslRgb(P.sea[3])} : b < 0.34 ? ${glslRgb(P.sea[4])} : ${glslRgb(P.sea[5])};
    if (b < 0.03) {                                                                // 远处的闪光（映着天）
      float sp = h2(vec2(floor(az * 200.0), floor(b * 700.0)));
      if (sp > 0.94) c = ${glslRgb(P.sparkle)};
      return c;
    }
    // 海面的花纹：海面上按 size / 16 一格取整（mode 7 那种平面贴图：跟着透视走、最近邻取样）
    // mipmap：不平均、不抖动。远处还是同一块图块、照样最近邻，只是图块在海面上跟着距离放大，
    // 让一个图块像素在屏幕上约等于 0.9 个像素；放大按 1.25 倍一档（不是 1/2 一档），一档和一档之间变化小
    // （user 12-15「mipmap换一个思路，不放缩……同比例或者稍微缩一点点的，而不是缩1/2的，然后Nearest的mipmap缩」）。
    // 放大倍数 = (盖住几格 ÷ 0.9) 的 α 次方：盖住几格沿视线方向随 r² 涨，α = 1 = 平方律（一道浪在屏幕上的高度几乎不再变小），
    // α < 1 = 远处的浪仍然一点点变小、留着透视，但不会小到碎（user 12-15「波长长得太快，你这个算法波浪的大小是什么幂律的？也许换一个数学」）。
    float texel = ${(size / 16).toFixed(5)}, fp = ${mip.axis === "min" ? "min(fwG.x, fwG.y)" : "max(fwG.x, fwG.y)"} / texel;   // 一个屏幕像素盖住几个图块像素
    float grow = pow(max(fp / 0.9, 1.0), ${mip.power.toFixed(3)});
    float level = grow <= 1.0 ? 0.0 : ceil(log(grow) / log(1.25));
    int w = wave(ivec2(floor(gAll / (texel * pow(1.25, level)))));
    if (w == 2) c = ${glslRgb(P.waveWhite)}; else if (w == 1) c = ${glslRgb(P.waveLight)}; else if (w == 3) c = c * 0.86; else if (w == 4) c = mix(c, ${glslRgb(P.waveLight)}, 0.3);
    return c;
  }`,
});
/** 连续的水纹（照宝可梦地图上的水：一道道浅一档的细线，形状是 y = x + sin x 那种一段平一段陡的斜 S，整片连续；user 12-15「宝可梦那种是连续的」
 *  「关键是y=x+sinx大概这样（但是xy对称的）」）。u = x + y、v = y − x：一族等距的线 v = A·sin(2πu/λ) + n·P；x、y 对调 = 这一族平移半个周期，所以 x y 对称。
 *  线一格粗：这一格的中心离曲线不到半格就点亮（user 12-15「先把curvy的弄一下」：之前按邻格隔没隔着线点亮，拐角成了台阶）。 */
export interface WaveLayer { readonly A: number; readonly lambda: number; readonly P: number; readonly phase?: number; readonly width?: number; readonly ink?: 1 | 2 | 3 | 4 }
/** 几层独立的连续水纹叠在一起，排在前面的盖住后面的（user 12-15「深的这个是独立的啊就和之前的v一样，以及宽度可以研究一下」）。
 *  每层：A 振幅、lambda 沿对角线的波长、P 线距（都按海面上的像素格）、phase 相位（挪开几格，让两层不重合）、width 线宽（格）、ink = 1 浅蓝 / 2 白 / 3 深一档。 */
export const oceanWaveLayers = (layers: readonly WaveLayer[]): OceanPattern => ({ glsl: /* glsl */`
    float waveDist(vec2 q, float A, float lambda, float P, float phase) {          // 到这一层最近一条线有多远（格）
      q += phase;
      float k = 6.2831853 / lambda, s = A * k * cos(k * (q.x + q.y));
      float f = (q.y - q.x) - A * sin(k * (q.x + q.y));
      return abs(mod(f + 0.5 * P, P) - 0.5 * P) / sqrt(2.0 + 2.0 * s * s);
    }
    int wave(ivec2 qi) {
      vec2 q = vec2(qi) + 0.5;
${layers.map((l) => `      if (waveDist(q, ${l.A.toFixed(3)}, ${l.lambda.toFixed(3)}, ${l.P.toFixed(3)}, ${(l.phase ?? 0).toFixed(3)}) < ${((l.width ?? 1) / 2).toFixed(3)}) return ${l.ink ?? 1};`).join("\n")}
      return 0;
    }` });
/** 一层浅蓝的连续水纹。 */
export const oceanWaves = (A: number, lambda: number, P: number): OceanPattern => oceanWaveLayers([{ A, lambda, P }]);
/** 两层 Voronoi（Worley 噪声 F2 − F1 的边）：浅线一层、很弱的减淡一层，格子大小和种子错开；像浅水底下的焦散
 *  （user 12-15：第三张图「那是不同的水质」「应该给tropic beach之类的」「第二层也是比较弱的减淡」「9 16都比较喜欢」）。cell = 一格多大、width = 线宽（都按海面上的像素格）。 */
export const oceanVoronoi = (cellLight: number, cellWeak: number, width = 1): OceanPattern => ({ glsl: /* glsl */`
    vec2 vh(vec2 c) { return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453); }
    float vEdge(vec2 qp, float cell, float seed) {                                 // 到最近一条 Voronoi 边有多远（格）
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
      if (vEdge(q, ${cellLight.toFixed(2)}, 0.0) < ${(width / 2).toFixed(3)}) return 1;
      if (vEdge(q, ${cellWeak.toFixed(2)}, 37.3) < ${(width / 2).toFixed(3)}) return 4;
      return 0;
    }` });
/** 深蓝的海路的颜色（tentative，user 12-15「现在我们来改海的天和云的颜色」）：开阔深海的上空——头顶深而饱和的蓝、往地平线淡成雾白；
 *  云的受光面带一点暖的白、暗面是蓝灰（不再是草原那套淡紫）；海水照旧是 v0.23.160 的那几档蓝。 */
export const OCEAN_PALETTE_DEEP: OceanPalette = {
  sky: ["#2c6ad8", "#3c80e4", "#5698ec", "#78b2f2", "#a4cdf6", "#cfe4f8"], skyHorizon: "#f0f6fc",
  cloud: ["#fffcf2", "#e2eaf4", "#b6c6dc"],
  cloudShape: { coverage: 0.9, towerChance: 0.65, growth: [3, 6], tropopause: 14, bigShare: 1, neck: "fat", anvil: 0.7, anvilSkew: -0.75 },   // 回到 user 说「这个形态不错」的那一版（全都放大、对流层顶 14）   // 远洋上的云更夸张：多、塔多、高（user 12-15「我们换到深蓝的海路，这里会有很多更夸张的云」）
  seaHorizon: "#c8e0f8", sea: ["#88b8f8", "#6898f0", "#5080e8", "#406cd8", "#345cc8", "#2c50b8"], sparkle: "#b8d8f8",   // 海水 = v0.23.160 那一套（user 12-15「深蓝远洋其实…160的海水颜色就不错了，不用再次加深」）
  waveLight: "#78a8f8", waveWhite: "#e8f4ff",
};
/** 夏天的海岛的颜色（tentative）：热带的浅水——海近处透亮的青绿（看得到底下的沙）、往远处变蓝；天更亮更晴；云是厚的白积云。 */
export const OCEAN_PALETTE_TROPICAL: OceanPalette = {
  sky: ["#2f8ef0", "#48a4f4", "#66b8f8", "#8ccaf8", "#b4dcfa", "#dcf0fc"], skyHorizon: "#ffffff",
  cloud: ["#ffffff", "#eaf2f8", "#c4d6e6"],
  seaHorizon: "#a8e0f0", sea: ["#3aa0d8", "#30b0d8", "#30c0d0", "#38cccc", "#48d6c8", "#5ee0c8"], sparkle: "#e0f8fc",
  waveLight: "#a0f0e8", waveWhite: "#f4fffc",
  contrail: { tilt: 62, az: 200, from: 18, to: 95 },
};
/** 深蓝的海路：照宝可梦量出来的月牙 + 挪开半块的深月牙（user 12-15「波浪现在舒服了」）。 */
export const PIXEL_OCEAN: EnvRecipe = oceanRecipe(withDarkUnder(OCEAN_TILE_CRESCENT, 8, 8), 1.0, "envPixelOcean", undefined, OCEAN_PALETTE_DEEP, "像素 · 深蓝的海路");
/** 夏天的海岛（岛先不做）：海面是两层光纹（Voronoi：浅线 + 很弱的减淡，格子 9 和 16），像浅水底下的焦散
 *  （user 12-15「应该给tropic beach之类的」「夏天的海岛（先不管岛），就是热带浅水沙滩岛屿那种」）。 */
export const PIXEL_ISLAND: EnvRecipe = oceanRecipe(oceanVoronoi(9, 16), 1.0, "envPixelIsland", undefined, OCEAN_PALETTE_TROPICAL, "像素 · 夏天的海岛");
