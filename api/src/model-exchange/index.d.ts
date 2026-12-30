import { type Convention } from "./convention.ts";
import type { ExchangeFile, ExchangeFormat, FormatTools, Parsed } from "./format.ts";
import { type ExchangeNote, type ExchangeScene } from "./scene.ts";
export type { ExchangeImage, ExchangeMaterial, ExchangeMesh, ExchangeNode, ExchangeNote, ExchangeNoteCode, ExchangeScene, ExchangeErrorCode, Matrix34 } from "./scene.ts";
export { ExchangeError, IDENTITY, Notes, placedMeshes, trianglesOf, worldMatrices } from "./scene.ts";
export { axisAngleOf, decompose } from "./matrix.ts";
export type { Axis, Convention } from "./convention.ts";
export { AXES, HUB, convertScene } from "./convention.ts";
export { openArchive } from "./archive.ts";
export type { ExchangeFile, ExchangeFormat, FormatTools, Parsed } from "./format.ts";
export declare const FORMATS: readonly [ExchangeFormat, ExchangeFormat, ExchangeFormat, ExchangeFormat];
export type FormatId = "glb" | "fbx" | "3mf" | "obj";
export declare function formatOf(id: FormatId): ExchangeFormat;
export interface WrittenModel {
    readonly file: ExchangeFile;
    readonly mimeType: string;
    readonly notes: readonly ExchangeNote[];
}
/** 枢纽的场景 → 一个文件。baseName = 不带扩展名的文件名。这种格式要好几个文件才完整时（OBJ 带贴图）打成一个 zip。 */
export declare function writeModel(id: FormatId, scene: ExchangeScene, baseName: string, tools: FormatTools): Promise<WrittenModel>;
/** 这个文件名是不是认得的模型（zip 要打开才知道里面有没有，也算）。 */
export declare function isModelFile(name: string): boolean;
/** 一起交进来的几个文件（模型，加跟着它的贴图、.mtl；或者一个 zip）→ 文件里写的样子，坐标还是文件自己的。认不出、坏了、里面没有面 = 抛 ExchangeError。 */
export declare function readModel(files: readonly ExchangeFile[], tools: FormatTools): Promise<Parsed & {
    readonly format: FormatId;
    readonly name: string;
}>;
/** 读到的样子 → 枢纽的场景。convention = 文件的坐标当成哪一套（缺省 = 读的时候认出来的那一套；文件里写错了的，人换掉它）。
 *  出来的每张面至少三个角、一圈里没有重复的点，每个节点的矩阵拆得成平移、旋转、缩放。 */
export declare function toHub(parsed: Parsed, options: {
    readonly convention?: Convention;
    readonly mergePoints: boolean;
}): {
    readonly scene: ExchangeScene;
    readonly notes: readonly ExchangeNote[];
};
