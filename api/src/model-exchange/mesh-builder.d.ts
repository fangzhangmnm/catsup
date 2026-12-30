import { type ExchangeMesh, type Notes } from "./scene.ts";
type Three = readonly [number, number, number];
type Two = readonly [number, number];
export interface FaceCorner {
    readonly point: number;
    readonly normal?: Three | null;
    readonly uv?: Two | null;
}
/** 攒一个网格。指着不存在的点、少于三个角的面不收，数在 badFaces 里。 */
export declare class MeshBuilder {
    private readonly _name;
    private readonly _notes;
    private readonly _position;
    private readonly _start;
    private readonly _corner;
    private readonly _normal;
    private readonly _uv;
    private readonly _material;
    private _normals;
    private _uvs;
    constructor(name: string, notes: Notes);
    get points(): number;
    get faces(): number;
    /** 交回它是第几个点。 */
    point(x: number, y: number, z: number): number;
    face(corners: readonly FaceCorner[], material: number): void;
    /** 有一个角没有法向 = 整个网格当没有法向（平滑照角度算）。有坐标不是数的点 = null，叫的人报文件坏了。 */
    done(): ExchangeMesh | null;
}
/** 收拾成每张面至少三个角、一圈里没有重复的点；没有面用的点拿掉。
 *  mergePoints = 位置一模一样的点并成一个（很多格式为了硬边、为了 UV 的接缝把点拆开存；不设容差）。
 *  并完一圈里挨着重复的角去掉；不挨着的重复 = 这张面切成三角形。剩不下三个角的面不要，数在 badFaces 里。 */
export declare function tidyMesh(mesh: ExchangeMesh, mergePoints: boolean, notes: Notes): ExchangeMesh;
export {};
