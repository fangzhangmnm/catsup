# 大刀的施工单（第零刀、第一刀）

> created 2026-11-21 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1 提交 61e68ccf（只在本机）
> user 11-21 夜：「开始做，第零刀20min，做完直接进第一刀，30min，然后停」。
> 设计 = `ai-docs/20261121-workpiece-as-data-structures-design.md`（第二稿，为准）；大局的图 = `ai-docs/20261121-big-picture.svg`。
> 这一页只给定义和接口，机制你定。后面几刀等 user 说开再写。

## 总则

1. **卡住就停下来报，不自己选**：这一页里两句话顶着；照定义做不下去；要新增一条跨到别的世界的 import（lib 里 import `src/`、画画内核、node 的包，都算）。
2. **测试只许用公开的面**（库的 `index.ts` 出口）。
3. 统筹的说法是读代码得的，没跑过。和代码对不上，以代码为准，写进报告。
4. 提交：只提交自己的文件，不用 `git add -A`；不推远端；`src/paint/kernel/` 不许改；`journals/` 不碰。
5. 测试的节奏：平时点名跑（`node test/par.mjs --files=…`）；**每个提交之前跑 `npm run test:changed`**（它带着便宜的读文件守卫；11-22 加的：第一刀前三小段只跑了点名的，一条守卫红到第四小段才看到）；每一刀结束跑一次 `npm test`。
6. **报告写在这一页最后的「施工记录」里**，每刀三样，写短：做了什么（提交号）；跑了什么测试、过没过；和这一页或第二稿不一样的地方。
7. 时间的上限写在各刀里，从你开始那一刀算。

## 第零刀：清路（上限 20 分钟；到 30 分钟还没完，停下来报）

**做完之后是这样：**

1. `tools/convert-legacy/` 和 `lib/file-format/` 两个目录不存在。仓里没有任何一句 import 指着它们。

2. **先冻数据（删之前做，单独一个提交）。**
   - 现在测试里转的那些仓里的老样本（`test/fixtures/format/` 下、四个测试点到的目录），每一份转出来的工件用工件自己的 `encode` 写出来，一份一个 zip，放 `test/fixtures/workpiece-frozen/<原目录>/<原名>.zip`。戳和时刻用 `convertSources()` 那一份确定的。现在转不出来、被测试 catch 掉的那几份，照旧没有。
   - 测试里现在靠转换工具那边的代码算的标准答案（`expandOld` 的物体表）也冻成 JSON，放同一个目录。
   - 目录里放一个 README：是哪个提交的转换工具转的、一句怎么转的。以后要再转，从 git 历史里检出那个提交跑。
   - 冻出来的数据进仓。总共超过 3 MB，停下来报。
   - 检疫桶里的真模型这一刀不转（没有测试在用它们）。

3. **测试。**
   - 测转换工具、测上一代格式库自己的：跟着删（`workpiece-convert.test.ts`、`file-format-*.test.ts` 里测那个库的、`test/file-format/`、`file-format-random.ts`、`file-format-scale.ts`）。
   - 拿转换结果当输入的四个（`expansion`、`workpiece-display`、`workpiece-mirror`、`workpiece-scene-source`）：改成读冻住的 zip 再 `open`。原来比什么现在还比什么。少了哪一条，写进报告。
   - 这四个里原来直接拿 `src/` 的老代码当标准答案的地方不动（那是另一笔账）。要把老样本读成老的文档对象的，直接用 `src/format` 的老读法，不经 `tools/`。
   - `node-zip-codec.ts` 搬到 `test/` 下的工具文件（不叫 `.test.ts`）。字节库的两个测试和读冻数据的都用它。

4. **守卫和户口。**
   - `file-format-guard.test.ts`：管字节库边界的、管 `tools/` 里没有自己的读写的、管 `lib/` 里不出现 component 的，这几条留下，文件改名 `binary-layout-guard.test.ts`。管上一代格式库的几条跟着删。
   - 加一条守卫：这两个目录不存在；仓里没有 import 句里出现 `convert-legacy` 或 `lib/file-format`。
   - 户口（`test/workpiece-view-imports-guard.test.ts` 和 `ai-docs/20261121-translation-registry.md`）里这两块的行删掉。
   - `test/run.mjs`、`test/par.mjs` 这些登记处跟着改。
   - 注释里还指着已删路径的：`lib/binary-layout` 里的改掉；`lib/undo-tables` 里的不用管（第一刀要重写）。

