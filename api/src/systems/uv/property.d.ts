import { type Version } from "../../backward-compatibility/index.ts";
/** 定义上的 property：角上的哪一列 → 怎么自动 pack。 */
export declare const UV_LAYOUT = "uv_layout";
export declare const UV_LAYOUT_VERSION: Version;
/** 一个一个条目放在值里的哪个键。 */
export declare const UV_LAYOUT_ITEMS = "items";
/** 条目里的键。 */
export declare const LAYOUT_ENTRY: Readonly<{
    readonly method: "method";
    readonly density: "texel_density";
}>;
/** method 的两个词。 */
export declare const LAYOUT_METHOD: Readonly<{
    readonly perFace: "per_face";
    readonly manual: "manual";
}>;
export declare const isLayoutMethod: (m: unknown) => boolean;
/** 读出来的一个条目：没写的那一格 = undefined。method 是文件里写的词，原样（这个程序认不认识由用它的人看）。 */
export interface UvLayoutEntry {
    readonly method: string | undefined;
    readonly density: number | undefined;
}
/** uv_layout 的值里这一列的条目。
 *  · property 没写、items 里没有这一列 = null（没有指派）；`written` 说 property 写着没有（写条目的人要知道往哪一级写）。
 *  · 整个值不是字典、items 不是字典、条目不是字典、method 不是字符串、density 不是正的有限的数 = "unreadable"。 */
export declare function readUvLayoutEntry(value: unknown, column: string): {
    readonly entry: UvLayoutEntry | null;
    readonly written: boolean;
} | "unreadable";
/** 文档的登记单：uv_layout 的定义。只住定义：部件的覆盖里写了不起作用，写覆盖的命令拒（和 image_mapping、modifiers 同一个做法）。 */
export declare const UV_REGISTRATION: Readonly<{
    name: "uv";
    properties: Readonly<{
        uv_layout: Version;
    }>;
    definitionOnly: readonly string[];
}>;
