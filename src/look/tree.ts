// edited 2026-12-10 by Claude Fable 5.2：叶子 = 文件里存的那一种画风（StoredLook：带设备的名字，屏的那一半不写 = 跟设备）；像素单独一页，retro = 一台设备一片叶子；
//   1-bit 线稿照实验室改回不抖动，抖动版另开一片（user 12-10）。
// look/tree.ts —— 画风的入口树：大类 → 子分类 → 子子分类 → 叶子；叶子 = 一组七条轴的值（程序里带的数据，不进文件）。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀；设计 = ai-docs/20261209-look-axes-design.md 第四、五节）
//
// user 12-09：「数据上不存大类，只存几条轴；大类是界面上的起点」「轴全，我要砍的是入口」「retro sculpt都有自己的子分类和子子分类」「先文字列表吧」。
// 文件里只存轴的值（视图的 `look`），所以这棵树以后改名、重新分组都不碰存了的文件；树上的 id 只在程序里用。
// 第一版只放引擎画得出来的叶子。七片叶子的值逐项照 2026-12-10 以前渲染引擎里那张画风表（minccino/preset/index.ts，git 历史里）抄的，出处那一列也照抄；
// 改了的只有一处：Tron 的地面（以前是「和背景同色、不画」的一块地面，10-29 退了 Tron 的地格之后它只剩背景色），这里写成没有地面。
// 「我存的」（视图的 `look_presets`）不在这棵树里：它是文件里的数据，界面把它接在树的末尾。
import { ENGINE_PLAIN_LOOK, type LookMarks } from "../minccino/index.ts";
import type { StoredLook } from "./stored.ts";

export type LookEntry =
  | { readonly kind: "group"; readonly id: string; readonly name: string; readonly children: readonly LookEntry[] }
  /** note = 选了之后的一句说明（画面上会怎样）；source = 出处（Shader 实验室哪个插件 · 哪个预设；视觉归 user 调，改值要说清改了什么）。 */
  | { readonly kind: "leaf"; readonly id: string; readonly name: string; readonly note: string; readonly source: string; readonly look: StoredLook };

/** 选中的两路（user 10-29「纸 线稿是蓝 写实和铜和像素是红」「像素描边蓝色还是配色受不了」）：蓝 = 线稿 / 剪纸（将删红）；红 = 写实 / 铸铜 / 像素描边（将删让成橙）。
 *  选中的面 = 染一层（faces: tint，绘制工单第 34 刀：面上的画还看得见）；两色的（1-bit、卡西欧）照旧涂面：没有中间调。 */
const BLUE: LookMarks = ENGINE_PLAIN_LOOK.marks;
const RED: LookMarks = { face_selected: "#eda3a6", face_active: "#e67a7f", face_hover: "#f3c2c4", edge_selected: "#d8323a", edge_active: "#ea8e93", point_selected: "#d8323a", point_active: "#ea8e93", warn: "#f08a00", keep: false, faces: "tint" };
/** 1-bit：选中 = 墨（边和别的边一样、面 = 网点：灰被抖成两色）；视图的「选中色」不换。 */
const ONEBIT_SELECTION: LookMarks = { face_selected: "#949494", face_active: "#646464", face_hover: "#b8b8b8", edge_selected: "#111111", edge_active: "#7c7c7c", point_selected: "#111111", point_active: "#7c7c7c", warn: "#111111", keep: true, faces: "fill" };
/** Tron：Clu 橙选中、红将删（橙是 Opus 选的，待 user 调）；视图的「选中色」不换；选中的面不涂、亮它的边（faces: edges，2026-12-10 user「边变色同意」）。 */
const TRON_SELECTION: LookMarks = { face_selected: "#ffd2a1", face_active: "#ffbd77", face_hover: "#ffe1c0", edge_selected: "#ff9a2e", edge_active: "#ffc78c", point_selected: "#ff9a2e", point_active: "#ffc78c", warn: "#ff4d6d", keep: true, faces: "edges" };

