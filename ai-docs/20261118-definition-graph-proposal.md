# 第 3 集刀 0 ②：lib/definition-graph 的接口和数据层的改法（提案）

> created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
> as-of foundation-1 f89f4a21（数据层 = 刀 5 丁 f6210dfc 之后的样子；契约号 4；契约 11 读到第 12 条）；第八节 as-of foundation-1 237de54c（edited by Claude Opus 5.5 2026-11-18）；第九节 as-of foundation-1 045ed082 + 9.12 第 2、3 段（9.2 / 9.3 / 9.11 / 9.12 / 9.13 照实现改了几句；edited by Claude Opus 5.5 2026-11-18）；9.10、9.11 as-of 9.12 第 4 段（量出来的数、内存表；edited by Claude Opus 5.5 2026-11-18）；第十节（刀 3 方案）和 9.11 末尾的三档 as-of foundation-1 c0f36a44（edited by Claude Opus 5.5 2026-11-18）
> 依据：`20261118-take-and-offer-design3.md`（定稿，下称「定稿」）；`20261117-file-contract-draft4.md` 第十一节（下称「契约 11」）；`20261118-episode3-definition-graph-workorder.md`（下称「施工单」，第十六节盖过前面）；`20261117-definition-graph-design1.md` 第一、七、八、十节（下称「设计稿」）。文件夹支持的清点 = `20261118-folder-support-inventory.md`（下称「清点」）。
> 这份只提案，不写实现、不改库。定稿、契约 11、施工单第十六节都没写的，列在第七节「要统筹定的」，正文里标〔待定 Qn〕，按我推荐的写，统筹改了我照改。

## 〇、一页看完

1. **头放在公共块的最前面（乙），不另起一块（甲）。** 存盘的顺序本来就是「清单 → 公共块 → 别的按路径排」，本地头里带着大小；只要把来历表、外面的文件、货架、身份和种类那几列排到公共块的最前面，读包开头十几 KB 就够。另起一块的话，「帮我找」要的「这份文件里有哪些 GUID」还在公共块里，要么多读一块，要么抄一份（违反「真相只有一份」）。比较在 2.1。
2. **嵌入的东西：身份和来历留在公共块，内容放进口岸里按来源文件分的一块**（`imports/<那份外面的文件那一行的 GUID>.safetensors`，加上它带的几何、贴图、部件块）。整块换 = 换掉这一块和它带的块；自己的行一行都不在里面。代价是数据层多一条规矩：口岸块里的行挂在占位行上（实体住在公共块）。比较在 2.2。〔待定 Q2、Q3〕
3. **来历表 `imports` 取代 `foreign`、`copied_from`**，列照契约 11 第 3 条；「外来的 / alien」在代码里统一叫 alien，种类写成 `alien:<种类>`（取代 `foreign:<as>`）。
4. **地址**：文件里写的允许最前面有 `..`；「走没走出家」要知道这份文件在哪，归 definition-graph 算，数据层只查写法。
5. **「放成一份新文件」**：动作的结果里带 `create: NewFile[]`（家里的身份 + 要先建的文件夹 + 内存里一份没存过的 `ProjectFile`）。世界在写好之前把它当成已经在；调的人照「先建文件夹 → 写新文件 → 再存能改的那份」做，写好了告诉世界，没写成也告诉世界（链接它的地方显示成断的）。
6. **动作的形状**：文件里的原子动作是同步的、拿调的人开的 `Step`（和 `ProjectFile` 现在一样，拖动时能一帧一帧 rewind）；要读别的文件的（拿、更新、帮我找、提出去）分两步：异步的 `prepare*` 只读、给出一份计划，同步的 `apply` 照计划写。新 GUID 一律由调的人传进来（计划里写着要几个）。拒绝是返回值 `{ ok: false, refusal }`，不抛；抛只留给用错了（没装的块、写法不对的 GUID）。
7. **刀**：第 1、3、6、7 刀各建议再切成两段（第四节）；最大的是第 6 刀。

## 一、lib/definition-graph 对外的样子（提案 .h）

规矩照施工单第三节：只 import `lib/file-format`、`lib/undo-tables`（和它们转出来的 `lib/binary-layout` 的类型）；不 import `src/`、three、DOM；不读几何字节（只递块的身份）；不用 `Math.random`、`Date.now`、`crypto.randomUUID`。守卫照 `test/file-format-guard.test.ts` 的样子另起一份。

```ts
// lib/definition-graph/index.ts —— 提案 .h（第 3 集刀 0）。created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
import type { ByteSource, ZipCodec } from "../binary-layout/index.ts";
import type { ProjectFile, ContractIssue, CustomItem, BlockId, Token } from "../file-format/index.ts";
import type { Step, Changes } from "../undo-tables/index.ts";

// ═════════════ 地址（刀 4）═════════════

/** 家里的身份：家根下的相对路径，正斜杠，没有空段、. 段、.. 段（例 "city/east/house.catsup"）。家根 = ""。只由 homePath() 造。 */
export type HomePath = string & { readonly __homePath: unique symbol };
export function homePath(p: string): HomePath | null;            // 写法不对 = null
/** 文件里写的地址（external_file.path）：最前面可以有几个 ".."，后面是普通的段。 */
export type WrittenAddress = string;

/** 项目文件的后缀（契约 11 第 6 条）。按整个后缀认，前面的名字随人。 */
export const PROJECT_SUFFIX = ".catsupproject";

/** 一份文件的地址从哪儿算起（定稿 3.2）。 */
export interface AddressBase {
  readonly file: HomePath;
  /** 最近的项目根（有项目文件的祖先文件夹）；一个都没有 = 这份文件所在的文件夹。 */
  readonly base: HomePath;
  readonly kind: "project-root" | "own-folder";
  /** 从近到远所有的项目根（最后一个 = 最外面一层）。没有 = 空。 */
  readonly roots: readonly HomePath[];
}
export type AddressProblem = "bad-syntax" | "escapes-home";
/** 地址 → 家里的身份。走出家根 = escapes-home。不碰家，纯算。 */
export function resolveAddress(base: AddressBase, written: WrittenAddress): { readonly ok: true; readonly target: HomePath } | { readonly ok: false; readonly problem: AddressProblem };
/** 家里的身份 → 这份文件里该写的地址（先往上到公共的祖先，再往下；最短的那一种）。 */
export function writeAddress(base: AddressBase, target: HomePath): WrittenAddress;

// ═════════════ 家和项目的口子（刀 4；由 app 用同步库实现，测试用内存里的假家）═════════════

export interface FolderListing {
  readonly folder: HomePath;
  readonly files: readonly HomePath[];
  readonly folders: readonly HomePath[];
  /** 同步库的 complete:false 照实传过来：列得不全，不当「没有」用。 */
  readonly complete: boolean;
}
export type Fetched =
  | { readonly state: "here"; readonly source: ByteSource }   // 随机读的来源（同步库 openStream，清点第 2 问）
  | { readonly state: "absent" }                              // 家里没有这一份
  | { readonly state: "unreadable"; readonly why: "encrypted" | "offline" | "failed"; readonly detail?: string };   // 〔待定 Q5〕
export interface HomePort {
  /** 一个文件夹里有什么（一层，不往下走）。 */
  list(folder: HomePath): Promise<FolderListing>;
  /** 按家里的身份拿一份文件。同一个世界里同一个身份只问一次（施工单第二节「每个地址只读一次」由世界保证，口子不用管）。 */
  open(path: HomePath): Promise<Fetched>;
}

// ═════════════ 头（刀 1 在 lib/file-format 里做，这里转出来用）═════════════

export type AlienKind = "definition" | "material" | "texture";
export type TakeMode = "link" | "embed" | "append";
export interface ImportRow {
  /** 这边是谁（本文件公共块里的 GUID）。 */
  readonly entity: string;
  /** 外面的文件那一行的 GUID；同一份文件里抄出来的 = null。 */
  readonly file: string | null;
  readonly remoteGuid: string;
  readonly how: TakeMode;
  /** 只有 link 有。 */
  readonly as: AlienKind | null;
  /** 只有 embed 有。 */
  readonly stamp: Token | null;
  readonly seal: Token | null;
}
/** 一份文件的头：读包最前面一段就拿得到的那些（第二节 2.1）。 */
export interface Head {
  readonly contract: number;
  /** 住在这份文件公共块里的资源：GUID 和种类（帮我找用）。 */
  readonly own: readonly { readonly guid: string; readonly kind: AlienKind }[];
  readonly imports: readonly ImportRow[];
  readonly externalFiles: readonly { readonly guid: string; readonly path: WrittenAddress }[];
  readonly shelf: { readonly folders: readonly { readonly guid: string; readonly parent: string | null }[]; readonly items: readonly { readonly target: string; readonly kind: string; readonly folder: string | null; readonly order: number }[] };
  /** 读了多少字节（场景 12 的验收看它）。 */
  readonly bytesRead: number;
}

// ═════════════ 三种状态和断法（刀 4）═════════════

/** 断的原因（施工单第七节四种 + 定稿 3.2 / 3.7 / 3.9 带出来的四种）。 */
export type BrokenReason =
  | "no-file"          // 地址上没有文件
  | "escapes-home"     // 地址走出了家
  | "bad-address"      // 地址的写法不对（手改出来的）
  | "unreadable"       // 那份文件读不了：不是工程文件、契约号不对、加密〔待定 Q5〕
  | "no-such-guid"     // 那份文件里没有这个 GUID
  | "kind-mismatch"    // 有，但不是 as 说的那一种
  | "duplicate-guid"   // 那份文件里这个 GUID 不止一行住着（那份文件自检的毛病）
  | "cycle";           // 一级一级跟下去绕回来了（定稿 3.7：绕回来算断）
export interface Where { readonly file: HomePath; readonly guid: string }
export type AlienState =
  | { readonly state: "here"; readonly at: Where; readonly hops: readonly Where[] }     // 跟到底的那一样；hops = 中间转手的几级
  | { readonly state: "pending"; readonly file: HomePath }                              // 那份文件还没到
  | { readonly state: "broken"; readonly reason: BrokenReason; readonly written: WrittenAddress | null; readonly at: Where | null };
/** 口岸那一页每一行旁边的安静记号（定稿第六节第 3 条：不算红点）。 */
export type PortMark = "outside-project" | "source-changed" | "hand-edited" | "gone-at-source";

// ═════════════ 世界（刀 4、5）═════════════

export interface WorldOptions {
  readonly home: HomePort;
  readonly codec: ZipCodec;
  /** 清单里 saved_by 写什么（新建文件用）。 */
  readonly savedBy: string;
  readonly devChecks?: boolean;
}
export interface FileInfo {
  readonly path: HomePath;
  readonly base: AddressBase;
  readonly state: "here" | "pending" | "absent" | "unreadable" | "new";   // new = 动作要建、调的人还没写
  /** 这一份所在文件夹有几份项目文件（≥ 2 = 门面说不清，定稿 3.1，只标不挑）。 */
  readonly projectFilesHere: number;
}
export class World {
  static open(opts: WorldOptions, root: HomePath): Promise<World>;
  /** 根文件：从它开始展开。 */
  readonly root: HomePath;
  /** 能改的那一份（同一时间最多一份）；null = 全只读。 */
  get editable(): HomePath | null;
  /** 能改的那份的 ProjectFile：存盘、锁、撤销都在它上面，由调的人做（这一层不存盘）。 */
  editableFile(): ProjectFile | null;
  /** 换能改的那一份（施工单第八节）。手上那份有没存的改动 = 拒 unsaved；要的那份还没到 = 拒 pending。 */
  edit(path: HomePath | null): Promise<Outcome<void>>;
  file(path: HomePath): FileInfo;
  /** 把要的文件读进来（按需；同一个身份只读一次）。读完发一次 onChange。 */
  fetch(paths: readonly HomePath[]): Promise<void>;
  onChange(cb: (e: WorldEvent) => void): () => void;

  // 展开（刀 2；刀 4 起跨文件）
  expand(): Expansion;
  // 属性（刀 3）
  property(h: Handle, table: string): PropertyRead;
  properties(h: Handle): readonly PropertyRead[];
  custom(h: Handle): readonly CustomItem[];
  // 跨文件的状态（刀 4）
  alien(at: Where): AlienState;
  portMarks(at: Where): readonly PortMark[];
  // 问法（刀 3 文件里的一半；刀 6 项目的一半）
  usersOf(guid: string): UsersInFile;
  usersAcross(at: Where, scope?: Scope): Promise<UsersAcross>;
  find(guid: string, scope: Scope): Promise<FindAnswer>;

  // 要新建的文件（刀 7；第三节）
  pending(): readonly NewFile[];
  written(path: HomePath, source: ByteSource): void;
  abandoned(path: HomePath): void;
}
export type Scope = "project" | "home";   // project = 最外面一层项目的文件夹树〔待定 Q7〕
export type WorldEvent =
  | { readonly kind: "arrived"; readonly files: readonly HomePath[] }
  | { readonly kind: "edited"; readonly changes: Changes }   // 能改的那份落定一步：别的地方看到的是活的（施工单第七节）
  | { readonly kind: "pending-changed" };

// ═════════════ 展开（刀 2）═════════════
// （这一段被第九节 9.1 取代：单子改成成片的数组。edited by Claude Opus 5.5 2026-11-18）

/** 物体的句柄：跟着部件路径走；同一个会话里不复用（施工单第四节）。 */
export type Handle = number & { readonly __handle: unique symbol };
export interface ExpandedObject {
  readonly handle: Handle;
  /** 部件路径：从根定义往下，每一级是那一级定义里的部件 GUID（上下文是上一级到的那份文件，所以存成另存的副本、GUID 撞了也不乱）。 */
  readonly path: readonly string[];
  /** 这个物体摆的是哪个定义（跟到底之后的那一份文件里的）。 */
  readonly definition: Where;
  readonly kind: "mesh" | "brep" | "empty" | "placeholder";
  /** 几何的块（不读字节）：哪份文件的哪一块。空的、占位的 = null。 */
  readonly geometry: { readonly file: HomePath; readonly block: BlockId } | null;
  /** 4×3（列主序，最后一列是平移），米。 */
  readonly matrix: Float64Array;
  /** 继承下来的层、藏、锁（施工单第四节）。 */
  readonly layer: Where | null;
  readonly hidden: boolean;
  readonly locked: boolean;
  /** 占位的为什么占位（kind = placeholder 时有）。 */
  readonly placeholder: AlienState | null;
  /** 往下走到这里绕回来了：这一个照样列出来、不再往下展。 */
  readonly cycle: boolean;
}
export interface Expansion {
  readonly objects: readonly ExpandedObject[];
  byHandle(h: Handle): ExpandedObject | undefined;
  /** 还有没到的文件（占位里有 pending）。 */
  readonly complete: boolean;
  /** 这一次算了几个定义、走了几个部件、复用了几个（增量的验收看它）。 */
  readonly stats: { readonly definitionsComputed: number; readonly definitionsReused: number; readonly partsVisited: number };
}

// ═════════════ 属性（刀 3）═════════════

export interface PropertyRead {
  readonly table: string;
  /** 读到的值；没有 = null。 */
  readonly value: Readonly<Record<string, unknown>> | null;
  /** 从哪来：这个物体自己的部件、它摆的定义、从外面那一层继承（层、藏、锁）、哪都没有。 */
  readonly from: "part" | "definition" | "inherited" | "none";
  readonly at: Where | null;
  /** 部件上明写了「没有」（那一行在、列的 .has 是假），所以不往定义上找（设计稿第十节第 14 条）。 */
  readonly explicitNone: boolean;
  /** 部件上的和定义上的类型对不上：照部件的读，标出来（施工单第五节）。 */
  readonly mismatch: boolean;
  /** 只在定义上的（ON_DEFINITION_ONLY、ON_GEOMETRY_ONLY）：部件写了也不算，标出来。 */
  readonly ignoredOnPart: boolean;
}

// ═════════════ 动作（刀 3 文件里的；刀 6、7 跨文件的）═════════════

export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly refusal: Refusal };
export type RefusalCode =
  | "not-editable"     // 不在能改的那一份里
  | "unsaved"          // 换能改的那份时手上有没存的
  | "pending"          // 要的文件还没到
  | "in-use"           // 删的东西还有人用（detail = 名单）
  | "cycle"            // 摆进去会绕回来（detail = 那一圈）
  | "embedded"         // 嵌入的不能改：先换成追加（定稿场景 4）
  | "wrong-kind"       // 种类不对
  | "unknown-guid"
  | "address"          // 地址不合（detail = AddressProblem）
  | "not-in-project"   // 单文件项目不能提出去（定稿 3.8）
  | "not-loaded"       // 要的块没装（调的人先 load）
  | "contract";        // 落定前的自检不过（detail = ContractIssue[]）
export interface Refusal { readonly code: RefusalCode; readonly message: string; readonly detail?: unknown }
/** 动作写完的结果。create 非空 = 调的人要先把这些文件写出去（第三节）。 */
export interface Done { readonly guids: readonly string[]; readonly create: readonly NewFile[] }

// 文件里的原子动作（施工单第六节）：同步；step 由调的人在能改的那份上开、落定；新 GUID 由调的人传。
export function newDefinition(w: World, step: Step, a: { readonly guid: string; readonly kind: "empty" | "mesh" | "brep"; readonly geometry?: Uint8Array; readonly name?: string; readonly livesIn?: string; readonly scene?: boolean }): Outcome<Done>;
export function setDefinitionProperty(w: World, step: Step, a: { readonly definition: string; readonly table: string; readonly value: Readonly<Record<string, unknown>> | null }): Outcome<Done>;
export function copyDefinition(w: World, step: Step, a: { readonly from: string; readonly guid: string }): Outcome<Done>;   // 记一行来历：how = append，没有 file〔待定 Q9〕
export function deleteDefinition(w: World, step: Step, a: { readonly definition: string }): Outcome<Done>;   // 有人用 = 拒 in-use
export function addPart(w: World, step: Step, a: { readonly guid: string; readonly in: string; readonly of: Where | string; readonly placement?: Placement }): Outcome<Done>;   // 绕回来 = 拒；查不了（那份没到）= 照做，展开时标 cycle
export function setPart(w: World, step: Step, a: { readonly part: string; readonly set: PartPatch }): Outcome<Done>;
export function deletePart(w: World, step: Step, a: { readonly part: string }): Outcome<Done>;
// 组合的（施工单第六节）：一样是一步
export function makeIndependent(w: World, step: Step, a: { readonly part: string; readonly guid: string }): Outcome<Done>;
export function replaceDefinition(w: World, step: Step, a: { readonly parts: readonly string[]; readonly with: string }): Outcome<Done>;
export function moveInto(w: World, step: Step, a: { readonly parts: readonly string[]; readonly into: string; readonly guids: readonly string[] }): Outcome<Done>;
export function purgeOrphans(w: World, step: Step, a: { readonly named: readonly string[] }): Outcome<Done>;   // 只清点了名的（不自己去找）
export function forceDelete(w: World, step: Step, a: { readonly guid: string }): Outcome<Done & { readonly users: UsersInFile }>;   // 删前的名单也回给调的人；用它的地方变断的，行一行不少

// 跨文件的（刀 6、7）：先 prepare（异步、只读、每份文件只读一次），再 apply（同步、照计划写）
export interface Plan<K extends string> { readonly kind: K; readonly needsGuids: number; readonly reads: readonly HomePath[]; readonly summary: PlanSummary }
export function prepareTake(w: World, a: { readonly from: Where; readonly mode?: TakeMode }): Promise<Outcome<Plan<"take">>>;   // 不给 mode = 按定稿 3.5 的默认
export function prepareChangeMode(w: World, a: { readonly alien: string; readonly to: TakeMode }): Promise<Outcome<Plan<"change-mode">>>;
export function prepareUpdate(w: World, a: { readonly aliens: readonly string[] }): Promise<Outcome<Plan<"update">>>;
export function prepareRepoint(w: World, a: { readonly alien: string; readonly to: Where }): Promise<Outcome<Plan<"repoint">>>;
export function prepareExtract(w: World, a: { readonly guids: readonly string[]; readonly to: HomePath }): Promise<Outcome<Plan<"extract">>>;
export function apply<K extends string>(w: World, step: Step, plan: Plan<K>, guids: readonly string[]): Outcome<Done>;
/** 计划读的时候那几份文件是什么样，apply 时变了 = 拒（stale），重新 prepare。 */

export interface UsersInFile {
  readonly complete: boolean;            // 有没装、也没扫过的块 = false
  readonly parts: readonly { readonly block: BlockId; readonly guid: string }[];
  readonly resources: readonly string[]; // 材质用贴图这类
  readonly shelved: boolean;
}
export interface UsersAcross { readonly here: UsersInFile; readonly files: readonly HomePath[]; readonly unread: readonly HomePath[] }
export interface FindAnswer { readonly hits: readonly { readonly at: Where; readonly how: "own" | TakeMode }[]; readonly unread: readonly HomePath[] }

// ═════════════ 要新建的文件（刀 7；第三节）═════════════
export interface NewFile {
  readonly path: HomePath;
  /** 要先建的文件夹，从外往里（文件夹家里不先建会 404，清点第 3 问）。 */
  readonly folders: readonly HomePath[];
  /** 内存里新建、没存过的一份。调的人 save({sink}) 后写进家。 */
  readonly file: ProjectFile;
}
```

`Placement`、`PartPatch`、`PlanSummary` 是普通的数据（位置、旋转、缩放、层、藏、锁；计划里列着会碰哪几样、新建几份文件、几行变成链接），刀 3、刀 6 开工前在施工单里定细。

几个形状上的选择，说一下为什么：

- **原子动作拿 `Step`、同步**：和 `ProjectFile` 现在的方法一个样子，app 拖动时能一帧一帧 `rewind`；撤销、锁、存盘都还是那份文件的事（定稿 3.1「存盘、修改锁、同步、撤销的单位还是一份文件」）。
- **跨文件的分 prepare / apply**：读别的文件是异步的、可能半路没网；写只在拿到全部要读的之后、在一步里同步做完。这样「每个地址只读一次」「落定前查好」都在一个地方，app 那边不会出现「写了一半在等网」。
- **拒绝是返回值**：拒是正常结果（绕回来、有人用、嵌入的不能改），app 要照它出字；现在数据层抛 `FileFormatError` 的那些，世界在调之前先查掉，漏到数据层的才转成 `contract`。
- **GUID 由调的人传**：命令是数据，同样的命令串在两台机器上得到同样的字节（设计稿第十节第 16 条）。

## 二、数据层要怎么改（刀 1 做；满足契约 11）

### 2.1 头怎么放：两种比

现在的样子（`lib/file-format/project-file.ts` 第 753 行）：存盘时清单第一个、公共块第二个、别的块按路径排在后面；zip 的本地头里写着校验码和大小（`lib/binary-layout/zip.ts` 第 217–224 行，没有用数据描述符），所以从第 0 个字节往后一个条目一个条目走得通，不用读文件末尾的目录。公共块里现在已经把名单的几列排在最前面（`paths.ts` 的 `NAMES_FIRST`）。

