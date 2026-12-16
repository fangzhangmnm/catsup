// edited 2026-12-10 by Claude Fable 5.2（审 Opus 当天的屏和设备）：引擎只认轴、不认设备（user 12-10「我们引擎看的只有轴，没有设备」）——
//   屏幕轴不再写哪台机器（以前的 kind：gb / casio / brick），拆成面板、像素形状、辉光、残影、塑料壳五块，每块的数都明写；颜色轴多「能显示几档」；像素轴两种都带「看上去多大」。
//   设备和「跟设备」是用户态的事（src/look/devices.ts、src/look/stored.ts）：交到这里的永远是填满的值。
// minccino/contract/look.ts —— 画风的七条轴加选中的那一套颜色：渲染引擎只收这一份值（setLook），不认识画风的名字、不认识入口树。
// edited 2026-12-10 by Claude Fable 5.2（验收第 2 刀）：X 光不在这里（它和画风正交，是视图里单独的一格，第 3 刀；被挡住的边照交互交的标记画）；
//   选中的那一套从「颜色」轴里搬出来、单独一格（颜色轴只管色板、色深、抖动）。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀；设计 = ai-docs/20261209-look-axes-design.md 第二节）
//
// 每条轴的每个值都明写：颜色 = sRGB 的 "#rrggbb"；角度 = 度（名字带 Deg）；画面上的长度 = 像素（名字带 Px，写明是哪种像素）；
// 遮蔽的长度 = 场景半径的倍数（整个场景的包围球半径 = 1）；别的是 0–1 的强度、倍数或个数，各自写在注释里。
// 这一份就是存进文件的样子（工作台的视图里 `look` 那一格），读文件的检查在用户态 src/look/check.ts。
// 引擎画不出来的组合照最近的画，画不出来的每一样交回一句话（RenderProvider.lookGaps）；文件里的值不变。

/** 引擎最大画到多大的 bevel：实验室 lab/core.js 的封顶 0.45：正方形的面上两侧的倒角加起来不超过面的宽；细长的面上「多厚」（水力直径）接近宽的两倍，两侧可以叠在一起。超了照它画、说一句（lookGaps）；文件里的值不动。 */
export const BEVEL_MAX = 0.45;

/** sRGB 颜色，"#rrggbb"（小写、六位）。 */
export type LookColor = string;

/** 光源：环境里照亮模型的那一盏灯（2026-12-16，屏幕和画风工单第 82 件：以前和面的着色同在「光照」一格里，拆成光源归环境、着色归渲染）。
 *  lamp = 一盏灯，只有方向：follow_camera = 跟着相机走（方位、高度是相机空间的度：0 / 0 = 从相机那边正对着照，方位往右为正、高度往上为正）；
 *         不跟相机 = 钉在世界里（度数照天里的太阳那两格：方位从 +Y 往 +X 转，高度从地平面往上）。
 *  sun = 天里的太阳：方向只写在环境的天那一格（LookSky 的 sun_*），这里不另抄一份。 */
export type LookLight =
  | { readonly kind: "lamp"; readonly follow_camera: boolean; readonly azimuth_deg: number; readonly elevation_deg: number }
  | { readonly kind: "sun" };

