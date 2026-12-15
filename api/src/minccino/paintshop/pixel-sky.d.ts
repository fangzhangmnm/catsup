import type { EnvRecipe } from "./index.ts";
/** 海边草地：浅蓝天（越近地平线越白，一档一档的）、积云（有的摞成高柱子）、地平线一道白、一条海、草地（远处平涂，近处一簇簇草）。 */
export declare const PIXEL_MEADOW: EnvRecipe;
/** 云海：深一点的蓝天（一档一档）、几根从云海里冒出来的高柱子；地平线以下整个是云海（一层层鼓起来的云团，受光的顶白、缝里淡紫）。 */
export declare const PIXEL_CLOUD_SEA: EnvRecipe;
/** Y2K 银白（NDS）：白到银蓝的平滑渐变天、地平线一道柔光（窄的白光外面一圈宽的淡青晕，没有硬边）、淡银灰的地面（离地平线越远越深）。
 *  NDS 是 18 位色，系统菜单那一代是平滑渐变，不是像素画的一档档色带（user 12-15「nds你确定是banding而不是gradient？」）：
 *  这里输出连续的颜色，量化交给设备的色深。没有云、没有噪声、地面不画花纹（天空盒在无限远，地上画格子会和场景的网格对不上）。 */
export declare const PIXEL_Y2K_SILVER: EnvRecipe;
/** 深蓝的海路（12-15 由「启程的海」改名，user「深蓝的海路 好，用这个，暗示宝可梦」）：天原样抄「启程的草原」（积云、一档档的浅蓝）；地平线以下整个是海——越近越深的几档蓝（远处映着天、亮；脚下看进水里、深），
 *  地平线一道亮边带闪光，近处的浪花是一块 16×16 的图块平铺在海面上（mode 7 那种平面贴图，跟着透视走），远了只剩平涂。 */
/** 海面上平铺的一块图块：16 行 × 16 列的字，L = 浅蓝、W = 白、D = 深一档的蓝、. = 透明（user 12-15「浪花改成用一个mode 5 overlay上去」「tile的东西也许不对……再尝试几个」）。 */
export type OceanTile = readonly string[];
/** 现在用的图块：两道错开的短浪花，下面浅蓝、顶上白。 */
export declare const OCEAN_TILE_DASHES: OceanTile;
/** 照宝可梦的水面量出来的图块：每块一个月牙——上尖、往下变粗、底部拐向右，尾巴越过右边、从左下角绕回来（平铺时接成一道道弯）。
 *  量法：user 12-15 发的截图（一块 24×24，16 像素的图块放大 1.5 倍），按面积缩回 16×16、过半算线（user「每个tile一个月牙，然后会画到uv wrap里面」）。 */
export declare const OCEAN_TILE_CRESCENT: OceanTile;
/** 把一块图块挪开 (dx, dy) 当成深一档的一层垫在下面（浅的盖住深的；user 12-15「下面加一个深的试一下。要错开」）。 */
export declare const withDarkUnder: (tile: OceanTile, dx: number, dy: number) => OceanTile;
/** 照一块图块做「海」的配方：天抄启程的草原，海面上平铺这块图块（mode 7 那种平面贴图：跟着透视走、最近邻取样）。
 *  size = 一块图块在海面上多大（眼睛离海面 1）。 */
/** 海面的花纹：一块图块平铺，或者一段 GLSL（\`int wave(ivec2 q)\`：q = 海面上的第几个像素，整片连续；交 0 = 透明、1 = 浅蓝、2 = 白、3 = 深一档、4 = 很弱的减淡）。 */
export type OceanPattern = {
    readonly tile: OceanTile;
} | {
    readonly glsl: string;
};
/** 海面 mipmap 的放大：axis = 按一个像素盖住的海面哪个方向量（max = 沿视线、min = 横向），power = α（放大倍数 = 盖住几格的 α 次方）。
 *  默认 = 横向、α = 1（user 12-15「横向a=1好」）：一个像素落在海面上的脚印横向宽 ≈ r·Δθ、沿视线长 ≈ (1 + r²)·Δθ；按横向放大 =
 *  屏幕上浪的横向宽度不变、高度按 1/r 变扁（水平面的透视缩短），远处成一道道横着的闪光。显卡的各向异性 mipmap 也按短边选层级，
 *  再沿长边多取几次平均；这里不平均、直接最近邻，颜色守在色板里。试过的：沿视线 α = 1（平方律，远处大色块）、0.7、0.5（碎）。 */