/** 两色、不抖动（1-bit 线稿、卡西欧）：没有中间调，选中的面涂成墨、悬停不显示；选中的边和别的边一样是墨（2026-12-10 Fable：硬切之后灰会整片落到纸上，网点那一套只有抖动版能用）。视图的「选中色」不换。 */
const ink2 = (ink: string, paper: string): LookMarks => ({ face_selected: ink, face_active: ink, face_hover: paper, edge_selected: ink, edge_active: ink, point_selected: ink, point_active: ink, warn: ink, keep: true, faces: "fill" });
/** 四档（GB）：选中的面 = 第二暗的那一档、Active 最暗、悬停第二亮；边和点是最暗那一档。 */
const GB_SELECTION: LookMarks = { face_selected: "#555555", face_active: "#000000", face_hover: "#aaaaaa", edge_selected: "#000000", edge_active: "#555555", point_selected: "#000000", point_active: "#555555", warn: "#000000", keep: true, faces: "tint" };

const P = ENGINE_PLAIN_LOOK;
/** 没上色的面是白的、显示贴图、不是金属、粗糙 0.6（CatsUp 的材质还没有粗糙度 / 金属度这两项）。 */
const MODEL_SURFACE = P.surface;
const PLAIN_COLOR = { palette: null, dither: "none" } as const;
/** 只要一张不分明暗的平面（纸、屏的底）：色阶那种光照、明暗强度 0。 */
const FLAT = { kind: "quantized", bands: 2, soft: 0, ramp: 1, contrast: 0, shadow_tint: "#ffffff", azimuth_deg: 0, elevation_deg: 90 } as const;
const BLACK_OUTLINE = (color: string) => ({ kind: "pixel_outline", side: "inside", color, follow_base: 0, shade: 1, dark_side: false, inner: true, crease_deg: 15 } as const);
/** 像素天当背景（涂装车间里 pixel = true 的配方）：只当背景画、不当光照；背景色是天没烘好时的底（2026-12-15，屏幕和画风工单第 47 件）。 */
const pixelSky = (recipe: string, grid?: string) => ({ kind: "override", background: "#ffffff", sky: { recipe, amount: 1, exposure: 1, sun_azimuth_deg: 35, sun_elevation_deg: 45 }, ground: null, ambient_occlusion: null, ...(grid ? { grid } : {}) } as const);
/** GBA 的选中色（2026-12-15，屏幕和画风工单第 53 件；user「我觉得蓝吧，舒服，其实现状也蛮舒服了，你高兴的话可以优化一轮」「会不会和天空打」）：
 *  还是蓝，从线稿那套偏青的浅蓝挪到更饱和、偏群青的蓝，和像素天的浅蓝天 #78c8f8 拉开；15 位色量化后几档仍分得开。 */
const GBA_MARKS = { ...P.marks, face_selected: "#5a7cf0", face_active: "#3c5ce0", face_hover: "#a8b8f8", edge_selected: "#2038c0", edge_active: "#5a7cf0", point_selected: "#2038c0", point_active: "#5a7cf0" } as const;
const noSky = (background: string) => ({ kind: "override", background, sky: null, ground: null, ambient_occlusion: null } as const);

/** 线稿：跟着相机的平光 + 线稿（建模时的默认看法）；设备 = 无。填满之后 = 渲染引擎自己的那一份（test/look-axes.test.ts 对着）。 */
export const SKETCH_LOOK: StoredLook = {
  lighting: P.lighting, surface: P.surface, environment: P.environment, line: P.line, marks: P.marks, color: PLAIN_COLOR, device: "none",
};

