import type { EditMesh } from "../kernel/edit-mesh.ts";
import { type ParamMethod } from "../../utilities/nurbs/index.ts";
export interface LoftOptions {
    /** 每两圈之间加几圈（≥ 0，默认 4）。 */
    readonly cuts?: number;
    /** 最后一圈接回第一圈（三圈以上）。 */
    readonly closed?: boolean;
    /** 跨截面方向的次数（默认 3；圈不够时降：两圈 = 1，就是直的）。 */
    readonly degree?: number;
    /** 截面之间的参数怎么取：chord = 弦长（默认），centripetal = 向心。 */
    readonly method?: ParamMethod;
}
export interface LoftResult {
    readonly faces: number[];
    readonly edges: number[];
    readonly points: number[];
    readonly removedFaces: number;
}
export type LoftRefusal = "needTwoLoops" | "closedNeedsThree" | "countsDiffer" | "mixedOpenClosed" | "tooFewPoints" | "pointGivenTwice";
export declare class LoftRefused extends Error {
    readonly code: LoftRefusal;
    readonly loops: number;
    constructor(code: LoftRefusal, loops: number);
}
/**
 * 放样。edges = 选中的边，faces = 选中的面（可以空）。做不了 = 抛 LoftRefused（抛之前一格没写）。
 * 交回新面、新边、新点。
 */
export declare function loft(A: EditMesh, edges: readonly number[], faces: readonly number[], o?: LoftOptions): LoftResult;
/**
 * 放样，截面直接给（不猜）：sections = 排好先后的截面，每个一串有先后的点，第 k 个截面的第 i 个点连到第 k + 1 个截面的第 i 个点；
 * sectionsClosed = 截面是闭的（最后一个点接回第一个）。不排先后、不翻、不找起点，照给的建面；面的朝向也照给的先后（同上一个函数的建面先后）。
 * 点之间不要求本来连着边（缺的边建面时补上）。做不了 = 抛 LoftRefused（抛之前一格没写）。
 * 2026-12-03 Claude Opus 5.5：user「放样可以做1留个口子，虽然现在用不着但是口子可以留着」（1 = 命令可以直接给一串有先后的截面，选择没记住先后时由交互来给）。
 */
export declare function loftThrough(A: EditMesh, sections: readonly (readonly number[])[], sectionsClosed: boolean, o?: LoftOptions): LoftResult;
