// minccino/preset/ —— 预设 = 数据（骨架稿 v2 不变量 4：一个全量引擎 + 在四个挂点上拧的一组旋钮；要新挂点 = 改引擎、过 grill）。
// 四个挂点：材质翻译 / 光与环境 / 后处理 / 几何预处理；屏幕一刀单列（不变量 6）。每个预设写明它从 Shader 实验室哪个插件 · 哪个预设来（清单 = ai-docs/20261029-preset-inventory.md）。
// 白模 = 现状、零成本兜底：所有旋钮都是「不动」，走后端原来那一条渲染（截图基线 0 像素差）。
// created 2026-10-29 by Claude Opus 5.5（Tron 纪元第 1 步：像素描边）
import type { PassDecl } from "../graph/frame-graph.ts";
import type { EnvRecipeId, SurfaceRecipeId } from "../paintshop/index.ts";
import type { MarkColors, StyleColors } from "./colors.ts";
export { type StyleColors, type MarkColors, type MarkColorSlot, isDarkPaper } from "./colors.ts";

/** 像素描边后处理（实验室公用件 `ShaderLab.pixelOutline`，lab/core.js）：背景挨着模型的那一格涂成描边色；可选内部深度跳变也描。 */
/** 两色抖动：亮度过 4×4 有序抖动的阈值 = light，否则 = dark（sRGB）。 */
export interface DitherPost { readonly dark: number; readonly light: number }
export interface PixelOutlinePost {
  /** 描在哪一侧：outside = 物体外面一圈（背景那侧，经典精灵描边）；inside = 物体边界那一圈（近的那侧）——和线稿落在同一个像素上、合成一条，不打架（T116 user「如果有勾线的话描边会和勾线打架」）。 */
  readonly side: "outside" | "inside";
  /** 固定描边色（0xRRGGBB，sRGB）。 */
  readonly color: number;
  /** 描边跟着底色（0 = 固定色、1 = 邻格颜色压暗）。 */
  readonly tint: number;
  /** 跟着底色时：< 1 压暗（0.25 近黑），> 1 往白里提。 */
  readonly shade: number;
  /** 线色取两侧里暗的那一侧（红斗篷压在白裙上不渗色）。 */
  readonly darkSide: boolean;
  /** 内部深度跳变也描（场景铺满、没背景可挨时靠它）。 */
  readonly inner: boolean;
  /** 线宽（小图上的像素）。 */
  readonly width: 1 | 2;
}

/** 平涂明暗（实验室 flat.js 剪纸那几项）：光跟着相机（方位 / 高度，视空间）、色阶数、交界软硬、渐变（1 = 不分阶）、阴影乘的偏色、明暗强度；没上色的面用纸色 base。 */
export interface FlatShade {
  readonly base: number;
  readonly shadowTint: number;
  readonly contrast: number;
  readonly ramp: number;
  /** 色阶数 − 1（实验室 uSteps = max(1, round(bands) − 1)）。 */
  readonly steps: number;
  readonly soft: number;
  readonly lightAz: number;
  readonly lightEl: number;
}
/** CRT Tron 的面和线（实验室 tron.js「青 Tron · 复古」）：正面 / 背面色、明暗强度、轮廓光、线色、线芯发白、线宽（画面像素）、轮廓加粗倍数、被挡住的边的不透明度、认领的选中色。 */
export interface TronShade {
  readonly face: number; readonly back: number; readonly shade: number; readonly rim: number; readonly rimPower: number;
  readonly line: number; readonly core: number; readonly widthPx: number; readonly profile: number; readonly hidden: number; readonly select: number;
}
/** 写实的底子（实验室 material.js「表面」）：底色（材料本色；照模型上色时只给没上色的面）、金属、粗糙、清漆（强度 / 粗糙）、高光。真实材质 = 这几项 + 涂装车间的表面层。 */
export interface PbrShade { readonly base: number; readonly metal: number; readonly rough: number; readonly coat: number; readonly coatRough: number; readonly spec: number }
/** 涂装车间的一层表面纹理（minccino/paintshop/）：配方 id + 强度 + 颜色（铜绿那种要色的）。 */
export interface SurfaceLayer { readonly recipe: SurfaceRecipeId; readonly amount: number; readonly color: number }
/** 环境（光与环境挂点）：涂装车间的环境配方、环境光强度、曝光、太阳方位 / 高度（度）。 */
export interface EnvLight { readonly recipe: EnvRecipeId; readonly amount: number; readonly exposure: number; readonly sunAz: number; readonly sunEl: number }
/** 辉光（后处理挂点）：强度、半径、上限（软削顶）、暗角。 */
export interface BloomPost { readonly amount: number; readonly radius: number; readonly cap: number; readonly vignette: number }
/** 世界空间遮蔽（实验室 20 方向深度图）：强度、模型上 / 地面上的长度（场景半径 = 1）、影子边的软（0 = 硬边碎片感，剪纸的多重阴影）。 */
export interface AoParams { readonly amount: number; readonly radius: number; readonly groundRadius: number; readonly soft: number }