export interface OceanMip {
    readonly axis: "max" | "min";
    readonly power: number;
}
export declare const oceanRecipe: (pattern: OceanTile | OceanPattern, size?: number, fn?: string, mip?: OceanMip, palette?: OceanPalette, name?: string) => EnvRecipe;
/** 海的一套颜色（都是 "#rrggbb"）：天从头顶到地平线六档、地平线那一道、云三档（受光 / 中间 / 暗面）、
 *  海的地平线亮边、海从远到近六档、远处的闪光、海面花纹的浅色和白色（深一档 = 底色 × 0.86；弱的减淡 = 往浅色混 30%）。 */
/** 一个天的云长什么样（user 12-15「另外的场景我们加一个可以条云的垂直生长和云的coverage」）：coverage = 天上多少格有云（0..1）；
 *  towerChance = 有云的格里多少朵长成柱子；growth = 柱子长几节 [最少, 最多]；tropopause = 对流层顶的高度（云底高 = 1），塔长到这里削平、摊成砧。
 *  地平线、头顶的云以后另说。 */
export interface OceanCloudShape {
    readonly coverage: number;
    readonly towerChance: number;
    readonly growth: readonly [number, number];
    readonly tropopause: number;
    /** 多少比例的云按云量放大（0..1） */ readonly bigShare: number; /** 第一个脖子：细 / 胖 / 两股上升气流 */
    readonly neck: "thin" | "fat" | "twin"; /** 砧伸多长（0..1） */
    readonly anvil: number; /** 砧的偏向 −1..1：−1 = 全往左伸、0 = 对称、+1 = 全往右伸（符号 = 高空风往哪吹） */
    readonly anvilSkew: number;
    /** 球面光照的两道门槛（法线 · 光）：大于 litCut = 亮、大于 midCut = 中、其余背光；heightRamp = 越往上越亮的偏移 */ readonly litCut: number;
    readonly midCut: number;
    readonly heightRamp: number;
    /** 底座铺多宽（1 = 原来的宽度）、前排往前多少（底座宽的倍数）；splitRadius = 球大于这个（世界单位）就拆成分形 */ readonly baseSpread: number;
    readonly baseFront: number;
    readonly splitRadius: number;
    /** 法线混合：子球往父亲的球（childSmear）、茎和团和底座往树枝 / 中轴线（branchSmear），0 = 不混 */ readonly childSmear: number;
    readonly branchSmear: number;
    /** 底座的椭球沿 x、z 拉长几倍（user「底的X和Z都拉长」）；砧的椭球沿 x、z 拉长几倍（z 看风向） */ readonly baseDepth: number;
    readonly baseWidth: number;
    readonly anvilWidth: number;
    readonly anvilDepth: number;
    /** 云离看的人最近、最远多远（云底高 = 1；对数分布） */ readonly cloudNear: number;
    readonly cloudFar: number;
}
export declare const CLOUD_SHAPE_DEFAULT: OceanCloudShape;
export interface OceanPalette {
    readonly sky: readonly [string, string, string, string, string, string];
    readonly skyHorizon: string;
    readonly cloud: readonly [string, string, string];
    readonly cloudShape?: OceanCloudShape;
    readonly seaHorizon: string;
    readonly sea: readonly [string, string, string, string, string, string];
    readonly sparkle: string;
    readonly waveLight: string;
    readonly waveWhite: string;
    /** 航迹云（可选）：天球上一段大圆弧。tilt = 那个大圆最高升到多少度；az = 它从哪个方位升起（度）；from / to = 弧上从哪到哪（度，0 = 地平线、90 = 最高点）；
     *  头在 to 那一端，往 from 那一端变宽变淡、被侵蚀噪声啃散；一粗一细两条平行的尾迹；颜色用云的三档（航迹云也是云，统一好调；user 12-15「可以复用云的颜色，统一好调」「航迹云也是云」）
     *  （user 12-15「夏天的海岛先整一个航迹云」「应该没那么实，然后能不能一粗一细能隐隐约约看出……也许我们和云一样需要色板……也许用一个corrotion噪音」）。 */
    readonly contrail?: {
        readonly tilt: number;
        readonly az: number;
        readonly from: number;
        readonly to: number;
    };
}
/** 原来抄启程的草原的那一套（12-15 晚之前「深蓝的海路」的样子）。 */
export declare const OCEAN_PALETTE_MEADOW: OceanPalette;
/** 连续的水纹（照宝可梦地图上的水：一道道浅一档的细线，形状是 y = x + sin x 那种一段平一段陡的斜 S，整片连续；user 12-15「宝可梦那种是连续的」
 *  「关键是y=x+sinx大概这样（但是xy对称的）」）。u = x + y、v = y − x：一族等距的线 v = A·sin(2πu/λ) + n·P；x、y 对调 = 这一族平移半个周期，所以 x y 对称。
 *  线一格粗：这一格的中心离曲线不到半格就点亮（user 12-15「先把curvy的弄一下」：之前按邻格隔没隔着线点亮，拐角成了台阶）。 */