| | 甲：另起一块 `workpiece/head.safetensors`，排在清单后面 | 乙：还在公共块里，排在最前面（推荐） |
|---|---|---|
| 放什么 | 来历表、外面的文件、货架 | 同左，加上身份那两列和资源种类那几列 |
| 帮我找（这份里有没有这个 GUID） | 头里没有，要再读公共块的开头；或者把资源的 GUID 抄一份进头（两份真相，不行） | 头里就有 |
| 来历表的行挂在谁身上 | 挂在公共块的实体上 → 头那一块的行都挂在占位行上，要新规矩 | 和现在 `foreign` 一样，挂在本块的实体上，不用新规矩 |
| 读开头要多少 | 头那一块很小（只和拿了几样、上架几样有关） | 公共块的 safetensors 头（列着公共块所有数组的名字，几 KB）+ 身份那一列（每个资源 16 字节）+ 来历和货架；和资源个数成正比，和部件个数无关 |
| 没改过的块逐字节不变（设计稿不变式 8） | 头那块只在拿、上架时变，好 | 公共块本来每次改资源都重写，头跟着重写；不算新的代价 |
| 对现在代码的改动 | 新的一种块、新的固定路径、新规矩 | 只是排列：`NAMES_FIRST` 分成「部件块用的」和「公共块用的」两份，公共块那份加上头的几列 |

推荐乙。理由：一样真相只放一处；不用为来历表另立「行挂在别的块的实体上」的规矩；改动最小。代价是头的大小跟着资源个数涨（一个有两千个定义的素材库，身份那一列 32 KB）——刀 1 在村子、城、素材库三种尺寸上量出来报。

**怎么读头**（刀 1 在 `lib/file-format` 加 `readHead(source, { codec })`）：从第 0 个字节走本地头：清单（读整条）→ 公共块（只解开头：`ZipReader.readPrefix` 和 `inflateRawPartial` 现成有），读到头那几列为止。条目对不上（第一个不是清单、第二个不是公共块、本地头里没写大小）= 退回去读文件末尾的目录再找；退回的次数记进 `bytesRead` 旁边，验收时看得见。同步库那边用 `openStream` 当随机读的来源（清点第 2 问、第 4 条推荐 `container: "raw"`）。

为什么不读末尾的目录：目录里每个条目一行，一个有两千块几何的素材库目录就有大约 200 KB，扫一百份文件就是 20 MB（场景 12「每份只读包最前面的一段」就过不了）。

头里要放哪几列，取决于「不打开整份文件要答哪些问题」：谁在用（来历表 + 外面的文件）、帮我找（身份 + 种类）、货架（货架两张表）。从别的文件挑东西时要不要不打开就列出架上东西的名字，要的话 `name` 也要排进头〔待定 Q4〕。

### 2.2 嵌入的东西的行放哪

要求（契约 11 第 1、4 条，定稿 3.3）：不和自己的行混在同一块；整块换；程序不改它。

推荐的样子：

- **嵌入的东西的身份和来历在公共块**：一行实体（住在公共块），一行 `imports`（`how = embed`、`file`、`remote_guid`、`stamp`、`seal`）。别的块照旧用占位行指着它、按 GUID 在公共块里找（「占位行只在公共块里找」那条约定不用改）。
- **内容放进口岸**：每份外面的文件一块 `imports/<外面的文件那一行的 GUID>.safetensors`，里面是从那份文件嵌入的所有东西的资源行（定义、材质、贴图、排法、名字、镜像、平滑这些），挂在本块的占位行上；它们带的几何、贴图、部件块放在 `imports/geometry/…`、`imports/textures/…`、`imports/parts/…`。块的路径是数据：公共块里加一张 `embed_block` 表（挂在外面的文件那一行上，一列 `file`），和 `part_block` 一个样子；`BLOCK_OWNERS` 多一行。
- **整块换** = 更新时把那份外面的文件对应的口岸块和它带的块整个换掉（数据层加一个 `replaceEmbed(step, 外面的文件, 内容)`，一步、能撤销）；表的写口对口岸块关着，别的路改了它 = 落定时拒（契约 11 第 8 条）。
- **自检加三条**：口岸块里的实体行全是占位行；每一行内容挂着的占位行，在公共块里是 `how = embed`、`file` 正是这块的主人的那一样；来历写着嵌入、口岸里却没有它的内容 = 毛病（场景 21）。

为什么按来源文件分块、不按每一样分：同一份文件来的椅子和桌子共用一种木头时，木头只有一份（定稿 3.5「来历一样就用已有的」），木头放在哪一样的块里都不对；按来源分就没有这个问题。按每一样分的好处是更新一样只换一小块；代价是一把带十种材质的椅子要十一块、共用的依赖要另想放法。〔待定 Q3〕

这一条要统筹点头的地方：**「一样东西的行分在两块里」是新规矩**（身份在公共块、内容在口岸块）。现在一行属性只能挂在住在本块的实体上。另一种放法是嵌入的东西住在口岸块、公共块里放占位行，那样「按 GUID 只在公共块里找」就要改成「公共块和口岸块里找」，改得更多。〔待定 Q2〕

还有一处：嵌入的东西的种类从哪看。契约 11 第 3 条说 `as` 只有 link 写；那么嵌入的种类要看口岸块里它有哪张资源表，部件块里查「摆的是不是定义」时就得先装口岸块。头里看不出种类，帮我找、谁在用都只能说「有这个 GUID」。我推荐嵌入的也写 `as`（三种拿法统一，头里就看得出种类），这是改契约 11 第 3 条〔待定 Q1〕。

### 2.3 来历表 `imports` 的列

照契约 11 第 3 条：

| 列 | 类型 | 什么时候有 |
|---|---|---|
| `entity` | 指着本块的实体 | 都有 |
| `file` | 指着本块的实体（带 `external_file` 的那一行），`.has` | 同一份文件里抄出来的没有 |
| `remote_guid` | GUID | 都有（同一份文件里抄的 = 抄的那一样的 GUID） |
| `how` | 名字：`link` / `embed` / `append` | 都有 |
| `as` | 名字：`definition` / `material` / `texture`，`.has` | `link` 有（`embed` 要不要有〔待定 Q1〕） |
| `stamp` | 字，`.has` | 只有 `embed` |
| `seal` | 字，`.has` | 只有 `embed` |

自检：`.has` 和 `how` 对不上 = 毛病；`how`、`as` 不是名单里的名字 = 毛病；同一个实体两行来历 = 毛病。

`stamp`、`seal` 是什么〔待定 Q6〕。我的推荐：同一个算法 `contentStamp(一样东西)` = 它的资源行的值 + 它带的块的戳，GUID 一律按那边的写法算。拿进来时，`stamp` 算的是那边那一样，`seal` 算的是这边这一份。「那边变过了」= 现在那边那一样算出来 ≠ `stamp`；「这边被手改过」= 这边这一份 ≠ `seal`。都按一样东西算，记号照定稿第六节第 3 条按文件显示：那份文件有一样变了，那一行旁边一个安静的记号。这比「那份文件存过一次就算变」少吵——因为那份文件存了不相干的东西时不会亮。但这是收窄了第六节第 3 条的说法，所以要统筹定。查「那边变过」要读那边的公共块和几何块的戳（读文件末尾的目录），不在扫头的时候做，只在打开口岸那一页、或者更新的时候做。

代码里的叫法：`foreign` 这个词从代码里拿掉，统一叫 alien（施工单第十六节的词）；`rules.ts` 里的 `"foreign:<as>"` 换成 `"alien:<as>"`，`REF_TARGETS` 里「收外来的定义」那几处跟着换，三种拿法都收（契约 11 第 8 条）；孤儿那一张里的种类 `foreign` 换成 `alien`。`copied_from` 那张表拿掉，「变成独立的」写成 `how = append`、没有 `file` 的来历行〔待定 Q9〕；找孤儿时来历不算用着（和 `copied_from` 现在一样）。

### 2.4 地址的换算和检查

- 数据层（`paths.ts` 的 `externalPathProblem`）只查写法：正斜杠；不空；最前面可以有几个 `..`；`..` 后面至少一段普通的；普通段里没有 `.`、`..`、空段；第一个普通段里没有冒号。原来「不许往上」那一条拿掉（契约 11 第 5 条）。
- 换算和「走没走出家」归 definition-graph：要知道这份文件在家里哪、最近的项目根在哪（问口子：一层一层往上 `list`，看有没有后缀是 `.catsupproject` 的文件；结果在一个世界里记住）。走出家 = 断，原因 `escapes-home`；新写地址时不会写出走出家的（`writeAddress` 只写得出家里的）。
- 地址怎么比：照写的字比、不归一（`names.ts` 的规矩）。但 OneDrive 和 Windows 上的本机文件夹不分大小写，两个只差大小写的地址是同一份文件，「只读一次」会读两次〔待定 Q8〕。

### 2.5 货架指着 alien

`shelf_item.target` 能指 alien（三种拿法都行；契约 11 第 7 条）。自检：货架上的东西在公共块里要么是自己的资源，要么是有来历行的 alien；别的 = 毛病。跟到底、绕回来算断，是 definition-graph 读的时候的事（定稿 3.7），数据层只查本文件。架上的算活着（找孤儿那里已经这样）。

### 2.6 别的跟着改的

- **契约号 4 → 5**：表变了（`foreign`、`copied_from` 没了，`imports`、`embed_block`、`imports/` 文件夹加了）。契约 4 的文件只在测试里有，app 没接，不留读 4 的路（硬规则 #9；三维「从新格式起重新算」）〔待定 Q10〕。
- **路径的规矩**：`pathProblem` 现在要求块都在 `workpiece/` 下面；口岸块和它带的块要在 `imports/` 下面。按块的种类分：自己的在 `workpiece/`，口岸的在 `imports/`，放错 = 毛病。
- **转换工具**（`tools/convert-legacy/`）：现在不写 `foreign`、`copied_from`（查过，没有用到），只跟着契约号和新的列排法重出 22 份，验收照旧。
- **几何里 GUID 的改写口子**（施工单第十节，第 6 刀第一个提交，单独提交）：`lib/file-format` 加 `rewriteGeometryRefs(bytes, kind, map)`，只改 `GEOMETRY_REF_TARGETS` 里那几种 `<T>.guid` 数组，别的字节原样。嵌入、粘贴的时候用；改完再算 `seal`。
- **契约 11 第 10–12 条（统筹 11-18 后加的）对这份的影响**：第 10 条（组 = 硬表面几何块里的一列）只在几何块里，嵌入时几何块整块带过来，不用另管；施工单刀 1 新加的「看一眼带组的老文件要改多少」照施工单做。第 11 条（空的定义以后可以有一块只放参考几何）落地时，`.h` 里 `ExpandedObject.geometry`「空的 = null」要跟着改，`BLOCK_OWNERS` 里 `definition.file` 的 `.has` 也跟着改。第 12 条（定义的块里的表分三种）还在等 user；改写口子只碰登记成「指着别的条目」的 `<T>.guid` 那几种，和怎么分三种不打架。
- **施工单第十六节第 1 刀的对照**：在 f2f6db5d 上量村子、城（全存、改一处再存、读、大小、行数），刀 1 做完再量一遍，两份放在一张表里报。

## 三、「放成一份新文件」怎么表达（定稿第六节第 9 条）

这一层不存盘。会建新文件的动作（提出去；文件夹项目里从外面拿东西进来）的 `apply` 结果里带 `create: NewFile[]`：

```text
NewFile = { path: 家里的身份, folders: 要先建的文件夹（从外往里）, file: 内存里一份新建、没存过的 ProjectFile }
```

- **世界在写好之前把它当成已经在**：`file(path).state = "new"`，链接它的地方展开出它里面的东西，不是占位；`pending()` 列出来。
- **调的人的顺序**（app 一处做，写进流程图）：① 对 `folders` 逐个 `files.ensureFolder`；② `NewFile.file.save({ sink })`，把字节作为新文件写进家（地址被占了 = 停，告诉世界 `abandoned`）；③ 告诉世界 `written(path, source)`，世界把它换成真的来源、`state = "here"`；④ 这时才存能改的那份。顺序反过来，能改的那份在盘上就指着一份还不存在的文件。
- **没写成**：`abandoned(path)` → 链接它的地方变成断的（`no-file`），看得见；能改的那份里那一步还在，人可以撤销。
- **数据层的现成的够不够**：`ProjectFile` 能在内存里新建、加定义、存盘（`addDefinition` 等，`save({ sink })`），够；新文件里的货架、来历行、口岸块要刀 1 的新接口。
- **名字**：新文件叫什么、撞名怎么办（默认用那样东西的名字做主干，撞了加尾巴，用同步库导出的 `withStemTail`），由世界在 `prepare` 时问口子定好，写进计划〔待定 Q11〕。
- **撤销**：提出去那一步撤销了，已经写出去的新文件留在盘上（只写新文件、不删文件）；还没写出去就撤销了，世界把它从 `pending()` 里拿掉〔待定 Q12〕。

我想加一道守卫：app 的存盘路径里，世界的 `pending()` 不空时不存能改的那份（报清楚还有几份没写出去）。这是 app 层的事，刀 7 一起做〔待定 Q12〕。

## 四、场景各落在哪一刀，每一刀多大

### 4.1 定稿的二十二个场景

| # | 场景（简） | 刀 | 说明 |
|---|---|---|---|
| 1 | 文件改名，一千个部件变占位；改一行地址全回来，部件块一字节不变 | 4 显示、6 验收 | 断的显示在 4；改一行 = 重新指定，在 6 |
| 2 | 二十份经项目文件拿椅子，椅子挪了，改项目文件一行，二十份都好 | 6 | 跟到底在 4；货架指 alien 在 1 |
| 3 | 根目录两份散着的文件，默认嵌入，删了另一份照样完整 | 6 | |
| 4 | 嵌入的想直接改 → 拒，说先换成追加 | 1 拒、6 说明 | 落定时拒在 1；带说明的拒在 6 |
| 5 | 那边改了点更新，GUID 不变、部件不动 | 6 | |
| 6 | 单文件项目里同一样嵌入两次只有一份 | 6 | |
| 7 | 三十份要外面同一把椅子，项目里只一份、三十份链接它 | 7 | 文件夹项目的口岸 |
| 8 | 整个城拷到别处，没有断的 | 4 | |
| 9 | 东区挪到城外：里面不断，伸出去的断了、数得出 | 4 | |
| 10 | 别处放一份同名文件，谁都不变 | 4 | |
| 11 | 地址走出家 → 拒 | 1 写法、4 换算 | |
| 12 | 扫一百份文件只读开头 | 1 量、6 验收 | 头的放法和读法在 1 |
| 13 | 两份的货架互相摆着对方拿的 → 停下标断 | 4 | |
| 14 | 帮我找：两份都有，都列 | 6 | |
| 15 | 帮我找找不到：不按名字给候选 | 6 | |
| 16 | 提出去椅子，木头墙也在用 | 7 | |
| 17 | 一个文件夹两份项目文件：照样是根，标着门面说不清 | 4 | |
| 18 | 改项目文件的后缀：地址断了看得见，改回来全好，没字节被改 | 4 | |
| 19 | 强制删被三个材质用着的贴图，先列名单、删后断、撤销全回 | 3 | |
| 20 | 链接 → 嵌入 → 追加，GUID 一直不变、部件不动 | 6 | |
| 21 | 手把来历改成嵌入、口岸里没有内容 → 自检标出 | 1 | |
| 22 | 拿一样没上架的：拿得成，标着不在架上 | 6 | |

### 4.2 设计稿第十节第 1 到 17 条

| # | 场景（简） | 刀 |
|---|---|---|
| 1 | 方块做成组件、再摆十一份，改一处十二处变 | 2 展开、3 动作 |
| 2 | 其中一个变成独立的，记着从哪拷的 | 3（来历行在 1） |
| 3 | 四个轮子 × 十辆车 = 五十个物体，改左前轮十个都动 | 2 |
| 4 | 删光十二个部件：定义成孤儿，清掉连几何没了，撤销回来 | 3 |
| 5 | 房子里摆门，删光摆房子的部件，两个都是孤儿 | 3 |
| 6 | 甲摆乙、乙再摆甲 → 拒 | 3 |
| 7 | 世界文件引用三个区，进乙里改，甲丙看得见改不了 | 5 |
| 8 | 库另存一份改成关卡，再引用原库的椅子，关卡里没有重复的 GUID | 6 |
| 9 | 两份用同一个外来的材质，在老家改颜色，两份都变、两份没写 | 5 |
| 10 | 跨文件的定义绕回来：停下标出，不卡死 | 4（文件里的绕回在 2） |
| 11 | 按值粘带木头的椅子两次，马后炮列同名，选用已有的只剩一个 | 8 |
| 12 | 跨项目粘摆着外来定义的部件，不依赖原项目的文件 | 8 |
| 13 | 外来的定义变成自己的（= 换成追加），部件不变、GUID 不变 | 6 |
| 14 | 定义上造价 100，一个部件上 120，部件上明写没有的读到没有 | 3 |
| 15 | 从有毛病的文件复制来粘：不粘、说明原因，这份照样存得回去 | 8 |
| 16 | 两台机器同样的命令串（含旋转），每一块校验值一样 | 3（随机跑在 9） |
| 17 | 改了一个定义的几何再展开，没受影响的句柄不变 | 2 |

### 4.3 每一刀多大，哪里该再切

粗估，单位是「改动的行数（实现 + 测试）」，照第 2 集几刀的经验估，偏差可能有一倍。

| 刀 | 内容 | 粗估 | 建议 |
|---|---|---|---|
| 1 | 数据层照契约 11 + 对照 | 大：1500–2200 | **切成三段**：1a 表和规矩（`imports` 换掉两张表、地址写法、货架指 alien、契约号、22 份重出）；1b 头（列的排法、`readHead`、三种尺寸量、对照表）；1c 口岸块（新块种、`embed_block`、写口关着、`replaceEmbed`、三条自检、场景 21） |
| 2 | 展开 + 句柄 + 增量 + 树走法对照；`expand.ts` 新格式那一半搬进 test/ | 中：800–1200 | 不用切 |
| 3 | 属性 + 文件里的原子动作 + 强制删 + 谁在用（文件里的一半） | 大：1200–1800 | **切成两段**：3a 属性 + 七个原子动作；3b 四个组合的 + 强制删 + 谁在用 |
| 4 | 家和项目、地址、读别的文件、三种状态、跟到底、跨文件绕回 | 中到大：1000–1500 | 不用切；内存里的假家先做（后面几刀都用） |
| 5 | 看和改：根和能改的、进去改、锁、换的时候拒、活的 | 中：500–800 | 不用切 |
| 6 | 三种拿法 + 更新 + 重新指定 + 帮我找 + 谁在用（项目的一半）；改写口子先单独提交 | 最大：2000–3000 | **切成两段**：6a 改写口子 + 拿（三种）+ 换拿法 + 单文件项目的口岸；6b 更新 + 重新指定 + 帮我找 + 谁在用（项目） |
| 7 | 提出去 + 文件夹项目的口岸 + 要新建的文件 | 大：1200–1800 | **切成两段**：7a 要新建的文件那一套 + 文件夹项目的口岸；7b 提出去（依赖一起走、别处在用的原地变链接） |
| 8 | 粘贴 | 大：1200–1800 | 不切也行；施工单第十节那张按目的地分的表本身就是一刀的骨架 |
| 9 | 随机、规模、22 份 | 中（多是测试）：600–1000，跑得久 | 规模那一档（两万个部件的城、拆成十份）先问机器空不空 |

## 五、这一刀里我查过、没问题的

- 存盘顺序已经是「清单 → 公共块 → 别的」（`project-file.ts` 第 753 行），头不用改顺序。
- zip 本地头写着大小，没有数据描述符（`zip.ts` 第 217–224 行），从头往后走得通。
- `ZipReader.readPrefix`、`ZipCodec.inflateRawPartial` 现成，只解公共块的开头已经在用（`reader.ts` 第 518 行 `_head`）。
- 转换工具没有写 `foreign`、`copied_from` 的地方（`grep` 过 `tools/convert-legacy/`）。
- 代码里真用到 `foreign`、`copied_from` 的只有 `lib/file-format/schema.ts`、`rules.ts` 和四个测试文件（`file-format-attacks`、`file-format-guard`、`file-format-random`、`file-format/official-check`）；`reader.ts`、`project-file.ts`、`block-codec.ts` 只在注释里提到。`src/` 里没有。刀 1 改得完。

## 六、没做的

- 这份 .h 没有编译过（只是提案）。刀开工时照它写，形状变了回写这一份（家规「API .h」）。
- `Placement`、`PartPatch`、`PlanSummary` 的字段没列。
- 粘贴（刀 8）的接口没写进 .h：施工单第十节已经写得很细，等刀 8 开工前单独出一份。

## 七、要统筹定的

清点里带过来的（清点第 1、3、4、5 条；第 2 条是我写错了，已更正，定稿 3.1 写了）：

- **Q-清1 项目文件能不能只叫 `.catsupproject`、前面没有名字**：按同步库现在的规矩，这样的文件算隐藏的、不算文档，图库里看不见。推荐规定前面必须有名字。
- **Q5（清点第 3 条）读别的文件时碰到加密的**：头读不了（拿到的是密文）。推荐这一集一律当「读不了」显示成断的（原因 `unreadable`，写明是加密的），不去要密码。
- **Q-清4 文档种类表里 `container` 填 `raw` 还是 `zip`**：推荐 `raw`，只用一种读法（我们自己的 zip 读法）。
- **Q-清5 图库里「新建文件夹」「挪文件夹」做不做、排在哪**：不做，iPad 上造不出文件夹项目。

这一份新冒出来的：

- **Q1 嵌入的东西也写 `as` 吗**：契约 11 第 3 条说只有链接写。推荐三种拿法都写：头里就看得出种类，查「部件摆的是不是定义」不用先装口岸块。
- **Q2 嵌入的东西住在哪一块**：推荐身份和来历在公共块、内容在口岸块（新规矩：一行内容挂在口岸块的占位行上）。另一种是住在口岸块、公共块放占位，那样「按 GUID 找」要多找一处。
- **Q3 口岸块按什么分**：推荐按来源文件一块；另一种是一样一块。
- **Q4 头里要不要带名字**：从别的文件挑东西时，要不打开那份文件就列出架上东西的名字，`name` 就要排进头。
- **Q6 戳和封条算什么**：推荐都按一样东西算内容（资源行的值 + 它带的块的戳），记号按文件显示。这比定稿第六节第 3 条「那边那份文件一存盘就亮」少吵，但改了那句的意思。
- **Q7 「项目里」扫的范围**：谁在用、帮我找、文件夹项目的口岸找来历一样的，扫的是最外面一层项目的文件夹树（一层一层 `list`，同步库没有一次往下列到底的接口）。帮我找另外可以选「家里」（定稿 3.8）；家很大时要不要先报份数再扫。
- **Q8 地址只差大小写**：OneDrive 和 Windows 的本机文件夹不分大小写。推荐世界在比「是不是同一份文件」时按口子说的算（口子加一个 `same(a, b)`），文件里写的字照旧不改。
- **Q9 同一份文件里抄出来的那一行来历，`how` 写什么**：推荐 `append`（它就是自己的东西，多一行来历）。
- **Q10 契约号升到 5、不留读 4 的路**：契约 4 的文件只在测试里有。
- **Q11 新文件的名字**：推荐用那样东西的名字做主干，撞名加尾巴；放在 `imports/` 文件夹里（定稿 3.6 的默认）。注意项目里的 `imports/` 文件夹和包里的 `imports/` 是两回事，名字一样，界面上要分得开。
- **Q12 新文件和撤销、存盘的先后**：撤销提出去时，已经写出去的新文件留着；还没写的从待写里拿掉。app 存能改的那份之前，待写的不空就不存。这两条都要统筹点头。

