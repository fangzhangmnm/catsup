// look/environments.ts —— 环境预设表：一个环境预设一起填画风里的三格——光源、环境（天、地面、遮蔽、背景色、网格色）、选中的那一套颜色。
// created 2026-12-15 by Claude Opus 5.5（屏幕和画风工单第 54 件）。user 12-15：
//   「推荐应该跟着天空盒走吧，这么说天空盒子 推荐，以及光照也需要打一个子预设就是环境，是不是这样」
//   （AI：天空盒、地面、遮蔽、光照，再加上推荐色，打包成一个环境预设）「对。然后不用拆的更细吧，因为光照，背景肯定是一起动的，然后它们动了gizmos也会跟着」
// edited 2026-12-16 by Claude Opus 5.5（屏幕和画风工单第 82 件）：「光照」那一格拆开，这里只剩光源（灯跟不跟相机、方位、高度，或者天里的太阳）；面怎么着色归渲染策略（src/look/render-strategies.ts）。换环境不再换着色。
// 和设备预设同一个做法（src/look/devices.ts）：文件里存环境预设的名字（StoredLook.environment_preset）；这三格文件里不写 = 跟环境预设，
// 程序改了这张表 = 跟着它的老文件跟着变；文件里写了哪一格 = 那一格是它自己的。引擎不认识环境预设：交给引擎之前在 src/look/stored.ts 填满。
// 用户看得到的名字、提示不点作品的名字，只点出那个年代（user 12-15「pokemon你看一下怎么避讳，但是能点出nostagia」）。
// 推荐色（网格色、选中色）跟着天走，不跟画风的叶子走：网格压在什么上面、选中色会不会和背景撞，看的是天和地。
// 加一个环境预设 = 下面表里加一行；画风模板写 environment_preset: "<id>"、不写这三格。
import { ENGINE_PLAIN_LOOK, ENV_RECIPES, type LookEnvironment, type LookLight, type LookMarks } from "./render-engine.ts";   // 引擎的东西经 render-engine.ts 拿（翻译层的户口）

/** 一个环境预设填的三格（和 ENV_BLOCKS 一一对上）。 */
export interface EnvironmentFill { readonly light: LookLight; readonly environment: LookEnvironment; readonly marks: LookMarks }
/** 环境预设填的几格（文件里的键）。 */
export const ENV_BLOCKS = ["light", "environment", "marks"] as const;
export type EnvBlock = typeof ENV_BLOCKS[number];

const P = ENGINE_PLAIN_LOOK;
/** 像素天当背景（涂装车间里 pixel = true 的配方）：只当背景画、不当光照；背景色是天没烘好时的底和字的底板。 */
const pixelSky = (recipe: string, grid: string | null, background = "#ffffff"): LookEnvironment => ({ kind: "override", background, sky: { recipe, amount: 1, exposure: 1, sun_azimuth_deg: 35, sun_elevation_deg: 45 }, ground: null, ambient_occlusion: null, grid });
/** 浅蓝天底下的选中色（user 12-15「我觉得蓝吧，舒服，其实现状也蛮舒服了，你高兴的话可以优化一轮」「会不会和天空打」）：
 *  还是蓝，从线稿那套偏青的浅蓝挪到更饱和、偏群青的蓝，和像素天的浅蓝天 #78c8f8 拉开；15 位色量化后几档仍分得开。 */
export const SKY_BLUE_MARKS: LookMarks = { ...P.marks, face_selected: "#5a7cf0", face_active: "#3c5ce0", face_hover: "#a8b8f8", edge_selected: "#2038c0", edge_active: "#5a7cf0", point_selected: "#2038c0", point_active: "#5a7cf0" };

/** 云海的选中色（tentative，user 12-15「先tentative看你说的。我进app试」）：天是深蓝、地是白云，蓝色系怎么选都和天撞，换成暖橙（和蓝天互补，白云上也显眼）。 */
export const WARM_ORANGE_MARKS: LookMarks = { ...P.marks, face_selected: "#f08a3c", face_active: "#e0661c", face_hover: "#f8c090", edge_selected: "#c85a14", edge_active: "#f08a3c", point_selected: "#c85a14", point_active: "#f08a3c" };
/** NDS 银白的选中色（tentative，同上）：银白的底几乎没有颜色，用那一代掌机系统菜单的亮天蓝。 */
export const BRIGHT_SKY_MARKS: LookMarks = { ...P.marks, face_selected: "#48a8f0", face_active: "#1e88e0", face_hover: "#a8d8f8", edge_selected: "#1068c0", edge_active: "#48a8f0", point_selected: "#1068c0", point_active: "#48a8f0" };

