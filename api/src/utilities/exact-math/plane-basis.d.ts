export type GridVector = readonly [bigint, bigint, bigint];
export declare const crossGrid: ([a, b, c]: GridVector, [x, y, z]: GridVector) => GridVector;
export declare const dotGrid: ([a, b, c]: GridVector, [x, y, z]: GridVector) => bigint;
export declare const inDouble: ([x, y, z]: GridVector) => {
    x: number;
    y: number;
    z: number;
};
/** 数组里两个三元组的差；to、from 是第一个数的下标。 */
export declare function gridDifference(p: ArrayLike<number>, to: number, from: number): GridVector;
/**
 * plane 从 offset 起的九个数 = 平面上的三个格点。法向 n = 按右手从第一点看后两点；(u, v, n) 右手。三个向量各自约到最简。
 * 三点共线（定不出平面）= null。
 */
export declare function planeGridBasis(plane: ArrayLike<number>, offset: number): {
    readonly n: GridVector;
    readonly u: GridVector;
    readonly v: GridVector;
} | null;