## 八、刀 2 第一步：索引模块（提案；施工单第二十四节，只写不做）

> 名字照施工单第二十五节的改名写（`uv_layout` → `uv_set`、`layout_slot` → `uv_slot`、`face.layout_slot` → `face.uv_slot`）：这一节写的是改名之后的样子。
> added 2026-11-18 by Claude Opus 5.5（Catsup小弟）；as-of foundation-1 237de54c（刀 1c 收下、`rows` 那一条并完之后）
> 要求出自施工单第二十节第 2 条：住在 `lib/undo-tables`，和「被几处指着」「空位」一处；跟着每次写改；只答三个问题；第二问是第三问的特例；时间和内存只跟实际有的行数有关；一步里改索引只跟碰过的格子有关；撤销、重做、退回跟着走；读回之后和从头建的一样。
> 这一节的数都是 237de54c 上量的（脚本在我的草稿目录，不进仓；怎么量的写在 8.8）。

### 8.0 一页看完

1. **三问 = 三个方法**：`rowOf(guid)` 这个身份在第几行；`under(row)` 这一行名下有什么；`referrers(row)` 谁指着这一行，按表、按栏分开。`under` 就是 `referrers` 里 `entity` 那一栏的几组（属性表、明细、人挂在身份上的表都是这一栏），不另建。
2. **一个机制**：每个被指着的行挂一串「组」，一组 = 某一栏里指着它的那几行。逻辑上是「每一栏一张反过来查的表」，物理上不按栏开数组：给每一栏开一个和身份表一样长的头数组，就是「栏数 × 身份数」，正是第二十节不许的那种乘积。
3. **只有一个口子**：所有引用的变化本来就走 `Table._adjust`（写格、成批写、活着翻面、撤销重做退回取消的对调），只有 `_setActive`（整栏加上 / 拿掉）绕过去直接改 `_rc`，并进来。索引在 `_adjust` 里跟着 `_rc` 一起改，撤销记录里不多存任何东西。
4. **跨块在 file-format 拼**：块里按行号，块和块之间按 GUID 经占位行，所以「这份文件里谁在用它」= 每块 `rowOf` 一次再问 `referrers`。现在两条路各一份 `usersOf` / `linksOf`，合成一份。
5. **只读的路**用同一组问法（`BlockView` 加这几问），背后是一份解开时建一次、不再变的冻结索引；不碰 `lib/undo-tables`。
6. **file-index 那几张整张重建的表全部退役**，改成直接问；`_usedCodes`（几何，按块的记号）和没装的块读过的名单留着。
7. **现在的两处平方都出在这里**：一步里加 4000 个定义 6.4 秒（每加一个都整张重建文件索引）；城里改一个材质的名字，落定要 4.1 ms，几乎全花在查槽（common 一变就整张重建、每个定义的槽都比一遍）。

### 8.1 三问的签名

能改的那边（`lib/undo-tables`，`Table` 上；三问都只在一块里面答）：

```ts
/** 第三问的一组：本块里 table.column 这一栏中指着这一行的行（行号从小到大）。 */
export interface RefGroup {
  readonly table: string;
  readonly column: string;
  readonly rows: readonly number[];
}

class Table {
  /**
   * 第一问：本表（带 GUID 的表）里写着这个 GUID 的那一行（活着的；占位行也算，它是活着的行）。没有 = -1。
   * 这一步里暂时有两行活着的写着同一个 GUID = 抛 DuplicateGuidError（落定会拒，〔待定 QI-2〕）。没有 GUID 的表 = 抛。
   */
  rowOf(guid: Guid): number;
  /**
   * 第三问：本块里谁指着这一行，按栏分组。只算活着的行（和 refCount 同一个口径：各组行数加起来 = refCount(row)）。
   * 先后：表照块里的声明先后、栏照表里的列的先后、行号从小到大（问的时候排；〔待定 QI-5〕）。没人指着 = []。
   */
  referrers(row: number): readonly RefGroup[];
  /** 第三问只问一栏：table.column 里指着这一行的行，从小到大。属性表的 entity 那一栏最多一行。 */
  referrersIn(row: number, table: string, column: string): readonly number[];
}
```

两条路共用的问法（`lib/file-format/rules.ts` 的 `BlockView` 加四样，不碰 `lib/undo-tables`）：

```ts
interface BlockView {
  // …现有的 size / rows / num / has / text / guid / absent / grid 不变
  /** 第一问。 */
  rowOf(guid: string): number;
  /** 第三问。 */
  referrers(row: number): readonly RefGroup[];
  referrersIn(row: number, table: string, column: string): readonly number[];
  /** 第二问 = referrers(row) 里 column === "entity"（ENTITY_HOOK）的那几组：哪几张属性表的行、哪几张明细的哪几行、人挂在它上面的表的行。 */
  under(row: number): readonly RefGroup[];
}
```

`under` 在 `rules.ts` 里写一次（过滤），两边不各写一份。`RefGroup` 的类型也在 `rules.ts` 里定一份，能改的那边的 `Table.referrers` 返回的东西长得一样，`blockView(p)` 直接转过去。

### 8.2 里面怎么放

每块各管各的（块和块之间没有行号引用）。三样东西：

| 放在哪 | 是什么 | 多大 | 什么时候开 |
|---|---|---|---|
| 被指着的表（实际上就是每块的 `entity`） | 头：每行一格，指着这一行的第一个组 | 4 B × 这张表的容量 | 和 `_rc` 同生同长（`_rc` 本来就只在被指着的表上开） |
| 同一张被指着的表 | 组的池：一组 = （被指着的行，哪一栏）→ 第一行、几行、同一行的下一组；空了的组进空位链 | 16 B × 实际出现的（行，栏）对 | 用到才长，翻倍长 |
| 引用的那一栏（源） | 链：同一组里的上一行、下一行。一行在一栏里最多指一个目标，所以节点就是源行号本身，不另开池 | 8 B × 源表的容量 | 这一栏第一次有值时才开 |

- **问的代价**：`referrers(row)` = 走这一行的组（个数 = 指着它的不同栏数，有上限）+ 组里的行；`referrersIn` = 找到那一组再走；`rowOf` = 一次 Map 查。
- **改的代价**：接一条 / 拆一条 = 找组（扫这一行的组）+ 链上 O(1)。
- **GUID → 行**：每张带 GUID 的表一个 `Map<string, number>`，键就是表里那一格的同一个字符串，不拷。同一步里暂时两行同 GUID 时，多出来的那几行记在另一个小 Map 里（平时是空的），`rowOf` 见到它就抛。
- **空的表、没有值的栏：什么都不开。** 不按栏开头数组，所以一栏只有三个值（比如 `in_layer.layer`）也只花三个节点和几个组，不花一个身份表那么长的数组。

估算（实数见 8.8）：城那一档装着 common 和场景那块部件，活着的行 9.3 万、身份 2.6 万、引用格 11.2 万、（行，栏）对 7.0 万；照上表、容量按 1.5 倍算，反查的部分约 3.1 MB；村约 0.44 MB。GUID 表另算（实现后实量）。作对比：现在每次整块检查临时开的 `propertyIndex` = 每张表一个身份表那么长的数组，城的部件块一次约 31 × 2.3 万 × 4 B ≈ 2.9 MB，查一次开一次。

### 8.3 怎么跟着写走

- **一个口子**：`_adjust(c, before, after)` 加上源行号 → `_adjust(c, row, before, after)`，里面三件：改 `_rc`（照旧）、拆旧链、接新链。今天会改引用的地方都已经经过它：`_writeCell`（`set`、`addRow`）、`setMany`、活着翻面（`_preRow` / `_postRow`）、`_swapCells`（撤销、重做、退回、取消都是对调）。唯一的例外 `_setActive`（整栏加上 / 拿掉，`addColumn` / `removeColumn` 和它们的撤销 `_swapStructure`）现在直接调 `_rcAdd`，改成逐格走 `_adjust`，代价照旧是那一栏的行数。
- **GUID 表**挂三处：身份那一格的写（`_writeCell`；`set` 能改身份那一格）、对调（`_swapCells` 对身份那一栏）、活着翻面（`_postRow`）。
- **撤销、重做、退回、取消**：都走上面的对调，索引跟着格子改；撤销记录里不多存任何东西（索引是格子的影子）。
- **一步里只动碰过的格子**：每碰一格引用 = 一次拆、一次接；每翻一行 = 这一行的每个引用栏各一次。和这一步碰了几格成正比，和表多大无关。
- **一步里加一整块带行的表**（`addLoadedBlock`，刀 1c 加的口子）：`_buildLoaded` 里和装载走同一条路，建这一块自己的索引（行号 0..n-1 全活着，逐栏逐行接一遍）。块和块之间没有行号引用，别的块的索引一格不动。撤销 = 整块对象离开文档，它的索引跟着走；重做 = 同一个对象回来，不重建；取消、退回 = 扔掉。`removeBlock` 同理。代价 = 那一块的行数，只一次。
- **装载**（`loadBlock`）：`_recountRefs` 那一步改成逐格接链（顺带数出 `_rc`），和写的时候用同一个 `_link`，不另写一套批量建法；批量的「从头建」只留给自检和只读的路（8.4、8.6）。
- **这一步碰过的被指着的行**：索引在 `_adjust` 里顺手记一份（被指着的行，哪一栏），按代清空，和撤销的日志一样。落定前查槽要用它找换了主人的槽的**旧主人**（8.5 第 5 条）。

### 8.4 自检：和从头建的比

- **从头建**：冻结的那种。按目标行计数 → 前缀和 → 按栏的先后、行号从小到大填（和只读的路同一份代码，8.6）。
- **比什么**：每个被指着的行的组（栏、行的集合）一样；组里行数加起来 = `_rc[row]`；GUID 表和活着的行一一对上，没有多的，没有漏的；表里没有的 GUID 查出来是 -1；空位链里的组都是空的，没有组挂在两处。
- **什么时候比**（〔待定 QI-4〕，下面是推荐）：
  - `Doc.selfCheck()`：整份比（测试用）。
  - 开发检查（devChecks）开着：装载完、一步加带行的块之后整块比；每一步结束（落定、撤销、重做、退回、取消）只比这一步碰过的被指着的行（8.3 最后一条那份记录），代价跟着碰过的走。
  - 开发检查关着（正式运行）：不比。重复的 GUID 是文件本身的毛病，现在装载时的 `blockSelfCheck` 已经查（dup-guid），照旧。
  - 随机测试：`lib/undo-tables` 现有的随机测试，每一步之后整份比一次（测试里贵一点没关系）。
- **弄坏验收**（实现那一刀交）：故意弄坏这几处各自都要有红：`_setActive` 不走口子；对调不走口子；身份那一格改写不挂；翻面不挂；加带行的块不建；装载漏接一栏；空了的组不进空位链。

### 8.5 现在散着的每一样换成什么

| 现在 | 在哪 | 换成 | 还留表吗 |
|---|---|---|---|
| 1. 检查时临时建的属性下标表 `propertyIndex` + `hasProp` + `rowOf(ix, …)` | `rules.ts`：`checkBlock`、`definitionHomes`、`livingKind`、`findOrphans` | `v.referrersIn(e, 表, "entity")`、`v.under(e)`。「一样东西两行」= 那一栏查出两行以上 | 不留，删掉 `propertyIndex` |
| 2. 身份是哪一种（`commonIndex`） | `file-index.ts`，每次 common 的记号变了整张重建 | `kindOf(v, g)`：`rowOf` + 看五张资源表 + 来历，直接问 | 不留 |
| 3. 定义的老家（`definitionHomes`） | 同上 | `homeOf(v, g)`：`part_block` 是自己，`lives_in.block` 那一行的 GUID，直接问 | 不留 |
| 4. 槽的代号（`slotCodesIn`） | 同上 | `slotsOf(v, g)`：`under` 里 `material_slot` / `uv_slot` 那几行的 `code`，直接问 | 不留 |
| 5. 来历（`importsIn`） | 同上 | `importOf(v, g)`：`imports` 那一行，直接问 | 不留 |
| 6. 口岸里的内容（`embedContents`、`ports.content`、`portContent`） | 同上 | 每个口岸块各问 `rowOf`（口岸只会整块换、个数少）；`portResolver` 改成「先问口岸那一块，再问 common」 | 留读不懂的口岸那一小份名单（只在口岸块进出时变） |
| 7. 块的名单（`fileRows` → `blocks`） | 同上 | 拆成两样。问「某一块在不在、路径、归哪个口岸」（`block(id)`、`isLoaded`、`_portOf`）= 直接问主人那一行（`blockOwner(id)` → `rowOf` → 带 `file` 的那一行）。要整份名单（列块、存盘、扫名单、孤儿）才现算一遍，代价 = 块数 | 不缓存（〔待定 QI-6〕） |
| 8. `fileIndex()` 和 `_fileIndex` 的键（common 的记号 + 每个口岸是谁） | `project-file.ts` | 整个退役；`resolverFor` 改成几行直接问 | — |
| 9. `refRow` 从头比 | `project-file.ts` | `rowOf(g)`，-1 才加占位行 | — |
| 10. 删东西时找挂着的行（`hookedRows`、`_hooksOf`） | `project-file.ts` | `under(row)`（程序的表、人的表一起，都只看 `entity` 那一栏） | — |
| 11. 落定前查槽和代号（`_slotCommitCheck` → `_slotProblems`） | `project-file.ts` | 只看这一步碰过的，下面细说 | 留 `_usedCodes`（面上用了哪些代号，按几何块的记号存着，本来就跟着改的块走） |
| 12. 谁在用它、一块用到了谁（`usersOf` / `linksOf`，两条路各一份） | `reader.ts`、`project-file.ts` | 8.7 | 留没装的块读过的名单（只读路的 `_scanned`，来源不变） |
| 13. 删定义前查「还有没有人用」 | `project-file.ts`（约 780 行起） | 同 8.7 的拼法，不再给每个装着的块现算一遍 `blockLinks` | — |
| 14. `blockView(p)` 每次新建、`rows(n)` 现扫活着的行 | `project-file.ts` | 三问直接转给表；`rows(n)` 只给整块检查用 | — |

**第 11 条细说：落定前查槽只看这一步碰过的行。** 要查的定义 =
① 这一步里 `material_slot` / `uv_slot` 的 `entity` 那一栏指着的人变了的定义行（8.3 最后那份记录，新旧两个主人都在里面）；
② 这一步里 `code` 变了的槽行的主人；
③ 这一步里 `definition` 那一行的 `kind`、`file` 或活着变了的；
④ 这一步加进来、换掉的几何块的主人；
⑤ 这一步进出的口岸块里的定义。

每个要查的定义：几何装着 = 面上用的代号（`_usedCodes`）对现在的槽，找不到 = `slot-code-missing`；没装 = 来源里的槽减现在的槽，少了 = `slot-removed-unloaded`（来源那一边问只读路的冻结索引，也是直接问）。②③④ 要 `Doc` 把这一步的变动清单（`changes.ts` 那一份，落定时本来就算）先交给上层的落定前查：`commitCheck(blocks, changes)`（〔待定 QI-3〕）。存盘时那一次（自上次存盘以来动过的块）算整块检查，照旧按块查，只是槽改成直接问、不再整张重建。

记着、这一刀不修的（第二十四节）：`slot-removed-unloaded` 报的表名写死成 `material_slot`；`_usedCodes` 卸下、删掉时不清。实现时碰到那几行顺手改。

### 8.6 只读的路

- 解出来的块不会变：**第一次问三问时建一次冻结的索引**，跟着解出来的块存着。被指着的表每行一段（段起点数组 = 身份数 + 1），所有引用格两个数组（哪一栏、哪一行），段里按栏的先后、行号从小到大；GUID 表一起建。内存和能改的那边一样，只跟行和引用格走，不按栏开数组。
- **两条路共用同一组问法**：都是 8.1 的 `BlockView`。能改的那边 `blockView(p)` 转给 `Table`；只读这边 `decodedView` 转给冻结的索引。`rules.ts` 的规矩、8.5 那几样直接问、8.7 的拼法都只认 `BlockView`，写一份。
- **「从头建」只写一份**：放在一个谁都不 import 的小模块里，推荐新开 `lib/ref-index/`（纯函数，零 import；冻结地建、两份比）。只读的路拿它当索引，`lib/undo-tables` 的自检拿它当对照。要改两处守卫的名单（〔待定 QI-1〕）。不行的话退一步：两边各一份（约 50 行），再加一个测试，拿同一份数据逼两份答得一样。
  - **统筹定了（施工单第二十六节 QI-1）：不开新库。** 冻结的索引住 `lib/file-format/frozen-index.ts`（只读的路用；不 import `lib/undo-tables`，守卫 ⑤ 照旧）；`lib/undo-tables` 的自检用自己的笨办法从头数（`Table._ixSelfCheck`：按每栏的 `_contrib` 逐格数一遍，再和链上的逐行比），不借这一份。两份答得一样由 `test/file-format-index.test.ts` 拿同一份字节逐行对拍。（edited by Claude Opus 5.5 2026-11-18，第 ② 段落地）
- 一致性测试：同一份字节，装载进能改的那边和只读打开，三问对每一行答得一样（加进现有的「两条路答得一样」那组测试）。

### 8.7 跨块：这份文件里谁在用它

- 块里按行号，块和块之间按 GUID 经占位行。所以「谁在用 g」= 对每一块：`r = rowOf(g)`；`r ≥ 0` 就问 `referrers(r)`，挑「算用」的组：
  - common、口岸块：程序认识的引用栏（`REF_COLS`，和现在 `blockLinks` 数的一样）；不含 `entity` 那一栏（那是挂在它名下的，不是用它）；人的表的引用不算（第三十九节第 4 处）。
  - 存部件的块：指着占位行的 `part.of`、`in_layer.layer`；`part.in` 不算（那是「在它里面」，第四十节第 8 处）。
  - 几何、贴图的块不指着外面（施工单第十八节）：用材质靠的是 common 里那个定义的槽的明细，已经在 common 的答案里。
- 没装的块：照旧用读过的名单；没读过 = `complete: false`。
- **在 file-format 拼，写一份**：一个函数（推荐放 `file-index.ts`），参数 = 块的名单 + 「这一块的 `BlockView`，或者读过的名单」。`ProjectFile.usersOf`、`ProjectReader.usersOf`、删定义前那一查都调它；现在两边各一份的 `usersOf` / `linksOf` 合成一份。
- 代价：块数次 Map 查，加上用着它的那几行；不再每问一次把每个装着的块的引用全数一遍。
- 孤儿（`findOrphans`）本来就是整份文件走一遍的问题，照旧整份走，只把里面的 `propertyIndex` 换成直接问。

### 8.8 验收和要报的数

现在（237de54c）量的。每一行写了怎么量；实现之后用同样的办法再量一次，前后一起报：

| 量什么 | 现在 | 要做到 |
|---|---|---|
| 一步里加 N 个定义（kit 的 `addMesh`：每个 30 面、一个材质槽、住在场景里；同一步，最后落定） | 500 个 175 ms；1000 个 525 ms；2000 个 1.69 s；4000 个 6.36 s。3000 个按四分之一累计：370 / 1091 / 2234 / 3742 ms = 平方。剖：每加一个，`addDefinition` 先问 `resolve(livesIn)`、`homeOf(livesIn)`，两问都整张重建文件索引（约八成时间）；`refRow` 还从头比 | 线性：3000 个的每个四分之一用时差不多（最后一段 ÷ 第一段 ≤ 1.3）；4000 个 ÷ 2000 个 ≤ 2.2。另报 `file-format-scale` 的造城前后 |
| 城这一档改一个材质的名字，这一步落定多久（3000 份几何各带一个槽、40 个材质、200 个组；300 次取中） | 几何都装着 4.1 ms；存盘再打开、几何都没装 2.5 ms。剖：98% 在 `_slotCommitCheck`——common 一变就整张重建文件索引，再把每个定义的槽和来源比一遍 | 和定义个数无关：村、城两档都 < 0.1 ms |
| 索引占多少内存（村、城两档，装着 common 和场景那块部件） | 还没有。按 8.2 的结构估：反查的部分村 0.44 MB、城 3.1 MB | 实现后用 heap 快照只量索引的对象（不量整个进程），报两档；不超过估算的 1.5 倍。GUID 表单列 |
| 装载之后建索引花多久 | 草稿里冻结地从头建：城 8 ms（全部引用栏）+ GUID 表 4 ms；村 4 + 0.8 ms。现在装 common 24–32 ms、场景那块部件 9–11 ms | 每块装载多出来的 ≤ 现在那一块装载时间的一半；报两档每块多出来的毫秒 |

第 ② 段之后实测（edited by Claude Opus 5.5 2026-11-18；量的脚本当时没进仓、已删（第三十九节之前的做法），造法同 `test/file-format-scale.ts` 的村、城两档，图换成 64 字节）：

- **内存**（装着 common 和场景那块部件；量法 = 把装好的块里头、组池、前后链三样数组的字节数加起来，再把它们置空、强制回收，看 `arrayBuffers` 少了多少，两样对得上）：
  - 村：反查 0.379 MB（头 0.017 · 组池 0.250，用着 0.156 · 前后链 0.111）= 估算的 0.86 倍；GUID 表 4495 条，回收后堆少 0.164 MB（约 38 B / 条，键和表里那格是同一个字符串）。
  - 城：反查 2.209 MB（头 0.101 · 组池 1.250，用着 1.062 · 前后链 0.858）= 估算的 0.71 倍；GUID 表 26482 条，堆少 1.030 MB（约 41 B / 条）。
  - 「被几处指着」那一列（`_rc`，索引之前就有）村 0.017、城 0.101 MB，不算在上面。
  - 只读那边的冻结索引（同一份字节解开那两块）：村 0.128 MB、城 0.958 MB。
- **装载多出来的**（给装载时接引用的 `_recountRefs` 和填表的 `Table._load` 包一层计时，改前 = da6fce4b 的父提交，同一个脚本，9 次取中位，两轮一样）：村 common +0.9 ms、村场景部件块 +1.1 ms；城 common +1.8 ms、城场景部件块 +10.3 ms（其中约 8.5 ms 是填 GUID 表，约 2.3 万行）。整块装载同一个脚本量（改前三轮中位）：村 common 6.6 ms、村部件块 16.5 ms；城 common 9.9–13.6 ms、城部件块 92–102 ms。多出来的最多占一成多，在「一半」以内。表里「现在」那一列的 24–32 / 9–11 ms 和这次对不上（那是另一个量法），这次以同一个脚本前后比为准。
| 加报：城里问一次「谁在用这个材质」 | 现在每问一次把每个装着的块的引用全数一遍（实现前补量） | 和文件大小无关，只跟块数和用着它的行数走 |