/** 面的着色：同样的光照在面上，怎么变成画面上的明暗。四档（用语规范 G25、G26；user 2026-12-15/16）；第五种 rim 只有 Tron 用，等第 89 件退役。 */
export type LookShading =
  /** 无明暗：面只有自己的颜色。 */
  | { readonly kind: "shadeless" }
  /** 分阶光照：明暗分成 bands 档（≥ 2；二阶 = 亮面和影子）；soft = 交界软硬（0 = 硬边）；contrast = 明暗强度（0–1）；shadow_tint = 影子里面的颜色乘的色。
   *  屏幕的色板写了影子表（LookPalette.shadows，或者能显示的就是几档灰）= 影子照那张表换颜色，shadow_tint、soft 不看（2026-12-16，屏幕和画风工单第 85 件）。 */
  | { readonly kind: "quantized"; readonly bands: number; readonly soft: number; readonly contrast: number; readonly shadow_tint: LookColor }
  /** 固定管线光照：平滑的明暗 = 面的颜色 ×（1 − contrast ×（1 − shadow_tint）×（1 − 受光））。contrast、shadow_tint 同分阶光照；
   *  falloff = 受光怎么随面的朝向变：two_sided = |N·L|（正对和背对灯一样亮，建模时两面都看得清）；half_lambert = N·L 从 −1…1 挪到 0…1 再平滑过渡（背着灯的一面最暗）。
   *  四档里说的 specular、球面贴图两个开关引擎还没有，所以这里没有格。 */
  | { readonly kind: "fixed_function"; readonly falloff: "two_sided" | "half_lambert"; readonly contrast: number; readonly shadow_tint: LookColor }
  /** 全量渲染：按表面的材料参数、环境里的天和太阳算光（现在 = PBR + 遮蔽，没有 GI）。 */
  | { readonly kind: "standard" }
  /** 轮廓光（Tron 那种）：面不跟模型的颜色（用表面的底色 / 背面色），一盏钉在相机空间的灯给一点明暗（shade = 明暗强度），掠射处亮一圈 rim_color 的光（rim = 强度，rim_power = 收得多紧）。 */
  | { readonly kind: "rim"; readonly shade: number; readonly rim: number; readonly rim_power: number; readonly rim_color: LookColor };

/** 表面上的一层纹理（涂装车间的配方，minccino/paintshop/）：配方名、强度 0–1、颜色（铜绿那种要色的；不要色的照写，不读）。 */
export interface LookSurfaceLayer { readonly recipe: string; readonly amount: number; readonly color: LookColor }
/** 表面：面的颜色从哪来，加上材料参数。
 *  kind：model = 照模型（材质色、画）；part = 一件一色（只认材质色，画印不上）；override = 覆盖成一种材质（不借模型的颜色）。
 *  color = 覆盖时那种材质的颜色（1-bit「不上色」的纸色也是它）；照模型、一件一色时不读：没上色的面是白的（绘制工单第 34 刀，user 12-13「我想在白的盒子上涂」）。
 *  back = 背面的颜色（null = 和正面一样）。
 *  show_textures = 显示贴图（照 Blender 视口着色里那一类开关；user 12-13）：开 = 画（image_mapping 里名字是 color 的那一行的图）照自己的透明度盖在面的底色上，不乘底色；
 *  关 = 只画面的底色。三种 kind 都管：画盖在这种表面自己的底色上（照模型 = 面的颜色，一件一色 = 那一件的颜色，覆盖 = 那种材质的颜色；绘制工单第 49 刀，2026-12-14）。
 *  全量渲染下画到的地方是一层漆：颜色是画的，不是金属（铸铜上画黄色看上去是黄漆，不是黄铜）。名字照用语规范「渲染引擎那一侧用 gamedev 的叫法（texture）」（user 12-09），user 12-14 定 show_textures；
 *  这条轴（表面、kind、color 这几个名字）材质纪元整理文件格式时一起再理（user 12-14）。
 *  metallic、roughness、coat（清漆强度）、coat_roughness、specular（高光）= 0–1，全量渲染时用；layers = 叠上去的表面层，按顺序。
 *  bevel = 倒角（显示上的，不改几何）：硬边倒多宽 = 这里有多厚（这条边两侧两张面的水力直径，取小的）× bevel，0 到 BEVEL_MAX（0 = 不倒）；全量渲染时用。
 *  铸出来的棱锐不起来（实验室 bevelRel；绘制工单第 49 刀，2026-12-14）。 */
