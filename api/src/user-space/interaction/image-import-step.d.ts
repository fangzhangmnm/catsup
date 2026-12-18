import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { LastStepEdit } from "../tools/tool.ts";
import { type ImageImport } from "../../image-import/index.ts";
import type { PointerFrame, Viewport } from "../../systems/pointer-frame/index.ts";
/** 一开始的最长边上限（像素）：源图更大 = 先缩到这么大（马后炮里改得回去，最大到源图的大小）。 */
export declare const IMPORT_DEFAULT_LONGEST_EDGE = 2048;
export type ImageOrientation = "flat" | "upright";
/** 立着的平面朝哪边：这一层的哪根水平轴（正、负）。 */
export type ImageFacing = "+x" | "-x" | "+y" | "-y";
/** 一次摆放：在主人那一层的坐标里，原点落在 at；立着时朝 facing。 */
export interface ImagePlace {
    readonly at: readonly [number, number, number];
    readonly facing: ImageFacing;
}
export interface ImageImportStepDeps {
    /** 这一次导入（导入模块的）：交给这一份之后归它管，release 时 close。 */
    readonly imp: ImageImport;
    /** 新的平面放进谁（现在在的这一层的那样东西）。 */
    readonly owner: Guid;
    /** 铸 GUID。只在开的时候铸一次：手势的每一帧、弹窗重跑、马后炮重做都用同一份。 */
    readonly mint: () => string;
}
/** 「一次导入」：一份 LastStepEdit（values 是现在的值），多一个口 place。 */
export interface ImageImportStep extends LastStepEdit {
    /** 摆在 p、宽 width（米，主人那一层的长度）：记下来（之后的马后炮照它），交这一刻的调用。做不成 = 抛（导入模块的话）。 */
    place(p: ImagePlace, width: number): readonly ApiCall[];
    /** 源图的长宽比（宽 ÷ 高）。 */
    readonly aspect: number;
    /** 现在的摆法（放图片的工具照它画预演）。 */
    readonly orientation: ImageOrientation;
}
/** 照这一次导入开一份「一次导入」。 */
export declare function imageImportStep(d: ImageImportStepDeps): ImageImportStep;
/** 平面的坐标架（这一层的轴）：平放 = 躺在 xy 面上、图的上方朝 +y、面朝 +z；立着 = 面朝 facing、图的上方朝 +z，x = 上 × 面朝（从面朝的那一边看图是正的）。 */
type V3 = [number, number, number];
export declare function planeFrame(facing: ImageFacing | null): {
    readonly x: V3;
    readonly y: V3;
    readonly z: V3;
};
/** 生在这一层的原点时的默认（第 5 刀）：宽 = 长边照视口短边的一半在原点那里的长度（这一层的长度）；立着朝哪边 = 这一层四根水平轴里最朝着镜头的那一根。
 *  layer = 这一层摆在世界里的矩阵（3 × 4 行优先）；aspect = 图的宽 ÷ 高。onScreen = 原点在不在视口里（不在 = 交互内核说一句）。 */
export declare function defaultImagePlace(pf: PointerFrame, vp: Viewport, layer: ArrayLike<number>, aspect: number): {
    readonly place: ImagePlace;
    readonly width: number;
    readonly onScreen: boolean;
};
export {};
