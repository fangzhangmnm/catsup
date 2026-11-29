// src/document-model/document/index.ts —— document：新的线里唯一把「工件、规矩、命令、算出来的表」拼到一起的地方（大刀第二十一刀第 2、3 节；
//   施工单 ai-docs/20261121-big-knife-workorder.md「第二十一刀」；设计 ai-docs/20261124-document-and-yuanying-design.md 第二节）。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 2 段）。
// 它自己不存任何东西、不做任何判断，只装配和转手。装配的先后只写在 assemble / finish 这两处：
//   1. 照登记单的先后叫 commands → 登记册；2. 照先后叫 rules，交一个取表的函数（这时表还没有，规矩只许存着它）；
//   3. 经文件库造工件（create，或者 inspect 再 open），命令表、规矩一起递进去（文件库自己那一条规矩照旧排在前面）；
//   4. 照先后叫 derived，交给它工件的那几样（DerivedSource）；5. 订上「历史作废」（第 4 节）：名单上每张表从头重算（DerivedDataSubscribers.rebuildAll）
//   → 规矩从头查 → 叫 onBroken 的人（一个抛了不拖累别的；都叫完、有抛的 = 抛 AggregateError，核心照它的规矩记成作废时听的人抛的）。
//   规矩从头查本身抛了 = onBroken 照样叫，problems 是 null、错放在 problemsError；这个错也进最后抛的 AggregateError（没人听 onBroken 也看得见）。
//   edited 2026-11-25 by Claude Opus 5.5（第 3 段；第 4 段照统筹 11-25 改：原来查抛了就一个都叫不到，坏了反而没声音）
// 规矩问表（第二十二刀第 2 节）：表都建好之后查每条规矩的 asks，每个名字必须在名单上；不在 = 抛（错里写清哪条规矩、哪张表）。
//   edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 2 段）；上岸表第 93 件（2026-11-29 Claude Fable 5.2）：承重一栏拿掉，只查名字在名单上。
//   行号反查、编辑态的列不上名单（它们不是 DerivedData），由这里另外拿着（工件的 _heldByDocument）：历史作废时叫它们的 rebuild；devChecks 开着时每次发布之后和名单一起比。
// 公共的对拍（第二十二刀第 3 节）：checkRules() = 规矩从头查；derived.photos() 转手名单的 photos()。devChecks 开着：每次发布之后（落定、取消、撤销、重做、
//   发布一帧）把照片比一遍，有哪张表两张不一样、或者拍的时候抛了 = 抛（工件照它的规矩报成听的人的错）。edited 2026-11-25（第 3 段）
// 用语（user 定的）：手势里面是一条一条命令。命令只在手势里跑，没有手势外面的命令。历史里的一条，是一个落定了的手势。
// 手势的八个口照「一张命令清单」说，建在 src/document-model/undo 现成的手势上（不改 src/document-model/undo）：
//   加一条 = 现成的 run 再 mark，所以第 k 个记号 = 跑完第 k 条之后，记号的个数永远等于清单的条数；
//   换最后一条 = 回到倒数第二个记号、跑新的、立记号，跑不成就把原来那一条重跑回来；退到 m = 回到第 m 个记号。
//   不变量：任何时候，文档的样子 = 手势开头的样子，照先后跑过 gestureCommands 里的每一条。
// src/document-model/undo 手势上现成的 preview、do、reopen 原样留着，这里不用。
import type { AssetChanges, DocumentChangeSubscription, AssetReader, AssetWorkpiece, AssetWorkpieceOptions, AssetWriter, Guid, Rule, RuleProblem, DerivedEditTimeSpec, Sources } from "../asset-workpiece/index.ts";
import { CommandMisuseError, sameJson, type Arg, type Call, type CommandComment, type Gesture, type Json } from "../undo/index.ts";
import { CommandRegistry, type CommandInfo } from "../command-registry/index.ts";
import { create, inspect, type CatsupFile, type FileOptions, type FileSource, type Problem } from "../catsup-file/index.ts";
import type { DependencyGraph, DepReads } from "../dependency/index.ts";
import type { InstancedObjects, InstanceTables, PartGraph, PartReads } from "../expansion/index.ts";
import type { DerivedDataPhoto, DerivedDataSubscribers } from "../../derived-data/subscribers.ts";
import type { DerivedData } from "../../derived-data/base.ts";

