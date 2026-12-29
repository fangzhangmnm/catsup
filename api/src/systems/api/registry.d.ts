import type { AssetReader, DocumentChangeSubscription, Guid, OpenTables } from "../../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "../../derived-data/base.ts";
import type { Occurrences } from "../../derived-data/occurrences/index.ts";
import type { DepReads } from "../../document-model/dependency/index.ts";
import type { PartReads } from "../../document-model/expansion/index.ts";
import type { Arg, CommandComment, Json, StepParticipant } from "../../document-model/undo/index.ts";
import { CommandCanceled, isCanceledComment } from "../../document-model/command-registry/index.ts";
import type { Version } from "../../backward-compatibility/index.ts";
import { type Args, type InferArgs, type Param, type Params } from "./parameter-schema.ts";
import type { RouteArg, TransformArg, Vec3Arg } from "./transform-schema.ts";
export { CommandCanceled, isCanceledComment };
export type { StepParticipant };
export type { Args, InferArgs, InferSchema, Param, Params, ParameterSchema } from "./parameter-schema.ts";
/** 一条命令的程序在哪：文件模型 API（元婴自己的）、系统层（登记在这里）。adapter 那一层（系统层的东西、程序登记在元婴里）元婴返工工单第 6 刀消灭了。 */
export type CommandLayer = "document-model" | "system";
/** 这份文档的派生数据从哪开：src/derived-data 里各样派生数据的「xxxOf(src)」收的就是它（读的面、订阅变动、派生数据的名单、实例表）。
 *  和拾取、吸附这些系统里不是命令的函数从总接线拿到的是同一份文档的同一份派生数据。 */
