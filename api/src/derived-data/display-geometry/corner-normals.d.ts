import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { type DerivedTriMesh } from "../tri-mesh/index.ts";
export interface CornerNormals {
    /** 每个环上位置在哪张面、起头的是哪条边。 */
    readonly posFace: Int32Array;
    readonly ringEdge: Int32Array;
    /** 边 e 被走过的环上位置 = EC[ES[e]..ES[e + 1])。 */
    readonly ES: Int32Array;
    readonly EC: Int32Array;
    endA(e: number): number;
    endB(e: number): number;
    fCount(e: number): number;
    isSmooth(e: number): boolean;
    /** 同一圈里的下一个环上位置。 */
    next(k: number): number;
    /** 环上位置 k 走边 e 的方向：和边存着的先后一样 = 1，反过来 = −1。 */
    dirAlong(k: number, e: number): number;
    /** 环上位置 k 的法向写进 out 的头三格。 */
    fan(k: number, out: Float64Array): void;
}
export declare function cornerNormalsOf(geo: AttributeTables, tm: DerivedTriMesh): CornerNormals;
/** 哪些面藏着（面的行号 → 是不是）。 */
export declare const hiddenFacesOf: (geo: AttributeTables, tm: DerivedTriMesh) => ((face: number) => boolean);