const PIXEL_OUTLINE: StoredLook = {
  lighting: { kind: "unlit" }, surface: MODEL_SURFACE, environment: noSky("#fde6bd"), color: PLAIN_COLOR, marks: RED,
  line: { edges: "silhouette_structure", edge_style: { kind: "pixel_outline", side: "inside", color: "#1b1b1b", follow_base: 1, shade: 0.25, dark_side: true, inner: true, crease_deg: 15 } },   // inside：线稿画着，描边和它合成一条
  device: "none", pixel: { mode: "fill", pixel_size: 3 },
};
/** 1-bit 线稿：白面黑线、两色、不抖动（照实验室「点阵线稿 · 1-bit 线稿」；user 12-10「我其实比较偏好于不用抖动」）。 */
const ONEBIT: StoredLook = {
  lighting: FLAT, surface: { ...MODEL_SURFACE, kind: "override", color: "#f4f1e8" }, environment: noSky("#f4f1e8"),
  color: { palette: ["#111111", "#f4f1e8"], dither: "none" }, marks: ink2("#111111", "#f4f1e8"),
  line: { edges: "silhouette_structure", edge_style: BLACK_OUTLINE("#111111") },
  device: "none", pixel: { mode: "fill", pixel_size: 3 },
};
/** 1-bit 线稿的抖动版（三维 10-29 做的那一份）：中间调用 4×4 网点，选中的面是网点。 */
const ONEBIT_DITHER: StoredLook = { ...ONEBIT, color: { palette: ["#111111", "#f4f1e8"], dither: "ordered_4x4" }, marks: ONEBIT_SELECTION };
const PAPERCUT: StoredLook = {
  lighting: { kind: "quantized", bands: 2, soft: 0.12, ramp: 1, contrast: 0.4, shadow_tint: "#a7859c", azimuth_deg: -30, elevation_deg: 60 },
  surface: { ...MODEL_SURFACE, kind: "part", color: "#f2efe8" },
  environment: { kind: "override", background: "#f7efe0", sky: null, ground: "#efe4cf", ambient_occlusion: { amount: 0.8, radius: 0.8, ground_radius: 2, soft: 0 } },
  color: PLAIN_COLOR, marks: BLUE, line: { edges: "none", edge_style: { kind: "line_art" } }, device: "none",
};
const TRON: StoredLook = {
  // 2026-12-10（user：「tron不应该显示面啊，但是不开x光也不会透视」「完全看不见试一下，模拟矢量显示器」）：面和背面都涂成背景色、不分明暗、没有轮廓光 = 面看不见，
  //   只剩发光的线；面照旧写深度，挡住后面的线（X 光没开就不透）。以前是深蓝黑的面（#06141e / 背面 #1c0b10）+ 明暗 0.55 + 轮廓光 0.25。
  lighting: { kind: "rim", shade: 0, rim: 0, rim_power: 3, rim_color: "#3fe6ff" },
  surface: { ...MODEL_SURFACE, kind: "override", color: "#010307", back: "#010307", show_textures: false }, environment: noSky("#010307"),   // 面看不见：不画贴图（轮廓光那条 shader 也还没接画）
  color: PLAIN_COLOR, marks: TRON_SELECTION,
  line: { edges: "silhouette_structure", edge_style: { kind: "glow", color: "#3fe6ff", core: 0.45, width_px: 1, profile: 1.3, hidden: 0.12 } },
  device: "tron",   // 像素（铺满 ×3）、CRT 电视、辉光、暗角、残影都跟这台设备（src/look/devices.ts）
};
const SKY = { recipe: "sky_sea", amount: 1, exposure: 0.9, sun_azimuth_deg: 35, sun_elevation_deg: 45 } as const;
// 画风的背景默认中性白，有理由的（线稿的纸、剪纸的色纸）才带倾向（user 2026-12-14「所有的东西都默认中性白，只有有理由的比如线稿才带一点点倾向」）。
const REALISTIC: StoredLook = {
  lighting: { kind: "standard" }, surface: { ...MODEL_SURFACE, bevel: 0.05 },
  environment: { kind: "override", background: "#ffffff", sky: SKY, ground: "#9a9a96", ambient_occlusion: { amount: 1, radius: 0.5, ground_radius: 0.25, soft: 1 } },
  color: PLAIN_COLOR, marks: RED, line: { edges: "none", edge_style: { kind: "line_art" } }, device: "none",
};
/** 实验室「表面」里只用到全量光照、程序海天、遮蔽、金属 / 粗糙 / 清漆、涂装车间的表面层、倒角的那几种：照它的预设抄一张表（绘制工单第 49 刀，2026-12-14）。 */
const sculpture = (surface: StoredLook["surface"], sky: { readonly amount: number; readonly exposure: number }): StoredLook => ({
  lighting: { kind: "standard" }, surface,
  environment: { kind: "override", background: "#ffffff", sky: { ...SKY, ...sky }, ground: "#9a9a96", ambient_occlusion: { amount: 1, radius: 0.5, ground_radius: 0.25, soft: 1 } },
  color: PLAIN_COLOR, marks: RED, line: { edges: "none", edge_style: { kind: "line_art" } }, device: "none",
});
const BRONZE: StoredLook = sculpture({ kind: "override", color: "#b3804e", back: null, metallic: 1, roughness: 0.38, coat: 0.25, coat_roughness: 0.22, specular: 1, layers: [{ recipe: "sand_cast", amount: 0.5, color: "#000000" }, { recipe: "patina", amount: 0.75, color: "#3b4632" }], show_textures: true, bevel: 0.12 }, { amount: 1.1, exposure: 0.95 });   // 写实 + 涂装车间：砂铸 → 铜绿；铸出来的棱锐不起来 = 倒角
const CAST_IRON: StoredLook = sculpture({ kind: "override", color: "#5d5e61", back: null, metallic: 0.7, roughness: 0.6, coat: 0.3, coat_roughness: 0.3, specular: 1, layers: [{ recipe: "sand_cast", amount: 1, color: "#000000" }, { recipe: "patina", amount: 0.45, color: "#4a2c1c" }], show_textures: true, bevel: 0.12 }, { amount: 1.1, exposure: 0.95 });   // 坑里生锈（铜绿那一层换成锈色）、一层黑蜡
const STEEL: StoredLook = sculpture({ kind: "override", color: "#c9cdd2", back: null, metallic: 1, roughness: 0.08, coat: 0, coat_roughness: 0.05, specular: 1, layers: [], show_textures: true, bevel: 0.05 }, { amount: 1.1, exposure: 0.95 });
const CLAY_WHITE: StoredLook = sculpture({ kind: "override", color: "#e6e4de", back: null, metallic: 0, roughness: 0.7, coat: 0, coat_roughness: 0.05, specular: 1, layers: [], show_textures: true, bevel: 0.05 }, { amount: 1, exposure: 0.9 });

