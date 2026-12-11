import type { Device, PenFeatures, RawKind, RawSample } from "../hardware-driver/device-model.ts";
import type { Phonology } from "./phonology.ts";
/** 这一下是点还是拖；悬停、移出、键盘起手 = null。 */
export type Motion = "tap" | "drag" | null;
export type InputKind = "hover" | "press" | "repress" | "tap" | "dragStart" | "drag" | "release" | "cancel" | "leave" | "secondary";
/** hardPress（2026-12-11，user：「在笔输入范式，选择gizmos交互范式下……我们可以用对空白可选东西的重按来当多选」）：笔的轻按算点选的音系里（penLight = "press"），
 *  这一下在分出点还是拖之前判到过重按（特征 hardAt）。只报，意思归用的人（现在只有默认选择行为认它）；轻按是悬停的音系里不带（每一下都是重按）。 */
/** hard = 这一下是笔判到的重按（轻按是悬停的音系里的「按下」和「重按」；不报压感的笔、碰到就算的按下没有这一格）。界面拿它在笔尖闪一圈。 */
export type Classified<S extends RawSample> = S & {
    readonly kind: InputKind;
    readonly clicks: number;
    readonly motion: Motion;
    readonly hard?: true;
    readonly hardPress?: boolean;
};
export declare class PressClassifier<S extends RawSample> {
    private c;
    private lastTap;
    /** 抬笔宽限里压着的那一下抬起。 */
    private grace;
    /** 抬笔宽限到什么时候（事件时间 ms）；没在等 = null。调用方到时叫 wake。 */
    get wakeAt(): number | null;
    /** 有一下按住着（含要重按的工具里轻按着找位置）。 */
    get contact(): boolean;
    /** 按住着的这一下是哪种设备（含抬笔宽限里等着的）；没有 = null。接线那一处拿它定笔的硬件模型的这一下什么时候结束。 */
    get contactDevice(): Device | null;
    /** pen = 笔的硬件模型判的区别特征（device 是笔时必须递；别的设备 = null）。 */
    feed(kind: RawKind, s: S, phonology: Pick<Phonology, "penLight">, pen: PenFeatures | null): Classified<S>[];
    /** 抬笔宽限到点了：交出压着的那一下抬起。 */
    wake(now: number): Classified<S>[];
    private flush;
    private press;
    private moved;
    private dragTo;
    private finish;
}
