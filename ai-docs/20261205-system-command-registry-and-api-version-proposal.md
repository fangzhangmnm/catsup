# 部件引擎工单第 2 刀：系统层的命令登记册、API 的号的底子——现状和提案两份接口头文件

> created 2026-12-05 by Claude Fable 5.2 · as-of 三维本地 main 852de661（v0.20.2，第 1 刀之后）
> 提案，user 没批；批之前不动程序。工单 = `ai-docs/20261204-part-engine-workorder.md` 第 2 刀。
> **2026-12-05 同日谈过之后这一页不作数了，留作经过**：登记册和门合成了一样东西 `APIRegistry`；元婴不为 API 加口（`compileParams`、`apiModules` 都撤了），参数的样子整个搬到 API；号的守卫只在升 app 的版本号时对。做出来的样子看 `CLAUDE.md` 第五节「APIRegistry」一条和部件引擎工单第 2 刀的状态行。
> 名字全部是提的，标【名字待定】；user 改口以 user 为准。

## 一、现状（读代码）

1. 命令登记册只有一张，住元婴：`src/document-model/command-registry/`。登记一条命令 = 名字、说明、级、参数的样子、`run(w: AssetWriter, pass: WritePass, args, comment)`——`run` 拿到的就是元婴的写入口。
2. 元婴外面的人登记命令的路 = 文档的登记单 `Registration.commands(reg: CommandRegistry<AssetWriter>)`。自由建模的 47 条 `mesh.*` 就是这么登记的，所以拿着写入口。全仓元婴外面 import `AssetWriter` 的正好三个文件：`src/freeform/index.ts`、`src/freeform/commands.ts`、`src/freeform/kernel/edit-mesh-on-asset.ts`。
3. 现在登记册里的组：`document.asset` 20 条、`document.part` 7 条、`part` 1 条（`part.makeUnique`，第 3 刀搬走）、`mesh` 47 条；另有 `history.undo` / `history.redo` 两个动作（不是命令）。
4. 叫命令的门 = 文档的手势的口。用户态实际用到的只有这些（工具的底座 `ToolDoc`、交互的动作门、马后炮模块、文档的生命周期、总接线）：
   `beginGesture`、`insertMark`、`rollbackToMark`、`appendCommand`、`publishFrame`、`commitGesture`、`cancelGesture`、`runGesture`（含 `joinTopHistoryStep`）、`adjustLastGesture`、`lastComments`、`topHistoryStep`、`undo` / `redo` / `canUndo` / `canRedo`、`gestureOpen`、`writeLocked`。
   `modifyPreviousCommand`、`reopenGesture`、`gestureCommands` 产品里没有人叫（只有测试和开发脚本叫）。
5. 号：API 没有任何号。命令清单 `api/commands.md` 照登记册生成，过期由 `test/command-replay.test.ts` 查；没有「对外的样子变了要升号」的守卫。

### 现状的接口头文件（节选；整份 = `api/src/document-model/command-registry/index.d.ts`、`api/src/document-model/document/index.d.ts`）