// ---- 画风表里原来各自写着的光照、环境、选中色（2026-12-15 收成环境预设时从 src/look/tree.ts 搬来，值一个没改；屏幕和画风工单第 61 件）----
/** 选中的两路（user 10-29「纸 线稿是蓝 写实和铜和像素是红」「像素描边蓝色还是配色受不了」）：蓝 = 线稿 / 剪纸（将删红）；红 = 写实 / 铸铜 / 像素描边（将删让成橙）。
 *  选中的面怎么画不在这里（接口工单第 6 刀，2026-12-16）：涂多浓、涂还是亮一圈边由画风的函数答（src/look/ux/answer.ts）。 */
export const RED: LookMarks = { face_selected: "#eda3a6", face_active: "#e67a7f", face_hover: "#f3c2c4", edge_selected: "#d8323a", edge_active: "#ea8e93", point_selected: "#d8323a", point_active: "#ea8e93", warn: "#f08a00", keep: false };
/** 1-bit：选中 = 墨（边和别的边一样、面 = 网点：灰被抖成两色）；视图的「选中色」不换。 */
export const ONEBIT_SELECTION: LookMarks = { face_selected: "#949494", face_active: "#646464", face_hover: "#b8b8b8", edge_selected: "#111111", edge_active: "#7c7c7c", point_selected: "#111111", point_active: "#7c7c7c", warn: "#111111", keep: true };
/** Tron：Clu 橙选中、红将删（橙是 Opus 选的，待 user 调）；视图的「选中色」不换。 */
export const TRON_SELECTION: LookMarks = { face_selected: "#ffd2a1", face_active: "#ffbd77", face_hover: "#ffe1c0", edge_selected: "#ff9a2e", edge_active: "#ffc78c", point_selected: "#ff9a2e", point_active: "#ffc78c", warn: "#ff4d6d", keep: true };
/** 两色、不抖动（1-bit 线稿、卡西欧）：没有中间调，选中的面涂成墨、悬停不显示；选中的边和别的边一样是墨（2026-12-10 Fable：硬切之后灰会整片落到纸上，网点那一套只有抖动版能用）。视图的「选中色」不换。 */
export const ink2 = (ink: string, paper: string): LookMarks => ({ face_selected: ink, face_active: ink, face_hover: paper, edge_selected: ink, edge_active: ink, point_selected: ink, point_active: ink, warn: ink, keep: true });
/** 四档（GB）：选中的面 = 第二暗的那一档、Active 最暗、悬停第二亮；边和点是最暗那一档。 */
export const GB_SELECTION: LookMarks = { face_selected: "#555555", face_active: "#000000", face_hover: "#aaaaaa", edge_selected: "#000000", edge_active: "#555555", point_selected: "#000000", point_active: "#555555", warn: "#000000", keep: true };
/** 跟相机的平光（引擎自己的那一份用的那一盏：相机右上方一点）。 */
const HEADLIGHT = P.light;
/** 跟着相机、偏左上的一盏灯。 */
const cameraLamp = (azimuth_deg: number, elevation_deg: number): LookLight => ({ kind: "lamp", follow_camera: true, azimuth_deg, elevation_deg });
const SUN: LookLight = { kind: "sun" };
export const noSky = (background: string) => ({ kind: "override", background, sky: null, ground: null, ambient_occlusion: null } as const);
export const SKY = { recipe: "sky_sea", amount: 1, exposure: 0.9, sun_azimuth_deg: 35, sun_elevation_deg: 45 } as const;
/** 程序海天那一套环境（写实、雕塑）：天 + 灰地面 + 遮蔽。 */
const seaSky = (sky: { readonly amount: number; readonly exposure: number }): LookEnvironment => ({ kind: "override", background: "#ffffff", sky: { ...SKY, ...sky }, ground: "#9a9a96", ambient_occlusion: { amount: 1, radius: 0.5, ground_radius: 0.25, soft: 1 } });

