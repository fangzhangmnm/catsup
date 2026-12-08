import type { EditMesh } from "../kernel/edit-mesh.ts";
export interface ShrinkFattenInput {
    readonly faces: readonly number[];
    readonly edges: readonly number[];
    readonly points: readonly number[];
}
type V3 = [number, number, number];
/** 被挪的点（给的点、边的两头、面的一圈），去重，照第一次出现的先后。 */
export declare function shrinkFattenPoints(A: EditMesh, input: ShrinkFattenInput): number[];
/** 每个被挪的点往哪走（本地、单位长）和等厚的倍数；法向算不出来的点不在表里（不动）。 */
export declare function shrinkFattenDirections(A: EditMesh, input: ShrinkFattenInput): Map<number, {
    readonly dir: V3;
    readonly shell: number;
}>;
/** 照给的点、边、面膨胀（distance > 0）/ 收缩（< 0），米。交回挪了的点。 */
export declare function shrinkFatten(A: EditMesh, input: ShrinkFattenInput, distance: number, even: boolean): number[];
export {};
