import { type Arg, type Json, type Numbers } from "../../document-model/undo/index.ts";
import { type Guid } from "../../document-model/asset-workpiece/index.ts";
/** 参数的 schema：数据，能列出来给人和脚本看。十二种（第十二种 buffers 是绘制工单第 82 刀加的；统筹 11-24：第九种 record 是定义漏写、后补的；第十种 union 是第二十刀加的；第十一种 numbers 是第二十八刀加的）。 */
export type ParameterSchema = {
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
    readonly of: ParameterSchema;
    readonly unique?: true;
    readonly allowEmpty?: true;
} | {
    readonly kind: "map";
    readonly keys: "guid" | "string";
    readonly of: ParameterSchema;
    readonly allowEmpty?: true;
} | {
    readonly kind: "tuple";
    readonly of: readonly ParameterSchema[];
} | {
    readonly kind: "record";
    readonly fields: {
        readonly [key: string]: Param;
    };
} | {
    readonly kind: "union";
    readonly of: readonly ParameterSchema[];
} | {
    readonly kind: "numbers";
    readonly of?: "f64" | "f32" | "i32" | "u8";
    readonly allowEmpty?: true;
    readonly allowNaN?: true;
} | {
    readonly kind: "buffers";
};
export interface Param {
    readonly schema: ParameterSchema;
    readonly optional?: true;
    readonly doc?: string;
}
/** 一张参数表（一条命令的 params、record 的 fields）。 */
export type Params = {
    readonly [key: string]: Param;
};
export type Args = {
    readonly [key: string]: Arg;
};
/** 一个 schema → 合这个 schema 的值的类型。
 *  guid → Guid；string → string；number → number；boolean → boolean；json → Json；numbers → 数的数组或者普通的数的清单；
 *  list → 只读的清单；map → 只读的字典；tuple → 定长；union → 几种之一；record → InferArgs<fields>。 */
export type InferSchema<S> = [
    ParameterSchema
] extends [S] ? unknown : S extends {
    readonly kind: "guid";
} ? Guid : S extends {
    readonly kind: "string";
} ? string : S extends {
    readonly kind: "number";
} ? number : S extends {
    readonly kind: "boolean";
} ? boolean : S extends {
    readonly kind: "json";
} ? Json : S extends {
    readonly kind: "numbers";
} ? Numbers | readonly number[] : S extends {
    readonly kind: "buffers";
} ? {
    readonly [name: string]: Numbers;
} : S extends {
    readonly kind: "list";
    readonly of: infer O;
} ? readonly InferSchema<O>[] : S extends {
    readonly kind: "map";
    readonly of: infer O;
} ? {
    readonly [key: string]: InferSchema<O>;
} : S extends {
    readonly kind: "tuple";
    readonly of: infer T extends readonly unknown[];
} ? {
    readonly [I in keyof T]: InferSchema<T[I]>;
} : S extends {
    readonly kind: "union";
    readonly of: infer T extends readonly unknown[];
} ? InferSchema<T[number]> : S extends {
    readonly kind: "record";
    readonly fields: infer F;
} ? InferArgs<F> : never;
/** 一张参数表 → 一份参数的类型：optional 的键可以省。 */
export type InferArgs<P> = {
    readonly [K in keyof P as P[K] extends {
        readonly optional: true;
    } ? never : K]: P[K] extends {
        readonly schema: infer S;
    } ? InferSchema<S> : never;
} & {
    readonly [K in keyof P as P[K] extends {
        readonly optional: true;
    } ? K : never]?: P[K] extends {
        readonly schema: infer S;
    } ? InferSchema<S> : never;
};
/** 一张参数表收下来：抄一份冻住的（写错 = 抛，at 说是哪一处），交回它和照它查一份参数的函数（合 = null；不合 = 一句话）。 */
export declare function compileParams(params: unknown, at: string): {
    readonly params: {
        readonly [key: string]: Param;
    };
    mismatch(args: unknown): string | null;
};
