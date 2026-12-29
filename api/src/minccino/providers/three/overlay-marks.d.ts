import type { OverlayMarker, OverlayPoints, OverlayTris } from "../../overlay/index.ts";
import { type AuxLayers, type AuxPass } from "./overlay-lines.ts";
/** 点的材质（自带坐标的点、照一份摆放画的点（placement-overlay.ts）共用这一份；color = null = 每点自己带颜色）。
 *  occludedAlpha = 只画被挡住的那些（深度大于才画）、涂这么浓；只有整组一色的有。 */
export declare function pointMaterial(it: Pick<OverlayPoints, "sizePx" | "shape" | "pull" | "depth" | "alpha" | "color">, occludedAlpha?: number): any;
export declare class OverlayMarksDrawer {
    private readonly scene;
    private readonly layers;
    private points;
    private markers;
    private tris;
    private readonly up;
    private readonly v1;
    private readonly v2;
    private readonly v3;
    private readonly m4;
    constructor(scene: any, layers: AuxLayers);
    private all;
    /** 这一帧有没有画在这一层的东西（没有就不画那一遍）。 */
    /** 这一帧有没有盖在面上的高亮（要面的平面那张图）。 */
    anyTris(): boolean;
    has(pass: AuxPass): boolean;
    /** 探针：这一帧画在这一层的 id。 */
    idsIn(pass: AuxPass): string[];
    /** 探针：这个 id 这一帧画着没有。 */
    isVisible(id: string): boolean;
    /** 探针：画着的点 / 三角的 id 和键。 */
    keys(): {
        id: string;
        key: string;
    }[];
    /** @param mainPx 一个手感像素 = 主分辨率的几格；nativePx = 几个设备像素
     *  @param srgbOut 主分辨率画进小图（风格那条路）：标记 / 三角的颜色按 sRGB 原值写（点的 shader 本来就直接出 sRGB） */
    sync(items: readonly (OverlayPoints | OverlayMarker | OverlayTris)[], mainPx: number, nativePx: number, srgbOut?: boolean): void;
}
