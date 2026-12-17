import type { Device } from "./device-model.ts";
export declare class PointerIntegers {
    static readonly ENOUGH = 200;
    private readonly seen;
    /** 一下指针事件的坐标。 */
    note(device: Device, x: number, y: number): void;
    /** 一行：看够了的设备各一个 bool，带上设备像素比；一种都没看够 = null。 */
    line(devicePixelRatio: number): string | null;
}
