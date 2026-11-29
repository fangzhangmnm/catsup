import { CommandTable, type Arg, type CommandComment, type WritePass } from "../undo/index.ts";
/** 命令自己查出来做不了（参数和眼前的东西对不上；第五十一刀⑤；类名 user 1.779 批的，曾叫 BadArgs）：构造时带一整句 comment（代号 + 字段，照 CommandComment）。
 *  登记那一层接住：这条命令到这时一格没写（通行证的 editVersionCounter 没变）= 原样说这一句、交回 undefined；写过了 = 原样往外抛。
 *  代号写当时是什么情况，不写想做什么没做成（user 1.778）。 */
export declare class CommandCanceled extends Error {
    readonly comment: CommandComment;
    constructor(comment: CommandComment);
}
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
/** 级：low = 底层命令（照工件写的面一一对应）；high = 上层命令（各部门打包的，里面直接叫写的面，不另过登记册叫底层命令）。 */
export type Tier = "low" | "high";
export interface CommandSpec<W> {
    /** "<组>.<动作>"：正好两段，字母开头。 */
    readonly name: string;
    /** 一句说明，英文，给开发的人和脚本看（界面上的叫法以后归 i18n，照名字查，不在这里）。 */
    readonly doc: string;
    /** 级：必给。 */
    readonly tier: Tier;
    readonly params: {
        readonly [key: string]: Param;
    };
    /** comment(c) = 说一句（src/document-model/undo 的 CommandDef.run 原样递过来的；第四十九刀）。 */
    run(w: W, pass: WritePass, args: Args, comment: (c: CommandComment) => void): unknown;
}
export interface CommandInfo {
    readonly name: string;
    readonly group: string;
    readonly tier: Tier;
    readonly doc: string;
    readonly params: {
        readonly [key: string]: Param;
    };
}
/** 命令的登记册：带着底层那张命令表（交给工件）。 */
export declare class CommandRegistry<W> {
    #private;
    /** 底层的那张表（交给工件）。只有登记册往里登记。 */
    readonly table: CommandTable<W>;
    /** 名字不合规矩、重名、说明空、样子写错、没有 run = 抛。 */
    define(spec: CommandSpec<W>): void;
    /** 全部命令，照名字排；冻住的。 */
    list(): readonly CommandInfo[];
    get(name: string): CommandInfo | undefined;
}