export interface DerivedDataSource {
    readonly reader: AssetReader;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
        readonly rows?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
    occurrences(root: Guid): Occurrences;
}
/** 一条系统层的命令跑的时候拿到的全部：读的入口（元婴的三样、这份文档的派生数据）+ 「叫一条命令」。没有写入口。 */
export interface CommandContext {
    readonly reader: AssetReader;
    readonly dependency: DepReads;
    readonly parts: PartReads;
    /** 这份文档的派生数据（2026-12-10，绘制工单第 11 刀之后补的；user 11-28：「各家系统应该同时读元婴和derived data」，12-10：命令和系统里不是命令的函数都可以读）。
     *  用法：src/derived-data 里的 xxxOf(ctx.derivedData)。命令叫了别的命令之后再读，读到的是写过之后的。 */
    readonly derivedData: DerivedDataSource;
    /** 开着的这一步的参与者（绘制返工工单第 1 刀）：跟着这一步走、又不是真相的东西（合同 = StepParticipant：不交记录，立了记号、回到记号、要落定了、离开名册时被叫）。
     *  register = 向这一步登记（名字重了 = 抛）；get = 照名字查（没有 = undefined）。命令不带状态：要跨几条命令留着的东西登记在这里，下一条照名字要回来。
     *  登记的东西没收尾就落定 = 这一步不落定、整步取消。 */
    readonly participants: {
        register(p: StepParticipant): void;
        get(name: string): StepParticipant | undefined;
    };
    /** 开着的命令（元婴返工工单第 3 刀，2026-12-18 Claude Opus 5.5；名字是工作叫法，出门的名字 user 定）：在元婴里跑 program，program 拿到只绑着点名的那几样东西的表的把手，
     *  在里面像数组一样读、逐格写（写和记是同一个函数）。在元婴里算一条命令：跑完查规矩；抛了 = 回到 program 之前、原样往外抛。
     *  一条命令里可以先后开几次，中间照常 call 别的命令；program 里面不许 call、不许读 derivedData、不许再开（抛）。program 交回 thenable = 抛。
     *  加删 asset、写 property、写 blob 不在把手上：照旧 call 文件模型 API。 */
    openCommand<T>(assets: readonly Guid[], program: (tables: OpenTables) => T): T;
    /** 叫一条已登记的命令（文件模型 API 的、别家系统的）。没登记的名字 = 抛。
     *  做成了 = { done: true, out: 那条命令交回的东西 }；那一条没做（参数的 schema不对、它自己说做不了）= { done: false, said: 它说的那一句 }，文档和叫之前一样。
     *  它说的话都算进外面那一条说的话里。元婴的规矩拒了、程序抛了 = 照旧原样往外抛。 */
    call<N extends keyof ApiCommandMap>(name: N, args: ApiCommandMap[N]): CallResult;
    /** 叫 geometryCommand 交回的那条命令：参数 = 那件事定死的那一份（GeometryInstructionArgsMap）。 */
    call<W extends GeometryInstruction>(name: GeometryCommandName<W>, args: GeometryInstructionArgsMap[W]): CallResult;
    /** 叫整条（名字和参数在一起的 ApiCall；给 API 加类型的工单第 6 刀）：名字和参数的对应由 ApiCall 的类型保证，不拆开再叫。别的同上。 */
    call(c: ApiCall): CallResult;
    /** 这种几何类型的这件事叫哪条命令（管这种几何的那一家在自己的模块上声明的）；没有哪一家声明 = undefined。
     *  交回的名字带着「是哪件事」（GeometryCommandName<W>）：只能照那件事定死的参数叫。 */
    geometryCommand<W extends GeometryInstruction>(geometryType: string, what: W): GeometryCommandName<W> | undefined;
    /** 叫 facesArrivedCommands 交回的一条：参数 = 定死的那一份（FacesArrivedArgs）。 */
    call(name: FacesArrivedCommandName, args: FacesArrivedArgs): CallResult;
    /** 声明了「face 到了另一个定义之后叫我」的每一家：模块的前缀和那条命令，照模块登记的先后。统筹的系统用 ./faces-arrived.ts 的 announceFacesArrived，不自己拆。 */
    facesArrivedCommands(): readonly {
        readonly module: string;
        readonly name: FacesArrivedCommandName;
    }[];
    /** 叫 facesChangedCommands 交回的一条：参数 = 定死的那一份（FacesChangedArgs）。 */
    call(name: FacesChangedCommandName, args: FacesChangedArgs): CallResult;
    /** 声明了「一个定义里的 face 换了之后叫我」的每一家，照模块登记的先后。管几何的那一家用 ./faces-changed.ts 的 announceFacesChanged。 */
    facesChangedCommands(): readonly {
        readonly module: string;
        readonly name: FacesChangedCommandName;
    }[];
}
/** 一个定义里的 face 换了之后，声明的那条命令收到的参数（定死的；2026-12-28 Claude Code，画跟着并面、应用镜像、复制走）。
 *  born = 这条命令里新长出来的 face（行号）；joined = 几张 face 并成的 face，各是哪几块并成的：JoinedFaceJson 的单子。
 *  角上的列已经照继承规则写好了；这条命令做的是「挂在 face 上、又不在表里的东西」跟上。 */
export interface FacesChangedArgs {
    readonly asset: Guid;
    readonly born: readonly number[];
    readonly joined: Json;
}
/** 并出来的一张 face：现在这一圈角的行号和位置（米，三个一组），和它是哪几块并成的。
 *  一块 = 命令开始时的一张 face：一圈点的行号、那时的位置、角上宽 2 的 linear 的列那时的值（u、v 两个一组，没有数 = null）；这条命令里长出来的 = 没有值。 */