/** 环境下拉顶上的几页（2026-12-16，Claude Opus 5.5；user：「环境能也用这种tab吗，你先随便分个组」= 组是 AI 随便分的，没定）。只管下拉怎么排，不进文件。 */
export const ENVIRONMENT_CATEGORIES = [{ id: "pixel", name: "像素" }, { id: "soft", name: "柔光" }, { id: "sky", name: "海天" }, { id: "paper", name: "纸" }, { id: "plain", name: "纯色" }] as const;
export type EnvironmentCategory = typeof ENVIRONMENT_CATEGORIES[number]["id"];
export const ENVIRONMENTS: readonly { readonly id: string; readonly category: EnvironmentCategory; readonly name: string; readonly note: string; readonly fill: EnvironmentFill }[] = [
  // 2026-12-15 从 Shader 实验室取货（pixel-sky-v0.3.27，user「搬一下几个2d的，然后gba是草原2d，nds是y2k」「也搬一个tentative的3d海路」）：
  // 2D = 一块背景板（方位角 × 仰角，没有透视、不往地上投）；推荐色照同一个天原来那一行
  { id: "pixel_meadow_2d", category: "pixel", name: "启程的草原（像素 2D）", note: "启程的草原的背景板版：云都坐在同一个仰角上、平底鼓包；地上碎草和小花，没有透视；跟着相机的灯；网格深一档的草绿", fill: {
    light: HEADLIGHT, environment: pixelSky("pixel_meadow_2d", "#688c5c"), marks: SKY_BLUE_MARKS } },
  // 2026-12-16（屏幕和画风工单第 83 件）：像素画三渲二要看得见影子，灯得从左上照；跟相机的灯正对着模型，看得见的面全在亮的那一档。id 照 pixel_y2k_silver_2d 那一对的做法另开一个，原来那一个不动
  { id: "pixel_meadow_2d_upper_left", category: "pixel", name: "启程的草原（像素 2D）· 左上的灯", note: "同启程的草原，灯从相机的左上方照过来（GBA 用的）", fill: {
    light: cameraLamp(-30, 55), environment: pixelSky("pixel_meadow_2d", "#688c5c"), marks: SKY_BLUE_MARKS } },
  { id: "pixel_ocean_2d", category: "pixel", name: "深蓝的海路（像素 2D）", note: "深蓝的海路的背景板版：粗脖子的柱子云和铁砧，纯色几档的海和碎光，没有倒影；跟着相机的灯；网格浅一档的蓝、选中暖橙（tentative）", fill: {
    light: HEADLIGHT, environment: pixelSky("pixel_ocean_2d", "#7ea6ec"), marks: WARM_ORANGE_MARKS } },
  { id: "pixel_cloud_sea_2d", category: "pixel", name: "云海之上（像素 2D）", note: "云海之上的背景板版：远处照原版长法的小柱子云、前面一层放大的大团积云底座（近大远小，柱子只在远处），锯齿的云海顶，脚下纯色几档；跟着相机的灯；网格蓝灰、选中暖橙（tentative）", fill: {
    light: HEADLIGHT, environment: pixelSky("pixel_cloud_sea_2d", "#8496b8"), marks: WARM_ORANGE_MARKS } },
  { id: "pixel_island_2d", category: "pixel", name: "夏天的海岛（像素 2D）", note: "夏天的海岛的背景板版：扁平的云，海面纯色几档、地平线附近一窄条碎光；跟着相机的灯；网格深一档的青绿、选中暖橙（tentative）", fill: {
    light: HEADLIGHT, environment: pixelSky("pixel_island_2d", "#3aa6a8"), marks: WARM_ORANGE_MARKS } },
  { id: "pixel_y2k_silver_2d", category: "pixel", name: "Y2K 银白（像素 2D）", note: "Y2K 银白的实验室版：白到银蓝的渐变天、地平线一道硬一点的白光和淡青的晕、淡银灰的地面；跟着相机的灯；网格深一档的银蓝、选中亮天蓝（tentative）", fill: {
    light: HEADLIGHT, environment: pixelSky("pixel_y2k_silver_2d", "#8a94a6"), marks: BRIGHT_SKY_MARKS } },
  // 2026-12-15（屏幕和画风工单第 74 件）：画风 NDS 以前在「Y2K 银白」上自己写了一盏灯，越过了环境预设；收成这一个，值一个没改（id 里的 toon 是那时的叫法，存进了文件，不改）
  { id: "pixel_y2k_silver_2d_toon", category: "pixel", name: "Y2K 银白（像素 2D）· 左上的灯", note: "同 Y2K 银白，灯从相机的左上方照过来（NDS 用的）", fill: {
    light: cameraLamp(-30, 55), environment: pixelSky("pixel_y2k_silver_2d", "#8a94a6"), marks: BRIGHT_SKY_MARKS } },
  // 2026-12-16 PSP 那一代的柔的天（实验室 pixel-sky-v0.3.54；名字 user 起的；先进开发版看效果）。网格色、选中色 tentative：两张都是冷色，选中用暖橙
  { id: "soft_leek_green", category: "soft", name: "葱绿之歌", note: "白底、平涂的大圆小圆，深浅几档的青绿，地面一层淡倒影；跟着相机的灯；选中暖橙（tentative）", fill: {
    light: HEADLIGHT, environment: pixelSky("soft_leek_green", "#9fd4ce", "#f7fdfc"), marks: WARM_ORANGE_MARKS } },
  { id: "soft_ice_blue", category: "soft", name: "冰蓝之光", note: "黑底，银灰的薄绸、极光和烟，折边透出冰蓝，地面像黑水；跟着相机的灯；选中暖橙（tentative）", fill: {
    light: HEADLIGHT, environment: pixelSky("soft_ice_blue", "#2c343d", "#090a0b"), marks: WARM_ORANGE_MARKS } },
  { id: "soft_pale_blood", category: "soft", name: "苍白之血", note: "黑底，一个半球扣在平地上，尸体白的兽皮，红只在缝里、墙和地的交界有红光；跟着相机的灯；选中蓝（tentative）", fill: {
    light: HEADLIGHT, environment: pixelSky("soft_pale_blood", "#4a3a3e", "#0b090a"), marks: BRIGHT_SKY_MARKS } },
  // ---- 2026-12-15 从各个画风的叶子收来的（屏幕和画风工单第 61 件；user「把其他画风的环境也收成环境预设」）----
  { id: "paper", category: "paper", name: "纸（线稿）", note: "暖白纸色的背景、没有天和地面；跟着相机的灯；选中是蓝的（建模时的默认看法）", fill: {
    light: HEADLIGHT, environment: P.environment, marks: P.marks } },
  { id: "sea_sky", category: "sky", name: "程序海天", note: "程序画的海和天、灰地面、遮蔽；灯是天里的太阳；选中是红的", fill: {
    light: SUN, environment: seaSky({ amount: 1, exposure: 0.9 }), marks: RED } },
  { id: "sea_sky_bright", category: "sky", name: "程序海天 · 亮一档", note: "同程序海天，天光强一点、曝光高一点（金属雕塑要更多反光）", fill: {
    light: SUN, environment: seaSky({ amount: 1.1, exposure: 0.95 }), marks: RED } },
  { id: "peach_paper", category: "paper", name: "桃色纸", note: "桃色的纸底；选中是红的（像素描边那一套）", fill: {
    light: HEADLIGHT, environment: noSky("#fde6bd"), marks: RED } },
  { id: "cream_paper_two_tone", category: "paper", name: "米白纸 · 两色", note: "米白纸底；选中涂成墨（两色、没有中间调）", fill: {
    light: HEADLIGHT, environment: noSky("#f4f1e8"), marks: ink2("#111111", "#f4f1e8") } },
  { id: "cream_paper_dither", category: "paper", name: "米白纸 · 网点", note: "米白纸底；选中是网点（抖动的两色）", fill: {
    light: HEADLIGHT, environment: noSky("#f4f1e8"), marks: ONEBIT_SELECTION } },
  { id: "white_two_tone", category: "plain", name: "白底 · 两色屏", note: "白底；灯从相机的左上方照过来；选中涂成墨（只有两档的屏）", fill: {
    light: cameraLamp(-30, 55), environment: noSky("#ffffff"), marks: ink2("#000000", "#ffffff") } },
  { id: "white_four_tone", category: "plain", name: "白底 · 四档屏", note: "白底；灯从相机的左上方照过来；选中落在四档上（GB 那种）", fill: {
    light: cameraLamp(-30, 55), environment: noSky("#ffffff"), marks: GB_SELECTION } },
  { id: "white", category: "plain", name: "白底", note: "白底、没有天和地面；跟着相机的灯；选中是蓝的", fill: {
    light: HEADLIGHT, environment: noSky("#ffffff"), marks: P.marks } },
  { id: "black_rim", category: "plain", name: "黑底", note: "近黑的底；选中是橙的（街机 CRT 那种）", fill: {
    light: HEADLIGHT, environment: noSky("#010307"), marks: TRON_SELECTION } },
  { id: "colored_paper_desk", category: "paper", name: "色纸桌面", note: "暖色纸的背景和桌面、遮蔽叠出纸的影子；灯从相机的左上方照过来；选中是蓝的（剪纸那一套）", fill: {
    light: cameraLamp(-30, 60), environment: { kind: "override", background: "#f7efe0", sky: null, ground: "#efe4cf", ambient_occlusion: { amount: 0.8, radius: 0.8, ground_radius: 2, soft: 0 } }, marks: P.marks } },
];
export const environmentFill = (id: string): EnvironmentFill | null => ENVIRONMENTS.find((e) => e.id === id)?.fill ?? null;
/** 一张天的名字（涂装车间里配方的 name；不认识 = id）。 */
export const skyName = (recipe: string): string => (ENV_RECIPES as Record<string, { name: string }>)[recipe]?.name ?? recipe;
export const environmentName = (id: string): string => ENVIRONMENTS.find((e) => e.id === id)?.name ?? id;