测试：随机测试里每一步之后整份比一次（8.4）；8.4 的弄坏清单每处都要有红；23 份真文件转出来逐字节和改前一样（索引不改存盘的字节）；全套照旧。

实现分四段，每段自己能测、能交：① `lib/undo-tables` 里的索引 + 自检 + 随机测试（不碰 file-format）；② `BlockView` 的四问 + 只读的冻结索引 + 共用的从头建；③ file-format 照 8.5 第 1–14 条逐样换，每换一样对拍 23 份、量一次规模；④ 落定前查拿变动清单，查槽只看碰过的。这一刀只到索引；展开（一份文件里的展开）排在它后面，层的对照（总账 1.173 / 2.195）不在刀 2 里。

### 8.9 要统筹定的（这一节新冒出来的）

- **QI-1 共用的「从头建」放哪**：推荐新开 `lib/ref-index/`（零 import），改两处守卫的名单（lib/file-format 许 import 的库多一个；lib/undo-tables 第一次 import 仓里另一个库）。另一种：两边各一份 + 一个对拍测试，守卫不动。
- **QI-2 同一步里两行活着的写着同一个 GUID**：现在落定不拒，只有自检和装载报 dup-guid。推荐：`rowOf` 遇到就抛（问的人有毛病）；落定拒，新的 `why: "dup-guid"`，只看这一步碰过的身份格和翻过面的行。这是一处行为改变。
- **QI-3 落定前查多拿一份这一步的变动清单**：推荐落定时先算出变动清单（拒了就扔掉），连同碰过的块一起交给 `commitCheck`，改 `DocOptions.commitCheck` 的签名。只靠索引自己记的「这一步碰过的被指着的行」不够：槽的 `code` 变了，不经过引用。
- **QI-4 正式运行装载时比不比**：推荐只在开发检查开着时比（写和装载走同一条接链的路，加上随机测试）。另一种：每次装载都比，城那一档每次多 10–20 ms。
- **QI-5 答案的先后**：推荐对外一律按表的声明先后、栏的先后、行号从小到大（问的时候排，k log k）；链里的先后跟着改的先后走，不对外。另一种：对外不保证先后，要稳定的调用方自己排。
- **QI-6 整份块的名单不缓存，要的时候现算**（代价 = 块数，用的地方是列块、存盘、扫名单、孤儿，都不是一步里反复问的）：推荐。另一种：碰了那几张表（`definition.file`、`part_block`、`embed_block` 和它们的活着）才重算的缓存。

## 九、刀 2 第二步：展开（提案；施工单第三十节、第三十一节、第三十二节，只写不做）

> as-of foundation-1 52ba34e6 / 2026-11-18（第三十二节改稿）；9.12 第 2 段实现后照实现改了 9.2 / 9.3 / 9.11 / 9.13 几句（edited by Claude Opus 5.5 2026-11-18）。量的脚本 = `test/probes/bench-definition-graph.mts`（第三十九节起进仓，跑法见 9.11「怎么量」）；城的造法照第二十六节 `before.ts city` 那一档，另造一座「重复多」的城。
> 这一节取代第一节 .h 里「展开（刀 2）」那一段：那里的 `ExpandedObject[]` 是每个物体一个对象，第三十节第 2 条不许。

**第三十二节改稿改了什么**（统筹审的是 5fcb7264；这一稿逐条对第三十二节的六处和两句）：

| 第三十二节 | 改在哪 | 一句话 |
|---|---|---|
| 1 加、删部件跟着实例数 | 9.2、9.4 | 层池一个部件一格，格活着不挪；加 = 拿空格，删 = 还；一个定义的格用链连。不重建层、不排序、不搬段 |
| 2 行号活着不变，不自己压紧 | 9.1、9.2、9.4 | 孩子用「第一个孩子 / 下一个兄弟 / 上一个兄弟」连；空行进空位链；压紧只有 `compact()`，算全部行号变了。句柄 = 行号 + 这一行用过几次 |
| 3 `sync()` 交回变了的行 | 9.1、9.4 | 加的、没的、矩阵变了的、旗子或层变了的，四个成片数组，到下一次 `sync()` 前有效 |
| 4 物体数有上限 | 9.1、9.3、9.4 | `maxObjects` 必给；数的时候封顶；按层往下摆，放不下的那个物体标 `OVER_BUDGET`；`complete` 旁边报几个没展开、估计少了多少 |
| 5 一步开着时跟得上 | 9.4 末 | 退回的照发布收；写了没发布的，`sync()` 自己去拉（Doc 加一个只读的问法） |
| 6 一步改一万个不同的部件 | 9.2、9.4 | 格里存位置、旋转（3×3）、缩放三样，不存拼好的本地矩阵；哪张表哪一行变了只改那一样；不问索引 |
| 「这一层开没开」收成一处 | 9.7 | 一个小口子 `LayerSwitch`，以后挪到桌面状态只换它 |
| 别的文件里的定义自己带的层 | 9.7 | 这一刀当成没有层 |
| QE-1 `dispose` | 9.1、9.9 | 关了不再收、内存放掉；不关、不 sync 的攒的东西有上限（按格、按定义去重） |
| QE-3 次序没有意思 | 9.3 | 不排；对拍按部件路径对 |
| QE-4 | 9.5 | 已做 = 52ba34e6 |

### 9.0 一页看完

1. **交出去的单子是一张成片的表**：每个物体一行。每一行写着：摆的哪个定义、上一级物体的行、从层池哪一格摆出来的、12 个数的世界矩阵、旗子、一路传下来的层，加上几条链（第一个孩子、兄弟、同一格摆出来的、同一个定义的）。
   - **行号在物体活着的时候不变**。物体没了，行进空位链，下次再用。不会自己压紧；压紧只在调的人明着调 `compact()` 时做，算「全部行号变了」。
   - 句柄 = 行号加上这一行用过几次，拼成一个数；查行不用哈希表。
   - 路径不存，要的时候往上走出来。
2. **层池：一个部件一格，格在部件活着的时候不挪**。
   - 加一个部件 = 拿一个空格，删一个 = 还一个；一个定义的格用双向链连起来，不连成一段。
   - 格里存部件自己写的：位置、旋转（算成 3×3）、缩放三样分开存，加上层、藏、锁。不存拼好的本地矩阵，拼到算世界矩阵时现拼。
   - 部件在一层里的先后没有意思，不排。
3. **三条链，改一处时不扫世界**：
   - 定义的格链：这个定义那一层有哪些部件；
   - 格的物体链：这一格摆出来的所有物体（改一个部件的位置 = 走这条链）；
   - 定义的实例链：摆着这个定义的所有物体（往一个定义里加部件 = 走这条链，每个实例添一个孩子）。
4. **增量**：
   - 每次发布时收下变动清单，按清单改格里的数、做标记；花的时间跟着这一步碰过的格。
   - 一步开着、还没发布的写，`sync()` 自己去拉（9.4 末）。
   - `sync()` 只重算受影响的物体，交回这一次变了的行。
5. **物体数有上限**，调的人给。超了不崩、不卡、不静默：放不下的物体标 `OVER_BUDGET`，报得出有几个、估计少了多少。
6. **`Changes.referrers` 已做**（52ba34e6，9.5）。
7. **草样量的数**（5fcb7264 那一版的草样；这一稿改了结构，实现时重量，验收线在 9.11）：城里两万个物体，整份展开单件多 8.8 ms、重复多 3.3 ms（笨办法 72.5 / 47.0 ms）。

### 9.1 对外的样子（.h，取代第一节的那一段）

```ts
// ═════════════ 展开（刀 2）═════════════

/** 物体的句柄 = 行号 + 这一行用过几次 × 2^28（行号 < 2^28，次数 < 2^25，拼起来不超过 2^53）。会话里不复用、不回绕：
 *  一行用满 2^25 次就退休、不再进空位链（9.13 QE-5）。行号不是身份，句柄才是；compact() 之后句柄全换（9.4）。 */
export type Handle = number & { readonly __handle: unique symbol };
/** 定义号：这个 World 里每个（文件，GUID）一个小整数；会话里不变、不复用。 */
export type DefIndex = number & { readonly __defIndex: unique symbol };

/** flags 的位。VISIBLE / LOCKED 是一路传下来的结果（9.7）。后四个 = 这个物体的孩子不全：
 *  CYCLE 定义图里绕回来了；PLACEHOLDER 定义没到、断了；COLLAPSED 调的人收起来的（不补）；OVER_BUDGET 物体数到了上限、所以没展开（9.3），
 *  有了空的行就在那一轮末尾补上（9.4 第 7 步；第三十八节第 1 件）。 */
export const VISIBLE = 1, LOCKED = 2, CYCLE = 4, PLACEHOLDER = 8, COLLAPSED = 16, OVER_BUDGET = 32;

export interface ExpandOptions {
  /** 最多展开几个物体（含根）。必给，没有默认（第三十二节第 4 条）。 */
  readonly maxObjects: number;
}

/** 一个场景展开出来的单子。数组只读；长的时候换成新的数组（行号不变），所以每次 sync() 之后重新拿。 */
export interface Expansion {
  /** 把攒着的变动收进来（9.4），交回这一次变了的行。读单子之前调。 */
  sync(): SyncResult;
  /** 关掉：不再收变动清单，数组放掉；之后调什么都抛（QE-1）。 */
  dispose(): void;
  readonly disposed: boolean;
  readonly root: number;            // 根物体的行
  readonly rows: number;            // 数组的长度（含空着的行）
  readonly live: number;
  // ── 每个物体一行 ──
  readonly def: Int32Array;         // 摆的哪个定义（DefIndex）；空着的行 = -1
  readonly parent: Int32Array;      // 上一级物体的行；根 = -1
  readonly slot: Int32Array;        // 从层池哪一格摆出来的；根 = -1
  readonly matrix: Float64Array;    // 每行 12 个数：3×4 行优先 m[4i+j]，第 4 列是平移；世界坐标，米（和 tools/convert-legacy/expand.ts 一样）
  readonly flags: Uint8Array;
  readonly layer: Int32Array;       // 一路传下来的层（common 里那一层的 entity 行）；没有 = -1。它自己写的层问 partAt
  readonly firstChild: Int32Array;  // 没有 = -1
  readonly nextSibling: Int32Array; // 兄弟之间的先后没有意思（QE-3）
  readonly prevSibling: Int32Array;
  // ── 问法（都不扫整张单子）──
  handleOf(row: number): Handle;
  rowOf(h: Handle): number;                    // 没了 = -1
  definition(d: DefIndex): DefinitionInfo;
  /** 这一行是哪个部件，以及它自己写的层、藏、锁。根 = null。 */
  partAt(row: number): PartInfo | null;
  /** 部件路径：往上走出来，不存。 */
  path(row: number): string[];
  /** 摆着定义 d 的物体（实例链）。没有 = -1。 */
  firstOf(d: DefIndex): number;
  nextOf(row: number): number;
  /** 从这一格摆出来的物体（格的物体链）。没有 = -1。 */
  firstOfSlot(slot: number): number;
  nextOfSlot(row: number): number;
  /** 补齐这个物体缺的孩子（清掉 COLLAPSED / OVER_BUDGET；照上限，放不下的照样标）；收起来 = 放掉下面整枝、标 COLLAPSED。 */
  expandChildren(row: number): void;
  collapse(row: number): void;
  /** 压紧：只有这里会挪行。交回「旧行 → 新行」（-1 = 原来是空行），到下一次 sync() 前有效；之后行号、句柄全换。 */
  compact(): Int32Array;
  /** 没有 PLACEHOLDER（还没到的）、没有 OVER_BUDGET = true。 */
  readonly complete: boolean;
  readonly budget: {
    readonly max: number;
    /** 标着 OVER_BUDGET 的物体有几个。 */
    readonly overBudget: number;
    /** 按定义数一遍，估计少展开了多少个物体（封顶在 2^53 − 1，到顶 = 「至少这么多」）。现算，花的时间跟着定义和格的数，不跟着物体。 */
    missing(): number;
  };
}
export interface SyncResult {
  /** 四个成片的数组（复用的，到下一次 sync() 前有效）。一行在一次里只进每张表一次；先放掉又拿来用的行，removed 和 added 里都有（先看 removed）。
   *  moved / restyled 不重复列 added 里的行。 */
  readonly added: Int32Array;
  readonly removed: Int32Array;
  readonly moved: Int32Array;       // 世界矩阵变了
  readonly restyled: Int32Array;    // flags 或传下来的层变了
  /** 上一次 sync() 之后有人 compact() 过：上面四个不用看，整张单子重读。 */
  readonly renumbered: boolean;
  readonly stats: SyncStats;
}
export interface DefinitionInfo {
  readonly where: Where;
  readonly kind: "mesh" | "brep" | "empty";
  readonly geometry: { readonly file: HomePath; readonly block: BlockId } | null;   // 只给块的身份，不读字节
  readonly placeholder: AlienState | null;                                          // 还没到的、断了的
}
export interface PartInfo { readonly where: Where; readonly layer: Where | null; readonly hidden: boolean; readonly locked: boolean }
export interface SyncStats {
  readonly slotsAdded: number; readonly slotsRemoved: number; readonly slotsChanged: number;
  readonly objectsAdded: number; readonly objectsRemoved: number; readonly objectsMoved: number; readonly objectsRestyled: number;
  readonly pulledOpen: boolean;      // 这一次拉了开着的那一步（9.4 末）
  readonly lookups: number;          // 调了几次 referrerIn（9.4；一步改一万个时应是 0）
  readonly pulledTables: number;     // 这一次拉的单子里算了几张表（表的那一份 + 引用的那一份；9.4 末）。不随一步写了多少行涨：
                                     // 只写展开不看的块时是 0（第三十八节第 3 件：用计数守，不用计时守）
}

// World 上（取代 expand(): Expansion）：
//   expand(scene: string, opts: ExpandOptions): Expansion;   // 每个场景一个；层池几个场景共用（QE-1，统筹定了）

// ═════════════ lib/undo-tables 加两样（9.4 末、9.4「收单子」；第 1 段的 Changes.referrers 已做）═════════════
// Doc 上：
//   /** 一步开着时，这一段（开步或上一次退回之后）到现在的清单；不发布、不清记录。没有开着的步 = null。
//    *  和退回时算清单的是同一段代码，why = "open"；代价 = 这一段碰过的格。 */
//   openChanges(): Changes | null;
//   /** 每写一格 +1（只增）。读的人看它没变，就不用再拉 openChanges()。 */
//   readonly writeCount: number;
// Changes["why"] 多一个 "open"（只从 openChanges() 来，不会发布）。
// Table 上（只读的冻结索引同样加）：
//   /** 第 row 行被 table.column 指着的任意一行；没有 = -1。不新开数组。 */
//   referrerIn(row: number, table: string, column: string): number;
```

### 9.2 里面存什么

**层池（几个场景的展开共用）**：

| 东西 | 每格存什么 | 每样多大 | 是什么 |
|---|---|---|---|
| 格 | 部件的 entity 行、在哪一块、主人（`in` 的 DefIndex）、摆的定义（`of` 的 DefIndex）、主人那条格链的前后；平移 3 个 f64（格点 × step，米）、旋转 3×3 的 9 个 f64、缩放 3 个 f64；自己写的层（没写 = -1）；藏、锁两位（「闭环」那一位第 2 段拿掉了：绕圈按路径算，见 9.3 第 4 条） | 约 150 B / 部件 | 派生；施工单要的「每个定义那一层只算一次」 |
| 空格链 | 空格用「前后」那一列串起来 | 0 | 加部件时拿、删时还 |
| 每块两张反查 | `part` 的行 → 格；entity 的行 → 格（部件的身份行）或定义（占位行），一个 Int32 编两种 | 约 8 B / 部件 | 层池的索引，不是第二份数据 |
| 定义表 | DefIndex → 文件、GUID、种类、几何块、占位的状态、格链的头、有几格；外加一张 Map：（文件，GUID）→ DefIndex | 每个定义几十字节 | 派生 |

- 旋转存成 3×3，不存轴加角度：拼本地矩阵时和 `expand.ts` 逐位一样，算世界矩阵时不用三角函数（9.13 QE-6）。
- 本地矩阵不存：算世界矩阵时照 `expand.ts` 同一个式子现拼。

$$\text{local} = \big[\,R\,\mathrm{diag}(s) \;\big|\; t\,\big]$$

**每个展开一份**：

| 东西 | 形状 | 每样多大 | 是什么 |
|---|---|---|---|
| 单子 | 9.1 那几列；外加：这一行用过几次、格的物体链前后、实例链前后、本次 sync 的戳 | 约 153 B / 物体（矩阵 96） | 派生；世界位置只在这里 |
| 格的物体链头 | 每格一个 | 4 B / 格 | 派生 |
| 实例链头、每个定义的封顶计数 | 每个定义一份 | 几个字节 / 定义 | 派生 |
| 待办 | 格、定义各一个戳数组 + 几条复用的 Int32 待办 | 每格、每个定义 4 B | 同一格、同一个定义只进一次，所以不 sync 也不会越攒越多 |
| 变了的行 | 四条复用的 Int32 | 跟着一次 sync 变了多少 | 交给 `SyncResult` |

不存的：路径；每个物体自己写的层、藏、锁（在层池里，`partAt` 给）；句柄表（句柄就是行号 + 次数）；另一棵物体的树。

### 9.3 第一次整份展开

1. **定义表**：把 common 里的 `definition`、`scene` 整栏扫一遍。
   - 同一个定义在 `definition` / `part_block` / `lives_in` / `imports` 里几行 = 行号最小的那一行算数。部件住哪一块照 `rules.ts` homeAt 的规矩，整栏扫着算，不逐个问 `homeOf`（对拍测试拿 `ProjectFile.homeOf` 对）。
   - common 里有两行写着同一个 GUID（坏文件，或一步当中暂时的）：和 `FileLookup` 一样，整块 common 按 GUID 问不了，**所有定义都断了**（`ProjectFile.homeOf` 这时对谁都答 null），连根也是占位；两条路答得一样。（第 2 段定的，edited by Claude Opus 5.5 2026-11-18）
2. **层池**（第一个展开建，后面的共用）。每个存部件的块：
   - entity 表整栏扫一遍：占位行 → DefIndex，写进反查。
   - `part` 整栏扫一遍：每个活着的行拿一个格，记下 entity / 主人 / 摆的定义，挂进主人的格链；两张反查写上。
   - `position`、`rotation`、`scale`、`in_layer`、`hidden`、`locked` 各整栏扫一遍：这一行的 entity → 反查 → 格，把那一样写进格里（旋转在这里算成 3×3）。同一个部件在同一张表里两行（坏文件 `duplicate-property`，或一步当中暂时的）= **行号最小的那一行算数**（施工单第三十三节补 1）；`part` 两行也一样，第二行不另开一格；common 里层的开关（`layer` 表）同样。
   - 不排序（QE-3）。
3. **数**（第 2 段改：不在摆之前数，只在问 `budget.missing()` 时数）：每个定义往下一共几个物体，每个定义只数一次（深度优先、显式栈），绕回来的那条边（碰到还在路上的定义）算 1 个；饱和加法，封顶 $2^{53}-1$。花的时间跟着定义和格数，不跟着物体。

   $$\text{size}(D) = 1 + \sum_{s \in \text{slots}(D)} \text{size}(\text{of}(s)), \qquad \text{missing} = \sum_{o\,\in\,\text{OVER\_BUDGET}} \big(\text{size}(\text{def}(o)) - 1\big)$$

4. **摆**：单子的行按需要翻倍长（不先数，所以不是一次开 $\min(\text{size}(\text{root}), M)$ 行）。从根开始**一层一层往下摆**（广度优先，复用的 Int32 队列）：
   - 一个物体要么把它的定义的每一格都摆出孩子，要么一个都不摆、标 `OVER_BUDGET`（剩下的行放不下它的全部孩子时）。
   - 前一层都摆完了才摆下一层。超了上限时被截掉的是最深的那一层，各枝一样深，不会一枝摆到底、别的枝一个都没有。
   - 占位的定义（从别处来的、部件那一块没装、断了）：物体标 `PLACEHOLDER`，不往下展；9.1 的 `DefinitionInfo.kind` 这时是 null（种类读不到），`placeholder` 写明是哪一种、为什么。
   - **绕圈**（第 2 段定的读法，和改稿原来写的「深度优先碰到还在路上的定义、格上标闭环」不同）：一个物体摆的定义在它上面那条路上（含上一级、含根）已经出现过 = 标 `CYCLE`，算 1 个、不往下展。只看路径，所以答案和先摆哪一枝无关，整份展开和增量答得一样，格上不用记东西；一个定义被两条不相干的路摆到（菱形）不算绕圈。往上走一遍的花费 = 深度。
5. 第三十节第 2 条要求不逐个身份反查，这条路上一次都没有。

### 9.4 改一处之后

**收单子**：每次发布时做（落定、取消、退回、撤销、重做；撤销、重做的清单是对称的，走同一条路）。花的时间跟着这一步碰过的格。收的时候就把格里的数改好（读现在的值），给每个挂着的展开做标记。

- **`part` 表**：
  - 加了的行：拿一个空格，读 entity / `in` / `of`，挂进主人的格链，写反查；标「新格」。
  - 删了的行：`part` 行 → 格（反查）；标「没了的格」。
  - 改了的行：读现在的 entity / `in` / `of`，和格里记的比。entity 变了 = 没了 + 新格；`in` 变了 = 「换主人」；`of` 变了 = 「换摆的定义」。
- **`position`、`rotation`、`scale`、`in_layer`、`hidden`、`locked`**（第三十二节第 6 条），分三遍：
  1. 这张表在 `ch.referrers` 里的那几条（entity 表那一份，源是这张表的 entity 栏）：删掉的行、换了主人的行，旧主人新主人都在这里 → 格；把（格，这张表）记成「要重新找」。
  2. 这张表加了的、改了的行 r：读 r 现在的 entity → 反查 → 格，把 r 的值写进格里那一样，记成「找到了」；标「本地变了」（前三张）或「旗子变了」（后三张）。
  3. 记成「要重新找」、这一遍没找到的（格）：格还活着，就问一次 `referrerIn(部件的 entity 行, 表, "entity")`（O(1)，不新开数组）。有 = 读那一行；没有 = 那一样回到「没写」。这一遍只有「一个活着的部件丢了一行」时才走（比如退回一帧里新加的位置行），一步挪很多个部件不走。
  - 这样一步挪一万个不同的部件 = 一万次「读 entity、读值、写格」，不问索引，不新开数组。