export interface LookSurface {
  readonly kind: "model" | "part" | "override";
  readonly color: LookColor;
  readonly back: LookColor | null;
  readonly metallic: number;
  readonly roughness: number;
  readonly coat: number;
  readonly coat_roughness: number;
  readonly specular: number;
  readonly layers: readonly LookSurfaceLayer[];
  readonly show_textures: boolean;
  readonly bevel: number;
}

/** 天（环境图）：程序生成的配方名、环境光强度、曝光、太阳的方位 / 高度（度，世界坐标、Z 朝上）。 */
export interface LookSky { readonly recipe: string; readonly amount: number; readonly exposure: number; readonly sun_azimuth_deg: number; readonly sun_elevation_deg: number }
/** 遮蔽（从 20 个方向烘的世界空间遮蔽）：强度、模型上 / 地面上的长度（场景半径的倍数）、影子边的软（0 = 硬边，剪纸的多重阴影）。 */
export interface LookOcclusion { readonly amount: number; readonly radius: number; readonly ground_radius: number; readonly soft: number }
/** 环境：照文档（根定义上的天空盒、光照）或者覆盖成一种。
 *  覆盖：background = 背景色（有天的时候背景是那片天，这个颜色给字的底板和界面日夜两档）；sky = 天（null = 没有）；ground = 地面（Z = 0 那一面）的颜色（null = 没有地面）；ambient_occlusion = 遮蔽（null = 没有）；grid = 网格线的颜色（画在地面上，所以归环境；不写或 null = 引擎照画风推，有天的画风才写。2026-12-15 user「对」）。 */
export type LookEnvironment =
  | { readonly kind: "document" }
  | { readonly kind: "override"; readonly background: LookColor; readonly sky: LookSky | null; readonly ground: LookColor | null; readonly ambient_occlusion: LookOcclusion | null; readonly grid?: LookColor | null };

/** 选中的那一套颜色（选中、Active Selection、悬停的面 / 边 / 点）+ 警示（刮擦将删、检查）+ 选中的面怎么画。
 *  keep = 视图的「选中色」不换掉它（1-bit 只有两色、Tron 的橙是画风的一部分）。 */
export interface LookMarks {
  readonly face_selected: LookColor; readonly face_active: LookColor; readonly face_hover: LookColor;
  readonly edge_selected: LookColor; readonly edge_active: LookColor;
  readonly point_selected: LookColor; readonly point_active: LookColor;
  readonly warn: LookColor;
  readonly keep: boolean;
  /** 选中的面怎么画（2026-12-10）：fill = 涂面（换成 faceSelected、faceActive 那几色）；edges = 面不涂、它的边亮成选中的边的颜色（Tron：面看不见，user 12-10「边变色同意」）；
   *  tint = 染一层（往那几色拉一半，面上的画还看得见；绘制工单第 34 刀，2026-12-14）。全量渲染的面不管 fill 还是 tint 都是染一层（它本来就这样画）。 */
  readonly faces: "fill" | "edges" | "tint";
}
/** 一块色板：屏幕能显示的几个颜色（第一个最暗），和每个颜色的影子是哪个颜色（第几个，0 起；和 colors 一样长；没有更暗的 = 它自己）。
 *  shadows = null = 没有影子表：分阶光照的影子照 shadow_tint 乘。影子表由写色板的人填，不许串到相反的色相（user 2026-12-16：「如果找到一个明度对但是相反色的，还不如用自己或者更黑」）。 */
export interface LookPalette { readonly colors: readonly LookColor[]; readonly shadows: readonly number[] | null }
/** 颜色：画面像素上最后能出现哪些颜色。
 *  palette = 色板（null = 不限；两色 = 暗、亮，画面按亮度落到这两色上；多于两色 = 吸到最近的那一个，不抖动）；
 *  levels = 能显示几档亮度（null = 不限；2 = 黑白、4 = 四档灰……画面变成这几档灰，灰到屏上是什么颜色归屏幕轴的面板）；有色板时不看这一格；
 *  bitsPerChannel = 色深（每通道几位，null = 不限）；
 *  dither = 档与档之间怎么过渡：none = 不抖动，按最近的一档硬切；ordered_4x4 = 4×4 有序抖动；n64 = 还没有。 */
