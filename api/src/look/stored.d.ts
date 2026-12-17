import type { Look, LookCell, LookColor, LookColorAxis, LookEnvironment, LookGlow, LookLight, LookLine, LookMarks, LookPalette, LookPanel, LookShading, LookSurface } from "./render-engine.ts";
import { type DeviceFill, type DeviceShell } from "./devices.ts";
/** 像素那一块在文件里的样子：pixel_size（一个画面像素看上去多大）可以不写 = 跟设备的。 */
export type StoredPixel = {
    readonly mode: "fill";
    readonly pixel_size?: number;
} | {
    readonly mode: "ratio";
    readonly aspect: number;
    readonly pixel_size?: number;
} | {
    readonly mode: "fixed";
    readonly width: number;
    readonly height: number;
    readonly pixel_size?: number;
    readonly pixel_aspect?: number;
};
/** 表面那一块在文件里的样子：show_textures（显示贴图）可以不写 = 开着。
 *  look 子模块 2.1.0 加的这一格（绘制工单第 34 刀，2026-12-14）；2.0.0 存的文件里没有它，那时的程序画都显示，所以不写读成开着（进门补成原来的意思，resolveLook 明写进引擎收的值）。存的时候照样写全（入口树的叶子、面板改的都带着这一格）。
 *  bevel（倒角）可以不写 = 0：look 子模块 2.2.0 加的（绘制工单第 49 刀，2026-12-14）；2.1.0 存的文件里没有它，那时的程序不倒角，所以不写读成 0（resolveLook 明写进引擎收的值）。 */
