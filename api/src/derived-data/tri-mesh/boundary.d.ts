import { type FaceRings } from "../../../lib/mesh/index.ts";
import type { TruthColumn } from "../../document-model/geometry-type/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { TriMeshKind } from "./index.ts";
/** 算的时候顺手留下的、只有补的时候用的东西。 */
export interface State {
    /** 算的时候 point.position 那一列原样的数（比哪几个点真的动过；格数的那一种切面也读它）。 */
    readonly raw: Float64Array;
    /** 点的位置那一列一米是多少格。 */
    readonly perMeter: number;
    /** 点 → 用到它的面（第一次补的时候数）。 */
    faces: {
        readonly start: Int32Array;
        readonly face: Int32Array;
    } | null;
}
type CutFace = (face: number, points: Float64Array, count: number, holes: readonly number[], out: Int32Array, normal: Float64Array) => number;
/** 几何类型提供读圈、切三角形要读的真相列和切法。坐标换算、缓存容量和补算都从这里走。
 *  columnsRead 之外的列、表被写到都不算（不重切）；漏写一列 = 那一列改了缓存还是旧的。 */
export declare function boundaryTriMesh(columnsRead: readonly TruthColumn[], readRings: (geo: AttributeTables) => FaceRings, cutterOf: (geo: AttributeTables) => CutFace, positionUnit: "meters" | "grid"): TriMeshKind<State>;
export {};
