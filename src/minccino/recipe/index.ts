// minccino/recipe/ —— 引擎自己的旋钮（配方）：一个全量引擎 + 在四个挂点上拧的一组旋钮（骨架稿 v2 不变量 4）；屏幕一刀单列（不变量 6）。
// 四个挂点：材质翻译 / 光与环境 / 后处理 / 几何预处理（几何预处理这一挂点还没人用）。
// created 2026-10-29 by Claude Opus 5.5（Tron 纪元第 1 步：像素描边；那时叫 minccino/preset/，里面是七种画风的表）
// edited 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀）：引擎只收七条轴的值（contract/look.ts），画风的名字和表搬到用户态 src/look/。
//   这里只剩引擎内部的旋钮（Recipe）和怎么排一帧的 pass；轴 → 旋钮的翻译在 ./compile.ts。Recipe 不出引擎的门牌。
//   退掉的：texFilter、mixSpace、geometry（没人读）、blink（标记闪：没有一条轴能开它）、地面的地格（Tron 的地格 10-29 起就是 0）。
import type { PassDecl } from "../graph/frame-graph.ts";
import type { EnvRecipeId, SurfaceRecipeId } from "../paintshop/index.ts";
export { isDarkPaper } from "./colors.ts";

/** 量化（后处理挂点，描边那一遍的末尾）：画面的亮度按「暗 → 亮」这一段归一，落到 levels 档上（2 = 两色），每档 = 暗和亮之间的一个颜色；
 *  dither = 档与档之间用 4×4 有序抖动过渡（false = 按最近的一档硬切）；bits = 最后每通道再收到几位（null = 不收）。levels = null = 不照亮度分档。
 *  colors = 一批颜色的色板（第一个最暗；吸到最近的一个，不分档、不抖动；null = 没有）。算式只有一份 = providers/three/palette-snap.ts。 */
export interface QuantizePost { readonly levels: number | null; readonly dark: number; readonly light: number; readonly colors: readonly number[] | null; readonly dither: boolean; readonly bits: number | null; /** 量化曲线：伽马（1 = 不动）。 */ readonly curve: number }
/** 一批颜色的色板最多几个（shader 里的数组一样长）。 */
export const PALETTE_MAX = 32;
/** 影子照色板画（屏幕和画风工单第 85 件）：分阶光照遇上写了影子表的色板。底色 → curve → 吸到 palette → 背光的格照 shadows 换（第 i 个颜色的影子是第几个）。
 *  有它的时候面直接输出色板里的颜色，后处理的量化只保底（那一份的 curve = 1）。 */
export interface PaletteShadow { readonly palette: QuantizePost; readonly curve: number; readonly shadows: readonly number[] }
/** 像素描边后处理（实验室公用件 `ShaderLab.pixelOutline`，lab/core.js）：背景挨着模型的那一格涂成描边色；可选内部深度跳变也描。 */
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
  /** 结构线也描：小图里法线断开（evaluated sharp_edge）的地方描一格（绘制工单第 53 刀，user 12-14「可以，要」）。 */
  readonly structure: boolean;
}