5. `npm test` 全过。有和这一刀无关、之前就红的，列出来。

**做完不停，直接进第一刀**（下面那一节；你做第零刀的时候统筹在写它，做完时它已经在这一页里了。还没有的话发一句消息问）。

## 第一刀：底盘（上限 30 分钟，到点就停）

> **改过一处（11-22 00:1x，统筹）**：合同原来写的是 `Component`，和「component 这个词在新线里退役」（总账 1.167，有守卫）顶着，小弟报了。定下的词是 `WorkpieceComponent`（守卫只放行这一个；user 11-21 也这么叫，总账 1.386 第 5 条）。这一节已经照改：`Component` → `WorkpieceComponent`，`Changes.byComponent` → `Changes.reports`，`Workpiece.component()` → `Workpiece.attached()`。是统筹的定义写错了。

**到点怎么停**：从你开始这一刀算 30 分钟。到点时停在最近一个测试是绿的提交上，没做完的写进施工记录。分四小段做，每一小段一个绿的提交，照下面的次序。不许为了赶完跳过合同测试。

**这一刀造什么**：一个新的库 `lib/undo/` = 撤销系统 + 抽象的工件。它自己做一步和历史，一句都不借画画内核的。

- 老的 `lib/undo-tables/` 这一刀不改、不删。新代码不许 import 它。它跟着老的三维工件走，后面的刀里整个删。
- 要用的东西从老的里面**搬**过来（时间线和额度、按名字存一份、定宽的列），不是 import。
- 新的库不认识：GUID、类型、戳、引用、部件、三维、画、文件。记号（Token）那一套不搬。

### 1. 组件的合同（只有一份）

```ts
export interface WorkpieceComponent<R = unknown> {
  /** 在这份工件里的名字，不重。「变了什么」按它分。 */
  readonly name: string;
  /** 现在能不能立记号。能 = null；不能 = 原因。 */
  markRefusal(): string | null;
  /** 立一个记号。记号从 1 数；0 指这一步的开头。不许失败。 */
  mark(): void;
  /** 回到第 k 个记号刚立好时的样子（0 = 开头）。比 k 晚的记号作废，第 k 个留着。 */
  rewindTo(k: number): void;
  /** 落定：开头到现在封成一条记录，记号全部作废。真没变 = null。content = 这一步里它的内容变没变（只有看法变 = false）。 */
  seal(): { readonly rec: R; readonly content: boolean } | null;
  /** 把记录和现在对调，交回反过来的那一条。对调两次 = 没动。 */
  swap(rec: R): R;
  /** 估这条记录占多少字节。 */
  bytes(rec: R): number;
  /** 这条记录不要了。 */
  dispose(rec: R): void;
  /** 变了什么。"step" = 这一步开头到现在（只在一步开着时问，不清账）；"publish" = 上一次发布到现在（问完清账）。
   *  只报真不一样的：写了又写回原值的不算。什么都没变 = null。样子由组件自己定，核心只看 content。 */
  changes(since: "step" | "publish"): ({ readonly content: boolean } & object) | null;
}
```

- 取消 = `rewindTo(0)` 再 `seal()`（这时一定是 null）。没有另外的「退回」口。
- 组件的每一下写都带着这一步的通行证，写之前问核心（下面的 `beforeWrite`）。不带通行证、通行证不是开着的那一步的 = 抛，什么都没动。
- 不管是写、回到记号、还是对调，只要动了数据，「这一步」「这一段记号」「上一次发布以来」三本账都要对。怎么记你定。

### 2. 核心

