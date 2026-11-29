import type { MeshView } from "../kernel/edit-mesh.ts";
export interface SelSets {
    readonly points: ReadonlySet<number>;
    readonly edges: ReadonlySet<number>;
    readonly faces: ReadonlySet<number>;
}
/** 扩一圈（more = true）或缩一圈（false）。三种各算各的（见文件头）；faceStep = Blender 的 use_face_step（默认开：隔着共点的面走，关 = 隔着边走）。
 *  交回三种新的选区（只含活着的行，升序）。 */
export declare function selectMoreLess(m: MeshView, sel: SelSets, more: boolean, faceStep?: boolean): {
    points: number[];
    edges: number[];
    faces: number[];
};
