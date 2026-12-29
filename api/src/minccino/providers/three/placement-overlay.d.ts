import { type AuxLayers, type AuxPass } from "./overlay-lines.ts";
import { type FaceBaseUniforms } from "./face-base.ts";
import { type PoolGeometry } from "../../contract/scene-source.ts";
import type { OverlayOfPlacement, PlacementRef } from "../../overlay/index.ts";
/** 照摆放画的边排在内容的线之后（没写 layer 的时候）。 */
export declare const PLACEMENT_LINE_ORDER: number;
/** 一份摆放现在在显卡上的那一份（render3 交）：root = 这个摆放的节点；lines / points = 这份几何的线、点（没有 = null）；cells = 点那张表的几行 → 点几何里的第几格；segments = 边那张表的几行 → 线几何里的第几段；triangles = 面那张表的几行 → 第几个三角形。 */
export interface PlacementOnGpu {
    readonly root: any;
    /** 这份几何的面：side = 内容这一帧画哪一侧；bind = 每画一个节点之前把这份几何的图换进面的底色那一组 uniform。没有面 / 这一帧不画 = null。 */
    readonly faces: {
        readonly geo: any;
        readonly count: number;
        readonly side: number;
        readonly bind: (...a: any[]) => void;
    } | null;
    /** 内容自己的线这一帧用的材质；不画 = null。 */
    readonly contentLine: any | null;
    readonly lines: {
        readonly geo: any;
        readonly count: number;
        readonly instanced: boolean;
    } | null;
    readonly points: {
        readonly geo: any;
    } | null;
    cells(rows: readonly number[]): number[];
    segments(rows: Iterable<number>): number[];
    /** 面那张表的几行 → 面几何里的第几个三角形。 */
    triangles(rows: Iterable<number>): number[];
}
/** 这个文件向 render3 要的几样。 */
export interface PlacementHost {
    placement(ref: PlacementRef): PlacementOnGpu | null;
    /** 这份几何的线段属性（顶点数组传上显卡就放了，向上游再要一遍）；和显卡上那一份对不上 = null。 */
    lineAttributes(pool: string): PoolGeometry["lines"]["attributes"] | null;
    /** 这份几何的每张面由哪几条边围成；说不出来 = null。 */
    faceEdges(pool: string): PoolGeometry["faceEdges"] | null;
    /** 新建一份粗的边线材质：和内容的粗线同一套轮廓线 shader、不要顶点色（线宽由 edgeWidth 每帧给）。occluded = 画被挡住的那一段的。 */
    thickEdgeMaterial(occluded: boolean): any;
    /** 面的底色那一组 uniform（洞照它认）。 */
    readonly faceBase: FaceBaseUniforms;
    /** 照底下的深浅挑颜色要的三样（每帧由小图那一遍设）：画之前那张小图、这一帧最深和最浅的颜色。 */
    readonly under: {
        readonly uUnder: {
            value: any;
        };
        readonly uDark: {
            value: any;
        };
        readonly uLight: {
            value: any;
        };
    };
}
export declare class PlacementOverlayDrawer {
    private readonly host;
    private readonly layers;
    private objs;
    private edgeMats;
    private named;
    private namedGen;
    private ptMats;
    /** 盖一层的材质（面；内容的线照它那份材质各一份）。 */
    private faceMats;
    private lineCovers;
    private covers;
    private edgeLinewidth;
    constructor(host: PlacementHost, layers: AuxLayers);
    /** 这一帧有没有画在这一层的（没有就不画那一遍）。 */
    has(pass: AuxPass): boolean;
    /** 这一帧有没有照底下的深浅挑颜色的（要先把小图拷一份）。 */
    wantsUnder(items: readonly OverlayOfPlacement[]): boolean;
    /** 辉光那一遍：盖一层的都画成黑的（文件头）。 */
    setGlowPass(on: boolean): void;
    /** 这一帧有没有画着的线、盖在面上的（有 = 画线之前要先有面的平面那张图）。 */
    anyLines(): boolean;
    /** 探针：这个 id 这一帧画着没有 / 画在这一层的 id。 */
    isVisible(id: string): boolean;
    idsIn(pass: AuxPass): string[];
    /** widthPx "edge" 的粗线每帧跟线稿粗细走（render3 的 syncLineScale、小图那一遍的换算各叫一次）。 */
    edgeWidth(linewidth: number): void;
    /** widthPx "edge" 的 1 像素线的材质（不含被挡住的那一段）：像素描边那一遍要给它们打「这是墨线」的记号（render3 的 inkMark），和内容的 1 像素线一样。 */
    inkMaterials(): any[];
    /** 一份边的材质。occluded = 被挡住的那一段的；srgbOut = 画进小图，颜色写 sRGB 原值（content 不写：文件头）。 */
    private edgeMaterial;
    /** 自己的几何放掉；共享的属性是源几何的，先摘下来、不跟着释放。 */
    private dropOwn;
    private drop;
    private dropBackOwn;
    /** 这一项的节点：没有、换了一种、那份摆放的 root 换了 = 重建。 */
    private entry;
    /** @param styled 主分辨率画进小图（风格那条路）：颜色按小图的约定写
     *  @param mainPx 一个手感像素 = 主分辨率的几格；nativePx = 几个设备像素 */
    sync(items: readonly OverlayOfPlacement[], styled: boolean, mainPx: number, nativePx: number): void;
    /** 点了名的一项画哪几段（从小到大、不重复）；没点名 = null。 */
    private namedSegments;
    private syncEdges;
    private syncFaces;
    /** edges content：内容的线画着的那些，原样盖一遍。 */
    private syncLineCover;
    /** 被挡住的点画哪一份几何：排在上面的、点了名的项画着的点踢掉（半透明的不叠着画两遍）；没有要踢的 = 和没挡住的同一份。 */
    private backPoints;
    private syncPoints;
}