/** 屏幕预设（屏幕一刀的用户面，T106 user「像素类的用户都可以调下采样吧，或者说写实的也可以，反正就是之后的那个屏幕的选项」）：和画风分开选。
 *  pixelate = 一个画面像素放大几倍（CSS 像素；后端按设备像素比取整成整数倍放大）；rows = 分辨率上限（画面最多几行）；look = 屏幕外观（none 最近邻 / crt-tv 电视）。 */
export interface ScreenPreset { readonly id: string; readonly name: string; readonly brief: string; readonly pixelate: number; readonly rows: number | null; readonly look: "none" | "crt-tv" }
export const SCREENS = {
  native: { id: "native", name: "原生", brief: "不下采样", pixelate: 1, rows: null, look: "none" },
  pixel2: { id: "pixel2", name: "像素 ×2", brief: "一个像素放大 2 倍", pixelate: 2, rows: null, look: "none" },
  pixel3: { id: "pixel3", name: "像素 ×3", brief: "一个像素放大 3 倍", pixelate: 3, rows: null, look: "none" },
  pixel4: { id: "pixel4", name: "像素 ×4", brief: "一个像素放大 4 倍", pixelate: 4, rows: null, look: "none" },
  crt3: { id: "crt3", name: "CRT ×3", brief: "像素 ×3 + 电视外观", pixelate: 3, rows: null, look: "crt-tv" },
  crt240: { id: "crt240", name: "CRT 240 行", brief: "最多 240 行 + 电视外观（糊）", pixelate: 1, rows: 240, look: "crt-tv" },
} as const satisfies Record<string, ScreenPreset>;
export type ScreenId = keyof typeof SCREENS;
export const SCREEN_IDS = Object.keys(SCREENS) as ScreenId[];
export const isScreenId = (s: unknown): s is ScreenId => typeof s === "string" && Object.prototype.hasOwnProperty.call(SCREENS, s);