export interface LookColorAxis {
  readonly palette: LookPalette | null;
  readonly levels: number | null;
  readonly bits_per_channel: number | null;
  readonly dither: "none" | "ordered_4x4" | "n64";
  /** 量化曲线（2026-12-14，user：「二值化的屏幕加一个独立的二值化阈值，这样的话碰到比较暗的场景也可以修」）：量化之前先对亮度做伽马，决定画面落到哪一档；
   *  1 = 不动，小于 1 = 提亮暗部（"auto" 2026-12-16 退役）。只在有档数、色深限制、色板的时候起作用；影子照色板画的时候它是面的前处理，背景、网格、线不过它（第 85 件）；
   *  和屏幕面板的伽马不是一回事（那是量化之后每一档在屏上多亮）。 */
  readonly curve: number;
}

/** 像素描边：画面像素上，模型边界那一圈（inside）或外面一圈（outside）涂成描边色。
 *  color = 固定描边色；followBase = 跟着底色的程度（0 = 固定色，1 = 邻格颜色乘 shade）；shade = 跟着底色时 < 1 压暗、> 1 提亮；darkSide = 取两侧里暗的那一侧；
 *  inner = 内部前后错开处也描。结构线 = 法线断开的地方；法线只在 evaluated sharp_edge 上断开，所以描边不判角度（平滑工单第 6 刀，2026-12-15：crease_deg 退役）。
 *  线宽统一 1 格画面像素（user 12-14：小图里没地方分粗细）。 */
export interface LookPixelOutline { readonly side: "inside" | "outside"; readonly color: LookColor; readonly follow_base: number; readonly shade: number; readonly dark_side: boolean; readonly inner: boolean }
/** 发光的线（Tron）：线色、线芯发白（0–1）、线宽（画面像素）、轮廓加粗倍数、被挡住的边透出多少（0–1）。 */
export interface LookGlowLine { readonly color: LookColor; readonly core: number; readonly width_px: number; readonly profile: number; readonly hidden: number }
/** 画哪些边（美术的说法；user 12-14 pinned）：none = 不画；silhouette = 轮廓；silhouette_structure = 轮廓 + 结构线（结构线 = 硬边 = 明暗断开的边）；
 *  wireframe = 线框（所有的边，软边也画）。画风永远不画软边，除了线框。 */
export type LookEdges = "none" | "silhouette" | "silhouette_structure" | "wireframe";
/** 怎么画（用语规范 G10，user 2026-12-11：「edge_style 就叫edge style」；12-14 收成一个枚举）：line_art = 线稿（沿边画矢量线；像素画风里 1 像素；用语规范 H26）；
 *  pixel_outline = 像素描边（画面上找跳变描一圈）；glow = 发光（矢量线加辉光）。和画哪些边互相独立（user：「发光描边和发光轮廓+硬边都是legitimate的」）。 */
/** 线稿的颜色（2026-12-15，屏幕和画风工单第 58 件；user「线颜色也是需要推荐的，虽然像素画我们就黑吧，然后轮廓和线根据我的像素画经验，没必要区分」）：轮廓和结构线同一个颜色。 */
export type LookEdgeStyle = { readonly kind: "line_art"; readonly color: LookColor } | ({ readonly kind: "pixel_outline" } & LookPixelOutline) | ({ readonly kind: "glow" } & LookGlowLine);
/** 画风的线 = 画哪些边 × 怎么画（2026-12-14 从三个开关 edge_style / outline / glow 收成两格，绘制工单第 51 刀）。编辑线不在这里：它是 UX 交的辅助几何（照一份摆放的边画一遍，overlay 的 OverlayPlacementEdges）。 */
export interface LookLine { readonly edges: LookEdges; readonly edge_style: LookEdgeStyle }

