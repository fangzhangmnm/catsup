import type { TriMeshKind } from "../derived-tri-mesh/index.ts";
/** 算的时候顺手留下的、只有补的时候用的东西。 */
interface State {
    /** 算的时候 point.position 那一列原样的数（只用来比哪几个点动过）。 */
    readonly raw: Float64Array;
    /** 点 → 用到它的面（第一次补的时候数）。 */
    faces: {
        readonly start: Int32Array;
        readonly face: Int32Array;
    } | null;
}
/** 自由建模的网格（definition_type = "mesh"）交给三角形缓存的那一份。 */
export declare const FREEFORM_TRI_MESH: TriMeshKind<State>;
export {};