/** 平涂明暗（实验室 flat.js 剪纸那几项；光从哪来 = light.key）：色阶数、交界软硬、渐变（1 = 不分阶）、阴影乘的偏色、明暗强度；没上色的面用 base。 */
export interface FlatShade {
  readonly base: number;
  readonly shadowTint: number;
  readonly contrast: number;
  readonly ramp: number;
  /** 色阶数 − 1（实验室 uSteps = max(1, round(bands) − 1)）。 */
  readonly steps: number;
  readonly soft: number;
  /** 影子照色板画（null = 影子乘 shadowTint）；有它的时候 shadowTint、soft 不看，contrast 只看是不是 0。 */
  readonly shadow: PaletteShadow | null;
}
/** 那一盏灯的方向（度）：跟相机 = 相机空间；不跟 = 世界空间，和天里的太阳同一种度数（轴上 LookLight 的说明）。全量渲染、轮廓光不看它。 */
export interface KeyLight { readonly followCamera: boolean; readonly az: number; readonly el: number }
/** 轮廓光的面（实验室 tron.js「青 Tron · 复古」的面那一半）：正面 / 背面色、明暗强度、轮廓光的强度 / 收紧 / 颜色、选中的面被拉向的颜色。 */
export interface TronFace { readonly face: number; readonly back: number; readonly shade: number; readonly rim: number; readonly rimPower: number; readonly rimColor: number; readonly select: number }
/** 发光的线（tron.js 的线那一半）：线色、线芯发白、线宽（画面像素）、轮廓加粗倍数、被挡住的边的不透明度。 */
export interface GlowLine { readonly line: number; readonly core: number; readonly widthPx: number; readonly profile: number; readonly hidden: number }
/** 写实的底子（实验室 material.js「表面」）：底色（照模型上色时只给没上色的面）、金属、粗糙、清漆（强度 / 粗糙）、高光。 */
/** bevel = 倒角宽度占「这里有多厚」的比例（0 到 BEVEL_MAX，0 = 不倒；多厚由引擎的 bevel-edges.ts 照几何交的拓扑事实算）。 */
export interface PbrShade { readonly base: number; readonly metal: number; readonly rough: number; readonly coat: number; readonly coatRough: number; readonly spec: number; readonly bevel: number }
/** 涂装车间的一层表面纹理（minccino/paintshop/）：配方 id + 强度 + 颜色（铜绿那种要色的）。 */
export interface SurfaceLayer { readonly recipe: SurfaceRecipeId; readonly amount: number; readonly color: number }
/** 环境（光与环境挂点）：涂装车间的环境配方、环境光强度、曝光、太阳方位 / 高度（度）。 */
export interface EnvLight { readonly recipe: EnvRecipeId; readonly amount: number; readonly exposure: number; readonly sunAz: number; readonly sunEl: number }
/** 辉光（后处理挂点）：强度、半径、上限（软削顶）。 */
export interface BloomPost { readonly amount: number; readonly radius: number; readonly cap: number }
/** 世界空间遮蔽（实验室 20 方向深度图）：强度、模型上 / 地面上的长度（场景半径 = 1）、影子边的软（0 = 硬边碎片感，剪纸的多重阴影）。 */
export interface AoParams { readonly amount: number; readonly radius: number; readonly groundRadius: number; readonly soft: number }
/** 面板的号（放大那一遍的着色器照它分支）：0 没有、1 CRT 电视、2 CRT 显示器、3 背光液晶、4 反射单色、5 反射彩色。 */
export type PanelMode = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;   // 7 = 自己发光的单色屏（OLED、VFD）   // 6 = 接红绿蓝信号的 CRT（街机）
/** 屏幕：pixelate = 一个画面像素放大几倍（CSS 像素；按设备像素比取整成整数倍）；fixed = 固定屏（画面就这么多像素，放大取整数倍、居中；null = 铺满）；
 *  panel = 面板的号，off / on = 反射单色屏的两色；gap = 像素之间的缝（一格的比例）；ring = 回字格；ghost = 残影衰减到 1/e 的秒数（0 = 没有）；
 *  shell = 塑料壳（null = 没有；固定屏 = 屏外面那一圈，没有壳外面涂黑；铺满 = 画板边缘往里一圈细边，画面整格、居中）。有壳时屏里四边压暗。 */
export interface ScreenRecipe {
  readonly pixelate: number; readonly fixed: { readonly width: number; readonly height: number; readonly aspect: number; readonly fit: boolean } | null;
  /** 只定比例（像素轴的 ratio）：屏 = 放得下的最大的 aspect（宽 ÷ 高）矩形，pixelate 照常是一个画面像素几个 CSS 像素；null = 不是这一种。每帧照画布换成固定屏（render3 的 fixedNow）。 */
  readonly ratio: { readonly aspect: number } | null;
  /** CRT 显示器每一行画面送两遍（panel = 2 时才看）。 */
  readonly lineDoubling: boolean;
  /** 单色反射屏没亮的点（null = 和玻璃 off 一样）；彩色反射屏的偏色和黑抬多亮。 */
  readonly dot: number | null; readonly reflTint: number; readonly reflBlack: number;
  /** 按字分格：一个字几列 × 几行点（null = 不分格）；格外面那一列、一行没有点。 */
  readonly charCell: readonly [number, number] | null;
  /** 单色屏只有两档（亮 / 灭）：面板这一步把每个点按亮度一刀切（真屏的点只有通电、不通电；上游漏进来的中间调不显示成灰）。 */
  readonly binary: boolean;
  readonly panel: PanelMode; readonly off: number; readonly on: number; readonly gap: number; readonly ring: boolean;
  /** 带背光的液晶：颜色留几成、黑抬到多亮（别的面板 = 1 / 0）。 */
  readonly backlit: { readonly saturation: number; readonly black: number };
  /** 屏自己的四角暗（0 = 不暗；轴上屏幕的 vignette）。 */
  readonly vignette: number;
  readonly ghost: number;
  readonly shell: { readonly frame: number; readonly body: number; readonly depth: number; readonly corner: number; readonly cutouts: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly color: number }[] } | null;
}