```ts
export class Workpiece {
  constructor(opts?: { quotaBytes?: number });
  /** 装门的口（修改锁以后装在这里）。只问内容：内容的写、撤销重做一条动过内容的历史。返回原因 = 不让，抛 RefusedError，什么都没动。看法不问。 */
  gate: ((what: string) => string | null) | null;
  /** 挂一个组件。只许在没有一步开着、历史是空的时候。名字重了 = 抛。 */
  attach(c: WorkpieceComponent): void;
  attached(name: string): WorkpieceComponent | undefined;
  /** 组件写之前叫：通行证对不对；content 的话问门。 */
  beforeWrite(c: WorkpieceComponent, pass: WritePass, content: boolean, what: string): void;
  /** 开一步。已经有一步开着 = 抛。 */
  begin(): Step;
  readonly open: Step | null;
  readonly history: History;
  /** 订阅「变了什么」。交回退订的函数。空的清单不叫。 */
  onChanges(fn: (c: Changes) => void): () => void;
}
export class Step {
  readonly pass: WritePass;
  readonly state: "open" | "closed";
  /** 立一个记号，交回它是第几个。有组件说不能立 = 抛，什么都没动。 */
  mark(): number;
  readonly marks: number;
  /** 回到第 k 个记号（0 = 开头）。k 不对 = 抛，什么都没动。不发布。 */
  rewindTo(k: number): void;
  /** 这一步开头到现在变了什么。不发布、不清账。 */
  changed(): Changes;
  /** 发布一份「上一次发布到现在」（预演的一帧做完时叫）。 */
  flush(): Changes;
  /** 落定：封成一条历史、发布、关掉。没有组件真变了 = 不进历史。meta 原样记在那一条上。 */
  commit(meta?: unknown): Changes;
  /** 取消：回到开头、发布、关掉。 */
  cancel(): Changes;
}
export class History {
  /** 有一步开着 = 抛，什么都没动。没得撤 = null。 */
  undo(): { readonly entry: Entry; readonly changes: Changes } | null;
  redo(): { readonly entry: Entry; readonly changes: Changes } | null;
  canUndo(): boolean; canRedo(): boolean;
  entries(): readonly Entry[]; readonly position: number;
  peek(dir: "undo" | "redo"): Entry | undefined;
  usageBytes(): number; readonly quotaBytes: number; setQuotaBytes(n: number): void; readonly evicted: number;
}
export interface Entry { readonly id: number; readonly meta: unknown; readonly content: boolean }
export interface Changes {
  readonly why: "commit" | "cancel" | "undo" | "redo" | "frame" | "step";   // frame = flush；step = changed()
  /** 这一份里有没有内容变了。 */
  readonly content: boolean;
  /** 组件的名字 → 那个组件报的（没变的组件不在里面）。 */
  readonly reports: ReadonlyMap<string, { readonly content: boolean } & object>;
}
```

- 发布的时刻只有五个：`flush`、`commit`、`cancel`、`undo`、`redo`。每次发布的那一份 = 上一次发布到这一次之间真不一样的地方。`rewindTo` 自己不发布。
- 新的一条落定时，游标上面等着重做的那几条丢掉。
- 撤销、重做要么全做完，要么一点没做：对调到一半有组件抛了，把对调过的对调回去，再抛 `FlipError`。游标不动。
- 额度照老的：按字节，整条驱逐，最老的先走，最新的一条一直在。不给 = 128 MB。
- 丢掉的历史（额度挤掉的、被新的一条截掉的）里的每条记录都叫一次组件的 `dispose`。
- 类的名字和 `lib/workpiece` 里老的那个 `Workpiece` 一样；老的那个后面的刀里重写。测试里要同时用到两个时起别名。
- 历史里的一条只认 `meta`（原样带着）和 `content`。命令、手势是第三刀的事，这一刀不做。

### 3. 两个组件

**JSON**（按名字一份）

```ts
export class JsonStore implements WorkpieceComponent {
  /** view = 这一整个组件是看法（没写就是内容）。 */
  constructor(wp: Workpiece, name: string, opts?: { view?: boolean });
  get(key: string): Json | undefined; has(key: string): boolean; keys(): IterableIterator<string>;
  /** 打开文件时放进去：不是一步，不进历史。有一步开着、或者这个名字已经有了 = 抛。 */
  load(key: string, value: Json): void;
  /** 整份换。undefined = 拿掉。 */
  set(pass: WritePass, key: string, value: Json | undefined): void;
  /** 只换里面一小块。path = 一路的键和下标。 */
  setIn(pass: WritePass, key: string, path: readonly (string | number)[], value: Json | undefined): void;
}
```

