import type { EditMesh } from "../kernel/edit-mesh.ts";
export interface KeepSideResult {
    /** 翻过来的点有几个。 */
    readonly mirrored: number;
    /** 沿面切开、清掉了另一侧的有几次（一个面一次）；清掉的面数。 */
    readonly cut: number;
    readonly goneFaces: number;
}
export declare function keepBornOnSide(A: EditMesh, born: readonly number[], planes: readonly {
    readonly axis: 0 | 1 | 2;
    readonly keep?: 1 | -1;
}[], free: (fn: () => void) => void): KeepSideResult;