/** 像素：fill = 铺满，一个画面像素 = sizePx 个 CSS 像素（1 = 原生）；fixed = 固定屏，画面 width × height 个像素，放大取放得下的最大整数倍、居中。
 *  sizePx 两种都有 = 一个画面像素看上去多大（CSS 像素；按视角算，见 ai-docs/talks/20261210-screens-and-presets.md 第七轮）：铺满时照它画；
 *  固定屏时屏幕上不用它（倍数跟窗口走），拍缩略图、换成铺满时用它。 */
export type LookPixel =
  | { readonly mode: "fill"; readonly pixel_size: number }
  | { readonly mode: "fixed"; readonly width: number; readonly height: number; readonly pixel_size: number; readonly pixel_aspect: number; readonly fit: boolean }   // fit = 全屏：同一个分辨率按比例放大到撑满画布（扣掉壳的框），可以是非整数倍；false = 取放得下的最大整数倍   // pixel_aspect = 一个画面像素的高 ÷ 宽（1 = 方的；DOS 的 320×200 铺成 4:3 = 1.2）
  | { readonly mode: "ratio"; readonly aspect: number; readonly pixel_size: number };   // ratio = 只定比例（手机、平板这一类）：屏 = 放得下的最大的那块 aspect（宽 ÷ 高）的矩形、居中，里面一个画面像素 = pixel_size 个 CSS 像素（1 = 原生，不降分辨率）；2026-12-14 Claude Opus 5.5（屏幕和画风工单第 27 件）

/** 面板：画面像素在屏上怎么发光（物理照 Shader 实验室 lab/app.js 的 SCREEN_FS）。
 *  none = 没有（最近邻放大）；crt_tv = CRT 电视（复合视频的色度横糊、扫描线、荫罩）；
 *  crt_pc = CRT 电脑显示器（红绿蓝分开的信号、点距细：看不见扫描线和栅格，只有柔边、亮处一圈晕；line_doubling = 显卡把每一行画面送两遍（VGA 的 320×200 模式），一个像素上下两条扫描线、中间一道细暗缝）；
 *  crt_rgb = 接红绿蓝信号的 CRT（街机的显示器）：不串色，扫描线重、荫罩；
 *  backlit = 带背光的液晶：saturation = 颜色留几成（1 = 不褪，PSP-1000 实测要提 1.5 倍才对，所以它是 1/1.5），black = 黑抬到多亮（0 = 真黑，0–1），tint = 背光白点的偏色（画面的颜色乘它；#ffffff = 不偏）；reflective_color = 没有背光的彩色反射屏（暗、灰、对比低）：tint = 反光板的偏色（画面的颜色乘它），black = 黑抬到多亮（0–1）；
 *  reflective_mono = 没有背光的单色反射屏：off = 不通电的颜色（反光板，点和点之间的玻璃），on = 通电到底的颜色，dot = 没亮的点自己的颜色（12864 那种点看得出来；null = 和玻璃一样）；画面的亮度 = 透光率。 */
export type LookPanel =
  | { readonly kind: "none" } | { readonly kind: "crt_tv" } | { readonly kind: "crt_pc"; readonly line_doubling: boolean } | { readonly kind: "crt_rgb" } | { readonly kind: "backlit"; readonly saturation: number; readonly black: number; readonly tint: LookColor } | { readonly kind: "reflective_color"; readonly tint: LookColor; readonly black: number }
  | { readonly kind: "reflective_mono"; readonly off: LookColor; readonly on: LookColor; readonly dot: LookColor | null }
  | { readonly kind: "emissive_mono"; readonly off: LookColor; readonly on: LookColor; readonly dot: LookColor | null };   // 自己发光的单色屏（OLED、VFD）：off = 关着的黑玻璃，on = 点亮的颜色，dot = 没亮的点；没有反射屏的影子和室内光
