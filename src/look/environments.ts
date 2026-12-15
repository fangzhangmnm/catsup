// look/environments.ts —— 环境预设表：一个环境预设一起填画风里的三格——光照、环境（天、地面、遮蔽、背景色、网格色）、选中的那一套颜色。
// created 2026-12-15 by Claude Opus 5.5（屏幕和画风工单第 54 件）。user 12-15：
//   「推荐应该跟着天空盒走吧，这么说天空盒子 推荐，以及光照也需要打一个子预设就是环境，是不是这样」
//   （AI：天空盒、地面、遮蔽、光照，再加上推荐色，打包成一个环境预设）「对。然后不用拆的更细吧，因为光照，背景肯定是一起动的，然后它们动了gizmos也会跟着」
// 和设备预设同一个做法（src/look/devices.ts）：文件里存环境预设的名字（StoredLook.environment_preset）；这三格文件里不写 = 跟环境预设，
// 程序改了这张表 = 跟着它的老文件跟着变；文件里写了哪一格 = 那一格是它自己的。引擎不认识环境预设：交给引擎之前在 src/look/stored.ts 填满。
// 用户看得到的名字、提示不点作品的名字，只点出那个年代（user 12-15「pokemon你看一下怎么避讳，但是能点出nostagia」）。
// 推荐色（网格色、选中色）跟着天走，不跟画风的叶子走：网格压在什么上面、选中色会不会和背景撞，看的是天和地。
// 加一个环境预设 = 下面表里加一行；画风模板写 environment_preset: "<id>"、不写这三格。
import { ENGINE_PLAIN_LOOK, ENV_RECIPES, type LookEnvironment, type LookLighting, type LookMarks } from "./check.ts";   // 引擎的东西经 check.ts 那条现成的 import 拿（翻译层的户口）

/** 一个环境预设填的三格（和 ENV_BLOCKS 一一对上）。 */
export interface EnvironmentFill { readonly lighting: LookLighting; readonly environment: LookEnvironment; readonly marks: LookMarks }
/** 环境预设填的几格（文件里的键）。 */
export const ENV_BLOCKS = ["lighting", "environment", "marks"] as const;
export type EnvBlock = typeof ENV_BLOCKS[number];

const P = ENGINE_PLAIN_LOOK;
/** 像素天当背景（涂装车间里 pixel = true 的配方）：只当背景画、不当光照；背景色是天没烘好时的底和字的底板。 */
const pixelSky = (recipe: string, grid: string | null): LookEnvironment => ({ kind: "override", background: "#ffffff", sky: { recipe, amount: 1, exposure: 1, sun_azimuth_deg: 35, sun_elevation_deg: 45 }, ground: null, ambient_occlusion: null, grid });
/** 浅蓝天底下的选中色（user 12-15「我觉得蓝吧，舒服，其实现状也蛮舒服了，你高兴的话可以优化一轮」「会不会和天空打」）：
 *  还是蓝，从线稿那套偏青的浅蓝挪到更饱和、偏群青的蓝，和像素天的浅蓝天 #78c8f8 拉开；15 位色量化后几档仍分得开。 */
const SKY_BLUE_MARKS: LookMarks = { ...P.marks, face_selected: "#5a7cf0", face_active: "#3c5ce0", face_hover: "#a8b8f8", edge_selected: "#2038c0", edge_active: "#5a7cf0", point_selected: "#2038c0", point_active: "#5a7cf0" };

/** 云海的选中色（tentative，user 12-15「先tentative看你说的。我进app试」）：天是深蓝、地是白云，蓝色系怎么选都和天撞，换成暖橙（和蓝天互补，白云上也显眼）。 */
const WARM_ORANGE_MARKS: LookMarks = { ...P.marks, face_selected: "#f08a3c", face_active: "#e0661c", face_hover: "#f8c090", edge_selected: "#c85a14", edge_active: "#f08a3c", point_selected: "#c85a14", point_active: "#f08a3c" };
/** NDS 银白的选中色（tentative，同上）：银白的底几乎没有颜色，用那一代掌机系统菜单的亮天蓝。 */
const BRIGHT_SKY_MARKS: LookMarks = { ...P.marks, face_selected: "#48a8f0", face_active: "#1e88e0", face_hover: "#a8d8f8", edge_selected: "#1068c0", edge_active: "#48a8f0", point_selected: "#1068c0", point_active: "#48a8f0" };