/** 一张登记单：一层或者一个部门交的。三样都可以没有。 */
export interface Registration {
  readonly name: string;
  /** 往登记册里登记命令。 */
  commands?(reg: CommandRegistry<AssetWriter>): void;
  /** 交规矩。derived() 在文档建好之后才叫得到东西：规矩只许把它存着，到 check 里面再叫。 */
  rules?(derived: () => DocumentDerived): readonly Rule[];
  /** 建自己的表（建的时候表自己登记进工件的名单），交回要挂到 document 上的读法：一个名字一样，document.derived.get(名字) 拿得到。
   *  dependency / parts / instances 三个名字另有带类型的读法（document.dependency 等）。两张注册单交了同一个名字 = 抛。
   *  大刀第四十七刀（edited 2026-11-26 by Claude Opus 5.5，统筹定）：以前只许交那三个名字；别的也在这里登，和命令在同一张注册单里。
   *  上岸表第 78 件（edited 2026-11-29 by Claude Fable 5.2；user 11-29 同意拿掉）：「每样东西照戳留一份」的口 src.addPerAsset 没了——肉身的派生数据继承 src/derived-data/base.ts，自己订阅变动、自己登名单。 */
  derived?(src: DerivedSource): { readonly [name: string]: unknown };
  /** 第 62 刀（2026-11-27 Claude Opus 5.5；名字暂定）：按类型，这张注册单的derivedEditTime 列（见 AssetWorkpiece 的 DerivedEditTimeSpec），原样转给工件。两张注册单登了同一种类型 = 抛。 */
  readonly derivedEditTime?: Readonly<Record<string, DerivedEditTimeSpec>>;
  /** 按类型，这张注册单的内置列（见 AssetWorkpiece 的 builtinColumns；2026-11-28 Claude Fable 5.2），原样转给工件。两张注册单登了同一种类型 = 抛。 */
  readonly builtinColumns?: Readonly<Record<string, readonly string[]>>;
}
/** 表建在什么上面：读的面、开账、听发布、名单。就是部件图、依赖图收的那个 src。 */
export interface DerivedSource { readonly reader: AssetReader; subscribeChanges(want: Parameters<AssetWorkpiece["subscribeChanges"]>[0]): DocumentChangeSubscription; onChanges(fn: (c: AssetChanges) => void): () => void; readonly derived: DerivedDataSubscribers; }
/** 自带的三张登记单交出来的读法。 */
export interface DocumentDerived { readonly dependency: DependencyGraph; readonly parts: PartGraph; readonly instances: InstanceTables }

const DERIVED_SLOTS = ["dependency", "parts", "instances"] as const;

export interface DocumentOptions {
  readonly sources: Sources;
  readonly registrations: readonly Registration[];
  readonly quotaBytes?: number; readonly devChecks?: boolean;
  readonly unstamped?: AssetWorkpieceOptions["unstamped"];
  readonly blobs?: FileOptions["blobs"];
}
export interface DocumentDoor { readonly blocking: readonly Problem[]; readonly droppable: readonly Problem[]; open(drop?: readonly string[]): Document }

/** 整条历史作废了（第 4 节）：谁、为什么；derived = 名单的 rebuildAll() 交回的那一份（error = null 是重算成了）；规矩从头查出来的。 */
export interface Broken {
  readonly who: string; readonly why: string;
  readonly derived: readonly { readonly name: string; readonly error: unknown | null }[];
  /** 规矩从头查出来的；查的时候抛了 = null（错在 problemsError），不拿空的冒充「没有问题」。 */
  readonly problems: readonly RuleProblem[] | null;
  /** 规矩从头查时抛的错；查成了 = null。 */
  readonly problemsError: unknown | null;
}

/** 撤销历史里一步的身份（第五十刀，user 1.774 定名，暂定）：一个数，每落定一步给一个新的；只在内存里有意义，不进文件。同一步撤销再重做回来，还是原来的号。 */
export type HistoryStepId = number;

