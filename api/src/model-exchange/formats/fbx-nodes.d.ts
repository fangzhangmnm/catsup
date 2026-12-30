import type { ZipCodec } from "../../utilities/binary-layout/index.ts";
/** 一个数带着它在文件里的种类：C 布尔，I 32 位整数，L 64 位整数，D 双精度，S 字，R 字节，i / d 一整列。 */
export type FbxValue = {
    readonly t: "C";
    readonly v: boolean;
} | {
    readonly t: "I";
    readonly v: number;
} | {
    readonly t: "D";
    readonly v: number;
} | {
    readonly t: "L";
    readonly v: bigint;
} | {
    readonly t: "S";
    readonly v: string;
} | {
    readonly t: "R";
    readonly v: Uint8Array;
} | {
    readonly t: "i";
    readonly v: Int32Array;
} | {
    readonly t: "d";
    readonly v: Float64Array;
};
export interface FbxNode {
    readonly name: string;
    readonly values: readonly FbxValue[];
    readonly children: readonly FbxNode[];
}
export declare const C: (v: boolean) => FbxValue;
export declare const I: (v: number) => FbxValue;
export declare const L: (v: bigint) => FbxValue;
export declare const D: (v: number) => FbxValue;
export declare const S: (v: string) => FbxValue;
export declare const R: (v: Uint8Array) => FbxValue;
export declare const ints: (v: ArrayLike<number>) => FbxValue;
export declare const doubles: (v: ArrayLike<number>) => FbxValue;
export declare const node: (name: string, values?: readonly FbxValue[], children?: readonly FbxNode[]) => FbxNode;
export declare function writeFbxNodes(top: readonly FbxNode[]): Uint8Array;
/** 字节 → 节点树。认二进制 7.0 到 7.7；文字版、更老的明说读不了。整数的种类收成 I 和 L，小数收成 D，一整列的收成 i 和 d（64 位整数的一列只有动画用，跳过）。 */
export declare function readFbxNodes(b: Uint8Array, codec: ZipCodec): Promise<FbxNode[]>;
