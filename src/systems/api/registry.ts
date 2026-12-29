// src/systems/api/registry.ts —— APIRegistry：整个 API 中心化的登记，也是叫命令的唯一一个门。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 2 刀；工单 ai-docs/20261204-part-engine-workorder.md）。
// user 2026-12-05：「专门一个中心化的登记是个好想法」「APIRegistry 名字对齐一下」「我觉得元婴的正确性是对api系统无知的。api的正确性翻译元婴的panic」。
//
// 它知道三件事，别处不知道：
//   ① 每条命令对外怎么叫：名字的规矩（"<模块>.<动作>"，模块 = 最后一个点之前）、一句说明、参数的 schema；参数的 schema在这里查（./parameter-schema.ts）。
//   ② 一条命令归谁跑：文件模型 API（document.*）的程序在元婴的登记里，交给文档（元婴返工工单第 6 刀之前还有 adapter 这一层：自由建模的 mesh.* 程序登记在元婴里；没有了）；
//      系统层的命令的程序登记在这里——它拿到的只有读的入口和「叫一条已登记的命令」，没有元婴的写入口。
//   ③ 人叫的第几条命令对着元婴的第几个记号：一条系统层的命令在元婴里展开成好几条，「退回到第 k 条之前」数的是人叫的那一条。
//   ④ 照几何类型找到管它的那一家的命令（部件引擎工单第 8 刀，2026-12-06 Claude Fable 5.2；user 2026-12-05：「同意，用api register比自己去每个模块报道好」）：
//      管一种几何的那一家在自己的模块上声明「我管哪种几何类型，这几件事各叫我的哪条命令」（ApiModule.geometry）；
//      统筹的系统（selection-broadcasting、部件引擎）跑的时候问 CommandContext.geometryCommand。每件事的参数是定死的（GeometryInstruction 上写着）。
//      管几何的那一家只说自己会什么，不知道谁来问；统筹的系统不认识任何一家。
//   ⑤ face 到了另一个定义之后要叫哪几家（绘制工单第 30 刀，2026-12-13 Claude Fable 5.2；user 12-13 看过思路）：和 ④ 同一套、方向反过来——
//      在 face 上挂着东西的那一家（绘制系统：画；修改器系统：清单）在自己的模块上声明「face 到了另一个定义之后叫我的这条命令」（ApiModule.facesArrived），
//      参数定死（FacesArrivedArgs）。统筹的系统做完几何那一步问 CommandContext.facesArrivedCommands、逐家叫（./faces-arrived.ts 的 announceFacesArrived），不写任何一家的名字。
//      声明的那一家不知道谁来叫；直接叫几何命令（mesh.duplicate、mesh.separate）的脚本不经这里 = 属性的数照抄、挂着的东西不跟（和 Blender 一样）。
//   ⑦ 一个定义里的 face 换了之后要叫哪几家（2026-12-28 Claude Code；user 12-28：并面「给新面重新铺一块 UV，把两半的画搬过去」）：和 ⑤ 同一套（ApiModule.facesChanged、FacesChangedArgs、
//      ./faces-changed.ts 的 announceFacesChanged）。叫的人 = 管几何的那一家，每条改 face 的命令做完那一下；它不知道挂着的是什么。直接叫几何命令也经这里：画在同一个定义里不会断。
//   ⑥ 开着的这一步的参与者（绘制返工工单第 1 刀，2026-12-16 Claude Fable 5.2；user 12-16：「让钟来管」）：系统层的命令经 CommandContext.participants
//      向这一步登记一个不交记录的参与者、照名字查。名册在元婴的撤销核心里（开着的那一步），这里只转手，外加一件事：
//      参与者的样子是照元婴的记号记的，所以一条命令碰过参与者之后，这里替它在元婴里立一个记号（一条命令做完时；叫下一条命令之前），
//      后面的命令没做成时才退得回这一刻。三维的命令照旧不带状态：状态在这一步上，不在命令里、不在哪一家系统里。
// 元婴拒了、抛了：这一条之前的样子由元婴的记号退回去，原因原样往外抛（工具的底座、交互的动作门照旧把它说成「没做成：……」）。
// 元婴不知道有这个文件；这个文件不 import 用户态、不碰浏览器的全局。文档是建的时候递进来的（结构类型 ApiDocument）。
//
// 试行的三处做法（user 2026-12-05「试行」）：
//   · 系统层的命令拿到的读法 = reader、dependency、parts 三样（元婴的），加 derivedData（这份文档的派生数据；2026-12-10 补的，见 CommandContext）。
//   · 被叫的命令说的话算进外面那一条说的话里。被叫的那一条没做 = call 交回 { done: false, said }（2026-12-05 user 批；没做的那一句带 outcome: "canceled"）。
//   · 系统层的命令自己说「做不了」（抛 CommandCanceled）= 一律把这一条退掉、说那一句、交回 undefined、这一步照旧开着（元婴那边是「写过了就往外抛」；这里退得回去，不分）。
import type { AssetReader, DocumentChangeSubscription, Guid, OpenTables } from "../../document-model/asset-workpiece/index.ts";
import type { DerivedDataList } from "../../derived-data/base.ts";
import type { Occurrences } from "../../derived-data/occurrences/index.ts";
import type { DepReads } from "../../document-model/dependency/index.ts";
import type { PartReads } from "../../document-model/expansion/index.ts";
import type { Arg, CommandComment, Json, StepParticipant } from "../../document-model/undo/index.ts";
import { CANCELED, CANCELED_KEY, CommandCanceled, isCanceledComment } from "../../document-model/command-registry/index.ts";
import type { Version } from "../../backward-compatibility/index.ts";
import { compileParams, type Args, type InferArgs, type Param, type Params } from "./parameter-schema.ts";
import type { RouteArg, TransformArg, Vec3Arg } from "./transform-schema.ts";
import { API_VERSION } from "./version.ts";