- 值是冻住的：交进来就深冻住，读出来的不许改。
- `setIn` 之后：path 上的那几层是新的对象，别处和原来是**同一个对象**（`===`）。对象的键：换、加、拿掉（`undefined`）。数组：换已有的下标，或者正好接在末尾；别的（越界、数组里拿掉一项）= 抛。path 走不通 = 抛。抛 = 什么都没动。
- 两份一样不一样：同一个对象，或者逐样比都一样（键的先后也算）。
- 它报的「变了什么」：`{ content, changed: { key, before, after }[] }`，`before` / `after` 没有 = `undefined`。

**稠密数组**（按表、按列、定宽）

```ts
export interface ColumnSpec {
  readonly name: string;
  readonly type: "f64" | "i32" | "u8" | "bool";
  readonly width?: number;       // 一行几个数，默认 1
  readonly optional?: boolean;   // 带「有没有」
  readonly view?: boolean;       // 这一列是看法（没写就是内容）
}
export class Arrays implements WorkpieceComponent {
  constructor(wp: Workpiece, name: string);
  names(): readonly string[]; table(name: string): ArrayTable | undefined;
  /** 打开文件时放进去：不是一步，不进历史。 */
  loadTable(name: string, rows: number, columns: readonly { spec: ColumnSpec; data: ArrayLike<number>; has?: ArrayLike<number> }[]): void;
  /** 一步里整张进来、整张拿掉。 */
  addTable(pass: WritePass, name: string, rows: number, columns: readonly { spec: ColumnSpec; data: ArrayLike<number>; has?: ArrayLike<number> }[]): void;
  removeTable(pass: WritePass, name: string): void;
}
export interface ArrayTable {
  readonly name: string;
  readonly end: number;           // 行号的上界（有洞）
  readonly count: number;         // 活着几行
  alive(row: number): boolean;
  columns(): readonly ColumnSpec[];
  /** 真的那一条，只读，不抄。 */
  column(name: string): ReadonlyNumbers; has(name: string): ReadonlyNumbers | null;
  /** 行号在一次打开里稳定：删掉留洞，新行先填洞。新行各格是 0（optional 的是「没有」）。 */
  addRows(pass: WritePass, count: number): number[];
  removeRows(pass: WritePass, rows: ArrayLike<number>): void;
  set(pass: WritePass, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void;
  setHas(pass: WritePass, column: string, rows: ArrayLike<number>, has: boolean): void;
  addColumn(pass: WritePass, spec: ColumnSpec, data?: ArrayLike<number>): void;
  removeColumn(pass: WritePass, name: string): void;
}
```

- `addRows` 给哪几行只看表现在的样子，和这张表以前怎么增删的无关：先填最小的洞，洞填完了接在 `end` 后面。同一个样子上再做一遍，给出来的行号一样（预演每一帧重跑同一条命令靠这个）。
- 死掉的行里的值没有意义，拍照、比照片时不看。
- 进门查数：照老的那张表（f64 是有限的数、i32 / u8 的范围、bool 是 0 或 1）。不对 = 抛，什么都没动。
- 只动了看法的列 = 不算内容变了。加行、删行、加删内容的列、整张进出 = 内容变了。
- 它报的「变了什么」：`{ content, tables: Map<表名, { content, rows, added, removed, columns, columnsAdded, columnsRemoved }>, tablesAdded, tablesRemoved }`。各栏的意思照老的 `lib/undo-tables/changes.ts` 文件头那一段（rows = 前后都活着、而且有一格真变了的行；整张进出的表只列在 `tablesAdded` / `tablesRemoved`）。
- 老的表里这几样不搬：身份和引用和反查、文字 / 不定长 / 字节 / JSON 的格、格子（grid）、成批改的视图（touch）、记号。

### 4. 合同测试（这一刀靠它知道对）

