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
  /** 多少比例的云按云量放大（0..1） */ readonly bigShare: number; /** 第一个脖子：细 / 胖 / 两股上升气流 */ readonly neck: "thin" | "fat" | "twin"; /** 砧伸多长（0..1） */ readonly anvil: number; /** 砧的偏向 −1..1：−1 = 全往左伸、0 = 对称、+1 = 全往右伸（符号 = 高空风往哪吹） */ readonly anvilSkew: number;
  /** 球面光照的两道门槛（法线 · 光）：大于 litCut = 亮、大于 midCut = 中、其余背光；heightRamp = 越往上越亮的偏移 */ readonly litCut: number; readonly midCut: number; readonly heightRamp: number;
  /** 底座铺多宽（1 = 原来的宽度）、前排往前多少（底座宽的倍数）；splitRadius = 球大于这个（世界单位）就拆成分形 */ readonly baseSpread: number; readonly baseFront: number; readonly splitRadius: number;
  /** 法线混合：子球往父亲的球（childSmear）、茎和团和底座往树枝 / 中轴线（branchSmear），0 = 不混 */ readonly childSmear: number; readonly branchSmear: number;
  /** 底座的椭球沿 x、z 拉长几倍（user「底的X和Z都拉长」）；砧的椭球沿 x、z 拉长几倍（z 看风向） */ readonly baseDepth: number; readonly baseWidth: number; readonly anvilWidth: number; readonly anvilDepth: number;
  /** 云离看的人最近、最远多远（云底高 = 1；对数分布） */ readonly cloudNear: number; readonly cloudFar: number }
