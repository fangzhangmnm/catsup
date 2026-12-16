/** 组件的合同（只有一份）。 */
export interface WorkpieceComponent<R = unknown> {
    /** 在这份工件里的名字，不重。「变了什么」按它分。 */
    readonly name: string;
    /** 现在能不能立记号。能 = null；不能 = 原因。 */
    markRefusal(): string | null;
    /** 立一个记号。记号从 1 数；0 指这一步的开头。不许失败。 */
    mark(): void;
    /** 回到第 k 个记号刚立好时的样子（0 = 开头）。比 k 晚的记号作废，第 k 个留着。 */
    rewindTo(k: number): void;
    /** 落定：开头到现在封成一条记录，记号全部作废。真没变 = null。 */
    seal(): {
        readonly rec: R;
    } | null;
    /** 把记录和现在对调，交回反过来的那一条。对调两次 = 没动。 */
    swap(rec: R): R;
    /** 估这条记录占多少字节。 */
    bytes(rec: R): number;
    /** 这条记录不要了。 */
    dispose(rec: R): void;
    /** 变了什么。"step" = 这一步开头到现在（只在一步开着时问，不清账）；"publish" = 上一次发布到现在（问完清账）；
     *  "mark" = 最近一个记号到现在（没立过记号 = 这一步开头到现在；只在一步开着时问，不清账；可以多报，不许漏。
     *  上岸表第 112 件，2026-11-30：规矩在每条指令之后查的就是这一份）。
     *  只报真不一样的：写了又写回原值的不算。什么都没变 = null。样子由组件自己定，核心不看。 */
    changes(since: "step" | "publish" | "mark"): object | null;
}
/** 不交记录的参与者的合同（绘制返工工单第 1 刀）。活在一步里面：一步当中登记，这一步结束（落定、取消）或者回到登记它之前的记号时离开名册。
 *  它不是真相：不进历史、撤销重做看不到它、组件的 changes 里没有它。回调里不许写组件、不许动这一步（立记号、回到记号、落定、取消）。 */
export interface StepParticipant {
    /** 在这一步的名册里的名字，不重。「看得见的变了」那一栏按它分。 */
    readonly name: string;
    /** 声明：不交记录。（交记录的参与者 = 组件，走 Workpiece.attach。） */
    readonly records: false;
    /** 立了第 k 个记号：记下自己这一刻的样子。不许失败。 */
    marked(k: number): void;
    /** 回到了第 k 个记号：回到那一刻的样子（k 不小于登记它之后的第一个记号；更早 = 不叫这个，叫 left("rewind")）。 */
    rewound(k: number): void;
    /** 这一步要落定了：收尾了吗。收了 = null；没收 = 一句原因（这一步不落定、整步取消）。只问，不许在里面收尾。 */
    unfinished(): string | null;
    /** 它不在名册里了：这一步落定了 / 取消了 / 回到了登记它之前的记号。拿着的东西在这里放掉。之后核心还会问一次 visibleChanges。 */
    left(why: "commit" | "cancel" | "rewind"): void;
    /** 上一次问到现在，看得见的变了什么（问完清账）。没变 = null。样子由它自己定，核心不看。 */
    visibleChanges(): object | null;
}
/** 落定时有参与者没收尾：整步取消了（这一步关了，历史没动）。who = 没收尾的每一个和它说的原因；changes = 取消时发布的那一份。
 *  取消的路上又抛了的在 suppressed。 */
export declare class UnfinishedParticipantError extends Error {
    readonly who: readonly {
        readonly name: string;
        readonly why: string;
    }[];
    readonly changes: Changes;
    readonly suppressed: readonly unknown[];
    constructor(who: readonly {
        readonly name: string;
        readonly why: string;
    }[], changes: Changes, suppressed?: readonly unknown[]);
}
/** 装在口上的函数（writeHook、turnHook）用它说「不让」：什么都没动。核心自己不抛它。 */
export declare class RefusedError extends Error {
    readonly reason: string;
    constructor(what: string, reason: string);
}
/** 撤销、重做对调到一半有组件抛了（或者在自己的 swap 里叫了作废）：对调过的对调回去，游标没动。cause = 那个组件抛的。
 *  往回对调的路上又有组件抛了 = 别的照样往回对调，整条历史作废（voided），后来的错在 suppressed。 */
export declare class FlipError extends Error {
    /** 这一次对调失败的同时，整条历史作废了。 */
    readonly voided: boolean;
    /** 作废时 onVoided 的人抛了的（没有 = 空）。 */
    readonly listenerErrors: readonly unknown[];
    /** 往回对调的路上又抛了的（没有 = 空）。 */
    readonly suppressed: readonly unknown[];
    constructor(dir: "undo" | "redo", who: string, cause: unknown, voided?: boolean, listenerErrors?: readonly unknown[], suppressed?: readonly unknown[]);
}
/** 落定时有组件在 seal / bytes 里抛了：整步取消（封了的对调回去、没封的回到开头），这一步关了。who = 那个组件，cause = 它抛的，changes = 取消时发布的那一份。
 *  取消的路上又有组件抛了 = 别的组件照样收，后来的错在 suppressed；有组件回不去 = 整条历史作废（voided）。 */