- 一个不叫 `.test.ts` 的工具文件：给它一个组件的「怎么造、怎么随机写一下、怎么拍一张能逐样比的照片、两张照片差在哪」，它就随机地走：开一步、写、立记号、回到记号、发布一帧、落定、取消、撤销、重做。
- 每走一下，对着笨办法比。笨办法 = 每个要紧的时刻整份拍照存着（这一步的开头、每个记号、上一次发布、每一条历史的前后）：
  - 组件现在的样子 = 笨办法说的那张照片；
  - 每次发布的清单 = 上一次发布那张照片和现在的差；`changed()` = 这一步开头那张和现在的差；
  - `seal` 交回 null 当且仅当这一步真没变；`content` 对；进没进历史对；
  - 对调两次 = 没动；估的大小是正的有限数；
  - 对调到一半出错（测试里塞一个会抛的组件）= 全部回到没动。
- JSON、稠密数组各过一遍，再两个挂在同一份工件里过一遍。种子固定，写在测试里。
- 守卫：`lib/undo/` 只 import 自己目录里的文件；里面不出现 `guid`、`etag`、`asset`、`paint` 这几个词（大小写都算，注释也算）。
- 测试只经 `lib/undo/index.ts`。

### 四小段的次序

1. 合同、核心、合同测试的架子、JSON（整份换）过合同测试。
2. JSON 只换一小块。
3. 稠密数组过合同测试。
4. 两个组件同一份工件的随机走、守卫、`npm test`。

## 第一刀的账（user 11-22：「做好之后一口气把这一刀的账一起处理下,15min」）

**上限 15 分钟，从你开始算。** 到点停在最近一个 `npm test` 全绿的提交上，没处理完的照实写进施工记录。照下面的次序，一条一个提交。前七条是统筹审出来的和你报的，都在 `lib/undo` 里面，对外的面除了写明的几处不变。

1. **落定要么全做完，要么整步取消**（核心）。
   - 有组件在 `seal`、`bytes` 时抛了：已经封了的对调回去（对调交回的那一条 `dispose` 掉），没封的回到开头；这一步关掉；发布一份 `why: "cancel"` 的清单；然后抛 `CommitError`（带着那个组件的名字和它抛的东西）。历史不动。
   - 合同测试：会抛的那个计数组件加一个「下一次 `seal` 抛」，随机走里出现。之后每个组件 = 这一步开头的照片，历史的条数和游标没变，活着的记录数对得上。

2. **订阅的人抛了**（核心）：那一下已经做完，不回头；别的订阅的人照样叫到；都叫完之后抛 `ListenerError`（`changes` = 那一份清单，`errors` = 各个订阅的人抛的）。测试一条。

3. **JSON 的账只随碰过的名字涨**：一步里同一个名字写很多次，账只随「碰过的名字 ×（立过的记号数 + 1）」涨，不随写的次数涨。对外不变，合同测试原样过。

4. **「没有」的格里的数永远是 0**（稠密数组；你报的那一处）。
   - `setHas(…, false)` 把那一格的数清成 0；`setHas(…, true)` 之后是 0，直到有人写；`set` 在 optional 的列上写 = 同时变成「有」。
   - `loadTable`、`addTable`、`addColumn` 进门查：标成「没有」的格里不是 0 = 抛，什么都没动。

5. **加行不扫整张表**（稠密数组）：代价只随要加的行数、和要填的那几个洞之间的距离涨。表里没有洞时一行都不看。给哪几行的规矩不变（先填最小的洞）。

6. **稠密数组三本账的存法**（这一条最大；存法是统筹定的，怎么写你定）。
   - 三本账（回到记号用的、这一步开头的、上一次发布以来的）记一格的旧值，都按列放进整条的数组：一条行号（`Int32Array`）+ 一条旧值（和这一列同一种类型数组，一格 width 个数）+ optional 的另带一条「有没有」。不够了成倍长大。
   - 不为每一格分配对象。不用「行号 → 值」的字典、集合。
   - 「这一格在这本账里记过没有」用按行的一条整数数组里的号来判（这一列第一次被这本账碰到时才分配）。换一本新账 = 号加一，不清数组。
   - 活不活的账同样按表一条。
   - 落定封的记录、对调交回的记录里，旧值也用这一列自己的类型数组（现在一律是双精度）。
   - 合同测试原样过；`bytes` 照新的存法估。