```ts
// src/document-model/command-registry
export type Tier = "low" | "high";
export interface CommandSpec<W> {
  readonly name: string;                       // "<组>.<动作>"，组 = 最后一个点之前
  readonly doc: string;
  readonly tier: Tier;
  readonly params: { readonly [key: string]: Param };
  run(w: W, pass: WritePass, args: Args, comment: (c: CommandComment) => void): unknown;   // w = 元婴的写入口
}
export interface CommandInfo { readonly name: string; readonly group: string; readonly tier: Tier; readonly doc: string; readonly params: { readonly [key: string]: Param } }
export declare class CommandRegistry<W> {
  define(spec: CommandSpec<W>): void;
  list(): readonly CommandInfo[];
  get(name: string): CommandInfo | undefined;
}

// src/document-model/document
export interface Registration {
  readonly name: string;
  commands?(reg: CommandRegistry<AssetWriter>): void;      // ← 元婴外面拿到写入口的唯一一条路
  rules?(derived: () => DocumentDerived): readonly Rule[];
  derived?(src: DerivedSource): { readonly [name: string]: unknown };
  readonly properties?: Readonly<Record<string, Version>>;
  readonly geometryTypes?: Readonly<Record<string, Version>>;
  atDoor?<A extends LoadedAsset>(asset: A): { readonly asset: A; readonly notes: readonly DoorNote[] } | null;
}
export interface Document {
  beginGesture(label: string, opts?): void | JoinRefused;
  appendCommand(name: string, args?: Arg): unknown;        // 跑一条、立一个记号；跑完元婴查规矩
  modifyPreviousCommand(name: string, args?: Arg): unknown;
  insertMark(): number;                                    // = 这一步里已经跑了几条命令
  rollbackToMark(mark: number): void;
  publishFrame(): void;
  commitGesture(): "committed" | "nothing";
  cancelGesture(): void;
  runGesture(commands: readonly Call[], opts?): unknown[] | JoinRefused;
  reopenGesture(): boolean;
  adjustLastGesture(step: HistoryStepId, commands: readonly Call[]): HistoryStepId | null;
  readonly gestureOpen: boolean;
  readonly gestureCommands: readonly Call[] | null;
  lastComments(): readonly CommandComment[];
  undo(): boolean; redo(): boolean; canUndo(): boolean; canRedo(): boolean;
  topHistoryStep(): HistoryStepId | null;
  commands(): readonly CommandInfo[];
  readonly reader: AssetReader; readonly dependency: DepReads; readonly parts: PartReads;
  // ……（检查点、派生数据的名单、修改门、听变动：这一刀不碰）
}
```

## 二、提案

### 2.1 住哪、叫什么【名字待定】

- 目录 `src/systems/api/`。系统层；不碰浏览器的全局、不 import 用户态。里面三个文件：
  - `registry.ts` —— 系统层的命令登记册，类名 `SystemCommandRegistry`。
  - `door.ts` —— 叫命令的那一个门，类型名 `Api`，建它的函数 `createApi(document, 各家系统的登记单)`。
  - `version.ts` —— API 总的号 `API_VERSION`。
- 「门」不是官方词，工单里写的是「那一个门」；`Api` 这个类型名对应官方词 API（整个接口）。

### 2.2 登记一条系统层的命令长什么样

```ts
// src/systems/api/registry.ts
import type { Param } from "../../document-model/command-registry/index.ts";   // 参数的样子：和元婴用同一套，不抄第二份
import type { Version } from "../../backward-compatibility/index.ts";

/** 一条系统层的命令跑的时候拿到的全部：读的入口 + 「叫一条命令」。没有写入口。 */
export interface CommandContext {
  readonly reader: AssetReader;
  readonly dependency: DepReads;
  readonly parts: PartReads;
  /** 叫一条已登记的命令：文件模型 API 的交给元婴（元婴跑完照旧查规矩），系统层的交给这张登记册。
   *  没登记的名字 = 抛。交回那条命令交回的东西。被叫的那一条说的话自动算进这一条说的话里。 */
  call(name: string, args?: Arg): unknown;
}
export interface SystemCommandSpec {
  readonly name: string;                                  // "<模块>.<动作>"；模块 = 最后一个点之前，必须是这一家声明过的
  readonly doc: string;                                   // 一句英文说明
  readonly params: { readonly [key: string]: Param };
  run(ctx: CommandContext, args: Args, comment: (c: CommandComment) => void): unknown;
}
/** 一家系统交的登记单。 */
export interface SystemRegistration {
  readonly name: string;                                  // 哪一家，如 "parts"
  readonly modules: Readonly<Record<string, Version>>;    // 这一家的模块（一个前缀一个）→ 现在的号，如 { part: version(1,0,0) }
  commands(reg: SystemCommandRegistry): void;
}
export declare class SystemCommandRegistry {
  define(spec: SystemCommandSpec): void;                  // 名字不合规矩、重名（和文件模型 API 重名也算）、模块没声明 = 抛
}
```

例子（第 3 刀会写的样子，不在这一刀里）：

```ts
reg.define({
  name: "part.duplicate", doc: "Places one more copy of each given part right after it.",
  params: { owner: { shape: { kind: "guid" } }, parts: { shape: { kind: "list", of: { kind: "guid" }, unique: true } }, newGuids: { shape: { kind: "list", of: { kind: "guid" }, unique: true } } },
  run(ctx, a) { for (……) ctx.call("document.part.add", { …… }); },
});
```

一条系统层的命令怎么算跑成、怎么算被拒：