export { CommandCanceled, isCanceledComment };
export type { StepParticipant };
export type { Args, InferArgs, InferSchema, Param, Params, ParameterSchema } from "./parameter-schema.ts";

/** 一条命令的程序在哪：文件模型 API（元婴自己的）、系统层（登记在这里）。adapter 那一层（系统层的东西、程序登记在元婴里）元婴返工工单第 6 刀消灭了。 */
export type CommandLayer = "document-model" | "system";

/** 这份文档的派生数据从哪开：src/derived-data 里各样派生数据的「xxxOf(src)」收的就是它（读的面、订阅变动、派生数据的名单、实例表）。
 *  和拾取、吸附这些系统里不是命令的函数从总接线拿到的是同一份文档的同一份派生数据。 */
export interface DerivedDataSource {
  readonly reader: AssetReader;
  subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean; readonly rows?: boolean }): DocumentChangeSubscription;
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
  readonly participants: { register(p: StepParticipant): void; get(name: string): StepParticipant | undefined };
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
  facesArrivedCommands(): readonly { readonly module: string; readonly name: FacesArrivedCommandName }[];
  /** 叫 facesChangedCommands 交回的一条：参数 = 定死的那一份（FacesChangedArgs）。 */
  call(name: FacesChangedCommandName, args: FacesChangedArgs): CallResult;
  /** 声明了「一个定义里的 face 换了之后叫我」的每一家，照模块登记的先后。管几何的那一家用 ./faces-changed.ts 的 announceFacesChanged。 */
  facesChangedCommands(): readonly { readonly module: string; readonly name: FacesChangedCommandName }[];
}
/** 一个定义里的 face 换了之后，声明的那条命令收到的参数（定死的；2026-12-28 Claude Code，画跟着并面、应用镜像、复制走）。
 *  born = 这条命令里新长出来的 face（行号）；joined = 几张 face 并成的 face，各是哪几块并成的：JoinedFaceJson 的单子。
 *  角上的列已经照继承规则写好了；这条命令做的是「挂在 face 上、又不在表里的东西」跟上。 */
export interface FacesChangedArgs { readonly asset: Guid; readonly born: readonly number[]; readonly joined: Json }
/** 并出来的一张 face：现在这一圈角的行号和位置（米，三个一组），和它是哪几块并成的。
 *  一块 = 命令开始时的一张 face：一圈点的行号、那时的位置、角上宽 2 的 linear 的列那时的值（u、v 两个一组，没有数 = null）；这条命令里长出来的 = 没有值。 */
export interface JoinedFaceJson { readonly face: number; readonly corners: readonly number[]; readonly positions: readonly number[]; readonly pieces: readonly { readonly points: readonly number[]; readonly positions: readonly number[]; readonly values: { readonly [column: string]: readonly (number | null)[] } }[] }
declare const FACES_CHANGED: unique symbol;
/** facesChangedCommands 交回的命令名：只有 APIRegistry 造得出来；拿它叫命令 = 照 FacesChangedArgs 叫。 */
export type FacesChangedCommandName = string & { readonly [FACES_CHANGED]: true };
/** 收得下 FacesChangedArgs 的命令名（声明处的核对；同 FacesArrivedCommandFor）。 */
export type FacesChangedCommandFor = { [N in keyof ApiCommandMap]: [keyof FacesChangedArgs] extends [keyof ApiCommandMap[N]] ? FacesChangedArgs extends ApiCommandMap[N] ? N : never : never }[keyof ApiCommandMap];
/** face 到了另一个定义之后，声明的那条命令收到的参数（定死的；绘制工单第 30 刀）。
 *  from = 这几张 face 原来在的定义；dest = 现在在的定义（和 from 不是同一个）；faces = 它们在 dest 的表里的行号（管几何的那一家抄完交回的）。
 *  属性的数已经照抄过去了（uv 的数、别的列）；这条命令做的是「挂在 face 上、又不在表里的东西」跟过去。
 *  moved = 这几张 face 在 from 里已经没有了（分出来）；false = from 里的还在（多来一份、炸开：定义留着）。
 *  options = 叫统筹的命令的人给这一家的那一份（arrival_options 里这个模块的前缀下面的值），原样递；没给 = 没有这个键。里面有什么由这一家自己定、自己查。 */
