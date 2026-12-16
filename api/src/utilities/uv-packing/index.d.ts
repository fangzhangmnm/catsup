/** 已经占着的多边形和要铺的多边形进，位置出。
 *  occupied、toPlace、交回的 = 平面上的多边形 [x0, y0, x1, y1, …]，单位 = 格。交回的第 i 个 = toPlace 的第 i 个平移整数格之后的样子。
 *  gap = 块和块之间至少隔几格（不是负数的整数）。
 *  toPlace 里没有点、有不是有限的数的多边形 = 抛（叫的人先筛掉）；occupied 里这样的多边形 = 不占地方。 */
export declare function pack(occupied: readonly Float64Array[], toPlace: readonly Float64Array[], opts: {
    readonly gap: number;
}): readonly Float64Array[];
/** 同 pack，交的是每个多边形平移几格（[dx, dy]，整数）：要知道挪了几格的人用它，不从前后两份数的差里猜。 */
export declare function packShifts(occupied: readonly Float64Array[], toPlace: readonly Float64Array[], opts: {
    readonly gap: number;
}): readonly (readonly [number, number])[];
