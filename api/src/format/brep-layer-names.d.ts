import type { BrepColumnSnap } from "../kernel/columns.ts";
/** 老写法的两栏（边层 = 名字 → 有标记的边下标；面层 = 名字 → 每面一个值，−1 = 无）。 */
export interface OldLayers {
    readonly edgeLayers?: Readonly<Record<string, readonly number[]>>;
    readonly faceLayers?: Readonly<Record<string, readonly number[]>>;
}
/** 老写法 → 列（只有非缺省值的列；先边后面，各按老写法里出现的先后）。 */
export declare function layersToColumns(L: OldLayers, edgeCount: number, faceCount: number): BrepColumnSnap[];
/** 列 → 老写法（列的先后 = 层的先后；material_index 拆成 material / materialBack 两层，各自有值才有）。 */
export declare function columnsToLayers(columns: readonly BrepColumnSnap[] | undefined): {
    edgeLayers: Record<string, number[]>;
    faceLayers: Record<string, number[]>;
};