// ---- 画风表里原来各自写着的光照、环境、选中色（2026-12-15 收成环境预设时从 src/look/tree.ts 搬来，值一个没改；屏幕和画风工单第 61 件）----
/** 选中的两路（user 10-29「纸 线稿是蓝 写实和铜和像素是红」「像素描边蓝色还是配色受不了」）：蓝 = 线稿 / 剪纸（将删红）；红 = 写实 / 铸铜 / 像素描边（将删让成橙）。
 *  选中的面 = 染一层（faces: tint，绘制工单第 34 刀：面上的画还看得见）；两色的（1-bit、卡西欧）照旧涂面：没有中间调。 */
export const RED: LookMarks = { face_selected: "#eda3a6", face_active: "#e67a7f", face_hover: "#f3c2c4", edge_selected: "#d8323a", edge_active: "#ea8e93", point_selected: "#d8323a", point_active: "#ea8e93", warn: "#f08a00", keep: false, faces: "tint" };
/** 1-bit：选中 = 墨（边和别的边一样、面 = 网点：灰被抖成两色）；视图的「选中色」不换。 */
export const ONEBIT_SELECTION: LookMarks = { face_selected: "#949494", face_active: "#646464", face_hover: "#b8b8b8", edge_selected: "#111111", edge_active: "#7c7c7c", point_selected: "#111111", point_active: "#7c7c7c", warn: "#111111", keep: true, faces: "fill" };
/** Tron：Clu 橙选中、红将删（橙是 Opus 选的，待 user 调）；视图的「选中色」不换；选中的面不涂、亮它的边（faces: edges，2026-12-10 user「边变色同意」）。 */
export const TRON_SELECTION: LookMarks = { face_selected: "#ffd2a1", face_active: "#ffbd77", face_hover: "#ffe1c0", edge_selected: "#ff9a2e", edge_active: "#ffc78c", point_selected: "#ff9a2e", point_active: "#ffc78c", warn: "#ff4d6d", keep: true, faces: "edges" };
/** 两色、不抖动（1-bit 线稿、卡西欧）：没有中间调，选中的面涂成墨、悬停不显示；选中的边和别的边一样是墨（2026-12-10 Fable：硬切之后灰会整片落到纸上，网点那一套只有抖动版能用）。视图的「选中色」不换。 */
export const ink2 = (ink: string, paper: string): LookMarks => ({ face_selected: ink, face_active: ink, face_hover: paper, edge_selected: ink, edge_active: ink, point_selected: ink, point_active: ink, warn: ink, keep: true, faces: "fill" });
/** 四档（GB）：选中的面 = 第二暗的那一档、Active 最暗、悬停第二亮；边和点是最暗那一档。 */
export const GB_SELECTION: LookMarks = { face_selected: "#555555", face_active: "#000000", face_hover: "#aaaaaa", edge_selected: "#000000", edge_active: "#555555", point_selected: "#000000", point_active: "#555555", warn: "#000000", keep: true, faces: "tint" };
/** 只要一张不分明暗的平面（纸、屏的底）：色阶那种光照、明暗强度 0。 */
export const FLAT = { kind: "quantized", bands: 2, soft: 0, ramp: 1, contrast: 0, shadow_tint: "#ffffff", azimuth_deg: 0, elevation_deg: 90 } as const;
export const noSky = (background: string) => ({ kind: "override", background, sky: null, ground: null, ambient_occlusion: null } as const);
export const SKY = { recipe: "sky_sea", amount: 1, exposure: 0.9, sun_azimuth_deg: 35, sun_elevation_deg: 45 } as const;
/** 程序海天那一套环境（写实、雕塑）：天 + 灰地面 + 遮蔽。 */
const seaSky = (sky: { readonly amount: number; readonly exposure: number }): LookEnvironment => ({ kind: "override", background: "#ffffff", sky: { ...SKY, ...sky }, ground: "#9a9a96", ambient_occlusion: { amount: 1, radius: 0.5, ground_radius: 0.25, soft: 1 } });

