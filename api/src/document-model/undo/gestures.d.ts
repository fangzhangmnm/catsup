import { type Changes, type Entry, type History, type Step, type Workpiece, type WritePass } from "./core.ts";
import { type Arg } from "./json.ts";
export interface Call {
    readonly name: string;
    readonly args?: Arg;
}
/** 命令说的一句（大刀第四十九刀；user 定的名字 comment）：做成了但有要抱怨的、或者参数不对什么都没写。一小块普通数据：代号加几个数或字。 */
export type CommandComment = {
    readonly code: string;
    readonly [k: string]: string | number;
};
export interface CommandDef<W> {
    /** 照参数写。结果只看两样：进来时的样子、参数。返回值原样交回给调的人，手势不存。
     *  comment(c)：说一句（只在这一次 run 里有用；c 不是 { code: 非空字符串, 其余键: 字符串或有限的数 } = 抛）。
     *  外面叫的那一次说的记在 Gestures.lastComments；重跑（抛了之后回记号再跑、重新打开时照记下的再跑）说的不记。 */
    run(w: W, pass: WritePass, args: Arg | undefined, comment: (c: CommandComment) => void): unknown;
}
/** 名字 → 一段能重跑的写法。表可以好几份工件共用，所以工件是跑的时候交进来的（w）。 */
export declare class CommandTable<W> {
    #private;
    /** 名字空、同名第二次、没有 run = 抛。 */
    define(name: string, def: CommandDef<W>): void;
    get(name: string): CommandDef<W> | undefined;
    /** 照定义的先后。 */
    names(): readonly string[];
}
/** 手势落定时记在那一条历史上的（Entry.meta）。冻住的。 */
export interface GestureMeta {
    readonly label: string;
    readonly calls: readonly Call[];
    readonly session?: string;
}
/** 这一条历史是不是手势落定的。不是（核心直接落定的、别人手写一个长得一样的）= null。 */
export declare function gestureMeta(e: Entry | undefined): GestureMeta | null;
/** 命令越权，或者重新打开时照记下的参数重跑抛了。收尾（取消那一步、重做回来）的路上订阅的人又抛了的挂在 suppressed 上（第五刀之二第 5 节）。 */
export declare class CommandMisuseError extends Error {
    name: string;
    /** 收尾的路上又抛了的（没有 = 空）。 */
    readonly suppressed: readonly unknown[];
    constructor(message: string, opts?: {
        readonly cause?: unknown;
        readonly suppressed?: readonly unknown[];
    });
}
export interface Gesture {
    readonly label: string;
    readonly session: string | undefined;
    readonly closed: boolean;
    /** 还算数的命令，照跑的先后。 */
    readonly calls: readonly Call[];
    run(call: Call): unknown;
    mark(): number;
    backTo(k: number): void;
    /** 发布一帧（核心的 Step.flush）。 */
    flush(): Changes;
    commit(): "committed" | "nothing" | "restored";
    cancel(): void;
}
export declare class Gestures<W> {
    #private;
    /** 命令表（只读；体检认名字用）。 */
    readonly table: CommandTable<W>;
    /** afterCommand（上岸表第 112 件，2026-11-30，Claude Fable 5.2）：每条命令跑完叫一次，交这一步；它抛 = 这条命令不算（回到最近的记号），原样抛给叫命令的人。 */
    constructor(wp: Workpiece, table: CommandTable<W>, w: W, afterCommand?: (step: Step) => void);
    /** 最近一次外面叫的命令（Gesture.run）说了什么：冻住的，没说 = 空。下一次叫就换掉；那一条抛了 = 空；退回、重跑不碰它；不进历史。 */
    get lastComments(): readonly CommandComment[];
    /** @internal 调的人那一头抛了（立记号被拒、改上一条没成又跑回原来那条）：当它没说。 */
    _forgetComments(): void;
    get open(): Gesture | null;
    /** 撤销、重做、历史的条目从这里走。 */
    get history(): History;
    /** joinTopHistoryStep: true（丙，名字暂定）= 落定时接在最上面那一条后面：topHistoryStep 不变，撤销一次连它一起退。
     *  不在历史最上面 / 历史空着 = 交回 { refused }，不开、什么都没跑、不抛。接着的那一笔不许改内容（工件查，改了 = 抛、退回去）。 */
    begin(opts: {
        readonly label: string;
        readonly session?: string;
        readonly joinTopHistoryStep: true;
    }): Gesture | {
        readonly refused: "notAtHistoryTop" | "historyEmpty";
    };
    begin(opts: {
        readonly label: string;
        readonly session?: string;
        readonly joinTopHistoryStep?: false;
    }): Gesture;
    /** 把最上面那一条历史重新变成开着的手势（马后炮）。打不开 = null，什么都没动（撤的那一下、或者重跑记下来的命令被口拒了也是）；撤的时候对调抛了（FlipError）= 原样抛。 */
    reopen(): Gesture | null;
    /** 最上面那一条带会话记号 = 记号和「从最上面往下连着几条是同一个记号」；不带 = null。 */
    topSession(): {
        readonly session: string;
        readonly count: number;
    } | null;
}
