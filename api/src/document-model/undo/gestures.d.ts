import { type Changes, type Entry, type History, type Step, type StepParticipant, type Workpiece, type WritePass } from "./core.ts";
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
     *  说的记在 Gestures.lastComments。 */
    run(w: W, pass: WritePass, args: Arg | undefined, comment: (c: CommandComment) => void): unknown;
}
/** 名字 → 一段写法。表可以好几份工件共用，所以工件是跑的时候交进来的（w）。 */
export declare class CommandTable<W> {
    #private;
    /** 名字空、同名第二次、没有 run = 抛。 */
    define(name: string, def: CommandDef<W>): void;
    get(name: string): CommandDef<W> | undefined;
    /** 照定义的先后。 */
    names(): readonly string[];
}
/** 手势落定时记在那一条历史上的（Entry.meta）。冻住的。不带命令、不带参数（手势工单，2026-12-15）。 */
export interface GestureMeta {
    readonly label: string;
    readonly session?: string;
}
/** 这一条历史是不是手势落定的。不是（核心直接落定的、别人手写一个长得一样的）= null。 */
export declare function gestureMeta(e: Entry | undefined): GestureMeta | null;
/** 命令越权。收尾（取消那一步、重做回来）的路上订阅的人又抛了的挂在 suppressed 上（第五刀之二第 5 节）。 */
export declare class CommandMisuseError extends Error {
    name: string;
    /** 收尾的路上又抛了的（没有 = 空）。 */
    readonly suppressed: readonly unknown[];
    constructor(message: string, opts?: {
        readonly cause?: unknown;
        readonly suppressed?: readonly unknown[];
    });
}
export interface Gesture<W = unknown> {
    readonly label: string;
    readonly session: string | undefined;
    readonly closed: boolean;
    /** 记号有几个（0 = 手势开头）：每跑成一条命令立一个，每叫一次 mark 立一个。没人叫过 mark = 还算数的命令有几条。 */
    readonly count: number;
    /** 跑一条，跑完立一个记号。抛了（命令、它后面的门、立记号被拒）= 回到这一条之前，原样往外抛。 */
    run(call: Call): unknown;
    /** 跑一段递进来的程序（开着的命令）：别的和 run 一样。程序交回 thenable = 抛（回到跑之前）。一条命令的程序跑着时再叫 = 抛。 */
    runOpen<T>(program: (w: W, pass: WritePass) => T): T;
    /** 回到第 k 个记号刚立好时的样子（0 = 手势开头）。 */
    backTo(k: number): void;
    /** 不跑命令，立一个记号，交回它是第几个（绘制返工工单第 1 刀）。有组件说不能立 = 抛，什么都没动。 */
    mark(): number;
    /** 向这一步登记一个不交记录的参与者（核心的 Step.register）。 */
    register(p: StepParticipant): void;
    /** 照名字查这一步的名册（核心的 Step.participant）。没有 = undefined。 */
    participant(name: string): StepParticipant | undefined;
    /** 发布一帧（核心的 Step.flush）。 */
    flush(): Changes;
    /** 重新打开的手势落定出来没有换成新的一步（一条都没跑、跑了什么都没变）= 原来那一步重做回来，交 "nothing"。 */
    commit(): "committed" | "nothing";
    cancel(): void;
}
export declare class Gestures<W> {
    #private;
    /** 命令表（只读；体检认名字用）。 */
    readonly table: CommandTable<W>;
    /** afterCommand（上岸表第 112 件，2026-11-30，Claude Fable 5.2）：每条命令跑完叫一次，交这一步；它抛 = 这条命令不算（回到最近的记号），原样抛给叫命令的人。 */
    constructor(wp: Workpiece, table: CommandTable<W>, w: W, afterCommand?: (step: Step) => void);
    /** 最近一次叫的命令（Gesture.run）说了什么：冻住的，没说 = 空。下一次叫就换掉；那一条抛了 = 空；退回不碰它；不进历史。 */
    get lastComments(): readonly CommandComment[];
    /** @internal 调的人那一头抛了：当它没说。 */
    _forgetComments(): void;
    get open(): Gesture<W> | null;
    /** 开着的手势上有一条命令的程序正跑着。 */
    get running(): boolean;
    /** 撤销、重做、历史的条目从这里走。 */
    get history(): History;
    /** joinTopHistoryStep: true（丙，名字暂定）= 落定时接在最上面那一条后面：topHistoryStep 不变，撤销一次连它一起退。
     *  不在历史最上面 / 历史空着 = 交回 { refused }，不开、什么都没跑、不抛。接着的那一笔不许改内容（工件查，改了 = 抛、退回去）。 */
    begin(opts: {
        readonly label: string;
        readonly session?: string;
        readonly joinTopHistoryStep: true;
    }): Gesture<W> | {
        readonly refused: "notAtHistoryTop" | "historyEmpty";
    };
    begin(opts: {
        readonly label: string;
        readonly session?: string;
        readonly joinTopHistoryStep?: false;
    }): Gesture<W>;
    /** 把最上面那一条历史重新变成开着的手势（马后炮、给上一步打数）：撤掉它，开一个空的手势——样子 = 那一步做之前，count = 0。不重跑任何东西（手势工单，2026-12-15）。
     *  取消、落定出来没有换成新的一步 = 原来那一条重做回来（还是原来的 id）。
     *  打不开 = null，什么都没动（有手势或者一步开着、历史空着、最上面那一条不是手势落定的、撤的那一下被口拒了）；撤的时候对调抛了（FlipError）= 原样抛。 */
    reopen(): Gesture<W> | null;
    /** 最上面那一条带会话记号 = 记号和「从最上面往下连着几条是同一个记号」；不带 = null。 */
    topSession(): {
        readonly session: string;
        readonly count: number;
    } | null;
}
