import type { Look, LookCell, LookColor, LookColorAxis, LookEnvironment, LookGlow, LookLighting, LookLine, LookMarks, LookPanel, LookShell, LookSurface } from "./check.ts";
import { type DeviceFill } from "./devices.ts";
/** 像素那一块在文件里的样子：pixel_size（一个画面像素看上去多大）可以不写 = 跟设备的。 */
export type StoredPixel = {
    readonly mode: "fill";
    readonly pixel_size?: number;
} | {
    readonly mode: "fixed";
    readonly width: number;
    readonly height: number;
    readonly pixel_size?: number;
};
/** 能显示几档、色深（颜色轴里设备填的那一半）。 */
export interface StoredTones {
    readonly levels: number | null;
    readonly bits_per_channel: number | null;
}
/** 文件里的一份画风。 */
export interface StoredLook {
    readonly lighting: LookLighting;
    readonly surface: LookSurface;
    readonly environment: LookEnvironment;
    readonly line: LookLine;
    readonly marks: LookMarks;
    /** 颜色轴里画风自己的那一半：色板、抖动。 */
    readonly color: {
        readonly palette: readonly LookColor[] | null;
        readonly dither: LookColorAxis["dither"];
    };
    /** 设备的名字（设备表里的 id；「无」也是一台）。 */
    readonly device: string;
    readonly tones?: StoredTones;
    readonly pixel?: StoredPixel;
    readonly panel?: LookPanel;
    readonly cell?: LookCell;
    readonly bloom?: LookGlow | null;
    readonly ghost_seconds?: number;
    readonly shell?: LookShell | null;
}
/** 设备填的七块的名字（文件里的键）。 */
export declare const DEVICE_BLOCKS: readonly ["tones", "pixel", "panel", "cell", "bloom", "ghost_seconds", "shell"];
export type DeviceBlock = typeof DEVICE_BLOCKS[number];
/** 这一份画风里写了自己的值、不跟设备的是哪几块。 */
export declare const overriddenBlocks: (s: StoredLook) => DeviceBlock[];
/** 去掉某几块自己的值（= 重新跟设备）；blocks 不给 = 七块都去掉。别的格（含程序不认识的）原样留着。 */
export declare function followDevice(s: StoredLook, blocks?: readonly DeviceBlock[]): StoredLook;
/** 这个名字的设备填什么：设备表里有 = 它的；没有（别的版本的设备、以后文件里自己定的设备）= null。 */
export declare const deviceFill: (id: string) => DeviceFill | null;
/** 填满：文件里的一份画风 → 引擎收的轴的值。跟设备的块照设备表现在的值填；设备的名字不认识 = 照「无」填，notes 里说一句（引用断了要看得见）。 */
export declare function resolveLook(s: StoredLook): {
    readonly look: Look;
    readonly notes: readonly string[];
};
export declare function resolvedLook(s: StoredLook): Look;
/** 这一份画风里引擎画不出来、照最近的画了的几样，加上填的时候要说的（不认识的设备）。每样一句话；空 = 都照着画。文件里的值不动。 */
export declare function lookGaps(s: StoredLook): readonly string[];
