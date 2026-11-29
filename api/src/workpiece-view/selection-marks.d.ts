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
    readonly derived: {
        add(name: string, row: {
            rebuild(): void;
            readonly fault: null;
            readonly loadBearing: boolean;
            readonly discard: "anytime";
            snapshot(): J;
            scratch(): J;
        }): () => void;
    };
}
/** 选中的标记：交给引擎的那一份留在这里。read = 现在的选区（boot 递进来：src/systems/select 的 selectionView；这一层不认识选区住在哪）。
 *  文档写过（自己那本账交了东西）才现算；没写过 = 照旧那一份。名单上一行（name）：snapshot = 先补账、交留着的；scratch = 照现在的选区和表从头算；不承重。 */
export declare class HeldSelectionMarks {
    #private;
    constructor(doc: MarksDoc, source: AssetSceneSource, read: () => SelectionInput | null, name: string);
    /** 交给引擎的那一份（不补账；先叫 sync）。 */
    get marks(): readonly SelectionMark[];
    /** 补账：文档写过就现算。交回从上一次 sync 到现在文档有没有写过（名单对拍时先补过的也算进来）。 */
    sync(): boolean;
    /** 账关掉、名单上那一行拿掉。 */
    dispose(): void;
}
export {};
