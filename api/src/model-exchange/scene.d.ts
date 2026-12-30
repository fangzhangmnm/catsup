import { IDENTITY, type Matrix34 } from "./matrix.ts";
export interface ExchangeImage {
    readonly name: string;
    /** 编好的图，原样带着。 */
    readonly bytes: Uint8Array;
    readonly mimeType: string;
    /** 取最近的那个 texel，不平滑。 */
    readonly nearest: boolean;
}
export interface ExchangeMaterial {
    readonly name: string;
    readonly image: number | null;
    /** 图上 alpha 不到一半的地方是洞；false = alpha 不管用。 */
    readonly cutout: boolean;
}
export interface ExchangeMesh {
    readonly name: string;
    /** 每个点三个数。 */
    readonly position: Float64Array;
    /** 第 f 张面的角 = faceStart[f] 到 faceStart[f + 1]（不含）；一共面数 + 1 格。从外面看逆时针（右手系）。 */
    readonly faceStart: Uint32Array;
    /** 每个角是哪个点。 */
    readonly cornerPoint: Uint32Array;
    /** 每个角三个数，长度 1。null = 没有。 */
    readonly normal: Float32Array | null;
    /** 每个角两个数，整张图 = 0 到 1。NaN = 这个角没有位置。null = 都没有。 */
    readonly uv: Float64Array | null;
    /** 每张面用第几个材质；−1 = 没有。 */
    readonly faceMaterial: Int32Array;
}
export interface ExchangeNode {
    readonly name: string;
    /** 上一级是第几个节点，一定排在自己前面；−1 = 最上面。 */
    readonly parent: number;
    /** 相对上一级。拆得成平移、旋转、缩放（读的那一侧经 withoutSkew 保证）。 */
    readonly matrix: Matrix34;
    readonly mesh: number | null;
}
export interface ExchangeScene {
    readonly nodes: readonly ExchangeNode[];
    readonly meshes: readonly ExchangeMesh[];
    readonly materials: readonly ExchangeMaterial[];
    readonly images: readonly ExchangeImage[];
}
/** 没带过去、没读进来的东西，一样一条。count = 多少；names = 哪几样（要点名的才有）。 */
export type ExchangeNoteCode = "linesAndLoosePoints" | "zeroAreaFaces" | "openEdges" | "texturesNotCarried" | "materialColors" | "otherTextures" | "missingImages" | "unsupportedImages" | "skins" | "morphs" | "animations" | "cameras" | "lights" | "curvesAndPatches" | "skewBaked" | "badFaces" | "repeatedTextures";
export interface ExchangeNote {
    readonly code: ExchangeNoteCode;
    readonly count: number;
    readonly names?: readonly string[];
}
/** 攒 notes：同一样加在一起。 */
export declare class Notes {
    private readonly _count;
    private readonly _names;
    add(code: ExchangeNoteCode, count?: number, name?: string): void;
    list(): ExchangeNote[];
}
/** 做不了的事。code 给用它的 app 照着说给人听，message 给开发者。 */
export type ExchangeErrorCode = "unknownFormat" | "damagedFile" | "unsupportedFile" | "nothingInside";
export declare class ExchangeError extends Error {
    readonly code: ExchangeErrorCode;
    constructor(code: ExchangeErrorCode, message: string);
}
/** 切成三角形：三个三个的角；face = 每个三角形出自哪张面。切不出来的面（面积是零）数在 skipped 里。三角形照角的先后，绕向不变。 */
export declare function trianglesOf(mesh: ExchangeMesh): {
    readonly corner: Uint32Array;
    readonly face: Uint32Array;
    readonly skipped: number;
};
/** 每个节点在世界里的矩阵。 */
export declare function worldMatrices(nodes: readonly ExchangeNode[]): Matrix34[];
/** 每张面倒过来走一圈，角上的数跟着走。 */
export declare function reversedFaces(mesh: ExchangeMesh): ExchangeMesh;
/** 把一个矩阵做进点和法向里。矩阵翻了左右手 = 面也倒过来，外面仍是外面。 */
export declare function bakeMesh(mesh: ExchangeMesh, m: Matrix34): ExchangeMesh;
/** 每一份摆出来的网格，点已经在世界里。给没有「同一个网格摆几份」、没有上下级的格式用。 */
export declare function placedMeshes(scene: ExchangeScene): ExchangeMesh[];
/** 拆不成平移、旋转、缩放的节点：斜切做进它自己那一份网格里，往下传给下一级，自己只剩平移。 */
export declare function withoutSkew(scene: ExchangeScene, notes: Notes): ExchangeScene;
export { IDENTITY, type Matrix34 };