/** 接在最上面那一条后面被拒的两种（第五十九刀转手 src/document-model/undo 现成的；名字暂定）：站在历史中间 / 历史空着。 */
export type JoinRefused = { readonly refused: "notAtHistoryTop" | "historyEmpty" };
export interface Document {
  // ---- 手势（名字 user 定的）----
  /** joinTopHistoryStep: true（第五十九刀，转手 src/document-model/undo 的同名选项，名字暂定）= 这一笔落定时接在历史最上面那一条后面（topHistoryStep 不变，撤销一次连它一起退）；
   *  站在历史中间 / 历史空着 = 交回 { refused }，不开、什么都没跑、不抛。接着的那一笔不许改内容（改了 = 落定时抛、退回去）。 */
  beginGesture(label: string, opts: { readonly joinTopHistoryStep: true }): void | JoinRefused;
  beginGesture(label: string, opts?: { readonly joinTopHistoryStep?: false }): void;
  appendCommand(name: string, args?: Arg): unknown;
  modifyPreviousCommand(name: string, args?: Arg): unknown;
  insertMark(): number;
  rollbackToMark(mark: number): void;
  publishFrame(): void;
  commitGesture(): "committed" | "nothing";
  cancelGesture(): void;
  /** joinTopHistoryStep 同 beginGesture：被拒 = 交回 { refused }，一条命令都没跑。 */
  runGesture(commands: readonly Call[], opts: { readonly label?: string; readonly joinTopHistoryStep: true }): unknown[] | JoinRefused;
  runGesture(commands: readonly Call[], opts?: { readonly label?: string; readonly joinTopHistoryStep?: false }): unknown[];
  readonly gestureOpen: boolean;
  /** 开着的手势里现在的那张命令清单（没有手势开着 = null）。 */
  readonly gestureCommands: readonly Call[] | null;
  /** 最近一次叫命令（appendCommand / modifyPreviousCommand / runGesture 里的每一条，谁最后跑算谁）时它说了什么（第四十九刀）：冻住的，没说 = 空。
   *  下一次叫命令就换掉；那一次叫抛了 = 空；退回、重跑不碰它；不进历史、不进文件、不留清单。 */
  lastComments(): readonly CommandComment[];
  /** 把历史最上面那一条重新打开成手势（转手 src/document-model/undo 现成的 reopen；名字 user 定的，第二十四刀第 0 节）：撤掉它、照记下来的命令重跑一遍、每条后面一个记号。
   *  打开了 = true：gestureOpen 是 true，gestureCommands 就是那几条，之后照平常用（改上一条、回到记号、落定、取消）。
   *  打不开 = false，什么都没动（没有历史、最上面那一条不是命令的手势、有手势开着、被门拒了）。src/document-model/undo 抛的原样抛。
   *  取消 = 原来那一条回来（src/document-model/undo 现成的）。 */
  reopenGesture(): boolean;
  // ---- 编辑态（第 66 刀；工件那三个口转出来，说明在 AssetWorkpiece.enterEditTime） ----
  enterEditTime(guid: Guid): string | null;
  leaveEditTime(guid: Guid): void;
  editTimeThings(): Guid[];
  // ---- 历史 ----
  undo(): boolean; redo(): boolean; canUndo(): boolean; canRedo(): boolean;
  /** 撤销历史最上面是哪一步；没有 = null（第五十刀）。落定之后要这一步的身份就问它（commitGesture 的返回不改）。 */
  topHistoryStep(): HistoryStepId | null;
  /** 清空撤销、重做两头（第五十一刀；开机建好场景之后叫一次）。数据不动、不发布、不算作废（不叫 onBroken）。
   *  有手势开着 = 抛。之后 canUndo / canRedo = false、topHistoryStep = null；清空前的号不会再出现。 */
  clearHistory(): void;
  /** 把最上面那一步换成这一串命令重做（第五十刀；落定后改参数的小窗用）。
   *  step 不是最上面那一步 = 抛；有手势开着 = 抛；最上面那一步不是命令的手势（打不开）= 抛。
   *  新的一串和那一步记下的一字不差 = 什么都不做，交回原来的 step。
   *  新的一串跑出来什么都没变 = 原来那一步原样留着，交回 null。
   *  成了 = 新的那一步顶替原来那一步（历史里不多出一步），交回新的号；落定时发布一次。
   *  中间抛了 = 回到原来那一步还在最上面的样子，原样往外抛。lastComments() = 新的那一串里最后跑的那条说的。 */
  adjustLastGesture(step: HistoryStepId, commands: readonly Call[]): HistoryStepId | null;
  // ---- 修改门 ----
  setWriteLock(fn: ((what: string) => string | null) | null): void;
  /** 锁着没有（第六十刀，名字暂定，edited 2026-11-27 by Claude Opus 5.5）：setWriteLock 交了门 = true，交 null = false。
   *  只是问；拦照旧是写入的门、落定的门、撤销重做的门各自拦，不靠问的人。 */
  readonly writeLocked: boolean;
  // ---- 读（这一刀原样交现成的面，不改名）----
  readonly reader: AssetReader;
  readonly dependency: DepReads;
  readonly parts: PartReads;
  readonly file: Omit<CatsupFile, "workpiece">;
  /** 派生数据的名单（转手 DerivedDataSubscribers），加上 document 另外拿着的那几行（编辑态的列、行号反查：不是 DerivedData，不上名单；上岸表第 93 件）。
   *  list / photos 两样都交、照名字排；photos = 每一行拍两张（第二十二刀第 3 节）。
   *  add（大刀第四十三刀）：肉身自己的派生数据建的时候登记进同一张名单（只收 DerivedData），devChecks 开着时每次发布照样比。 */
  readonly derived: {
    list(): readonly { readonly name: string; readonly fault: { readonly error: unknown } | null }[];
    photos(): readonly DerivedDataPhoto[];
    /** 登记一样派生数据（它建的时候自己叫）。名字重了 = 抛。交回拿掉这一行的函数。 */
    add(derived: DerivedData<any, any>): () => void;   // eslint-disable-line @typescript-eslint/no-explicit-any
    /** 照名字拿注册单的 derived 钩子交回的那一样（大刀第四十七刀）。没有这个名字 = 抛。类型归用的人那一头。 */
    get(name: string): unknown;
  };
  /** 规矩从头查一遍（第二十二刀第 3 节）。 */
  checkRules(): readonly RuleProblem[];
  commands(): readonly CommandInfo[];
  // ---- 听 ----
  onChanges(fn: (c: AssetChanges) => void): () => void;
  /** 开一本「哪些东西的哪里被写过」的账（工件的 subscribeChanges，want 原样往下传；第二十三刀第 2 节）。 */
  subscribeChanges(want: Parameters<AssetWorkpiece["subscribeChanges"]>[0]): DocumentChangeSubscription;
  onBroken(fn: (e: Broken) => void): () => void;
  /** 这个根的实例化物体的表（第五十二刀；一个根一张，第一次问才建，名单上一行 Instances、照片里一个根一格；根不在工件里了，下一次问别的根时放掉）。没有登记单交 instances = 抛。 */
  instances(root: Guid): InstancedObjects;
}