export interface JoinedFaceJson {
    readonly face: number;
    readonly corners: readonly number[];
    readonly positions: readonly number[];
    readonly pieces: readonly {
        readonly points: readonly number[];
        readonly positions: readonly number[];
        readonly values: {
            readonly [column: string]: readonly (number | null)[];
        };
    }[];
}
declare const FACES_CHANGED: unique symbol;
/** facesChangedCommands 交回的命令名：只有 APIRegistry 造得出来；拿它叫命令 = 照 FacesChangedArgs 叫。 */
export type FacesChangedCommandName = string & {
    readonly [FACES_CHANGED]: true;
};
/** 收得下 FacesChangedArgs 的命令名（声明处的核对；同 FacesArrivedCommandFor）。 */
export type FacesChangedCommandFor = {
    [N in keyof ApiCommandMap]: [keyof FacesChangedArgs] extends [keyof ApiCommandMap[N]] ? FacesChangedArgs extends ApiCommandMap[N] ? N : never : never;
}[keyof ApiCommandMap];
/** face 到了另一个定义之后，声明的那条命令收到的参数（定死的；绘制工单第 30 刀）。
 *  from = 这几张 face 原来在的定义；dest = 现在在的定义（和 from 不是同一个）；faces = 它们在 dest 的表里的行号（管几何的那一家抄完交回的）。
 *  属性的数已经照抄过去了（uv 的数、别的列）；这条命令做的是「挂在 face 上、又不在表里的东西」跟过去。
 *  moved = 这几张 face 在 from 里已经没有了（分出来）；false = from 里的还在（多来一份、炸开：定义留着）。
 *  options = 叫统筹的命令的人给这一家的那一份（arrival_options 里这个模块的前缀下面的值），原样递；没给 = 没有这个键。里面有什么由这一家自己定、自己查。 */
export interface FacesArrivedArgs {
    readonly from: Guid;
    readonly dest: Guid;
    readonly faces: readonly number[];
    readonly moved: boolean;
    readonly options?: Json;
}
declare const FACES_ARRIVED: unique symbol;
/** facesArrivedCommands 交回的命令名：只有 APIRegistry 造得出来；拿它叫命令 = 照 FacesArrivedArgs 叫。 */
export type FacesArrivedCommandName = string & {
    readonly [FACES_ARRIVED]: true;
};
/** 收得下 FacesArrivedArgs 的命令名（声明处的核对；同 GeometryCommandFor）。 */
export type FacesArrivedCommandFor = {
    [N in keyof ApiCommandMap]: [keyof FacesArrivedArgs] extends [keyof ApiCommandMap[N]] ? FacesArrivedArgs extends ApiCommandMap[N] ? N : never : never;
}[keyof ApiCommandMap];
/** 统筹的系统能交给「管一种几何的那一家」的事，和每件事定死的参数（给 API 加类型的工单第 4 刀，2026-12-12：从注释改成类型）。
 *  声明的那条命令要收得下这一份参数：由编译器在声明处核对（GeometryCommands）。
 *  asset = 那个定义；points / edges / faces = 它自己的表里的行号，没有的那一种不给。 */
export interface GeometryInstructionArgsMap {
    /** 点名的图元做一块变换。 */
    transformElements: GeometryElements & {
        readonly transform: TransformArg;
        readonly pivot?: Vec3Arg; /** 保持 UV（Correct Face Attributes；绘制工单第 25 刀）：不给 = 那一家自己的默认。 */
        readonly correct_face_attributes?: boolean;
    };
    /** 点名的图元多来一份；给了 dest = 抄进另一个定义（同一种几何类型），route = 两层之间怎么走（./transform-schema.ts；部件引擎工单第 9 刀）。 */
    duplicateElements: GeometryElements & {
        readonly dest?: Guid;
        readonly route?: RouteArg;
    };
    /** 点名的图元分出来、放进另一个定义（同一种几何类型）：哪些跟着走（往高维带上什么）、原处留下什么，由管这种几何的那一家定（2026-12-06；user：「也许seprate好，更加有语义」）。 */
    separateElements: GeometryElements & {
        readonly dest: Guid;
        readonly route?: RouteArg;
    };
    deleteElements: GeometryElements;
    hideElements: GeometryElements;
    /** 点名的图元焊到这份几何里没点名的东西上（distance 米以内）；点名的之间不互相焊，没点名的留在原处（2026-12-07：炸开之后的自动焊接）。
     *  group、only_unselected 两样 2026-12-11 加：mesh 的焊接并进了 mesh.merge，这件事定死的参数里写明是哪一种合并。 */
    weldElements: GeometryElements & {
        readonly group: "by_distance";
        readonly only_unselected: true;
        readonly distance: number;
    };
    /** 这样东西的整份几何做一块变换。 */
    transformAll: {
        readonly asset: Guid;
        readonly transform: TransformArg;
        readonly pivot?: Vec3Arg;
    };
    /** 这样东西的整份几何抄进另一个定义（同一种几何类型；route 同 duplicateElements）。一样东西都没有 = 什么都不做、不算没做成（部件引擎工单第 10 刀：炸开）。 */
    duplicateAll: {
        readonly asset: Guid;
        readonly dest: Guid;
        readonly route?: RouteArg;
    };
    /** 这样东西的整份几何换成给的这一份表（AttributeTablesJson，src/utilities/attribute-tables）：存着的行在前、行号不变，多出来的在末尾（修改器工单第 5 刀「应用」，2026-12-08）。
     *  是一条命令：这种几何的规矩只在写完之后查一次。给的表过不了这种几何的规矩 = 元婴拒。 */
    replaceAll: {
        readonly asset: Guid;
        readonly tables: Json;
    };
}
/** 点名的图元：哪个定义、它自己的表里的哪几行。 */
export interface GeometryElements {
    readonly asset: Guid;
    readonly points?: readonly number[];
    readonly edges?: readonly number[];
    readonly faces?: readonly number[];
}
export type GeometryInstruction = keyof GeometryInstructionArgsMap;
declare const GEOMETRY_INSTRUCTION: unique symbol;
/** geometryCommand 交回的命令名：带着「是哪件事」。只有 APIRegistry 造得出来；拿它叫命令（ctx.call）= 照那件事定死的参数叫。 */
export type GeometryCommandName<W extends GeometryInstruction> = string & {
    readonly [GEOMETRY_INSTRUCTION]: W;
};
/** 收得下这件事定死的参数的命令名（声明处的核对）。不在里面的三种：定死的那一份里有这条命令不认识的参数名；
 *  这条命令有定死的那一份里没有的必有参数；同名的参数类型收不下。 */