7. **读出来的整列**（稠密数组）。
   - `column()`、`has()` 的注释写明有效期：只保到这张表下一次加行、加列之前；之后重新拿。
   - `new Arrays(wp, name, { devChecks: true })`（开发和测试用）：
     - 每次发布之前自查：有哪一格的数和上一次发布时不一样、又不在账上 = 有人绕过表直接改了数组，抛。
     - 表长大时换下来的旧数组整条填毒值（f64 填 NaN，整数的填各自的最大值），让还拿着旧的那一条的人尽早看出不对。
   - 合同测试里的稠密数组都开着它；加一条定点的：强行改读出来的那一条，下一次发布抛。

8. **户口**：`lib/undo` 进户口守卫的名单，给人看的那一份登记册加一行。

不在这一批里：合同上那个 `name` 要不要换词（词由 user 定，统筹去问）。

## 施工记录

> 写的人：Claude Opus 5.5（Catsup小弟，大刀），2026-11-22 00:13

### 第零刀「清路」

1. **做了什么**：655cf179 冻数据（工件冻成 JSON + 字节）；cdd63f02 删掉 `tools/convert-legacy` 和 `lib/file-format`，四个测试改成读冻住的工件，`file-format-guard` 改名 `binary-layout-guard`、加 ⑨，户口和 run.mjs / par.mjs / 探针账 / 注释跟着改。
2. **测试**：npm test 3247 过 0 红 5 待办（5 条都是老的）。故意改坏 4 处 4 处红；删掉的目录建回来也红。
3. **和这一页不一样的**：
   - 冻住的 JSON 里多存了铸过的 GUID、根、场景，要不然读回来对不上。
   - `bench-definition-graph.mts` 删了（本来就跑不起来）。
   - 老格式库的攻击测试、和 `check-official.py` 对拍的那几条跟着库一起没了。
   - 工件改成从编码后的字节重开。
   - 加了一条「根的 GUID 要等于冻住的那个」：只靠原来的检查，不重放 GUID 也不红（多数样本一个 GUID 都不铸）。
   - 户口：进来的 16 → 0，在册 6 行 → 4 行。
   - 老的黄色提醒：`exact-math` 没进 `EXPENSIVE_FILE_READERS`，没动。

### 第一刀「底盘」（23:52 开工，00:12 做完四小段，00:15 改完名字，没到点）

1. **做了什么**：
   - 06749a4c 第一小段：`lib/undo/core.ts`（一步、记号、历史、发布、门、额度）、`json.ts`（整份换）、`index.ts`，合同测试的架子 `test/undo-contract.ts`、`test/undo-json-kit.ts`。
   - 559d548a 第二小段：JSON 只换一小块（`setIn`）的测试。
   - d56cb13f 第三小段：`lib/undo/arrays.ts` 稠密数组，`test/undo-arrays-kit.ts`。
   - cfa59ac9 第四小段：三个组件挂在同一份工件里随机走，加守卫；`undo.test.ts` 登记进 `EXPENSIVE_FILE_READERS`。
   - 10bba77b 照统筹裁定改名：合同 `Component` → `WorkpieceComponent`，`Changes.byComponent` → `reports`，`Workpiece.component()` → `attached()`。私有名字 `_components` → `_attached`、`_components_()` → `_members()`；报错句子里不再带这个词，直接写组件的名字。测试跟着改，`binary-layout-guard` 没动。
2. **测试**：
   - 点名 `undo.test.ts` 44 条过 0 红。
   - 故意改坏：第一小段 9 处 9 处红，第二小段 4 处 4 处红，第三小段 12 处 12 处红，第四小段 5 处 5 处红（三处禁词 / 往外 import，一处测试绕过 index.ts，一处对调）。
   - **改名之后 npm test 3291 过 0 红 5 待办**（5 条都是老的）；点名 `undo.test.ts` + `binary-layout-guard.test.ts` 52 条过。
   - 改名之前 npm test 有 1 条红：`binary-layout-guard`「lib/ 里不出现 component」，因为这一页第一刀原来把合同叫 `Component`。统筹裁定是定义写错了，改名之后就绿了。**这条红从第一小段就在：前三小段我只跑了点名测试，第四小段跑全套才看到。所以四小段的提交（06749a4c、559d548a、d56cb13f、cfa59ac9）全套都不是绿的，改名之前全套绿的最近提交是第零刀的 cdd63f02；现在全套绿的是 10bba77b。**