export interface Preset {
  readonly id: string;
  /** 界面上的名字（视图 ☰「风格」）。 */
  readonly name: string;
  /** 一句话：这个风格是什么、画面上会怎样（选了之后的提示行 = 披露）。 */
  readonly note: string;
  /** 下拉里那一项的小字（几个字）。 */
  readonly brief: string;
  /** 出处：实验室插件 · 预设（视觉归 user 调，改默认值要说清改了什么）。 */
  readonly source: string;
  /** 三个底色（墨 / 纸 / 警示；colors.ts）：背景、字的底板、界面日夜两档、将删 / 检查从它们来。 */
  readonly colors: StyleColors;
  /** 选中的那一套标记色（选中、Active Selection、悬停的面 / 边 / 点），每个画风写明，不推（2026-12-02，user「选中颜色应该是画风配置的不是推断的」）。 */
  readonly marks: MarkColors;
  /** 材质翻译挂点：面怎么上明暗（camera = 白模的跟相机平光 / none = 不打光 / flat = 平涂）、贴图怎么过滤、模型的边画不画（边 = 编辑器的线稿；叠加层的选中边照画）、
   *  上色方式（实验室 COLOR_MODES：model = 照模型：颜色 + 贴图；part = 一件一色：只认材质色、印不出贴图，没上色的面用纸色；none = 不上色：材料本色，铸铜 / Tron）。 */
  /** material.edges 线稿线两档（ai-docs/20261029-edge-display-scenarios.md）：all = 不在编辑的物件也画硬边（线块里本来只有硬边：软边 / 折线 / 隐藏的边建线块时就跳过了）；none = 不在编辑的不画。
   *  线稿、像素描边、1-bit、Tron = all：画风自己的线，外面的 / 子物体 / 分身照画；能改的那一层靠顶点小圆点区分（层级显示施工单，user 11-13 更正）。
   *  正在编辑的那一个的结构线任何画风都画（2026-10-29 Opus；以前的第三档 active「只画编辑中的」= none + 结构线，退役）。 */
  readonly material: { readonly shade: "camera" | "none" | "flat" | "tron" | "pbr"; readonly texFilter: "asset" | "nearest"; readonly edges: "none" | "all"; readonly colorize: "model" | "part" | "none"; readonly flat: FlatShade | null; readonly tron: TronShade | null; readonly pbr: PbrShade | null;
    /** 涂装车间的表面层（写实那条路按顺序叠；空 = 没有）。 */ readonly surface: readonly SurfaceLayer[];
    /** 在哪个空间混（ai-docs/20261111-color-space-convention.md 第二节第 3、4、6 条）：srgb = 复古（贴图的数原样用，缩小图在 sRGB 的数上取平均）；linear = 写实（取样后解成线性算光，缩小图在线性里取平均）。 */
    readonly mixSpace: "srgb" | "linear";
    /** 标记闪（两色的屏没有颜色可用时，选中靠闪）：periodMs 一个来回多久，亮的半拍 = 标记色、暗的半拍 = off 色（sRGB）。边的标记材质和辅助几何的选中 / 将删 / 检查色一起闪；面不闪（user 10-29「面可以先不闪」）。 */
    readonly blink?: { readonly periodMs: number; readonly off: number };
    /** 标记色是这个画风本身的一部分（1-bit 只有两色 / Tron 的 Clu 橙）：视口设置「选中色」不覆盖它。 */
    readonly ownMarks?: boolean };
  /** 光与环境挂点（背景 = colors.paper；有环境图的画风背景是那片天）：地面（z = 0，null = 没有；grid > 0 = 用线色画 Tron 的地格）、世界空间遮蔽（null = 没有；要后台烘）。 */
  readonly light: { readonly ground: { readonly color: number; readonly on: number; readonly grid: number } | null; readonly ao: AoParams | null; readonly env: EnvLight | null;
    /** 走屏幕那条路时编辑器网格线的颜色（原始 sRGB）；没写 = 背景 × 网格系数（浅背景压暗一点）。Tron 用自己的青色（T57 user「tron的网络用我们自己的网络，记得跟单位」）。 */
    readonly gridColor?: number;
    /** 走屏幕那条路时网格线画成点线（老 OpenGL 的 line stipple：沿线走的方向隔一格画一格，任何角度都整齐；不靠抖动）。1-bit 线稿用（user 10-29「1bit grid的虚线……很聪明，但是再规整一点就好了」）。 */
    readonly gridStipple?: boolean;
    /** 地面三色轴的颜色 [x, y, z]（原始 sRGB）；没写 = 红绿蓝。Tron = 三根都是主色调（user 10-29「tron三色轴换成主色调」）。 */
    readonly axisColors?: readonly [number, number, number] };
  /** 后处理挂点。 */
  readonly post: { readonly pixelOutline: PixelOutlinePost | null; readonly bloom: BloomPost | null;
    /** 两色抖动（描边那遍的最后一步，按亮度 4×4 有序抖动成 dark / light 两色；要求 pixelOutline 也开着）。1-bit 画风用。 */
    readonly dither?: DitherPost };
  /** 屏幕一刀：像素化 = 一个画面像素放大几倍（CSS 像素；后端按设备像素比取整成整数倍放大）；1 = 原生。rows = 分辨率上限（画面最多几行，整数倍放大铺满，不留黑边）；
   *  look = 屏幕外观（none 最近邻 / crt-tv 电视）。 */
  readonly screen: ScreenId;   // 这个画风默认套哪块屏（用户可在视图 ☰「屏幕」里另选：画风 × 屏幕正交，T106）
  /** 几何预处理挂点（小学的四个风格里像素描边用不到；剪纸 / Tron / 铸铜接边信息、零件、倒角时填）。 */
  readonly geometry: Readonly<Record<string, never>>;
}