export type GeometryCommandFor<W extends GeometryInstruction> = {
    [N in keyof ApiCommandMap]: [keyof GeometryInstructionArgsMap[W]] extends [keyof ApiCommandMap[N]] ? GeometryInstructionArgsMap[W] extends ApiCommandMap[N] ? N : never : never;
}[keyof ApiCommandMap];
/** 管一种几何类型的那一家的声明：这几件事各叫这个模块里的哪条命令。没写的那一件 = 这种几何没有这件事。 */
export interface GeometryCommands {
    readonly geometryType: string;
    readonly commands: {
        readonly [K in GeometryInstruction]?: GeometryCommandFor<K>;
    };
}
/** 系统层的命令叫一条命令交回的（2026-12-05，user：「call 把『被拒了』交回来」）。 */
export type CallResult = {
    readonly done: true;
    readonly out: unknown;
} | {
    readonly done: false;
    readonly said: CommandComment;
};
/** 一条命令的登记。run 只有系统层的命令写；文件模型 API 的不写（程序在元婴的登记里）。
 *  N、P = 名字和参数表的字面量类型（defineCommand 写的声明带着；不写 = 只知道是字符串、是一张参数表）。 */
export interface ApiCommandSpec<N extends string = string, P extends Params = Params> {
    readonly name: N;
    /** 一句说明，英文，给开发的人和脚本看。 */
    readonly doc: string;
    readonly params: P;
    run?(ctx: CommandContext, args: Args, comment: (c: CommandComment) => void): unknown;
}
/** 命令名 → 参数类型的表（APIRegistry 在类型上的对应物）。这里是空的：每个模块在自己的命令文件里用 declaration merging 往里登记
 *  （`declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof 自己的声明> {} }`）。
 *  叫的人照名字查这张表，不 import 那一家——系统之间不互相 import 的规矩不破。和 TypeScript 标准库的 HTMLElementTagNameMap 同一种用法。 */