export interface WaveLayer {
    readonly A: number;
    readonly lambda: number;
    readonly P: number;
    readonly phase?: number;
    readonly width?: number;
    readonly ink?: 1 | 2 | 3 | 4;
}
/** 几层独立的连续水纹叠在一起，排在前面的盖住后面的（user 12-15「深的这个是独立的啊就和之前的v一样，以及宽度可以研究一下」）。
 *  每层：A 振幅、lambda 沿对角线的波长、P 线距（都按海面上的像素格）、phase 相位（挪开几格，让两层不重合）、width 线宽（格）、ink = 1 浅蓝 / 2 白 / 3 深一档。 */
export declare const oceanWaveLayers: (layers: readonly WaveLayer[]) => OceanPattern;
/** 一层浅蓝的连续水纹。 */
export declare const oceanWaves: (A: number, lambda: number, P: number) => OceanPattern;
/** 两层 Voronoi（Worley 噪声 F2 − F1 的边）：浅线一层、很弱的减淡一层，格子大小和种子错开；像浅水底下的焦散
 *  （user 12-15：第三张图「那是不同的水质」「应该给tropic beach之类的」「第二层也是比较弱的减淡」「9 16都比较喜欢」）。cell = 一格多大、width = 线宽（都按海面上的像素格）。 */
export declare const oceanVoronoi: (cellLight: number, cellWeak: number, width?: number) => OceanPattern;
/** 深蓝的海路的颜色（tentative，user 12-15「现在我们来改海的天和云的颜色」）：开阔深海的上空——头顶深而饱和的蓝、往地平线淡成雾白；
 *  云的受光面带一点暖的白、暗面是蓝灰（不再是草原那套淡紫）；海水照旧是 v0.23.160 的那几档蓝。 */
export declare const OCEAN_PALETTE_DEEP: OceanPalette;
/** 夏天的海岛的颜色（tentative）：热带的浅水——海近处透亮的青绿（看得到底下的沙）、往远处变蓝；天更亮更晴；云是厚的白积云。 */
export declare const OCEAN_PALETTE_TROPICAL: OceanPalette;
/** 深蓝的海路：照宝可梦量出来的月牙 + 挪开半块的深月牙（user 12-15「波浪现在舒服了」）。 */
export declare const PIXEL_OCEAN: EnvRecipe;
/** 夏天的海岛（岛先不做）：海面是两层光纹（Voronoi：浅线 + 很弱的减淡，格子 9 和 16），像浅水底下的焦散
 *  （user 12-15「应该给tropic beach之类的」「夏天的海岛（先不管岛），就是热带浅水沙滩岛屿那种」）。 */
export declare const PIXEL_ISLAND: EnvRecipe;