// ---- retro：一台设备 + 配它的渲染器设置（user 12-10「retro 选的就是这些设备呀」）。屏的那一半（像素、面板、缝、残影、壳、几档）都不写 = 跟设备。 ----
/** 设备上放线稿（彩屏的几台）：跟相机的平光 + 线稿，和 default 的线稿只差设备。 */
const sketchOn = (device: string): StoredLook => ({ ...SKETCH_LOOK, device });
/** 俄罗斯方块机（实验室「复古平台 · 俄罗斯方块机」）：整个画面只有 10×20 个方块，模型压暗、整块剪影点亮，不画线。 */
const BRICK: StoredLook = {
  lighting: FLAT, surface: { ...MODEL_SURFACE, kind: "override", color: "#505050" }, environment: noSky("#ffffff"),
  color: PLAIN_COLOR, marks: ink2("#000000", "#ffffff"), line: { edges: "none", edge_style: { kind: "line_art" } }, device: "brick",
};
/** 卡西欧（实验室「点阵线稿 · 卡西欧 · 线稿」）：白面黑线、不打明暗、不抖动。 */
const CASIO: StoredLook = {
  lighting: FLAT, surface: { ...MODEL_SURFACE, kind: "override", color: "#ffffff" }, environment: noSky("#ffffff"),
  color: PLAIN_COLOR, marks: ink2("#000000", "#ffffff"), line: { edges: "silhouette_structure", edge_style: BLACK_OUTLINE("#000000") }, device: "casio",
};
/** 卡西欧的抖动版：面按朝向分明暗，明暗用 4×4 网点落到两档上（抖动 = 颜色轴，user 12-10「用抖动也是另外一个预设，也可以开」）。 */
const CASIO_DITHER: StoredLook = {
  lighting: { kind: "quantized", bands: 4, soft: 0, ramp: 1, contrast: 1, shadow_tint: "#4a4a4a", azimuth_deg: -30, elevation_deg: 50 },
  surface: { ...MODEL_SURFACE, kind: "override", color: "#e8e8e8" }, environment: noSky("#ffffff"),
  color: { palette: null, dither: "ordered_4x4" }, marks: { ...ONEBIT_SELECTION, edge_selected: "#000000", point_selected: "#000000", warn: "#000000" },
  line: { edges: "silhouette_structure", edge_style: BLACK_OUTLINE("#000000") }, device: "casio",
};
/** GB（实验室「复古平台 · GB 真实屏幕」）：照模型的颜色、面按朝向分三阶，按亮度落到四档上、不抖动（GB 硬件没有抖动），描一圈最深色的边。 */
const GB: StoredLook = {
  lighting: { kind: "quantized", bands: 3, soft: 0, ramp: 1, contrast: 0.9, shadow_tint: "#5a5a5a", azimuth_deg: -30, elevation_deg: 55 },
  surface: { ...MODEL_SURFACE, color: "#d8d8d8" }, environment: noSky("#ffffff"),
  color: PLAIN_COLOR, marks: GB_SELECTION, line: { edges: "silhouette", edge_style: BLACK_OUTLINE("#000000") }, device: "gb",   // 只画轮廓：精灵图那一代的人物只描外圈（user 12-14「gba gb这些人类sprite的设备都用轮廓吧，好看」）
};

