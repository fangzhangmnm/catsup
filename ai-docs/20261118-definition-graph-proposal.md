# 第 3 集刀 0 ②：lib/definition-graph 的接口和数据层的改法（提案）

> created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
> as-of foundation-1 f89f4a21（数据层 = 刀 5 丁 f6210dfc 之后的样子；契约号 4；契约 11 读到第 12 条）；第八节 as-of foundation-1 237de54c（edited by Claude Opus 5.5 2026-11-18）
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

第 ② 段之后实测（edited by Claude Opus 5.5 2026-11-18；量的脚本不进仓，造法同 `test/file-format-scale.ts` 的村、城两档，图换成 64 字节）：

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
