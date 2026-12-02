import type { Devices } from "./devices.ts";
/** 递给工具的一下指针（老 src/editor/editor.ts ToolPointer 的字段，原样；start 只剩 pointer / keyboard 两个值）。 */
export interface ToolPointer {
    x: number;
    y: number;
    clientX: number;
    clientY: number;
    pointerType: string;
    shiftKey: boolean;
    copy?: boolean;
    altKey?: boolean;
    /** Ctrl（或 Mac 的 Cmd）自己按着没有：copy 把 Ctrl 和 Alt 并成一位，按着 Alt 时分不出 Ctrl（选成环的 Ctrl+Alt = 边圈要分；2026-11-28 Claude Opus 5.5）。 */
    ctrlKey?: boolean;
    at?: number;
    pressure?: number;
}
/** 路由往下递的那一方（老文件里 editor.xxx 用到的全部）。 */
export interface RouteTarget {
    pointerDown(p: ToolPointer): void;
    pointerMove(p: ToolPointer): void;
    pointerUp(p: ToolPointer): void;
    pointerLeave(): void;
    cancel(): void;
    abortGesture(): void;
    gestureInProgress(): boolean;
    rightClickInGesture(): boolean;
    fingerTap(x: number, y: number): boolean;
    hierarchyTapAt(x: number, y: number): void;
    draw(): void;
    readonly cam: {
        orbit(dx: number, dy: number): void;
        pan(dx: number, dy: number, vp: {
            w: number;
            h: number;
        }): void;
        zoomAt(f: number, sx: number, sy: number, vp: {
            w: number;
            h: number;
        }): void;
    };
    vp(): {
        w: number;
        h: number;
    };
    /** 滚了一下滚轮（2026-12-02，Claude Opus 5.5）：dyPx = 往下滚为正、折成 CSS px（按行、按页报的在这里折好）；x / y = 画布本地。
     *  滚轮做什么（缩放、手势里改几刀）不归这里：原来这里直接缩放，现在交出去由收的那一方定。 */
    wheel(w: WheelPointer): void;
}
/** 滚轮的一下（原样，只把单位折成 CSS px）。 */
export interface WheelPointer {
    readonly dyPx: number;
    readonly x: number;
    readonly y: number;
    readonly shiftKey: boolean;
    readonly ctrlKey: boolean;
    readonly altKey: boolean;
}
export interface GestureOpts {
    /** 输入闸（第二层自检）：这一下能不能进场景。门口没吞到的（程序发的事件、以后别的输入适配器）在这里挡。 */
    admits?(source: "pointer" | "touch" | "wheel"): boolean;
    fingerDraws(): boolean;
    onUndo(): void;
    onRedo(): void;
    /** 四指轻点（Procreate 同款 = 全屏 / 藏界面；CatsUp = 一键藏起所有窗，user 10-30）。缺 = 当重做。 */
    onFourTap?(): void;
    /** 步行模式：环绕/平移手势改成视角（返回 true = 已消费）。2026-09-07 VR 纪元 */
    look?(dxPx: number, dyPx: number): boolean;
    /** 步行模式中滚轮无意义（相机每帧由 player 写）。 */
    walking?(): boolean;
    /** 这一下工具手势进行当中相机不许动（画画工作台的一笔：贴图主线 1-7「一笔进行当中视角不动」）。true = 工具指针活着时，环绕 / 平移 / 双指都不碰相机（平时「画到一半转视角」照旧）。 */
    cameraLocked?(): boolean;
    /** 工具停摆（teleport 充能中）：不喂工具指针事件、悬停预告清掉（VR 同款，vr.ts）。 */
    toolBlocked?(): boolean;
    /** 上下文菜单（#19，2026-10-21）：桌面右键（没拖成环绕）/ 触屏长按（没动）→ 在该点弹菜单。坐标 = 画布本地 + client。 */
    onContext?(x: number, y: number, clientX: number, clientY: number): void;
    /** 没键盘时点键名芯片锁住的修饰键（= 一直按着；app/mfd.ts）。 */
    latched?(): {
        shift: boolean;
        ctrl: boolean;
        alt: boolean;
    };
    /** 长按是否可用（main：只在选择工具里）。 */
    longPressEnabled?(): boolean;
    /** 认设备（devices.ts）：每一下指针记一笔。 */
    devices?: Devices;
    /** 鼠标 / 笔在整个窗口上挪了一下（不分在不在画布上；画布本地坐标）：键盘起手在这一点起手（UX 表第 36 件，2026-12-02：从「问 lastPointer」改成递出去）。 */
    onCursor?(p: ToolPointer): void;
}
export declare function attachGestures(canvas: HTMLCanvasElement, editor: RouteTarget, opts: GestureOpts): {
    dispose(): void;
    penEverSeen(): boolean;
    lastPointer(): ToolPointer | null;
};
