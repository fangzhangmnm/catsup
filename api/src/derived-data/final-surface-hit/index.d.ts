import type { AssetReader, DocumentChangeSubscription, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "../base.ts";
type Src = {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
};
type Vec3 = readonly [number, number, number];
export interface FinalSurfaceHit {
    /** 最后那一份的面的行号。 */
    readonly face: number;
    /** 存着的哪张面；回不到 = −1。 */
    readonly storedFace: number;
    /** 落点（定义自己的坐标，米）。 */
    readonly at: Vec3;
    /** 打中的三角形的三个角（最后那一份的角的行号）。 */
    readonly corners: Vec3;
    /** 落点在三个角上各占多少（和是 1）。 */
    readonly weights: Vec3;
}
/** 一条射线（定义自己的坐标）打在这个定义最后那一份的哪里。没打中、这样东西不是形状、三角形读不懂 = null。 */
export declare function finalSurfaceHit(doc: Src, asset: Guid, ray: {
    readonly origin: ArrayLike<number>;
    readonly dir: ArrayLike<number>;
}): FinalSurfaceHit | null;
export {};
