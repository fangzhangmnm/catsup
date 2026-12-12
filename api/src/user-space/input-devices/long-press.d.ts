/** 「在数长按」：start = 起算了（ms = 要停多久）；fire = 到点了、报了右键；cancel = 作废了（挪开、抬起、别的手指落下）。坐标 = client。 */
export interface LongPressCount {
    readonly kind: "start" | "fire" | "cancel";
    readonly clientX: number;
    readonly clientY: number;
    readonly ms: number;
}
/** 一个点：画布本地（量挪了多远）+ client（交给右键、画特效）。 */
export interface LongPressAt {
    readonly x: number;
    readonly y: number;
    readonly cx: number;
    readonly cy: number;
}
export interface LongPressDeps {
    /** 停多久（ms）、挪开多远算挪开（画布本地 px）。 */
    readonly ms: number;
    readonly slop: number;
    readonly timer: {
        set(ms: number, fn: () => void): unknown;
        clear(h: unknown): void;
    };
    /** 手势开着没有（起算那一刻问）。 */
    gestureInProgress(): boolean;
    /** 到点：这一下（id）在 at 报右键。 */
    fire(id: number, at: LongPressAt): void;
    onCount?(e: LongPressCount): void;
}
export declare class LongPressTimer {
    /** 按着、还没起算的笔（等重按）。 */
    private penWaiting;
    /** 正在数的那一下。 */
    private cur;
    private readonly d;
    constructor(d: LongPressDeps);
    /** 按下。eligible = 这一下能不能长按（调用方照这一下的角色判：工具指针、单指转视角）。手指当场起算；笔等重按。 */
    down(id: number, device: "mouse" | "pen" | "touch", at: LongPressAt, eligible: boolean): void;
    /** 笔的驱动判到一下重按（这支笔报压感）：按着的那支笔从这一点起算。一下里只认第一次。 */
    hard(at: LongPressAt): void;
    /** 动了一下：离起算的那一点超过 slop = 作废。 */
    move(id: number, x: number, y: number): void;
    /** 抬起、取消。 */
    up(id: number): void;
    /** 作废（别的手指落下、拆掉）。 */
    clear(): void;
    /** 正在数（测试、画特效用）。 */
    get counting(): boolean;
    private start;
}
