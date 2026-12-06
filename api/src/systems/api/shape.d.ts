import { type Arg } from "../../document-model/undo/index.ts";
/** 参数的样子：数据，能列出来给人和脚本看。十一种（统筹 11-24：第九种 record 是定义漏写、后补的；第十种 union 是第二十刀加的；第十一种 numbers 是第二十八刀加的）。 */
export type Shape = {
    readonly kind: "guid";
} | {
    readonly kind: "string";
} | {
    readonly kind: "number";
} | {
    readonly kind: "boolean";
} | {
    readonly kind: "json";
} | {
    readonly kind: "list";
    readonly of: Shape;
    readonly unique?: true;
    readonly allowEmpty?: true;
} | {
    readonly kind: "map";
    readonly keys: "guid" | "string";
    readonly of: Shape;
    readonly allowEmpty?: true;
} | {
    readonly kind: "tuple";
    readonly of: readonly Shape[];
} | {
    readonly kind: "record";
    readonly fields: {
        readonly [key: string]: Param;
    };
} | {
    readonly kind: "union";
    readonly of: readonly Shape[];
} | {
    readonly kind: "numbers";
    readonly of?: "f64" | "i32" | "u8";
    readonly allowEmpty?: true;
};
export interface Param {
    readonly shape: Shape;
    readonly optional?: true;
    readonly doc?: string;
}
export type Args = {
    readonly [key: string]: Arg;
};
/** 一张参数表收下来：抄一份冻住的（写错 = 抛，at 说是哪一处），交回它和照它查一份参数的函数（合 = null；不合 = 一句话）。 */
export declare function compileParams(params: unknown, at: string): {
    readonly params: {
        readonly [key: string]: Param;
    };
    mismatch(args: unknown): string | null;
};