const isPlain = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** 装配的第 1、2 步，和递给文件库的那一份。表在 finish 里建。 */
interface Assembly {
  readonly regs: readonly Registration[];
  readonly reg: CommandRegistry<AssetWriter>;
  readonly fileOpts: FileOptions;
  /** 第 4 步建好的读法（建好之前是空的）。 */
  readonly built: { dependency?: DependencyGraph; parts?: PartGraph; instances?: InstanceTables };
  /** 第 4 步各张注册单的 derived 钩子交回的，照名字（含上面三个）。 */
  readonly named: Map<string, unknown>;
  ready: boolean;
}

function assemble(opts: DocumentOptions, who: string): Assembly {
  if (!isPlain(opts)) throw new Error(`${who}: opts is { sources, registrations, quotaBytes?, devChecks?, unstamped?, blobs? }`);
  const regs = opts.registrations;
  if (!Array.isArray(regs)) throw new Error(`${who}: registrations is a list`);
  const names = new Set<string>();
  for (const r of regs as readonly unknown[]) {
    if (!isPlain(r) || typeof r.name !== "string" || !r.name) throw new Error(`${who}: a registration is { name: non-empty string, commands?, rules?, derived? }`);
    for (const k of ["commands", "rules", "derived"] as const) if (r[k] !== undefined && typeof r[k] !== "function") throw new Error(`${who}: registration ${r.name}: ${k} is a function`);
    if (names.has(r.name)) throw new Error(`${who}: two registrations named ${r.name}`);
    if (r.derivedEditTime !== undefined && !isPlain(r.derivedEditTime)) throw new Error(`${who}: registration ${r.name}: derivedEditTime is a plain object of type → { columns, build, photo }`);
    if (r.builtinColumns !== undefined && !isPlain(r.builtinColumns)) throw new Error(`${who}: registration ${r.name}: builtinColumns is a plain object of type → list of "<domain>.<column>"`);
    names.add(r.name);
  }
  const a: Assembly = { regs: Object.freeze(regs.slice()), reg: new CommandRegistry<AssetWriter>(), fileOpts: null as unknown as FileOptions, built: {}, named: new Map(), ready: false };
  // 1. 命令
  for (const r of a.regs) r.commands?.(a.reg);
  // 2. 规矩：交一个取表的函数，表建好之前叫它 = 抛
  const derived = (): DocumentDerived => {
    if (!a.ready) throw new Error("document: the derived data is not built yet (a rule asked for it outside check)");
    return a.built as DocumentDerived;
  };
  const rules: Rule[] = [];
  for (const r of a.regs) {
    if (!r.rules) continue;
    const rs = r.rules(derived);
    if (!Array.isArray(rs)) throw new Error(`${who}: registration ${r.name}: rules() returns a list of rules`);
    rules.push(...rs);
  }
  const fo: { -readonly [K in keyof FileOptions]: FileOptions[K] } = { sources: opts.sources, commands: a.reg.table, rules };
  if (opts.quotaBytes !== undefined) fo.quotaBytes = opts.quotaBytes;
  if (opts.devChecks !== undefined) fo.devChecks = opts.devChecks;
  if (opts.unstamped !== undefined) fo.unstamped = opts.unstamped;
  if (opts.blobs !== undefined) fo.blobs = opts.blobs;
  const derivedEditTime: Record<string, DerivedEditTimeSpec> = {}, detBy = new Map<string, string>();
  for (const r of a.regs) for (const t of Object.keys(r.derivedEditTime ?? {})) {
    if (detBy.has(t)) throw new Error(`${who}: registrations ${detBy.get(t)} and ${r.name} both give derivedEditTime columns for type ${t}`);
    detBy.set(t, r.name); derivedEditTime[t] = r.derivedEditTime![t];
  }
  if (detBy.size) fo.derivedEditTime = derivedEditTime;
  const builtinColumns: Record<string, readonly string[]> = {}, bcBy = new Map<string, string>();
  for (const r of a.regs) for (const t of Object.keys(r.builtinColumns ?? {})) {
    if (bcBy.has(t)) throw new Error(`${who}: registrations ${bcBy.get(t)} and ${r.name} both give builtinColumns for type ${t}`);
    bcBy.set(t, r.name); builtinColumns[t] = r.builtinColumns![t];
  }
  if (bcBy.size) fo.builtinColumns = builtinColumns;
  (a as { fileOpts: FileOptions }).fileOpts = fo;
  return a;
}