export interface ApiCommandMap {
}
/** 一条调用（名字 + 这个名字的参数）：discriminated union，照 name 分。参数全都可以省的那些命令，args 才可以不写。 */
export type ApiCall = {
    [N in keyof ApiCommandMap]: {} extends ApiCommandMap[N] ? {
        readonly name: N;
        readonly args?: ApiCommandMap[N];
    } : {
        readonly name: N;
        readonly args: ApiCommandMap[N];
    };
}[keyof ApiCommandMap];
/** 一串声明 → 它们的「命令名 → 参数类型」。约束只看 name、params，不看 run（带上 run，第二个模块往 ApiCommandMap 登记时编译器报类型实例化过深）。 */
export type CommandMapOf<L extends readonly {
    readonly name: string;
    readonly params: Params;
}[]> = {
    [C in L[number] as C["name"]]: InferArgs<C["params"]>;
};
/** 写一条命令的声明：名字和参数表的字面量类型留住，处理函数的参数拿到从参数表推出来的类型（不用写 `a.x as T`）。
 *  运行时原样交回给的那个对象。公用的参数常量要 `as const satisfies Param`，不然推不出类型（见 ./parameter-schema.ts 的 InferSchema）。 */
export declare function defineCommand<const N extends string, const P extends Params>(spec: {
    readonly name: N;
    readonly doc: string;
    readonly params: P;
    run?(ctx: CommandContext, args: InferArgs<P>, comment: (c: CommandComment) => void): unknown;
}): ApiCommandSpec<N, P>;
/** 不是命令的动作（现在只有 history.undo / history.redo）：只登记名字和说明，印在命令清单上。 */
export interface ApiActionSpec {
    readonly name: string;
    readonly doc: string;
}
/** 一个模块（一个前缀一个）：号是它自己的三个数，意思和文件协议的一样；号管的是对外的样子。 */
/** N = 这个模块的命令名的字面量类型（总接线的静态检查用，见 ModulesMatchCommandMap）；不写 = 只知道是字符串。 */
export interface ApiModule<N extends string = string> {
    readonly prefix: string;
    readonly version: Version;
    readonly layer: CommandLayer;
    readonly commands: readonly ApiCommandSpec<N>[];
    readonly actions?: readonly ApiActionSpec[];
    /** 这一家管哪几种几何类型、每种的几件事各叫哪条命令（可以不写）。一种几何类型只许一家声明。 */
    readonly geometry?: readonly GeometryCommands[];
    /** face 到了另一个定义之后叫这个模块的哪条命令（可以不写；绘制工单第 30 刀）。参数 = FacesArrivedArgs。 */
    readonly facesArrived?: FacesArrivedCommandFor;
    /** 一个定义里的 face 换了（并起来、长出来、整份换）之后叫这个模块的哪条命令（可以不写）。参数 = FacesChangedArgs。 */
    readonly facesChanged?: FacesChangedCommandFor;
}
/** 一串声明的命令名（写模块的类型用：`ApiModule<CommandNamesOf<typeof 自己的声明>>`）。 */
export type CommandNamesOf<L extends readonly {
    readonly name: string;
}[]> = L[number]["name"];
type ModuleCommandNames<M> = M extends ApiModule<infer N> ? N : never;
/** 总接线的静态检查（user 2026-12-12：「也希望加上静态检查」）：名单里各模块的命令名并起来 = keyof ApiCommandMap，一字不差 = true；
 *  差了 = 一个写着差在哪的类型（true 赋不进去，编译不过）。用法：`const X: ModulesMatchCommandMap<typeof 名单> = true;`
 *  名单里有一个模块没带着命令名的字面量类型（标成了光的 ApiModule）= 也不过。 */
