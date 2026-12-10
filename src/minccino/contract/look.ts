// minccino/contract/look.ts —— 画风的七条轴加选中的那一套颜色：渲染引擎只收这一份值（setLook），不认识画风的名字、不认识入口树。
// edited 2026-12-10 by Claude Fable 5.2（验收第 2 刀）：X 光不在这里（它和画风正交，是视图里单独的一格，第 3 刀；被挡住的边照交互交的标记画）；
//   选中的那一套从「颜色」轴里搬出来、单独一格（颜色轴只管色板、色深、抖动）。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀；设计 = ai-docs/20261209-look-axes-design.md 第二节）
//
// 每条轴的每个值都明写：颜色 = sRGB 的 "#rrggbb"；角度 = 度（名字带 Deg）；画面上的长度 = 像素（名字带 Px，写明是哪种像素）；
// 遮蔽的长度 = 场景半径的倍数（整个场景的包围球半径 = 1）；别的是 0–1 的强度、倍数或个数，各自写在注释里。
// 这一份就是存进文件的样子（工作台的视图里 `look` 那一格），读文件的检查在用户态 src/look/check.ts。
// 引擎画不出来的组合照最近的画，画不出来的每一样交回一句话（RenderProvider.lookGaps）；文件里的值不变。

/** sRGB 颜色，"#rrggbb"（小写、六位）。 */
export type LookColor = string;

/** 光照。 */
export type LookLighting =
  /** 不打光：面照表面的颜色原样画。 */
  | { readonly kind: "unlit" }
  /** 跟相机的平光（建模时的看法）：一盏跟着相机的灯。 */
  | { readonly kind: "camera" }
  /** 色阶：一盏跟着相机的灯（方位 / 高度是相机空间的度），明暗分成几阶。
   *  bands = 色阶数（≥ 2）；soft = 交界软硬（0 = 硬边）；ramp = 渐变（1 = 不分阶的平滑过渡被压成阶）；contrast = 明暗强度（0 = 没有明暗）；shadowTint = 暗部乘的偏色。 */
  | { readonly kind: "bands"; readonly bands: number; readonly soft: number; readonly ramp: number; readonly contrast: number; readonly shadowTint: LookColor; readonly azimuthDeg: number; readonly elevationDeg: number }
  /** 轮廓光（Tron 那种）：面不跟模型的颜色（用表面的底色 / 背面色），一盏钉在相机空间的灯给一点明暗（shade = 明暗强度），掠射处亮一圈 rimColor 的光（rim = 强度，rimPower = 收得多紧）。 */
  | { readonly kind: "rim"; readonly shade: number; readonly rim: number; readonly rimPower: number; readonly rimColor: LookColor }
  /** 全量：按表面的材料参数、环境里的天和太阳算光（现在 = PBR + 遮蔽，没有 GI）。 */
  | { readonly kind: "full" };

/** 表面上的一层纹理（涂装车间的配方，minccino/paintshop/）：配方名、强度 0–1、颜色（铜绿那种要色的；不要色的照写，不读）。 */
export interface LookSurfaceLayer { readonly recipe: string; readonly amount: number; readonly color: LookColor }
/** 表面：面的颜色从哪来，加上材料参数。
 *  kind：model = 照模型（材质色、贴图）；part = 一件一色（只认材质色，贴图印不上）；override = 覆盖成一种材质（不借模型的颜色）。
 *  base = 底色（覆盖时 = 那种材质的颜色；照模型、一件一色时 = 没上色的面的颜色）；back = 背面的颜色（null = 和正面一样）。
 *  metal、rough、coat（清漆强度）、coatRough、spec（高光）= 0–1，全量光照时用；layers = 叠上去的表面层，按顺序。 */
export interface LookSurface {
  readonly kind: "model" | "part" | "override";
  readonly base: LookColor;
  readonly back: LookColor | null;
  readonly metal: number;
  readonly rough: number;
  readonly coat: number;
  readonly coatRough: number;
  readonly spec: number;
  readonly layers: readonly LookSurfaceLayer[];
}

/** 天（环境图）：程序生成的配方名、环境光强度、曝光、太阳的方位 / 高度（度，世界坐标、Z 朝上）。 */
export interface LookSky { readonly recipe: string; readonly amount: number; readonly exposure: number; readonly sunAzimuthDeg: number; readonly sunElevationDeg: number }
/** 遮蔽（从 20 个方向烘的世界空间遮蔽）：强度、模型上 / 地面上的长度（场景半径的倍数）、影子边的软（0 = 硬边，剪纸的多重阴影）。 */
export interface LookOcclusion { readonly amount: number; readonly radius: number; readonly groundRadius: number; readonly soft: number }
/** 环境：照文档（根定义上的天空盒、光照）或者覆盖成一种。
 *  覆盖：background = 背景色（有天的时候背景是那片天，这个颜色给字的底板和界面日夜两档）；sky = 天（null = 没有）；ground = 地面（Z = 0 那一面）的颜色（null = 没有地面）；occlusion = 遮蔽（null = 没有）。 */
export type LookEnvironment =
  | { readonly kind: "document" }
  | { readonly kind: "override"; readonly background: LookColor; readonly sky: LookSky | null; readonly ground: LookColor | null; readonly occlusion: LookOcclusion | null };