/** 装配的第 4、5 步：照先后建表，交回文档。 */
function finish(a: Assembly, file: CatsupFile): Document {
  const aw = file.workpiece;
  const src: DerivedSource = Object.freeze({ reader: aw.reader, subscribeChanges: (want: Parameters<AssetWorkpiece["subscribeChanges"]>[0]) => aw.subscribeChanges(want), onChanges: (fn: (c: AssetChanges) => void) => aw.onChanges(fn), derived: aw.derived });
  for (const r of a.regs) {
    if (!r.derived) continue;
    const t = r.derived(src);
    if (!isPlain(t)) throw new Error(`document: registration ${r.name}: derived() returns { [name]: what document.derived.get(name) hands out }`);
    for (const k of Object.keys(t)) {
      const v = (t as Record<string, unknown>)[k];
      if (v === undefined) continue;
      if (a.named.has(k)) throw new Error(`document: two registrations gave ${k}`);
      a.named.set(k, v);
      if ((DERIVED_SLOTS as readonly string[]).includes(k)) (a.built as Record<string, unknown>)[k] = v;
    }
  }
  a.ready = true;
  checkAsks(a.fileOpts.rules ?? [], aw.derived);
  // 开发检查（第二十二刀第 3 节）：每次发布之后把名单、和 document 另外拿着的那几行拍一遍、比一遍。挂在「这一次发布的全部订阅叫完之后」（大刀第四十六刀开头）。
  if (a.fileOpts.devChecks === true) aw._afterChanges((c) => comparePhotos(photosOf(aw), `devChecks after ${c.why}`));
  return new Doc(aw, file, a);
}

const byName = (x: { readonly name: string }, y: { readonly name: string }) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0);
/** 名单上的每一样，加上 document 另外拿着的那几行，照名字排，每行两张照片。 */
function photosOf(aw: AssetWorkpiece): readonly DerivedDataPhoto[] {
  const out: DerivedDataPhoto[] = [...aw.derived.photos()];
  for (const h of aw._heldByDocument) {
    let snapshot: Json | undefined, scratch: Json | undefined, error: unknown | null = null;
    try { snapshot = h.snapshot(); scratch = h.scratch(); }
    catch (e) { snapshot = scratch = undefined; error = e ?? new Error(`${h.name}: taking its photos threw ${String(e)}`); }
    out.push(Object.freeze({ name: h.name, snapshot, scratch, error }));
  }
  return Object.freeze(out.sort(byName));
}
/** 每一行两张照片按结构一样（sameJson：字典不看键的先后，第二十三刀第 0 节）、拍的时候没抛；不是 = 抛，错里写清哪几行。 */
function comparePhotos(photos: readonly DerivedDataPhoto[], when: string): void {
  const bad: string[] = [];
  for (const p of photos) {
    if (p.error !== null) bad.push(`${p.name}: taking its photos threw ${String((p.error as Error)?.message ?? p.error)}`);
    else if (p.scratch === undefined || !sameJson(p.snapshot, p.scratch)) bad.push(`${p.name}: its snapshot differs from a recount from scratch`);
  }
  if (bad.length) throw new Error(`${when}: ${bad.join("; ")}`);
}

/** 规矩要说明自己问名单上的哪几样派生数据（第二十二刀第 2 节），名字必须在名单上。
 *  「只许问承重的」那一半 2026-11-29 拿掉了（上岸表第 93 件；user：「为什么非要纠结承重不承重，这个区分到底为了什么。我想拿掉。」）。 */
function checkAsks(rules: readonly Rule[], list: DerivedDataSubscribers): void {
  const names = new Set(list.list().map((x) => x.name));
  for (const r of rules) {
    if (r.asks === undefined) continue;
    if (!Array.isArray(r.asks)) throw new Error(`document: rule ${r.name}: asks is a list of derived names`);
    for (const n of r.asks as readonly unknown[]) {
      if (typeof n !== "string" || !names.has(n)) throw new Error(`document: rule ${r.name} asks the derived ${String(n)}, which is not on the list (on the list: ${[...names].join(", ") || "none"})`);
    }
  }
}

/** 新建一份空的文档。 */
export function createDocument(opts: DocumentOptions, manifest: { readonly conventions: Json; readonly writtenBy: string }): Document {
  const a = assemble(opts, "createDocument");
  return finish(a, create(a.fileOpts, manifest));
}

/** 进门检查；open 交回文档。blocking、droppable、open(drop) 的意思照文件库的 Door。 */
export async function inspectDocument(source: FileSource, opts: DocumentOptions): Promise<DocumentDoor> {
  const a = assemble(opts, "inspectDocument");
  const door = await inspect(source, a.fileOpts);
  return Object.freeze({
    blocking: door.blocking, droppable: door.droppable,
    open: (drop?: readonly string[]): Document => finish(a, door.open(drop)),
  });
}