- **entity 表**：加了占位行、GUID 变了 → 补上反查。
- **common**：
  - `definition` 的 `kind`、`file`、`part_block` 变了：那个定义整个重建它的格（少见）；
  - `scene` 变了：整份重来（少见）；
  - `layer.visible` 变了：经 `LayerSwitch` 标「这一层的旗子」（9.7）。
- **整块进出**：进来（装载）= 住在这一块里的定义建格、标上；出去（卸载）= 它们的格还掉、变成占位（没装）。
- 一步既没碰存部件的块，也没碰 common 那几张表 = 什么都不做。

**`sync()`**：花的时间跟着受影响的物体。按这个次序：

1. **没了的格**：走它的物体链，每个物体连同下面整枝放掉——行进空位链、这一行用过的次数 +1、从上一级的孩子链和实例链里摘掉（都是双向链，O(1)）。格还进空格链，从主人的格链里摘掉。
2. **换主人的格**：同上放掉它的物体，挂到新主人的格链，再当新格处理。
3. **换摆的定义的格**：它的每个物体放掉下面整枝，换 `def`、换实例链，再往下摆。
4. **新格**：走主人那个定义的实例链，每个实例添一个孩子（拿一行，挂进孩子链、格的物体链、实例链），算矩阵和旗子，再照 9.3 的规矩往下摆。
   - 上限：添这个孩子时没有行了 = 这个实例下面整枝放掉、标 `OVER_BUDGET`（孩子全有或全无，9.3 第 4 条）；孩子往下摆不完同 9.3。
   - 空出来的行不在这一步补，在这一轮末尾一起补（第 7 步；第三十八节第 1 件改的，原来写的是「不自己补」。edited by Claude Opus 5.5 2026-11-18）。
5. **本地变了的格**：走格的物体链，每个物体重算世界矩阵，再往下整枝重算（显式栈）。
6. **旗子、层变了的格，和开关了的层**：同上，只算旗子和层。
7. **补**（第三十八节第 1 件，edited by Claude Opus 5.5 2026-11-18）：`OVER_BUDGET` = 「到了上限所以没展开」，有地方了就该展开。每一轮末尾（这一轮有没有标记都一样，`collapse` 空出来的行也算）：有标着的、`live` < 上限，就从**最近标上的**开始补——它的全部孩子放得下就摆出来、孩子照 9.3 往下摆（可能再标）；放不下就停，不往后找。链头不是活着的、标着 `OVER_BUDGET` 的物体 = 内部的链坏了，抛错（第三十九节第 3 条：不修、不跳过，把「`sync()` 卡死」变成看得见的错；edited by Claude Opus 5.5 2026-11-18）。
   - 标着的物体串成一条双向链（每行 `obPrev`、`obNext` 两个 I32），新标的接在链头；去掉标记、放掉这一行都从链上摘（O(1)）。`COLLAPSED` 不在链上，不补。
   - 性质：从头展开放得下 ⇒ `sync()` 之后 `complete`（除了占位），按路径和从头展开逐位一样（放得下的文件里每一次都放得下，所以先补谁不影响）。放不下时照旧只保证「全展开的子集、缺的地方祖先标着」。
   - 做一步、撤一步回到同一批：撞上上限时收起来的是最近标上的，撤了之后先补回它们。
   - 开销：跟着这一次补出来的物体走；没东西可补（链头放不下，或者没有标着的）是常数；链不跟着步数长。
   - `expandChildren(row)` 点名补的那一个先拿空的行，别的标着的等下一轮（它自己那一轮不做一般的补）。
8. **记下变了的行**：每行一个戳，同一次里一行只进一张表一次，交给 `SyncResult`。

每个物体的世界矩阵：

$$W(o) = W(\text{parent}(o)) \cdot \big[\,R_s\,\mathrm{diag}(s_s) \;\big|\; t_s\,\big], \qquad s = \text{slot}(o)$$

（拼法和乘法都和 `expand.ts` 同一个式子，两边逐位一样。）

开销：
- 加一个部件 = 那个定义的实例数 × 那一枝的大小；删一个同样。不跟着这一层有多少部件（第三十二节第 1 条）。
- 改位置、旗子 = 受影响的物体。
- 不重建层、不排序、不搬段。

**压紧**：只有 `compact()`。把活着的行挪到前面，交回「旧行 → 新行」，所有行号、句柄都换；下一次 `sync()` 报 `renumbered`。什么时候压由调的人定（比如空闲、活着的不到四分之一）。层池的格不压（格号不对外，空格下次再用）。

**一步开着、还没落定时（拖动的预演；第三十二节第 5 条）**：

- 现在 Doc 只在落定、取消、退回、撤销、重做时发布；一步开着时写的格不发布。
- 拖动的一帧通常是：退回（发布一份 `rewind` 清单 = 上一帧写的那些格换回去）→ 写这一帧的值（不发布）→ 画（读单子前 `sync()`）。
- 所以分两路：
  - 退回的清单照常在发布时收（已经有）。
  - 写了没发布的，`sync()` 自己去拉：看 `doc.writeCount` 和上一次拉的时候比变没变；变了就拉一份 `doc.openChanges()`，照「收单子」同样收一遍。
- 每帧的花费 = 上一帧写的格（退回那份）+ 这一帧写的格（拉的那份）+ 受影响的物体。
- 落定时整段再发布一次，展开再收一遍（同样的格，重算一遍，结果一样）：落定那一下多花一份收单子的钱，不影响对错。
- 撤销、重做在步开着时本来就不许，不用管。
- 没写进去的限制：一步开着、一直写、从不退回，又每帧 `sync()`，那每次拉的是这一步到现在的全部格（越拉越多）。拖动类的工具每帧退回，不会这样。真有这种工具时，再给 `openChanges` 加「从第几次写起」。
- 不选「写的时候也发布」：发布出去的单子别的听的人也收（落定前查、存盘的脏记号），一步当中发布会让他们看到没落定的东西。

### 9.5 `referrersChanged` 去哪：并进变动清单（甲；已做 = 52ba34e6）

1. **展开要的「旧主人」只有两种，两种都正好是索引这一段的记录**：
   - 部件换了 `in`，旧的那个定义要知道（现在格里记着主人，不再靠它）；
   - 摆放、层、藏、锁的行删了、换了主人，要知道它原来挂在哪个部件上（9.4「收单子」第 1 遍）。
   这两种都是「引用格换了指着谁」。
2. **乙（展开自己记）要多存一份数据**：
   - 要知道删掉的 `position` 那一行原来指着谁，就得为每张摆放的表另存一份「行 → 它指着的部件」。那是 entity 那一栏的第二份，第三十节第 4 条不许。
3. **那份记录只在这一段里有效**，下一步一开就清掉。展开是读的时候才算，中间可能隔着好几步，所以无论如何都得在发布那一刻拿走。
   - 那就放进发布出去的那份单子里：一个出口。
   - 不要「一个对象，加一条只在这一刻有效的旁路」。
4. **落定前查第 ① 处（槽换了主人）**：改读 `ch.referrers`，内容一样；`Table.referrersChanged()` 拿掉；索引自己的记录（`_ixLog`）留着，给开发检查用。
5. **代价**：发布时把这一段的记录照被指着的表收成三个数组，花的时间跟着这一段碰过的引用格。
   - 退回、取消的单子照样带（它们也换了指着谁）。
   - 整块进出的不列，和 `tables` 一样。
   - 写了又写回原值的会出现在里面。展开只要它是「真变了的」的超集，多出来的不碍事；文档里写明不去重。
6. **做了什么、怎么测的**（52ba34e6）：
   - 五处发布都带：落定在交给落定前查之前收；退回、取消在对调回去之前收；撤销、重做在翻完、换段之前收。
   - 攻击清单的跑法（攻击清单和随机测试都走它）每次发布比一次：前后逐格比出来的「引用格换了指着谁」必须都在 `ch.referrers` 里；整块进出的块不许出现；每条的来源栏真指着这张表。上界取这一段开始、发布前、发布后三处容量最小的（容量只涨；那以上的垃圾值索引可能记也可能不记）。
   - 随机 30 秒：483 个案子、比过 13024 份清单，绿。
   - 弄坏 7 处，6 处有红；第 7 处（`_ixSegment` 不查换段的记号）不红：换段时每张碰过的表记录长度已清零，那个查是第二道锁。

### 9.6 接得住（这一刀不做；以后接在哪，接的时候现有的要不要推倒）

- **只展开一部分**：`COLLAPSED` 加 `expandChildren` / `collapse` 两个口子；`OVER_BUDGET` 是同一个口子由上限触发。没展开的物体就是没有孩子的一行，不用推倒。
  - 只展开某个定义往下：`expand` 的根换成那个定义，层池共用。
  - 只展开到某一层深：展开到深度 d 就标 `COLLAPSED`。
  - 只展开眼前要的：由调的人按自己的判断（视锥、距离）调 `expandChildren`。展开这一层不判断看不看得见，因为它不读几何、没有包围盒。以后要按包围盒，就由 app 给每个定义一个包围盒。
- **还没到、断了的**：
  - 定义表里那一项的 `placeholder` 有值，物体标 `PLACEHOLDER`，不往下展。
  - 文件到了（`WorldEvent` arrived）：那个定义建格、标上，走它的实例链，只补那几枝。和本地加部件是同一条路。
- **挪到别的线程**：单子、层池、反查、定义表，除了 GUID 那张 Map，都是成片的数组，能整份交过去（transfer），或者放进共享内存。GUID → DefIndex 那张 Map 留在主线程，另一边只用 DefIndex。不用推倒。
- **分块、只留附近的**（大世界）：单子按「根下面第一层的物体」分，就是天然的块。卸掉一块 = 那一枝标 `COLLAPSED`，行进空位链、句柄作废，回来时是新句柄。要是想回来时还用原来的句柄，就得加一张路径 → 句柄的表，那是以后的事。
- **别的文件里的定义**（刀 4）：建格只看一块的表。接口上换成「一块的表」的小口子，能改的 `Table` 和只读解出来的 `PlainTable` 都满足它（只读那边也加 `referrerIn`），外面文件的定义一样进层池。
- **重复很深时停在实例那一级**（9.10 第 1 条）：`OVER_BUDGET` 已经是「停下、标出来」；以后按定义实例化，是在这个口子上让渲染按 `def` 分组画，不用推倒。

### 9.7 层、藏、锁往里传（第二十七节）

- **每一格**（部件）在层池里只存它自己写的：层（没写 = -1）、藏、锁。
- **一路传下来**：
  - 层：自己写了就用自己的，没写就用上一级的。

    $$\text{layer}[o] = \begin{cases} \text{own} & \text{if written} \\ \text{layer}[\text{parent}] & \text{otherwise} \end{cases}$$

  - 看得见：上一级看得见、自己没藏、自己的层（传下来之后的）开着或者没有层，三样都要。

    $$\text{VISIBLE}[o] = \text{VISIBLE}[\text{parent}] \land \lnot\text{hidden} \land \big(\text{layer}[o] = -1 \lor \text{on}(\text{layer}[o])\big)$$

  - 锁：上一级锁着，或者自己锁着。

    $$\text{LOCKED}[o] = \text{LOCKED}[\text{parent}] \lor \text{locked}$$

  - 根：没有层、看得见、没锁。
- **「这一层开没开」只从一处读**（第三十二节补的一句）：展开里只有一个小口子

  ```ts
  interface LayerSwitch {
    on(layer: number): boolean;                          // 上面式子里的 on()
    /** 开关变了，告诉展开是哪一层（展开去走写了这一层的那几枝）。 */
    watch(changed: (layer: number) => void): () => void;
  }
  ```

  - 这一刀的实现 = 读 common 里 `layer.visible`，开关的变化从变动清单里那一栏来。
  - 以后层的眼睛挪到桌面状态（锁着时也能开关、不写文件），只换这一个实现；展开别的地方不读 `layer.visible`（守卫：展开的代码里只有这一处出现 `"visible"`）。
- **别的文件里的定义自己带的层**（刀 4）：这一刀当成没有层，写的 `in_layer` 不认（= 没写，跟上一级），写明在 `partAt` 的说明里；刀 4 定外面文件的层怎么对到这边。
- **关掉、排除这一类**（看不看得见、藏、锁；以后的「是不是参考」「导出不带」）一律「一路上有一处关了就关」。
- **样式这一类**（以后的淡化、LOD 档）：最近写了的那一个说了算，和上面「层」那一行的往上找一样。现在一样都还没有，所以先不存；到时候每样加一列，或者要的时候往上走（深度通常不到 10）。
- **单子里只有传下来的**：它自己写的层在层池里，`partAt` 给，不进单子。
- **开关一层 L 时，受影响的就是自己写了 L 的部件的那几枝**。找法：
  1. 每个存部件的块里，`rowOf(L 的 GUID)` 找到 L 的占位行；
  2. 问索引 `referrersIn(那一行, "in_layer", "layer")`，拿到写了 L 的部件；
  3. 部件 → 反查 → 格 → 格的物体链；
  4. 每个物体往下那一枝重算旗子。没写层、跟着 L 走的物体都在这些枝里面。
  花的时间跟着受影响的物体。
- **会红的场景**：前四条照第二十七节，后两条是我加的。场景：「二楼」这个部件在层「二楼」上，里面的椅子在层「家具」上，墙没写层。
  1. 关「家具」：椅子不见，墙还在。
  2. 关「二楼」：椅子和墙都不见。
  3. 两个都开：都看得见。
  4. 墙传下来的层是「二楼」。
  5. 同一个二楼定义摆两次，一份在层「二楼」上，一份没写层：只关「二楼」时，只有前一份不见。
  6. 开关之后撤销：旗子回到原样。

### 9.8 属性面板：「这样东西有什么」

1. **部件写了哪些表**：物体 → `partAt` → 部件的 entity 行 → 索引 `referrers(那一行)`。
   - 答案已经按表的声明、栏的先后排好了（QI-5）。
   - 挑出 entity 那一栏的组，就是这个部件写了哪些表，每张表一行。
   - 行在、某一列的 `.has` 是假 = `explicitNone`。
2. **定义写了哪些表**：再问它摆的那个定义，common 里那个定义的 entity 行 → `referrers`。
3. **合起来，照表的声明排**：
   - 部件写了的：`from: "part"`；
   - 部件没写、定义写了的：`from: "definition"`；
   - 层、藏、锁传下来的：`from: "inherited"`，值从单子里来；
   - `ON_DEFINITION_ONLY`、`ON_GEOMETRY_ONLY` 里的表写在了部件上：`ignoredOnPart`；
   - 人的表（custom）也在 `referrers` 里，排在程序的表后面（声明就是这个次序）。
4. **代价**：跟着这一样东西挂了几张表，不扫整块。
5. **列表页不一样**：要给很多样东西各问一次「谁在用它」时，照第三十一节第 4 条整份扫一遍、反着建，不逐样问。那是刀 5 的事。

### 9.9 四句

1. **开销跟着什么涨**：
   - 整份展开：跟着物体数和部件数（建格用整栏扫；摆物体按层，封顶在上限）。
   - 改一处：跟着三样——这一步碰过的格（收单子）、受影响的物体（走格的物体链、实例链，不扫世界）、新摆出来的那几枝。不跟着一层有多少部件。
2. **常走的路上不新开小对象**：
   - 单子、层池、反查、待办、变了的行，都是成片的数组，要长的时候按倍数长。
   - 收单子不问索引；只有「活着的部件丢了一行」时问一次 `referrerIn`，它不新开数组。原来 9.9 第 2 条说的「重建一层每个部件问索引六次」，这一稿没有了。
   - `path()` 只在有人要的时候才开数组。
3. **内存还不还**：
   - 物体没了：行进空位链，下次再用；数组不缩。要缩就由调的人调 `compact()`（行号、句柄全换，报 `renumbered`）。
   - 部件没了：格进空格链，下次再用。
   - 块卸了：住在它里面的定义的格还掉。
   - 展开关了（`dispose`）：它自己那一份（单子、物体链头、待办）放掉，不再收变动清单；最后一个展开关了，层池也放掉、不再听 Doc。
   - **没人关、也没人 `sync()` 的展开**：待办是按格、按定义去重的戳，攒的东西有上限（格数 + 定义数），不跟着步数涨。会一直涨的只有「被关掉之前一直挂着」这件事本身：World 记着开着的展开，关 World 时一起关。
4. **同一份不留两份**：
   - 世界位置只在单子里；
   - 每个部件的位置、旋转、缩放只在层池里（施工单要的「算一次」），本地矩阵不存；
   - 自己写的层、藏、锁只在层池里，传下来的只在单子里；
   - 路径不存；
   - 两张反查是层池的索引，不是数据。

### 9.10 放大之后先撑不住的

1. **重复很深的东西全摊平**：一万个实例，每个下面一千个物体，就是一千万行；每行约 153 B，一共约 1.5 GB。先撑不住的是「每个物体一行」本身。
   - 现在：上限 + `OVER_BUDGET`（第三十二节第 4 条，这一刀做），到了就停、标出来。
   - 以后：按定义实例化，单子停在实例那一级，渲染按 `def` 分组画。不用推倒。
2. **f64 矩阵**：96 B / 物体，占了单子的六成多。
   - 改成 f32 会丢精度：10 km 的城要分到 1 mm，是 1e7 这个量级，f32 只有大约七位有效数字。
   - 接法：分块原点（每块一个 f64 的原点，块里存 f32 的相对位置）。现在不做。
3. **第一次整份展开跟着物体数线性涨**：两万个约 9 ms，两百万个约 1 s。装载时能接受；再大就靠上限、「只展开一部分」和「挪到别的线程」。
4. **格存 3×3 旋转**：每格 72 B，占层池一格（176 B）的四成。要省就改成轴加角度（32 B），代价是每次算世界矩阵多一次 sin、cos，和 `expand.ts` 也不再逐位一样（9.13 QE-6）。
5. ~~单个巨大的定义加、删部件要重建一层~~：这一稿没有「重建一层」了（第三十二节第 1 条）。

### 9.11 规模对照：怎么量、现在的数、验收线

**怎么量**：

- 两座城，物体数都是 20001。
  - 单件多（造法同第二十六节 `before.ts city`）：3000 份几何、200 个组各摆一次、两万个部件，三分之一带转角。
  - 重复多：定义 H 里只摆一份几何，场景里把 H 摆一万次，每次带转角。
- 平铺的场景：根定义里直接摆两万个（另一档二十万个）部件，每个摆一份几何。
- 十层的文件：第 k 层定义（k = 2…10）把第 k−1 层摆十次，场景摆第 10 层，一百来行。第 1 层摆 g 份几何，全展开是 $1+\sum_{j=0}^{9}10^{j}+g\cdot10^{9}$ 个物体：
  - g = 1：2,111,111,112 个（约 2.1e9）。
  - g = 10：11,111,111,112 个（约 1.1e10；第 2 段的测试用的这种，上限 1000 时 live 992、OVER_BUDGET 892）。
  - 原来这一条写「第 1 层摆一份几何」，又写「约 1.1e10」，两句对不上；验收线的 `missing()` ≥ 1e10 只对 g = 10 成立。第 4 段两种都量了（edited by Claude Opus 5.5 2026-11-18）。
- 笨办法 = 第二十二节定的「当成一棵树走一遍」：照 `tools/convert-legacy/expand.ts` 的 `expandNew`，去掉读几何。
- 脚本 = `test/probes/bench-definition-graph.mts`（第三十九节起进仓；不进 `npm test`，探针账本里是 `perf` 角色；不写文件）。
  - 跑：`node test/probes/bench-definition-graph.mts [组…] [--rounds=N]`；组 = city-A、city-B、village、flat-20000、flat-200000、arrays、sculpt、ten-10、ten-1、blocks-1000、blocks-10000、chain-1000，不写 = 全部（一轮约 30 秒）。
  - 和改前的代码比：加 `--against=<提交>`（默认 3 轮）。把那个提交的 `package.json`、`lib`、`test`、`tools`、`src` 解到临时目录（`node_modules` 链过去），每组每轮两份代码交替跑、奇数轮倒过来；临时目录跑完删。每组一个子进程。
  - 正确性对不上（和笨办法按路径对、十层加了再撤销按路径比、数组新开了几个、雕几何拉的表）= 子进程退出码 1，脚本最后退出码 1；超了验收线只标「超线」，不算失败。
- 绝对的数 = 每样 9 次取中位。整份展开每次之前 `gc()`；一步一步的（落定、撤销、开着的 `sync()`）不 gc：`gc()` 完紧接着的那一步缓存是冷的，城里改一个部件 Doc 写 15 → 110 µs、展开这一侧 42 → 100 µs，量到的是「GC 之后的第一步」。加 `--gc-each-step` = 第三十八节那种每步之前都 gc。
- 伸缩的线 = 每档 9 次取最小值，再相除（第三十九节第 1 条），每轮一个数。
- 机器空闲时量（先 `free -m`）。
- 「展开这一侧」= 收单子 + `sync()`，不含 Doc 自己写格、落定、退回的时间（那些另报一个数）。
- 内存按数组的字节数加起来算。`heapUsed` 不算 ArrayBuffer，所以不用那个数；另外量放掉之后 `arrayBuffers` 少了多少，两个数要对得上。

**草样的数**（5fcb7264，实现前；留着对照）：笨办法 72.5 / 47.0 ms；草样建层 + 展开 8.8 / 3.3 ms；改只摆一次的 0.01 ms；改一万次的 0.34 ms。

**验收线和量出来的数**（第三十九节用进仓的脚本整张重量，以这次为准；第三十二节新加的标 ★，第三十三节新加的标 ☆，第三十八节加的那几样见表下「改前改后对照」；foundation-1 第三十九节那个提交；3 轮，每轮每样 9 次取中位，格子里「a / b / c」是三轮各自的中位，括号里拆开的是第一轮；量之前 `free -m` 空闲约 26 GB，Node v24.21.0；edited by Claude Opus 5.5 2026-11-18）：