export type ModulesMatchCommandMap<L extends readonly ApiModule[]> = [
    keyof ApiCommandMap
] extends [ModuleCommandNames<L[number]>] ? [ModuleCommandNames<L[number]>] extends [keyof ApiCommandMap] ? true : {
    readonly registeredButNotInApiCommandMap: Exclude<ModuleCommandNames<L[number]>, keyof ApiCommandMap>;
} : {
    readonly inApiCommandMapButNotRegistered: Exclude<keyof ApiCommandMap, ModuleCommandNames<L[number]>>;
};
export interface ApiCommandInfo {
    readonly name: string;
    readonly module: string;
    readonly layer: CommandLayer;
    readonly doc: string;
    readonly params: {
        readonly [key: string]: Param;
    };
}
export interface ApiModuleInfo {
    readonly prefix: string;
    readonly version: Version;
    readonly layer: CommandLayer;
    readonly actions: readonly ApiActionSpec[];
}
export type JoinRefused = {
    readonly refused: "notAtHistoryTop" | "historyEmpty";
};
/** 文档开一步交回的票里 APIRegistry 用到的口（文档的 DocumentGesture；文档在最上面，这里照它写成结构类型，不 import）。 */
interface DocumentGesture {
    readonly open: boolean;
    appendCommand(name: string, args?: Arg): unknown;
    runOpen<T>(assets: readonly Guid[], program: (tables: OpenTables) => T): T;
    insertMark(): number;
    rollbackToMark(mark: number): void;
    publishFrame(): void;
    registerParticipant(p: StepParticipant): void;
    mark(): number;
    commit(): "committed" | "nothing";
    cancel(): void;
}
/** APIRegistry 用到的文档的口（文档现成的，一个没加）。subscribeChanges、derived、instances 三样只是原样转给命令的上下文的 derivedData。 */
export interface ApiDocument {
    readonly reader: AssetReader;
    readonly dependency: DepReads;
    readonly parts: PartReads;
    subscribeChanges(want: {
        readonly json?: boolean;
        readonly tables?: boolean;
        readonly rows?: boolean;
    }): DocumentChangeSubscription;
    readonly derived: DerivedDataList;
    occurrences(root: Guid): Occurrences;
    commandNames(): readonly string[];
    beginGesture(label: string, opts: {
        readonly joinTopHistoryStep: true;
    }): DocumentGesture | JoinRefused;
    beginGesture(label: string, opts?: {
        readonly joinTopHistoryStep?: false;
    }): DocumentGesture;
    reopenGesture(): DocumentGesture | null;
    stepParticipant(name: string): StepParticipant | undefined;
    readonly gestureOpen: boolean;
    lastComments(): readonly CommandComment[];
    undo(): boolean;
    redo(): boolean;
    canUndo(): boolean;
    canRedo(): boolean;
    topHistoryStep(): number | null;
}
/** 票：经 API 开着的这一步（绘制返工工单第 6 刀，2026-12-16 Claude Opus 5.5；user 12-16：「票也批」）。beginGesture / reopenGesture 交给开的人；
 *  加命令、立记号、退回、发布一帧、落定、取消的口只长在它身上，登记处上没有。这一步结束之后再用 = 抛，碰不到后来开的那一步。
 *  「一条命令」= 人叫的那一条（一条系统层的命令在元婴里展开成几条，记号数的是人叫的）。 */
