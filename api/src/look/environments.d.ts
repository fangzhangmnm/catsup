import { type LookEnvironment, type LookLight, type LookMarks } from "./render-engine.ts";
/** 一个环境预设填的三格（和 ENV_BLOCKS 一一对上）。 */
export interface EnvironmentFill {
    readonly light: LookLight;
    readonly environment: LookEnvironment;
    readonly marks: LookMarks;
}
/** 环境预设填的几格（文件里的键）。 */
export declare const ENV_BLOCKS: readonly ["light", "environment", "marks"];
export type EnvBlock = typeof ENV_BLOCKS[number];
/** 浅蓝天底下的选中色（user 12-15「我觉得蓝吧，舒服，其实现状也蛮舒服了，你高兴的话可以优化一轮」「会不会和天空打」）：
 *  还是蓝，从线稿那套偏青的浅蓝挪到更饱和、偏群青的蓝，和像素天的浅蓝天 #78c8f8 拉开；15 位色量化后几档仍分得开。 */
export declare const SKY_BLUE_MARKS: LookMarks;
/** 云海的选中色（tentative，user 12-15「先tentative看你说的。我进app试」）：天是深蓝、地是白云，蓝色系怎么选都和天撞，换成暖橙（和蓝天互补，白云上也显眼）。 */
export declare const WARM_ORANGE_MARKS: LookMarks;
/** NDS 银白的选中色（tentative，同上）：银白的底几乎没有颜色，用那一代掌机系统菜单的亮天蓝。 */
export declare const BRIGHT_SKY_MARKS: LookMarks;
/** 选中的两路（user 10-29「纸 线稿是蓝 写实和铜和像素是红」「像素描边蓝色还是配色受不了」）：蓝 = 线稿 / 剪纸（将删红）；红 = 写实 / 铸铜 / 像素描边（将删让成橙）。
 *  选中的面怎么画不在这里（接口工单第 6 刀，2026-12-16）：涂多浓、涂还是亮一圈边由画风的函数答（src/look/ux/answer.ts）。 */
export declare const RED: LookMarks;
/** 1-bit：选中 = 墨（边和别的边一样、面 = 网点：灰被抖成两色）；视图的「选中色」不换。 */
export declare const ONEBIT_SELECTION: LookMarks;
/** Tron：Clu 橙选中、红将删（橙是 Opus 选的，待 user 调）；视图的「选中色」不换。 */
export declare const TRON_SELECTION: LookMarks;
/** 两色、不抖动（1-bit 线稿、卡西欧）：没有中间调，选中的面涂成墨、悬停不显示；选中的边和别的边一样是墨（2026-12-10 Fable：硬切之后灰会整片落到纸上，网点那一套只有抖动版能用）。视图的「选中色」不换。 */
export declare const ink2: (ink: string, paper: string) => LookMarks;
/** 四档（GB）：选中的面 = 第二暗的那一档、Active 最暗、悬停第二亮；边和点是最暗那一档。 */
export declare const GB_SELECTION: LookMarks;
export declare const noSky: (background: string) => {
    readonly kind: "override";
    readonly background: string;
    readonly sky: null;
    readonly ground: null;
    readonly ambient_occlusion: null;
};
export declare const SKY: {
    readonly recipe: "sky_sea";
    readonly amount: 1;
    readonly exposure: 0.9;
    readonly sun_azimuth_deg: 35;
    readonly sun_elevation_deg: 45;
};
/** 环境下拉顶上的几页（2026-12-16，Claude Opus 5.5；user：「环境能也用这种tab吗，你先随便分个组」= 组是 AI 随便分的，没定）。只管下拉怎么排，不进文件。 */
export declare const ENVIRONMENT_CATEGORIES: readonly [{
    readonly id: "pixel";
    readonly name: "像素";
}, {
    readonly id: "soft";
    readonly name: "柔光";
}, {
    readonly id: "sky";
    readonly name: "海天";
}, {
    readonly id: "paper";
    readonly name: "纸";
}, {
    readonly id: "plain";
    readonly name: "纯色";
}];
export type EnvironmentCategory = typeof ENVIRONMENT_CATEGORIES[number]["id"];
export declare const ENVIRONMENTS: readonly {
    readonly id: string;
    readonly category: EnvironmentCategory;
    readonly name: string;
    readonly note: string;
    readonly fill: EnvironmentFill;
}[];
export declare const environmentFill: (id: string) => EnvironmentFill | null;
/** 一张天的名字（涂装车间里配方的 name；不认识 = id）。 */
export declare const skyName: (recipe: string) => string;
export declare const environmentName: (id: string) => string;