/** 选中的两路（user 10-29「纸 线稿是蓝 写实和铜和像素是红」「像素描边蓝色还是配色受不了」）：线稿 / 剪纸 = 蓝（将删红）；写实 / 铸铜 / 像素描边 = 红（将删让成橙）；
 *  Tron / 1-bit = 画风自己的（ownMarks）。墨 #2a2a2a = 编辑器烤进线块的线色（PALETTE.edge）；纸 #f2f0ea = 白模背景（PALETTE.background）。
 *  选中的那一套每个画风写明（2026-12-02）：初始值 = 以前从强调色往白里提出来的那几个（选中的面 0.55、悬停 0.7、Active 的面 0.35、Active 的边 0.45），点 = 边；以后由 user 按画风调。 */
const BLUE = { warn: 0xcc3333 } as const, RED = { warn: 0xf08a00 } as const;
const MARKS_BLUE: MarkColors = { faceSelected: 0x96bde5, faceActive: 0x679fda, faceHover: 0xb9d3ee, edgeSelected: 0x2b6cb0, edgeActive: 0x7eaee0, pointSelected: 0x2b6cb0, pointActive: 0x7eaee0 };
const MARKS_RED: MarkColors = { faceSelected: 0xeda3a6, faceActive: 0xe67a7f, faceHover: 0xf3c2c4, edgeSelected: 0xd8323a, edgeActive: 0xea8e93, pointSelected: 0xd8323a, pointActive: 0xea8e93 };
const INK = 0x2a2a2a, PAPER = 0xf2f0ea;
/** 1-bit 的两色（墨 / 纸）：描边、抖动、平涂底、网格点线都是这两个。 */
const ONEBIT = { ink: 0x111111, paper: 0xf4f1e8 } as const;
/** Tron：青线、近黑底、Clu 橙选中、红将删。 */
const TRON = { ink: 0x3fe6ff, paper: 0x010307, accent: 0xff9a2e, warn: 0xff4d6d } as const;
const MARKS_TRON: MarkColors = { faceSelected: 0xffd2a1, faceActive: 0xffbd77, faceHover: 0xffe1c0, edgeSelected: TRON.accent, edgeActive: 0xffc78c, pointSelected: TRON.accent, pointActive: 0xffc78c };
/** 1-bit：选中 = 墨（边和别的边一样、面 = 网点：灰被抖成两色）。 */
const MARKS_ONEBIT: MarkColors = { faceSelected: 0x949494, faceActive: 0x646464, faceHover: 0xb8b8b8, edgeSelected: ONEBIT.ink, edgeActive: 0x7c7c7c, pointSelected: ONEBIT.ink, pointActive: 0x7c7c7c };

