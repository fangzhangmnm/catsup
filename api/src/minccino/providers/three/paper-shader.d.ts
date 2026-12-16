import { type AoUniforms } from "./ao-bake.ts";
import type { FlatShade } from "../../recipe/index.ts";
import { type FaceBaseUniforms } from "./face-base.ts";
/** 平涂的一组材质（同一套 uniform 对象：换参数 / 遮蔽烘好，大家一起变）。 */
export declare class PaperMaterials {
    private readonly ao;
    private readonly faceBase;
    private readonly depthFace;
    private readonly depthOther;
    private readonly palU;
    private readonly shade;
    private readonly aoModel;
    private readonly aoGround;
    private readonly mats;
    readonly ground: any;
    private readonly groundU;
    /** @param faceBase 面的底色那一段的 uniform（和线稿、全量共用同一组对象） */
    constructor(ao: AoUniforms, faceBase: FaceBaseUniforms, depthFace: number, depthOther: number);
    /** 面材质：single = 贴图网格那份（只有 aColor）；side / 深度偏移按槽（活动池 / 别的池、单面 / 双面）。 */
    face(side: "front" | "back" | "double", active: boolean, single: boolean): any;
    /** 面用不用模型的颜色（预设 colorize：none = 一律纸色）。 */
    useModelColor(on: boolean): void;
    /** 每帧：光（light = 灯的方向，视空间，引擎每帧照 light.key 算好）、参数、遮蔽开没开；地面的逆矩阵。 */
    sync(f: FlatShade, light: {
        readonly x: number;
        readonly y: number;
        readonly z: number;
    }, ao: {
        amount: number;
        radius: number;
        groundRadius: number;
        soft: number;
    } | null, aoReady: boolean, ground: {
        color: number;
        on: number;
        grid: number;
    } | null, background: number, cam: any, grid?: {
        line: number;
        r: number;
        fade: {
            x: number;
            y: number;
            z: number;
        };
    } | null): void;
    /** 像素天：给一张天空盒 = 背景照它画；null = 照背景色。 */
    setSky(tex: any): void;
    /** 辉光那遍：地面只出地格的光。 */
    setGlowPass(on: boolean): void;
    hide(): void;
    dispose(): void;
}
