/** 设备（指针的种类；手指 = 触屏）。 */
export type Device = "mouse" | "pen" | "touch";
/** 这一下是点还是拖；悬停、移出、键盘起手 = null。 */
export type Motion = "tap" | "drag" | null;
/** 输入抽象层要的那几栏：画布本地 CSS px、事件时间 ms、设备、压力 0..1、视口高（换算点按容差）。 */
export interface RawSample {
    readonly x: number;
    readonly y: number;
    readonly t: number;
    readonly device: Device;
    readonly pressure: number;
    readonly vp: {
        readonly h: number;
    };
}
export type RawKind = "down" | "move" | "up" | "cancel" | "leave" | "secondary";
export type InputKind = "hover" | "press" | "repress" | "tap" | "dragStart" | "drag" | "release" | "cancel" | "leave" | "secondary";
export type Classified<S extends RawSample> = S & {
    readonly kind: InputKind;
    readonly clicks: number;
    readonly motion: Motion;
};
/** 这一下按下时调用方说的：笔在这把工具里是不是要重按才算按下。 */
export interface PressEnv {
    readonly penPress: "contact" | "hard";
}
export declare class PressClassifier<S extends RawSample> {
    private c;
    private lastTap;
    /** 这支笔报压感（整个会话记一次）。 */
    private penPressure;
    /** 抬笔宽限里压着的那一下抬起。 */
    private grace;
    /** 抬笔宽限到什么时候（事件时间 ms）；没在等 = null。调用方到时叫 wake。 */
    get wakeAt(): number | null;
    /** 有一下按住着（含要重按的工具里轻按着找位置）。 */
    get contact(): boolean;
    feed(kind: RawKind, s: S, env: PressEnv): Classified<S>[];
    /** 抬笔宽限到点了：交出压着的那一下抬起。 */
    wake(now: number): Classified<S>[];
    private flush;
    private press;
    private moved;
    private dragTo;
    private finish;
}