- 参数的样子不对 = 说一句 `badArgs`、不跑，和元婴的登记册一样。
- 跑的当中任何一条被叫的命令被元婴拒了、或者 `run` 自己抛了 = 文档回到这一条系统层的命令之前（门在跑之前记下元婴的记号，退回去），原样往外抛。元婴不知道为什么有人退回记号。
- `run` 抛 `CommandCanceled`（带一句话）= 同样退回去，把那一句说出来、交回 undefined，不往外抛。和元婴的登记册有一处不同：元婴那边「写过了就照旧抛」，这里因为退得回去，一律退回、说一句。【AI 提的】

### 2.3 那一个门：手势、马后炮、再做一次上一步怎么走

```ts
// src/systems/api/door.ts
export type CommandLayer = "document-model" | "system" | "adapter";
export interface ApiCommandInfo { readonly name: string; readonly module: string; readonly layer: CommandLayer; readonly doc: string; readonly params: { readonly [key: string]: Param } }
export interface ApiModuleInfo { readonly prefix: string; readonly version: Version; readonly layer: CommandLayer }

export interface Api {
  readonly version: Version;                               // API 总的号
  modules(): readonly ApiModuleInfo[];
  commands(): readonly ApiCommandInfo[];                   // 文件模型 API + 系统层的 + adapter 里的，一张清单

  // 手势：名字和现在文档的口一样；「一条命令」= 人叫的那一条（一条系统层的命令算一条，不管里面叫了几条）
  beginGesture(label: string, opts?: { readonly joinTopHistoryStep?: boolean }): void | JoinRefused;
  appendCommand(name: string, args?: Arg): unknown;
  insertMark(): number;
  rollbackToMark(mark: number): void;
  publishFrame(): void;
  commitGesture(): "committed" | "nothing";
  cancelGesture(): void;
  runGesture(commands: readonly Call[], opts?: { readonly label?: string; readonly joinTopHistoryStep?: boolean }): unknown[] | JoinRefused;
  adjustLastGesture(step: HistoryStepId, commands: readonly Call[]): HistoryStepId | null;   // 马后炮；再做一次上一步用的是 runGesture
  readonly gestureOpen: boolean;
  lastComments(): readonly CommandComment[];

  undo(): boolean; redo(): boolean; canUndo(): boolean; canRedo(): boolean;
  topHistoryStep(): HistoryStepId | null;
}
export declare function createApi(document: Document, systems: readonly SystemRegistration[], adapter: readonly AdapterDeclaration[]): Api;
/** adapter 里的模块（现在只有自由建模的 mesh）：命令还登记在元婴的登记册里，号在这里交。 */
export interface AdapterDeclaration { readonly name: string; readonly modules: Readonly<Record<string, Version>> }
```

- 用户态（工具的底座、交互的动作门、马后炮模块、文档的生命周期）、公共随机乱走、命令清单的脚本、以后的 MCP：叫命令、列命令都只经 `Api`。读、听变动、检查点、修改门照旧直接问文档，这一刀不动。
- 手势、马后炮、再做一次上一步的用法不变：用户态照旧拿着一串「名字 + 参数」来叫，名字是系统层的也一样。门在里面把「人叫的第几条」对到「元婴的第几个记号」。
- 马后炮（把最上面一步换参数重做）由门用元婴现成的口拼：重新打开最上面那一步 → 退到开头 → 照新的一串跑 → 落定。
- `modifyPreviousCommand`、`reopenGesture`、`gestureCommands` 门上不放（产品里没有人用）。
- 撤销历史里记的是元婴的命令（系统层的命令展开之后叫的那几条 `document.*`）；撤销、重做照旧归元婴。

### 2.4 元婴要不要动

工单里写的是「多半不用动」。读代码之后要动两小处，都是加口，要 user 点头：

1. **查参数的样子的那个函数交出来**。现在它是元婴的命令登记册里不对外的函数。系统层的登记册要用同一套参数的样子，不抄第二份 → 命令登记册多交一个纯函数（不碰文档）：
   ```ts
   // src/document-model/command-registry
   export declare function compileParams(params: unknown, at: string): { readonly params: { readonly [key: string]: Param }; mismatch(args: unknown): string | null };
   ```