export const PRESETS = {
  /** 白模（现状）：零成本兜底，不是风格。 */
  white: {
    id: "white", name: "线稿", note: "跟着相机的平光 + 线稿（建模时的默认看法）", brief: "建模的默认看法",   // T96 user「白模这个名字不对（sketchup线稿）」：界面叫「线稿」（app 里不出现 SketchUp 字样）；id 不动
    source: "CatsUp 现状（≈ 实验室「最省 · 白模」）",
    colors: { ink: INK, paper: PAPER, ...BLUE }, marks: MARKS_BLUE,
    material: { shade: "camera", mixSpace: "srgb", texFilter: "asset", edges: "all", colorize: "model", flat: null, tron: null, pbr: null, surface: [] },   // all：线稿的线算画风自己的，谁都照画（user 11-13「默认物体有线，在编辑的物体有额外的点，不要改变默认的画风」）
    light: { ground: null, ao: null, env: null },
    post: { pixelOutline: null, bloom: null },
    screen: "native",
    geometry: {},
  },
  /** 像素描边（实验室「像素」分类的门面，10-28 user「像素描边是纯色的poster child」）。 */
  pixelOutline: {
    id: "pixelOutline", name: "像素描边", brief: "1/3 分辨率 + 一格黑描边", note: "按 1/3 分辨率画、最近邻放大，模型外轮廓和前后错开处描一格黑线；不打光、贴图最近邻；模型自己的线稿不画（选中 / 悬停的边、网格、吸附照常按原分辨率画）",
    source: "实验室 平涂 flat.js ·「像素描边」（contrast 0、pixelate 3、pixOutline、outlineTint 1、outlineShade 0.25、outlineDark；BASE 的 pixInner true、outline #1b1b1b、background #fde6bd）",
    colors: { ink: 0x1b1b1b, paper: 0xfde6bd, ...RED }, marks: MARKS_RED,
    material: { shade: "none", mixSpace: "srgb", texFilter: "nearest", edges: "all", colorize: "model", flat: null, tron: null, pbr: null, surface: [] },
    light: { ground: null, ao: null, env: null },
    post: { pixelOutline: { side: "inside", color: 0x1b1b1b, tint: 1, shade: 0.25, darkSide: true, inner: true, width: 1 }, bloom: null },   // inside：线稿画着（edges all），描边和它合成一条
    screen: "pixel3",
    geometry: {},
  },
  /** 1-bit 线稿（2026-10-29 Opus 5.5；user 10-29「到时候1bit也加进来压测」→「先别发明别的画风。半调这种是我们以后可以慢慢grill的，先把已有的线稿画风做好……专注于1bit线稿」）：
   *  线稿的两色版——面是纸（平涂、不打光，模型上没有半调）、线和描边是墨；只有本来就是中间调的东西（网格、选中的面）按 4×4 网点抖成两色。
   *  也是画风翻译器的压测：所有按主分辨率画的东西都在小图里一起变成两色；画布上出现第三种颜色 = 有东西没进小图（探针 probe-onebit）。半调明暗（按光照抖）以后在 Shader 实验室磨（账本 T133）。 */
  onebit: {
    id: "onebit", name: "1-bit 线稿", brief: "黑线白纸（两色）", note: "线稿的两色版：按 1/3 分辨率画，面是纸、线和描边是墨；网格和选中的面是网点。",
    source: "CatsUp 自己的（Opus 2026-10-29）：线稿 + 平涂纸面 + 描边那遍最后两色量化（中间调用 4×4 Bayer 网点）",
    colors: { ...ONEBIT, warn: ONEBIT.ink }, marks: MARKS_ONEBIT,
    material: { shade: "flat", mixSpace: "srgb", texFilter: "nearest", edges: "all", colorize: "none", flat: { base: ONEBIT.paper, shadowTint: 0xffffff, contrast: 0, ramp: 1, steps: 1, soft: 0, lightAz: 0, lightEl: 90 }, tron: null, pbr: null, surface: [],
      ownMarks: true },   // 不闪（user 10-29 先「1bit其实我的建议是可以闪」、试过后「1bit感觉不用闪」）：选中的面 = 更密的网点，选中的边和别的边一样是墨
    light: { ground: null, ao: null, env: null, gridColor: ONEBIT.ink, gridStipple: true },   // 墨色点线（规整，不靠抖动）
    post: { pixelOutline: { side: "inside", color: ONEBIT.ink, tint: 0, shade: 1, darkSide: false, inner: true, width: 1 }, bloom: null, dither: { dark: ONEBIT.ink, light: ONEBIT.paper } },
    screen: "pixel3",
    geometry: {},
  },
  /** 剪纸 · 色纸（实验室「切面」分类；user 10-26「剪纸可能就是多重阴影？」「剪纸也是立体主义」）。 */
  papercut: {
    id: "papercut", name: "剪纸 · 色纸", brief: "色纸 + 多重阴影",
    note: "一件一色的色纸：每个材质一张纸、没上色的是纸白，贴图印不上去；面按朝向分明暗（光跟着相机），零件之间、贴地处叠出一层层硬边的影子（多重阴影：从 20 个方向烘的遮蔽，改完模型停手约 0.25 秒后跟上）；地面是纸色；模型自己的线稿不画",
    source: "实验室 平涂 flat.js ·「剪纸 · 色纸」（colMode part、shadowTint #a7859c、contrast 0.4、ramp 1、bands 2、soft 0.12、ao 0.8、aoSoft 0、aoRadius 0.8、aoGround 2、facet 1、light −30° / 60°、background #f7efe0、ground #efe4cf；BASE 的 base #f2efe8、groundOn 1）",
    colors: { ink: INK, paper: 0xf7efe0, ...BLUE }, marks: MARKS_BLUE,
    material: { shade: "flat", mixSpace: "srgb", texFilter: "asset", edges: "none", colorize: "part", flat: { base: 0xf2efe8, shadowTint: 0xa7859c, contrast: 0.4, ramp: 1, steps: 1, soft: 0.12, lightAz: -30, lightEl: 60 }, tron: null, pbr: null, surface: [] },
    light: { ground: { color: 0xefe4cf, on: 1, grid: 0 }, ao: { amount: 0.8, radius: 0.8, groundRadius: 2, soft: 0 }, env: null },
    post: { pixelOutline: null, bloom: null },
    screen: "native",
    geometry: {},
  },
  /** CRT Tron（实验室「霓虹」分类的门面，10-28 user「tron 复古当poster child」「霓虹除了tron复古都sunset吧」）。 */
  tron: {
    id: "tron", name: "CRT Tron", brief: "青线 + 辉光 + CRT 电视",
    note: "深色的面、青色发光的硬边（轮廓加粗、线芯发白）、被挡住的边淡淡透出来、青色地格；画面最多 240 行、整数倍放大进 CRT 电视（扫描线、荫罩、色度横糊、四角暗）；选中的面被风格认领成 Clu 橙。和实验室不一样：屏幕先不弯、没有街机机框、扫描线那道光不跑、被挡住的边是实线不是虚线",
    source: "实验室 硬边线 tron.js ·「青 Tron · 复古」（lineColor #3fe6ff、lineWidth 1、profile 1.3、lineCore 0.45、hiddenLines 0.12、faceColor #06141e、backColor #1c0b10、shade 0.55、facet 1、bloom 1.0、bloomRadius 0.7、rim 0.25、rimPower 3、background #010307、grid 0.55、vignette 0.55、glowCap 1.8、res ps1 = 240 行、screen crt-tv；Clu 橙 #ff9a2e 是 Opus 选的，待 user 调）",
    colors: { ink: TRON.ink, paper: TRON.paper, warn: TRON.warn }, marks: MARKS_TRON,
    material: { shade: "tron", mixSpace: "srgb", texFilter: "asset", edges: "all", colorize: "none", flat: null, tron: { face: 0x06141e, back: 0x1c0b10, shade: 0.55, rim: 0.25, rimPower: 3, line: TRON.ink, core: 0.45, widthPx: 1, profile: 1.3, hidden: 0.12, select: TRON.accent }, pbr: null, surface: [], ownMarks: true },
    light: { ground: { color: TRON.paper, on: 0, grid: 0 }, ao: null, env: null, gridColor: 0x207380, axisColors: [TRON.ink, TRON.ink, TRON.ink] },   // 地格 = 编辑器的网格（跟单位 / 格距走，T57），线色 = 青线 × 0.5、辉光来提亮；以前地面自己画的那张地格（grid 0.55）退了
    post: { pixelOutline: null, bloom: { amount: 1.0, radius: 0.7, cap: 1.8, vignette: 0.55 } },
    screen: "crt3",   // T85 user「tron的分辨率能不能别那么拉跨。先试下像素描边的分辨率」：240 行太糊 → 像素描边那档（×3）+ CRT 外观；240 行留在屏幕下拉里
    geometry: {},
  },
  /** 写实（实验室「基础」分类，标准金属度 / 粗糙度那套）：照模型上色——材质色和贴图都进底色。**真实材质的底子**：铸铜等 = 写实 + 材料参数 + 涂装车间的表面层（user 10-29「应该是真实材质复用写实，而不是写实复用铸铜！」）。也是 user 场景 4「全量渲染视口」的起点。 */
  realistic: {
    id: "realistic", name: "写实", brief: "照模型上色 + 海天 + 投影",
    note: "照模型上色：材质色和贴图都进底色，光是程序海天（漫反射球谐、镜面按粗糙度）+ 太阳投影 + 世界空间遮蔽（改完模型停手约 0.25 秒后跟上）；背景是那片海天、地面浅灰；模型自己的线稿不画。粗糙度先统一 0.6、不是金属（CatsUp 的材质还没有粗糙度 / 金属度这两项）",
    source: "实验室 表面 material.js ·「写实」（colMode full、rough 0.6、spec 1、envAmt 1、envBg、aoMode 世界空间 × 1、exposure 0.9、ground #9a9a96；useOrm = 读模型的粗糙度 / 金属度——CatsUp 材质没有这两项，用滑杆值；BASE 的 sunAz 35 / sunEl 45、metal 0）",
    colors: { ink: INK, paper: PAPER, ...RED }, marks: MARKS_RED,   // 背景是那片海天；纸只给字的底板 / 界面日夜
    material: { shade: "pbr", mixSpace: "linear", texFilter: "asset", edges: "none", colorize: "model", flat: null, tron: null, pbr: { base: 0xd6d6d6, metal: 0, rough: 0.6, coat: 0, coatRough: 0.05, spec: 1 }, surface: [] },
    light: { ground: { color: 0x9a9a96, on: 1, grid: 0 }, ao: { amount: 1, radius: 0.5, groundRadius: 0.25, soft: 1 }, env: { recipe: "sky-sea", amount: 1, exposure: 0.9, sunAz: 35, sunEl: 45 } },
    post: { pixelOutline: null, bloom: null },
    screen: "native",
    geometry: {},
  },
  /** 铸铜（实验室「雕塑与手办」分类的门面，10-28 user「铸铜是雕塑的poster child」）= 写实 + 青铜的材料参数（不上色、金属、蜡）+ 涂装车间两层（砂铸、铜绿）；露天大件 = 程序海天。 */
  bronze: {
    id: "bronze", name: "铸铜", brief: "青铜 + 铜绿 + 海天",
    colors: { ink: INK, paper: PAPER, ...RED }, marks: MARKS_RED,
    note: "不借模型颜色的青铜：金属高光映出程序海天、太阳打出投影，缝里和凹处积着铜绿（世界空间遮蔽，改完模型停手约 0.25 秒后跟上），表面有砂铸的坑洼和一层蜡；背景是那片海天、地面浅灰；模型自己的线稿不画。和实验室不一样：没有倒角（CatsUp 还没给这个几何通道）、没有镜头炫光",
    source: "实验室 表面 material.js ·「铸铜」（base #b3804e、metal 1、rough 0.38、pattern 9 砂铸 × 0.5、patina 0.75 #3b4632、coat 0.25 / 0.22、spec 1、envSource 程序海天 × 1.1、sunAz 35 / sunEl 45、exposure 0.95、aoMode 世界空间 × 1、ground #9a9a96；BASE 的 aoSoft 1；遮蔽半径照 material.js 模型 0.5 / 地面 0.25；太阳色 1.7 / 1.6 / 1.45、天光 / 地光照 LIGHT 段）",
    material: { shade: "pbr", mixSpace: "linear", texFilter: "asset", edges: "none", colorize: "none", flat: null, tron: null, pbr: { base: 0xb3804e, metal: 1, rough: 0.38, coat: 0.25, coatRough: 0.22, spec: 1 },
      surface: [{ recipe: "sand-cast", amount: 0.5, color: 0 }, { recipe: "patina", amount: 0.75, color: 0x3b4632 }] },   // 写实 + 涂装车间：砂铸 → 铜绿
    light: { ground: { color: 0x9a9a96, on: 1, grid: 0 }, ao: { amount: 1, radius: 0.5, groundRadius: 0.25, soft: 1 }, env: { recipe: "sky-sea", amount: 1.1, exposure: 0.95, sunAz: 35, sunEl: 45 } },
    post: { pixelOutline: null, bloom: null },
    screen: "native",
    geometry: {},
  },
} as const satisfies Record<string, Preset>;
export type PresetId = keyof typeof PRESETS;
export const PRESET_IDS = Object.keys(PRESETS) as PresetId[];
export const isPresetId = (s: unknown): s is PresetId => typeof s === "string" && Object.prototype.hasOwnProperty.call(PRESETS, s);

