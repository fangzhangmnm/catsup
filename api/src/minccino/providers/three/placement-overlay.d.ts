import { type AuxLayers, type AuxPass } from "./overlay-lines.ts";
import { type PoolGeometry } from "../../contract/scene-source.ts";
import type { OverlayOfPlacement, PlacementRef } from "../../overlay/index.ts";
/** 照摆放画的边排在内容的线之后（没写 layer 的时候）。内容的线上按段换材质的标记（选中的边）再排在它之后（render3.ts 的 MARK_LINE_ORDER）。 */
export declare const PLACEMENT_LINE_ORDER: number;
/** 一份摆放现在在显卡上的那一份（render3 交）：root = 这个摆放的节点；lines / points = 这份几何的线、点（没有 = null）；cells = 点那张表的几行 → 点几何里的第几格。 */
export interface PlacementOnGpu {
    readonly root: any;
    readonly lines: {
        readonly geo: any;
        readonly count: number;
        readonly instanced: boolean;
    } | null;
    readonly points: {
        readonly geo: any;
    } | null;
    cells(rows: readonly number[]): number[];
}
/** 这个文件向 render3 要的三样。 */
export interface PlacementHost {
    placement(ref: PlacementRef): PlacementOnGpu | null;
    /** 这份几何的线段属性（顶点数组传上显卡就放了，向上游再要一遍）；和显卡上那一份对不上 = null。 */
    lineAttributes(pool: string): PoolGeometry["lines"]["attributes"] | null;
    /** 新建一份粗的边线材质：和内容的粗线同一套轮廓线 shader、不要顶点色（线宽由 edgeWidth 每帧给）。 */
    thickEdgeMaterial(): any;
}
export declare class PlacementOverlayDrawer {
    private readonly host;
    private readonly layers;
    private objs;
    private thickMats;
    private pixelMats;
    private hairMats;
    private ptMats;
    private edgeLinewidth;
    constructor(host: PlacementHost, layers: AuxLayers);
    /** 这一帧有没有画在这一层的（没有就不画那一遍）。 */
    has(pass: AuxPass): boolean;
    /** 这一帧有没有画着的线（有 = 画线之前要先有面的平面那张图）。 */
    anyLines(): boolean;
    /** 探针：这个 id 这一帧画着没有 / 画在这一层的 id。 */
    isVisible(id: string): boolean;
    idsIn(pass: AuxPass): string[];
    /** widthPx "edge" 的粗线每帧跟线稿粗细走（render3 的 syncLineScale、小图那一遍的换算各叫一次）。 */
    edgeWidth(linewidth: number): void;
    /** widthPx "edge" 的 1 像素线的材质：像素描边那一遍要给它们打「这是墨线」的记号（render3 的 inkMark），和内容的 1 像素线一样。 */
    inkMaterials(): any[];
    private edgeMaterial;
    private hairMaterial;
    private drop;
    /** 这一项的节点：没有、换了一种、那份摆放的 root 换了 = 重建。 */
    private entry;
    /** @param styled 主分辨率画进小图（风格那条路）：颜色按小图的约定写
     *  @param mainScale 主分辨率的一格 = 几个画布像素（不走小图 = 1）；dpr = 设备像素比 */
    sync(items: readonly OverlayOfPlacement[], styled: boolean, mainScale: number, dpr: number): void;
    private syncEdges;
    private syncPoints;
}