2. **文件模型 API 的模块的号由元婴自己交**（「内核只知道内核，号也是它自己的」）。照 property 的定义那一套（谁定义谁交）：
   ```ts
   // src/document-model/document
   export interface Registration { /* ……现有的…… */ readonly apiModules?: Readonly<Record<string, Version>> }   // 如 { "document.asset": version(1,0,0) }
   export interface Document { /* ……现有的…… */ readonly apiModules: Readonly<Record<string, Version>> }          // 各张登记单交的收成一张表；不比号
   ```
   元婴的登记册里一条命令的组没有声明过号、又不在 adapter 的声明里 = 建门的时候抛。

不动的：立记号、退回记号、每条命令之后查规矩、手势的口、`Registration.commands` 的形状（adapter 还要用它）。

### 2.5 圈 adapter

- 守卫（新的一组，放 `test/workpiece-view-imports-guard.test.ts`）：`src/document-model/` 外面，import `AssetWriter`、`WritePass`、`CommandRegistry` 的只许是那三个文件；`src/systems/`（除了以后搬进来的 adapter）一个都不许。
- 元婴的登记册里不是 `document.*` 的命令，只许来自 adapter 的声明（现在 = `mesh`）和暂住的 `part.makeUnique`（第 3 刀搬走，守卫里写明到第 3 刀为止）。
- 命令清单 `api/commands.md` 每条多一栏「哪一层」（文件模型 API / 系统层 / adapter）；API 表的脚本照这一栏标。

### 2.6 号的底子

```ts
// src/systems/api/version.ts
export declare const API_VERSION: Version;                 // 总的号：只管骨架（怎么叫、名字的规矩、有哪几个模块）

// src/backward-compatibility/api-surface.ts（版本的比较只许在这个文件夹里）
export type Bump = "none" | "minor" | "major";
/** 两份对外的样子比出来：这个模块至少要升哪一位。删了、改名、参数的样子变了 = major；加了命令、加了可以省的参数 = minor。 */
export declare function bumpNeeded(before: ModuleSurface, after: ModuleSurface): Bump;
export declare function bumpDone(before: Version, after: Version, needed: Bump): boolean;

// src/backward-compatibility/api-name-changes.ts —— 改名和退役的表（数据，只增不减；现在是空的）
export type ApiChange =
  | { readonly module: string; readonly atMajor: number; readonly kind: "rename"; readonly from: string; readonly to: string }
  | { readonly module: string; readonly atMajor: number; readonly kind: "retire"; readonly name: string }
  | { readonly module: string; readonly atMajor: number; readonly kind: "params"; readonly name: string; readonly note: string };
export declare const API_NAME_CHANGES: readonly ApiChange[];
```

- 快照 `api/api-surface.json`（生成的，进仓）：API 总的号、每个模块的号、每条命令的名字、说明、参数的样子。生成 = `node scripts/gen-api-surface.mts`。
- 守卫 `test/api-surface.test.ts`：现在的样子和快照比，要升的那一位没升 = 红；升了 = 重新生成快照。签名没变、意思变了的，机器看不出来，由改的人自己升。
- 模块升 major 的那一次，守卫要求改名和退役的表里有对应的行。
- 起点：各模块 1.0.0、API 总的号 1.0.0，从第 1 刀改完名字的那一刻算；之前的名字不算出过门。【AI 定的默认，user 没单独回】
- 现在有号的模块：`document.asset`、`document.part`、`history`（元婴交）；`mesh`（adapter 交）；`part`（现在只有 `part.makeUnique`，暂时由元婴交，第 3 刀起由部件引擎交）。
- 不做的（照工单）：调用方的号和程序的号对不上怎么办的判断、迁移脚本的工具、老名字的兼容。

## 三、要 user 回的

1. 目录 `src/systems/api/`、类名 `SystemCommandRegistry`、门的类型名 `Api`：用这三个名字，还是换。
2. 一条系统层的命令拿到的东西 = 读的入口三样（`reader`、`dependency`、`parts`）+ `call`：够不够、多不多。
3. 手势的口从文档搬到门上（名字不变，用户态以后只经门叫命令）：同意不同意。
4. 元婴加的两个口（查参数的样子的函数、模块的号）：批不批。
5. 号从 1.0.0 起算：同意不同意。
6. 被叫的命令说的话自动算进外面那一条说的话里；`CommandCanceled` 一律退回、说一句：这两处是 AI 提的做法。
