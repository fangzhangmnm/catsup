import type { Device, PenFeatures, RawKind, DeviceSample } from "../hardware-driver/device-model.ts";
import type { Phonology } from "./phonology.ts";
/** 这一下是点还是拖；悬停、移出、键盘起手 = null。 */
export type Motion = "tap" | "drag" | null;
export type InputKind = "hover" | "press" | "repress" | "tap" | "dragStart" | "drag" | "release" | "cancel" | "leave" | "secondary";
/** hard（2026-12-11，user：「在笔输入范式，选择gizmos交互范式下……我们可以用对空白可选东西的重按来当多选」）：笔的轻按算点选的音系里（penLight = "press"），
 *  这一下在分出点还是拖之前判到过重按（特征 hardAt）；按下、点、开始拖、拖、松开都带。只报，意思归用的人（现在只有默认选择行为认它）。
 *  轻按是悬停的音系里不带：那里每一下点选本来就是重按，轻重已经用在「悬停 / 点选」上；带了的话环切里双击会被默认选择行为当成加选。
 *  同日施工单第 9 刀第 2 项：原来这一格叫 hardPress，另有一格 hard 只给笔尖闪一圈用；闪一圈搬到硬件驱动层（接线那一处照笔的特征当场报）之后并成这一格。 */
export type Classified<S extends DeviceSample> = S & {
    readonly kind: InputKind;
    readonly clicks: number;
    readonly motion: Motion;
    readonly hard?: true;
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