export interface FacesArrivedArgs { readonly from: Guid; readonly dest: Guid; readonly faces: readonly number[]; readonly moved: boolean; readonly options?: Json }
declare const FACES_ARRIVED: unique symbol;
/** facesArrivedCommands 交回的命令名：只有 APIRegistry 造得出来；拿它叫命令 = 照 FacesArrivedArgs 叫。 */
export type FacesArrivedCommandName = string & { readonly [FACES_ARRIVED]: true };
/** 收得下 FacesArrivedArgs 的命令名（声明处的核对；同 GeometryCommandFor）。 */
export type FacesArrivedCommandFor = { [N in keyof ApiCommandMap]: [keyof FacesArrivedArgs] extends [keyof ApiCommandMap[N]] ? FacesArrivedArgs extends ApiCommandMap[N] ? N : never : never }[keyof ApiCommandMap];
/** 统筹的系统能交给「管一种几何的那一家」的事，和每件事定死的参数（给 API 加类型的工单第 4 刀，2026-12-12：从注释改成类型）。
 *  声明的那条命令要收得下这一份参数：由编译器在声明处核对（GeometryCommands）。
 *  asset = 那个定义；points / edges / faces = 它自己的表里的行号，没有的那一种不给。 */
export interface GeometryInstructionArgsMap {
  /** 点名的图元做一块变换。 */
  transformElements: GeometryElements & { readonly transform: TransformArg; readonly pivot?: Vec3Arg; /** 保持 UV（Correct Face Attributes；绘制工单第 25 刀）：不给 = 那一家自己的默认。 */ readonly correct_face_attributes?: boolean };
  /** 点名的图元多来一份；给了 dest = 抄进另一个定义（同一种几何类型），route = 两层之间怎么走（./transform-schema.ts；部件引擎工单第 9 刀）。 */
  duplicateElements: GeometryElements & { readonly dest?: Guid; readonly route?: RouteArg };
  /** 点名的图元分出来、放进另一个定义（同一种几何类型）：哪些跟着走（往高维带上什么）、原处留下什么，由管这种几何的那一家定（2026-12-06；user：「也许seprate好，更加有语义」）。 */
  separateElements: GeometryElements & { readonly dest: Guid; readonly route?: RouteArg };
  deleteElements: GeometryElements;
  hideElements: GeometryElements;
  /** 点名的图元焊到这份几何里没点名的东西上（distance 米以内）；点名的之间不互相焊，没点名的留在原处（2026-12-07：炸开之后的自动焊接）。
   *  group、only_unselected 两样 2026-12-11 加：mesh 的焊接并进了 mesh.merge，这件事定死的参数里写明是哪一种合并。 */
  weldElements: GeometryElements & { readonly group: "by_distance"; readonly only_unselected: true; readonly distance: number };
  /** 这样东西的整份几何做一块变换。 */
  transformAll: { readonly asset: Guid; readonly transform: TransformArg; readonly pivot?: Vec3Arg };
  /** 这样东西的整份几何抄进另一个定义（同一种几何类型；route 同 duplicateElements）。一样东西都没有 = 什么都不做、不算没做成（部件引擎工单第 10 刀：炸开）。 */
  duplicateAll: { readonly asset: Guid; readonly dest: Guid; readonly route?: RouteArg };
  /** 这样东西的整份几何换成给的这一份表（AttributeTablesJson，src/utilities/attribute-tables）：存着的行在前、行号不变，多出来的在末尾（修改器工单第 5 刀「应用」，2026-12-08）。
   *  是一条命令：这种几何的规矩只在写完之后查一次。给的表过不了这种几何的规矩 = 元婴拒。 */
  replaceAll: { readonly asset: Guid; readonly tables: Json };
}
/** 点名的图元：哪个定义、它自己的表里的哪几行。 */
export interface GeometryElements { readonly asset: Guid; readonly points?: readonly number[]; readonly edges?: readonly number[]; readonly faces?: readonly number[] }
export type GeometryInstruction = keyof GeometryInstructionArgsMap;
declare const GEOMETRY_INSTRUCTION: unique symbol;
/** geometryCommand 交回的命令名：带着「是哪件事」。只有 APIRegistry 造得出来；拿它叫命令（ctx.call）= 照那件事定死的参数叫。 */
export type GeometryCommandName<W extends GeometryInstruction> = string & { readonly [GEOMETRY_INSTRUCTION]: W };
/** 收得下这件事定死的参数的命令名（声明处的核对）。不在里面的三种：定死的那一份里有这条命令不认识的参数名；
 *  这条命令有定死的那一份里没有的必有参数；同名的参数类型收不下。 */
export type GeometryCommandFor<W extends GeometryInstruction> = { [N in keyof ApiCommandMap]: [keyof GeometryInstructionArgsMap[W]] extends [keyof ApiCommandMap[N]] ? GeometryInstructionArgsMap[W] extends ApiCommandMap[N] ? N : never : never }[keyof ApiCommandMap];
const GEOMETRY_INSTRUCTIONS: readonly GeometryInstruction[] = ["transformElements", "duplicateElements", "separateElements", "deleteElements", "hideElements", "weldElements", "transformAll", "duplicateAll", "replaceAll"];
/** 管一种几何类型的那一家的声明：这几件事各叫这个模块里的哪条命令。没写的那一件 = 这种几何没有这件事。 */
export interface GeometryCommands {
  readonly geometryType: string;
  readonly commands: { readonly [K in GeometryInstruction]?: GeometryCommandFor<K> };
}
/** 系统层的命令叫一条命令交回的（2026-12-05，user：「call 把『被拒了』交回来」）。 */
export type CallResult = { readonly done: true; readonly out: unknown } | { readonly done: false; readonly said: CommandComment };
const canceled = (c: CommandComment): CommandComment => Object.freeze({ ...c, [CANCELED_KEY]: CANCELED });
/** 一条命令的登记。run 只有系统层的命令写；文件模型 API 的不写（程序在元婴的登记里）。
 *  N、P = 名字和参数表的字面量类型（defineCommand 写的声明带着；不写 = 只知道是字符串、是一张参数表）。 */