| 量什么 | 要做到 | 量出来 |
|---|---|---|
| 整份展开（建图 + 展开） | 单件多的城 ≤ 20 ms，重复多的城 ≤ 10 ms，都在笨办法的三分之一以下 | 单件多 10.9 / 11.8 / 11.5 ms（建图 9.24 + 展开 2.77），笨办法 42.2 / 46.7 / 49.7 ms（3.9 倍）；重复多 7.48 / 8.09 / 7.54 ms（建图 5.03 + 展开 2.42），笨办法 26.1 / 28.9 / 26.5 ms（3.5 倍）。和笨办法按路径对：两座城、村都是 0 处差（矩阵逐位、旗子、层） |
| 改一个只摆一次的定义里一个部件的位置 | ≤ 0.1 ms，和城的大小无关（村、城两档一样） | 城 40.9 / 63.1 / 45.6 µs（收单子 28.0 + sync 14.7）；村 58.1 / 50.2 / 52.5 µs（31.7 + 15.4）；挪 1、lookups 0。Doc 写 13 µs、落定 57 µs，另算 |
| 改摆了一万次的定义里一个部件的位置 | ≤ 2 ms，stats 报的物体 = 10000 | 0.97 / 0.79 / 0.81 ms（收单子 50 µs + sync 0.95 ms）；挪 10000、lookups 0 |
| 往摆了一万次的定义里加一个部件 | ≤ 5 ms（一万个新物体） | 1.08 / 1.02 / 0.93 ms；加 10000 |
| ★ 平铺两万个部件，一步加一个 / 删一个 | ≤ 0.1 ms；二十万个那一档同一量级 | 两万：加 48.3 / 51.3 / 51.8 µs，删 39.9 / 53.2 / 42.1 µs；二十万：加 54.3 / 56.4 / 52.2 µs，删 51.0 / 56.4 / 59.9 µs |
| ★ 一步挪一万个各不相同的部件（平铺、每个摆一次） | ≤ 5 ms（每个 ≤ 0.5 µs）；`lookups` = 0；`sync()` 里除了按倍数长，新开数组 0 次。十万个那一档报数 | 两万那一档 1.72 / 1.63 / 1.76 ms（0.17 µs / 个），二十万那一档 1.71 / 1.67 / 1.65 ms；lookups 0。第一次挪：收单子里新开 11 个、`sync()` 里新开 74 个，全是按倍数长（`grown` 记了 25 次，对得上）；第二、三次都是 0 个。十万个：22.1 / 23.3 / 21.0 ms（0.22 µs / 个） |
| ★ 预演每帧：拖一个只摆一次的部件（退回 + 写 + `sync()`） | 展开这一侧 ≤ 0.1 ms / 帧 | 11.8 / 12.4 / 12.1 µs（收单子 3.6 + sync 7.9）；Doc 退回 4.3 µs、写 1.3 µs，另算 |
| ★ 预演每帧：拖摆了一万次的定义里的一个部件 | 展开这一侧 ≤ 2 ms / 帧 | 0.79 / 0.76 / 0.77 ms |
| ★ 十层的文件，`maxObjects` = 一百万 | 不崩；整份展开 ≤ 300 ms；`live` ≤ 一百万；`complete` = false；`overBudget` > 0；`missing()` = 全展开 − live（闭式算出来的那个数），并且 > 2^32（第三十八节第 2 件：以 g = 10 为准，这条线守的是「不摆也数得对，而且数过了 32 位」；原来写的「≥ 1e10」是从估计抄来的） | g = 10：229.8 / 245.9 / 227.0 ms；live 999,992；complete false；OVER_BUDGET 899,992；`missing()` 1.1110e10（> 2^32 ≈ 4.29e9；= 全展开 1.1111e10 − live，算 0.15 ms）。对照 g = 1：240.4 / 231.9 / 232.1 ms；`missing()` 2.1101e9（没到 2^31，守不住后一半，留着当对照）。单子 161.00 MiB |
| ★ 上面那份，再往第 1 层加一个部件 | 不崩、不卡（≤ 50 ms）；放不下的实例标 `OVER_BUDGET`，`live` 不超上限 | g = 10：18.3 / 18.5 / 15.7 µs；g = 1：17.7 / 18.4 / 19.3 µs。加 0 个物体：第 1 层的实例这时一个都没展开。live 999,992、标着 899,992，和 `budget` 报的一样 |
| ☆ 一步开着、只写一份十万个点的几何，每帧 `sync()` | 展开这一侧 ≤ 0.01 ms（按中位；尾巴照报、不设线，第三十八节第 3 件），不随这一笔写了多少涨；拉的单子里算了 0 张表（`pulledTables`，定点测试用计数守） | 每帧写 1 / 1000 / 100000 个点：经视图中位 1.7 / 1.6 / 6.8 µs（十万那一档三轮 6.2–7.1），经 `setMany` 0.7 / 0.5 / 1.7 µs；每帧都拉了单子，拉的表 0、交回 0 行、lookups 0；什么都不写 0.1 µs。尾巴见表下 |
| 内存 | 报数（第三十四节：不设字节线） | 见下面的内存表 |
| 整份重来 | 新建一个 Expansion，和整份展开一样 | 同一张图上再开一个：单件多 4.95 / 4.64 / 4.85 ms，重复多 3.97 / 3.50 / 3.93 ms |

村（2001 个物体）整份展开 1.60 / 1.61 / 1.62 ms，笨办法 4.24 / 4.02 / 4.19 ms，只快 2.6 倍：小的时候建图的固定开销占大头。验收线只管城。

**和旧数对不上的几格**（第三十九节第 2 条：旧脚本已删、不在仓里，不查原因，以这次为准）：
- 十层往第 1 层加一个部件：旧表 0.87 / 0.95 ms，这次 16–19 µs。第 4 段那份脚本在这一格只量了开完之后的第一下、没有取中位（会话记录里看得到；脚本已删，没再跑）。
- 整份重来：旧表 2.96 / 2.06 ms，这次 4.6–5.0 / 3.5–4.0 ms。
- 笨办法：旧表 57.9 / 31.2 ms，这次 42–50 / 26–29 ms；倍数从 5.2 / 4.4 变成 3.9 / 3.5，线照样过。
- 经视图每帧写十万个点：旧表中位 2.4 µs，这次 6.2–7.1 µs（线是 10 µs）。`sync()` 自己做的事和旧表一样（拉的表 0、交回 0 行），像是下面尾巴那段说的「调的人写内存把缓存挤掉」，没再量。
- 下面「表里没有的几样」里：开关一层旧 4.19 ms、这次 2.8–2.9 ms；一千层的链对照组旧 0.34 ms、这次 0.15–0.20 ms，最深一层加一个旧 20.0 µs、这次 41–49 µs，绕回来的旧 20.6 µs、这次 37–49 µs。

**雕几何那一行的尾巴**：中位都在 10 µs 以下；每 200 帧里有 0–28 帧超过 10 µs（经视图每帧写十万个点那一档最多：99% 分位 97 µs，最慢 0.12 ms）。下面两样是第 4 段查的（那几个实验这份脚本没做）：
- 不是 GC：超的帧和 GC 记录一次都没重叠，多数档一次 GC 都没有。
- 是调的人写内存，把缓存挤掉了。每帧只写 1 个点，再往一个不相干的数组里写满：2.4 MB 时 `sync()` 的 99% 分位 14–22 µs，9.6 MB 时中位 8–9 µs，38 MB 时中位 18 µs；同样的情形下，量一个空函数多数还是 4–6 µs。`sync()` 自己做的事不跟着写的点数涨：拉单子只走这一代碰过的表（这里 1 张）和带引用索引的表（这里 0 张），筛子在读日志之前；交回 0 行，lookups 0。

**内存**（报数；MiB = 2^20 字节；两座城都是 20001 个物体，数组按倍数长，容量 32768 行）

单子，每个物体一行：

| 栏 | 类型 | 每行 | 为什么要 |
|---|---|---|---|
| `def` | I32 | 4 B | 这个物体摆的是哪个定义：往下摆孩子、`def()` |
| `parent` | I32 | 4 B | 上一级：`path()`；世界矩阵 = 上一级 × 本地；绕圈往上查 |
| `slot` | I32 | 4 B | 从哪一格摆出来的：路径的一节；格变了找得到它 |
| `layer` | I32 | 4 B | 传下来的层：层开关时重算旗子 |
| `first`、`nextSib`、`prevSib` | I32 × 3 | 12 B | 孩子链（双向）：放掉一整枝跟着这一枝走，摘一个 O(1) |
| `sPrev`、`sNext` | I32 × 2 | 8 B | 格的物体链：改一个部件只走从这一格摆出来的物体（挪一万个 lookups 0 靠它） |
| `iPrev`、`iNext` | I32 × 2 | 8 B | 定义的实例链：往定义里加部件只走它的实例 |
| `uses` | I32 | 4 B | 这一行用过几次：句柄 = 行 + 次数 × 2^28，次数到 2^25 退休（QE-5），要 25 位 |
| `tIdx` | I32 | 4 B | 变了的行的稀疏集下标：`sync()` 交回的东西跟着变了的行走 |
| `m` | F64 × 12 | 96 B | 世界矩阵 3×4：和笨办法逐位一样；f32 在 10 km 的城里分不到 1 mm（9.10 第 2 条） |
| `flags` | U8 | 1 B | 六个旗子 |
| `obPrev`、`obNext` | I32 × 2 | 8 B | 标着 `OVER_BUDGET` 的物体串成的链（双向，最近标上的在头）：有空的行时从最近标上的补，摘一个 O(1)（第三十八节第 1 件） |
| 一行合计 | | 157 B | 按容量 160.3 B / 行；按活着的物体 262.7 B / 物体（容量 / 物体数 = 1.64）。第三十八节之前是 149 B（152.3 / 249.6） |

另外：每格一个 `slotHead`（I32，格的物体链头）；每个定义两个 I32，`instHead`（实例链头）和 `overByDef`（这个定义下标着 OVER_BUDGET 的有几个）。待办和变了的行，按一步碰过的最多行数长：六栏加改前的矩阵，每个容量 114 B；挪过一万个之后容量 16384，约 1.8 MiB，不缩。

层池，每个部件一格：

| 栏 | 类型 | 每格 | 为什么要 |
|---|---|---|---|
| `ent` | I32 | 4 B | 部件的 entity 行：身份 |
| `block` | I32 | 4 B | 住在哪一块 |
| `partRow` | I32 | 4 B | part 表里算数的那一行（重复时行号最小，补 1） |
| `owner` | I32 | 4 B | 在哪个定义里 |
| `of` | I32 | 4 B | 摆的是哪个定义 |
| `prev`、`next` | I32 × 2 | 8 B | 主人的格链（双向）；空格链用 `next` |
| `rows` | I32 × 6 | 24 B | 六张摆放的表各自算数的那一行（−1 = 没写）：删了一行就换下一行，不用重查 |
| `t` | F64 × 3 | 24 B | 位置（米） |
| `r` | F64 × 9 | 72 B | 旋转 3×3：文件里是轴 + 角，收的时候算一次；算世界矩阵时不再算 sin、cos，和笨办法逐位一样（QE-6） |
| `s` | F64 × 3 | 24 B | 缩放 |
| `_found` | I32 | 4 B | 收单子时「这一格这一遍找过没有」的戳 |
| 一格合计 | | 176 B | |

每块的反查，按文件里的行，不按格：每个 entity 行 `entSlot`、`entDef`、`entCommon`（I32；后两个是缓存，失效的场景在第 3 段的弄坏清单里各有一处红）加 `inRefs`（U8）；每个 part 行 `partSlot`（I32）。单件多 0.36 MiB（19.1 B / 格），重复多 0.16 MiB（17.0 B / 格）。

定义表：每个定义 `kind`、`state`（U8）加 `home`、`slotHead`、`slotCount`（I32），共 14 B；每个 common 的 entity 行 4 个 I32；另有 GUID 串和一张 Map，不在数组里，没算。

两座城：

| | 单件多（3201 个定义、两万格） | 重复多（302 个定义、一万格） |
|---|---|---|
| 单子 | 5.01 MiB（262.7 B / 物体；第三十八节之前 4.76） | 5.01 MiB（262.7 B / 物体；第三十八节之前 4.76） |
| 层池（含反查） | 5.86 MiB（307.4 B / 格；容量 32768） | 2.91 MiB（305.3 B / 格；容量 16384） |
| 定义表的数组 | 57,344 B | 7,168 B |
| 合计 | 10.93 MiB（第三十八节之前 10.68） | 7.93 MiB（第三十八节之前 7.68） |
| 装上之后 `arrayBuffers` 多了 | 10.99 MiB | 7.94 MiB |

放掉之后全还回去（第 4 段量的）：放掉后马上量，层池那一份还在（GC 还没收），等一下再收一次就是 0；同一份文件连装连放四次，每次都回到原处。这份脚本只放掉展开：`arrayBuffers` 少 5.01 MiB，和单子的 `bytes()` 一样。

第三十八节之后单子每行多 8 B（`obPrev`、`obNext`）：上面两座城那几格第三十九节重量过，`arrayBuffers` 多的 10.99 / 7.94 MiB 比第 4 段的 10.74 / 7.69 正好多 0.25 MiB = 8 B × 容量 32768 行。十层那份用 `bytes()` 量过：改前 160,435,204 B、改后 168,823,812 B，差的正好是 8 B × 1,048,576 行。

**表里没有的几样**（同一次、同一份脚本；格式同上表）：
- 开关一层（一万个部件在这一层）：展开这一侧 2.87 / 2.84 / 2.82 ms（收单子 0.42 + sync 2.45），改样子 20000；撤销 2.68 / 2.69 / 2.72 ms。
- 撤销：改只摆一次的那一下 16.4 / 8.0 / 9.2 µs（城）/ 9.5 / 8.7 / 9.1 µs（村）；改一万次的 0.96 / 0.80 / 0.76 ms；加一万个的撤销（一万个物体放掉）1.57 / 1.55 / 1.55 ms；平铺挪一万个的撤销 1.61 / 1.34 / 1.42 ms（两万那档）/ 1.35 / 1.45 / 1.34 ms（二十万那档）；挪十万个的撤销 12.4 / 12.6 / 12.5 ms。
- `compact()`（第一轮）：平铺两万删一半之后 4.47 ms，二十万删一半之后 11.6 ms；下一次 `sync()` 40.5 / 31.9 µs，报 renumbered。
- 一步删一万个（平铺两万，第一轮）：展开这一侧 6.08 ms（Doc 写 22.2 ms、落定 9.31 ms）；一步删十万个（平铺二十万）：30.2 ms（Doc 171.5 / 147.3 ms）。
- 落定那一下比预演最后一帧多花多少（9.4 末，第三十三节补 3；第一轮）：只摆一次的 5.1 µs（落定 15.5 µs，最后一帧 10.4 µs）；一万次那一档 57.4 µs（0.85 ms 对 0.80 ms；`sync()` 交回挪 0；Doc 自己落定 0.11 ms）。
- 一千层的链（第三十五节小事第 2 条，绕圈往上查）：1002 个物体整份展开 1.19 / 1.20 / 1.17 ms；对照是 1001 个摆成一层，0.15 / 0.20 / 0.16 ms。多出来的是每个物体往上走自己那条路，一共约五十万步。最深一层加一个部件 41.4 / 44.3 / 49.3 µs；加一个绕回来的（标 CYCLE）36.5 / 39.1 / 48.5 µs。

**改前改后对照（第三十八节那一刀）**（第三十九节用进仓的脚本重量：`--against=8e8803c9 --rounds=3`；改前 = foundation-1 8e8803c9 的代码，两份一轮里交替跑；一步一步的不 gc，带 `--gc-each-step` 的另报；伸缩 = 每档 9 次取最小值再相除，每轮一个数；edited by Claude Opus 5.5 2026-11-18）：
- ◆ 十层（上限一百万）往第 5 层加一个部件（摆一份几何）再撤销：
  - 改后：加 → live 1,000,000、标着 827,272（加 80,808、放掉 80,800、改样子 8,080）；撤销 → 回到 live 999,992、标着 899,992，按路径和做之前 0 处差（缺 0、多 0、矩阵 / 旗子 / 层不同 0），连做 9 次之后还是 0 处差；g = 1、g = 10 一样。展开这一侧（g = 10）：加 32.3 / 32.6 / 34.1 ms（收单子 0.08 + sync 32.2），撤销 36.5 / 37.4 / 36.2 ms；撤销这一下补回 80,800 个物体，约 0.45 µs / 个。
  - 改前：撤销之后 live 919,192、标着 827,272，按路径缺 80,800、不同 8,080，脚本判红（退出码 1）。改前从第二次起是从空着 80,808 行的状态开始加的，九次的中位和改后不能比；两边起点一样的第一次，第三十八节量过：加 47.8 / 47.1 ms。
  - 第三十八节写的「从头展开 999,995，加 80,807、放掉 80,810、改样子 8,081」：那份脚本拿 `kit.sample` 当底造十层（场景里本来就摆着 3 个物体），这份照第 4 段的造法（会话记录里看得到；旧脚本已删）。
- ◆ 一步里每块挪一个部件（每个小场景住自己的块，都摆在一个场景里），一万块 ÷ 一千块：
  - 默认量法（不 gc），三轮：落定的一步 11.4 / 13.1 / 12.2（最小值一万块 27.7–29.7 ms、一千块 2.13–2.43 ms；中位 29.9–31.6 / 3.04–3.23 ms）；一步开着、每帧 `sync()` 拉单子 14.7 / 17.2 / 15.9（52.5–61.4 / 3.12–3.86 ms）。`pulledTables` 报 1000 / 10000。
  - 带 `--gc-each-step`（第三十八节的量法）：落定 6.3 / 6.5 / 7.2（最小值 31.0–32.4 / 4.32–5.04 ms；中位 42.3–50.7 / 5.28–5.43 ms，和第三十八节的 44–65 / 5.2–5.8 对得上）；开着 9.9 / 10.5 / 10.6。
  - 改前（不 gc，同一次交替跑）：落定 20.9 / 20.8 / 21.6（一万块最小 58.4–59.3 ms），开着 28.3 / 26.3 / 29.0（一万块 116–120 ms）；同一次里改后是 12.4 / 11.0 / 12.8 和 17.0 / 14.7 / 16.7。
  - 两种量法差在一千块那一档：每步之前 gc，一千块慢一倍（最小 4.3–5.0 对 2.1–2.4 ms），一万块差得少（31–32 对 28–30 ms）。不 gc 时按块算：一千块 2.2 µs / 块，一万块 2.8 µs / 块。换 `--max-semi-space-size=128` 两档都不变（不是新生代 GC）；多出来的那两成是什么，没查。**所以「一万 ÷ 一千 ≤ 12」过不过取决于量法：每步之前 gc 稳过（6–7），不 gc 贴着线（11–13）。** 交统筹定（9.13 QE-10）。
  - **第四十节补的三档**（edited by Claude Opus 5.5 2026-11-18；脚本加了 `blocks-30000`、`blocks-30000-every3` 两组和每块单价、每块占的堆两行）：
    - 第三档是三万块，不是十万块：一块空的部件块在堆里约 145–175 KB（见下面「每块的堆」），十万块造到第 29 秒子进程 8 GiB 的堆就满了，造一次也超过一分钟。三万块和一万块只差三倍，所以看单价，不看这一个倍数。
    - 每块多少 µs（每档 9 次取最小值、不 gc；括号里是几次分开跑各自的最小值的范围，共四到七次）：
      - 落定的一步：一千块 2.3–3.4，一万块 2.8–3.4，三万块 3.1–4.1。
      - 一步开着拉单子：一千块 3.4–5.8，一万块 5.5–7.0，三万块 6.2–7.2。
    - 只看三档分不清：照第四十节的两种读法推到三万块，台阶约 3.1、还剩平方约 4.1，量到的正好落在中间。
    - 分清它的是一个对照：世界照样三万块，一步里只挪每第三块（一万块）。同一次跑：一万块的世界挪一万块 2.97 µs / 块；三万块的世界挪三万块 3.09；三万块的世界挪一万块 4.03。挪的块数一样、世界大了，单价涨三成多；挪的块数多了三倍、单价几乎不涨（隔着挪反而更贵）。所以多出来的跟着世界（堆）有多大走，不跟着一步挪了多少走。代码对得上：收单子只走这一步碰过的表（`graph.ts` 第 190–207 行），没有每一步扫全部块的地方。
    - **多出来的是内存层级**：每块碰到的那几个对象散在几个 GB 的堆里，世界越大越容易落到内存上。这是我的读法，没用硬件计数器量缓存落空。不是平方。
    - **每块的堆**（量完时间之后 gc 再量）：一千块 175 KB、一万块 163 KB、三万块 162 KB / 块，几乎全在数据层，展开只占零头。来源：部件块不管用到几张表，都建全套 30 张（`addDefinition` 用 `TABLE_DECLS`，`project-file.ts` 第 579 行），一块 258 栏、297 个小数组，真正的数据只有 6.4 KB，剩下约 140 KB 是空表、空栏的固定开销（连 `imports`、`shelf_item` 这种放在部件块里没意思的表也建了）。这一条不在刀 3 追，记给刀 4（第十节 QA-12）。
- ◆ 重量（改前改后交替三轮，不 gc）：平铺两万加一个 改后 46–61 / 改前 46–76 µs，删一个 36–41 / 37–54 µs；二十万加一个 53–94 / 53–90 µs，删一个 44–84 / 41–80 µs；挪一万个两档都在 1.3–2.0 ms。分不出。第三十八节写的「二十万那一档改后稳定多 3–7 µs」这次看不出来。

### 9.12 实现分几段

每段都能自己测、自己交。每条要求配一个会红的场景，写在测试里。

1. ~~**lib/undo-tables：`Changes.referrers`**~~ = 52ba34e6（9.5 第 6 条）。
2. **整份展开**（做完，施工单第十五节记了数）：层池（格、空格链、两张反查）、单子（行、空位链、句柄 = 行 + 次数）、按层摆 + 上限、层往里传、`LayerSwitch`、`dispose`。
   - 测试：9.7 那六条场景；十层文件（上限 → `OVER_BUDGET`、`missing()`、不崩）；一行用满次数后退休、不回绕（把上限调小来测）。
   - 对拍：和 `tools/convert-legacy/expand.ts` 那个笨办法**按部件路径**逐个物体比（QE-3：不按先后），矩阵逐位一样；用 23 份真文件和随机文件。
3. **增量**（做完，施工单第十五节记了数和弄坏清单；edited by Claude Opus 5.5 2026-11-18）：收单子、`sync()` 交回变了的行、`compact()`；lib/undo-tables 加 `openChanges(only?)` / `writeCount` / `loadCount`、两边的索引加 `referrerIn`。测试 = `test/definition-graph-sync.test.ts`。
   - 随机测试里每一步之后（落定、退回、取消、撤销、重做之后，以及一步开着、写了几下之后），把增量得到的单子和从头展开的按路径逐个比。
   - 同时查：没受影响的物体行号、句柄都不变（第 2 条）；`SyncResult` 的四张表正好是前后两份按行比出来的差（第 3 条）；没调 `compact()` 时行号从不挪。
   - 会红的场景：平铺两万个加一个部件，stats 报碰过的格 = 1、物体 = 1（第 1 条）；一步挪一万个，`lookups` = 0（第 6 条）；一步开着写了没 `sync()` 前后各读一次（第 5 条）。
4. **量 9.11 的数**（做完，数在 9.11，施工单第十五节记了；edited by Claude Opus 5.5 2026-11-18）。
5. **刀 2 收尾**（施工单第三十八节；做完，施工单第十五节记了；edited by Claude Opus 5.5 2026-11-18）：上限空出来的行要补（9.4 第 7 步、QE-8）；收单子里「这一块这一次记过没有」改成每块一个戳加两个旗子位，不在数组里找；`SyncStats.pulledTables`。数在 9.11 表下「改前改后对照」（第三十九节用进仓的脚本重量过）。

属性面板（9.8）是刀 3 里 `property()` 的实现，这里只定接口。

### 9.13 定了的、要统筹定的

**定了的**（第三十二节）：