export type StoredSurface = Omit<LookSurface, "show_textures" | "bevel"> & {
    readonly show_textures?: boolean;
    readonly bevel?: number;
};
/** 线在文件里的样子：线稿的颜色可以不写（2.13.0 以前存的）。像素描边的 crease_deg（结构线的角度）2.16.0 退役（平滑工单第 6 刀，2026-12-15）：老文件里的读的时候不理。 */
export type StoredLine = {
    readonly edges: LookLine["edges"];
    readonly edge_style: Exclude<LookLine["edge_style"], {
        kind: "pixel_outline";
    } | {
        kind: "line_art";
    }> | {
        readonly kind: "line_art";
        readonly color?: LookColor;
    } | Extract<LookLine["edge_style"], {
        kind: "pixel_outline";
    }>;
};
/** 2.13.0 以前存的线稿没写颜色时，那时的程序照这个色画（调色板的 edge）。 */
export declare const LINE_ART_BEFORE_2_14 = "#2a2a2a";
/** 能显示几档、色深（颜色轴里设备填的那一半）。 */
export interface StoredTones {
    readonly levels: number | null;
    readonly bits_per_channel: number | null;
}
/** 画风的摄像机那一格：竖直视场角（弧度）。 */
export interface LookCamera {
    readonly fov_y_recommendation: number;
}
/** 文件里的一份画风。 */
export interface StoredLook {
    /** 画风模板（入口树叶子的 id）。不写 = 没有模板：下面画风模板填的几格都得写。 */
    readonly preset?: string;
    /** 光源（环境那一节；look 子模块 2.20.0，和 shading 一起从 lighting 拆出来）。 */
    readonly light?: LookLight;
    /** 面的着色（渲染那一节；look 子模块 2.20.0）。没有预设可跟时也可以不写 = 引擎自己的那一份（2.19.0 以前存的没有这一格）；light 同。 */
    readonly shading?: LookShading;
    readonly surface?: StoredSurface;
    readonly environment?: LookEnvironment;
    readonly line?: StoredLine;
    readonly marks?: LookMarks;
    /** 主题色预设（src/look/themes.ts 的 id；look 子模块 2.19.0）：写了 = 选中的那一套不写就跟它；文件和画风都没写 = 跟环境预设推荐的那一套。 */
    readonly theme_preset?: string;
    /** 环境预设（src/look/environments.ts 的 id；look 子模块 2.12.0）：写了 = 光源、环境、选中的那一套这三格不写就跟它（文件写了的那一格是自己的）。画风模板可以写，文件也可以改写成别的。 */
    readonly environment_preset?: string;
    /** 渲染策略（src/look/render-strategies.ts 的 id；look 子模块 2.20.0）：写了 = 面的着色、线这两格不写就跟它。画风模板点名，文件也可以改写成别的。 */
    readonly render_strategy?: string;
    /** 颜色轴里画风自己的那一半：抖动（怎么画）。色板 2.19.0 搬到屏幕（下面的 palette）；老文件这一格里的 palette 读的时候不理、存的时候不写（lookGaps 说一句）。 */
    readonly color?: {
        readonly dither: LookColorAxis["dither"];
    };
    /** 摄像机（look 子模块 2.23.0；user 2026-12-16「推荐fov属于画风，相机跟着动……画风里面专门开一个摄像机的」）：推荐的竖直视场角，弧度。不写 = 照屏幕推荐的（设备表的 fov_y_recommendation）。
     *  真相是相机的 fov_y（user 2026-12-17：「画风是视场角推荐，相机是真相」）：人动了画风，相机换成推荐的（src/user-space/interaction/look-camera.ts）；引擎不从画风里读它。
     *  2.24.0（2026-12-17）由 fov_y 改名。 */
    readonly camera?: LookCamera;
    /** 屏幕模板（设备表里的 id；「无」也是一台）。 */
    readonly device?: string;
    readonly tones?: StoredTones;
    /** 量化的色板（屏幕能显示哪几色；null = 不限）。look 子模块 2.19.0 从画风的 color 搬来；2.21.0 起带影子表（每个颜色的影子是哪个颜色），只写了一串颜色的 = 没有影子表。 */
    readonly palette?: StoredPalette | null;
    readonly pixel?: StoredPixel;
    readonly panel?: StoredPanel;
    /** 屏幕的配色预设（src/look/palettes.ts 的 id）：写了 = 面板的颜色照这张表填（表改了跟着变）；自己填的颜色写在 panel 里、不写它（= 自定义）。look 子模块 2.6.0 加的。 */
    readonly panel_palette?: string;
    readonly cell?: LookCell;
    /** 屏自己的四角暗（0 = 不暗；look 子模块 2.17.0 加的，这之前存的带背光液晶、辉光里那一格退役：读的时候不理）。 */
    readonly vignette?: number;
    readonly bloom?: LookGlow | null;
    readonly ghost_seconds?: number;
    readonly shell?: DeviceShell | null;
}
/** 存的色板：颜色加影子表；只有一串颜色 = look 子模块 2.20.0 以前存的，没有影子表。 */
export type StoredPalette = LookPalette | readonly LookColor[];
/** 存的面板：带背光的液晶那三格可以都不写 = look 子模块 2.3.0 存的（那时这块面板没有格子），读成那时的程序画的样子 BACKLIT_2_3。 */
export type StoredPanel = Exclude<LookPanel, {
    kind: "backlit";
} | {
    kind: "crt_pc";
} | {
    kind: "reflective_mono";
} | {
    kind: "reflective_color";
}> | {
    readonly kind: "backlit";
    readonly saturation?: number;
    readonly black?: number;
    readonly tint?: LookColor;
} | {
    readonly kind: "reflective_mono";
    readonly off: LookColor;
    readonly on: LookColor;
    readonly dot?: LookColor | null;
} | {
    readonly kind: "reflective_color";
    readonly tint?: LookColor;
    readonly black?: number;
} | {
    readonly kind: "crt_pc";
    readonly line_doubling?: boolean;
};
/** 2.3.0 的程序画带背光的液晶时写死的两个数（2026-12-14 之前的 screen-pixel.ts；那时的第三个数四角暗 2.17.0 搬去屏幕的 vignette）。 */
export declare const BACKLIT_2_3: {
    readonly saturation: 0.92;
    readonly black: 0.025;
};
/** 画风模板填的几格（文件里的键）。 */
export declare const TEMPLATE_SLOTS: readonly ["light", "surface", "environment", "shading", "line", "marks", "color", "device", "environment_preset", "render_strategy", "theme_preset", "camera"];
export type TemplateSlot = typeof TEMPLATE_SLOTS[number];
/** 画风模板那几格都填上了的一份（屏幕的几块照旧可以不写）。 */
export type FilledLook = StoredLook & {
    readonly [K in Exclude<TemplateSlot, "environment_preset" | "render_strategy" | "theme_preset" | "camera">]-?: NonNullable<StoredLook[K]>;
};
/** 这一份画风里写了自己的值、不跟画风模板的是哪几格（没有模板 = 空：每一格都是它自己的）。子预设下面改过的格也算（屏幕的块、配色）：
 *  画风点名的子预设不再是原样了，画风就是「自定义」（user 12-15「换了子预设当然要变」）。 */