/** 引擎这一帧拧的全部旋钮（轴 → 旋钮 = ./compile.ts）。 */
export interface Recipe {
  /** 背景（有环境图时背景是那片天，这个颜色给字的底板）。 */
  readonly colors: { readonly paper: number };
  /** 选中的面往状态色拉一半、不换掉（画风的 marks.faces = tint；绘制工单第 34 刀：画还看得见）。 */
  readonly facesTint: boolean;
  /** 材质翻译挂点：面怎么上明暗（camera = 跟相机平光 / none = 不打光 / flat = 平涂 / rim = 轮廓光 / pbr = 全量）、模型的边画不画（all / none；正在编辑的那一层的结构线照画）、
   *  上色方式（model = 照模型；part = 一件一色；none = 不借模型的颜色）、画显示不显示（表面照模型的颜色、并且「显示贴图」开着）、发光的线（null = 普通的线）。 */
  readonly material: { readonly shade: "camera" | "none" | "flat" | "rim" | "pbr"; readonly edges: "none" | "all"; /** edges = all 时画哪些边（绘制工单第 53 刀）。 */ readonly lineEdges: "silhouette" | "silhouette_structure" | "wireframe"; /** 线稿的颜色（0xRRGGBB，sRGB；轮廓和结构线同一个；2026-12-15）。 */ readonly lineColor: number; readonly colorize: "model" | "part" | "none"; readonly showTextures: boolean;
    readonly flat: FlatShade | null; readonly rim: TronFace | null; readonly glow: GlowLine | null; readonly pbr: PbrShade | null; readonly surface: readonly SurfaceLayer[] };
  /** 光与环境挂点：那一盏灯、地面（z = 0，null = 没有）、世界空间遮蔽（null = 没有）、环境图（null = 没有）、
   *  走屏幕那条路时网格线的颜色（不写 = 背景 × 网格系数）、网格线画成点线、地面三色轴的颜色（不写 = 红绿蓝）。 */
  readonly light: { readonly key: KeyLight; readonly ground: { readonly color: number } | null; readonly ao: AoParams | null; readonly env: EnvLight | null;
    readonly gridColor?: number; readonly gridStipple?: boolean; readonly axisColors?: readonly [number, number, number] };
  /** 后处理挂点：像素描边、辉光、两色抖动。 */
  readonly post: { readonly pixelOutline: PixelOutlinePost | null; readonly bloom: BloomPost | null; readonly quantize: QuantizePost | null };
  readonly screen: ScreenRecipe;
}

/** 这个配方要不要走「屏幕」那条路（小图 → 后处理 → 放大 → 叠加层）：原生分辨率、没有后处理 = 不走，一次画完。 */
export function isStyled(p: Recipe): boolean {
  const s = p.screen;
  return s.pixelate > 1 || s.fixed !== null || s.ratio !== null || s.panel !== 0 || s.ghost > 0 || s.shell !== null || p.post.pixelOutline !== null || p.post.bloom !== null || p.post.quantize !== null;
}

/**
 * 这一帧的 pass 声明（frame graph）：不走屏幕 = 膜 + 边直接画进 frame；走屏幕 = 场景画进小图 → 后处理 → 放大进 frame；
 * 地面网格 / 辅助几何跟内容画（编辑器的东西不另画一遍）。
 */
export function recipePasses(p: Recipe): PassDecl[] {
  const styled = isStyled(p), tgt = styled ? "lowres" : "frame";
  const ps: PassDecl[] = [];
  if (p.light.ao) ps.push({ id: "aoBake", reads: ["stream"], writes: ["ao"] });
  if (p.light.env) ps.push({ id: "envBake", writes: ["env"] });   // 环境图：太阳 / 天空变了才重烘
  const baked = [...(p.light.ao ? ["ao"] : []), ...(p.light.env ? ["env"] : [])];
  if (p.light.ao || p.light.ground || p.light.env) {
    // 地面 / 背景一遍全屏先画，模型追加在上面；遮蔽 = 后台烘的图（内容变了、停手才重烘），地面和模型都读
    ps.push({ id: "ground", reads: baked, writes: [tgt] }, { id: "scene", reads: ["stream", ...baked], appends: [tgt] });
  } else ps.push({ id: "scene", reads: ["stream"], writes: [tgt] });
  ps.push({ id: "grid", appends: [tgt] }, { id: "aux", reads: ["stream", "editor"], appends: [tgt] });   // 网格 + 辅助几何跟内容画（走屏幕那条路 = 进小图）
  if (styled) {
    let cur = "lowres";
    if (p.post.bloom) { ps.push({ id: "glow", reads: ["stream"], writes: ["glow"] }, { id: "bloom", reads: ["glow"], writes: ["bloomLevels"] }, { id: "composite", reads: [cur, "bloomLevels"], writes: ["styled"] }); cur = "styled"; }
    else if (p.post.pixelOutline) { ps.push({ id: "pixelOutline", reads: [cur], writes: ["styled"] }); cur = "styled"; }
    ps.push({ id: "upscale", reads: [cur], writes: ["frame"] });
  }
  return ps;
}
export { compileLook, lookGapsOf, ENGINE_PLAIN_LOOK, type CompiledLook } from "./compile.ts";
