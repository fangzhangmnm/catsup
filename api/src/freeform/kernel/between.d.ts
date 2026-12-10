/** P 里前 m 个点（三个数一个点）围成的一圈上，点 at 各占多少：m 个权重，和是 1。圈不到三个点、没有面积 = null（取不出来，叫的人另想办法并且说一声）。
 *  点不在这一圈的平面上 = 先压到平面上；落在圈外面 = 照样算（有的权重是负的）。 */
export declare function ringWeights(P: ArrayLike<number>, m: number, at: ArrayLike<number>): number[] | null;
