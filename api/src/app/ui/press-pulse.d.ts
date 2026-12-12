/** 在屏幕上这一点（client 坐标）闪一圈。 */
export declare function pressPulse(clientX: number, clientY: number): void;
export type LongPressLook = "fill" | "second";
export declare const LONG_PRESS_LOOK: LongPressLook;
/** 设备层交的「在数长按」（start / fire / cancel；坐标 client，ms = 要停多久）。 */
export declare function longPressRing(e: {
    readonly kind: "start" | "fire" | "cancel";
    readonly clientX: number;
    readonly clientY: number;
    readonly ms: number;
}, look?: LongPressLook): void;
