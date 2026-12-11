import type { OrbitCamera, Viewport } from "../../view/camera.ts";
import type { LookInput } from "../input-abstraction/index.ts";
export interface CameraDeps {
    /** 读改写编辑器的那台相机（读出来、改、写回工作台的视图）。 */
    readonly camAct: (f: (c: OrbitCamera) => void) => void;
    /** 这一刻的视口（CSS px；平移、朝一点缩放换算用）。 */
    readonly vp: Viewport;
}
export interface CameraModule {
    /** 视角音位的一下。 */
    look(e: LookInput): void;
    /** 一下没人认领的滚轮：朝 x / y 缩放（dyPx > 0 = 往下滚 = 拉远）。 */
    wheel(dyPx: number, x: number, y: number): void;
    /** 右上角的拖柄挪了一下。 */
    drag(handle: "orbit" | "pan" | "zoom", dxPx: number, dyPx: number): void;
}
export declare function openCamera(deps: CameraDeps): CameraModule;
