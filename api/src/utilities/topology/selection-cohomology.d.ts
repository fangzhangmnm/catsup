/** 一份由点、边、面搭起来的东西，只回答谁围着谁。编号是什么（行号、下标）归叫的人。 */
export interface Cells {
    /** 全部的边。 */
    edges(): Iterable<number>;
    /** 全部的面。 */
    faces(): Iterable<number>;
    /** 一条边的两头。 */
    edgePoints(e: number): readonly [number, number];
    /** 围着一张面的每一条边（有洞的面：外圈和洞的边都算）。一条都没有 = 这张面不会被带上。 */
    faceEdges(f: number): Iterable<number>;
}
export interface SelectedCells {
    readonly points: Iterable<number>;
    readonly edges: Iterable<number>;
    readonly faces: Iterable<number>;
}
/** 被选着的东西整个围住的边和面（包括本来就选着的），照 Cells 交出来的先后。 */
export declare function containedCells(K: Cells, selected: SelectedCells): {
    readonly edges: number[];
    readonly faces: number[];
};
