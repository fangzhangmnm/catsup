/** 一份多边形的拓扑。只读。alive = 一行一格，不是 0 = 活着。 */
export interface PolyMesh {
    readonly pointRows: number;
    readonly pointAlive: Uint8Array;
    readonly position: ArrayLike<number>;
    readonly edgeRows: number;
    readonly edgeAlive: Uint8Array;
    readonly edgePoint: ArrayLike<number>;
    readonly cornerRows: number;
    readonly cornerAlive: Uint8Array;
    readonly cornerPoint: ArrayLike<number>;
    readonly cornerNext: ArrayLike<number>;
    readonly cornerEdge: ArrayLike<number>;
    readonly faceRows: number;
    readonly faceAlive: Uint8Array;
    readonly faceCorner: ArrayLike<number>;
}
/** 第 i 行夹在 row[start[i] .. start[i + 1]) 这几行之间，各占 weight 那么多（加起来是 1）。空 = 没有。 */
export interface Blend {
    readonly start: Int32Array;
    readonly row: Int32Array;
    readonly weight: Float64Array;
}
export interface Subdivided {
    readonly mesh: PolyMesh;
    readonly origin: {
        readonly point: Int32Array;
        readonly edge: Int32Array;
        readonly corner: Int32Array;
        readonly face: Int32Array;
    };
    readonly blend: {
        readonly point: Blend;
        readonly corner: Blend;
    };
}
/** Catmull–Clark 细分 levels 级（levels ≥ 1 的整数）。来历都指着吃进来的这一份的行。 */
export declare function catmullClark(mesh: PolyMesh, levels: number): Subdivided;