- QE-1：每个场景一个展开，层池共用；要明着 `dispose`（9.1、9.9 第 3 条）。层池里每个展开自己的只有格的物体链头和待办，别的共用。
- QE-2：整份重来 = 新的一个，句柄全新。
- QE-3：一层里部件的次序没有意思，不排；对拍按部件路径。
- QE-4：甲，已做 = 52ba34e6。

**要统筹定的**（这一稿新冒出来的）：

- **QE-5 一行用满次数**：句柄 = 行 + 次数 × 2^28，次数最多 2^25（三千三百万次）。
  - 推荐：用满的那一行退休，不再进空位链（漏 153 B），不回绕，也不整份重来。拖动预演时同一行每帧拿了又还，60 帧 / 秒连续拖六天才会用满一行。
  - 另一种：照第三十二节原话，用满 = 整份重来。
- **QE-6 格里的旋转怎么存**：
  - 推荐：3×3（72 B），拼本地矩阵和 `expand.ts` 逐位一样，算世界矩阵不用三角函数。层池约 150 B / 部件。
  - 另一种：轴加角度（32 B），层池约 110 B / 部件；每次算世界矩阵多一次 sin、cos，对拍要放公差。
- **QE-7 一步开着时的写怎么到展开**：
  - 推荐：`sync()` 自己去拉 `doc.openChanges()`（不发布；9.4 末）。
  - 另一种：写的时候也发布（`why: "open"`）。别的听的人（落定前查、存盘的脏记号）会看到没落定的东西，不推荐。
- **QE-8 上限到了先截哪里**：
  - 推荐：一层一层往下摆，截最深的那一层；一个物体的孩子要么全摆、要么一个不摆（9.3 第 4 条）。增量加东西时放不下的那个实例整个收起来、标 `OVER_BUDGET`。**空出来的行要补**（第三十八节第 1 件，统筹定的；原来这里写「不自己补」，作废）：每一轮末尾从最近标上的补，放不下就停（9.4 第 7 步）。（edited by Claude Opus 5.5 2026-11-18）
  - 另一种：深度优先，先到先得（一枝摆到底，后面的枝一个都没有）。
- **QE-9 索引加 `referrerIn`**（统筹定了：叫 `referrerIn`，意思 = 这一栏里指着这一行的、行号最小的那一行，没有 = -1）：只在「活着的部件丢了一行」时用，O(1)、不新开数组；能改的那边和只读的冻结索引都加。推荐加（9.9 第 2 条原来的候选名）。
- **QE-10 量伸缩的线时，每一步之前 gc 不 gc**（第三十九节重量时发现的；要统筹定）：脚本默认不 gc——gc 完紧接着的那一步缓存是冷的，小的那一档被拖慢一倍，倍数被压低。按默认，「一步里每块挪一个部件」一万 ÷ 一千是 11–13，贴着 12 的线；带 `--gc-each-step`（第三十八节的量法）是 6–7。刀 3 的验收（一步里加 / 删 / 挪一千和一万个部件）也用这条线。推荐：默认不 gc、线照 12 不动；块那一条按「贴线」记下，等刀 4 把这一层的入口换成跨文件、碰收单子的时候再查多出来的两成（每块的常数在 `pool.absorbBlock`，还是缓存）。（edited by Claude Opus 5.5 2026-11-18）

## 十、刀 3：属性和一份文件里的动作（提案；施工单第三十九节、第四十节，只写不做）

> created 2026-11-18 by Claude Opus 5.5（Catsup小弟）；as-of foundation-1 c0f36a44。范围照施工单第十六节和 4.3：3a = 属性的读法 + 七个原子动作；3b = 四个组合的动作 + 强制删 + 谁在用它（这份文件里的那一半）。第一节那段 .h 是起点，照现在的实现改；10.2 取代第一节里「属性」「动作（文件里的）」两段。

### 10.0 一页看完

1. **属性照 9.8 读，不另做一套。** 部件上写了那张表就用部件的，一张表算一个单位：那一行在、某一栏没有值 = 明写「没有」，不往定义上找。没写就用定义的。层、藏、锁拿展开里传下来的。程序定的、描述几何的表只看定义。引用栏读出来是 GUID，不交行号。
2. **动作只写表**，放在 `lib/definition-graph/actions/`，只从数据层 import 值，展开只许 import 类型（守卫）。展开照变动清单跟，刀 2 已经有了。
3. **两处不扫整份**：
   - 加部件查绕回来：从要摆的那个定义往下走，一步里记着走过的（两种记法，10.5）。
   - 「有人用」和强制删的名单：文件一级加一张反查，记每个 GUID 在哪几块里有占位行（10.6）。这是数据层的改动，要统筹点头。
4. **强制删**：删掉它自己的表和块。common 里它那一行，还有人指着就留成占位，指着它的行一行不动，变成断的。撤销全回来。替换材质 = 改槽行指着谁（`retarget`，10.7）。
5. **现在的代码里有四处跟着文件大小翻（10.9 第 1 条）**：
   - `usersOf` 每问一次扫全部块；
   - `deleteEntity` 在块里有人的引用栏时，每删一个扫一遍那几栏；
   - `addDefinition`、`addPart` 自己铸 GUID；
   - 每个自成一块的定义都建全套 30 张表（约 145 KB）。
   前三处在刀 3 里改，第四处记给刀 4（QA-12）。
6. **验收照第四十节的新线**：一步里加、删、挪一千、一万、十万个部件，两种摆法（都在一块里；摊在一千块里），报三档单价。

### 10.1 用法的表

**谁来读属性：**

| 谁 | 读什么 | 一次几样 | 多久一次 | 走哪条 |
|---|---|---|---|---|
| 属性面板 | 选中那几样的全部表（程序的、人的） | 1 到几百（多选） | 选中变了；每次 `sync()` 之后，选中的行在 moved / restyled / removed 里 | `properties(x, row)` |
| 画出来 | 不读属性：矩阵、旗子、层、几何的块都在单子里。材质槽按定义读 | 每个定义一次 | 装载；变动清单里这个定义的 `material_slot` 变了 | `definitionProperty(def, "material_slot")` |
| 导出 | 每个物体的名字，每个定义的材质槽 | 全部物体（两万到几十万），一遍 | 点导出的时候 | `property(x, row, "name")`，每次 O(1) |
| 落定前的检查 | 不经这一层：规矩在数据层查表 | 这一步碰过的行 | 每次落定 | — |
| 动作自己 | 「变成独立的」要读定义的全部表来抄；替换要读部件摆的是谁 | 一样 | 每个动作 | 数据层的 `under()`、`rowOf` |

**每个动作落在哪几个场景**（定稿的二十二个里只有第 19 个落在刀 3，其余见 4.1）：

| 动作 | 场景 |
|---|---|
| `newDefinition` | 设计稿 10.1（方块做成定义）、10.16（同样的命令串同样的字节） |
| `setDefinitionProperty` | 10.14（定义上造价 100）；定稿 19（材质用贴图 = 材质的属性） |
| `copyDefinition` | 10.2 |
| `deleteDefinition` | 10.4、10.5（清掉孤儿）；定稿 19（不强制时拒） |
| `addPart` | 10.1、10.3、10.6（绕回来就拒）、10.16 |
| `setPart` | 10.1（挪）、10.14（部件上 120、部件上明写没有）、10.17 |
| `deletePart` | 10.4、10.5 |
| `makeIndependent` | 10.2 |
| `replaceDefinition` | 施工单第六节「替换」（乙是外来的那一半在刀 6） |
| `moveInto` | 施工单第六节「挪进另一个定义」 |
| `purgeOrphans` | 10.4、10.5 |
| `forceDelete` / `retarget` | 定稿 19；施工单第二十一节第 1 件（强制删材质留着槽行，替换 = 改槽行） |
| `usersOf` | 定稿 19（先列名单）；10.4、10.5（孤儿名单） |

### 10.2 对外的样子（.h，取代第一节「属性」「动作（文件里的）」两段）

```ts
// ═════════════ 属性（刀 3）═════════════

export type PropertySource = "part" | "definition" | "inherited" | "none";
export interface PropertyRead {
  readonly table: string;
  /** 属性（一样最多一行）：那一行的值，按栏名；引用栏 = 指着的那一样的 GUID；栏没有值 = null。没有那一行 = null。明细表 = null。 */
  readonly value: Readonly<Record<string, unknown>> | null;
  /** 明细（一样可以很多行，只在定义上）：每一行的值，照行号的先后。属性表 = null。 */
  readonly rows: readonly Readonly<Record<string, unknown>>[] | null;
  readonly from: PropertySource;
  /** 从哪一样上读来的：部件、定义、传下来时写它的那一级部件。none = null。 */
  readonly at: Where | null;
  /** 部件上那一行在，但栏都没有值：读到「没有」，不往定义上找（设计稿第十节第 14 条）。没有栏的表（藏、锁）不会是 true。 */
  readonly explicitNone: boolean;
  /** 部件那一块和 common 里同名的表，这几栏的类型或宽度对不上：照部件的读（施工单第五节）。空 = 对得上。 */
  readonly mismatch: readonly string[];
  /** 只许在定义上的表，部件上也写了：不算（规矩会拒，正常的文件里没有）。 */
  readonly ignoredOnPart: boolean;
  /** 人的表（这个程序不认识的）；或者程序的表上有人的栏（customColumns 列出是哪几栏）。 */
  readonly custom: boolean;
  readonly customColumns: readonly string[];
}
/** 一份文件的属性读法。只读表和展开的单子，不存任何值（9.9 第 4 条：不留第二份）。 */
export class Properties {
  constructor(file: ProjectFile, home: HomePath);
  /** 单子里第 row 行那个物体的一张表。根物体只有定义上的。 */
  read(x: Expansion, row: number, table: string): PropertyRead;
  /** 这个物体有的全部表：照表的声明排，程序的在前、人的在后（QI-5）。 */
  all(x: Expansion, row: number): readonly PropertyRead[];
  /** 不经物体，直接问一个定义（画出来读材质槽、导出读名字）。 */
  definition(def: string, table: string): PropertyRead;
}

// ═════════════ 动作（刀 3，一份文件里的）═════════════

export type RefusalCode =
  | /* 第一节那十二种 */ "not-editable" | "unsaved" | "pending" | "in-use" | "cycle" | "embedded" | "wrong-kind" | "unknown-guid" | "address" | "not-in-project" | "not-loaded" | "contract"
  | "guid-taken"   // 给的新 GUID 这份文件里已经有行（包括强制删留下的占位：不许借新建把断的接回去）
  | "guids";       // 给的新 GUID 个数不对（detail = { needed }）
export interface Placement {
  /** undefined = 不动；null = 拿掉那一行（= 没写）。 */
  readonly position?: readonly [number, number, number] | null;   // 米
  readonly rotation?: { readonly axis: readonly [number, number, number]; readonly angle: number } | null;   // 度
  readonly scale?: readonly [number, number, number] | null;
  readonly layer?: string | null;   // 层的 GUID
  readonly hidden?: boolean;        // 藏、锁是有没有那一行
  readonly locked?: boolean;
}
export interface PartPatch extends Placement {
  readonly of?: string;   // 摆的换成谁（定义或外来的定义的 GUID）
  readonly in?: string;   // 挪到哪个定义里（同一份文件；GUID 不变）
}
export interface UsersInFile {
  /** 有没装、也没读过名单的块 = false（这时 parts 只列得出读过的块里的）。 */
  readonly complete: boolean;
  /** 摆着它的部件。 */
  readonly parts: readonly { readonly block: BlockId; readonly guid: string }[];
  /** 指着它的资源（材质用贴图、槽行指着材质：报槽所在的定义）。 */
  readonly resources: readonly string[];
  readonly shelved: boolean;
  /** 碰了几块（验收和常驻测试看它：等于提到它的块数，不等于全部块数）。 */
  readonly blocksVisited: number;
}

/** 一份能改的文件上的动作。记着这一步里查绕回来用的东西（10.5），别的不存。刀 5 起由 World 交出（edit() 换文件时换一个）。 */
export class FileActions {
  constructor(file: ProjectFile, home: HomePath);
  // 七个原子的（3a）。新 GUID 一律由调的人给；要几个，guidsNeeded 先问。
  newDefinition(step: Step, a: { readonly guid: string; readonly kind: "empty" | "mesh" | "brep"; readonly geometry?: Uint8Array; readonly name?: string; readonly livesIn?: string; readonly scene?: boolean }): Outcome<Done>;
  setDefinitionProperty(step: Step, a: { readonly definition: string; readonly table: string; readonly value: Readonly<Record<string, unknown>> | null }): Outcome<Done>;
  copyDefinition(step: Step, a: { readonly from: string; readonly guid: string; readonly partGuids: readonly string[] }): Outcome<Done>;
  deleteDefinition(step: Step, a: { readonly definition: string }): Outcome<Done>;
  addPart(step: Step, a: { readonly guid: string; readonly in: string; readonly of: string; readonly placement?: Placement }): Outcome<Done>;
  setPart(step: Step, a: { readonly part: string; readonly set: PartPatch }): Outcome<Done>;
  deletePart(step: Step, a: { readonly part: string }): Outcome<Done>;
  // 组合的（3b）：一样是调的人开的那一步
  makeIndependent(step: Step, a: { readonly part: string; readonly guid: string; readonly partGuids: readonly string[] }): Outcome<Done>;
  replaceDefinition(step: Step, a: { readonly with: string } & ({ readonly parts: readonly string[] } | { readonly from: string })): Outcome<Done>;
  moveInto(step: Step, a: { readonly parts: readonly string[]; readonly into: string; readonly placements?: readonly Placement[] }): Outcome<Done>;   // GUID 不变〔QA-9〕
  purgeOrphans(step: Step, a: { readonly named: readonly string[] }): Outcome<Done>;
  forceDelete(step: Step, a: { readonly guid: string }): Outcome<Done & { readonly users: UsersInFile }>;
  retarget(step: Step, a: { readonly from: string; readonly to: string }): Outcome<Done>;   // 资源（材质、贴图、UV）：指着 from 的引用改指 to〔QA-7〕
  // 问法
  usersOf(guid: string): UsersInFile;
  guidsNeeded(a: { readonly copy: string }): number;   // copyDefinition / makeIndependent 要几个部件的 GUID
}
```

和第一节比，改了的几处：

- 动作从自由函数 `addPart(w, step, …)` 改成 `FileActions` 上的方法：查绕回来的记忆要跟着一份文件、一步走（10.5），放在 World 上就成了整个世界共用的状态〔QA-1〕。
- `custom(h)` 拿掉：人的表、人的栏已经在 `all()` 里（`custom`、`customColumns`）；块一级的人的东西（原样带着的数组、说明）不是哪一样东西的，照旧走 `ProjectFile.custom()`〔QA-11〕。
- `PropertyRead` 加了 `rows`（明细）、`custom`；`mismatch` 从真假换成栏名的列表。
- 读属性用单子的行号，不用句柄（和 9.1 的问法一样；句柄换行号 = `x.rowOf(h)`）。
- `moveInto` 不收新 GUID：同一份文件里挪，身份不变；换身份的是跨文件的「搬家」（设计稿第三节，刀 6 以后）。
- `copyDefinition`、`makeIndependent` 要部件的 GUID：抄出来的定义里每个部件一个新身份，个数先问 `guidsNeeded`，给错 = 拒 `guids`。命令串里写着这些 GUID，两台机器跑出来一样（设计稿 10.16）。
- `retarget` 是新加的：强制删材质之后换一个材质，改的是槽行（10.7）。

### 10.3 属性的读法

一样东西 = 单子里的一行。根物体没有部件，只有它摆的定义。

1. **找部件那一行**：`x.partAt(row).where.guid` → 上一级物体摆的定义的老家那一块（`homeOf`）→ 那一块的 `rowOf(guid)`。都是问索引，O(1)。
2. **分四类表**：

| 哪类 | 表 | 怎么读 |
|---|---|---|
| 摆放 | `position`、`rotation`、`scale` | 只看部件。没写 = `none`（没写是什么意思归契约，这里不垫值） |
| 往里传的 | `in_layer`、`hidden`、`locked` | 部件自己写了 = `part`；没写、往上找到写了的那一级 = `inherited`，`at` = 那一级的部件；一路都没写 = `none`。往上找走 `parent`，深度通常不到 10。值和单子里传下来的一致（`layer[row]`、`LOCKED`；`hidden` 往上找第一个写了的） |
| 只许在定义上 | `ON_DEFINITION_ONLY`、`ON_GEOMETRY_ONLY` 和资源表 | 只看定义。部件上有那一行 = `ignoredOnPart`，照样不算 |
| 别的（名字、人的表……） | 其余的 | 部件上那一行在 = `part`（栏没有值的就是 null；全没有值 = `explicitNone`）；不在 = 看定义，在 = `definition`；都不在 = `none` |

3. **一张表算一个单位〔QA-2〕**：部件上那一行在，就整行用部件的，不按栏一栏一栏回去找定义的。理由：属性 = 一样最多一行，一行是一个意思；按栏拼会出现「造价是部件的、币种是定义的」这种两边各取一半的值，界面上说不清它从哪来。
4. **类型对不上**：同名的表在部件那一块和 common 里各声明一份（人的表是按块声明的，可能不一样）。逐栏比类型和宽度，对不上的栏名进 `mismatch`，值照部件的读。
5. **「这样东西有什么」**（`all`）：照 9.8 问索引——部件那一行 `under(row)`，定义那一行 `under(row)`，合起来照表的声明排（QI-5 的次序，程序的在前、人的在后），再加上从上一级传下来、自己没写的层、藏、锁。不另做一套表的清单。
6. **明细**（材质槽、UV 槽、辅助线）：只在定义上，`rows` 照行号的先后列出来。
7. **不认识的表**：人的表在 `under()` 里本来就有（声明在程序的表后面），`custom = true`。程序的表上的人的栏在 `customColumns` 里，值照样进 `value`。
8. **代价**：`read` = 两三次索引 + 那一行的几栏 + 往上找的那几级；`all` = 这一样挂了几张表。都不扫整块。导出两万到几十万个物体，每个一次 `read`，跟着物体数线性。

### 10.4 每个动作一张小表

共同的：

- 每个动作开头查能不能改：不在能改的那份里 = `not-editable`；嵌入进来的 = `embedded`。拒的时候这一步一格都没写（常驻测试 P10）。
- 落定前的查照数据层现有的三样（名字、槽、口岸块），刀 3 加一样：这一步新加的边里没有绕回来〔QA-5〕。
- 「一步里调一万次」那一栏说的是改完之后的样子，括号里是现在的代码。

**`newDefinition`**

| | |
|---|---|
| 写 | common：`entity`（住着）、`definition`、`name`、`part_block` 或 `lives_in`、`scene`。块：几何（有几何的种类，字节照给的，不拷）；自成一块的加一块空的部件块 |
| 拒 | GUID 这份文件里已经有行 = `guid-taken`（问 10.6 的反查，O(1)）；种类不对、`livesIn` 指着的不是自成一块的定义 = `wrong-kind`；几何的结构不过 = `contract` |
| 一万次 | common 的行跟着次数线性。**自成一块的每个约 145 KB 堆**（全套 30 张表，9.11 末尾），一万个约 1.4 GB；`livesIn` 住进别人那一块的没有这笔。这一条记给刀 4（QA-12） |

**`setDefinitionProperty`**

| | |
|---|---|
| 写 | common 里挂在定义上的那一行：有就改，没有就加，`value = null` 就删 |
| 拒 | 摆放那几张表、往里传的那几张（只在部件上）、资源表本身、不认识的表名 = `wrong-kind`；只在几何上的表写在空的定义上 = `wrong-kind` |
| 一万次 | 每次 `rowOf` + `under()` 找那一行，O(栏数)，线性 |

**`copyDefinition`**

| | |
|---|---|
| 写 | common：新身份 + 挂在 `from` 上的行各抄一份（名字、槽、UV 槽、对称、平滑、人的表，第三十七节第 4 条「拷实体要带着挂着的」）；一行来历（`imports`，how = append，没有 file）〔Q9〕。几何：新的一块，字节对象和 `from` 的同一个（内存里不多一份；文件里是两个条目）。部件：`from` 自成一块的，新的一块；住在别人那一块的，抄进同一块。每个部件新身份（`partGuids` 的先后 = `from` 里部件的行号先后），挂着的行一起抄，占位行用 `refRow` |
| 拒 | `from` 不是这份文件的定义 = `unknown-guid`；外来的 = `wrong-kind`（外来的变成自己的 = 换成追加，刀 6）；`partGuids` 个数不对 = `guids` |
| 绕回来 | 不用查：抄出来的那份还没人摆，它下面的和 `from` 一样 |
| 一万次 | 跟着抄的行数（挂着的行走 `under()`）；自成一块的每份一块，同 `newDefinition` 的 145 KB |

**`deleteDefinition`**

| | |
|---|---|
| 写 | 照现在的 `removeResource`：common 里的行和挂着的行；它里面的部件（自成一块的整块删，住在别人那一块的删它那几个部件和用不着了的占位行）；几何的块 |
| 拒 | 有部件摆着、有资源指着 = `in-use`（`detail` = 10.6 的名单）；有别的定义住在它那一块 = `in-use`（`detail` = 住客）；名单不完整（有没装、没读过的块）= `not-loaded`（`detail` = 那几块）；嵌入的、带着口岸块的 = `embedded` |
| 一万次 | 10.6 的反查之后：每次跟着提到它的块数（**现在：每次 `usersOf` 扫全部块，还要先建一份全部块的名单；一步删一万个、一万块的文件 = 一亿次**） |
| 施工时核 | 自成一块的那一块没装时，现在的代码只删装着的块（`removeResource` 末行），没装的那一块会不会留在文件里 |

**`addPart`**

| | |
|---|---|
| 写 | `in` 的老家那一块：`entity`（新身份）、`part`（`in`、`of` 指着本块的占位行，`refRow`）、`placement` 里给了的摆放、层、藏、锁 |
| 落定前 | 这一步新加的边里没有绕回来（第二层，QA-5） |
| 拒 | `in` 不是有部件块的定义、`of` 不是定义也不是外来的定义 = `wrong-kind`；`in` 的那一块没装 = `not-loaded`；摆进去会绕回来 = `cycle`（`detail` = 那一圈的 GUID，从 `in` 开始）；GUID 已经有 = `guid-taken` |
| 一万次 | 写的部分 O(1)。查绕回来见 10.5 |

**`setPart`**

| | |
|---|---|
| 写 | 摆放、层、藏、锁：那几张表的一行，改、加或删。`of`：`part.of` 指另一个占位行，旧的占位没人指着了就删。`in`：同一块里的另一个定义 = 改 `part.in`；老家在另一块 = 这个部件连挂着的行搬过去，GUID 不变，旧块里的删掉 |
| 拒 | 部件找不到 = `unknown-guid`；换 `of` / `in` 会绕回来 = `cycle`；要搬去的那一块没装 = `not-loaded` |
| 一万次 | 找部件在哪块：10.6 的反查（这份文件里部件的 GUID 只住一块），O(1)。改摆放 O(1)。搬块跟着挂着的行数 |

**`deletePart`**

