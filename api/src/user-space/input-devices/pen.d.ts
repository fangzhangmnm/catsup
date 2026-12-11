import type { PenFeatures, DeviceSample } from "./device-model.ts";
export declare class PenDriver {
    /** 这支笔报压感（整个会话记一次）。 */
    private learned;
    /** 这一下（落笔到这一下结束）的压力状态；没有这一下 = null。 */
    private st;
    /** 抬起来了、这一下还没结束（中心化抽象层在抬笔宽限里等着）。 */
    private lifted;
    /** 落笔。抬起来了、这一下还没结束（宽限里又落下）= 接着这一下判，不重来。 */
    down(s: DeviceSample): PenFeatures;
    /** 动了一下。按着 = 判；没按着（悬停、抬起来在宽限里）= 不判。 */
    move(s: DeviceSample): PenFeatures;
    /** 抬笔。 */
    up(): void;
    /** 这一下结束了（中心化抽象层说的：真的抬起、宽限到点、取消）：丢掉压力状态。 */
    end(): void;
    private step;
}
