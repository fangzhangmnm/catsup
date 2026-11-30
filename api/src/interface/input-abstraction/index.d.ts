import { type Classified, type PressEnv, type RawKind, type RawSample } from "./press.ts";
export { PressClassifier, type Classified, type Device, type InputKind, type Motion, type PressEnv, type RawKind, type RawSample } from "./press.ts";
export { Devices, PARADIGM_NAME, isPhysicalKey, paradigmsOf, type DeviceState, type Paradigm } from "./devices.ts";
export { attachGestures, type GestureOpts, type RouteTarget, type ToolPointer } from "./dom.ts";
export interface ToolChannel<S extends RawSample> {
    /** 工具指针的一下原样事件（dom.ts 递的，或者以后虚拟鼠标、VR 手柄递的）。 */
    feed(kind: RawKind, s: S): void;
    /** 有一下按住着。 */
    readonly contact: boolean;
    close(): void;
}
/**
 * 工具指针的通道。env = 这一下按下时笔要不要重按（调用方照现在手上的工具问立场表）；sink = 收分好的事件的那一方（底座的 pointer）。
 * timer = 抬笔宽限的闹钟（测试里递假的；不递 = setTimeout，到点时用 performance.now() 当事件时间）。
 */
export declare function openToolChannel<S extends RawSample>(opts: {
    readonly env: () => PressEnv;
    readonly sink: (e: Classified<S>) => void;
    readonly timer?: {
        set(ms: number, fn: () => void): unknown;
        clear(h: unknown): void;
        now(): number;
    };
}): ToolChannel<S>;
