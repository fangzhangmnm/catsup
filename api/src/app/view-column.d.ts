import type { OrbitCamera, Viewport } from "../view/camera.ts";
export interface ViewColumnHost {
    /** 现在的相机（只读；宿主从工作台的值照出来）。 */
    camera(): OrbitCamera;
    /** 动相机：从工作台的值起算、算完写回工作台。 */
    camAct(f: (c: OrbitCamera) => void): void;
    vp(): Viewport;
    /** 点放大镜：有选区缩放到选区，没有缩放到全部。 */
    zoomTap(): void;
    /** 这一刻吸不吸（手势中改过的照空心那一份）。 */
    snapOn(): boolean;
    /** 这一刻的吸附是不是手势中改的、只管这一下（空心；UX 表第 3 件）。 */
    snapOnce(): boolean;
    /** 点锁钮：手势外 = 常驻，手势中 = 只管这一下（宿主转给底座判）。 */
    setSnap(on: boolean): void;
}
export interface ViewColumn {
    renderCamera(): void;
    renderSnap(): void;
}
export declare function mountViewColumn(root: HTMLElement, host: ViewColumnHost): ViewColumn;