export const CLOUD_SHAPE_DEFAULT: OceanCloudShape = { coverage: 0.78, towerChance: 0.3, growth: [2, 4], tropopause: 22, bigShare: 0.25, neck: "fat", anvil: 0.5, anvilSkew: -0.75, litCut: 0.6, midCut: 0.15, heightRamp: 0.3, baseSpread: 1.4, baseFront: 0.35, splitRadius: 4.5, childSmear: 0.5, branchSmear: 0.35, baseDepth: 1.8, baseWidth: 1.4, anvilWidth: 1.3, anvilDepth: 1.0, cloudNear: 18, cloudFar: 90 };   // 胖脖子（user 12-15「胖脖子好」）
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
  // 柱子云 = 底座 + 生长链 + 砧（user 12-15 教的：上升 → 膨胀 → 换斜上方重复；顶到对流层顶摊成砧）。
  // 3D（user 12-15「我们直接在3d坐标算算了，其实我们现在几乎就是……先看一下3d的参数是什么，如果算出来一样的结果，然后再用12」）：
  // 每朵云有自己的一套坐标（x 向右、y 向上、z 朝向看的人；原点在距离 D 处的地面），眼睛在 (0, 0, D)；每个图元是一个真的球（砧是扁椭球），
  // 视线和球求交，取最近的交点，用交点的法线算明暗。云底 = 平面 y = e0：视线先碰到平底就落在平底上（法线朝下，从下面看得到底）；
  // 塔的球在对流层顶 HT 以上的部分不要（砧不受这一刀）。几朵云之间按交点的远近挡。
  const float HB = 1.0, HT = ${k.tropopause.toFixed(2)};
  struct CloudHit { bool hit; float t; vec3 n; float y; };
  CloudHit noHit() { CloudHit h; h.hit = false; h.t = 1e9; h.n = vec3(0.0, 0.0, 1.0); h.y = 0.0; return h; }
  // 一个球（椭球 = 各轴半径 rad）：视线 O + dl·t 和它求交；e0 = 云底平面，top = 再往上不要。
  // 法线引导（user 12-15「有孩子关系的球要不要受到父亲法线的影响，这样也许能fake smear了……如果我们一开始有一个树枝的话，也可以给一个法线的启发」）：
  // 交点的法线按 gw 往「引导法线」混——引导 = 交点离线段 gA–gB 最近那一点指向交点（gA = gB 时就是父亲的球心）。
  // 平底（user「能不能这个也用3d做出来？就是压扁的球的法线」）：视线先碰到云底平面时，法线按一个上下压扁到 0.35 的同心椭球算——底部中间朝下、边上往外翻。
  vec3 guideN(vec3 P, vec3 gA, vec3 gB) { vec3 ab = gB - gA; float t = dot(ab, ab) > 1e-6 ? clamp(dot(P - gA, ab) / dot(ab, ab), 0.0, 1.0) : 0.0; return normalize(P - (gA + ab * t) + 1e-5); }
  void solidG(inout CloudHit h, vec3 O, vec3 dl, vec3 C, vec3 rad, float e0, float top, vec3 gA, vec3 gB, float gw) {
    vec3 o = (O - C) / rad, v = dl / rad;
    float a = dot(v, v), b = dot(o, v), c = dot(o, o) - 1.0, disc = b * b - a * c;
    if (disc < 0.0) return;
    float sq = sqrt(disc), t0 = (-b - sq) / a, t1 = (-b + sq) / a;
    if (t1 < 0.0) return;
    vec3 P = O + dl * t0; vec3 n = normalize((P - C) / (rad * rad));
    if (P.y < e0) {                                                                // 从下面先碰到平底
      if (dl.y <= 0.0) return;
      float tp = (e0 - O.y) / dl.y;
      if (tp > t1 || tp < t0) return;
      t0 = tp; P = O + dl * tp;
      vec3 sq3 = rad * vec3(1.0, 0.35, 1.0);
      n = normalize((P - C) / (sq3 * sq3));                                        // 压扁球的法线
      n = normalize(n + vec3(0.0, -0.6, 0.0));                                     // 平底整体还是朝下
    } else if (gw > 0.0) n = normalize(mix(n, guideN(P, gA, gB), gw));
    if (P.y > top) return;
    if (t0 < h.t) { h.hit = true; h.t = t0; h.n = n; h.y = P.y; }
  }
  void solid(inout CloudHit h, vec3 O, vec3 dl, vec3 C, vec3 rad, float e0, float top) { solidG(h, O, dl, C, rad, e0, top, C, C, 0.0); }
  void ball(inout CloudHit h, vec3 O, vec3 dl, vec3 C, float r, float e0, float top) { solid(h, O, dl, C, vec3(r), e0, top); }
  void ballG(inout CloudHit h, vec3 O, vec3 dl, vec3 C, float r, float e0, float top, vec3 gA, vec3 gB, float gw) { solidG(h, O, dl, C, vec3(r), e0, top, gA, gB, gw); }
  // 大球拆成分形（user 12-15「特别大的球也许要拆成几个分开的膨胀，但是中间不应该有空隙，甚至你可以做成分形，拆了之后还拆，到一个极限，但是要算对z」）：
  // 细化要有加有减（user 12-15「不要犯老错误，就是拆了之后原来是大球的地方反而会抠一下，细化都是有加有减，而不是只加」）：
  // 中心一个 0.72 倍的球 + 一圈六个约 0.42 倍的子球骑在原来的表面上（中心在 0.7 倍半径处）：子球探出原来的轮廓（最外约 1.15 倍），
  // 子球之间的缝凹进去（约 0.72 倍），平均下来和原来差不多大。子球还大于 RSPLIT 就再拆一层（最多两层）。
  const float RSPLIT = ${k.splitRadius.toFixed(2)};
  vec3 splitDir(int m, float seed) {
    vec3 d0 = m == 0 ? vec3(-1.0, 0.1, 0.2) : m == 1 ? vec3(1.0, 0.1, 0.2) : m == 2 ? vec3(0.0, 1.0, 0.1) : m == 3 ? vec3(-0.6, 0.7, 0.5) : m == 4 ? vec3(0.6, 0.7, 0.5) : vec3(0.0, 0.2, 1.0);
    return normalize(d0 + (vec3(h1(seed + float(m)), h1(seed + float(m) + 3.1), h1(seed + float(m) + 6.2)) - 0.5) * 0.5);
  }
  // 只拆大球、只拆一层；子球大小拉开（父亲的 0.2～0.6 倍）、个数随机 3～6（user 12-15「23.176其实有点太碎。反而没有形」「分形导致所有的球都一样大也不对，还是要有比较宽的大小分布」）。
  // 子球骑在表面上（中心在 0.72r + 0.2·子半径）：小的贴着表面、大的探出去，有加有减。
  void ballF(inout CloudHit h, vec3 O, vec3 dl, vec3 C, float r, float e0, float top, float seed) {
    if (r < RSPLIT) { ballG(h, O, dl, C, r, e0, top, C, C, 0.0); return; }
    ballG(h, O, dl, C, r * 0.72, e0, top, C, C, ${k.childSmear.toFixed(2)});
    for (int m = 0; m < 6; m++) {
      if (m >= 3 && h1(seed + float(m) * 4.7) < 0.5) continue;                     // 3～6 个
      float cr = r * mix(0.2, 0.6, h1(seed + float(m) + 9.3));
      ballG(h, O, dl, C + splitDir(m, seed) * (r * 0.72 + cr * 0.2), cr, e0, top, C, C, ${k.childSmear.toFixed(2)});
    }
  }
  void growChain(inout CloudHit h, vec3 O, vec3 dl, float e0, vec2 s, vec2 dir, float n, float hw, float seed, float neck, inout float topY, inout float topX, inout float topW) {
    for (int k = 0; k < 8; k++) { float fk = float(k); if (fk >= n) break;
      float sd = seed + fk * 7.3;
      dir = normalize(dir + vec2((h1(sd) - 0.5) * 0.9 + ${(Math.sign(k.anvilSkew) * 0.18 * Math.abs(k.anvilSkew)).toFixed(3)}, 0.15));   // 脖子也顺着风微微歪（伪方向）
      float cw2 = hw * (0.6 + 0.2 * h1(sd + 2.2));                                 // 这一团的半宽 = 下面的 60%～80%
      float R = cw2 / 1.3;
      float L = cw2 * (1.0 + 0.4 * h1(sd + 1.1));
      vec2 e = s + dir * L;
      if (e.y + R > HT) { e.y = HT - R; }
      vec3 axA = vec3(s, 0.0), axB = vec3(e, 0.0);                                  // 这一节的树枝（法线的启发）
      for (int m = 1; m <= 3; m++) { vec2 sm = s + (e - s) * float(m) / 4.0; float rs = R * (k == 0 ? neck : 0.4);
        ballG(h, O, dl, vec3(sm, -R * 0.2), rs, e0, HT, axA, axB, ${k.branchSmear.toFixed(2)});   // 茎（在团后面一点）
        ballG(h, O, dl, vec3(sm + vec2((h1(sd + float(m) * 1.9) - 0.5) * rs * 0.8, 0.0), rs * 0.55), rs * (0.6 + 0.25 * h1(sd + float(m) * 2.3)), e0, HT, axA, axB, ${k.branchSmear.toFixed(2)});   // 正面多刷一层（user「如果我们往正面也刷球的话，也许能improve这个重复的问题，特别是脖子和下面」）
      }
      ballF(h, O, dl, vec3(e, 0.0), R, e0, HT, sd * 1.7);                          // 膨胀：中心一团（大的拆成分形）
      ballG(h, O, dl, vec3(e + vec2((h1(sd + 8.1) - 0.5) * R * 0.6, -R * 0.25), R * 0.55), R * 0.55, e0, HT, axA, axB, ${k.branchSmear.toFixed(2)});   // 团的正面也刷一个
      float a0 = atan(dir.y, dir.x);
      for (int m = 0; m < 5; m++) { float fm = float(m);                           // 一圈鼓包，前后随机错开
        float ang = a0 + (fm - 2.0) * 0.7 + (h1(sd + 3.0 + fm) - 0.5) * 0.4;
        float rr = R * (0.45 + 0.2 * h1(sd + 4.0 + fm));
        ballF(h, O, dl, vec3(e + vec2(cos(ang), sin(ang)) * R * 0.75, (h1(sd + 6.0 + fm) - 0.3) * R * 0.6), rr, e0, HT, sd * 2.3 + fm);
      }
      if (e.y + R * 1.3 > topY) { topY = e.y + R * 1.3; topX = e.x; topW = cw2; }
      if (e.y >= HT - R - 1e-3) break;
      s = e + dir * R * 0.6; hw = cw2;
    }
  }
  // 一朵云：交回最近的交点；D、e0、w 给明暗用
  CloudHit pillarCumulus(float az, float el, float i, float cw, out float D, out float e0, out float w) {
    CloudHit h = noHit(); D = 1e3; e0 = 1.0; w = 1.0;
    if (h1(i + 0.31) < ${(1 - k.coverage).toFixed(3)}) return h;                   // 覆盖率
    float cx = (i + 0.5 + (h1(i + 1.7) - 0.5) * 0.5) * cw;
    float da = wrapDx(az, cx);
    if (abs(da) > 1.2) return h;
    D = ${k.cloudNear.toFixed(1)} * pow(${(k.cloudFar / k.cloudNear).toFixed(3)}, h1(i + 30.1));   // 这朵云多远：近和远之间按对数分布（远的多、近的少）；近的云大、云底仰角大、看得到一大片底（user 12-15「或者有一些离角色更近的云，现在云也在3d分布了」→「这个比我想象的好哈哈哈」）
    vec3 O = vec3(0.0, 0.0, D), dl = vec3(cos(el) * sin(da), sin(el), -cos(el) * cos(da));   // 眼睛和视线（这朵云的坐标）
    float big = h1(i + 2.9);
    bool isBig = big > ${(1 - k.bigShare).toFixed(3)};
    w = cw * 52.0 * (0.28 + 0.32 * big) * (isBig ? ${(0.7 + 1.6 * Math.max(0, k.coverage - 0.5)).toFixed(3)} : 1.0);
    e0 = HB * (1.0 + 0.5 * h1(i + 4.3));
    // 底座铺得更平、更宽（球还是现在的大小；user 12-15「底下更宽，所以底下的球更靠近我们，然后后面也有更多的低」「不是更大，而是铺的更平」）：
    // 前、中、后三排，前排离看的人近、后排矮一点托底；球心压低（扁）。
    vec3 bA = vec3(-w * 0.9, e0 + w * 0.2, 0.0), bB = vec3(w * 0.9, e0 + w * 0.2, 0.0);   // 底座的中轴线（法线的启发）
    for (int row = 0; row < 4; row++) { float fr = float(row);                     // 四排：最前一排更靠近看的人（底部看得到多一点，user「底部应该能看到的多一点」）
      float zr = ${k.baseFront.toFixed(2)} * w * (1.0 - fr * 0.67) + (row == 0 ? 0.35 * w : 0.0);
      float yr = fr == 3.0 ? -0.15 : 0.0;
      int cnt = row == 1 ? 7 : 6;
      for (int k = 0; k < 7; k++) { if (k >= cnt) break; float fk = float(k), sb = i * 7.0 + fr * 31.0 + fk;
        float r = w * (0.26 + 0.14 * h1(sb));
        float x = (fk - float(cnt - 1) * 0.5) * w * 0.3 * ${k.baseSpread.toFixed(2)} + (h1(sb + 0.5) - 0.5) * w * 0.25;
        solidG(h, O, dl, vec3(x, e0 + r * (0.15 + yr), zr + (h1(sb + 1.5) - 0.5) * r * 0.6), r * vec3(${k.baseWidth.toFixed(2)}, 0.75, ${k.baseDepth.toFixed(2)}), e0, HT, bA, bB, ${k.branchSmear.toFixed(2)});   // 底座 = 沿 z 拉长、上下压扁的椭球：平底又深又宽，从下面看得到更多的底（user「云底也用 3D 的压扁球 或者你朝着z拉伸成一个椭球」）
      }
    }
    for (int k = 0; k < 3; k++) { float fk = float(k); float r = w * (0.24 + 0.1 * h1(i * 11.0 + fk)); ball(h, O, dl, vec3((fk - 1.0) * w * 0.26, e0 + w * 0.36, -w * 0.12), r, e0, HT); }
    if (h1(i + 8.8) < ${k.towerChance.toFixed(3)} * (isBig ? 0.4 + 1.2 * big : 0.35 + 0.5 * big)) {
      vec2 s0 = vec2((h1(i + 9.1) - 0.5) * w * 0.4, e0 + w * 0.45);
      float n = ${k.growth[0].toFixed(1)} + floor(${(k.growth[1] - k.growth[0] + 1).toFixed(1)} * h1(i + 9.9));
      float hw0 = w * 0.95, topY = 0.0, topX = 0.0, topW = 0.0;
${k.neck === "twin" ? `      growChain(h, O, dl, e0, s0 - vec2(w * 0.28, 0.0), normalize(vec2(-0.15, 1.0)), n, hw0 * 0.8, i * 3.7, 0.4, topY, topX, topW);
      growChain(h, O, dl, e0, s0 + vec2(w * 0.28, 0.0), normalize(vec2(0.15, 1.0)), n - 1.0, hw0 * 0.75, i * 5.3 + 11.0, 0.4, topY, topX, topW);` : `      growChain(h, O, dl, e0, s0, vec2(0.0, 1.0), n, hw0, i * 3.7, ${k.neck === "fat" ? "0.95" : "0.4"}, topY, topX, topW);
      if (h1(i + 20.3) < 0.4) growChain(h, O, dl, e0, s0, normalize(vec2(h1(i + 21.7) < 0.5 ? -0.6 : 0.6, 1.0)), n - 1.0, hw0 * 0.8, i * 5.3 + 11.0, 0.4, topY, topX, topW);`}
      if (topY > HT - 0.5) {                                                       // 砧：一串扁椭球，顺风往一侧伸（偏向 −1..1）、中线往下风上飘、厚度往外渐薄到 60%
        float sk = ${k.anvilSkew.toFixed(2)};
        float wd = sk < 0.0 ? -1.0 : 1.0, sym = 1.0 - abs(sk);
        float reach = 2.0 + 1.6 * ${k.anvil.toFixed(2)}, up = mix(0.6, reach, sym);
        float aL = -up * topW, aR = reach * topW;
        for (int j = 0; j < 12; j++) { float fj = float(j), sj = i * 17.3 + fj * 2.9;
          float aj = mix(aL, aR, (fj + 0.5 + (h1(sj) - 0.5) * 0.5) / 12.0);
          float tj = aj > 0.0 ? clamp(aj / aR, 0.0, 1.0) : clamp(-aj / (up * topW), 0.0, 1.0) * sym;
          float hj = topW * 0.36 * mix(1.0, 0.6, tj);
          float cyj = HT - topW * 0.36 + topW * 0.45 * tj * tj;
          vec3 rad = vec3(hj * (1.4 + 0.8 * h1(sj + 1.3)) * ${k.anvilWidth.toFixed(2)}, hj * (0.75 + 0.35 * h1(sj + 5.9)), hj * (1.0 + 0.4 * h1(sj + 7.7)) * ${k.anvilDepth.toFixed(2)});   // 顶主要沿 X 拉长；Z 看风向（伪方向下是固定值；方向模式下乘 cos Δ）（user 12-15「顶也是，不过顶主要是X，Z其实看风向，加一个参数好了」）
          solid(h, O, dl, vec3(topX + wd * aj, cyj + (h1(sj + 2.7) - 0.6) * hj * 0.6, (h1(sj + 3.9) - 0.5) * hj * 0.4), rad, e0, 1e9);
        }
      }
    }
    return h;
  }
  struct CloudLook { bool hit; vec3 n; float D; float base; float hgt; };
  CloudLook oceanCloudHit(vec2 p) {                                                 // 几朵云之间按交点远近挡
    const float N = 26.0; float cw = 2.0 * PI / N, c = floor(p.x / cw);
    CloudLook best; best.hit = false; best.n = vec3(0.0, 0.0, 1.0); best.D = 1e3; best.base = 1e3; best.hgt = 0.0;
    float bt = 1e9;
    for (int j = -4; j <= 4; j++) { float i = mod(c + float(j), N), D, e0, w;   // 近的云在方位角上占得宽，左右各查 4 格
      CloudHit h = pillarCumulus(p.x, p.y, i, cw, D, e0, w);
      if (h.hit && h.t < bt) { bt = h.t; best.hit = true; best.n = h.n; best.D = D; best.base = (h.y - e0) / max(w, 1e-3); best.hgt = clamp((h.y - e0) / (HT - e0), 0.0, 1.0); }
    }
    return best;
  }
  vec3 oceanCloudShade(CloudLook h, vec3 lit, vec3 mid, vec3 dark) {
    vec3 L = normalize(vec3(-0.45, 0.65, 0.6));                                    // 光从左上、偏前（伪方向）
    float ndl = dot(h.n, L) + ${k.heightRamp.toFixed(3)} * h.hgt;                  // 越往上透光越多
    int tone = ndl > ${k.litCut.toFixed(3)} ? 2 : ndl > ${k.midCut.toFixed(3)} ? 1 : 0;   // 亮 / 中 / 背光
    if (h.D > ${(k.cloudFar * 0.75).toFixed(1)} && tone == 0) tone = 1;                 // 空气透视：远的云（远处的 75% 以外）暗部提亮
    return tone == 2 ? lit : tone == 1 ? mid : dark;
  }
`;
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
      { CloudLook ch = oceanCloudHit(p); if (ch.hit) c = oceanCloudShade(ch, ${glslRgb(P.cloud[0])}, ${glslRgb(P.cloud[1])}, ${glslRgb(P.cloud[2])}); }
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
  cloudShape: { coverage: 0.9, towerChance: 0.65, growth: [3, 6], tropopause: 14, bigShare: 1, neck: "fat", anvil: 0.7, anvilSkew: -0.75, litCut: 0.6, midCut: 0.15, heightRamp: 0.3, baseSpread: 1.4, baseFront: 0.35, splitRadius: 4.5, childSmear: 0.5, branchSmear: 0.35, baseDepth: 1.8, baseWidth: 1.4, anvilWidth: 1.3, anvilDepth: 1.0, cloudNear: 18, cloudFar: 90 },   // 回到 user 说「这个形态不错」的那一版（全都放大、对流层顶 14）   // 远洋上的云更夸张：多、塔多、高（user 12-15「我们换到深蓝的海路，这里会有很多更夸张的云」）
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
