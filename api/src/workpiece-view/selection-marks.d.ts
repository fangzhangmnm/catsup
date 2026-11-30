import type { AssetSceneSource } from "./scene-source.ts";
/** 读出来的选区（src/systems/select selectionView 交的就是这个样子）。 */
export interface SelectionInput {
    readonly parts: readonly (readonly string[])[];
    readonly layerPath: readonly string[];
    readonly face: readonly number[];
    readonly edge: readonly number[];
    readonly point: readonly number[];
}
/** 和引擎的 Mark 同形（pool = 那份几何的 GUID）：这里不引引擎的接口文件。 */
export interface SelectionMark {
    readonly pool: string;
    readonly id: number;
    readonly domain: "face" | "edge";
    readonly rows?: readonly number[];
    readonly material: "faceSelected" | "edgeSelected";
}
export interface SelectionMarks {
    readonly marks: readonly SelectionMark[];
    readonly points: readonly {
        readonly pool: string;
        readonly id: number;
        readonly rows: readonly number[];
    }[];
}
export declare function selectionMarks(source: AssetSceneSource, sel: SelectionInput | null): SelectionMarks;
type J = null | boolean | number | string | readonly J[] | {
    readonly [k: string]: J;
};
/** 照 document 的形状写（新的线里别处不许 import src/document-model/document）：开一本账的口 + 名单。 */
interface MarksDoc {
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
    }): {
        take(): unknown;
        close(): void;
    };
    onBroken(fn: () => void): () => void;
}
/** 选中的标记：交给引擎的那一份留在这里。read = 现在的选区（boot 递进来：src/systems/select 的 selectionView；这一层不认识选区住在哪）。
 *  文档写过（自己那本账交了东西）才现算；没写过 = 照旧那一份。对照（name）：snapshot = 先补账、交留着的；scratch = 照现在的选区和表从头算。
 *  上岸表第 93 件（edited 2026-11-29 by Claude Fable 5.2；user：三种不是 DerivedData 的老行「用甲，保持旧行为就行」）：它不是 DerivedData，名单不收，所以不再上名单——
 *  历史作废时重新算，改成听 document 现成的 onBroken；两张照片由拿着这个对象的人自己比（乱走的测试在比；文档的开发检查暂时不比它）。上岸表第 103 件它接基类之后再回名单。 */
export declare class HeldSelectionMarks {
    #private;
    /** 对照用的名字。 */
    readonly name: string;
    constructor(doc: MarksDoc, source: AssetSceneSource, read: () => SelectionInput | null, name: string);
    /** 交给引擎的那一份（不补账；先叫 sync）。 */
    get marks(): readonly SelectionMark[];
    /** 补账：文档写过就现算。交回从上一次 sync 到现在文档有没有写过（名单对拍时先补过的也算进来）。 */
    sync(): boolean;
    /** 留着的那一份的照片（先补账）。 */
    snapshot(): J;
    /** 照现在的选区和表从头算的照片。 */
    scratch(): J;
    /** 账关掉、不再听历史作废。 */
    dispose(): void;
}
export {};
