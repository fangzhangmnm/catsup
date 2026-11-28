import type { EditMesh } from "../kernel/edit-mesh.ts";
/** 宽度怎么量（Blender offset_type）：offset = 新边到原来那条边的距离（量在面里）；width = 倒出来那张面的宽；depth = 从原来的棱垂直量下去多深；
 *  percent = 沿旁边的边走它长度的百分之几（amount 是 0–100）；absolute = 沿旁边的边走多远。 */
export type BevelOffsetType = "offset" | "width" | "depth" | "percent" | "absolute";
/** 外侧斜接（大于 180° 的角）：sharp = 尖的；patch = 补一块；arc = 圆弧。内侧斜接只有 sharp / arc。 */
export type BevelMiter = "sharp" | "patch" | "arc";
/** Blender 读到的、会改的边上的两个标记（BM_ELEM_SEAM、!BM_ELEM_SMOOTH）。 */
export interface BevelEdgeMarks {
    readonly seam: boolean;
    readonly sharp: boolean;
}
export interface BevelOptions {
    /** 宽度（米；percent 时是 0–100）。≤ 0 = 什么都不做。 */
    readonly amount: number;
    readonly offsetType?: BevelOffsetType;
    /** 段数（≥ 1）。 */
    readonly segments?: number;
    /** 截面形状 0–1（0.5 = 圆；1 = 方；0 = 往里凹的方；0.25 以下往里凹）。 */
    readonly profile?: number;
    /** 自定义截面：控制点（小图坐标，从 (1, 0) 走到 (0, 1)）；给了就用它代替超椭圆。 */
    readonly customProfile?: readonly (readonly [number, number])[];
    /** 夹住重叠（Blender clamp_overlap，菜单默认关）。 */
    readonly clampOverlap?: boolean;
    /** 沿边滑（Blender loop_slide，默认开）。 */
    readonly loopSlide?: boolean;
    readonly markSeam?: boolean;
    readonly markSharp?: boolean;
    readonly miterOuter?: BevelMiter;
    readonly miterInner?: "sharp" | "arc";
    /** 内侧圆弧斜接往外摊多远（米，Blender spread，默认 0.1）。 */
    readonly spread?: number;
    /** 角上网格：adj = 细分的圆顶（Blender Grid Fill，默认）；cutoff = 每条倒角带末端一张截断面。 */
    readonly vmeshMethod?: "adj" | "cutoff";
    /** 读原来的边上的接缝 / 硬边（胶水给；不给 = 都当没有）。只在原来的边还活着的时候问。 */
    readonly edgeMarks?: (e: number) => BevelEdgeMarks;
    /** 挑代表面时 UV 连通块之后的比较项（越小越优先；Blender 是 [选中的 0 / 没选中 1, 材质号]）。不给 = 全一样，接着比面的中心 z、x、y。 */
    readonly faceRank?: (f: number) => readonly number[];
}
export interface BevelResult {
    /** 新长出来的面（Blender faces.out：倒角带 + 角上的网格），照建的先后。 */
    readonly faces: readonly number[];
    /** 重建过的原来的面（F_RECON）。 */
    readonly rebuilt: readonly number[];
    /** 段数 > 1 时，两边都是新长出来的面的边（圆角里面的线；胶水写成平滑）。 */
    readonly smoothEdges: readonly number[];
    /** 边的值照抄（BM_elem_attrs_copy，不抄选中）：照先后，to ← from（from 都是原来的边）。 */
    readonly edgeCopies: readonly {
        readonly to: number;
        readonly from: number;
    }[];
    /** 抄完之后再改的接缝 / 硬边标记，照先后。 */
    readonly edgeFlags: readonly {
        readonly edge: number;
        readonly seam?: boolean;
        readonly sharp?: boolean;
    }[];
    /** 实际用的宽度；被夹过 = 比要的小。 */
    readonly width: number;
    readonly clamped: boolean;
    /** 没倒的：倒边 = 不是正好两张面的边；倒点 = 连着的边不到两条的点。 */
    readonly skipped: number;
    /** 建不成跳过的面（一圈里点重复、不到三个点）。 */
    readonly badFaces: number;
}
/** 倒边（Blender bmo_bevel，affect = edges）。不是正好两张面的边跳过。边不是活的、给了两遍 = 命令那一层查。 */
export declare function bevelEdges(A: EditMesh, edges: readonly number[], o: BevelOptions): BevelResult;
/** 倒点（Blender bmo_bevel，affect = vertices）。连着的边不到两条的点跳过。 */
export declare function bevelVerts(A: EditMesh, points: readonly number[], o: BevelOptions): BevelResult;
