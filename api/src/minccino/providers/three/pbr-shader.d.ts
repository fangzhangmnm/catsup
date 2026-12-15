import { type AoUniforms } from "./ao-bake.ts";
import type { EnvSky } from "./env-sky.ts";
import type { PbrShade, SurfaceLayer } from "../../recipe/index.ts";
import { type FaceBaseUniforms } from "./face-base.ts";
export declare class PbrMaterials {
    private readonly ao;
    private readonly faceBase;
    private readonly env;
    private readonly depthFace;
    private readonly depthOther;
    private readonly depthSlope;
    private readonly light;
    private readonly mat;
    private readonly aoModel;
    private readonly aoGround;
    private readonly groundU;
    private readonly mats;
    readonly ground: any;
    /** faceBase = 面的底色那一段的 uniform（和线稿、纸共用同一组对象：图由 Renderer3.bindMap 每画一个槽之前换）。 */
    constructor(ao: AoUniforms, faceBase: FaceBaseUniforms, env: EnvSky, depthFace: number, depthOther: number, depthSlope: number);
    /** 面材质：layers = 涂装车间的表面层（按顺序拼进着色器）。画从面的底色那一段来（第 34 刀起不再按一张图一组材质）。 */
    face(side: "front" | "back" | "double", active: boolean, single: boolean, sel?: boolean, layers?: readonly SurfaceLayer[]): any;
    /** 每帧：材质 / 光 / 遮蔽开没开 / 地面。sunWorld = 世界坐标的太阳方向（单位向量）。 */
    sync(p: PbrShade, layers: readonly SurfaceLayer[], modelColor: boolean, env: {
        amount: number;
        exposure: number;
    }, sunWorld: {
        x: number;
        y: number;
        z: number;
    }, ao: {
        amount: number;
        radius: number;
        groundRadius: number;
        soft: number;
    } | null, aoReady: boolean, ground: {
        color: number;
        on: number;
    } | null, cam: any, fade: {
        x: number;
        y: number;
        z: number;
    }): void;
    hide(): void;
    dispose(): void;
}
