/** 3 × 4、一行一行排的矩阵（和 occurrence 的表的 matrix 同一种排法）。 */
type M34 = ArrayLike<number>;
/** 这个位移换算是不是「就在存着的那一行原来的地方」（单位阵）。 */
export declare function isStoredPlace(motion: M34 | null | undefined): boolean;
/** 这一下手势里「这一层摆在世界里的矩阵」：layer = 这一层摆在世界里的矩阵（W），motion = 点中的那一次出现的位移换算（M）。交 W · M。 */
export declare function gestureLayerMatrix(layer: M34, motion: M34): Float64Array;
export {};
