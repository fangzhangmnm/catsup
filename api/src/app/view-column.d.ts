import type { OrbitCamera, Viewport } from "../view/camera.ts";
export interface ViewColumnHost {
    /** 现在的相机（只读；宿主从工作台的值照出来）。 */
    camera(): OrbitCamera;
    /** 动相机：从工作台的值起算、算完写回工作台。 */
    camAct(f: (c: OrbitCamera) => void): void;
    vp(): Viewport;
    /** 点放大镜：有选区缩放到选区，没有缩放到全部。 */
    zoomTap(): void;
    /** 点「缩放到全部」钮：不管有没有选区，缩放到全部（UX 表第 32 件）。 */
    zoomAll(): void;
}
export interface ViewColumn {
    renderCamera(): void;
}
export declare function mountViewColumn(root: HTMLElement, host: ViewColumnHost): ViewColumn;