export const ENVIRONMENTS: readonly { readonly id: string; readonly name: string; readonly note: string; readonly fill: EnvironmentFill }[] = [
  { id: "pixel_meadow", name: "启程的草原（像素）", note: "像素掌机年代开场画面那种：出发的那片草原，远处一条海、一档档的浅蓝天和积云；平光；网格是深一档的草绿", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_meadow", "#688c5c"), marks: SKY_BLUE_MARKS } },
  { id: "pixel_cloud_sea", name: "云海之上（像素）", note: "像素掌机年代标题画面那种：飞在云海上面，蓝天、云柱和一整片云海；平光；网格蓝灰、选中暖橙（tentative）", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_cloud_sea", "#8496b8"), marks: WARM_ORANGE_MARKS } },
  { id: "pixel_ocean", name: "深蓝的海路（像素）", note: "像素掌机年代的海路那种：深蓝、开阔；头顶深蓝、云的暗面蓝灰，海面是一块块月牙的波浪；平光；网格浅一档的蓝、选中暖橙（tentative）", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_ocean", "#7ea6ec"), marks: WARM_ORANGE_MARKS } },
  { id: "pixel_island", name: "夏天的海岛（像素）", note: "热带浅水沙滩那种（岛先不做）：亮晴的天、厚的白积云，海近处透亮的青绿、往远处变蓝，海面是两层光纹（像水底的焦散）；平光；网格深一档的青绿、选中暖橙（tentative）", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_island", "#3aa6a8"), marks: WARM_ORANGE_MARKS } },
  { id: "pixel_y2k_silver", name: "Y2K 银白（像素）", note: "两千年代中期双屏掌机开机画面那种：白到银蓝的天、地平线一道白光、淡银灰的地面；平光；网格是深一档的银蓝、选中亮天蓝（tentative）", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_y2k_silver", "#8a94a6"), marks: BRIGHT_SKY_MARKS } },
  // 2026-12-15 从 Shader 实验室取货（pixel-sky-v0.3.27，user「搬一下几个2d的，然后gba是草原2d，nds是y2k」「也搬一个tentative的3d海路」）：
  // 2D = 一块背景板（方位角 × 仰角，没有透视、不往地上投）；推荐色照同一个天原来那一行
  { id: "pixel_meadow_2d", name: "启程的草原（像素 2D）", note: "启程的草原的背景板版：云都坐在同一个仰角上、平底鼓包；地上碎草和小花，没有透视；平光；网格深一档的草绿", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_meadow_2d", "#688c5c"), marks: SKY_BLUE_MARKS } },
  { id: "pixel_ocean_2d", name: "深蓝的海路（像素 2D）", note: "深蓝的海路的背景板版：粗脖子的柱子云和铁砧，纯色几档的海和碎光，没有倒影；平光；网格浅一档的蓝、选中暖橙（tentative）", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_ocean_2d", "#7ea6ec"), marks: WARM_ORANGE_MARKS } },
  { id: "pixel_cloud_sea_2d", name: "云海之上（像素 2D）", note: "云海之上的背景板版：照原版长法的柱子云、锯齿的云海顶，脚下纯色几档；平光；网格蓝灰、选中暖橙（tentative）", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_cloud_sea_2d", "#8496b8"), marks: WARM_ORANGE_MARKS } },
  { id: "pixel_island_2d", name: "夏天的海岛（像素 2D）", note: "夏天的海岛的背景板版：扁平的云、一条斜着往上的航迹云，海面两层光纹；平光；网格深一档的青绿、选中暖橙（tentative）", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_island_2d", "#3aa6a8"), marks: WARM_ORANGE_MARKS } },
  { id: "pixel_y2k_silver_2d", name: "Y2K 银白（像素 2D）", note: "Y2K 银白的实验室版：白到银蓝的渐变天、地平线一道硬一点的白光和淡青的晕、淡银灰的地面；平光；网格深一档的银蓝、选中亮天蓝（tentative）", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_y2k_silver_2d", "#8a94a6"), marks: BRIGHT_SKY_MARKS } },
  { id: "pixel_ocean_3d", name: "深蓝的海路（像素 3D，试）", note: "实验室 0.3.27 的 3D 海路：世界里撒的积云和塔、真实的光和风、海面月牙和倒影；烘一次要十几秒，换窗口大小会重烘（tentative）；网格浅一档的蓝、选中暖橙", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_ocean_3d", "#7ea6ec"), marks: WARM_ORANGE_MARKS } },
  // ---- 2026-12-15 从各个画风的叶子收来的（屏幕和画风工单第 61 件；user「把其他画风的环境也收成环境预设」）----
  { id: "paper", name: "纸（线稿）", note: "暖白纸色的背景、没有天和地面；跟着相机的平光；选中是蓝的（建模时的默认看法）", fill: {
    lighting: P.lighting, environment: P.environment, marks: P.marks } },
  { id: "sea_sky", name: "程序海天", note: "程序画的海和天、灰地面、遮蔽；全量光照（太阳 + 天光）；选中是红的", fill: {
    lighting: { kind: "standard" }, environment: seaSky({ amount: 1, exposure: 0.9 }), marks: RED } },
  { id: "sea_sky_bright", name: "程序海天 · 亮一档", note: "同程序海天，天光强一点、曝光高一点（金属雕塑要更多反光）", fill: {
    lighting: { kind: "standard" }, environment: seaSky({ amount: 1.1, exposure: 0.95 }), marks: RED } },
  { id: "peach_paper", name: "桃色纸", note: "桃色的纸底、不打光；选中是红的（像素描边那一套）", fill: {
    lighting: { kind: "unlit" }, environment: noSky("#fde6bd"), marks: RED } },
  { id: "cream_paper_two_tone", name: "米白纸 · 两色", note: "米白纸底、不分明暗；选中涂成墨（两色、没有中间调）", fill: {
    lighting: FLAT, environment: noSky("#f4f1e8"), marks: ink2("#111111", "#f4f1e8") } },
  { id: "cream_paper_dither", name: "米白纸 · 网点", note: "米白纸底、不分明暗；选中是网点（抖动的两色）", fill: {
    lighting: FLAT, environment: noSky("#f4f1e8"), marks: ONEBIT_SELECTION } },
  { id: "white_two_tone", name: "白底 · 两色屏", note: "白底、不分明暗；选中涂成墨（只有两档的屏）", fill: {
    lighting: FLAT, environment: noSky("#ffffff"), marks: ink2("#000000", "#ffffff") } },
  { id: "white_four_tone", name: "白底 · 四档屏", note: "白底、面按朝向分三阶；选中落在四档上（GB 那种）", fill: {
    lighting: { kind: "quantized", bands: 3, soft: 0, ramp: 1, contrast: 0.9, shadow_tint: "#5a5a5a", azimuth_deg: -30, elevation_deg: 55 }, environment: noSky("#ffffff"), marks: GB_SELECTION } },
  { id: "white", name: "白底", note: "白底、没有天和地面；跟着相机的平光；选中是蓝的", fill: {
    lighting: P.lighting, environment: noSky("#ffffff"), marks: P.marks } },
  { id: "black_rim", name: "黑底 · 轮廓光", note: "近黑的底、面看不见、只剩轮廓光的线；选中是橙的（街机 CRT 那种）", fill: {
    lighting: { kind: "rim", shade: 0, rim: 0, rim_power: 3, rim_color: "#3fe6ff" }, environment: noSky("#010307"), marks: TRON_SELECTION } },
  { id: "colored_paper_desk", name: "色纸桌面", note: "暖色纸的背景和桌面、遮蔽叠出纸的影子；面按朝向分两阶；选中是蓝的（剪纸那一套）", fill: {
    lighting: { kind: "quantized", bands: 2, soft: 0.12, ramp: 1, contrast: 0.4, shadow_tint: "#a7859c", azimuth_deg: -30, elevation_deg: 60 }, environment: { kind: "override", background: "#f7efe0", sky: null, ground: "#efe4cf", ambient_occlusion: { amount: 0.8, radius: 0.8, ground_radius: 2, soft: 0 } }, marks: P.marks } },
];
export const environmentFill = (id: string): EnvironmentFill | null => ENVIRONMENTS.find((e) => e.id === id)?.fill ?? null;
/** 一张天的名字（涂装车间里配方的 name；不认识 = id）。 */
export const skyName = (recipe: string): string => (ENV_RECIPES as Record<string, { name: string }>)[recipe]?.name ?? recipe;
export const environmentName = (id: string): string => ENVIRONMENTS.find((e) => e.id === id)?.name ?? id;