export interface ApiCommandSpec<N extends string = string, P extends Params = Params> {
  readonly name: N;
  /** 一句说明，英文，给开发的人和脚本看。 */
  readonly doc: string;
  readonly params: P;
  run?(ctx: CommandContext, args: Args, comment: (c: CommandComment) => void): unknown;
}

// ---- 类型（给 API 加类型的工单第 1 刀，2026-12-12 Claude Fable 5.2；工单 ai-docs/20261212-typed-api-workorder.md）----
// 这里只有类型上的东西：运行时的登记、查参数、叫命令一行没变。
/** 命令名 → 参数类型的表（APIRegistry 在类型上的对应物）。这里是空的：每个模块在自己的命令文件里用 declaration merging 往里登记
 *  （`declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof 自己的声明> {} }`）。
 *  叫的人照名字查这张表，不 import 那一家——系统之间不互相 import 的规矩不破。和 TypeScript 标准库的 HTMLElementTagNameMap 同一种用法。 */
export interface ApiCommandMap {}
/** 一条调用（名字 + 这个名字的参数）：discriminated union，照 name 分。参数全都可以省的那些命令，args 才可以不写。 */
export type ApiCall = { [N in keyof ApiCommandMap]: {} extends ApiCommandMap[N] ? { readonly name: N; readonly args?: ApiCommandMap[N] } : { readonly name: N; readonly args: ApiCommandMap[N] } }[keyof ApiCommandMap];
/** 一串声明 → 它们的「命令名 → 参数类型」。约束只看 name、params，不看 run（带上 run，第二个模块往 ApiCommandMap 登记时编译器报类型实例化过深）。 */
export type CommandMapOf<L extends readonly { readonly name: string; readonly params: Params }[]> = { [C in L[number] as C["name"]]: InferArgs<C["params"]> };
/** 写一条命令的声明：名字和参数表的字面量类型留住，处理函数的参数拿到从参数表推出来的类型（不用写 `a.x as T`）。
 *  运行时原样交回给的那个对象。公用的参数常量要 `as const satisfies Param`，不然推不出类型（见 ./parameter-schema.ts 的 InferSchema）。 */
export function defineCommand<const N extends string, const P extends Params>(spec: {
  readonly name: N;
  readonly doc: string;
  readonly params: P;
  run?(ctx: CommandContext, args: InferArgs<P>, comment: (c: CommandComment) => void): unknown;
}): ApiCommandSpec<N, P> {
  // 类型上从「收推出来的参数类型」放宽成「收一份查过的参数」：APIRegistry 叫 run 之前照这张参数表查过（#call 里的 mismatch），
  //   查过的那一份就是 InferArgs<P> 说的样子。整个仓里这一种放宽只在这一处。
  return spec as ApiCommandSpec<N, P>;
}
/** 不是命令的动作（现在只有 history.undo / history.redo）：只登记名字和说明，印在命令清单上。 */
export interface ApiActionSpec { readonly name: string; readonly doc: string }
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
export type CommandNamesOf<L extends readonly { readonly name: string }[]> = L[number]["name"];
type ModuleCommandNames<M> = M extends ApiModule<infer N> ? N : never;
/** 总接线的静态检查（user 2026-12-12：「也希望加上静态检查」）：名单里各模块的命令名并起来 = keyof ApiCommandMap，一字不差 = true；
 *  差了 = 一个写着差在哪的类型（true 赋不进去，编译不过）。用法：`const X: ModulesMatchCommandMap<typeof 名单> = true;`
 *  名单里有一个模块没带着命令名的字面量类型（标成了光的 ApiModule）= 也不过。 */
export type ModulesMatchCommandMap<L extends readonly ApiModule[]> =
  [keyof ApiCommandMap] extends [ModuleCommandNames<L[number]>] ? [ModuleCommandNames<L[number]>] extends [keyof ApiCommandMap] ? true
    : { readonly registeredButNotInApiCommandMap: Exclude<ModuleCommandNames<L[number]>, keyof ApiCommandMap> }
    : { readonly inApiCommandMapButNotRegistered: Exclude<keyof ApiCommandMap, ModuleCommandNames<L[number]>> };

export interface ApiCommandInfo { readonly name: string; readonly module: string; readonly layer: CommandLayer; readonly doc: string; readonly params: { readonly [key: string]: Param } }
export interface ApiModuleInfo { readonly prefix: string; readonly version: Version; readonly layer: CommandLayer; readonly actions: readonly ApiActionSpec[] }

export type JoinRefused = { readonly refused: "notAtHistoryTop" | "historyEmpty" };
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
  subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean; readonly rows?: boolean }): DocumentChangeSubscription;
  readonly derived: DerivedDataList;
  occurrences(root: Guid): Occurrences;
  commandNames(): readonly string[];
  beginGesture(label: string, opts: { readonly joinTopHistoryStep: true }): DocumentGesture | JoinRefused;
  beginGesture(label: string, opts?: { readonly joinTopHistoryStep?: false }): DocumentGesture;
  reopenGesture(): DocumentGesture | null;
  stepParticipant(name: string): StepParticipant | undefined;
  readonly gestureOpen: boolean;
  lastComments(): readonly CommandComment[];
  undo(): boolean; redo(): boolean; canUndo(): boolean; canRedo(): boolean;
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
/** 登记处自己记着的一步：元婴的票、marks[k] = 人叫了 k 条命令之后元婴的记号、重新打开的是历史里的哪一步（落定时照它核对原来那一步放回来了）、
 *  元婴最近一个记号之后有没有命令碰过这一步的参与者（登记了、照名字拿走了）。 */