export declare class CommitError extends Error {
    readonly who: string;
    readonly changes: Changes;
    /** 取消那一份发布时订阅的人又抛了的，和作废时 onVoided 的人抛的（没有 = 空）。 */
    readonly listenerErrors: readonly unknown[];
    /** 取消的路上组件又抛了的（没有 = 空）。作废时 onVoided 的人抛的在 listenerErrors 里（第七刀第 5 节）。 */
    readonly suppressed: readonly unknown[];
    /** 取消的路上有组件回不去，整条历史作废了。 */
    readonly voided: boolean;
    constructor(who: string, cause: unknown, changes: Changes, listenerErrors?: readonly unknown[], suppressed?: readonly unknown[], voided?: boolean);
}
/** 订阅的人抛了：那一下已经做完、不回头；别的订阅的人照样叫到了。changes = 那一份，errors = 各个订阅的人抛的。 */
export declare class ListenerError extends Error {
    readonly changes: Changes;
    readonly errors: readonly unknown[];
    constructor(changes: Changes, errors: readonly unknown[]);
}
/** 一步的通行证。只有核心造得出来；只在它那一步开着时有用。 */
export declare class WritePass {
    #private;
    /** 用这张通行证写过几下（第五十一刀⑤；名字 user 定的：先批 writes，又改叫这个）：哪个组件每写一下（beforeWrite 查过、写之前的口没拦）加一，只增不减。
     *  拿来比前后两个数：没变 = 这中间一格没写。保守的读法：写了又写回去也算写过（数变了就是写过）。 */
    get editVersionCounter(): number;
    /** @internal */
    constructor(key: symbol);
}
/** 历史里的一条。meta = 落定时交的；note = 落定时补写的口交回的（没装 = undefined）。两样核心都不看。 */
export interface Entry {
    readonly id: number;
    readonly meta: unknown;
    readonly note: unknown;
}
export interface Changes {
    readonly why: "commit" | "cancel" | "undo" | "redo" | "frame" | "step";
    /** 组件的名字 → 那个组件报的（没变的组件不在里面）。真相那一栏。 */
    readonly reports: ReadonlyMap<string, object>;
    /** 不交记录的参与者的名字 → 它报的（看得见、不是真相）。只有发布的那一份里有（"step" 那两种问法里是空的）。 */
    readonly participants: ReadonlyMap<string, object>;
}
interface Rec {
    readonly c: WorkpieceComponent;
    rec: unknown;
    bytes: number;
}
export declare class Workpiece {
    /** 写之前的口。组件每一次写之前叫 beforeWrite；通行证查过之后、任何东西动之前，核心把三样原样交给它：
     *  组件的名字；组件交来的 where（一个值，样子由组件自己定，核心不看、不留）；what（给人看的一句）。
     *  它抛 = 这一下不写，什么都没动，它抛的原样抛出去。没装 = 不叫。 */
    writeHook: ((name: string, where: unknown, what: string) => void) | null;
    /** 撤销、重做之前的口。不管谁叫的 undo / redo：对调任何组件之前叫它，交方向和那一条。
     *  它抛 = 不撤不做，游标没动，没有组件对调过，它抛的原样抛出去。没装 = 不叫。 */
    turnHook: ((dir: "undo" | "redo", entry: Entry) => void) | null;
    /** 落定之前的门（规矩以后装在这里；大刀第三刀第 1 节）。Step.commit 在封任何组件之前叫它，交「这一步开头到现在变了什么」。
     *  它抛 = 不让落定：这一步照旧开着，什么都没动（记号也在），它抛的原样抛出去。
     *  这一步什么都没变（清单是空的）= 不叫。没装（null）= 不问，也不为它算清单。取消、撤销、重做不问它。
     *  和 writeHook 不一样：那个在写的那一下叫，它在落定的那一下叫。 */
    commitGate: ((changes: Changes) => void) | null;
    /** 落定时补写的口（大刀第四刀第 3 节；三维的工件用它换戳）。Step.commit 在落定之前的门让了之后、封任何组件之前叫它，
     *  交这一步的通行证和「这一步开头到现在变了什么」（和交给门的是同一份）。它经通行证写的东西算这一步的。
     *  这一步什么都没变 = 不叫。没装 = 不叫。取消、撤销、重做不叫。
     *  它抛 = 原样抛出去，这一步照旧开着（它已经写了的留在这一步里，由调的人取消）。只写，不拦：拦是 commitGate 的事。
     *  它交回的值原样记在这一步落成的那一条上（Entry.note），核心不看。 */
    beforeSeal: ((pass: WritePass, changes: Changes) => unknown) | null;
    readonly history: History;
    private readonly _attached;
    private readonly _byName;
    private _open;
    private readonly _listeners;
    private readonly _afterListeners;
    private readonly _visibleListeners;
    /** 已经离开名册的参与者最后报的，等下一次发布带出去。 */
    private readonly _leftVisible;
    constructor(opts?: {
        quotaBytes?: number;
    });
    /** 挂一个组件。只许在没有一步开着、历史是空的时候。名字重了 = 抛。 */
    attach(c: WorkpieceComponent): void;
    /** 组件叫：我在历史里的记录不能再用了（状态不可信）。整条历史作废。c 要挂在这份工件上，不然抛。
     *  什么时候叫都行：一步开着照旧开着（落定之后是历史里唯一的一条）；在撤销重做的 swap 里叫 = 这一次 swap 算失败（见 FlipError.voided）。
     *  作废不发布、不叫口；onVoided 的人有抛的 = 别人照样叫到，最后抛 AggregateError。 */
    voidHistory(c: WorkpieceComponent, why: string): void;
    /** 组件写之前叫：挂没挂、通行证对不对，然后叫写之前的口（where 原样交过去）。 */
    beforeWrite(c: WorkpieceComponent, pass: WritePass, where: unknown, what: string): void;
    /** 开一步。已经有一步开着 = 抛。 */
    /** joinTopHistoryStep（丙，名字暂定）= 这一步落定时接在最上面那一条后面，不另起一条；
     *  不在历史最上面、或者历史空着 = 抛，什么都没动（手势那一层先问 history._joinRefusal()，拒了不开）。 */
    begin(opts?: {
        readonly joinTopHistoryStep?: boolean;
    }): Step;
    get open(): Step | null;
    /** 订阅「变了什么」。交回退订的函数。空的清单不叫。 */
    onChanges(fn: (c: Changes) => void): () => void;
    /** 订阅「看得见的变了」：发布的两栏（reports、participants）有一栏不空就叫，排在 onChanges 的人全部叫完之后。交回退订的函数。
     *  给显示用（两次合流的第一次：一步里的东西在这里合成一个来源）。派生数据不订这个，订 onChanges。 */
    onVisibleChanges(fn: (c: Changes) => void): () => void;
    /** @internal 大刀第四十六刀开头：「这一次发布的订阅全叫完之后」再叫的（只给文档的开发检查用：对照的前提是发布做完了）。不对外。 */
    _onAfterListeners(fn: (c: Changes) => void): () => void;
    /** @internal */ _members(): readonly WorkpieceComponent[];
    /** @internal */ _close(s: Step): void;
    /** @internal 离开名册的参与者最后报的那一份。 */
    _leftSaid(name: string, x: object): void;
    /** @internal 发布：每个组件交「上一次发布到现在」，参与者交「上一次问到现在看得见的」；两栏都空 = 不叫订阅的。
     *  真相那一栏空 = 不叫 onChanges 的人（和有参与者之前一样）。 */
    _publish(why: Changes["why"]): Changes;
    /** @internal */
    _collect(why: Changes["why"], since: "step" | "publish" | "mark"): Changes;
}
export declare class Step {
    readonly pass: WritePass;
    private readonly _wp;
    private _state;
    private _marks;
    private readonly _join;
    private _wrote;
    /** 名册：不交记录的参与者，照登记的先后。since = 登记时这一步的记号数（回到第 k 个记号，k <= since = 它那时还不在）。 */
    private readonly _participants;
    /** @internal */
    constructor(wp: Workpiece, key: symbol, join?: boolean);
    /** 落定时接在最上面那一条后面（丙）。 */
    get joinsTopHistoryStep(): boolean;
    /** 落定了、而且进了历史（新的一条，或者接在最上面那一条后面）。 */
    get wroteHistory(): boolean;
    get state(): "open" | "closed";
    get marks(): number;
    private _live;
    /** 落定之前的门、落定时补写的口叫完：它们在里面把这一步关了（commit / cancel）= 说清是谁，不接着封（第 70 条 U12）。 */
    private _stillOpen;
    /** 登记一个不交记录的参与者（绘制返工工单第 1 刀）。一步当中什么时候都行；名字空、重了、没声明 records: false、缺回调 = 抛，什么都没动。
     *  它从下一个记号起跟着这一步走；这一步结束、或者回到登记它之前的记号时离开名册（叫它的 left）。 */
    register(p: StepParticipant): void;
    /** 照名字查这一步的名册。没有 = undefined。这一步关了 = undefined（名册空了）。 */
    participant(name: string): StepParticipant | undefined;
    /** @internal */ _roster(): StepParticipant[];
    /** 名册清掉其中几个（或者全部）：叫 left、收它最后报的。抛了的记进 errors，别的照样做。 */
    private _leave;
    /** 立一个记号，交回它是第几个。有组件说不能立 = 抛，什么都没动。 */
    mark(): number;
    /** 回到第 k 个记号（0 = 开头）。k 不对 = 抛，什么都没动。不发布。 */
    rewindTo(k: number): void;
    /** 这一步开头到现在变了什么。不发布、不清账。 */
    changed(): Changes;
    /** 最近一个记号到现在变了什么（没立过记号 = 这一步开头到现在）。不发布、不清账。why 是 "step"。上岸表第 112 件（2026-11-30，Claude Fable 5.2）。 */
    changedSinceMark(): Changes;
    /** 上一次发布到现在变了什么（不发布、不清账，可以反复问；大刀第十四刀第 1.2 节）。 */
    /** 发布一份「上一次发布到现在」（预演的一帧做完时叫）。 */
    flush(): Changes;
    /** 落定：封成一条历史、发布、关掉。没有组件真变了 = 不进历史。meta 原样记在那一条上。 */
    commit(meta?: unknown): Changes;
    /** 取消：回到开头、发布、关掉。 */
    cancel(): Changes;
}
export declare class History {
    private readonly _wp;
    private _items;
    private _cursor;
    private _usage;
    private _quota;
    private _evicted;
    /** entries() 交出去的那一份：条目变了才换（第五刀之二第 4 节）。 */
    private _entries;
    private _nextId;
    /** 正在撤销重做对调；这时有人叫作废 = 先记下，这一次 swap 算失败。 */
    private _flipping;
    private _voidAsk;
    private _voiding;
    private readonly _voidListeners;
    /** @internal */
    constructor(wp: Workpiece, quota: number);
    /** 订阅「整条历史作废了」。交回退订的函数。 */
    onVoided(fn: (e: {
        readonly who: string;
        readonly why: string;
    }) => void): () => void;
    /** @internal Workpiece.voidHistory 叫。 */
    _void(who: string, why: string): void;
    /** @internal 收尾的路上回不去时核心自己作废：不抛，交回 onVoided 的人抛的。 */
    _voidNow(who: string, why: string): unknown[];
    /** 每一条的每一份记录 dispose，历史变空，然后叫 onVoided 的人。交回他们抛的。作废当中又叫作废 = 不再做一遍。 */
    private _clearAll;
    /** 清空撤销、重做两头（大刀第五十一刀：开机建好场景之后叫一次）。数据不动、不发布；这不是作废，不叫 onVoided。
     *  有一步开着、正在撤销重做、正在作废 = 抛，什么都没动。条目的号不重用（清空前拿到的号以后不会撞上新的）。 */
    clear(): void;
    /** @internal 新的一条落定：游标上面等着重做的丢掉，再按额度挤。 */
    _push(meta: unknown, note: unknown, recs: Rec[], bytes: number): void;
    /** @internal 接在后面能不能接：历史空着 / 不在最上面（有能重做的）= 说一句；能 = null。 */
    _joinRefusal(): "historyEmpty" | "notAtHistoryTop" | null;
    /** @internal 接在最上面那一条后面：它的号、meta、note 不变，字节加上，再按额度挤（整条一起走，它自己最后才轮到）。 */
    _join(recs: Rec[], bytes: number): void;
    /** @internal 重开最上面那一条（丙 3）：它已经整条撤到重做那一头了；把接在后面的几笔扔掉，只留第一笔。号不对 = 抛。 */
    _trimJoined(id: number): void;
    private _drop;
    /** 按额度挤：最老的先走；游标在栈底还超 = 从等着重做那一头最远的丢起。protect = 刚对调的那一条，最后才轮到（最新的一条一直在）。 */
    private _evict;
    private _flip;
    /** 对调过的倒着对调回去；有一个又抛了 = 记下，别的照样回去（回不去的那一份状态不可信，调的人要作废整条历史）。交回第一个回不去的。 */
    private _swapBack;
    private _turn;
    /** 有一步开着 = 抛，什么都没动。没得撤 = null。 */
    undo(): {
        readonly entry: Entry;
        readonly changes: Changes;
    } | null;
    redo(): {
        readonly entry: Entry;
        readonly changes: Changes;
    } | null;
    canUndo(): boolean;
    canRedo(): boolean;
    /** 冻住的；两次读之间历史没变 = 同一个数组。 */
    entries(): readonly Entry[];
    get position(): number;
    peek(dir: "undo" | "redo"): Entry | undefined;
    usageBytes(): number;
    get quotaBytes(): number;
    setQuotaBytes(n: number): void;
    get evicted(): number;
}
export {};
