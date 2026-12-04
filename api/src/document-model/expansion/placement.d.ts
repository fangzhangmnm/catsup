import type { Json } from "../undo/index.ts";
import { type Version } from "../../backward-compatibility/index.ts";
/** 摆放的那个 property 的名字。 */
export declare const TRANSFORM = "transform";
/** property transform 的定义：名字 → 现在的号。 */
export declare const TRANSFORM_DEFINITION: Readonly<Record<string, Version>>;
export type Vec3 = [number, number, number];
export interface Transform {
    position?: Vec3;
    rotation?: {
        axis: Vec3;
        angle: number;
    };
    scale?: Vec3;
}
/** 认得出 = 交回各样；认不出 = null。
 *  这个块里多出来的、这个程序不认识的键不算认不出（文件协议收尾，2026-12-04；user 12-04：「内核里面带着不认识的键，可以」）：读认识的三样，别的键留在原处不看；
 *  rotation 里面同样只读 axis、angle。认识的键的值样子不对才算认不出。 */
export declare function parseTransform(v: Json): Transform | null;
/** 一项部件（根 = null）的摆放用哪一份：它的 override 里有 transform 这个键 = 用盖的（整个为单位，认不出也算盖了）；没有 = 它摆的那个 asset 自己的。 */
export declare function placementValue(override: {
    readonly [name: string]: Json;
} | undefined | null, own: Json | undefined): Json | undefined;
/** 一项部件和它摆的那个 asset 自己的 transform → 旋转（3×3 行优先）、缩放、平移。认不出 = 当没写：不动。 */
export declare function placementOf(override: {
    readonly [name: string]: Json;
} | undefined | null, own: Json | undefined, R: Float64Array, S: Float64Array, T: Float64Array): void;
/** 轴（不用是单位长）+ 角度（度）→ 3×3 旋转，行优先，写进 m[o..o+9]。 */
export declare function rotation3(a0: number, a1: number, a2: number, deg: number, m: Float64Array, o: number): void;
/** 世界矩阵 = 上一级的（4×3 行优先，最后一列平移）× 这一格的（旋转 3×3 行优先 r、缩放 s、平移 t）。和 expansion.ts _matrix 同一个式子。 */
export declare function composeChild(M: Float64Array, a: number, out: Float64Array, b: number, R: Float64Array, r9: number, S: ArrayLike<number>, T: ArrayLike<number>, t3: number): void;
