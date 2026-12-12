import type { Device, PenFeatures, RawKind, DeviceSample } from "../input-devices/device-model.ts";
import type { Phonology } from "./phonology.ts";
/** 这一下是点还是拖；悬停、移出、键盘起手 = null。 */
export type Motion = "tap" | "drag" | null;
export type InputKind = "hover" | "press" | "repress" | "tap" | "dragStart" | "drag" | "release" | "cancel" | "leave";
/** 笔的轻按算点选的音系里（penLight = "press"），轻按、重按并成一个音位「点选」，重按不另报（2026-12-11 拿掉了交出去的 hard：它被默认选择行为读成「按着 Shift」，
 *  轻重从默认音系里并掉的区别又从旁边分了回来；多选改由工具栏上屏幕上的 Shift 钮给，input-devices/on-screen-keys.ts）。重按那一刻闪一圈照旧，归硬件驱动层（openToolChannel 的 onHard）。 */
export type Classified<S extends DeviceSample> = S & {
    readonly kind: InputKind;
    readonly clicks: number;
    readonly motion: Motion;
};
export declare class PressClassifier<S extends DeviceSample> {
    private c;
    private lastTap;
    /** 抬笔宽限里压着的那一下抬起。 */
    private grace;
    /** 抬笔宽限到什么时候（事件时间 ms）；没在等 = null。调用方到时叫 wake。 */
    get wakeAt(): number | null;
    /** 有一下按住着（含要重按的工具里轻按着找位置）。 */
    get contact(): boolean;
    /** 按住着的这一下是哪种设备（含抬笔宽限里等着的）；没有 = null。接线那一处拿它定笔的驱动的这一下什么时候结束。 */
    get contactDevice(): Device | null;
    /** pen = 笔的驱动判的区别特征（device 是笔时必须递；别的设备 = null）。 */
    feed(kind: RawKind, s: S, phonology: Pick<Phonology, "penLight">, pen: PenFeatures | null): Classified<S>[];
    /** 抬笔宽限到点了：交出压着的那一下抬起。 */
    wake(now: number): Classified<S>[];
    private flush;
    private press;
    private moved;
    private dragTo;
    private finish;
}