const leaf = (id: string, name: string, look: StoredLook, note: string, source: string): LookEntry => ({ kind: "leaf", id, name, note, source, look });
const group = (id: string, name: string, children: readonly LookEntry[]): LookEntry => ({ kind: "group", id, name, children });

/** 入口树。四页：default；像素（不接哪台设备的像素风，user 12-10「像素，算是专门的一个类别」）；retro（一台设备一片叶子，带抖动的另一片）；sculpt。 */
export const LOOK_TREE: readonly LookEntry[] = [
  group("default", "default", [
    leaf("realistic", "写实", REALISTIC, "照模型上色：材质色和贴图都进底色，光是程序海天 + 太阳投影 + 世界空间遮蔽（改完模型停手约 0.25 秒后跟上）；背景是那片海天、地面浅灰；模型自己的线稿不画",
      "实验室 表面 material.js ·「写实」（colMode full、rough 0.6、spec 1、envAmt 1、envBg、aoMode 世界空间 × 1、exposure 0.9、ground #9a9a96；BASE 的 sunAz 35 / sunEl 45、metal 0）"),
    leaf("white-model", "写实白模", CLAY_WHITE, "不借模型颜色，只看光：粗糙度 0.7 的白色塑料，棱上一点圆角；光是程序海天 + 太阳投影 + 世界空间遮蔽",
      "实验室 表面 material.js ·「写实白模」（base #e6e4de、rough 0.7、spec 1、bevelRel 0.05、envAmt 1、envBg、aoMode 世界空间 × 1、exposure 0.9、ground #9a9a96；BASE 的 sunAz 35 / sunEl 45、metal 0）"),
    leaf("sketch", "线稿", SKETCH_LOOK, "跟着相机的平光 + 线稿（建模时的默认看法）", "CatsUp 现状（≈ 实验室「最省 · 白模」）"),
  ]),
  group("pixel", "像素", [
    leaf("pixel-outline", "像素描边", PIXEL_OUTLINE, "按 1/3 分辨率画、最近邻放大，模型外轮廓和前后错开处描一格黑线；不打光",
      "实验室 平涂 flat.js ·「像素描边」（contrast 0、pixelate 3、pixOutline、outlineTint 1、outlineShade 0.25、outlineDark；BASE 的 pixInner true、outline #1b1b1b、background #fde6bd）"),
    leaf("one-bit", "1-bit 线稿", ONEBIT, "线稿的两色版：按 1/3 分辨率画，面是纸、线和描边是墨，不抖动；选中的面涂成墨",
      "实验室 点阵线稿 dotmatrix.js ·「1-bit 线稿」（白面黑线、每个点只有两档、pixelate 3、不接哪台机器）；纸色 #f4f1e8 / 墨色 #111111 是三维 10-29 那一份的"),
    leaf("one-bit-dither", "1-bit 线稿 · 抖动", ONEBIT_DITHER, "1-bit 线稿，中间调用 4×4 网点：网格和选中的面是网点",
      "CatsUp 自己的（Opus 2026-10-29）：线稿 + 平涂纸面 + 描边那遍最后两色量化（中间调用 4×4 Bayer 网点）"),
  ]),
  group("retro", "retro", [
    group("retro-console", "游戏机和掌机", [
      leaf("brick", "俄罗斯方块机", BRICK, "整个画面只有 10×20 个回字格：模型是点亮的一块剪影，不画线；单色反射屏、反应慢", "实验室 复古平台 retro.js ·「俄罗斯方块机」（colMode none、base #505050、pal mono、background #ffffff）"),
      leaf("gb", "GB", GB, "160×144、四档橄榄绿：照模型的颜色按亮度落到四档上、不抖动，面按朝向分阶，只描轮廓（最深色）", "实验室 复古平台 retro.js ·「GB 真实屏幕」（pal dmg、朝向分阶、outline #000000、background #ffffff；光照是色阶那一种近似的）"),
      leaf("gba", "GBA", { ...SKETCH_LOOK, environment: pixelSky("pixel_meadow", "#688c5c"), marks: GBA_MARKS, line: { edges: "silhouette", edge_style: { kind: "line_art" } }, device: "gba" }, "线稿只画轮廓，放到 GBA 上；背景是像素画的海边草地（照宝可梦绿宝石开场）（精灵图那一代只描外圈，user 12-14）：240×160、带背光的液晶（照 SP 背光版）、15 位色", "设备照实验室 复古平台「GBA」的屏和分辨率；渲染器这一半是线稿（实验室是逐顶点光照，引擎还没有）"),
      leaf("gba_cloud_sea", "GBA · 云海", { ...SKETCH_LOOK, environment: pixelSky("pixel_cloud_sea"), marks: GBA_MARKS, line: { edges: "silhouette", edge_style: { kind: "line_art" } }, device: "gba" }, "线稿只画轮廓，放到 GBA 上；背景是像素画的云海（照宝可梦金版标题画面）（精灵图那一代只描外圈，user 12-14）：240×160、带背光的液晶（照 SP 背光版）、15 位色", "设备照实验室 复古平台「GBA」的屏和分辨率；渲染器这一半是线稿（实验室是逐顶点光照，引擎还没有）"),
      leaf("nds", "NDS", { ...SKETCH_LOOK, environment: noSky("#ffffff"), line: { edges: "silhouette", edge_style: BLACK_OUTLINE("#1b1b1b") }, device: "nds" }, "只画轮廓（像素描边）放到 NDS 上：256×192、带背光的液晶、18 位色；NDS 的 3D 硬件真的在做卡通渲染（edge marking），所以只有轮廓（user 12-14）", "设备照实验室 复古平台「NDS」的屏和分辨率；渲染器这一半是线稿"),
      leaf("tv", "老电视游戏机", { ...sketchOn("tv"), environment: noSky("#ffffff") }, "线稿放到接 CRT 电视的游戏机上：320×240、色度横糊、扫描线、荫罩、四角暗", "设备照实验室 复古平台「PS1」「N64 原机」的屏和分辨率；渲染器这一半是线稿"),
      leaf("psp", "PSP", { ...REALISTIC, line: { edges: "none", edge_style: { kind: "line_art" } }, device: "psp" }, "线稿放到 PSP 上：480×272、带背光的液晶、16 位色", "设备照实验室 复古平台「PSP」的屏和分辨率；渲染器这一半是线稿"),
      leaf("crt-tron", "CRT Tron", TRON, "像矢量显示器：面看不见（和背景一个颜色，照样挡住后面的线），只有青色发光的边（轮廓加粗、线芯发白）；按 1/3 分辨率画、放大进街机的 CRT（扫描线、荫罩、色度横糊、四角暗、辉光）；选中的面不涂，它的边亮成 Clu 橙",
      "实验室 硬边线 tron.js ·「青 Tron · 复古」（lineColor #3fe6ff、lineWidth 1、profile 1.3、lineCore 0.45、hiddenLines 0.12、faceColor #06141e、backColor #1c0b10、shade 0.55、bloom 1.0、bloomRadius 0.7、rim 0.25、rimPower 3、background #010307、vignette 0.55、glowCap 1.8、screen crt-tv；Clu 橙 #ff9a2e 是 Opus 选的，待 user 调）"),
    ]),
    group("retro-pc", "电脑", [
      leaf("dos", "DOS", { ...REALISTIC, line: { edges: "none", edge_style: { kind: "line_art" } }, device: "dos" }, "写实那一档、不画线，放到 DOS 的 320×200 上：像素拉高 1.2 倍铺成 4:3、每行画两遍、CRT 显示器", "设备照 DOOM 的 mode 13h（user 12-14「dos先按照标准doom画」）；渲染器这一半是线稿，线的那一对等绘制工单第 51 刀"),
      leaf("vga", "VGA", { ...REALISTIC, line: { edges: "none", edge_style: { kind: "line_art" } }, device: "vga" }, "写实那一档、不画线，放到 800×600 的 CRT 显示器上：几乎不模拟，只有柔边和亮处一圈晕", "红警、CS 那一代（user 12-14「VGA 这一档『几乎不模拟』」）；渲染器这一半是线稿"),
    ]),
    group("retro-module", "液晶模块和小屏", [
      leaf("lcd1602", "1602", { ...CASIO, device: "lcd1602" }, "1602 字符液晶：16 个字 × 2 行、每个字 5×8 个点，字和字之间的空玻璃不显示；画法同卡西欧", "按字分格照小黑屋、读书的 1602 模式（user 12-14「有希望争取一下1602吗」）"),
      leaf("vfd", "VFD", { ...CASIO, device: "vfd", line: { edges: "silhouette_structure", edge_style: { kind: "line_art" } } }, "20×2 个字的点阵荧光显示管：青绿色发光、带辉光；画法同卡西欧", "试用（user 12-14）"),
      leaf("nokia5110", "Nokia 5110", { ...CASIO, line: { edges: "silhouette", edge_style: BLACK_OUTLINE("#000000") }, device: "nokia5110" }, "84×48 的诺基亚单色液晶；画法同卡西欧，只画轮廓（那一代手机游戏是精灵图，user 12-14）", "试用（user 12-14）"),
      leaf("casio", "卡西欧", CASIO, "卡西欧 fx-9750GII 的 128×64 黑白点阵：白面黑线、只有两档、不打明暗、不抖动；屏偏青、反应很慢", "实验室 点阵线稿 dotmatrix.js ·「卡西欧 · 线稿」（res casio、screen lcd-casio；user 10-29「卡西欧线稿放复古里面」）"),
      leaf("lcd12864", "12864", { ...CASIO, device: "lcd12864" }, "12864 液晶模块：128×64 整面点阵、黄绿玻璃、没亮的点也看得见、只有两档；画法同卡西欧（轮廓 + 结构线、不打明暗、贴图压成两档）", "颜色、缝照字模台和小黑屋、读书的液晶屏（user 12-14「我还想要一块12864」）"),
      leaf("oled", "OLED 小屏", { ...CASIO, device: "oled" }, "128×64 的单色 OLED：黑底、线和贴图里深的地方点亮；画法同卡西欧", "试用（user 12-14）"),
      leaf("wenquxing", "文曲星彩屏", { ...SKETCH_LOOK, environment: noSky("#ffffff"), line: { edges: "silhouette", edge_style: BLACK_OUTLINE("#1b1b1b") }, device: "wenquxing" }, "只画轮廓（像素描边）放到文曲星的 320×240 彩屏上：它跑不起 3D，2D 的掌机可以有描线（user 12-14）", "试用（user 12-14）"),
    ]),
  ]),
  group("sculpt", "sculpt", [
    group("paper", "纸", [
      leaf("papercut", "剪纸 · 色纸", PAPERCUT, "一件一色的色纸：每个材质一张纸、没上色的是纸白，画印在纸上；面按朝向分明暗（光跟着相机），零件之间、贴地处叠出一层层硬边的影子；地面是纸色；模型自己的线稿不画",
        "实验室 平涂 flat.js ·「剪纸 · 色纸」（colMode part、shadowTint #a7859c、contrast 0.4、ramp 1、bands 2、soft 0.12、ao 0.8、aoSoft 0、aoRadius 0.8、aoGround 2、light −30° / 60°、background #f7efe0、ground #efe4cf；BASE 的 base #f2efe8）"),
    ]),
    group("metal", "金属", [
      leaf("bronze", "铸铜", BRONZE, "不借模型颜色的青铜：金属高光映出程序海天、太阳打出投影，缝里和凹处积着铜绿，表面有砂铸的坑洼和一层蜡，棱是铸出来的圆；画上去的是一层漆；背景是那片海天、地面浅灰；模型自己的线稿不画",
        "实验室 表面 material.js ·「铸铜」（base #b3804e、metal 1、rough 0.38、pattern 9 砂铸 × 0.5、patina 0.75 #3b4632、coat 0.25 / 0.22、spec 1、bevelRel 0.12、envSource 程序海天 × 1.1、sunAz 35 / sunEl 45、exposure 0.95、aoMode 世界空间 × 1、ground #9a9a96）"),
      leaf("cast-iron", "铸铁", CAST_IRON, "砂铸铁：暗灰、粗、砂眼，坑里和凹处生锈，收尾一层黑蜡，棱是铸出来的圆；光和背景同铸铜",
        "实验室 表面 material.js ·「铸铁」（base #5d5e61、metal 0.7、rough 0.6、pattern 9 砂铸 × 1、patina 0.45 #4a2c1c、coat 0.3 / 0.3、spec 1、bevelRel 0.12、envSource 程序海天 × 1.1、sunAz 35 / sunEl 45、exposure 0.95、aoMode 世界空间 × 1、ground #9a9a96）"),
      leaf("steel", "钢铁雕塑", STEEL, "镜面抛光的不锈钢（云门、Koons 的气球狗那种）：金属度 1、粗糙度 0.08，太阳的倒影小而亮，棱上一点圆角；光和背景同铸铜",
        "实验室 表面 material.js ·「钢铁雕塑」（base #c9cdd2、metal 1、rough 0.08、spec 1、bevelRel 0.05、envAmt 1.1、envBg、aoMode 世界空间 × 1、exposure 0.95、ground #9a9a96；BASE 的 sunAz 35 / sunEl 45；实验室的镜头炫光 bloom 0.3 / star 0.25 三维还没有，没抄）"),
    ]),
  ]),
];

/** 树上的全部叶子（深度优先，按树里的顺序）。 */
export function lookLeaves(tree: readonly LookEntry[] = LOOK_TREE): Extract<LookEntry, { kind: "leaf" }>[] {
  return tree.flatMap((e) => (e.kind === "leaf" ? [e] : lookLeaves(e.children)));
}
