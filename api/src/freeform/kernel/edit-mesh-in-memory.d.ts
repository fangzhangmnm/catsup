import type { EditMesh, MeshComment, MeshView } from "./edit-mesh.ts";
type D = "point" | "edge" | "face" | "corner";
/** 一份网格的样子：行号 = 下标，null = 死的行。 */
export interface MeshSnapshot {
    readonly points: readonly (readonly [number, number, number] | null)[];
    readonly edges: readonly (readonly [number, number] | null)[];
    readonly faces: readonly (readonly number[] | null)[];
    /** 每张面的一圈角（行号 = 面的行号）。 */
    readonly faceCorners: readonly (readonly number[] | null)[];
    /** 每个角：[点, 面]。 */
    readonly corners: readonly (readonly [number, number] | null)[];
}
/** 照一份只读的网格抄一份样子（每一种图元前 ends 行）。
 *  ends 给表的末尾（table.end）：末尾以内死着的行照抄成 null = 当空的、但占着号——内存版从这个长度往后发号，和表从它的末尾往后发号是同一个数（第五十七刀）。 */
export declare function snapshotOf(v: MeshView, ends: {
    readonly point: number;
    readonly edge: number;
    readonly face: number;
    readonly corner: number;
}): MeshSnapshot;
/** 开一份内存版：mesh 交给算法；book = 这一条命令的账；now() = 现在的样子（拿去比）。 */
export declare function openInMemory(s: MeshSnapshot): {
    readonly mesh: EditMesh;
    readonly book: {
        born(d: D): number[];
        readonly comments: readonly MeshComment[];
    };
    now(): MeshSnapshot;
};
export {};
