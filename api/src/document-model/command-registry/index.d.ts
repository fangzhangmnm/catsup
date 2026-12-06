import { CommandTable, type Arg, type CommandComment, type WritePass } from "../undo/index.ts";
/** 命令自己查出来做不了（参数和眼前的东西对不上；第五十一刀⑤；类名 user 1.779 批的，曾叫 BadArgs）：构造时带一整句 comment（代号 + 字段，照 CommandComment）。
 *  登记那一层接住：这条命令到这时一格没写（通行证的 editVersionCounter 没变）= 原样说这一句、交回 undefined；写过了 = 原样往外抛。
 *  代号写当时是什么情况，不写想做什么没做成（user 1.778）。 */
export declare class CommandCanceled extends Error {
    readonly comment: CommandComment;
    constructor(comment: CommandComment);
}
/** 「这一条没做」的记号（2026-12-05，user 批：「改」；起因 = 部件引擎工单第 3 刀：叫命令的人分不出「被拒了」和「做成了、顺便说了一句」）：
 *  命令说了做不了、一格没写时，登记这一层说的那一句里带 outcome: "canceled"。做成了的命令说的话里没有这个键。看一句话是不是这种 = isCanceledComment。 */
export declare const CANCELED_KEY = "outcome", CANCELED = "canceled";
export declare const isCanceledComment: (c: CommandComment) => boolean;
export type Args = {
    readonly [key: string]: Arg;
};
export interface CommandSpec<W> {
    /** 非空的字符串，不许重。名字的规矩（几段、怎么分组）是 API 的事，这里不管。 */
    readonly name: string;
    /** comment(c) = 说一句（src/document-model/undo 的 CommandDef.run 原样递过来的；第四十九刀）。args 一定是一个字典，里面是什么不保证。 */
    run(w: W, pass: WritePass, args: Args, comment: (c: CommandComment) => void): unknown;
}
/** 命令的登记册：带着底层那张命令表（交给工件）。 */
export declare class CommandRegistry<W> {
    /** 底层的那张表（交给工件）。只有登记册往里登记。 */
    readonly table: CommandTable<W>;
    /** 名字空、重名、没有 run = 抛。 */
    define(spec: CommandSpec<W>): void;
    /** 登记了的名字，照登记的先后；冻住的。 */
    names(): readonly string[];
}