export interface ApiGesture {
    /** 这一步还开着。 */
    readonly open: boolean;
    /** 跑一条。抛了（没登记的名字、元婴拒了、程序抛了）= 文档回到这一条之前，原样往外抛。说了什么 = 登记处的 lastComments()。
     *  名字只收表里的（ApiCommandMap），参数照名字取类型（给 API 加类型的工单第 4 刀，2026-12-12）。运行时照旧查：从没查过类型的地方来的名字、参数，没登记 = 抛，参数的 schema 不对 = badArgs。 */
    appendCommand<N extends keyof ApiCommandMap>(name: N, args: ApiCommandMap[N]): unknown;
    /** 同 appendCommand，收整条：转手的代码（手上是一条 ApiCall，不知道是哪一条）整条递，名字和参数之间的对应在类型上不丢。 */
    appendCall(call: ApiCall): unknown;
    /** = 这一步里人已经叫了几条命令。 */
    insertMark(): number;
    rollbackToMark(mark: number): void;
    publishFrame(): void;
    commit(): "committed" | "nothing";
    cancel(): void;
}
export declare class APIRegistry {
    #private;
    /** API 总的号：只管骨架（怎么叫、名字的规矩、有哪几个模块）。 */
    readonly version: Version;
    /** 模块的前缀重了、名字不合规矩、命令不在它的模块里、重名、说明空、参数的 schema写错 = 抛。
     *  文件模型 API 的模块：每条命令的程序必须已经在文档的登记里，不带 run；系统层的模块：每条带 run，名字不许和文档的登记重。
     *  文档的登记里有一条命令没有任何模块登记它 = 抛（每条叫得到的命令都有说明和参数的 schema）。 */
    constructor(document: ApiDocument, modules: readonly ApiModule[]);
    /** 全部模块，照前缀排。 */
    modules(): readonly ApiModuleInfo[];
    /** 全部命令，照名字排。 */
    commands(): readonly ApiCommandInfo[];
    get(name: string): ApiCommandInfo | undefined;
    /** 这种几何类型的这件事叫哪条命令；没有哪一家声明 = undefined。 */
    geometryCommand<W extends GeometryInstruction>(geometryType: string, what: W): GeometryCommandName<W> | undefined;
    /** 声明了「face 到了另一个定义之后叫我」的每一家，照模块登记的先后。 */
    facesArrivedCommands(): readonly {
        readonly module: string;
        readonly name: FacesArrivedCommandName;
    }[];
    /** 声明了「一个定义里的 face 换了之后叫我」的每一家，照模块登记的先后。 */
    facesChangedCommands(): readonly {
        readonly module: string;
        readonly name: FacesChangedCommandName;
    }[];
    get gestureOpen(): boolean;
    /** 最近一次叫命令时说了什么（连同里面叫的那几条说的）：appendCommand = 那一条说的；runGesture / adjustLastGesture = 那一串每一条说的、照先后接起来（2026-12-07 改：以前只算最后一条，一步交好几条时前面说的丢了——合并进这个的自动焊接马后炮读不到并掉了几个点）。抛了 = 空。 */
    lastComments(): readonly CommandComment[];
    /** 开一步，交回票。joinTopHistoryStep 被拒 = 交回 { refused }，没开。 */
    beginGesture(label: string, opts: {
        readonly joinTopHistoryStep: true;
    }): ApiGesture | JoinRefused;
    beginGesture(label: string, opts?: {
        readonly joinTopHistoryStep?: false;
    }): ApiGesture;
    /** 把历史最上面那一步重新变成开着的手势（user 2026-12-07 批开给用户态：工具的底座「给上一步打数」用，UX 表第 103 件）。名字和文档的口一样。
     *  打开了 = 交回票：样子 = 这一步做之前，insertMark() = 0（手势工单，2026-12-15：元婴不留命令、不重跑；要落定时的样子 = 叫的人照自己留着的重跑一遍），之后照常用。
     *  票的 cancel = 原来那一步原样回来（号不变）；commit 交 "committed" = 新的一步顶替原来那一步（历史里不多一步），
     *  交 "nothing" = 一条都没跑或者什么都没变，原来那一步原样留在最上面。有手势开着、没有历史、最上面那一步打不开 = null，什么都没变。 */
    reopenGesture(): ApiGesture | null;
    /** 开一步、照先后跑、落定；中途抛了 = 取消这一步，原样往外抛。joinTopHistoryStep 被拒 = 交回 { refused }，一条都没跑。 */
    runGesture(commands: readonly ApiCall[], opts: {
        readonly label?: string;
        readonly joinTopHistoryStep: true;
    }): unknown[] | JoinRefused;
    runGesture(commands: readonly ApiCall[], opts?: {
        readonly label?: string;
        readonly joinTopHistoryStep?: false;
    }): unknown[];
    /** 把最上面那一步换成这一串命令重做（马后炮用）。用文档现成的口拼：重新打开最上面那一步（样子 = 它做之前）→ 照新的一串跑 → 落定。
     *  step 不是最上面那一步、有一步开着、最上面那一步打不开 = 抛。
     *  跑出来什么都没变 = 原来那一步原样留着，交回 null；
     *  成了 = 新的那一步顶替原来那一步（历史里不多一步），交回新的号。中间抛了 = 回到原来那一步还在最上面的样子，原样往外抛。 */
    adjustLastGesture(step: number, commands: readonly ApiCall[]): number | null;
    undo(): boolean;
    redo(): boolean;
    canUndo(): boolean;
    canRedo(): boolean;
    topHistoryStep(): number | null;
}