3. **和这一页不一样的**：
   - 只换一小块的代码第一小段就写进去了，第二小段只补测试。
   - `cancel` 时如果有组件在 `rewindTo(0)` 之后封出非空的记录，核心当合同错误抛出来。
   - 稠密数组落定时，这一步里被拿掉、被换掉的表和列也比，记录里带着它们开头的样子。这样对调把它们接回来时，是开头的样子。活不活换了的行，现在挂着的每一列都抄进记录。
   - 新加的表接在最后；撤销拿掉一张表时，表的次序也回来。
   - 要统筹看一眼：`setHas(…, true)` 把「没有」打开成「有」时，格子里留着的是以前那个数，不清零。测试里打开之后紧跟着写值，影子才对得上。
   - `lib/undo` 没进户口守卫的 LINE 名单（它什么都不 import），进不进由统筹定。户口没变。

### 第一刀的账（00:16:37 开工，00:24:33 做完 ① 到 ⑤ 停过一次；统筹说接着做，00:33:16 八条都做完）

> edited by Claude Opus 5.5（Catsup小弟，大刀第一刀的账）2026-11-22

1. **做了什么**（一条一个提交，次序照这一页）：
   - b6758fb9 ①：落定要么全做完，要么整步取消。先把每个组件封好、量好字节，都成了才进历史。中间有组件抛了：封过的对调回去（交回的那一条 dispose 掉），没封的（连抛的那个）回到开头，一步关掉，发布一份 `why: "cancel"`，抛 `CommitError`（`who` 是组件的名字，`cause` 是它抛的，`changes` 是取消那一份）。历史不动。`bytes()` 从 `History._push` 挪进落定，在进历史之前量。
   - cd8a8e8a ②：订阅的人抛了。那一下已经做完，别的订阅的人照样都叫到，叫完之后抛 `ListenerError`（`changes` + `errors`）。
   - 6cf67032 ③：JSON 的账只随「碰过的名字 ×（记号数 + 1）」涨。两个记号之间，同一个名字只记第一次写之前的值。
   - 9f99e380 ④：「没有」的格里的数永远是 0。`setHas(false)` 清成 0；打开之后是 0；`set` 同时变成「有」。`loadTable`、`addTable`、`addColumn` 进门查，有「没有」的格不是 0 就抛，什么都不动。
   - 23479720 ⑤：加行不扫整张表。每张表记着一个下界（比它小的行全活着）：删行时往下拉，加行填完洞往上推。代价只随要加的行数和要填的洞之间的距离涨，没有洞一行都不看；先填最小的洞不变。
2. **测试**：
   - 每个提交之前都跑了 `npm run test:changed`。这几次它都判成要跑全套，五次全绿，最后一次（23479720）3295 过 0 红 5 待办（5 条都是老的）。**现在全套绿的最近提交 = 23479720。**
   - 点名 `undo.test.ts` 48 条过。
   - 合同测试里，计数组件加了「下一次 seal 抛」，随机走里有 15% 的落定会带上它。抛完之后查：每个组件 = 这一步开头，历史条数和游标没变，活着的记录对得上，取消那一份发布对得上。①②③④⑤ 各加一条定点测试。
   - 故意改坏：① 3 处 3 处红，③ 2 处 2 处红，④ 2 处 2 处红，⑤ 2 处 2 处红。② 只有一条定点测试，没另做改坏。
