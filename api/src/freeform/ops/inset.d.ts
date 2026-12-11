import type { EditMesh } from "../kernel/edit-mesh.ts";
export interface InsetOptions {
    /** 往里收多少（米）。Blender 的 thickness。 */
    readonly thickness: number;
    /** 沿面的法向抬多少（米，负的 = 往下压）。Blender 的 depth，默认 0。 */
    readonly depth?: number;
    /** 等宽（尖角处按半角补长，边到边的距离处处一样）。Blender 的 use_even_offset，菜单默认开。 */
    readonly even?: boolean;
    /** 收的量乘这个角两边的边的平均长度。Blender 的 use_relative_offset，默认关。 */
    readonly relative?: boolean;
    /** 插到最小就停住：宽度最多到「里面那一圈有一条边缩到 0.98 × 零长」那一下，再宽里圈会翻过来交叉（2026-12-11 user「insert…都很难缩到最小」）。
     *  各自 = 每张面停在自己的最小；区域 = 整块一起停。名字借 Blender 倒角的 clamp_overlap；Blender 的内插没有这一格，默认关 = 照 Blender。 */
    readonly clampOverlap?: boolean;
}
/** 停住了的话记下实际插了多宽（各自 = 各面里最小的那个）。 */
export interface InsetReport {
    clampedTo: number | null;
}
/**
 * 插入（各自）= Blender bmo_inset_individual_exec：照给的先后一张一张做，前一张做完的样子后一张看得见。
 * 原来那张面留着（行不变）、缩到里面；交回长出来的一圈四边形（Blender 的 faces.out），照面的先后、每张面照它的一圈的先后。
 * 面不是活的、给了两遍 = 命令那一层查（这里不再查）。
 */
export declare function insetIndividual(A: EditMesh, faces: readonly number[], o: InsetOptions, report?: InsetReport): number[];
export interface InsetRegionOptions extends InsetOptions {
    /** 选区挨着网格的破口时，破口那条边也往里插。Blender 的 use_boundary，默认开。 */
    readonly boundary?: boolean;
    /** 沿边滑：两张不同的面在这个点上相邻时，沿它们共用的那条边走。Blender 的 use_edge_rail，默认关。 */
    readonly edgeRail?: boolean;
    /** 抬高时挪哪些面的点（Blender 抬高那一步走的输入的「faces」）。不给 = 就是 faces；往外插时 = 选区，faces = 选区以外的面。 */
    readonly depthFaces?: readonly number[];
    /** 这些开口边不插，boundary 开着也不插（2026-12-09；借 Blender 挤出给镜像修改器的 Clipping 用的 edges_exclude，Blender 的内插没有这一格）。
     *  哪些边点名由命令那一层定（躺在夹住的坐标面上、只有一张面的边，同挤出）：那条边在镜像出来的整份网格里挨着另一半的面，不是破口；
     *  插它 = 长一张躺在坐标面里的夹层面。不插 = 点在那里照「1 edge user」那一支沿这条边滑，镜像之后和整块一起插一样。 */
    readonly edgesExclude?: ReadonlySet<number>;
}
/**
 * 区域插入：给的这些面当一整块，只插它和外面交界的那一圈（还有破口，boundary 开着时）。原来的面都留着（行不变）、往里收；交回长出来的一圈面（Blender 的 faces.out）。
 * 面不是活的、给了两遍 = 命令那一层查。
 */
export declare function insetRegion(A: EditMesh, faces: readonly number[], o: InsetRegionOptions, report?: InsetReport): number[];
