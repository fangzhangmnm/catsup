// src/document-model/command-registry/index.ts —— 命令的登记：名字 → 程序。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 1 段）。只 import src/document-model/undo/index.ts（值：CommandTable）。
// 部件引擎工单第 2 刀（edited 2026-12-05 by Claude Fable 5.2）：这里以前还登记说明、级、参数的 schema，并且先查参数的 schema。那些是「一条命令对外怎么叫」，
//   是 API 的东西，搬到了 src/systems/api（user：「我觉得元婴的正确性是对api系统无知的。api的正确性翻译元婴的panic」）。
//   元婴只认名字和程序；参数是什么都交给程序，正确性靠写的面当场拒和每条命令之后的规矩，不靠上面有人先查过。
// 留在这里的一件：命令自己查出来做不了（CommandCanceled）——一格没写 = 说它带的那一句（带上 outcome: "canceled" 这个记号，2026-12-05）、交回 undefined；写过了 = 照旧往外抛（第五十一刀⑤）。
import { CommandTable, isNumbers, type Arg, type CommandComment, type WritePass } from "../undo/index.ts";

/** 命令自己查出来做不了（参数和眼前的东西对不上；第五十一刀⑤；类名 user 1.779 批的，曾叫 BadArgs）：构造时带一整句 comment（代号 + 字段，照 CommandComment）。
 *  登记那一层接住：这条命令到这时一格没写（通行证的 editVersionCounter 没变）= 原样说这一句、交回 undefined；写过了 = 原样往外抛。
 *  代号写当时是什么情况，不写想做什么没做成（user 1.778）。 */
export class CommandCanceled extends Error {
  readonly comment: CommandComment;
  constructor(comment: CommandComment) {
    super(`${comment.code}${typeof comment.why === "string" ? `: ${comment.why}` : ""}`);
    this.name = "CommandCanceled"; this.comment = comment;
  }
}

/** 「这一条没做」的记号（2026-12-05，user 批：「改」；起因 = 部件引擎工单第 3 刀：叫命令的人分不出「被拒了」和「做成了、顺便说了一句」）：
 *  命令说了做不了、一格没写时，登记这一层说的那一句里带 outcome: "canceled"。做成了的命令说的话里没有这个键。看一句话是不是这种 = isCanceledComment。 */
export const CANCELED_KEY = "outcome", CANCELED = "canceled";
export const isCanceledComment = (c: CommandComment): boolean => c[CANCELED_KEY] === CANCELED;

export type Args = { readonly [key: string]: Arg };
export interface CommandSpec<W> {
  /** 非空的字符串，不许重。名字的规矩（几段、怎么分组）是 API 的事，这里不管。 */
  readonly name: string;
  /** comment(c) = 说一句（src/document-model/undo 的 CommandDef.run 原样递过来的；第四十九刀）。args 一定是一个字典，里面是什么不保证。 */
  run(w: W, pass: WritePass, args: Args, comment: (c: CommandComment) => void): unknown;
}

const isDictJson = (v: unknown): v is { readonly [k: string]: Arg } => v !== null && typeof v === "object" && !Array.isArray(v) && !isNumbers(v);

/** 命令的登记册：带着底层那张命令表（交给工件）。 */
export class CommandRegistry<W> {
  /** 底层的那张表（交给工件）。只有登记册往里登记。 */
  readonly table = new CommandTable<W>();

  /** 名字空、重名、没有 run = 抛。 */
  define(spec: CommandSpec<W>): void {
    if (!spec || typeof spec !== "object") throw new Error("define: a command is { name, run }");
    const name = spec.name;
    if (typeof spec.run !== "function") throw new Error(`define ${String(name)}: no run`);
    const run = spec.run.bind(spec);
    this.table.define(name, {
      run(w: W, pass: WritePass, x: Arg | undefined, comment: (c: CommandComment) => void): unknown {
        if (!isDictJson(x)) throw new Error(`${name}: args is a dictionary`);
        const before = pass.editVersionCounter;
        try { return run(w, pass, x, comment); }
        catch (e) {
          if (e instanceof CommandCanceled && pass.editVersionCounter === before) { comment({ ...e.comment, [CANCELED_KEY]: CANCELED }); return undefined; }   // 一格没写：说它带的那一句，带上「这一条没做」的记号
          throw e;   // 写过了（写了又写回去也算）= 照旧往外抛，手势那一层退回去
        }
      },
    });
  }
  /** 登记了的名字，照登记的先后；冻住的。 */
  names(): readonly string[] { return this.table.names(); }
}