const callOf = (name: string, args: Arg | undefined): Call => (args === undefined ? { name } : { name, args });

class Doc implements Document {
  readonly #aw: AssetWorkpiece;
  readonly #a: Assembly;
  readonly #broken = new Set<(e: Broken) => void>();
  readonly reader: AssetReader;
  readonly file: Omit<CatsupFile, "workpiece">;
  readonly derived: Document["derived"];

  constructor(aw: AssetWorkpiece, f: CatsupFile, a: Assembly) {
    this.#aw = aw; this.#a = a;
    this.reader = aw.reader;
    // 文件那一份只转手：从这里摸不到工件
    this.file = Object.freeze({
      get conventions() { return f.conventions; },
      get writtenBy() { return f.writtenBy; },
      get dirty() { return f.dirty; },
      get pending() { return f.pending; },
      differences: () => f.differences(),
      freeze: (o?: Parameters<CatsupFile["freeze"]>[0]) => f.freeze(o),
      confirm: (s: Parameters<CatsupFile["confirm"]>[0]) => f.confirm(s),
      discard: (s: Parameters<CatsupFile["discard"]>[0]) => f.discard(s),
      close: () => f.close(),
    });
    this.derived = Object.freeze({
      list: () => Object.freeze([...aw.derived.list(), ...aw._heldByDocument.map((h) => Object.freeze({ name: h.name, fault: null }))].sort(byName)),
      photos: () => photosOf(aw),
      add: (derived: DerivedData<any, any>) => aw.derived.add(derived),   // eslint-disable-line @typescript-eslint/no-explicit-any
      get: (name: string): unknown => { if (!a.named.has(name)) throw new Error(`document: derived.get: no registration gave ${String(name)} (there are ${[...a.named.keys()].join(", ") || "none"})`); return a.named.get(name); },
    });
    // 5. 历史作废：表全部从头重算 → 规矩从头查 → 叫 onBroken 的人
    aw.history.onVoided(({ who, why }) => {
      const rebuilt: { readonly name: string; readonly error: unknown | null }[] = [...aw.derived.rebuildAll()];
      for (const h of aw._heldByDocument) {
        let error: unknown | null = null;
        try { h.rebuild(); } catch (e) { error = e ?? new Error(`${h.name}: rebuild() threw ${String(e)}`); }
        rebuilt.push(Object.freeze({ name: h.name, error }));
      }
      const derived = Object.freeze(rebuilt.sort(byName));
      let problems: readonly RuleProblem[] | null = null, problemsError: unknown | null = null;
      try { problems = aw.problems(); } catch (e) { problemsError = e ?? new Error(`the rule check threw ${String(e)}`); }
      const b: Broken = Object.freeze({ who, why, derived, problems, problemsError });
      const errors: unknown[] = [];
      for (const fn of [...this.#broken]) { try { fn(b); } catch (x) { errors.push(x); } }
      const said = [problemsError !== null ? "the rule check threw" : "", errors.length ? `${errors.length} onBroken listener(s) threw` : ""].filter(Boolean);
      if (said.length) throw new AggregateError(problemsError !== null ? [problemsError, ...errors] : errors, `history voided: ${said.join("; ")}`);
    });
  }

  // ---- 手势 ----
  get gestureOpen(): boolean { return this.#aw.gestures.open !== null; }
  get gestureCommands(): readonly Call[] | null { return this.#aw.gestures.open?.calls ?? null; }
  lastComments(): readonly CommandComment[] { return this.#aw.gestures.lastComments; }
  /** 叫命令的三个口抛了 = 当它没说（改上一条没成时跑回原来那条、立记号被拒，都在这里收）。 */
  #saying<T>(fn: () => T): T { try { return fn(); } catch (e) { this.#aw.gestures._forgetComments(); throw e; } }
  #open(what: string): Gesture {
    const g = this.#aw.gestures.open;
    if (!g) throw new Error(`${what}: no gesture is open`);
    return g;
  }
  /** 加一条：跑、立记号。立记号被拒 = 这一条退掉（回到它之前的那个记号），原样抛。 */
  #append(g: Gesture, c: Call): unknown {
    const n = g.calls.length;
    const out = g.run(c);
    try { g.mark(); }
    catch (e) { if (!g.closed) g.backTo(n); throw e; }
    return out;
  }
  beginGesture(label: string, opts: { readonly joinTopHistoryStep: true }): void | JoinRefused;
  beginGesture(label: string, opts?: { readonly joinTopHistoryStep?: false }): void;
  beginGesture(label: string, opts?: { readonly joinTopHistoryStep?: boolean }): void | JoinRefused {
    if (typeof label !== "string" || !label) throw new Error("beginGesture: label is a non-empty string");
    if (opts !== undefined && (!isPlain(opts) || (opts.joinTopHistoryStep !== undefined && typeof opts.joinTopHistoryStep !== "boolean"))) throw new Error("beginGesture: opts is { joinTopHistoryStep?: boolean }");
    const g = this.#aw.gestures.open;
    if (g) throw new Error(`beginGesture: the gesture ${g.label} is still open`);
    if (opts?.joinTopHistoryStep === true) { const r = this.#aw.gestures.begin({ label, joinTopHistoryStep: true }); return "refused" in r ? r : undefined; }
    this.#aw.gestures.begin({ label });
  }
  appendCommand(name: string, args?: Arg): unknown {
    return this.#saying(() => this.#append(this.#open("appendCommand"), callOf(name, args)));
  }
  modifyPreviousCommand(name: string, args?: Arg): unknown { return this.#saying(() => this.#modifyPrevious(name, args)); }
  #modifyPrevious(name: string, args?: Arg): unknown {
    const g = this.#open("modifyPreviousCommand"), n = g.calls.length;
    if (!n) throw new Error("modifyPreviousCommand: the gesture has no commands yet");
    const old = g.calls[n - 1];
    g.backTo(n - 1);
    try { return this.#append(g, callOf(name, args)); }
    catch (e) {
      if (g.closed) throw e;
      // 新的跑不成：把原来那一条重跑回来。同样的参数重跑也抛 = 照 src/document-model/undo 的规矩算命令用错了：手势取消，抛
      try { this.#append(g, old); }
      catch (e2) {
        const sup: unknown[] = [e];
        if (!g.closed) { try { g.cancel(); } catch (e3) { sup.push(e3); } }
        throw new CommandMisuseError(`modifyPreviousCommand: ${old.name} threw when run again with the same args, so the gesture was cancelled`, { cause: e2, suppressed: sup });
      }
      throw e;
    }
  }
  insertMark(): number { return this.#open("insertMark").calls.length; }
  rollbackToMark(mark: number): void {
    const g = this.#open("rollbackToMark"), n = g.calls.length;
    if (!Number.isInteger(mark) || mark < 0 || mark > n) throw new Error(`rollbackToMark: there is no mark ${String(mark)} (the gesture has ${n} commands)`);
    g.backTo(mark);
  }
  publishFrame(): void { this.#open("publishFrame").flush(); }
  commitGesture(): "committed" | "nothing" {
    return this.#open("commitGesture").commit() === "committed" ? "committed" : "nothing";
  }
  cancelGesture(): void { this.#open("cancelGesture").cancel(); }
  reopenGesture(): boolean {
    if (this.#aw.gestures.open) return false;
    return this.#aw.gestures.reopen() !== null;
  }
  runGesture(commands: readonly Call[], opts: { readonly label?: string; readonly joinTopHistoryStep: true }): unknown[] | JoinRefused;
  runGesture(commands: readonly Call[], opts?: { readonly label?: string; readonly joinTopHistoryStep?: false }): unknown[];
  runGesture(commands: readonly Call[], opts?: { readonly label?: string; readonly joinTopHistoryStep?: boolean }): unknown[] | JoinRefused { return this.#saying(() => this.#runGesture(commands, opts)); }
  #runGesture(commands: readonly Call[], opts?: { readonly label?: string; readonly joinTopHistoryStep?: boolean }): unknown[] | JoinRefused {
    const open = this.#aw.gestures.open;
    if (open) throw new Error(`runGesture: the gesture ${open.label} is still open`);
    if (!Array.isArray(commands) || !commands.length) throw new Error("runGesture: commands is a non-empty list");
    for (const c of commands as readonly unknown[]) if (!isPlain(c) || typeof c.name !== "string" || !c.name) throw new Error("runGesture: a command is { name, args? }");
    if (opts !== undefined && (!isPlain(opts) || (opts.label !== undefined && (typeof opts.label !== "string" || !opts.label)) || (opts.joinTopHistoryStep !== undefined && typeof opts.joinTopHistoryStep !== "boolean"))) throw new Error("runGesture: opts is { label?: non-empty string, joinTopHistoryStep?: boolean }");
    const label = opts?.label ?? commands[0].name;
    if (opts?.joinTopHistoryStep === true) { const r = this.beginGesture(label, { joinTopHistoryStep: true }); if (r) return r; }
    else this.beginGesture(label);
    const g = this.#aw.gestures.open!;
    try {
      const outs = commands.map((c) => this.#append(g, c));
      g.commit();
      return outs;
    } catch (e) {
      if (!g.closed) g.cancel();
      throw e;
    }
  }

  // ---- 历史 ----
  #idle(what: string): void {
    const g = this.#aw.gestures.open;
    if (g) throw new Error(`${what}: the gesture ${g.label} is still open`);
  }
  enterEditTime(guid: Guid): string | null { return this.#aw.enterEditTime(guid); }
  leaveEditTime(guid: Guid): void { this.#aw.leaveEditTime(guid); }
  editTimeThings(): Guid[] { return this.#aw.editTimeThings(); }
  undo(): boolean { this.#idle("undo"); return this.#aw.history.undo() !== null; }
  redo(): boolean { this.#idle("redo"); return this.#aw.history.redo() !== null; }
  canUndo(): boolean { return this.#aw.history.canUndo(); }
  canRedo(): boolean { return this.#aw.history.canRedo(); }
  topHistoryStep(): HistoryStepId | null { return this.#aw.history.peek("undo")?.id ?? null; }
  clearHistory(): void { this.#idle("clearHistory"); this.#aw.history.clear(); }
  adjustLastGesture(step: HistoryStepId, commands: readonly Call[]): HistoryStepId | null {
    this.#idle("adjustLastGesture");
    if (!Array.isArray(commands) || !commands.length) throw new Error("adjustLastGesture: commands is a non-empty list");
    for (const c of commands as readonly unknown[]) if (!isPlain(c) || typeof c.name !== "string" || !c.name) throw new Error("adjustLastGesture: a command is { name, args? }");
    const top = this.topHistoryStep();
    if (top === null || step !== top) throw new Error(`adjustLastGesture: step ${String(step)} is not the top of the history (the top is ${String(top)})`);
    return this.#saying(() => {
      if (!this.#aw.gestures.reopen()) throw new Error("adjustLastGesture: the top step is not a gesture of commands that can be reopened");
      // 打开了：原来那一步已经撤掉、照记下来的命令重跑过。取消 = 它原样回来（还是原来的号）
      try {
        const was = this.gestureCommands!;
        if (sameJson(was as unknown as Json, commands.map((c) => callOf(c.name, c.args)) as unknown as Json)) { this.cancelGesture(); return step; }
        this.rollbackToMark(0);   // 0 = 这一步的开头
        for (const c of commands) this.#append(this.#open("adjustLastGesture"), callOf(c.name, c.args));
      } catch (e) { if (this.#aw.gestures.open) this.cancelGesture(); throw e; }
      let r: "committed" | "nothing" | "restored";
      try { r = this.#open("adjustLastGesture").commit(); }   // 直接问手势：「restored」不能并进「nothing」（统筹 11-26）
      catch (e) { if (this.#aw.gestures.open) this.cancelGesture(); throw e; }
      if (r === "committed") return this.topHistoryStep();
      if (r === "restored") return step;   // 和原来一字不差：手势自己已经按号把原来那一步重做回来了，不再 redo
      // 新的一串什么都没变：原来那一步在重做那一头的顶上，只重做它（重做那一头还有人家撤掉的步时不碰）
      if (this.#aw.history.peek("redo")?.id !== step) throw new Error(`adjustLastGesture: after a run that changed nothing, step ${String(step)} is not on top of the redo end`);
      this.redo();
      return null;
    });
  }

  // ---- 修改门 ----
  setWriteLock(fn: ((what: string) => string | null) | null): void { this.#aw.gate = fn; }
  get writeLocked(): boolean { return this.#aw.gate !== null; }

  // ---- 读 ----
  #table<K extends (typeof DERIVED_SLOTS)[number]>(k: K): DocumentDerived[K] {
    const t = this.#a.built[k];
    if (t === undefined) throw new Error(`document: no registration gave ${k}`);
    return t as DocumentDerived[K];
  }
  get dependency(): DepReads { return this.#table("dependency"); }
  get parts(): PartReads { return this.#table("parts"); }
  instances(root: Guid): InstancedObjects { return this.#table("instances").of(root); }
  checkRules(): readonly RuleProblem[] { return this.#aw.problems(); }
  commands(): readonly CommandInfo[] { return this.#a.reg.list(); }

  // ---- 听 ----
  onChanges(fn: (c: AssetChanges) => void): () => void { return this.#aw.onChanges(fn); }
  subscribeChanges(want: Parameters<AssetWorkpiece["subscribeChanges"]>[0]): DocumentChangeSubscription { return this.#aw.subscribeChanges(want); }
  onBroken(fn: (e: Broken) => void): () => void {
    if (typeof fn !== "function") throw new Error("onBroken: fn is a function");
    this.#broken.add(fn);
    return () => { this.#broken.delete(fn); };
  }
}

export { STANDARD_REGISTRATIONS, STANDARD_UNSTAMPED } from "./standard.ts";

/** 历史的两个动作（命令清单的第三段；施工单「第二十一刀」第 3 节、补第 3 件）。它们不是编辑命令：是 document 的 undo / redo 两个口。 */
export const HISTORY_ACTIONS: readonly { readonly name: string; readonly doc: string }[] = Object.freeze([
  Object.freeze({ name: "history.undo", doc: "Undo the last committed gesture. Not an edit command: it does not run inside a gesture, does not enter the history, and cannot be previewed." }),
  Object.freeze({ name: "history.redo", doc: "Redo the last undone gesture. Not an edit command: it does not run inside a gesture, does not enter the history, and cannot be previewed." }),
]);
