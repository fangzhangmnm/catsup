import type { Device } from "./press.ts";
export type Paradigm = "keyMouseShortcut" | "keyMouseDirect" | "tabletPen" | "virtualMouse" | "vrController" | "mcp";
export declare const PARADIGM_NAME: Readonly<Record<Paradigm, string>>;
/** 一下按键算不算实体键盘（脚本发的、输入框里打的、输入法组字的都不算）。照 src/app/keyboard-seen.ts 原样抄的：那个文件是老程序的，老程序不许引新的线。 */
export declare function isPhysicalKey(ev: {
    isTrusted: boolean;
    key: string;
    keyCode?: number;
    isComposing?: boolean;
    target: unknown;
}): boolean;
export interface DeviceState {
    /** 这次打开之后见过的指针设备。 */
    readonly seen: ReadonlySet<Device>;
    /** 这次打开之后按过实体键盘。 */
    readonly keyboard: boolean;
    /** 最近一次用的指针设备；还没用过 = null。 */
    readonly last: Device | null;
}
export declare class Devices {
    private readonly seenSet;
    private kb;
    private lastDevice;
    /** 指针动了一下（按下、移动、悬停都算）。 */
    notePointer(d: Device): void;
    /** 按了一个键（keydown 原样递进来；不是实体键盘的不算）。 */
    noteKey(ev: Parameters<typeof isPhysicalKey>[0]): void;
    get state(): DeviceState;
    /** 可能的输入范式，最近用的设备对应的排在前面。 */
    possibleParadigms(): Paradigm[];
}
/** 从设备推可能的输入范式（纯函数）。 */
export declare function paradigmsOf(s: DeviceState): Paradigm[];
/** 进快捷工具时起手那一下的设备：快捷键 = 键盘；右键菜单、长按菜单里点的 = 打开菜单的那一下的指针设备。 */
export type EntryDevice = Device | "keyboard";
/**
 * 快捷工具的两种范式（UX 表第 41 件；user 11-30「我在想的是快捷工具就做键鼠快捷范式和gizmos模式范式两种，看你怎么进」「快捷工具的两种范式由起手那一下的设备定 对的」）：
 *   · "keyMouseShortcut" 键鼠快捷范式：在光标处马上起手，挪鼠标定量（键盘、鼠标进的）。
 *   · "gizmo"            gizmo 范式：出这把工具那一家把手（助残 gizmo），拖把手定量（笔、手指、以后的 VR 手柄进的）。
 * 只看起手那一下的设备，不看这台机器（同一台 iPad 接了键盘，按 G 就是键鼠快捷范式）。只改呈现（出不出把手），不改规则。
 */
export type ShortcutParadigm = "keyMouseShortcut" | "gizmo";
export declare function shortcutParadigmOf(entry: EntryDevice): ShortcutParadigm;
