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

export const ENVIRONMENTS: readonly { readonly id: string; readonly name: string; readonly note: string; readonly fill: EnvironmentFill }[] = [
  { id: "pixel_meadow", name: "启程的草原（像素）", note: "像素掌机年代开场画面那种：出发的那片草原，远处一条海、一档档的浅蓝天和积云；平光；网格是深一档的草绿", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_meadow", "#688c5c"), marks: SKY_BLUE_MARKS } },
  { id: "pixel_cloud_sea", name: "云海之上（像素）", note: "像素掌机年代标题画面那种：飞在云海上面，蓝天、云柱和一整片云海；平光；网格蓝灰、选中暖橙（tentative）", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_cloud_sea", "#8496b8"), marks: WARM_ORANGE_MARKS } },
  { id: "pixel_ocean", name: "深蓝的海路（像素）", note: "像素掌机年代的海路那种：深蓝、开阔；天和启程的草原一样，地平线以下整片深蓝的海，近处一排排小浪花；平光；网格浅一档的蓝、选中暖橙（tentative）", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_ocean", "#7ea6ec"), marks: WARM_ORANGE_MARKS } },
  { id: "pixel_y2k_silver", name: "Y2K 银白（像素）", note: "两千年代中期双屏掌机开机画面那种：白到银蓝的天、地平线一道白光、淡银灰的地面；平光；网格是深一档的银蓝、选中亮天蓝（tentative）", fill: {
    lighting: P.lighting, environment: pixelSky("pixel_y2k_silver", "#8a94a6"), marks: BRIGHT_SKY_MARKS } },
];
export const environmentFill = (id: string): EnvironmentFill | null => ENVIRONMENTS.find((e) => e.id === id)?.fill ?? null;
/** 一张天的名字（涂装车间里配方的 name；不认识 = id）。 */
export const skyName = (recipe: string): string => (ENV_RECIPES as Record<string, { name: string }>)[recipe]?.name ?? recipe;
export const environmentName = (id: string): string => ENVIRONMENTS.find((e) => e.id === id)?.name ?? id;