interface OpenStep { readonly g: DocumentGesture; readonly marks: number[]; readonly reopened: number | null; participantsTouched: boolean }

const NAME_RE = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/;   // 2026-12-11 改名施工：命令名一律 snake_case（用语规范 E38）
const PREFIX_RE = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/;
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const NONE: readonly CommandComment[] = Object.freeze([]);
const isPlain = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

interface Entry { readonly info: ApiCommandInfo; mismatch(args: unknown): string | null; readonly run: ApiCommandSpec["run"] | undefined }

export class APIRegistry {
  /** API 总的号：只管骨架（怎么叫、名字的规矩、有哪几个模块）。 */
  readonly version: Version = API_VERSION;
  readonly #doc: ApiDocument;
  readonly #derivedData: DerivedDataSource;
  readonly #entries = new Map<string, Entry>();
  readonly #modules: ApiModuleInfo[] = [];
  readonly #geometry = new Map<string, GeometryCommands["commands"]>();
  readonly #facesArrived: { readonly module: string; readonly name: FacesArrivedCommandName }[] = [];
  readonly #facesChanged: { readonly module: string; readonly name: FacesChangedCommandName }[] = [];
  #last: readonly CommandComment[] = NONE;

  /** 模块的前缀重了、名字不合规矩、命令不在它的模块里、重名、说明空、参数的 schema写错 = 抛。
   *  文件模型 API 的模块：每条命令的程序必须已经在文档的登记里，不带 run；系统层的模块：每条带 run，名字不许和文档的登记重。
   *  文档的登记里有一条命令没有任何模块登记它 = 抛（每条叫得到的命令都有说明和参数的 schema）。 */
  constructor(document: ApiDocument, modules: readonly ApiModule[]) {
    this.#doc = document;
    this.#derivedData = Object.freeze({ reader: document.reader, subscribeChanges: (want: { readonly json?: boolean; readonly tables?: boolean; readonly rows?: boolean }) => document.subscribeChanges(want), derived: document.derived, occurrences: (root: Guid) => document.occurrences(root) });
    const inDocument = new Set(document.commandNames());
    for (const m of modules) {
      if (!isPlain(m) || typeof m.prefix !== "string" || !PREFIX_RE.test(m.prefix)) throw new Error(`APIRegistry: a module is { prefix, version, layer, commands } (prefix ${JSON.stringify((m as ApiModule)?.prefix)})`);
      if (this.#modules.some((x) => x.prefix === m.prefix)) throw new Error(`APIRegistry: two modules with the prefix ${m.prefix}`);
      if (m.layer !== "document-model" && m.layer !== "system") throw new Error(`APIRegistry: module ${m.prefix}: layer is "document-model" or "system"`);
      const actions = Object.freeze((m.actions ?? []).map((a) => {
        if (!NAME_RE.test(a.name) || a.name.slice(0, a.name.lastIndexOf(".")) !== m.prefix) throw new Error(`APIRegistry: action ${JSON.stringify(a.name)} is not "${m.prefix}.<action>"`);
        if (typeof a.doc !== "string" || !a.doc.trim()) throw new Error(`APIRegistry: action ${a.name}: doc is a non-empty sentence`);
        return Object.freeze({ name: a.name, doc: a.doc });
      }));
      this.#modules.push(Object.freeze({ prefix: m.prefix, version: m.version, layer: m.layer, actions }));
      for (const c of m.commands) {
        const name = c?.name;
        if (typeof name !== "string" || !NAME_RE.test(name)) throw new Error(`APIRegistry: name ${JSON.stringify(name)} is not "<module>.<action>" (two or more dot-separated parts, each starting with a letter; the module is everything before the last dot)`);
        if (name.slice(0, name.lastIndexOf(".")) !== m.prefix) throw new Error(`APIRegistry: ${name} is not in its module ${m.prefix}`);
        if (this.#entries.has(name)) throw new Error(`APIRegistry: ${name} is already registered`);
        if (typeof c.doc !== "string" || !c.doc.trim()) throw new Error(`APIRegistry: ${name}: doc is a non-empty sentence`);
        if (m.layer === "system") {
          if (typeof c.run !== "function") throw new Error(`APIRegistry: ${name}: a system-layer command has a run`);
          if (inDocument.has(name)) throw new Error(`APIRegistry: ${name} is already a command of the document`);
        } else {
          if (c.run !== undefined) throw new Error(`APIRegistry: ${name}: its program is in the document's registry, so it has no run here`);
          if (!inDocument.has(name)) throw new Error(`APIRegistry: ${name} is not a command of the document`);
        }
        const { params, mismatch } = compileParams(c.params, `APIRegistry: ${name}: params`);
        this.#entries.set(name, { info: Object.freeze({ name, module: m.prefix, layer: m.layer, doc: c.doc, params }), mismatch, run: c.run?.bind(c) });
      }
      for (const g of m.geometry ?? []) {
        if (!isPlain(g) || typeof g.geometryType !== "string" || !g.geometryType || !isPlain(g.commands)) throw new Error(`APIRegistry: module ${m.prefix}: a geometry declaration is { geometryType: non-empty string, commands }`);
        if (this.#geometry.has(g.geometryType)) throw new Error(`APIRegistry: two modules declare the geometry type ${g.geometryType}`);
        for (const [what, name] of Object.entries(g.commands)) {
          if (!(GEOMETRY_INSTRUCTIONS as readonly string[]).includes(what)) throw new Error(`APIRegistry: module ${m.prefix}: geometry ${g.geometryType}: ${what} is not one of ${GEOMETRY_INSTRUCTIONS.join(", ")}`);
          if (typeof name !== "string" || this.#entries.get(name)?.info.module !== m.prefix) throw new Error(`APIRegistry: module ${m.prefix}: geometry ${g.geometryType}: ${what} names ${JSON.stringify(name)}, which is not a command of this module`);
        }
        this.#geometry.set(g.geometryType, Object.freeze({ ...g.commands }));
      }
      if (m.facesArrived !== undefined) {
        if (typeof m.facesArrived !== "string" || this.#entries.get(m.facesArrived)?.info.module !== m.prefix) throw new Error(`APIRegistry: module ${m.prefix}: facesArrived names ${JSON.stringify(m.facesArrived)}, which is not a command of this module`);
        this.#facesArrived.push(Object.freeze({ module: m.prefix, name: m.facesArrived as string as FacesArrivedCommandName }));
      }
      if (m.facesChanged !== undefined) {
        if (typeof m.facesChanged !== "string" || this.#entries.get(m.facesChanged)?.info.module !== m.prefix) throw new Error(`APIRegistry: module ${m.prefix}: facesChanged names ${JSON.stringify(m.facesChanged)}, which is not a command of this module`);
        this.#facesChanged.push(Object.freeze({ module: m.prefix, name: m.facesChanged as string as FacesChangedCommandName }));
      }
    }
    const missing = [...inDocument].filter((n) => !this.#entries.has(n));
    if (missing.length) throw new Error(`APIRegistry: the document has commands no module registers: ${missing.join(", ")}`);
  }

  // ---- 登记了什么 ----
  /** 全部模块，照前缀排。 */
  modules(): readonly ApiModuleInfo[] { return Object.freeze([...this.#modules].sort((a, b) => byStr(a.prefix, b.prefix))); }
  /** 全部命令，照名字排。 */
  commands(): readonly ApiCommandInfo[] { return Object.freeze([...this.#entries.keys()].sort(byStr).map((n) => this.#entries.get(n)!.info)); }
  get(name: string): ApiCommandInfo | undefined { return this.#entries.get(name)?.info; }
  /** 这种几何类型的这件事叫哪条命令；没有哪一家声明 = undefined。 */
  geometryCommand<W extends GeometryInstruction>(geometryType: string, what: W): GeometryCommandName<W> | undefined {
    // 名字从这里出去时带上「是哪件事」。登记时核对过它是声明的那一家的命令，声明处编译器核对过它收得下这件事定死的参数（GeometryCommandFor）。
    return this.#geometry.get(geometryType)?.[what] as string | undefined as GeometryCommandName<W> | undefined;
  }

  /** 声明了「face 到了另一个定义之后叫我」的每一家，照模块登记的先后。 */
  facesArrivedCommands(): readonly { readonly module: string; readonly name: FacesArrivedCommandName }[] { return Object.freeze([...this.#facesArrived]); }
  /** 声明了「一个定义里的 face 换了之后叫我」的每一家，照模块登记的先后。 */
  facesChangedCommands(): readonly { readonly module: string; readonly name: FacesChangedCommandName }[] { return Object.freeze([...this.#facesChanged]); }

  // ---- 叫一条命令（里面用的）----
  /** 查参数的 schema（不对 = 说一句 badArgs、不跑）→ 交给该跑它的那一家。说的话都收进 said。没做的那一句都带着 outcome: "canceled"。 */
  #call(s: OpenStep, name: string, args: Arg | undefined, said: CommandComment[]): CallResult {
    const e = this.#entries.get(name);
    if (!e) throw new Error(`APIRegistry: no command named ${String(name)}`);
    const a = args === undefined ? {} : args;
    const m = e.mismatch(a);
    if (m) { const c = canceled({ code: "badArgs", why: `${name}: ${m}` }); said.push(c); return { done: false, said: c }; }
    this.#markAfterParticipants(s);   // 叫的人碰过参与者：先立一个记号，这一条没做成时退回的是这一刻
    if (!e.run) {
      const out = s.g.appendCommand(name, a), cs = this.#doc.lastComments();
      said.push(...cs);
      const no = cs.find(isCanceledComment);   // 元婴的登记那一层：一格没写、说了做不了
      return no ? { done: false, said: no } : { done: true, out };
    }
    const mark = s.g.insertMark(), saidBefore = said.length;
    // 命令跑的时候才插得进这一步：跑完之后，留下来的 ctx 的 call、participants 再用 = 抛（第 6 刀；不然留着 ctx 的人不用票也能往开着的一步里加命令）
    let running = true;
    const during = (what: string): void => { if (!running) throw new Error(`${name}: ${what} after the command returned`); };
    const participants = Object.freeze({
      register: (p: StepParticipant): void => { during("ctx.participants.register"); s.g.registerParticipant(p); s.participantsTouched = true; },
      get: (n: string): StepParticipant | undefined => { during("ctx.participants.get"); const p = this.#doc.stepParticipant(n); if (p) s.participantsTouched = true; return p; },
    });
    const call = (n: string | ApiCall, x?: unknown): CallResult => { during("ctx.call"); return typeof n === "string" ? this.#call(s, n, x as Arg | undefined, said) : this.#call(s, n.name, n.args, said); };
    const openCommand = <T>(assets: readonly Guid[], program: (tables: OpenTables) => T): T => {
      during("ctx.openCommand");
      this.#markAfterParticipants(s);   // 同 call：碰过参与者先立一个记号
      return s.g.runOpen(assets, program);
    };
    const ctx: CommandContext = { reader: this.#doc.reader, dependency: this.#doc.dependency, parts: this.#doc.parts, derivedData: this.#derivedData, participants, openCommand, call, geometryCommand: (t, w) => this.geometryCommand(t, w), facesArrivedCommands: () => this.facesArrivedCommands(), facesChangedCommands: () => this.facesChangedCommands() };
    const comment = (c: CommandComment): void => {
      if (!isPlain(c) || typeof c.code !== "string" || !c.code) throw new Error(`${name}: a comment is { code: non-empty string, … }`);
      said.push(Object.freeze({ ...c }));
    };
    try { return { done: true, out: e.run(ctx, a as Args, comment) }; }
    catch (x) {
      if (!(x instanceof CommandCanceled) || !s.g.open) throw x;
      // 它自己说做不了：这一条退掉（连同它叫的那几条和它们说的话），说它带的那一句
      s.g.rollbackToMark(mark);
      s.participantsTouched = false;
      said.length = saidBefore;
      const c = canceled(x.comment);
      said.push(c);
      return { done: false, said: c };
    } finally { running = false; }
  }

  /** 最近一个记号之后有命令碰过参与者 = 在元婴里立一个记号（参与者这时记下自己的样子）。 */
  #markAfterParticipants(s: OpenStep): void {
    if (!s.participantsTouched) return;
    s.participantsTouched = false;
    if (s.g.open) s.g.mark();
  }

  // ---- 手势：名字和文档的口一样；开着的一步只经票动（ApiGesture） ----
  get gestureOpen(): boolean { return this.#doc.gestureOpen; }
  /** 最近一次叫命令时说了什么（连同里面叫的那几条说的）：appendCommand = 那一条说的；runGesture / adjustLastGesture = 那一串每一条说的、照先后接起来（2026-12-07 改：以前只算最后一条，一步交好几条时前面说的丢了——合并进这个的自动焊接马后炮读不到并掉了几个点）。抛了 = 空。 */
  lastComments(): readonly CommandComment[] { return this.#last; }
  /** 开一步，交回票。joinTopHistoryStep 被拒 = 交回 { refused }，没开。 */
  beginGesture(label: string, opts: { readonly joinTopHistoryStep: true }): ApiGesture | JoinRefused;
  beginGesture(label: string, opts?: { readonly joinTopHistoryStep?: false }): ApiGesture;
  beginGesture(label: string, opts?: { readonly joinTopHistoryStep?: boolean }): ApiGesture | JoinRefused {
    const g = opts?.joinTopHistoryStep === true ? this.#doc.beginGesture(label, { joinTopHistoryStep: true }) : this.#doc.beginGesture(label);
    return "refused" in g ? g : this.#ticket(g, null);
  }
  /** 把历史最上面那一步重新变成开着的手势（user 2026-12-07 批开给用户态：工具的底座「给上一步打数」用，UX 表第 103 件）。名字和文档的口一样。
   *  打开了 = 交回票：样子 = 这一步做之前，insertMark() = 0（手势工单，2026-12-15：元婴不留命令、不重跑；要落定时的样子 = 叫的人照自己留着的重跑一遍），之后照常用。
   *  票的 cancel = 原来那一步原样回来（号不变）；commit 交 "committed" = 新的一步顶替原来那一步（历史里不多一步），
   *  交 "nothing" = 一条都没跑或者什么都没变，原来那一步原样留在最上面。有手势开着、没有历史、最上面那一步打不开 = null，什么都没变。 */
  reopenGesture(): ApiGesture | null {
    if (this.#doc.gestureOpen) return null;
    const top = this.#doc.topHistoryStep(), g = top === null ? null : this.#doc.reopenGesture();
    if (!g) return null;
    this.#last = NONE;
    return this.#ticket(g, top);
  }
  #ticket(g: DocumentGesture, reopened: number | null): ApiGesture {
    const s: OpenStep = { g, marks: [g.insertMark()], reopened, participantsTouched: false };
    const live = (what: string): void => { if (!g.open) throw new Error(`${what}: this gesture is closed`); };
    return Object.freeze({
      get open() { return g.open; },
      appendCommand: <N extends keyof ApiCommandMap>(name: N, args: ApiCommandMap[N]) => { live("appendCommand"); return this.#append(s, name, args); },
      appendCall: (call: ApiCall) => { live("appendCall"); return this.#append(s, call.name, call.args); },
      insertMark: () => { live("insertMark"); return s.marks.length - 1; },
      rollbackToMark: (mark: number) => {
        live("rollbackToMark");
        const n = s.marks.length - 1;
        if (!Number.isInteger(mark) || mark < 0 || mark > n) throw new Error(`rollbackToMark: there is no mark ${String(mark)} (the gesture has ${n} commands)`);
        g.rollbackToMark(s.marks[mark]);
        s.participantsTouched = false;
        s.marks.length = mark + 1;
      },
      publishFrame: () => { live("publishFrame"); g.publishFrame(); },
      commit: () => {
        live("commit");
        s.participantsTouched = false;
        const r = g.commit();   // 落定的门不让 = 抛、票照旧能用；别的抛（落定没成、有参与者没收尾）= 这一步关了
        // 重新打开的那一步，落定出来没换成新的一步（一条都没跑、跑了什么都没变）：元婴的手势自己把原来那一步重做回来。
        if (reopened !== null && r !== "committed" && this.#doc.topHistoryStep() !== reopened) throw new Error(`commit: the reopened step ${String(reopened)} did not come back`);
        return r;
      },
      cancel: () => { live("cancel"); g.cancel(); },
    });
  }
  #append(s: OpenStep, name: string, args: Arg | undefined): unknown {
    const before = s.g.insertMark(), said: CommandComment[] = [];
    let out: unknown;
    try { const r = this.#call(s, name, args, said); out = r.done ? r.out : undefined; }
    catch (e) {
      this.#last = NONE;
      const touched = s.participantsTouched; s.participantsTouched = false;
      if (s.g.open && (touched || s.g.insertMark() !== before)) s.g.rollbackToMark(before);
      throw e;
    }
    this.#markAfterParticipants(s);
    s.marks.push(s.g.insertMark());
    this.#last = Object.freeze(said);
    return out;
  }
  /** 开一步、照先后跑、落定；中途抛了 = 取消这一步，原样往外抛。joinTopHistoryStep 被拒 = 交回 { refused }，一条都没跑。 */
  runGesture(commands: readonly ApiCall[], opts: { readonly label?: string; readonly joinTopHistoryStep: true }): unknown[] | JoinRefused;
  runGesture(commands: readonly ApiCall[], opts?: { readonly label?: string; readonly joinTopHistoryStep?: false }): unknown[];
  runGesture(commands: readonly ApiCall[], opts?: { readonly label?: string; readonly joinTopHistoryStep?: boolean }): unknown[] | JoinRefused {
    if (this.#doc.gestureOpen) throw new Error("runGesture: a gesture is still open");
    this.#checkCalls("runGesture", commands);
    const label = opts?.label ?? commands[0].name;
    const step = opts?.joinTopHistoryStep === true ? this.beginGesture(label, { joinTopHistoryStep: true }) : this.beginGesture(label);
    if ("refused" in step) return step;
    try {
      const said: CommandComment[] = [];
      const outs = commands.map((c) => { const o = step.appendCall(c); said.push(...this.#last); return o; });
      step.commit();
      this.#last = Object.freeze(said);   // 这一串说的话（2026-12-07：一步交好几条时，前面那条说的不丢）
      return outs;
    } catch (e) {
      if (step.open) step.cancel();
      throw e;
    }
  }
  /** 把最上面那一步换成这一串命令重做（马后炮用）。用文档现成的口拼：重新打开最上面那一步（样子 = 它做之前）→ 照新的一串跑 → 落定。
   *  step 不是最上面那一步、有一步开着、最上面那一步打不开 = 抛。
   *  跑出来什么都没变 = 原来那一步原样留着，交回 null；
   *  成了 = 新的那一步顶替原来那一步（历史里不多一步），交回新的号。中间抛了 = 回到原来那一步还在最上面的样子，原样往外抛。 */
  adjustLastGesture(step: number, commands: readonly ApiCall[]): number | null {
    if (this.#doc.gestureOpen) throw new Error("adjustLastGesture: a gesture is still open");
    this.#checkCalls("adjustLastGesture", commands);
    const top = this.#doc.topHistoryStep();
    if (top === null || step !== top) throw new Error(`adjustLastGesture: step ${String(step)} is not the top of the history (the top is ${String(top)})`);
    const g = this.reopenGesture();
    if (!g) throw new Error("adjustLastGesture: the top step is not a gesture of commands that can be reopened");
    let r: "committed" | "nothing";
    try {
      const said: CommandComment[] = [];
      for (const c of commands) { g.appendCall(c); said.push(...this.#last); }
      r = g.commit();   // 什么都没变 = 原来那一步重做回来了（票的 commit 自己核对）
      this.#last = Object.freeze(said);   // 同 runGesture：这一串说的话
    } catch (e) {
      this.#last = NONE;
      if (g.open) g.cancel();   // 取消 = 原来那一步原样回来
      throw e;
    }
    if (r === "committed") return this.#doc.topHistoryStep();
    return null;
  }
  #checkCalls(who: string, commands: readonly ApiCall[]): void {
    if (!Array.isArray(commands) || !commands.length) throw new Error(`${who}: commands is a non-empty list`);
    for (const c of commands as readonly unknown[]) if (!isPlain(c) || typeof c.name !== "string" || !c.name) throw new Error(`${who}: a command is { name, args? }`);
  }

  // ---- 历史（转手文档的）----
  undo(): boolean { return this.#doc.undo(); }
  redo(): boolean { return this.#doc.redo(); }
  canUndo(): boolean { return this.#doc.canUndo(); }
  canRedo(): boolean { return this.#doc.canRedo(); }
  topHistoryStep(): number | null { return this.#doc.topHistoryStep(); }
}