/** 选中的那一套颜色（选中、Active Selection、悬停的面 / 边 / 点）+ 警示（刮擦将删、检查）+ 选中的面怎么画。
 *  keep = 视图的「选中色」不换掉它（1-bit 只有两色、Tron 的橙是画风的一部分）。 */
export interface LookMarks {
  readonly faceSelected: LookColor; readonly faceActive: LookColor; readonly faceHover: LookColor;
  readonly edgeSelected: LookColor; readonly edgeActive: LookColor;
  readonly pointSelected: LookColor; readonly pointActive: LookColor;
  readonly warn: LookColor;
  readonly keep: boolean;
  /** 选中的面怎么画（2026-12-10）：fill = 涂面（faceSelected、faceActive 那几色）；edges = 面不涂、它的边亮成选中的边的颜色（Tron：面看不见，user 12-10「边变色同意」）。 */
  readonly faces: "fill" | "edges";
}
/** 颜色：palette = 色板（null = 不限；有色板时画面上的颜色都落到这几种里，按亮度从暗到亮排）；bitsPerChannel = 色深（每通道几位，null = 不限）；
 *  dither = 抖动（none / ordered-4x4 = 4×4 有序抖动 / n64）。 */
export interface LookColorAxis {
  readonly palette: readonly LookColor[] | null;
  readonly bitsPerChannel: number | null;
  readonly dither: "none" | "ordered-4x4" | "n64";
}

/** 像素描边：画面像素上，模型边界那一圈（inside）或外面一圈（outside）涂成描边色。
 *  color = 固定描边色；followBase = 跟着底色的程度（0 = 固定色，1 = 邻格颜色乘 shade）；shade = 跟着底色时 < 1 压暗、> 1 提亮；darkSide = 取两侧里暗的那一侧；
 *  inner = 内部前后错开处也描；widthPx = 线宽（画面像素，1 或 2）。 */
export interface LookPixelOutline { readonly side: "inside" | "outside"; readonly color: LookColor; readonly followBase: number; readonly shade: number; readonly darkSide: boolean; readonly inner: boolean; readonly widthPx: 1 | 2 }
/** 发光的线（Tron）：线色、线芯发白（0–1）、线宽（画面像素）、轮廓加粗倍数、被挡住的边透出多少（0–1）。 */
export interface LookGlowLine { readonly color: LookColor; readonly core: number; readonly widthPx: number; readonly profile: number; readonly hidden: number }
/** 线：sketch = 线稿（模型的硬边，正在编辑的那一层的结构线不管这一格、照画）；outline = 像素描边（null = 没有）；glow = 发光的线（null = 没有；有的时候模型的边画成发光的线）。 */
export interface LookLine { readonly sketch: boolean; readonly outline: LookPixelOutline | null; readonly glow: LookGlowLine | null }

/** 像素：fill = 铺满，一个画面像素 = sizePx 个 CSS 像素（1 = 原生）；fixed = 固定屏，画面 width × height 个像素，放大取整数倍。 */
export type LookPixel =
  | { readonly mode: "fill"; readonly sizePx: number }
  | { readonly mode: "fixed"; readonly width: number; readonly height: number };

/** 辉光：强度、半径（画面高度的比例）、上限（软削顶）。 */
export interface LookGlow { readonly amount: number; readonly radius: number; readonly cap: number }
/** 屏幕的种类（实验室 lab/app.js SCREEN_FS 的几块屏，按物理画）：none = 没有（最近邻放大）；crt-tv = CRT 电视（复合视频的色度横糊、扫描线、荫罩、四角暗）；
 *  crt-pc = CRT 显示器（细扫描线、栅格）；tft = 带背光的 TFT（PSP、NDS：黑不是纯黑、像素之间细黑框）；gb = GB 反射屏（没有背光、单色橄榄）；
 *  gba = GBA 反射屏（没有背光、彩色、暗）；casio = 卡西欧液晶（没有背光、黑白、发青）；brick = 俄罗斯方块机（每格是「回」字方块）。
 *  2026-12-10 起（Claude Opus 5.5；以前是 crt 一个开关，只有 CRT 电视）。 */
export type LookScreenKind = "none" | "crt-tv" | "crt-pc" | "tft" | "gb" | "gba" | "casio" | "brick";
/** 屏幕：glow = 辉光（null = 没有）；vignette = 暗角（0 = 没有）；kind = 哪一种屏（屏的格子、扫描线按画面像素画，像素原生时看不出来）。 */
export interface LookScreen { readonly glow: LookGlow | null; readonly vignette: number; readonly kind: LookScreenKind }

/** 画风 = 七条轴的值，加选中的那一套颜色（marks：2026-12-02 user「选中颜色应该是画风配置的不是推断的」；不是一条轴，跟着画风走）。 */
export interface Look {
  readonly lighting: LookLighting;
  readonly surface: LookSurface;
  readonly environment: LookEnvironment;
  readonly color: LookColorAxis;
  readonly line: LookLine;
  readonly pixel: LookPixel;
  readonly screen: LookScreen;
  readonly marks: LookMarks;
}