| | |
|---|---|
| 写 | `deleteEntity`：挂着的行（`under()`）、它那一行；`in`、`of` 的占位行没人指着了一起删（`_deletePartsIn` 已经这么做；`deleteEntity` 现在不删，施工时核留下的占位规矩认不认） |
| 拒 | 找不到 = `unknown-guid` |
| 一万次 | 跟着挂着的行。**现在：块里有人的引用栏时，`_personRefsTo` 每删一个扫一遍那几栏的全部行，一块里删一万个 = 平方。** 改成问索引（人的引用栏也是 ref 栏，`table.ts` 第 395–403 行全部进索引）：`referrersIn(row, 表, 栏)` |

**`makeIndependent`** = `copyDefinition(of(part))` + `setPart(of = 新的)`。来历行照 `copyDefinition`（设计稿 10.2「记着从哪拷的」）。一万次跟着抄的行数。

**`replaceDefinition`**：给 `parts` = 那几个；给 `from` = 摆着 `from` 的全部（问 10.6 的名单）。每个改 `of`，查绕回来用 10.5 的第二种记法：`with` 往下能到的整个算一次，之后每个部件 O(1)。拒：`with` 不是定义 = `wrong-kind`；有一个会绕回来 = 整个拒 `cycle`。一万个 = 一次往下走 + 一万次 O(1)。

**`moveInto`**：每个部件改 `in` = `into`（见 `setPart` 的 `in`），GUID 不变；`placements` 给了就同时改摆放（世界位置要不要保持，调的人算好传进来：同一个定义可能摆了好几处，动作不知道照哪一处保持）。查绕回来用第一种记法（`into` 不变，10.5）。一万个跟着「`of` 们往下走到的不同定义的个数」，每个只走一次。

**`purgeOrphans`**：只删点了名的。先照依赖排：名单里谁也没被名单外的用着的先删（房子摆着门，先删房子再删门，设计稿 10.5）；点了名的有一样已经不是孤儿（名单外有人用着、在架上、是场景）= 整个拒 `in-use`，`detail` 说是哪几样〔QA-10〕。一万个跟着名单里的引用数（10.6 的名单）。

**`forceDelete`**、**`retarget`**：见 10.7。

**`usersOf`**：见 10.6。

### 10.5 加部件：「摆进去会绕回来」怎么查

把定义当成点，「定义甲里有一个摆乙的部件」当成从甲到乙的边。加一个「甲里摆乙」= 加边甲 → 乙。会绕回来，当且仅当乙就是甲，或者从乙往下走得到甲。

1. **只从乙往下走**：乙的孩子 = 乙的老家那一块里乙的占位行 → `referrersIn(那一行, "part", "in")` → 每个部件的 `of` → 那个定义。碰到的只有乙下面那一枝，上面的世界一样都不碰。每个定义只走一次：走过的记在一张表里，键是 GUID，值是第几次查。
2. **叶子当场答**：乙下面没有部件（老家那一块里没有 `part.in` 指着它）= 不会绕回来，O(1)。大多数加的是几何的定义，都是叶子。
3. **外来的定义当叶子**：它的部件在别的文件里，刀 3 不跟过去。施工单第六节：要读的那份文件还没到就放行，展开时标 `CYCLE` 兜底；跨文件的绕回来在刀 4。
4. **路上有没装的块** = 拒 `not-loaded`，`detail` = 那几块，调的人装上再试〔QA-4〕。另一种做法是照读过的名单算：那一块要是住着好几个定义，名单分不出哪条边是谁的，只能往大里算，会把不绕的也拒掉。
5. **一步里的两种记法**（`FileActions` 里，只活在这一步）：
   - **甲 不变的时候**（一直往同一个定义里加：搭一个场景、`moveInto`）：记「已经知道走不到甲的定义」。往下走时碰到记着的就不再往下。只要后来加的边都是从甲出发，这张表一直对：新边从甲出发，到甲的路一条都不会多。加了别的起点的边就清掉。
   - **乙 不变的时候**（同一个乙摆进很多个定义：`replaceDefinition`）：乙第二次来时整个往下走一遍，记下乙能到的全部定义，之后每次只问「甲在不在里面」。只要后来加的边，起点都不在这张表里，它一直对；加了的边起点在表里，它就变大，清掉。被接受的边「某某 → 乙」起点一定不在表里（在的话就绕回来了，会被拒），所以 `replaceDefinition` 一路用同一张。
   - **什么时候清**：删边（删部件、改 `of`、改 `in`）时清乙那张（它可能变小，留着会把不绕的拒掉）；甲那张删边不用清（删边只会让路更少）。退回（`rewind`）、取消、落定、换一步时两张都清。开头看 `doc.writeCount` 和上一个动作写完时记下的不一样（有别的写的人）也两张都清。
6. **代价**（一步里加 N 个）：
   - 都往同一个定义里加：所有的乙往下走到的不同定义，每个只走一次，跟着 N 加上那些定义的个数。
   - 同一个乙摆进 N 个定义：乙下面走一次，之后每个 O(1)。
   - 每次都换甲、乙下面又都摆着同一大片：每次都要往下走，跟着 N 乘那一片的大小。这是最坏的情形，如实写在这里。例：一万个不同的甲，每个摆一个底下有一千个定义的库，就是一千万次一步一步走（约一秒）。
   - 以后要是真碰上最坏的情形，可以换成随着改动维护的先后次序（每个定义一个序号，边总是从小指到大，加边时只重排两头之间那一段）。接口不用变。现在不做：要多一份跟着整份文件的派生状态，没装的块又让序号说不准。
7. **第二层**〔QA-5〕：数据层落定前，照变动清单拿出这一步新加、改过的 `part` 行，用同一个查法查一遍。不经过 `FileActions`、直接调 `ProjectFile.addPart` 的（测试、转换工具、以后的粘贴）也拦得住。代价跟着这一步新加的边。有了这一层，存盘时就不会再碰到「块里绕回来了，拒存」。

### 10.6 「有人用」和名单：问反查，不扫整份

**现在**：`usersOf(guid)` 先建一份全部块的名单，再对每一块问 `rowOf(guid)` 和「那一行算不算被用着」。一次 = 全部块数；删的时候每个都问一次，就是平方。

**提议**：文件一级加一张反查：**每个 GUID 在哪几块里有占位行**。「有人用」只看这几块，加上 common 里指着它那一行的引用。

- **怎么建**〔QA-3〕：
  - **乙（推荐）**：在 `lib/file-format` 里，只记占位行（`absent = 1`），跟着变动清单走（和展开同一个做法：`writeCount` 变了就拉 `openChanges()`，装载看 `loadCount`）。没装、读过名单的块，把读过的名单反过来放进同一张。自检时和从头建的比。
  - 甲：在 `lib/undo-tables` 的 Doc 上，跟着 guid 那一栏的写一起改（和每张表自己的 `rowOf` 同一处），连住着的行都记，不会漂；代价是每一行实体多一份反查的位置。
- **完整不完整**：记一个数，「没装、也没读过名单的部件块有几块」。不是 0 = `complete: false`。
- **名单里的部件**：每个提到它的块里，那个占位行 → `referrersIn(行, "part", "of")` → 部件的身份。`resources` = common 里指着它的那几栏（`material.texture`、槽行的 `material`……）。
- **代价**：跟着提到它的块数和名单的长度。`blocksVisited` 报出来，常驻测试守它（P4）。
- **内存**：每个（GUID，块）一格。占位行本来就是「这一块提到外面的谁」，个数和读过的名单同一个量级。
- **用它的地方**：`deleteDefinition` 的「有人用」、`forceDelete` 的名单、`purgeOrphans` 的「还是不是孤儿」、`replaceDefinition({ from })`、`setPart` 找部件在哪块、`newDefinition` 的 `guid-taken`。
- 列表页（很多样一起问）照旧整份扫一遍、反着建（9.8 第 5 条，刀 5 的事）；孤儿的整份名单照旧用 `ProjectFile.orphans()`。

### 10.7 强制删

**做法**：

1. 先拿名单（10.6），名单不完整 = 拒 `not-loaded`。
2. 删它自己的：挂在它上面的行、它的块（几何、贴图、自成一块的部件块）、它里面的部件。
3. common 里它那一行：common 里还有引用指着它，就留成占位（`absent = 1`，GUID 留着）；没有就删。
4. 指着它的行一行不动：
   - 别的块里的占位行照旧，现在 common 里找不到住着的了 = 断的引用（第 57 条：合法）；
   - common 里指着它那一行的（材质的 `texture`、槽行的 `material`）现在指着占位 = 断的。
5. 交回删之前的名单。

**拒**：嵌入的 = `embedded`。有别的定义住在它那一块 = `in-use`（`detail` = 住客）：删了那一块，住客的部件就没了，违反「行一行不少」。

**撤销**：一步，全回来（常驻测试 P5：撤销后整份存出来的字节和删之前一样）。

**定稿场景 19**：强制删被三个材质用着的贴图。

- 名单 = 三个材质；
- 贴图的块和它挂着的行没了，它在 common 那一行留成占位（三处指着）；
- 三个材质的行、栏一格不变，`texture` 指着的变成断的；
- 撤销全回。

**施工单第二十一节第 1 件**：强制删材质。

- 槽行都留着，指着占位；
- 面上存的是槽的编号，几何的块不碰、不用装。
- 替换 = `retarget({ from: 旧材质, to: 新材质 })`：`referrersIn(旧那一行, "material_slot", "material")` 逐行改指新的，跟着槽行数；旧的占位没人指着了，同一步删掉。
- 不碰面、不读几何。

**和「不自愈」**：断了就是断了，不拿默认的顶上。用同一个 GUID 新建一个，不许把断的悄悄接回去：`newDefinition` 撞上占位 = `guid-taken`（P6）。接回去只有两条路：撤销，或者 `retarget`。

**要数据层加的**：`removeResource(step, guid, { force: true })`：跳过「有人用」那一查，第 3 步的占位照上面留。另外契约要写明，common 里没有来历行的占位 = 这份文件里被强制删掉的东西，断的〔QA-6〕。施工时先核现在的规矩认不认槽行、`material.texture` 指着这种占位。

### 10.8 动作不碰展开：怎么守

- 动作的代码放在 `lib/definition-graph/actions/` 下。
- **守卫**（照 `test/file-format-guard.test.ts` 的样子，加进 definition-graph 的守卫）：`actions/` 下的文件，值的 import 只许来自 `lib/file-format`、`lib/undo-tables`；`expansion.ts`、`pool.ts`、`graph.ts` 只许 `import type`；不许出现 `.sync(`、`.expand(`。
- **常驻**：随机测试里每一步之后，增量的展开等于从头展开（刀 2 已有的对拍，接上动作）。
- `Properties` 是读的，可以读单子（它要 `parent`、`layer`、`flags`）。它不写表、不写展开，守卫里单独一条：`properties.ts` 不调任何写的方法（`addRow`、`set`、`deleteRow`、`touch`、`begin`）。

### 10.9 四句

1. **开销跟着什么涨**：
   - 每个动作跟着它写的行（都问索引）。两处例外：查绕回来跟着 10.5 的那几种；「有人用」跟着提到它的块数（10.6）。
   - 现在的代码里跟着文件大小翻的四处，刀 3 改前三处：
     1. `usersOf`、`removeResource` 每次扫全部块，还先建一份全部块的名单 → 10.6；
     2. `deleteEntity` 的 `_personRefsTo` 在块里有人的引用栏时每次扫那几栏的全部行 → 问索引；
     3. `addDefinition`、`addPart` 自己铸 GUID（`crypto.randomUUID`）→ 改成参数里给（〇第 6 条早定了「GUID 由调的人传」，这里只是落到数据层的签名上）；
     4. 每个自成一块的定义建全套 30 张表 → 刀 4（QA-12）。
2. **常走的路上新开什么**：
   - 每次动作一个 `Outcome` 和一个 `Done.guids` 数组；一万次就是一万个小对象，可以接受。
   - `hookedRows` 每次新开一个 `Set` 和一个 `Map`：改成直接走 `under()`，不新开。
   - 查绕回来的两张表跟着这一步走到的定义数，不跟着次数。
   - `read` 每次一个结果对象加一个值的记录，导出几十万个就是几十万个，读完就丢。
3. **内存还不还**：
   - 两张记忆在落定、取消、退回、换步时放掉。
   - 反查里一格跟着占位行走，行没了格就没了。
   - 强制删留下的占位，最后一个指着它的走了就删（`retarget`、`deletePart` 里顺手）。
   - 删掉的行留在撤销记录里，那是撤销的事，跟着撤销的深度。
4. **同一份有没有两份**：
   - 抄出来的定义：内存里几何的字节是同一个对象，文件里是两个条目（是两个定义，应当两份）。
   - 反查是索引，不是数据。
   - `Properties` 不缓存任何值，每次读表。
   - 展开自己那一份摆放（层池）照 9.9。

### 10.10 验收（照第四十节的线；和常驻测试分开）

量法：三档，每档差十倍；每档至少 5 次取最小值；每步之前不 gc；报每档单价（时间 ÷ 个数）；线看最大的两档，十倍的量 ≤ 12 倍，超了用三档的单价说明多出来的是什么。脚本加在 `test/probes/bench-definition-graph.mts`（新的几组），不进 `npm test`。

1. **一步里加、删、挪 N 个部件**，N = 一千、一万、十万。每个摆同一个几何定义（叶子）。分开报三段：动作（写表）、落定、展开那一侧（收单子 + `sync`）。两种摆法：
   - 甲：都在一个场景里（一块）。
   - 乙：摊在一千块里（每块 N ÷ 1000 个）。十万个部件放在一千块里就够，不用十万块（每块 145 KB，十万块造不出来，9.11 末尾）。
2. **一步里删 N 个没人用的定义**，N = 一千、一万、十万：住进三十个共用的块里（`livesIn`），不各自成块（同上）。这一条看的是 10.6：改之前是平方，改之后单价不涨。报 `blocksVisited` 的和。
3. **一步里往同一个定义里加一万个部件，每个摆的是一棵底下有一百个定义的树**：单价不跟着 N 涨（10.5 第一种记法）。再量一档「每次都换甲」的，报单价，不设线（10.5 第 6 条的最坏情形，只报数）。
4. **`replaceDefinition` 一千、一万、十万个部件**：查绕回来只走一次（报走过的定义数）。
5. **属性**：导出式地对一千、一万、十万个物体各 `read` 一次名字，单价不涨；`all` 对一个挂了二十张表的物体，报一次多少微秒。
6. **定稿场景 19、第二十一节第 1 件**：照 10.7 的步子走，数行数（删之前、强制删之后、撤销之后），存出来的字节撤销后和删之前逐字节一样。
7. **23 份真文件**（只读检疫目录里那一份，内存里改，不写回、不进仓）：每份跑一串随机的动作带撤销重做，展开和从头展开按路径比 0 差，表的自检 0 条。只报数。
8. 内存只报数：每步之后的堆、撤销记录多大。

### 10.11 常驻测试（每条性质配一个会红的场景）

| # | 性质 | 会红的场景 |
|---|---|---|
| P1 | 加部件会绕回来就拒 | 甲摆乙、再乙摆甲 → 第二下拒，`detail` = 甲乙甲；自己摆自己；三层绕回来；跨块绕回来；摆外来的照做 |
| P2 | 记忆不说错 | 同一步里先往甲里加、再往丙里加一个摆甲的（甲那张该清），然后乙摆丙要拒；删了一条边之后，原来会绕的现在要放行（乙那张该清）；退回之后两张都清 |
| P3 | 有人用就拒，名单不多不少 | 删被三个部件摆着的定义 → `in-use`，名单正好那三个（块 + GUID）；住着别人的定义 → `in-use`，`detail` 是住客 |
| P4 | 名单问反查，不扫整份 | 一万块的文件里问一个只在两块里出现的 GUID：`blocksVisited` = 2 |
| P5 | 强制删不丢行，撤销全回 | 场景 19 和强制删材质（10.7）：行和栏逐格比；几何块的记号不变；撤销后存出来的字节和删之前一样；重做后和删之后一样 |
| P6 | 新 GUID 撞了就拒 | 撞上住着的；撞上强制删留下的占位 |
| P7 | 属性的读法 | 设计稿 10.14 三格（定义 100、部件 120、部件明写没有）；层、藏、锁传下来的 `from = inherited`、`at` = 写它的那一级；只许在定义上的只看定义；类型对不上照部件的读、`mismatch` 列出那一栏；人的表列出来、排在程序的表后面；引用栏读出来是 GUID |
| P8 | 动作不碰展开 | 守卫（10.8）；随机里展开 = 从头展开 |
| P9 | 同样的命令串同样的字节 | 同一串动作在两个新文件上跑，存出来逐字节一样（设计稿 10.16） |
| P10 | 拒的时候什么都没写 | 每一种拒之后 `doc.writeCount` 没动 |
| P11 | 没装的块说出来 | 路上有没装的块时加部件 → `not-loaded`，`detail` 里有那一块；`usersOf` 的 `complete = false` |
| P12 | 第二层拦得住 | 绕过 `FileActions` 直接调 `ProjectFile.addPart` 做出一圈 → 落定被拒 |

**随机**：十三个动作，参数随机（会被拒的也出），夹着撤销、重做、退回、取消。每一步之后查：

- 表的自检 0 条；
- `file.check()` 0 条（随机里故意做的断只剩强制删的那几种，单独数）；
- 增量的展开等于从头展开（按部件路径）；
- 反查等于从头建的；
- 每次拒之后什么都没写。

**弄坏清单**（每一处改坏都要有一条红）：

1. 甲那张不清 → P2；
2. 乙那张删边不清 → P2；
3. 跳过「有人用」 → P3；
4. 反查漏跟一种写（撤销、装载） → 随机里反查对不上；
5. 强制删把 common 那一行删了 → P5；
6. 新建不查撞 GUID → P6；
7. 属性按栏回去找定义 → P7；
8. `actions/` 里值 import 了展开 → 守卫；
9. 删部件不删用不着的占位 → 随机里的自检（施工时先定规矩认不认）；
10. 落定前那一层关掉 → P12；
11. 拒的分支先写了一格再拒 → P10。

### 10.12 刀 3 末尾的两件小事（总账 2.216）

**① 戳的计数器过 2^31**

现在有四处，计数器都是普通的数，戳存在 32 位的数组里：

| 地方 | 计数器 | 什么时候加一 |
|---|---|---|
| `table.ts` | `_stampN` / `_stampArr` | 每次 `touch` |
| `graph.ts` | `_gen` / `_stamp` | 每次收单子 |
| `pool.ts` | `_stamp` | 每次成批重找 |
| `expansion.ts` | `_round` / `_tR` | 每次 `sync` |

- 过了 2^31，存进数组的变成负数，比较永远不等：
  - `touch` 之后经视图写 = 抛「这一行没声明」；
  - 别的几处是同一块记两遍（白干）。
- 过了 2^32 又回到旧值，比较会错着说「这一轮记过了」= 真的漏。
- 一秒 60 轮，四百多天才到 2^31；页面重开归零。
- **推荐**：一个小函数，到 2^31 − 1 时把那个数组整个清成 0、计数器从 1 重来（2^31 轮才清一次，摊下来是零）。
- **测试**：把计数器直接设到 2^31 − 3，再跑五轮，结果照样对。

**② 裸数组的可写视图和引用栏**

核过了，引用栏拿不到可写视图，索引不用跟：

- 引用栏只许 i32、宽度 1（`decl.ts` 第 100 行）；
- `touch` 只给 f64 栏（`table.ts` 的 `touch`，不是 f64 = 抛；`test/undo-tables/attacks.ts` 第 509 行守着）。

剩一个口子：`col()` 交回的是那一栏的数组本身，类型上只读（`Numbers`），运行时强转了能写。

- 开发模式下，每次发布都把每张表每一栏（引用栏在内）和上一次的影子逐格比，没走表的写 = 抛（`doc.ts` 第 866–882 行）。
- 自检会拿索引和从头建的比。

**推荐**：不改代码，补一条常驻测试——开发模式下强转写 `part.of` 一格，下一次落定抛「unrecorded write」（现有那条测的不是引用栏）。以后要是 `touch` 放开给 i32，引用栏要排除，写进那一处的注释。

### 10.13 要统筹定的、要 user 定的

**要统筹定的**（这一节新冒出来的；正文按推荐写的）：

- **QA-1 动作的形状**：一份能改的文件一个 `FileActions`，记忆跟着它；刀 5 由 World 交出。第一节的自由函数换成方法。
- **QA-2 部件盖定义按整张表，还是按栏**：推荐按整张表（10.3 第 3 条）。
- **QA-3 文件一级的反查**：推荐乙（`lib/file-format`，只记占位行，照变动清单跟，自检和从头建的比）；另一种是甲（`lib/undo-tables`，跟着 guid 的写，连住着的都记）。都是数据层的改动。
- **QA-4 加部件的路上有没装的块**：推荐拒 `not-loaded`；另一种是照读过的名单往大里算。
- **QA-5 落定前的第二层**（这一步新加的边里没有绕回来，在数据层）：推荐加。
- **QA-6 强制删在 common 留下的占位**：契约要写一句它是什么意思（10.7）。是契约的改动。
- **QA-7 `retarget` 进不进 3b**：推荐进（第二十一节第 1 件的「替换 = 改槽行」靠它）。
- **QA-8 两处施工时要核的旧行为**：删定义时没装的自成一块的部件块怎么走；删部件后用不着的占位行规矩认不认。核完报，不顺手改规矩。
- **QA-9 `moveInto` 不换 GUID**：推荐不换，`.h` 里原来的 `guids` 参数拿掉。
- **QA-10 清孤儿点了名的已经不是孤儿了**：推荐整个拒、说是哪几样；另一种是跳过它、照删别的、报出来。
- **QA-11 `custom(h)` 拿掉**：并进 `all()`（`custom`、`customColumns`）。
- **QA-12 刀 4 开工的第一件候选**：部件块只建用到的表，不建全套 30 张。每块约 145 KB 降到几 KB，十万块那一档靠它才造得出来（9.11 末尾）。数据层的改动，契约里「一块有哪些表、没建的表等于什么」要说清。
- **QA-13 两件小事**：① 推荐到头清一次；② 推荐不改代码、补一条测试（10.12）。
- **Q9**（第七节挂着的）：`copyDefinition` 的来历行写 `how = append`、没有 file。设计稿 10.2「记着从哪拷的」已经定了要记；这里只剩写法。

**要 user 定的**：没有新的。用法、场景都在定稿和设计稿里。

**刀 3 怎么切**（照 4.3）：

- 数据层先单独一个提交：GUID 由调的人传、10.6 的反查、`_personRefsTo` 问索引、`removeResource` 的 `force`、落定前的第二层。
- 然后 3a：`Properties` + 七个原子的 + 10.5。
- 然后 3b：四个组合的 + 强制删 + `retarget` + `usersOf` 的名单。
- 两件小事放在 3b 末尾。
- 粗估：数据层 400–700 行，3a 900–1300 行，3b 700–1000 行（实现 + 测试，偏差可能有一倍）。
