export interface PackageThumbnail {
    readonly type: "image/jpeg";
    readonly bytes: Uint8Array;
}
/** 相机的竖直量：透视的竖直视场角、target 深度处的视野半高。相机的横向 = 竖直量 × 视口宽高比（src/view/camera.ts 的约定）。 */
interface Vertical {
    readonly fovY: number;
    readonly halfH: number;
}
/**
 * 屏幕正中间最大的那块正方形在正方形视口里的相机。屏幕横着（宽 ≥ 高）= 竖直量不变，正方形就是正中间那一块；
 * 竖着 = 竖直量按宽高比收窄（眼的位置不变：透视的眼距 = halfH / tan(fovY / 2)，两个一起收，比值不变）。
 * 交回的东西照原来的相机读（原型链），只盖 fovY、halfH 两格。
 */
export declare function centerSquare<C extends Vertical>(camera: C, screen: {
    readonly w: number;
    readonly h: number;
}): C;
/** shoot(边长) = 照这个边长的正方形视口拍一张：RGBA、行序自上而下。拍成两倍大再四格平均（抗锯齿）。 */
export declare function packageThumbnail(shoot: (side: number) => Uint8Array): PackageThumbnail;
export {};
