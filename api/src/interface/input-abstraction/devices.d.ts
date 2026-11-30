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
