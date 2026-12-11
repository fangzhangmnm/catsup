import type { LookCell, LookGlow, LookPanel, LookPixel, LookShell } from "./check.ts";
/** 一台设备填的七块（和 src/look/stored.ts 的 DEVICE_BLOCKS 一一对上；每块都明写）。 */
export interface DeviceFill {
    readonly tones: {
        readonly levels: number | null;
        readonly bits_per_channel: number | null;
    };
    readonly pixel: LookPixel;
    readonly panel: LookPanel;
    readonly cell: LookCell;
    readonly bloom: LookGlow | null;
    readonly ghost_seconds: number;
    readonly shell: LookShell | null;
}
export interface Device {
    readonly id: string;
    readonly name: string;
    readonly note: string;
    readonly fill: DeviceFill;
}
/** 「无」：现在的屏，原生像素，什么都不加。 */
export declare const NO_DEVICE: DeviceFill;
/** 设备表（先后 = 下拉里的先后）。 */
export declare const DEVICES: readonly Device[];
export declare const deviceName: (id: string) => string;