/** 像素形状（液晶的面板才画；CRT 的条纹归面板自己）：square = 方格，gap = 像素之间的缝占一格的比例（0 = 没有缝）；
 *  ring = 回字格（外框 + 空一圈 + 实心，俄罗斯方块机；没点亮的格子也淡淡印着），不看 gap。 */
export type LookCell = { readonly shape: "square" | "ring"; readonly gap: number }
  | { readonly shape: "char"; readonly gap: number; readonly char_w: number; readonly char_h: number };   // char = 按字分格（1602）：每 char_w × char_h 个点一个字，字和字之间、行和行之间空一个点的位置（那里没有点，只露玻璃）；点和点之间照样有 gap 的缝
/** 辉光：强度、半径（画面高度的比例）、上限（软削顶）。四角暗不归辉光（屏幕的 vignette）。 */
export interface LookGlow { readonly amount: number; readonly radius: number; readonly cap: number }
/** 塑料壳（固定屏 = 屏外面那一圈；铺满 = 画板边缘往里一圈细边：画面取扣掉四边各 4 CSS 像素后放得下的整格、居中，余下是下陷框、最外 1 像素斜面）：frame = 屏四周那道下陷框的颜色，body = 机身塑料的颜色，
 *  depth = 屏嵌得多深（0–1）：屏里四边往里压暗多少照它（0 = 和壳齐平、不压暗）；反射屏的窗框在上沿、左沿投的影子也照它加宽加深。圆角不管压暗。CRT 那一圈黑玻璃是面板的样子，不归它。 */
export interface LookShell { readonly bezel: LookColor; readonly body: LookColor; readonly depth: number;
  /** 屏的四角切成圆的：半径占屏短边的比例（0 = 方的）；切掉的地方是 bezel 的颜色。 */
  readonly corner: number;
  /** 屏上盖着的几块（刘海、灵动岛、挖孔、底部横条）：照屏的位置摆，画成两头圆的长条（宽高一样 = 圆）。 */
  readonly cutouts: readonly LookCutout[] }
/** 屏上盖着的一块：x、y = 中心在屏上的位置（0–1，左上是 0, 0），w、h = 宽高占屏宽、屏高的比例；color = 它的颜色（刘海、挖孔 = 黑，底部横条 = 浅灰）。引擎最多画四块，多的说一句。 */
export interface LookCutout { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly color: LookColor }
/** 屏幕 = 画面像素变成画板上的图的那一半：面板、像素形状、四角暗、辉光（null = 没有）、残影（衰减到 1/e 的秒数，0 = 没有；液晶两头一样慢，CRT 只有亮的那头慢慢暗下去）、塑料壳（null = 没有）。
 *  四角暗（vignette）= 屏自己的压暗（背光照不匀、显像管的玻璃）：0 = 不暗，1 = 四角暗一半；照屏的那块矩形算、在线性光里压，每种面板都一样（2026-12-15 把带背光液晶的、辉光的、CRT 写死的三处并成这一格，user「整理方案 tentative，做」）。
 *  壳的压暗（屏嵌在机身里、窗框投影子）是另一种，归壳的 depth。 */
export interface LookScreen {
  readonly panel: LookPanel;
  readonly cell: LookCell;
  readonly vignette: number;
  readonly bloom: LookGlow | null;
  readonly ghost_seconds: number;
  readonly shell: LookShell | null;
}

/** 画风 = 一格一格的值（2026-12-10 立的时候叫七条轴；2026-12-16 光照拆成光源、面的着色两格），加选中的那一套颜色（marks：2026-12-02 user「选中颜色应该是画风配置的不是推断的」；不是一条轴，跟着画风走）。 */
export interface Look {
  readonly light: LookLight;
  readonly shading: LookShading;
  readonly surface: LookSurface;
  readonly environment: LookEnvironment;
  readonly color: LookColorAxis;
  readonly line: LookLine;
  readonly pixel: LookPixel;
  readonly screen: LookScreen;
  readonly marks: LookMarks;
}