/** 这个预设要不要走「屏幕」那条路（小图 → 后处理 → 放大 → 叠加层）；白模、剪纸（原生分辨率、没有后处理）= 不走，一次画完。 */
export function isStyled(p: Preset, screen: ScreenPreset = SCREENS[p.screen]): boolean { return screen.pixelate > 1 || screen.rows !== null || screen.look !== "none" || p.post.pixelOutline !== null || p.post.bloom !== null; }

/**
 * 这一帧的 pass 声明（frame graph）：白模 = 膜 + 边直接画进 frame；风格 = 场景画进小图 → 后处理 → 放大进 frame；
 * 地面网格 / 叠加层 / X 光照旧往 frame 上追加画（编辑器的东西按原分辨率，不跟着风格像素化——不变量 7）。
 */
export function presetPasses(p: Preset, screen: ScreenPreset = SCREENS[p.screen]): PassDecl[] {
  const styled = isStyled(p, screen), tgt = styled ? "lowres" : "frame";
  const ps: PassDecl[] = [];
  if (p.light.ao) ps.push({ id: "aoBake", reads: ["stream"], writes: ["ao"] });
  if (p.light.env) ps.push({ id: "envBake", writes: ["env"] });   // 环境图：太阳 / 天空变了才重烘
  const baked = [...(p.light.ao ? ["ao"] : []), ...(p.light.env ? ["env"] : [])];
  if (p.light.ao || p.light.ground || p.light.env) {
    // 地面 / 背景一遍全屏先画，模型追加在上面；遮蔽 = 后台烘的图（内容变了、停手才重烘），地面和模型都读
    ps.push({ id: "ground", reads: baked, writes: [tgt] }, { id: "scene", reads: ["stream", ...baked], appends: [tgt] });
  } else ps.push({ id: "scene", reads: ["stream"], writes: [tgt] });
  ps.push({ id: "grid", appends: [tgt] }, { id: "aux", reads: ["stream", "editor"], appends: [tgt] });   // 网格 + 辅助几何跟内容画（走屏幕那条路 = 进小图；切刀第 2 步：没有叠加层那一遍了）
  if (styled) {
    let cur = "lowres";
    if (p.post.bloom) { ps.push({ id: "glow", reads: ["stream"], writes: ["glow"] }, { id: "bloom", reads: ["glow"], writes: ["bloomLevels"] }, { id: "composite", reads: [cur, "bloomLevels"], writes: ["styled"] }); cur = "styled"; }
    else if (p.post.pixelOutline) { ps.push({ id: "pixelOutline", reads: [cur], writes: ["styled"] }); cur = "styled"; }
    ps.push({ id: "upscale", reads: [cur], writes: ["frame"] });
  }

  return ps;
}