3. **和这一页不一样的、没做的**：
   - 00:24 我按 15 分钟停过一次（⑥ 做不完，没跳着做 ⑦ ⑧）。统筹说 15 分钟是上限，不是到点就收工，次序改成 ⑧ → ⑥ → ⑦，停线 00:39。后面三条见下面的「续」。
   - ① 之后 `History._push` 不再自己量字节，改成由落定量好传进去。量字节抛了也走整步取消。
   - ① 落定失败之后，发布取消那一份时如果订阅的人又抛了：这一页没写怎么办，我定的是照样抛 `CommitError`，订阅的人抛的放进它的 `listenerErrors`，不另抛 `ListenerError`。要统筹看一眼。
   - ③ 没有动外面的接口；`_stepBase()` 还是扫一遍日志，现在日志的长度就是「碰过的名字 ×（记号数 + 1）」以内。
   - ④ 之后，第一刀施工记录里「打开之后格子里留着以前那个数」那一条不再成立，测试里「打开之后紧跟着写值」的绕路也拿掉了。
   - ③ 和 ⑤ 的定点测试都是经 `index.ts` 引进来的，但各读了一个内部字段：③ 读 JSON 组件的日志长度 `_log`，⑤ 读表上的计数 `_looked`（测试用的，标着 `@internal`）。总则说测试只用公开面，这两处要统筹看要不要换个量法。
   - 第一刀里小段测试的阈值改了两处：小额度那条的额度从 4000 改成 2000（落定失败会取消掉一些步，原来的额度下驱逐的条数不够）；三个组件一起走的那条加了一句「落定失败至少出现过一次」。

**续（00:26 接着做，次序 ⑧ → ⑥ → ⑦）**

1. **做了什么**：
   - 732137a8 ⑧：`lib/undo` 进户口守卫的名单（新的线八个文件夹），给人看的登记册改了规矩第 2 条、变动记录加一行。它不 import 外面，外面也没有 import 它，表不变，守卫的数不变（往外 11 条，往里 0 个文件）。同一个提交里，照统筹的话在 ⑤ 测试读 `_looked` 的旁边注了一句「写明的例外」。
   - a07cbba8 ⑥：三本账按列整条存放，存法照这一页第 6 条。
     - 一列一本：行号 `Int32Array`，加这一列自己类型的旧值，optional 的列另带「有没有」；不够了成倍长大。
     - 记没记过看这一列按行的号，每种账一条，换新账就号加一。活不活的账按表一条：号，加上它在账里的位置。
     - 回到记号用的那本一段一本，两个记号之间同一格只记一次；日志里只剩结构上的几样（加行、删行、加列、删列、加表、删表）。
     - 落定封的记录、对调交回的记录里，旧值也用这一列的类型数组；`bytes` 照这个估。
   - 328ceec6 ⑦：
     - `column()`、`has()` 的注释写了有效期。
     - `new Arrays(wp, name, { devChecks: true })`：每次发布后给每一列拍一张照，下一次发布前和现在比，有不一样、又不在「上一次发布以来」那本账上的格就抛。表长大时，换下来的旧数组填毒值：f64 填 NaN，i32 填 2147483647，u8、bool 和「有没有」填 255。
     - 合同测试里的稠密数组都开着它。
2. **测试**：
   - 每个提交之前跑 `npm run test:changed`，三次都判成全套，都绿。最后一次（328ceec6）3296 过、0 红、5 待办，5 条都是老的。**现在全套绿的最近提交 = 328ceec6。**
   - 点名 `undo.test.ts` 49 条过。
   - 故意改坏：⑥ 4 处 4 处红（记过的格不看号又记、新账不换号、回到记号不放回格子、活不活的账不认号）；⑦ 3 处 3 处红（发布前不查、不填毒值、账上有的也当绕过）。⑧ 没做这一步。
3. **和这一页不一样的**：
   - ⑥ 账里已经没有按行的字典和集合。还剩一个 `Set`，在 `_rowsOk` 里查参数给的行有没有重复，是查参数用的，不是账。
   - ⑥ 落定时临时拼记录用了普通数组，攒完再拷进类型数组。每次落定一份，不是每格一个对象。
   - ⑥ `writeRaw` 改成先把表长到够，再记账。以前是先记后长，记在容量外面的格会读到空值；现在读到的是 0。
   - ⑦ 那条定点测试里，绕过表改了之后，`flush` 抛了，跟着的 `cancel` 也抛。`cancel` 也要发布一次，那一格还是绕过的样子，我认为这是对的，写进了测试。
   - ⑦ 开发检查只查格子，不查活不活。只查上一次发布时就有的列和行，之后新加的不查。
   - ③ 的测试读内部字段 `_log` 那一处，统筹回的话里没提，我没动。

