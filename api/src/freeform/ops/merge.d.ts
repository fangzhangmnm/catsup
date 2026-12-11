import type { EditMesh, GoneFace } from "../kernel/edit-mesh.ts";
export interface MergeResult {
    /** 每一组留下的点。 */
    readonly points: number[];
    /** 并掉了几个点。 */
    readonly merged: number;
    /** 焊的时候没了的面（塌成不够三个角、和别的面重叠……）。 */
    readonly goneFaces: readonly GoneFace[];
}
/** 合并到一个位置（bmo_pointmerge_exec）：points 全焊成其中行号最小的那个点，落在 co（米）。
 *  菜单上的「到中心 / 到游标 / 到第一个 / 到最后一个」只是 co 不一样，由叫的人算好。不到两个点 = 只把那个点挪过去（同 Blender）。 */
export declare function pointMerge(A: EditMesh, points: readonly number[], co: readonly [number, number, number]): MergeResult;
/** 这些点的平均位置（「到中心」）。 */
export declare function centerOf(A: EditMesh, points: readonly number[]): [number, number, number];
/** 分别合并（命令 mesh.merge 的 group connected；算法上叫 edge collapse = 边坍缩，Blender bmo_collapse_exec，溶解退化的也拿它塌边，所以函数名留算法的叫法）：选中的边一片一片（靠选中的边连着的算一片）各自缩成一个点，落在那一片的中心。 */
export declare function collapseEdges(A: EditMesh, edges: readonly number[]): MergeResult;
/** 按距离合并（bmo_remove_doubles_exec → bmesh_find_doubles_common → 焊）：points 里互相离得不超过 dist（米）的并成一个，落在留下的那个点原来的位置。
 *  keep（Blender 的 keep_verts）里的点只当目标、自己不会被并掉。onlyOntoKeep = 不在 keep 里的点只并到 keep 里的点上，它们之间不互相并（Blender 没有；2026-12-07）。照行号从小到大：一个还没被并掉的点把它周围 dist 以内、还没有着落的点都收过来。 */
export declare function removeDoubles(A: EditMesh, points: readonly number[], dist: number, keep?: readonly number[], onlyOntoKeep?: boolean): MergeResult;