export declare const overriddenSlots: (s: StoredLook) => string[];
/** 去掉画风模板那几格、子预设下面改过的格（= 整份重新跟模板）；别的格（含程序不认识的）原样留着。 */
export declare function followTemplate(s: StoredLook): StoredLook;
/** 画风模板：入口树里这个 id 的叶子；不认识 = null。 */
export declare const lookTemplate: (id: string) => {
    readonly id: string;
    readonly name: string;
    readonly look: StoredLook;
} | null;
/** 把改了的参数（over）叠到跟的那一份（base）上。 */
export declare function mergeCell(base: unknown, over: unknown): unknown;
/** 完整的一份（full）和跟的那一份（base）不一样的参数；一样 = undefined。种类不同、少了参数 = 整份。 */
export declare function diffCell(full: unknown, base: unknown): unknown;
export declare function minimizeLook(s0: StoredLook): StoredLook;
export declare function fillTemplate(s: StoredLook): {
    readonly filled: FilledLook;
    readonly notes: readonly string[];
};
/** 设备填的九块的名字（文件里的键）。 */
export declare const DEVICE_BLOCKS: readonly ["tones", "palette", "pixel", "panel", "cell", "vignette", "bloom", "ghost_seconds", "shell"];
export type DeviceBlock = typeof DEVICE_BLOCKS[number];
/** 这一份画风里自己写了值、不跟屏幕模板的是哪几块（只看文件里写的；画风模板写了的那几块算模板的，见 blockFollowed）。 */
export declare const overriddenBlocks: (s: StoredLook) => DeviceBlock[];
/** 去掉某几块自己的值（= 重新跟设备）；blocks 不给 = 七块都去掉。别的格（含程序不认识的）原样留着。 */
export declare function followDevice(s: StoredLook, blocks?: readonly DeviceBlock[]): StoredLook;
/** 这个名字的设备填什么：设备表里有 = 它的；没有（别的版本的设备、以后文件里自己定的设备）= null。 */
export declare const deviceFill: (id: string) => DeviceFill | null;
/** 填满：文件里的一份画风 → 引擎收的轴的值。跟设备的块照设备表现在的值填；设备的名字不认识 = 照「无」填，notes 里说一句（引用断了要看得见）。 */
export declare function resolveLook(stored: StoredLook): {
    readonly look: Look;
    readonly notes: readonly string[];
};
export declare function resolvedLook(s: StoredLook): Look;
/** 这一份画风里引擎画不出来、照最近的画了的几样，加上填的时候要说的（不认识的设备）。每样一句话；空 = 都照着画。文件里的值不动。 */
export declare function lookGaps(s: StoredLook): readonly string[];
/** 屏幕推荐的竖直视场角（弧度）；屏不认识 = 缺省。 */
export declare const screenFovYRecommendation: (s: StoredLook) => number;
/** 这一份画风推荐的竖直视场角（弧度）：自己写了的 → 屏幕推荐的。只是推荐，真相是相机的 fov_y（src/user-space/interaction/look-camera.ts）。 */
export declare const lookFovYRecommendation: (s: StoredLook) => number;
/** 画风自己写的摄像机那一格；没写、写的是退役的老名字 = undefined（跟屏幕推荐的）。 */
export declare const ownCamera: (s: StoredLook) => LookCamera | undefined;
/** 全屏（视图里和画风正交的一格，src/user-space/workbench/keys.ts 的 SCREEN_FILL）：模拟屏幕的固定分辨率换成铺满，一个画面像素照屏幕自己的大小（pixel_size），壳画成窗口四边的一圈框。
 *  「不模拟」（没有面板、没有壳）和本来就铺满的不动。分辨率、像素高宽比都不变，放大照旧是整数倍，壳的框收到最窄。 */
export declare function withScreenFill(look: Look, fill: boolean): Look;
/** 色阶量化曲线（视图里和画风正交的一格，src/user-space/workbench/keys.ts 的 QUANT_CURVE；2026-12-15 从画风里搬出来）：填进引擎收的颜色轴。 */
export declare function withQuantCurve(look: Look, curve: number): Look;
