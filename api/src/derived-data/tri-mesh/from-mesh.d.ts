import type { TriMeshKind } from "./index.ts";
/** 算的时候顺手留下的、只有补的时候用的东西。 */
interface State {
    /** 算的时候 point.position 那一列原样的数（只用来比哪几个点动过）。 */
    readonly raw: Float64Array;
    /** 算的时候点的位置那一列一米是多少格（照那一列写的单位查的；补的时候不一样了 = 整份重算）。 */
    readonly perMeter: number;
    /** 点 → 用到它的面（第一次补的时候数）。 */
    faces: {
        readonly start: Int32Array;
        readonly face: Int32Array;
    } | null;
}
/** 多边形网格（definition_type = "mesh"）交给三角形缓存的那一份做法。 */
export declare const MESH_TRI_MESH: TriMeshKind<State>;
export {};
