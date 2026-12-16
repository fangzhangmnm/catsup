/** 在屏幕上这一点（client 坐标）闪一圈。 */
export declare function pressPulse(clientX: number, clientY: number): void;
/** 笔重按之后停够了、右键报出去的那一刻：笔尖外面一下子出现大一圈的光圈，停一下再淡掉（CSS .long-press-ring）。
 *  设备层也交「起算」「作废」（input-devices/long-press.ts），这里不画：数的时候、半路挪开或抬起，画面上什么都没有
 *  （user 12-16：「读条的时候不要有动画，只有超时的时候才突然有视觉反馈」）。手指的长按不画（没问）。 */
export declare function longPressRing(e: {
    readonly kind: "start" | "fire" | "cancel";
    readonly clientX: number;
    readonly clientY: number;
}): void;
