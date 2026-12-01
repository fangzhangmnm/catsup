# 大刀的施工单（第零刀到第五刀）

> created 2026-11-21 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1 提交 61e68ccf（只在本机）
> user 11-21 夜：「开始做，第零刀20min，做完直接进第一刀，30min，然后停」。
> 设计 = `ai-docs/20261121-workpiece-as-data-structures-design.md`（第二稿，为准）；大局的图 = `ai-docs/old-big-pictures/20261121-big-picture.svg`。
> 这一页只给定义和接口，机制你定。后面几刀等 user 说开再写。

> **刀的号重排了（user 11-22 晚：「不要用minor version，重新按大数字来」）。** 这一页里已经写好的各节标题和正文用的是旧号，不逐处改；从下一刀起只用新号。对照：第零到第五刀不变；**第六刀 = 这一页里的「第五刀之二」（撤销库的口子，做完）**；第七刀 = JSON 改成原地改（下一刀）；第八刀 = asset 那一层（看法归锁）；第九刀 = 部件和显示切到新的线（这一页正文里说的「第六刀」的前一半）；第十刀 = 文件库（契约号 8）；第十一刀 = 修改锁和画的收口（正文里「第六刀」的后一半）；第十二刀 = 收尾（正文里的「第七刀」）。

> **现行的样子看哪（2026-11-24 收拾时加，Claude Fable 5.2）**
> - **现行的设计** = `ai-docs/20261123-derived-data-design.md`（算出来的数据放在哪、怎么知道变了）；大局的图 = `ai-docs/old-big-pictures/20261123-where-we-are-now.svg`；欠着的 = `ai-docs/20261123-v2-debt-ledger.md`。
> - **现行的定义** = 这一页的「第十六刀」「第十七刀」，加上它们没改到的更早的刀。
> - **走过又退回来的路，不许照做**：「第十三刀（改）」「第十四刀」「第十五刀」三节和它们的施工记录。那三刀做的是「发布时算差、往上带原来的值、算出来的表照差来补」；user 11-23 下午定了不这么做（十万个部件是照毛病用的，不为它打洞；孩子是列表，旁边放表），第十六刀整个删了。留着只为查来历。
> - 这一页里各节不是按号排的（十五、十六、十七排在十四、十三前面），按标题找。
> - **从第十九刀起，施工记录不在这一页**：在 `ai-docs/20261124-big-knife-worklog.md`（小弟的文件）。这一页最后的「施工记录」只到第十八刀。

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

## 第二刀：blob 和画（上限 40 分钟；到 60 分钟还没完，停下来报）

> written 2026-11-22 00:52 by Claude Fable 5.2（Catsup统筹）· user 11-22：「第二刀，40分钟」。
> 统筹重读过：`lib/undo/` 的 core / json / index 和合同测试；老的 `lib/workpiece/embedded.ts`；画画内核的 `workpiece.ts`、`undo-stack.ts`、`hosted-steps.ts`、`history.ts`、`painting-workpiece.ts`；`src/paint/boards.ts`、`board.ts` 里接内核的那几行。`layer-tiles.ts`、`layer-tree.ts` 没读。说法没跑过，对不上以代码为准。

**到点怎么停**：从你开始算 40 分钟。到点停在最近一个绿的提交上，没做完的写进施工记录。四小段，每段一个绿的提交。不许为了赶完跳过合同测试。

**这一刀造什么**

- `lib/undo/core.ts` 加一个口：整条历史作废。
- `lib/undo/blobs.ts`（新，只 import `core.ts`）：blob 的抽象、装 blob 的组件 `Blobs`、第一个实现 `RawBytes`（原样字节）。
- `src/paint-blob/painting.ts`（新文件夹、新文件）：第二个实现 `Painting`，包着画画内核。它只许 import `lib/undo/index.ts` 和 `src/paint/kernel/` 里的文件。新的线里画画内核只在这一个文件出现。这一处跨世界的 import 是定好的，不用照总则第 1 条停下来报；别处要新增的照旧停。
- 老的 `lib/workpiece/embedded.ts`、`lib/undo-tables/`、`src/paint/` 别的文件：不改、不删、不 import。

**开头顺手一件**（上一刀的账 S5）：读 `_log` 的那条测试，照 `_looked` 那一处的写法注明是写明的例外。

### 1. 核心：整条历史作废

```ts
export class Workpiece {
  /** 组件叫：我在历史里的记录不能再用了（状态不可信）。整条历史作废。c 要挂在这份工件上，不然抛。 */
  voidHistory(c: WorkpieceComponent, why: string): void;
}
export class History {
  /** 订阅「整条历史作废了」。交回退订的函数。 */
  onVoided(fn: (e: { readonly who: string; readonly why: string }) => void): () => void;
}
export class FlipError extends Error {
  /** 这一次对调失败的同时，整条历史作废了。 */
  readonly voided: boolean;
}
```

- **作废** = 历史里每一条的每一份记录都叫一次 `dispose`，历史变空，游标 0，占的字节 0。之后照常能落定新的、能撤销新的。然后叫 `onVoided` 的人，每人一次；有人抛，别人照样叫到，最后把错抛出来（`AggregateError`）。
- **作废不发布**。听到 `onVoided` 的人自己整份重读。门不问。
- **什么时候叫都行**：
  - 没有一步开着、也不在撤销重做当中：当场做。
  - 一步开着、或者正在落定：当场做。那一步照旧开着；它落定之后是历史里唯一的一条。
  - 撤销重做对调到一半，组件在自己的 `swap` 里叫的：核心照旧把已经对调过的别的组件对调回去，游标不动，然后作废，抛 `FlipError`，`voided = true`。组件在 `swap` 里叫了作废，核心就当这一次 `swap` 失败，不管它后面抛没抛。
- 平常的 `FlipError`：`voided = false`。

### 2. blob 的抽象和装它的组件

**为什么是「一个组件装很多 blob」**：组件只许在历史空的时候挂（第一刀定的），而加一张图是一步里的事、要能撤销。所以和 JSON、稠密数组一样：组件挂一次，里面的东西按名字放，加删是一步里的写。blob 是里面放的那个东西，组件不知道它是什么。

```ts
/** blob：不知道里面是什么的一样东西。它自己没有「整块写」的口。 */
export interface WorkpieceBlob {
  /** 交出字节。调的那一下把样子定下来（之后再改不影响这一份）；等的只是编。 */
  toBytes(): Promise<Uint8Array>;
  /** 估它在内存里占多少字节（历史里的记录拿着它时算额度）。 */
  memoryBytes(): number;
  /** 再也没有人拿着它了。Blobs 叫，一个 blob 只叫一次。 */
  release(): void;
  /** 里面能改的 blob 才有。null = 里面永远不变。 */
  readonly inside: BlobInside | null;
}

/** 里面能改的 blob 守的那一份。每个口的意思和 WorkpieceComponent 的同名口一样。 */
export interface BlobInside<R = unknown> extends Omit<WorkpieceComponent<R>, "name"> {
  /** 第一次放进 Blobs 时叫一次。host 跟着这个 blob 走。 */
  bind(host: BlobHost): void;
}

export interface BlobHost {
  /** blob 里面要写之前叫：通行证对不对；content 的话问门；记成这一步碰过的。blob 现在不在 Blobs 里 = 抛。 */
  beforeWrite(pass: WritePass, content: boolean, what: string): void;
  /** 我的记录不能再用了：整条历史作废。 */
  voidHistory(why: string): void;
}

export interface BlobChange {
  readonly key: string;
  readonly before: WorkpieceBlob | undefined;
  readonly after: WorkpieceBlob | undefined;
  /** before === after 时：这个 blob 自己的 changes() 报的那一份。别的时候 null。 */
  readonly inside: ({ readonly content: boolean } & object) | null;
}
export interface BlobsChanges { readonly content: boolean; readonly changed: readonly BlobChange[] }

export class Blobs implements WorkpieceComponent {
  constructor(wp: Workpiece, name: string);          // 构造器里 attach
  get(key: string): WorkpieceBlob | undefined;
  has(key: string): boolean;
  keys(): IterableIterator<string>;
  /** 打开文件时放进去：不是一步，不进历史。有一步开着、名字已经有了、这个 blob 已经在别的名字下 = 抛。 */
  load(key: string, blob: WorkpieceBlob): void;
  /** 这个名字下放一个、换一个、拿掉（undefined）。算内容。同一个 blob 已经在别的名字下 = 抛，什么都没动。 */
  set(pass: WritePass, key: string, blob: WorkpieceBlob | undefined): void;
}
```

**意思**

- **一样不一样按对象算**：同一个名字下前后是同一个 blob 对象、它里面也没变 = 没变。字节一样的两个对象算两个。
- **变了什么**：
  - `before !== after`：这个名字下换了人，算内容。
  - `before === after`：同一个 blob 里面变了；`inside` 是它报的。
  - `content` = 有名字换了人，或者有 `inside.content`。按 `key` 排好。
  - 已经不在 Blobs 里的 blob，它里面的变动不单报（那个名字已经报了换人）。
- **里面的合同怎么接**：
  - 这一步里没被写过的 blob，Blobs 不叫它的 `markRefusal`、`mark`、`rewindTo`、`seal`。
  - 被写过的 blob 看到的记号号码和这一步的一样：它第一次被写之前立过的记号，Blobs 先替它补立（那几个都等于它这一步开头的样子）。
  - 同一步里先改一个 blob 的里面、再把它拿掉、再放回来，都可以；合同测试的随机走里要出现。
- **对调要么全做要么没做**：`swap` 里有 blob 抛了，Blobs 把这一次已经对调过的（名字、别的 blob）对调回去再抛。抛出去时，除了出事的那个 blob，Blobs 里别的和对调之前一样。
- **谁拿着它**：一个 blob 交给 Blobs 之后归 Blobs 管。它在不在 Blobs 里、历史里有几份记录拿着它（记录里的旧值、它里面的记录），Blobs 数着；都没有了 = 叫它的 `release()`。一步里放进来又被回到记号退掉的，也是没人拿着了。
- **估大小**：一份记录 = 一点固定的 + 记录里拿着的 blob 的 `memoryBytes()` + 它们里面的记录的 `bytes`。
- **存法（对规模敏感，这是定义）**：按名字一张 `Map`。每一步的账只随这一步碰过的名字和碰过的 blob 涨，不随 Blobs 里一共有多少涨：`markRefusal`、`mark`、`rewindTo`、`seal`、`changes` 都只走碰过的。写的日志照 JSON 那一份的记法（两个记号之间每个名字第一次被写时记一行）。

### 3. 原样字节

```ts
export class RawBytes implements WorkpieceBlob {
  /** 不抄。交进来之后不许再改这一份字节。 */
  constructor(bytes: Uint8Array);
  readonly bytes: Uint8Array;
  readonly inside: null;
  toBytes(): Promise<Uint8Array>;   // 就是那一份
  memoryBytes(): number;            // 字节数
  release(): void;                  // 没有要还的
}
```

### 4. 画的包装

```ts
export interface PaintingOpts {
  /** 写进 ora 的那一句「谁写的」。 */
  readonly wroteWith: string;
  /** 编、解时的警告往哪说。不许吞。 */
  readonly warn: (msg: string) => void;
}

export class Painting implements WorkpieceBlob {
  /** 从字节建回来：收着的，不解码。 */
  constructor(ora: Uint8Array, opts: PaintingOpts);
  /** 新的一张空画，已经摊开。 */
  static blank(width: number, height: number, opts: PaintingOpts): Painting;

  readonly state: "folded" | "unfolding" | "unfolded" | "released";
  /** 摊开：解码，建起画画内核的工件。不是改动，不进历史。已经摊开 = 什么都不做。读不了 = rejected，回到 folded。 */
  unfold(): Promise<void>;
  /** 现在能不能折回。能 = null。 */
  foldRefusal(): string | null;
  /** 折回。不能 = 抛，什么都没动。 */
  fold(): void;

  /** 读的面：摊开着才有，别的时候 null。只许读。 */
  readonly kernel: PaintingWorkpiece | null;
  /** 写的面：这一步里要改里面。交回画画内核的令牌；拿着它写内核的组件，画完自己 commit 或 cancel。 */
  begin(pass: WritePass, label: string, opts?: { view?: boolean }): WriteToken;
  /** 这张画的状态不可信：里面的步全部作废，整条历史作废。 */
  distrust(why: string): void;

  toBytes(): Promise<Uint8Array>;
  memoryBytes(): number;
  release(): void;
  readonly inside: BlobInside;
}
```

**怎么接画画内核**（读代码的判断）

- 内核的工件用 `PaintingWorkpiece`（树模式），步的去处用 `HostedSteps`。内核自己的 `History` 类不用。
- **令牌由包装开、包装手里拿着一份**。所以取消就是令牌自己的 `cancel()`。第二稿写的「先封一步、翻回去、丢掉」那个绕法不需要。
- **后门用内核的写门堵**：`kernel.writeGate` 只在包装自己开令牌、摊开时装载的那一下放行。别人直接 `kernel.begin()` = 内核抛 `WriteRefusedError`。
- 内核同时只许一个令牌开着：前一个没关又 `begin` = 内核抛。

**合同里每个口对应什么**

- `begin(pass, label, opts)`：没摊开 = 抛。先叫 `host.beforeWrite(pass, 是不是内容, …)`，再开内核的令牌。`view: true` = 声明这个令牌只动看法，不问门。
- **内核封好一步**（工具 `commit` 了令牌）：记成这一步里这张画封过的一步。这一步算不算内容，看它实际碰了内核的哪些组件：**只碰了选区 = 看法，别的 = 内容**。声明了 `view` 的令牌封出来的步碰了内容 = 把那一步翻回去、丢掉、抛；画和没画一样。
- `markRefusal()`：有令牌开着 = 不能立（笔还没抬）。
- `mark()`：记下现在封过几步。
- `rewindTo(k)`：有令牌开着先 `cancel` 它；第 k 个记号之后封的步，从新到旧翻回去、丢掉。
- `seal()`：有令牌开着先 `commit` 它（收口）。这一步里封过、还在的那几步打成一捆 = 一份记录。一步都没有 = null。`content` = 这一捆里有没有内容的步。
- `swap(rec)`：整捆翻。方向问内核（`HostedSteps.directionOf`）：撤销从新到旧，重做从旧到新。交回同一捆。
- `bytes(rec)`：这一捆每一步的 `HostedSteps.bytes` 加起来。`dispose(rec)`：每一步 `HostedSteps.drop`。
- `changes(since)`：`{ content }`。**变没变按位置算**：里面现在停着的那一步，和这一步开头（或者上一次发布）时停着的是不是同一步。不是同一步 = 变了；`content` = 这两个位置之间有没有内容的步。撤销又重做回来 = 同一步 = 没变。
- **内核翻步时抛了**（不是 `StepOrderError`）= 状态不可信：照 `distrust` 做，再把错抛出去。`StepOrderError` 是我们自己弄错了顺序，内核什么都没碰，原样抛。
- `distrust(why)`：开着的令牌 `abandon`；`HostedSteps.clear()`；`host.voidHistory(why)`。有一步开着时叫：这张画在这一步里之前的改动回不去了，它的这一步从这一下重新算起。
- 摊开时内核的装载会清一次栈、叫一次 `onReset`：那时没有记录拿着它，什么都不用做。

**字节**

- 编、解用内核的真的 ora（`encodeDocToOra(paintingDataToEncodeDoc(…))`、`decodeOraToPainting`；现成的用法在 `src/paint/save.ts` 第 52 行、`src/paint/boards.ts` 第 371 行，只许照着写，不许 import 那两个文件）。
- `toBytes()`：
  - 收着的 = 手上那一份字节，同一个对象。
  - 摊开着、内容和手上那份字节对得上（没改过，撤销回到了那个位置，中间只隔着看法的步）= 手上那一份，不重编。
  - 别的（包括空画手上还没有字节）= 调的那一下用 `exportData()` 定样子，再编；编好的记成这个位置的字节。
  - 有令牌开着时叫 = rejected。
- `fold()`：能折的条件 = 没有令牌开着，内核那边没有活着的步（历史里没有记录拿着它里面的步，开着的一步里也没有）。内容改过 = 这一下定样子、开始编；没改过 = 还是手上那份字节。折回之后 `kernel = null`。再摊开 = 折回之前的样子。
- `release()`：摊开着的把内核的图块还回去（现成的做法在 `src/paint/board.ts` 第 376 行附近，照着写）。之后 `state = "released"`，再用就抛。
- `memoryBytes()`：收着 = 字节数；摊开着 = 字节数 + 宽 × 高 × 4 × 层数。是估的。

### 5. 合同测试

合同测试的随机走原样拿去用，不改它的判法。

- **`Blobs` 自己**（不带画）：
  - 放、换、拿掉 `RawBytes`；放回同一个对象。
  - 一个测试里写的小 blob（里面是一个整数，带 `inside`，数得出活着几份记录，能塞会抛的）：专门压「里面的合同怎么接」那几条，包括补立记号、先改里面再拿掉再放回来、`release` 只叫一次、该叫的时候叫了。
  - 照片里 blob 按对象算（测试给每个 blob 编号）。
- **画**：`Blobs` 里放 `Painting`（都先摊开）。随机写 = 放一张空画、拿掉一张、加删图层、往一层里写一块像素、改选区；用内核公开的写口，不用笔刷引擎。照片 = 每张画的编号 + 每层的像素指纹 + 选区。只有选区不一样 = `content: false`。
- **混着走**：JSON、稠密数组、`Blobs`（里面有 `RawBytes` 和 `Painting`）挂在同一份工件上。种子固定。
- **定点的**：
  1. 真的 ora 来回：`toBytes()` → `new Painting` → `unfold()` → 照片一样。
  2. 没改过 `toBytes()` 是同一个对象；画一笔之后重编；撤销之后又是原来那个对象，没有再编。
  3. `toBytes()` 调完不等、马上再画一笔：等到的字节是画之前的样子。
  4. 后门：直接 `kernel.begin()` 抛；不开令牌写内核的组件抛；通行证不对、blob 不在 Blobs 里、没摊开时 `begin` 抛。每一种都什么都没动。
  5. 门：门不让时 `begin` 抛 `RefusedError`，令牌没开；`view: true` 照过；声明了 `view` 却改了图层 = 抛，画没变。
  6. 笔没抬：令牌开着时立记号抛、什么都没动；令牌开着时落定 = 那一笔进了这一条历史；令牌开着时取消 = 不留痕。
  7. 作废：让内核翻步时抛（测试里把内核某个组件的 `swapRecord` 换成会抛的）→ 撤销抛 `FlipError` 且 `voided`；历史空；`onVoided` 听到一次；同一条历史里别的组件回到撤销之前；之后能落定新的、能撤销新的。
  8. `distrust()`：没有一步开着时、一步开着时各一次。
  9. 小额度挤掉老的历史之后 `foldRefusal()` 变成 null（最新的一条永远在，所以让最新的那一条不碰这张画）；折回、再摊开，照片一样。
  10. 折回：历史还拿着它的步时抛；没改过折回 = 原来那份字节；改过 = 重编。
  11. `release`：画拿掉、历史里拿着它的记录都没了之后，`state = "released"`。
- **守卫**：
  - `lib/undo` 的两条照旧（只 import 自己目录；不出现那几个词）。
  - `src/paint-blob` 进户口守卫的名单；它出去的 import 一条一条列在放行的名单里，只许指向 `lib/undo/index.ts` 和 `src/paint/kernel/`。登记册加一行。
- 测试只经 `lib/undo/index.ts` 和 `src/paint-blob/painting.ts`；要伸手进内核的对象（第 7 条）写明是例外。node 里的 zip 和 XML 垫片照 `test/paint-save-kit.ts` 的用法。

### 6. 画的关口

user 定的：过不了合同测试的那一条停下来报，不改合同去迁就。具体做法：

- 哪一条照定义做不出来、或者做出来过不了合同测试：**那一条**写成待办的测试（`todo`），在施工记录里写清是哪一条、内核的哪个口挡着、你试过什么。别的照做。不许改合同，不许改笨办法的判法，不许为了让它过去挑着不出那种随机写。
- 统筹已经看到的一条，一定要测、把结果写进施工记录：**往一层里写一块和原来一模一样的像素**。照合同「只报真不一样的」，这不该算变。上面的定义是按位置算的，内核要是照样封了一步，这里就会多报。统筹没读图块那一份，不知道内核封不封。多报了就按上一条办。

### 四小段的次序

1. 核心的作废口，和它的定点测试。
2. `Blobs`、`RawBytes`、测试里的小 blob，过合同测试。
3. `Painting` 摊开着的那一半（`begin`、合同的几个口、作废、后门、门），过合同测试。
4. 字节那一半（真的 ora、`toBytes`、折回摊开、`release`）；混着走；守卫和户口；`npm test`。

## 第三刀：手势和命令表（上限 45 分钟；到 67 分钟还没完，停下来报）

> written 2026-11-22 01:41 by Claude Fable 5.2（Catsup统筹）· user 11-22：「第三刀 45分钟，开始做」「认识存盘和按键的那张小表，第三刀搬出来单独住。 同意」。
> 统筹重读过：`lib/undo/` 的 core / json / index 全文、arrays 的公开面；老的 `lib/commands/index.ts` 全文；老的四个手势测试的标题和例子命令（`test/commands-*.ts`）；手势的设计（`ai-docs/20261121-undo-system-gestures-design.md`）和第二稿。blobs 和画的包装是上一刀读的，这一次没重读。说法没跑过，对不上以代码为准。

**到点怎么停**：从你开始算 45 分钟。到点停在最近一个绿的提交上，没做完的写进施工记录。五小段，每段一个绿的提交。不许为了赶完跳过测试。

**这一刀造什么**

- `lib/undo/core.ts` 加一个口：落定之前的门。
- `lib/undo/gestures.ts`（新，只 import `core.ts`、`json.ts`）：命令表、手势。
- `lib/undo/check.ts`（新，只 import 自己目录里的）：命令的体检。
- `lib/gesture-policy/index.ts`（新文件夹，只 import `lib/undo/index.ts`）：认识存盘和按键的那张小表。
- 老的 `lib/commands`、`lib/workpiece`、`lib/undo-tables` 和它们的测试：不改、不删、不 import。它们第六刀一起删。老的手势库只当「行为照它」的参照来读。

**开头顺手一件**：登记册（`ai-docs/20261121-translation-registry.md`）里户口第 5 处的去向，把「去向等统筹定」改成「长期留着（设计里定的唯一一处 import 画画内核的地方）」。

**和老的手势库不一样的五处（统筹定的，照这里做）**

1. 命令拿到的不再是「读的面 + 一步」，是 **`w` + 通行证**。`w` 是什么由造手势的人定（第四刀定成三维的工件给命令的那一面；这一刀的测试自己定一个）。通行证上没有落定、取消、记号，所以老的那层「探子」（Proxy）不要了。
2. 命令上「重放不出来」的标记（`replay: "none"`）**拿掉**。命令一律是照参数重跑得到一模一样的。重放不出来的只有一种东西：**直接写的手势**（设计里的「一路真改」）。一个手势要么全走命令，要么直接写，不混。
3. 小表不在撤销库里。手势不带小表；哪个手势用哪张小表由 `lib/gesture-policy` 自己记。
4. 命令的体检里「一样」由造的人给一个串来比（撤销库不认识字节怎么编）。
5. 老的那一样叫「工作台」的数据，新的线里没有，例子命令不用它（看法用一个 `view` 的 `JsonStore`）。

### 1. 核心：落定之前的门

```ts
export class Workpiece {
  /** 落定之前的门（规矩以后装在这里）。Step.commit 在封任何组件之前叫它，交「这一步开头到现在变了什么」。
   *  它抛 = 不让落定：这一步照旧开着，什么都没动（记号也在），它抛的原样抛出去。
   *  这一步什么都没变（清单是空的）= 不叫。没装（null）= 不问，也不为它算清单。 */
  commitGate: ((changes: Changes) => void) | null = null;
}
```

- 和 `gate` 是两道门：`gate` 在写的那一下问（只问内容），`commitGate` 在落定的那一下问（内容、看法都交给它，它自己看 `changes.content`）。
- 取消、撤销、重做不问它。

### 2. 命令表

```ts
// lib/undo/gestures.ts
export interface Call { readonly name: string; readonly args?: Json }

export interface CommandDef<W> {
  /** 照参数写。结果只看两样：进来时的样子、参数。返回值原样交回给调的人，手势不存。 */
  run(w: W, pass: WritePass, args: Json | undefined): unknown;
}
export class CommandTable<W> {
  define(name: string, def: CommandDef<W>): void;   // 名字空、同名第二次、没有 run = 抛
  get(name: string): CommandDef<W> | undefined;
  names(): readonly string[];                        // 照定义的先后
}
```

命令表 = 「名字 → 一段能重跑的写法」的登记表（一个函数）。表可以好几份工件共用，所以工件是跑的时候交进来的（`w`）。

### 3. 手势

```ts
/** 手势落定时记在那一条历史上的（Entry.meta）。冻住的。 */
export interface GestureMeta {
  readonly label: string;
  readonly calls: readonly Call[];   // 直接写的手势 = 空
  readonly direct: boolean;
  readonly session?: string;
}
/** 这一条历史是不是手势落定的。不是（核心直接落定的、别人手写一个长得一样的）= null。 */
export function gestureMeta(e: Entry | undefined): GestureMeta | null;

/** 命令越权，或者重新打开时照记下的参数重跑抛了。 */
export class CommandMisuseError extends Error {}

export interface Gesture {
  readonly label: string;
  readonly session: string | undefined;
  readonly direct: boolean;
  readonly closed: boolean;
  /** 还算数的命令，照跑的先后。 */
  readonly calls: readonly Call[];
  readonly marks: number;
  /** 重新打开的手势：原来那一条的命令。不是重新打开的 = null。 */
  readonly reopened: readonly Call[] | null;

  run(call: Call): unknown;
  preview(call: Call): unknown;
  mark(): number;
  backTo(k: number): void;
  /** 只有直接写的手势拿得到：这一步的通行证。别的手势读它 = 抛。 */
  readonly pass: WritePass;
  /** 这一步开头到现在变了什么（核心的 Step.changed）。 */
  changed(): Changes;
  /** 发布一帧（核心的 Step.flush）。 */
  flush(): Changes;
  commit(): "committed" | "nothing" | "restored";
  cancel(): void;
}

export class Gestures<W> {
  constructor(wp: Workpiece, table: CommandTable<W>, w: W);
  readonly workpiece: Workpiece;
  readonly open: Gesture | null;
  begin(opts: { readonly label: string; readonly session?: string; readonly direct?: boolean }): Gesture;
  /** 开一个手势（label = 命令的名字）、跑这一条、落定，交回命令的返回值。抛了 = 什么都没变。 */
  do(call: Call, opts?: { readonly session?: string }): unknown;
  reopen(): Gesture | null;                                   // 第 4 节
  topSession(): { readonly session: string; readonly count: number } | null;
  replay(entries: readonly (readonly Call[])[]): void;
}
```

**不变量**（走命令的手势）：任何时候，所有组件的样子 = 手势开头时的样子，依次跑过 `calls` 里的每一条。

**进门**（`run`、`preview`、`do`、`replay` 共用）：名字在表里；参数是 JSON（`undefined` 可以）。不是 = 抛，什么都没动。手势记下的是自己冻住的一份，调的人之后改手上那份不影响。

**五个动作**

| 动作 | 做什么 | 出错 |
|---|---|---|
| `run(call)` | 进门、跑、记进 `calls`，交回返回值 | 命令抛了 = 原来的错往外抛；组件的样子、`calls`、`marks` 和调之前一样；手势照旧开着 |
| `preview(call)` | = 回到最近的记号（那之后跑过的从 `calls` 里去掉），再 `run(call)` | 命令抛了 = 原来的错；样子和 `calls` 回到这一次 `preview` 之前 |
| `mark()` | 立一个记号，交回第几个 | 有组件不让立 = 核心抛的原样抛，什么都没动 |
| `backTo(k)` | 回到第 k 个记号（0 = 开头）；那之后跑过的从 `calls` 里去掉 | k 不对 = 抛，什么都没动 |
| `cancel()` | 回到开头，关掉 | |

**落定**

- 走命令的手势、一条命令都没有 = 取消，交 `"nothing"`。
- 别的 = 核心落定，meta = `GestureMeta`。核心没进历史（没有组件真变了）= `"nothing"`；进了 = `"committed"`。
- 落定抛了，看这一步：还开着（落定的门不让）= 手势照旧开着、样子没变，原样抛；关了（`CommitError`、`ListenerError`）= 手势关掉，原样抛。

**直接写的手势**（`direct: true`；设计里的「一路真改」）

- `pass` 拿得到，工具拿它直接写组件（画就是 `painting.begin(pass, …)`）。`run`、`preview` = 抛。
- `mark`、`backTo`、`changed`、`flush`、`cancel` 照旧。没有上面那条不变量。
- `commit()` 一律走核心落定（`calls` 空、`direct` true）；没有组件真变了 = `"nothing"`。
- 落定的那一条：`reopen` 打不开；`replay` 放不出来。

**越权**：命令跑完之后，这一步关了，或者记号的个数变了 = 越权。这一步还开着就取消，手势关掉，抛 `CommandMisuseError`。

- 命令里叫撤销重做：核心自己抛（一步开着），照「命令抛了」走，不算越权。
- 防不住的一种，记一笔、不做：命令经 `w` 拿到核心的那一步、回到某个记号（个数没变）。这归给 `w` 的人——`w` 不许把核心的工件漏给命令（第四刀的事）。

**别的**

- 已经有手势开着（或者核心有一步开着）再 `begin`、`do`、`replay` = 抛，什么都没动。关了的手势上再调任何一个 = 抛。
- `label` 是非空的串；`session` 给了就是非空的串。不是 = 抛。
- 手势开着时历史作废：手势照旧开着（核心定过）。
- 手势手上的东西不跟着帧数涨：预演一千帧之后，`calls` 的条数和 `marks` 和预演一帧一样。
- 「命令抛了之后和调之前一样」怎么做到归你。提醒一处：老的做法是回到最近的记号、把那之后的重跑一遍；核心现在自己有记号。

### 4. 重新打开、会话记号、重放

**`reopen()`**：把最上面那一条历史重新变成开着的手势（马后炮）。

- 打不开 = `null`，什么都没动：有手势开着或者核心有一步开着；撤销那一头没有；最上面那一条不是手势落定的、是直接写的、一条命令都没有、里面有表里不认识的名字；门不让撤（`RefusedError`）。
- 撤的时候对调抛了（`FlipError`）= 原样抛（老的是吞掉交 `null`；现在不吞）。
- 打开之后：撤销那一头少一条；那一条的命令照记下的参数依次重跑，每跑完一条立一个记号（所以 `backTo(i)` = 回到第 i 条刚跑完）；`reopened` = 原来的命令；`label`、`session` = 原来的。
- 重跑抛了 = 这一步取消、原来那一条重做回来、抛 `CommandMisuseError`。

**重新打开的手势怎么收**

| 收法 | 结果 |
|---|---|
| 落定时 `calls` 和原来的一样（名字一样、参数 `sameJson`） | 取消，原来那一条重做回来，交 `"restored"`。历史和打开之前逐样一样（那一条的 `id` 也没变） |
| 落定时一条命令都没有 | 取消，交 `"nothing"`。原来那一条留在重做那一头 |
| 别的落定 | 照平常落定，`session` 用原来的。落定没成、这一步关了（`CommitError`）= 原来那一条重做回来，再抛 |
| 取消 | 取消这一步，原来那一条重做回来 |

- 「原来那一条重做回来」的前提：它还在重做那一头的最前面（按 `id` 认）。不在了（手势开着时历史作废了）= 没有可重做回来的（11-22 02:1x 统筹改：原来这里还写了「额度调小把它挤掉了」，造不出来——核心挤的规矩是最新的一条一直在，重新打开之后最新的就是它；小弟对着核心发现的）：取消就只是取消；「和原来一样」不再交 `"restored"`，照平常落定。

**`topSession()`**：最上面那一条带会话记号 = 交记号和「从最上面往下连着几条是同一个记号」；不带 = `null`。

**`replay(entries)`**：一个 entry 落定成一条历史（`label` 一律是 `"replay"`）。动手之前全部进门，有一处不过 = 抛，什么都没动。中途抛 = 那一条取消，之前的留着；抛的错说清是第几条，`cause` 带原来的。

### 5. 小表（搬出来单独住）

```ts
// lib/gesture-policy/index.ts —— 只 import lib/undo/index.ts
export interface GesturePolicy { /* 五格，照老的 lib/commands 原样 */ }
export const HELD: GesturePolicy, HOVER: GesturePolicy, PANEL: GesturePolicy, MICRO: GesturePolicy;   // 四张，格子里的值照老的原样

export class GesturePolicies<W> {
  constructor(gestures: Gestures<W>);
  /** 小表不给 = HELD。小表不合法 = 抛，什么都没动。 */
  begin(opts: { readonly label: string; readonly session?: string; readonly direct?: boolean; readonly policy?: GesturePolicy }): Gesture;
  reopen(policy?: GesturePolicy): Gesture | null;
  /** 不是经这里开的手势 = HELD。 */
  policyOf(g: Gesture): GesturePolicy;
  /** 这个手势让空闲时的存盘等过几次。 */
  deferredOf(g: Gesture): number;
  undo(): { readonly closed: "cancel" | "commit" | "back" | null; readonly undone: boolean };
  redo(): { readonly closed: "cancel" | null; readonly redone: boolean };
  interrupt(): "cancel" | "commit" | "stay" | null;
  beforeSave(kind: "idle" | "explicit" | "leaving"): "go" | "wait" | "ask";
}
```

- **行为不变**：四个口每一格照老的 `lib/commands/index.ts` 第三段，一格不改。只换两处调法：撤销重做叫 `gestures.workpiece.history` 的；老的「规矩拒了、手势还开着」= 现在的「落定抛了、手势还开着」。
- `lib/undo` 里不出现小表、存盘、按键这些词（守卫，第 7 节）。

### 6. 命令的体检

```ts
// lib/undo/check.ts
export function checkCommand<W>(
  make: () => { readonly gestures: Gestures<W>; readonly look: () => string | Promise<string> },
  call: Call, other?: Call,
): Promise<void>;
```

- `make()` 每次交一份起点一样的新的。`look()` = 这一份现在的样子，一个串；两份一样 = 串相等。样子里算上什么，归造的人。
- 六条照老的 `checkCommand`，换三处：「一样」= `look` 的串相等；第 3 条里的「改没改过」换成「历史的条数和游标没变」；第 6 条不用哨兵命令（手势开着时直接 `look`）。第 5 条没有例外了（命令都是能重放的）。

### 7. 测试

**例子命令**放一个新的 kit（`test/undo-gestures-kit.ts`，不是 `.test.ts`）：一份工件 = 一个内容的 `JsonStore`、一个 `view` 的 `JsonStore`、一个 `Arrays`（一张表）；`w` = 装着这几个组件的一个对象；老的十二条例子命令照意思重写在这上面（摆、挪到、挪一段、刷一串、改一个值、加一万行、挪几行、加行删行、加一个、删一个、选区、写一半再抛）。老的 `stroke` 那一条换成直接写的手势。

**老的测试逐条对上**：老的四个文件（`commands-gestures`、`commands-policy`、`commands-reopen`、`commands-check`）每一条 `it`，新的里都要有一条对应的。施工记录里给一张表：老的第几条 → 新的哪一条；对不上的写明为什么。统筹已经知道对不上的两处，照这里办：

- 老的第 32 条（对着假引擎）：显示还在老的线上，这一刀不做，第六刀切换时补。
- 老的越权里「吞掉了也算」：现在命令吞掉核心抛的错 = 什么都没发生，不算越权。

**新的定点**（每条一个测试）

1. 落定的门：它抛 = 这一步照旧开着、样子没变、记号还在、历史没变，抛的是它抛的那个；这一步什么都没变 = 不叫它；不抛 = 照常落定。取消、撤销、重做不叫它。
2. 落定的门经手势：手势照旧开着、`calls` 没变；小表 `PANEL` 明着存 = `"ask"`、`MICRO` 被打断 = `"stay"`（老的第 22 条）。
3. 直接写的手势：拿 `pass` 写 JSON 和数组；`mark`、`backTo`；取消无痕；落定的那一条 `direct` true、`calls` 空；`run`、`preview` 抛；走命令的手势读 `pass` 抛；`reopen` 交 `null`；`replay` 不认。
4. 直接写的手势加画（测试里可以 import `src/paint-blob/painting.ts`，和 `test/undo.test.ts` 一样）：开手势、`painting.begin(pass, …)` 画几下、令牌不封、每一下 `flush()`、`commit()` = 一条历史，撤销回得去；令牌开着时 `cancel()` = 无痕；令牌开着时 `mark()` = 抛、什么都没动。
5. 命令抛了回得去：前面跑过几条、中间有记号和没有记号两种；抛了之后 `look` 的串、`calls`、`marks` 和调之前一样，接着还能落定。
6. 越权：命令经 `w` 把这一步落定、取消、立了记号，三种都 = `CommandMisuseError`、手势关了、这一步没留下东西。
7. 重新打开之后历史作废：取消只是取消；不改就落定 = `"committed"`（不是 `"restored"`）。额度调小挤不掉原来那一条（核心：最新的一条一直在），照旧 `"restored"`（11-22 02:1x 统筹改：原来写的「同样」是统筹写错的）。
8. 重新打开时门不让撤 = `null`、什么都没动；对调抛了 = `FlipError` 原样抛。
9. 落定时订阅的人抛了（`ListenerError`）：手势关了、历史多了一条。重新打开的手势改了再落定、订阅的人抛了：不重做回来。
10. `gestureMeta`：核心直接落定的一条 = `null`；手势落定的 = 冻住的那一份。
11. 预演一千帧：`calls`、`marks` 和预演一帧一样（老的第 18 条）。

**随机三百步**（老的第 31 条）：随机地 `begin`（走命令的、直接写的）、`run`、`preview`、`mark`、`backTo`、`commit`、`cancel`、`reopen`、撤销、重做、小表的四个口。每一步之后查不变量：这一份的 `look` = 另起一份、把历史里游标之前每一条照它的 `calls` 重放、再把开着的手势的 `calls` 跑一遍之后的 `look`。直接写的那几步，另一份上由走的人照样直接写一遍（走的人知道自己写了什么）。种子至少二十个。

**守卫和户口**

- `test/undo.test.ts` 里那条读文件的守卫：`lib/undo` 的禁词加上 `policy`、`save`、`interrupt`、`idle`、`存盘`、`按键`（大小写都算，注释也算）。
- 户口守卫（`test/workpiece-view-imports-guard.test.ts`）：`lib/gesture-policy` 进名单；它往外只许指向 `lib/undo/index.ts`。统筹点头了，照加。
- `lib/undo/index.ts` 出口加：`CommandTable`、`Gestures`、`CommandMisuseError`、`gestureMeta`、`checkCommand`，类型 `Call`、`CommandDef`、`Gesture`、`GestureMeta`。

### 这一刀不做、记着的

- **原始的一步不对外**：核心的 `begin()` 还在 `lib/undo` 的出口上（组件的合同测试和手势自己要用）。「工具只拿手势」是三维的工件那一层的事（第四刀：它只交出手势和读的面，不交出核心的工件）；`src/` 里不许直接叫核心的 `begin()` 的守卫，第六刀切换时加。
- 老的 `lib/commands` 第六刀删。
- **第四刀开头别忘（user 11-22：「同意，别忘」）：「成批直接改数组」的口。**

### 五小段的次序

1. 核心的落定的门，和它的定点测试；登记册那一句。
2. `gestures.ts`：命令表、手势的五个动作、落定、`do`、直接写的手势；例子命令的 kit；老的第 11 到 18 条的对应和新的定点 3 到 6、10、11。
3. 重新打开、`topSession`、`replay`；老的第 23 到 29 条的对应和新的定点 7 到 9。
4. `lib/gesture-policy`；老的第 19 到 22 条和第 33 条（两个例子照着走一遍）的对应；新的定点 2。
5. `check.ts`；随机三百步；守卫、户口、出口；`npm test`；施工记录（含老的逐条对上的那张表）。

## 第四刀：三维的工件（上限 60 分钟；到 90 分钟还没完，停下来报）

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-22。user 1.402：「可以开始做第四刀了，给一个小时」。
> 写之前重读的：新的撤销库的核心、JSON、稠密数组、blob 全文，手势、体检、小表（上一刀审的时候读的）；画的包装里报变动的那一段和公开的面；老的三维工件（`lib/workpiece`）的出口、类型、元、主文件的类和动作、property、规矩、依赖图、认引用的那几个函数；老的撤销库里成批改的那个口（`touch`）；第二稿全文。**老的几何（attributes）、部件（parts）、嵌着的画（embedded）、读盘写盘（codec）只看了公开的名字，没逐行读**——这一刀不搬它们。统筹的侦察不是全可信的，对不上的写进「和这一页不一样的地方」。
> 总则照这一页最上面的（两句话顶着就停下来报；测试只许用公开的面；每个提交之前跑 `npm run test:changed`；施工记录里有「和这一页不一样的地方」一栏）。

**这一刀造什么**

- **开头垫底的三件**（都住在撤销库和画那边，三维的工件要用）：成批直接改数组的口；画不许漏报；核心加一个「落定时补写」的口、JSON 加一个「每一下换值都叫到」的口。
- **手势那一层收干净**（user 1.402：「严格点」「单一职责」「开后门不好，做干净」）：拿掉命令跑的时候临时换门那一层；手势公开它用的那张命令表、删掉侧门；手势不再把核心的工件露出来。
- **三维的工件**：新文件夹 `lib/asset-workpiece/`，新写在 `lib/undo` 上。只 import `lib/undo/index.ts` 和自己目录里的文件。
- 老的 `lib/workpiece`、`lib/undo-tables`、`lib/commands` 和它们的测试：**不改、不删、不 import**（第六刀一起删）。

**单一职责，谁是干嘛的（user 1.402 要的那张表；照它写、照它守）**

| 谁 | 只干这一件 | 手上没有的 |
|---|---|---|
| 核心的门 `gate` | 修改锁：写内容、撤销重做动内容之前问 | — |
| 落定之前的门 `commitGate` | 规矩：让不让落定。只看，不写 | 通行证 |
| 落定时补写的口 `beforeSeal`（新） | 落定那一下要跟着写的（三维的工件用它换戳）。只写，不拦 | — |
| 手势 | 这一步的一生（开、记号、落定、取消）和记命令 | 别人的口：不借门 |
| 命令 | 照参数写 | 核心的工件、那一步、历史、手势 |
| 写的面 `w` | 让命令（和直接写的手势）读、写这份工件 | 核心的工件、那一步、历史、手势 |
| 小表（`lib/gesture-policy`） | 开着的手势碰到撤销键、重做键、被打断、要存盘时怎么收 | — |
| 三维的工件 | 一样东西 = GUID + 类型；戳；JSON 里的引用；规矩的登记处；抄、改指 | 部件、摆放、画、文件夹和文件名、存盘、界面 |

### 1. 成批直接改数组的口（`lib/undo/arrays.ts`；user 1.400：「同意，别忘」）

```ts
/** 成批直接改的视图。 */
export interface TouchView {
  readonly column: string;
  readonly width: number;
  /** 声明的行：去过重，照给的先后。 */
  readonly rows: Int32Array;
  readonly valid: boolean;
  /** 可以直接写的整列（end × width 个数）。只许写 rows 里的行。失效之后读它 = 抛。 */
  readonly data: Float64Array;
}
export interface ArrayTable {
  /** 先说要碰哪些行，表把这些行现在的值记进账，交出可以直接写的整列。只给 f64 的列。 */
  touch(pass: WritePass, column: string, rows: ArrayLike<number>): TouchView;
}
```

- 进门：这一列是 f64；每一行活着；optional 的列每一行得是「有」。有一处不满足 = 抛，什么都没动。门照 `set`（内容的列问门，看法的列不问）。
- 记账在声明的那一下：这一步开头的、上一次发布以来的、回到记号用的，三本都记（重复的行只记一次）。之后写数组不经过表。
- **失效**：这一步立了记号、回到记号、发布了一帧、落定、取消之后；这张表加了行、加了列、删了列之后。失效之后 `valid` = false，读 `data` = 抛。要接着写 = 再 `touch` 一次。（发布一帧也失效的原因：上一次发布以来的那本账换了新的，不重新声明就会漏报。）
- 同一张表上可以同时拿着好几个有效的视图（不同的列，或者同一列）。
- 回到记号、取消、撤销、重做：声明过的行回到原来的值，和 `set` 写的一样。
- 「变了什么」照旧只报真不一样的：声明了没改的行不报。
- 不是有限的数：落定时查声明过的格，有一格不是 = 落定失败（核心的 `CommitError`，整步取消）。发布一帧时不查。
- 写到没声明的行：开着 `devChecks` 时最晚在下一次发布抓到（现有的那道检查）。
- 代价（指导意见）：声明 n 行 = 抄 n 行的旧值；之后每写一格没有额外的账。账不为每一格分配对象（照这个文件现有的三本账的存法）。
- 测试：定点（写了落定、撤销重做回得去；取消无痕；立记号之后回得去；上面每一种失效；不是 f64、死行、没有值的行 = 抛；不是有限的数 = 落定失败、样子回到这一步之前；写到没声明的行被 `devChecks` 抓到；声明了没改不报；一帧一帧地声明、写、发布，每一帧报的就是那一帧改的行）。稠密数组的合同随机走里加上这个动作。

### 2. 画不许漏报（`lib/undo/blobs.ts`、`src/paint-blob/painting.ts`；user 1.402：必须补）

现在的毛病（统筹读的，你对一下）：笔没抬（令牌开着）时画什么都不报，两处都漏——发布一帧时订阅的人不被叫；落定时交给门的「这一步变了什么」里没有它（只画了一笔就落定，门根本不被叫）。另外装 blob 的组件每发布一次就把「上一次发布以来碰过的」清空，画只在 `begin` 那一下登记一次，第二帧起连问都不问它。

定义：

- 合同补一句（blob 里面）：**不许漏报，可以多报**。里面有没收口的写（画 = 令牌开着）时，被问「这一步开头到现在」和「上一次发布到现在」都要报变了；`content` = 这次写是不是内容的。
- 装 blob 的组件：一步开着的时候，这一步里里面被写过的 blob，**每一次**被问都要问到它（不只是上一次发布以来被写过的）。
- 「哪一块变了」这一刀不做（user 1.402：第六刀，等真正开始画贴图时做）。
- 测试：直接写的手势加画，笔不抬——每写几个像素发布一帧，每一帧订阅的人都被叫到、报告里有这张画；`changed()` 里有它；装着落定之前的门、只画一笔就落定，门被叫到、看得见这张画；抬笔落定之后再没有东西变，不再叫。上一刀定点 4 里「只测了 `flush().why`」的那一句换成这几条。看法的令牌（`view: true`）报的 `content` 是 false。

### 3. 核心和 JSON 各加一个口

```ts
// lib/undo/core.ts
export class Workpiece {
  /** 落定时补写的口。Step.commit 在落定之前的门让了之后、封任何组件之前叫它，
   *  交这一步的通行证和「这一步开头到现在变了什么」（和交给门的是同一份）。它经通行证写的东西算这一步的。
   *  这一步什么都没变 = 不叫。没装 = 不叫。取消、撤销、重做不叫。
   *  它抛 = 原样抛出去，这一步照旧开着（它已经写了的留在这一步里，由调的人取消）。 */
  beforeSeal: ((pass: WritePass, changes: Changes) => void) | null = null;
}

// lib/undo/json.ts
export class JsonStore {
  /** onPut：每一下真的换值之后叫（写、回到记号、对调、打开时放进来），交名字、之前的值、之后的值（undefined = 没有）。
   *  同一个对象换同一个对象不叫。同步叫；它里面不许写这个 JsonStore。给上面的人维护「从值算出来的索引」用。 */
  constructor(wp: Workpiece, name: string, opts?: { view?: boolean; onPut?: (key: string, before: Json | undefined, after: Json | undefined) => void });
}
```

- 两个门和这个口的先后：`commitGate`（可以拒）→ `beforeSeal`（可以写）→ 封。门和补写的口装了任何一个，清单只算一次。
- 测试：`beforeSeal` 写的东西进了那一条历史、撤销一起回去；门拒了它不被叫；空的一步、取消、撤销、重做不叫；它抛了这一步还开着。`onPut`：写、回到记号、取消、撤销、重做、`load` 每一下都叫到、前后的值对；拿它在测试里维护一个「值里有几个某个字」的计数，随机走每一步都等于从头数的。

### 4. 手势那一层收干净（`lib/undo/gestures.ts`、`check.ts`、`lib/gesture-policy/index.ts`）

```ts
export class Gestures<W> {
  constructor(wp: Workpiece, table: CommandTable<W>, w: W);
  readonly table: CommandTable<W>;      // 新：公开，只读
  readonly history: History;            // 新：撤销、重做、历史的条目从这里走
  readonly busy: boolean;               // 新：有手势开着，或者核心有一步开着
  readonly open: Gesture | null;
  // readonly workpiece 拿掉：手势不把核心的工件露出来
  // begin / do / reopen / topSession / replay 不变
}
```

- **拿掉临时换门**：命令跑的时候不再动 `commitGate`。越权的查法回到上一刀定义的原样：命令跑完，这一步关了、或者记号的个数变了 = 手势关掉、抛 `CommandMisuseError`。命令真把这一步落定了 = 历史里会多出半截的一条（测试里故意漏核心的那几条照这个写清楚）；防它靠的是第 5 节：写的面上摸不到核心。
- `commandTableOf` 和它的 WeakMap 删掉；体检用 `gestures.table`、`gestures.busy`、`gestures.history`。
- 小表：撤销重做叫 `gestures.history`。四个口的行为不变。
- 上一刀的测试跟着换调法；每一条的意思不变。改了意思的只有越权那几条，施工记录里列出来。

### 5. 三维的工件（`lib/asset-workpiece/`）

**是什么**：一份工件里有很多样东西（asset）。一样东西 = GUID + 类型 + 一份 JSON；可以带几何（按图元种类分的几张表）；可以带一个 blob。另有一份不按东西分的看法。

**存法**（统筹定的；对规模敏感，照这个存）。四个撤销库的组件，构造时一次挂好，名字固定：

| 名字 | 是什么 | 里面的名字 |
|---|---|---|
| `assets` | `JsonStore`，内容 | GUID → 这样东西的 JSON，整份冻住 |
| `geometry` | `Arrays` | 表名 = `<GUID>/<图元种类>`（种类里不许有 `/`） |
| `blobs` | `Blobs` | GUID → 它带的那个 blob（一样东西至多一个） |
| `view` | `JsonStore`，看法 | 调的人自己起的名字 → JSON |

- 一样东西的 JSON：头三个键是 `_type`、`_etag`、`_timestamp`，后面是它的 property，照写进来的先后。`_etag`、`_timestamp` 是字符串或者 null（新加的、抄来的还没落定过 = null）。这三个键只有三维的工件自己写；别的键（下划线开头的也算）都是普通的 property，不特殊。
- 「变了什么」**不翻译**：外面订阅到的就是核心的 `Changes`，按上面四个名字分；谁要按东西看，用 `parseTableName` 自己对。
- 部件列表是一个普通的 property（`parts`），这一层不认识它（第六刀归走法）。

```ts
// lib/asset-workpiece/index.ts
import type { ArrayTable, Changes, ColumnInit, CommandTable, Gestures, History, Json, WorkpieceBlob, WritePass } from "../undo/index.ts";

export type Guid = string;                       // 小写的 8-4-4-4-12
export interface Sources { mintEtag(): string; now(): string }
export interface TypeInfo { readonly geometry: boolean; readonly blob: boolean }
export const STORES: { readonly assets: "assets"; readonly geometry: "geometry"; readonly blobs: "blobs"; readonly view: "view" };
export function tableName(guid: Guid, kind: string): string;
export function parseTableName(name: string): { readonly guid: Guid; readonly kind: string } | null;

export interface AssetDoc { readonly _type: string; readonly _etag: string | null; readonly _timestamp: string | null; readonly [property: string]: Json }
export interface RefCount { readonly guid: Guid; readonly count: number }
export interface RefsView {
  /** 它指着谁（照 GUID 排）。 */ from(guid: Guid): readonly RefCount[];
  /** 谁指着它（照 GUID 排）。 */ to(guid: Guid): readonly RefCount[];
}

/** 读的面：谁都能拿。 */
export interface AssetReader {
  has(guid: Guid): boolean;
  guids(): IterableIterator<Guid>;
  doc(guid: Guid): AssetDoc | undefined;                       // 冻住的整份
  kinds(guid: Guid): readonly string[];
  table(guid: Guid, kind: string): ArrayTable | undefined;     // 读照 lib/undo 的表；写要通行证
  blob(guid: Guid): WorkpieceBlob | undefined;
  view(key: string): Json | undefined;
  viewKeys(): IterableIterator<string>;
  readonly refs: RefsView;
}
/** 写的面：命令拿到的 w，和直接写的手势用的。每个写都要通行证。上面没有核心的工件、那一步、历史、手势。 */
export interface AssetWriter extends AssetReader {
  add(pass: WritePass, guid: Guid, type: string, properties?: Readonly<Record<string, Json>>): void;
  remove(pass: WritePass, guid: Guid): void;
  setProperty(pass: WritePass, guid: Guid, name: string, value: Json | undefined): void;
  /** 只换里面一小块。path[0] 是 property 的名字。 */
  setIn(pass: WritePass, guid: Guid, path: readonly (string | number)[], value: Json | undefined): void;
  addGeometry(pass: WritePass, guid: Guid, kind: string, rows: number, columns: readonly ColumnInit[]): ArrayTable;
  removeGeometry(pass: WritePass, guid: Guid, kind: string): void;
  setBlob(pass: WritePass, guid: Guid, blob: WorkpieceBlob | undefined): void;
  setView(pass: WritePass, key: string, value: Json | undefined): void;
  /** 抄一样东西。 */
  copy(pass: WritePass, from: Guid, to: Guid): void;
  /** 照表改指，交回改了几样东西。within = 只改这几样身上的。 */
  repoint(pass: WritePass, map: ReadonlyMap<Guid, Guid>, within?: Iterable<Guid>): number;
}

export interface RuleProblem { readonly rule: string; readonly guid: Guid | null; readonly detail: string }
export interface Rule {
  readonly name: string;
  /** view = 现在的样子（一步开着时含这一步写的）。changes = 这一步开头到现在变了什么；null = 从头查全部。 */
  check(view: AssetReader, changes: Changes | null): readonly RuleProblem[];
}
export class RuleRefusedError extends Error { readonly problems: readonly RuleProblem[] }

export interface AssetWorkpieceOptions {
  readonly sources: Sources;
  readonly types: Readonly<Record<string, TypeInfo>>;
  readonly commands: CommandTable<AssetWriter>;
  readonly rules?: readonly Rule[];
  readonly quotaBytes?: number;
  readonly devChecks?: boolean;
}
export class AssetWorkpiece {
  constructor(opts: AssetWorkpieceOptions);
  readonly reader: AssetReader;
  readonly writer: AssetWriter;
  readonly gestures: Gestures<AssetWriter>;
  readonly history: History;
  onChanges(fn: (c: Changes) => void): () => void;
  /** 装修改锁的口，原样接到核心的 gate。 */
  gate: ((what: string) => string | null) | null;
  /** 打开文件时放进去：不是一步，不进历史，不换戳。有一步开着 = 抛。 */
  readonly load: {
    asset(guid: Guid, doc: AssetDoc): void;
    geometry(guid: Guid, kind: string, rows: number, columns: readonly ColumnInit[]): void;
    blob(guid: Guid, blob: WorkpieceBlob): void;
    view(key: string, value: Json): void;
  };
  /** 从头查全部规矩（打开文件之后用）。 */
  problems(): readonly RuleProblem[];
}
```

**四个面**：`reader`（读）；`writer`（写，要通行证：命令里用交进来的那一张，直接写的手势用 `gesture.pass`）；`gestures`（手势，工具拿）；`history` 和 `onChanges`（历史和「变了什么」）。**核心的工件不对外**：`AssetWorkpiece` 上、四个面上都摸不到它，也摸不到核心的那一步。

**每个写的意思**（有一处不满足 = 当场抛，什么都没动）

- `add`：GUID 的样子对、还没有；类型在 `types` 里；property 的名字不是那三个保留的键。新的 JSON = `_type`、`_etag: null`、`_timestamp: null`，再跟上给的 property。
- `remove`：有这样东西。它的 JSON、它的每一张几何的表、它的 blob 一起拿掉。别的东西里指着它的引用不动（指着一个没有的东西是允许的）。
- `setProperty` / `setIn`：有这样东西；名字（`path[0]`）不是保留的键。已有的留在原位，新的排最后，`undefined` = 拿掉。
- `addGeometry` / `removeGeometry`：有这样东西；它的类型 `geometry` 是 true；这个种类还没有 / 有。表里面的读写直接用 `table(guid, kind)` 加通行证（`addRows`、`set`、`touch`……）。
- `setBlob`：有这样东西；它的类型 `blob` 是 true。`undefined` = 拿掉。
- `setView`：随便什么名字，只算看法。
- `copy`：`from` 有，`to` 的样子对、还没有。抄的：类型、每个 property（值是冻住的，共用）、每一张几何的表——行号照原样（死行还是死行）、每一列的说明和数，**看法的列不抄**。`_etag`、`_timestamp` 是 null。**不抄 blob**（blob 怎么抄归懂它的人：调的人自己造一个新的再 `setBlob`）。`view` 里的东西不抄。
- `repoint`：JSON 里的引用 = 恰好只有一个键 `ref`、值是字符串的对象（`{ "ref": "<GUID>" }`），任何深度。把指着表里旧 GUID 的改成新的；只动 property，保留的键不动；没变的东西还是原来那个对象。不给 `within` = 所有指着表里旧 GUID 的东西（靠依赖图找，不扫全部）。
- `load.*`：东西得先放进来才能给它放几何和 blob；`load.asset` 交的是整份 JSON（带那三个键）。**类型不在 `types` 里的照样放得进来**（文件里可以有这个程序不认识的类型，原样带着），它带几何、带 blob 都不拦；类型在登记里的，照登记查许不许带。`add` 只收登记里的类型。

**戳**：落定时，这一步里**内容**真变了、落定之后还在的每一样东西，换一对新的 `_etag`、`_timestamp`。一步铸一对（这一步里变了的东西共用同一对），来源是 `sources`。内容变了 = 它的 JSON 变了，或者它的几何有内容的变动（行、内容的列、整张表来去），或者它的 blob 变了（换了一个，或者里面报的 `content` 是 true）。只有看法变了（`view`、看法的列、blob 里面只动了看法）= 不换。落定被规矩拒了 = 不铸。撤销 = 原来的戳跟着回来；重做 = 那一步铸的那一对回来。用 `beforeSeal` 做；不许用 `commitGate`。

**规矩的登记处**：构造时递进来的 `rules`，这一层自己不带。落定之前（`commitGate`）每条规矩查一次，有一条报了问题 = 抛 `RuleRefusedError`（带全部问题），这一步照旧开着。只有看法变了也照样查（规矩自己看 `changes.content`）。`problems()` = 每条规矩拿 `null` 从头查一遍。

**依赖图** `refs`：从 `assets` 里每样东西的 property 里数引用（保留的键不算）。**任何时候读都是准的**：一步开着、预演到一半、回到记号之后、撤销重做之后都是。指着没有的东西也算。代价（指导意见）：一次写只看这份 JSON 里变了的那一小块（没变的部分是同一个对象，跳过），不随东西的总数涨。用第 3 节的 `onPut`。

**和老的 `lib/workpiece` 不一样的**（都是有意的）：没有部件的表和它的七个动作；没有叫工作台的那一样数据；没有读盘写盘（第五刀文件库）；没有「改没改过」（第五刀）；没有留着的清单和几个号（外面订阅 `onChanges`）；清单不翻译；引用不分种类；自带的规矩没有了（类型能带什么改成写的那一下当场拒）；嵌着的画 = 一个 blob，摊开折回的名单和上限不在这里。

### 6. 测试

- 例子命令的 kit（新的，`test/asset-workpiece-kit.ts`）：一张命令表，十来条，至少盖到——加一样东西、删、改 property、只换一小块、加几何并加行、成批改（`touch`）、加行又删行、放一个原样字节的 blob、换看法、抄一样、改指、写一半再抛。类型登记三种：能带几何的、能带 blob 的、两样都不能带的。`look()` 交一个串：每样东西的 JSON、每张表活着的行和每一列、blob 是哪一个（按放进去时给的号认）、看法；带一个开关要不要算戳和时刻。
- 定点：
  1. 每个写的进门查（上面每一条「不满足 = 抛，什么都没动」）。
  2. 戳：内容变了的换、同一步共用一对；只动看法不换；规矩拒了不铸；撤销回来、重做回来；新加的落定之前是 null；`copy` 出来的落定之前是 null；删掉的不出错；重新打开上一条改了再落定 = 新的一对，没改 = 原来那一对。
  3. 规矩：递进来一条例子规矩（比如某个 property 不许是负数）；拒了手势还开着、改了再落定成；`problems()` 从头查。
  4. 依赖图：加、改、只换一小块、删、`copy`、`repoint`、回到记号、取消、撤销、重做之后，都等于从头数的；指着没有的东西也在。
  5. `copy`：看法的列不抄、行号照原样、blob 不抄。`repoint`：带和不带 `within`；交回的个数；没变的还是同一个对象。
  6. `remove`：JSON、表、blob 一起没；撤销一起回来。
  7. 直接写的手势：经 `writer` 和 `gesture.pass` 写 property、`touch` 数组、在 blob 的画上画（可以 import `src/paint-blob/painting.ts`）；落定一条、戳换了；笔没抬时每一帧订阅的人都被叫到。
  8. 摸不到核心：从 `AssetWorkpiece`、`reader`、`writer`、`gestures` 出发，自己的和原型上的每个属性值，没有一个是核心的 `Workpiece`、`Step`；`gestures` 上没有 `workpiece`。（下划线开头的内部字段在运行时摸得到，这一条不管它们；它们靠「库外不碰下划线字段」，第六刀的守卫里一起看。）
  9. `load`：放进去的不进历史、不换戳、不发布；有一步开着 = 抛。
- 每条例子命令过体检（`checkCommand`；`look` 算上戳）。
- 随机走对笨办法（至少二十个种子，每个三百步）：走手势（一下做完、多步、预演、记号、回到记号、取消、直接写、重新打开）、撤销、重做。每一步之后：① 这一份的样子（不算戳）= 另起一份照历史重放、再跑开着的手势的命令；② 依赖图 = 从头数的；③ 戳 = 一个笨的影子照定义算的（哪几样该换、换成这一步的那一对；撤销重做跟着回）。
- 守卫：
  - 户口守卫加 `lib/asset-workpiece`：往外只许指向 `lib/undo/index.ts`。
  - `lib/asset-workpiece` 里不出现（大小写都算，注释也算）：`parts`、`placement`、`transform`、`scene`、`paint`、`policy`、`save`、`folder`、`部件`、`摆放`、`存盘`、`按键`。（`component` 照全局的守卫，只许 `WorkpieceComponent`。）
  - `lib/undo` 的两条守卫照旧要绿。
- `lib/undo/index.ts` 出口加 `TouchView`（类型）。

### 这一刀不做、记着的

- 几何整块的说明和每一列的备注在内存里住哪：第五刀（文件库）定，那时一起读老的读盘写盘。
- blob 怎么抄；摊开折回的名单和上限：归上面一层（第六刀）。
- 部件、摆放、「不许摆自己」、摆的那种引用进不进依赖图：第六刀（走法）。
- 改没改过、存没存过、读盘写盘：第五刀。
- 修改锁接上、上锁之前先收掉开着的手势：第六刀。
- 画的「哪一块变了」：第六刀。
- 命令经写的面拿到核心这件事从结构上没有了；上一刀记的「回到最近的记号查不出来」跟着没有了。

### 六小段的次序

1. 成批直接改数组的口（第 1 节）。
2. 画不许漏报（第 2 节）；核心的 `beforeSeal`、JSON 的 `onPut`（第 3 节）。
3. 手势那一层收干净（第 4 节）。
4. 三维的工件前一半：四个组件、读写两个面、`load`、进门的查（第 5 节到「每个写的意思」）；kit；定点 1、5、6、9。
5. 后一半：戳、规矩、依赖图、手势和历史那两个面；定点 2、3、4、7、8；体检。
6. 随机走对笨办法；守卫、户口、出口；`npm test`；施工记录。

## 第五刀：文件库（上限 40 分钟；到 60 分钟还没完，停下来报）

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-22。user 1.403：「好，开始做下一刀吧」。上限 user 1.404 定的：「40分钟」（统筹先写的是一个小时，发出去一分钟之后他给了数，照他的改）。
> 写之前重读的：第二稿第五、六、九、十、十四节；老的读盘写盘（`lib/workpiece/codec.ts` 全文，`workpiece.ts` 里 `scan / assemble / checkAll / inspect / open / freeze / encode / isDirty` 全文）、老的类型表和「号指着活着的行」那条规矩（`rules.ts`）、老的几何（`attributes.ts` 全文）、`report.ts` 里认引用和查名字的几个函数、`types.ts`、`meta.ts`、`blobs.ts`；字节库的出口、`source.ts` 全文、safetensors 和 zip 的文件头说明和公开的名字；冻住的样本包（两个目录 18 个 zip：里面有哪些文件、`manifest.json`、定义和贴图的 JSON、几何文件头里的说明和每一列的种类）；新的 `lib/asset-workpiece/index.ts` 全文；`lib/undo/blobs.ts` 的抽象和 `RawBytes`、`arrays.ts` 的公开的面和 `loadTable`；画的包装的 `toBytes`。**没逐行读**：老的 `embedded.ts`（只看了开头）、`keyed.ts`、`parts.ts`、zip 和 safetensors 的实现、画的包装别的部分。
> 总则照这一页最上面的（两句话顶着就停下来报；测试只许用公开的面；每个提交之前跑 `npm run test:changed`；施工记录里有「和这一页不一样的地方」一栏；统筹的侦察不是全可信的）。

**这一刀造什么**

- **文件库**：新文件夹 `lib/catsup-file/`。包里的文件怎么摆、文件名、JSON 怎么排版、几何怎么写、契约号、进门检查、哪些要写、改没改过、存没存过，都在这里。字节库（`lib/binary-layout`）只有它用。
- **开头垫底的两件**：blob 自己带一个格式名；三维的工件加「几何的说明」和「有没有一步开着」。
- **这一刀不改文件格式**：契约号还是 7。
- **靠什么知道对（user 1.406 改的，12:2x）：对的是这一页的定义。不拿那 18 个冻住的包、不拿老格式的样本、不拿老代码写出来的字节当标准。** 样本照定义新编（第 8 节）。老的 `codec.ts` 可以当参考照着搬实现，搬过来对不对看这一页。
- 老的 `lib/workpiece`、`lib/undo-tables`、`lib/commands` 和它们的测试：**不改、不删、不 import**。

**单一职责，谁是干嘛的**（接着第四刀那张表）

| 谁 | 只干这一件 | 手上没有的 |
|---|---|---|
| 文件库 | 包里的文件 ↔ 三维的工件：读进来、进门检查、钉一份要写的、改没改过、存没存过 | 历史、手势、写的面、部件、摆放、画、界面、图库和网盘 |
| 字节库 | zip 和 safetensors 的字节 | 表、契约（照旧） |
| 写盘的人（这一刀没有，测试里是一张路径 → 字节的表） | 把钉好的那一份写到某个地方，写成了回一句 | 工件里面 |
| blob | 交出字节；说自己是什么格式 | 文件名、文件夹 |
| 三维的工件 | 第四刀那一行，多一样：几何的说明 | 照旧 |

### 1. 垫底：blob 带格式名（`lib/undo/blobs.ts`、`src/paint-blob/painting.ts`）

```ts
export interface WorkpieceBlob {
  /** 格式名：这个 blob 里面是什么（"png"、"ora"）。一辈子不变。非空，不含 "/"。Blobs 不解释它。 */
  readonly format: string;
  // 别的照旧
}
export class RawBytes implements WorkpieceBlob {
  constructor(bytes: Uint8Array, format: string);
}
```

- `Blobs.load`、`Blobs.set` 进门多查一条：`format` 不是非空、不含 "/" 的字符串 = 抛，什么都没动。
- 画的包装：`format` 恒为 `"ora"`。
- 现有的测试和夹具里造 `RawBytes` 的地方补上格式名。
- 注意 `lib/undo` 的禁词照旧（注释里也不许出现那几个词）。

### 2. 垫底：三维的工件加两样（`lib/asset-workpiece/`）

**几何的说明**（第四刀留下的第 71 条 V8）。**存法**（统筹定的）：第五个组件，一份 JSON（内容，不是看法），名字 `STORES.geometryNotes = "geometry-notes"`；键是 GUID，值是一个「字符串 → 字符串」的对象，**就是几何文件头里那一份说明（safetensors 的 `__metadata__`），原样，不拆、不解**。键和这样东西某一列的全名（`<种类>.<列名>`）一样的那一条，就是那一列的备注；三维的工件不解释任何一条。没有说明 = 没有这个键（不存空对象）。

```ts
export interface AssetReader {
  /** 这样东西的几何的说明；没有 = undefined。冻住的。 */
  geometryNotes(guid: Guid): Readonly<Record<string, string>> | undefined;
}
export interface AssetWriter {
  /** 写一条说明；value 给 undefined = 拿掉这一条（拿掉最后一条 = 这样东西没有说明了）。 */
  setGeometryNote(pass: WritePass, guid: Guid, key: string, value: string | undefined): void;
}
// AssetWorkpiece.load 多一个：
//   geometryNotes(guid: Guid, notes: Readonly<Record<string, string>>): void;
export class AssetWorkpiece {
  /** 有一步开着。 */
  readonly busy: boolean;
}
```

- `setGeometryNote`：这样东西得在；它的类型得登记过而且能带几何（照 `addGeometry`）；`key` 是非空的字符串；`value` 是字符串或者 `undefined`。不满足 = 当场抛，什么都没动。可以在一张表都没有的时候写说明。
- `load.geometryNotes`：先 `load.asset`；`notes` 是非空的、值全是字符串的普通对象；类型的查法照 `load.geometry`（没登记的类型放行）。
- `remove` 连说明一起拿掉。`copy` 说明整份照抄。
- 说明变了算内容变了：换戳、问门。说明里的东西不进依赖图（就算长得像引用）。
- 「变了什么」照旧不翻译：这个组件的报告在 `Changes.reports` 里它自己的名字下。
- 列被删了，它的那条备注**不**跟着删（三维的工件不认识哪一条是备注）；留下的那一条就是一条普通的说明，原样带着。
- `busy`：读核心的「有没有一步开着」。只读。
- 禁词照旧（`save`、`folder` 这些在这个文件夹里连注释都不许出现）。

### 3. 文件库的接口（`lib/catsup-file/index.ts`）

只 import `lib/undo/index.ts`、`lib/asset-workpiece/index.ts`、`lib/binary-layout/index.ts` 和自己目录里的文件。

```ts
export const CONTRACT = 7;
/** 类型 = 放它的文件夹。main = 它自己那份 JSON 的文件名；geometry = 能不能带 geometry.safetensors；
 *  content = 带一个 blob 时文件名的前半（image.png 的 image），null = 不能带。八行，写在第 4 节。 */
export const TYPES: Readonly<Record<string, { readonly main: string; readonly geometry: boolean; readonly content: string | null }>>;

/** 包里的文件，按路径读。用它的人不假设全在内存里。 */
export interface FileSource {
  /** 全部路径（只是名字）。 */
  paths(): Iterable<string>;
  /** 整个文件。没有这个路径、读不出来 = rejected。 */
  read(path: string): Promise<Uint8Array>;
}
export function memoryFiles(files: ReadonlyMap<string, Uint8Array>): FileSource;
export function zipFiles(source: ByteSource, codec: ZipCodec): Promise<FileSource>;
/** 照路径的字典序一个一个写进去。 */
export function writeZip(files: ReadonlyMap<string, Uint8Array>, sink: ByteSink, codec: ZipCodec): Promise<void>;
export { type ByteSink, type ByteSource, type ZipCodec, blobSource, memorySink, memorySource } from "../binary-layout/index.ts";

export interface FileOptions extends Omit<AssetWorkpieceOptions, "types"> {
  /** 格式名 → 怎么从字节建回一个 blob。没登记的格式 = new RawBytes(bytes, format)。建出来的 blob 的 format 不等于这个格式名 = 抛。 */
  readonly blobs?: Readonly<Record<string, (bytes: Uint8Array) => WorkpieceBlob>>;
}

export interface Problem { readonly at: string; readonly reason: string }
export class OpenRefusedError extends Error { readonly problems: readonly Problem[] }

/** 进门检查的结果。读只读这一遍。 */
export interface Door {
  /** 不开的。 */
  readonly blocking: readonly Problem[];
  /** 丢掉就能开的。at 是包里的路径：一个文件夹（以 "/" 结尾）或者一个文件。 */
  readonly droppable: readonly Problem[];
  /** 打开。还有 blocking、或者 droppable 里有没写进 drop 的 = 抛 OpenRefusedError，什么都没打开。一个 Door 只能成功打开一次。 */
  open(drop?: readonly string[]): CatsupFile;
}
export function inspect(source: FileSource, opts: FileOptions): Promise<Door>;
/** 新建一份空的。conventions、writtenBy 都要给（文件库不替人定默认）。 */
export function create(opts: FileOptions, manifest: { readonly conventions: Json; readonly writtenBy: string }): CatsupFile;

/** 钉好的一份要写的。 */
export interface Snapshot {
  /** true = 整份：包里原来的全不要，只留 files() 这些。false = 只有和存档点不一样的。 */
  readonly full: boolean;
  /** 先从原来的包里删掉的：以 "/" 结尾的 = 这个文件夹下的全部；别的 = 这一个文件。照字典序，不重。full 时是空的。 */
  readonly remove: readonly string[];
  /** 再写进去的（路径 → 字节）。可以叫好几次，给同一份。有一个 blob 交不出字节 = rejected。 */
  files(): Promise<ReadonlyMap<string, Uint8Array>>;
}
/** 照 Snapshot 的意思在一张「路径 → 字节」的表上做一遍，交出新的一张（不改 base）。 */
export function applySnapshot(base: ReadonlyMap<string, Uint8Array>, snapshot: Snapshot): Promise<Map<string, Uint8Array>>;

export interface Difference {
  /** 包里的路径（东西的文件夹，或者打开时丢掉的那个路径）。 */
  readonly at: string;
  readonly guid: Guid | null;
  /** dropped = 打开时丢掉的、文件里还留着。 */
  readonly how: "added" | "changed" | "removed" | "dropped";
}

export class CatsupFile {
  readonly workpiece: AssetWorkpiece;
  /** manifest 里的 conventions，原样带着，冻住的。 */
  readonly conventions: Json;
  /** 文件里现在的 written_by。 */
  readonly writtenBy: string;
  /** 内存和文件不一样。 */
  readonly dirty: boolean;
  /** 不一样的那些，照 at 排。 */
  differences(): readonly Difference[];
  /** 钉了还没回话的那一份；没有 = null。 */
  readonly pending: Snapshot | null;
  freeze(opts?: { readonly full?: boolean; readonly writtenBy?: string }): Snapshot;
  /** 这一份写成了，从现在起它就是文件。 */
  confirm(snapshot: Snapshot): void;
  /** 这一份不算数（没写成，或者写到别处去了）。 */
  discard(snapshot: Snapshot): void;
  /** 不用了：退掉订阅。之后别的口都抛。 */
  close(): void;
}

/** 「号指着活着的行」那条规矩（名字 "geometry-index"）。文件库造工件时自己装上，排在递进来的规矩前面。 */
export const INDEX_RULE: Rule;
```

### 4. 包里的文件长什么样（契约号 7 的定义；这一刀不改）

- 类型的八行（`TYPES`）：`definitions`（`properties.json`，能带几何）、`materials`（`material.json`）、`textures`（`texture.json`，内容文件的前半 `image`）、`audio`（`audio.json`，前半 `audio`）、`texts`（`text.json`，前半 `text`）、`layers`（`layer.json`）、`imports`（`import.json`）、`origins`（`origin.json`）。没写的 = 不能带几何、不能带内容。
- `manifest.json`：`{"contract":7,"written_by":…,"conventions":…}`，写法是 `JSON.stringify` 的紧凑写法，键照这个先后。
- 一样东西一个文件夹 `workpiece/<类型>/<GUID>/`，里面：
  - `<main>`（那份 JSON）。文件里**没有** `_type`（类型就是文件夹）；`_etag`、`_timestamp` 不是 null 才写，写在最前面，照这个先后；别的键照内存里的先后。写法定死：两格缩进；一个值连着它前面的缩进、键、后面的逗号，放得进 160 个 UTF-16 码元就写成一行（对象 `{ "k": v }`、数组 `[a, b]`，空的是 `{}`、`[]`），放不下就一项一行；数用 JS 的最短写法；没有结尾换行。
  - `geometry.safetensors`：这样东西有至少一张表、或者有说明，才有。
  - `<content>.<格式名>`：这样东西有 blob 才有；格式名 = `blob.format`。
- **读（文件 → 内存）**
  - JSON → `{ _type: <文件夹的类型>, _etag: 文件里的或者 null, _timestamp: 文件里的或者 null, …别的键照文件里的先后 }`，交给 `load.asset`。
  - 几何：数组的名字 `<种类>.<列名>`；`<种类>.<列名>.has`（BOOL，一维，和那一列一样长）是那一列的「有没有」。种类 F64 / I32 / U8 / BOOL ↔ `f64 / i32 / u8 / bool`。一维 = 不写 `width`；二维 `[n, w]` = `width: w`（**w 是 1 也照写 `width: 1`**，这样写回去还是二维）。读进来每一行都活着。文件头里的说明原样交给 `load.geometryNotes`（空的不交）。
  - 内容文件：`<content>.<格式名>` → `opts.blobs[格式名]`，没登记 = `RawBytes`。**这一刀内容文件的字节在打开时全读进内存。**
- **写（内存 → 文件）**
  - 几何：只写活着的行、重新编号；只写内容的列（看法的列不写）；optional 的列带 `.has`；说明原样写进文件头。
  - **改号**（只认这一种声明）：和某一列同名的那条说明，解成 JSON 之后是一个对象、里面 `index_of` 是一个字符串 = 这一列的每个数是那种图元的行号，写的时候照那种图元的新编号改（optional 的只改「有」的行）。
  - 同一份内存写出来的字节永远一样。
- **看法这一刀不进文件**：`view` 那一份、看法的列，不写，也不读。

### 5. 进门检查（`inspect` → `Door`）

读只读一遍：每个文件至多读一次、解一次。读盘本身失败（`read` rejected）= `inspect` rejected，不算问题。

**blocking（不开）**

- 没有 `manifest.json`；不是 JSON；没有 `contract` 这个数；`contract` 不等于 7（比 7 新和比 7 老都不开，原因写清是哪一种）。
- `manifest.json` 里缺 `written_by`（字符串）或者 `conventions`（对象）；有这三个之外的键。
- 一个 GUID 有不止一个文件夹。
- 规矩报的问题里 `guid` 是 null 的（`at` 写 `"workpiece/"`）。

**droppable（丢掉就能开）**——`at` 是那个文件或者那个文件夹

- 路径不是 `manifest.json`，也不是 `workpiece/<类型>/<GUID>/<文件>` 的：那个文件。
- 类型不在 `TYPES` 里：那个文件。
- 文件夹里没有 `<main>`；`<main>` 不是 UTF-8、不是 JSON、不是对象；`_etag` 或 `_timestamp` 不是字符串；**里面有 `_type` 这个键**；GUID 不是小写的 8-4-4-4-12：那个文件夹。
- 几何读不懂（`geometry: <原因>`）：那个文件夹。读不懂 = safetensors 本身坏；名字没有 `<种类>.<列名>`、多于两段；种类不是那四种；`.has` 对不上；维数不是一或二；宽度超过那一种的上限；BOOL 是二维；同一种图元的列不一样长；种类的名字不合（空、含 "/"）；和某一列同名的那条说明不是 JSON；它的 `index_of` 不是字符串、或者说的那种图元这份几何里没有。
- 类型不能带几何却有 `geometry.safetensors`、不能带内容却有内容文件、有两个内容文件（第二个起）、别的不认识的文件：那个文件。
- 规矩报的问题里 `guid` 不是 null 的（`<规矩名>: <细节>`）：那样东西的文件夹。

**`open(drop)`**

- 还有 blocking = 抛。droppable 里有一条的 `at` 不在 `drop` 里 = 抛。`drop` 里多写了不存在的 = 抛。都带全部没解决的问题。
- 丢掉的不读进内存。丢完之后再从头查一遍规矩（`problems()`），还有问题 = 抛。
- 丢掉的那些路径记着：它们在文件里还在，所以算「和文件不一样」（`how: "dropped"`），打开之后 `dirty` 就是 true；下一次钉的时候进 `remove`，写成了才清。
- 存档点 = 文件里每样读进来的东西的戳（没写 = null）。

### 6. 改没改过、钉、回话

**改没改过**（只看内容；user 定过的：看法不算）

- 一样东西「和文件不一样」：存档点里没有它（`added`）；存档点里有、现在没有（`removed`）；都有但戳不一样（`changed`）。戳一样 = 一样（撤销回到存档点 = 干净，靠的是戳跟着撤销回来）。戳不重由来源保证，文件库不防。
- `dirty` = 有任何一样不一样，或者还有打开时丢掉的没清。
- **存法**（统筹定的；对规模敏感）：一张「存档点的戳」（GUID → 戳）；一份「现在和它不一样的东西」的名单。名单靠订阅 `workpiece.onChanges` 维护，只看每次变动里 `assets` 那个组件报的那几样；**读 `dirty` 不许扫全部东西**。
- 一步开着时 `dirty`、`differences()` 的值不保证；这一步落定或者取消之后是准的。

**钉**（`freeze`）

- 抛、什么都没钉的情况：有一步开着（`workpiece.busy`）；上一份还没回话（`pending` 不是 null）；有一样要写的东西写不出来——类型不在 `TYPES` 里；带着 blob 而类型不能带内容；和某一列同名的那条说明不是 JSON；`index_of` 说的那种图元它没有；**标着 `index_of` 的列里有一个号指着死行或者越界**（不写成 -1，抛，点名哪样东西、哪一列、哪一行）。
- 调的那一下把样子定下来：之后再怎么改，这一份不变。JSON 和几何当场定；blob 当场叫它的 `toBytes()`，等的只是编。
- 不给 `full`：要写的 = 每样 `added`、`changed` 的东西的整个文件夹（文件夹进 `remove`，里面现在该有的文件进 `files()`）；每样 `removed` 的文件夹、每个 `dropped` 的路径进 `remove`；`manifest.json` 每次都写。
- `full: true`：全部东西的全部文件加 `manifest.json`；`remove` 是空的。
- `writtenBy` 不给 = 照文件里现在的。
- 代价（指导意见）：不给 `full` 时只随和存档点不一样的那些东西的大小涨。

**回话**

- `confirm(s)`：`s` 得是 `pending`，不是 = 抛。存档点换成钉那一下的戳（钉的时候在的每样东西）；打开时丢掉的清空；`writtenBy` 换成这一份写的；`pending` 清掉。钉和回话之间又改过的东西，戳和这一份不一样，照旧算不一样。
- `discard(s)`：`s` 得是 `pending`。只清 `pending`，别的不动。
- 没回话 = 什么都不算存过。

### 7. 「号指着活着的行」这条规矩（`INDEX_RULE`）

每个标着 `index_of` 的列，每个活着的行（optional 的只看「有」的）里每个数，是那种图元里活着的一行。有问题 = `{ guid: 这样东西, detail }`。`changes` 是 null = 查全部带几何的东西；不是 null = 只查这一步几何或者说明动过的东西。代价（指导意见）：别在没动几何的步里扫数组。

### 8. 测试（只用公开的面；新的夹具 `test/catsup-file-kit.ts`，测试 `test/catsup-file*.test.ts`）

**新编的样本包**（user 1.406：「你要么就照着旧文件你编几个新文件」；这一刀靠它知道对）

- 样本在测试里照这一页的定义新编。**不读 `test/fixtures/workpiece-frozen/`，不读老格式的样本，不 import 老的 `lib/workpiece`，不拿老代码写出来的字节当标准。** 内容可以照着老样本的样子编（一个盒子；一张带洞的面；摆着两个东西的房子；带一张 PNG 贴图的材质；带一张 `ora` 的画的贴图），写法照我们的定义：哪一列是行号用 `index_of` 声明，不带转换工具留下的那些说明。
- 两种编法都要：手写字节（`manifest.json` 和每份 JSON 的全文写在测试里；几何用字节库的 `writeSafetensors` 照手写的数造）；经公开的面造（`create` → 手势加东西 → 钉）。测试里可以用 `lib/binary-layout/index.ts` 造和拆 safetensors、zip。

1. 手写的包（至少四个，上面那几样内容都要有）：`inspect` → 没有问题 → `open()` → `dirty` 是 false → 读的面上每样东西是手写的那个意思（类型、戳、property 的先后、每一列的种类宽度和数、说明、blob 的字节和格式名）→ `freeze({ full: true })` → `files()`：路径的集合和手写的一样，**每个文件和手写的逐字节一样**。JSON 的排版单独有一组手写的期望：正好 160 个码元和 161 个码元的一行、嵌套的对象和数组、空的对象和数组、数的最短写法、中文的键和值。`ora` 那一个用画的包装自己造一张空白的画交出来的字节，缺省（`RawBytes`）和拿画的包装当工厂（不摊开）各跑一遍。
2. 刚打开就 `freeze()`：`remove` 是空的，`files()` 只有 `manifest.json`。同一份内存钉两次（中间 `discard`）字节一样；写出去 → 读回来 → 再写，字节一样。

**定点**

3. 改一样东西的一个 property（经手势）→ `dirty`；`freeze()` 只有它的文件夹和 `manifest.json`；`applySnapshot(原来的, 这一份)` 和 `freeze({ full: true })` 的文件一模一样；写出来的 JSON 里 `_etag`、`_timestamp` 还在最前面，别的键先后不变。
4. 存档点：改 → 撤销 = 干净；改 → 钉 → 回话 = 干净 → 撤销 = 不干净 → 重做 = 干净。钉和回话之间又改 = 回话之后还不干净。
5. 只动看法（`setView`、看法的列）= 不脏；钉出来不带它们。
6. 加一样、删一样：`differences()`、`remove`、`files()` 各是什么；删了再撤销 = 干净。
7. 一次只许一份：`pending` 时再钉 = 抛；`discard` 之后能钉；`confirm` 一份不是 `pending` 的 = 抛。有一步开着时钉 = 抛。
8. 压实改号：带 `index_of` 的几何删几行 → 钉 → 再打开，和笨办法算的一样（行挤紧、号跟着改、optional 的「没有」不改）；有一个号指着死行 = 钉的时候抛；装着 `INDEX_RULE` 时同一件事在落定那一下就被拒。
9. 几何的说明：读进来是文件头里那一份；`setGeometryNote` 之后写出去再读回来一样；`copy` 带着；删列之后那条备注还在；二维宽度 1 的列来回不变。
10. 进门的一张表：第 5 节每一条造一个坏的包，查落在 blocking 还是 droppable、`at` 是什么。期望照这一页写；老的进门测试只当想情形的清单，不当标准。
11. 丢：`open(drop)` 之后丢掉的不在内存里、`dirty` 是 true、钉出来 `remove` 里有它们；`applySnapshot` 之后再 `inspect` 没有问题、打开是干净的。`drop` 少写一条 = 抛。
12. `create` → 加东西 → 钉 → 写成 zip（`writeZip`）→ `zipFiles` → 打开：和内存里一样。
13. blob 的格式名：没登记的格式原样进出；工厂建出来的格式名不对 = 抛；`Blobs` 拒没有格式名的。

**随机走**：接着第四刀的随机走（它的夹具可以用），二十个种子，每个三百步。手上一直留着一张「路径 → 字节」的表当文件：每隔几步钉一份不给 `full` 的、`applySnapshot`、回话；每次都对三样——这张表和同一刻 `freeze({ full: true })`（钉完 `discard`）的文件一模一样；把这张表重新打开，读的面上每样东西（JSON、每张表活着的行照先后、说明、blob 的字节和格式名）和内存里的一样；回话之后 `dirty` 是 false。中间夹着撤销、重做、取消。

**守卫和户口**

- `lib/catsup-file` 只 import 第 3 节说的那三个出口和自己目录里的文件。
- `lib/` 和 `src/` 里 import `lib/binary-layout` 的只有 `lib/catsup-file` 和老的 `lib/workpiece`。
- `lib/catsup-file` 里（连注释）不许出现：`parts`、`placement`、`transform`、`scene`、`paint`、`gesture`、`policy`、`部件`、`摆放`、`手势`、`按键`；不许出现 `.history`、`.writer`。
- `test/catsup-file*.ts` 里不许出现 `workpiece-frozen`、`fixtures/format`、`lib/workpiece/`（不读老样本、不 import 老的）。
- 新文件进户口；`lib/catsup-file` 进那条线的名单。

### 和老的那份实现不一样的（记给审的人看；对不对看这一页，不看老的）

- 打开是要等的，来源按路径读；检查和打开读同一遍。
- `manifest.json` 缺键、多键 = 不开（老的缺了悄悄补空的、多了悄悄丢）。
- 文件的 JSON 里有 `_type` = 这样东西坏了。下划线开头的别的键是普通 property，不拒。
- 几何的说明原样带着，不拆成「整块的」和「每列的」；「整块说明的键和列同名」不再是毛病。
- 二维宽度 1 的列写回去还是二维（老的会写成一维）。
- 号指着死行：钉的时候抛（老的写成 -1）。
- `parts` 是普通 property，原样写；嵌着的画就是一个 blob，文件库不分开对待。
- 存盘交出的是「和存档点不一样的」，不是每次整份。
- 规矩的问题没有「丢一个 / 说不清」那一栏：有 `guid` = 丢得掉，没有 = 不开。
- 改没改过不在工件上，在 `CatsupFile` 上。

### 这一刀不做、记着的

- 内容文件按需读（打开时不全读进内存）：要先定「存了新文件之后，旧文件上还没读的字节怎么办」。来源的口已经是按路径读的。
- 看法在文件里放哪（选区那一集；要改契约号）。
- 那 18 个冻住的包、老格式的样本、读它们的测试：这一刀不碰、不用（user 1.406）。包里转换工具留下的那些说明（`ref.…`、`range.…`）在我们的格式里就是普通的字符串：程序不认，也不记成以后要认的账。
- 工作台「本文件」那一家；接图库和网盘；真正写盘的人（照着旧的 zip 只抄没变的条目）。
- 老的 `lib/workpiece` 的读盘写盘和它的测试：第六刀一起删。

### 五小段的次序

1. 垫底两件（第 1、2 节）和它们的定点（第 9、13 条里不靠文件库的那部分）。
2. 排版：JSON 的写法、几何的读和写（第 4 节），先拿手写的单个文件对字节。
3. 进门：`FileSource`、`inspect`、`Door.open`、`create`、`INDEX_RULE`（第 5、7 节）；第 1、10、11 条。
4. 钉和回话：`CatsupFile`、`Snapshot`、`applySnapshot`、zip 的两个小函数（第 6 节）；第 2 到 8、12 条。
5. 随机走、守卫、户口、施工记录。

## 第五刀之二：撤销库的口子（上限 1 小时；到 90 分钟还没完，停下来报做到第几小段）

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-22 晚。user 1.438：「然后我compact，然后开始做5.2」；1.439：「开始做5.2 30min」。上限 user 1.440 改的：「加到1h」（小弟做完两段、过了十八分钟的时候；之前写的是 30 分钟、到 45 分钟停）。
> 写之前重读的：`lib/undo/` 的 core、json、arrays、blobs、gestures、check、index 全文；`lib/asset-workpiece/index.ts` 全文；总账第四节第 68 到 71、73、74 条；设计稿 `ai-docs/20261122-json-ports-and-asset-family-design.md`；交接 `ai-docs/20261122-handoff-before-knife-5-2.md`。
> 总则照这一页最上面的（两句话顶着就停下来报；测试只许用公开的面；每个提交之前跑 `npm run test:changed`；施工记录里有「和这一页不一样的地方」一栏；统筹的侦察不是全可信的）。
> 你是 11-22 中午新开的会话，前几刀的来历都在这一页上面和最后的施工记录里；要查某个口为什么长这样，看那一刀的定义。

**这一刀造什么**（全在 `lib/undo/` 里；别的库不改）

- JSON 组件长出三种动作（放、插、删）和带身份的地址；变动报告里带上「写过哪几处」。
- 第三格多一个实现：能按范围改的字节。
- 撤销库里欠着的账：估额度不再整份转字符串、撤销之后重新估；成批直接改的两处；命令的参数和几个每次都新造的数组；收尾的路上再出错；定义没写到的几处。
- 一条新规矩加守卫：`lib/undo/` 里不许把值转成 JSON 字符串、也不许从字符串解。

**靠什么知道对**：这一页的定义。不拿老代码的输出当标准。

**这一刀不动的**（写明，免得顺手改）

- 核心的 `content` 标记和 `gate`、列的 `view`、JSON 组件的 `view` 选项：**原样留着**。asset 那一层、画的包装、文件库现在都靠它，下一刀开头和它们一起改。
- `JsonStore.set`、`setIn`：留着、行为不变，下一刀第一小段删（asset 那一层那时换到新口子上）。文件头写一句。
- `lib/asset-workpiece`、`lib/catsup-file`、`src/paint-blob`、`lib/gesture-policy`：不改。它们的测试如果逐字比了变动报告的样子（现在多一个字段），只改测试里的那一处。
- 注释也要过守卫：`lib/undo/` 的文件里（连注释）不许出现守卫里的那些词（身份、戳、三维、画、小表、存盘这些世界的词；名单在守卫里）。说上面的人就说「上面的人」「调的人」。

### 1. JSON 组件的口子（`lib/undo/json.ts`）

**这个组件是什么**：一本大字典（名字 → 一份冻住的 JSON 值）。它不知道名字是什么、值里的字段是什么意思。下面的「字典」「清单」就是 JSON 的对象和数组。

**地址**

```ts
/** 目标的名字：字典里 = 键（字符串）；带身份的清单里 = 那一项的身份的值。 */
export type JsonId = string | number;
/** 地址里的一步：字典的键；或者清单里「by 这个字段等于 is」的那一项。没有「第几项」。 */
export type JsonStep = string | { readonly by: string; readonly is: JsonId };
export type JsonPath = readonly JsonStep[];
```

- 空的路 `[]` = 这个组件自己（那本大字典）。第一步只能是字符串（名字）。
- **带身份的清单**（对着某个字段 `by` 说）：每一项都是字典、都有 `by` 这个字段、它的值是字符串或有限的数、互不相同（按 `===`）。空清单对任何 `by` 都算。不满足 = 这一步走不通。
- 没有身份的清单没有地址能进去：只能经它上面那个键整份换。

**读**

```ts
/** 照地址找。走不通（键不在、不是字典、不是带身份的清单、没有那一项）= undefined，不抛。空的路 = 抛。 */
find(path: JsonPath): Json | undefined;
```

`get / has / keys` 照旧。

**三种动作**（一条指令 = 一种动作 + 一个容器 + 一串目标；批的是同一种指令）

```ts
put(pass: WritePass, at: JsonPath, ids: readonly JsonId[], values: readonly Json[],
    opts?: { readonly by?: string; readonly sub?: JsonPath }): void;
insert(pass: WritePass, at: JsonPath, items: readonly Json[],
    opts: { readonly by: string; readonly before?: JsonId }): void;
delete(pass: WritePass, at: JsonPath, ids: readonly JsonId[],
    opts?: { readonly by?: string; readonly sub?: JsonPath }): void;
```

共同的：

- `at` 指着**容器**。没给 `by` = 容器得是字典，`ids` 是键（都得是字符串）；给了 `by` = 容器得是对着 `by` 的带身份的清单，`ids` 是身份的值。`at = []`（那本大字典）只能当字典用。
- 每个目标是容器的一个**孩子**（那个键下的值，或者那一项）。`sub`（默认空）是从孩子往里再走的一条路；动作落在「孩子里 `sub` 指的那一处」，`sub` 空 = 孩子自己。
- **找是同时的，做是照先后的**：每个目标都照这条指令开始之前的样子找；找齐、查完了才动手，照 `ids` 的先后做。
- **一条指令先查后做**：通行证不对、门不让、有一个目标不合法 = 抛，这一条什么都没做（账也没记）。交进来的值可能已经被冻住了，这不算动。
- `ids` 是空的 = 查完容器就回，什么都不变。
- 交进来的值：查是不是 JSON、原地深冻住（和 `set` 一样）。这个库冻过的值再交进来不重新走一遍（见第 5 节「什么算 JSON 只写一处」）。
- 门照 `set`：这个组件是内容就问，是看法（`view`）就不问。
- `onPut` 照旧：一个名字的值真换了才叫，一个名字一条指令至多叫一次。

**放 `put`**（`ids.length` 得等于 `values.length`）

| 容器 | `sub` 空 | `sub` 不空 |
|---|---|---|
| 字典 | 键在 = 原位换；键不在 = 加在最后（照 `ids` 里第一次出现的先后） | 键得在；沿 `sub` 走到倒数第二步都得走得通；最后一步照下面 |
| 带身份的清单 | 那一项得在；新值得是字典、它的 `by` 字段得等于这个 id；原位换 | 那一项得在；其余同左上 |

- `sub` 的最后一步是键 = 在那个字典里设这个键（在就换、不在加在最后）；是 `{ by, is }` = 把那一项原位换掉（得在；新值的 `by` 字段得等于 `is`）。
- **同一个 id 出现几次 = 后面的盖前面的，不报错。**

**插 `insert`**

- 容器得是对着 `by` 的带身份的清单（`at = []` 不行）。
- 每一项得是字典、有 `by` 字段（字符串或有限的数）；新的身份之间不许重、也不许和清单里已有的重。**重了 = 抛。**
- `before` 给了 = 得是清单里已有的一项，新的几项照给的先后连着插在它前面；没给 = 加在最后。
- 没有 `sub`。

**删 `delete`**

- `sub` 空：字典 = 拿掉这些键；清单 = 拿掉这些项。每个都得在。
- `sub` 不空：每个孩子都得在，拿掉孩子里 `sub` 指的那一处（最后一步是键 = 拿掉那个键；是 `{ by, is }` = 拿掉那一项；都得在）。
- **同一个 id 出现两次 = 抛。**

**用起来的样子**（名字是随手编的，组件不认识它们）

```ts
// 加一份、改一个字段、拿掉一份
store.put(pass, [], [k], [{ name: "盒子", parts: [] }]);
store.put(pass, [k], ["name"], ["箱子"]);
store.delete(pass, [], [k]);
// 往清单里插两项；改五千项里每一项的同一处（一条指令）；删两项
store.insert(pass, [k, "parts"], [{ id: "a", at: [0, 0, 0] }, { id: "b", at: [1, 0, 0] }], { by: "id" });
store.put(pass, [k, "parts"], ids, positions, { by: "id", sub: ["at"] });
store.delete(pass, [k, "parts"], ["a", "b"], { by: "id" });
// 给一批名字各写同一个字段
store.put(pass, [], keys, stamps, { sub: ["stamp"] });
// 地址中间穿过清单里的一项
store.put(pass, [k, "parts", { by: "id", is: "a" }, "look"], ["hidden"], [true]);
```

**代价（指导意见，不写成量时间的测试；存法照这个来）**

- 里面照旧是冻住的值，改哪条路抄哪条路，别处共用。
- 一条指令对着 m 项的清单改 n 个目标：整条的活随 `m + n ×（sub 的深度）` 涨。**不许**每个目标把清单抄一遍，**不许**为找一项把清单从头扫一遍（一条指令里身份 → 位置只建一次），**不许**深抄、深比没动到的部分。
- 记号的账照旧按名字记（一个名字一段里第一次被写时记一行旧值，旧值是共用的那一份，不抄）：不随写的次数涨。

**变动报告多一样：写过哪几处**

```ts
export interface JsonTouched {
  /** 从这个名字的值的根起的一条路。 */
  readonly at: JsonPath;
  /** null = 写的就是 at 这一处（at 是空的 = 整份值）。
   *  不是 null = at 是容器，写的是它的这些孩子（去过重）里 sub 这一处；by = 清单的身份字段，字典 = null。 */
  readonly children: { readonly by: string | null; readonly ids: readonly JsonId[]; readonly sub: JsonPath } | null;
}
export interface JsonChange { readonly key: string; readonly before: Json | undefined; readonly after: Json | undefined;
  readonly touched: readonly JsonTouched[] }
```

- 给谁用：上面的人照它知道这一步、这一帧里哪几处被写过，不用拿两份值逐样比，也**不许靠「是不是同一个对象」**来猜。
- **可以多报，不许漏。** `changed` 里有哪些名字照旧只报真不一样的；`touched` 是这个名字下从（这一步开头 / 上一次发布）到现在被写过的地方。
- 怎么记：对着大字典的指令（`at = []`）：每个被写的名字记一条 `{ at: sub, children: null }`。往里的指令（`at = [名字, …]`）：那个名字记一条 `{ at: at 去掉第一步, children: { by, ids, sub } }`；插 = `ids` 是新插的身份、`sub` 空。`set / setIn` = `{ at: [], children: null }`。
- **同一处并成一条**：`at`、`by`、`sub` 逐步相等的并起来，`ids` 去重。所以这本账只随「写过多少处不同的地方、多少个不同的目标」涨，**不随写的次数涨**（预演一帧写一次同一批目标，账不长）。
- 回到记号：记号之后记的可以留着（多报）。撤销、重做：照落定时那一步记的那一份报（记录里带着）。
- 报出去的都是冻住的；`ids` 是这个库自己的一份，不是调的人交进来的那个数组。

### 2. 额度（`json.ts`、`core.ts`）

- **JSON 的记录估多大，不许转字符串**（第 73 条 W12）。估的是这条记录**独占**的部分：记录里的值和现在的值并排往下走，碰到同一个对象就不算、不往下走。字符串按长度算，数、布尔、空各算一个固定的数，每个字典和清单每项再加一个固定的数（定一组，写在文件头）。`touched` 里的 `ids` 也算。活随不共用的部分涨，不随整份值涨。
- **撤销、重做之后重新估**（第 69 条 T3）：对调完，核心对换回来的每份记录重新问一次 `bytes`，更新这一条占的额度，再照原来的规矩挤（刚对调的这一条是最后才轮到的）。组件的 `bytes` 对换回来的记录也得答得对（合同里本来就是这样写的）。

### 3. 能按范围改的字节（新文件 `lib/undo/ranged-bytes.ts`）

第三格（`WorkpieceBlob`）照旧是抽象的：交字节、说格式名、里面能改的守 `BlobInside`。`RawBytes`（整块、永远不变）不动。这里多一个实现：像一个文件，里面可能是任何东西，能读一段、写几段、改长度。

```ts
export class RangedBytes implements WorkpieceBlob {
  /** 抄进来：之后改交进来的那份不影响它。maxLength 默认 2147483647。 */
  constructor(bytes: Uint8Array, format: string, opts?: { readonly maxLength?: number });
  readonly format: string;
  readonly inside: BlobInside;                       // 不是 null
  readonly length: number;                           // 现在多长（getter）
  /** 读一段，交回抄出来的一份。越界 = 抛。 */
  read(offset: number, length: number): Uint8Array;
  /** 写一串段：第 i 段从 offsets[i] 起写 pieces[i]。 */
  write(pass: WritePass, offsets: ArrayLike<number>, pieces: readonly Uint8Array[]): void;
  /** 改长度：变长 = 后面补 0；变短 = 截掉。 */
  setLength(pass: WritePass, length: number): void;
  toBytes(): Promise<Uint8Array>; memoryBytes(): number; release(): void;
}
export interface RangedBytesChanges {
  readonly content: true;
  readonly lengthBefore: number; readonly lengthAfter: number;
  /** 两边都有的那一段里，哪些范围的字节不一样了：照偏移排、不重叠、挨着的并起来。 */
  readonly ranges: readonly { readonly offset: number; readonly length: number }[];
}
```

- `write`：`offsets` 和 `pieces` 一样长；每一段都得整个落在现在的长度以内（**越界 = 抛**，要变长先 `setLength`）；段之间重叠 = 后面的盖前面的；一条指令先查后做。写进去的是抄的，之后改 `pieces` 不影响它。没有「在中间插」。
- `setLength`：0 到 `maxLength` 之间的整数，不是 = 抛。同一步里截短再拉长，拉出来的那一段是 0，不是原来的字节（回到记号、取消、撤销才回得来）。
- 写都算内容（`host.beforeWrite(pass, true, …)`）。还没放进 `Blobs`、或者已经 `release` 了 = 写抛；`release` 之后读也抛。
- `toBytes()`：调的那一下把样子定下来，交回新的一份。
- `inside` 守 `BlobInside` 的全部（记号、回到记号、封、对调、估、还、变了什么）。`markRefusal` 永远是 null。`changes` 交 `RangedBytesChanges`：长度没变、也没有一个字节不一样 = null（写了又写回原值不算）；`ranges` 可以按块多报，不许漏。
- **存法（统筹定的）**：里面按定长的块存，块的大小是内部的一个常数，定 4096；改哪块抄哪块，别的块共用。一步的记录拿着被改过的块原来的那一份和原来的长度，所以**额度按「碰过的块数 × 块的大小」算，写一段的活只随这一段碰到的块涨，都不随整个文件的长度涨**。`toBytes()` 定样子那一下不抄整个文件（只拿住当时的块）。
- 出口：`index.ts` 加 `RangedBytes`、`RangedBytesChanges`。

### 4. 热循环里的几处（`arrays.ts`、`gestures.ts`、`core.ts`）

- **成批直接改不再另记一笔**（第 71 条 V1）：现在每 `touch` 一次另记「这次声明了哪些行」，留到落定查是不是有限的数，回到记号也不清，跟着帧数涨。改成：落定时照这一步旧值的账查（那里每一格只有一次）。结果：这一步里 `touch` 多少次，账都只随碰过的格涨。查的范围照旧（还活着的行、还在的列和表）。
- **视图的 `rows` 不再每读一次抄一份**（V2）：每次读交回同一个数组。调的人不许改它（文件头写明；表的账不靠这一份）。
- **命令的参数只抄一次**（第 70 条 U7 b）：进过门的那一份（手势交回的 `calls` 里的、历史里记的）再进门原样用，不再抄、不再走。
- **`Gesture.calls`**（U7 c）：交回冻住的数组；两次读之间没跑新命令、没回记号 = 同一个数组。落定时不再另抄。
- **`History.entries()`**（U7 d）：两次读之间历史没变 = 同一个冻住的数组。

### 5. 收尾的路上再出错，和定义没写到的几处（`core.ts`、`gestures.ts`、`arrays.ts`、`json.ts`）

**一条规矩**（第 68 条 S4、第 69 条 T2、第 70 条 U8 是同一类）：**库已经在处理一个错的时候，收尾的路上再出的错不许盖掉第一个错。** 抛出去的还是第一个错（或者照现在的样子包着它的那一个），后来的错挂在它的 `suppressed`（只读的数组，没有 = 空）上；收尾要做完（后面的组件照样轮到）；这一步、这个手势要落到「关了」。收尾本身没做成（组件回不去）= 它的状态不可信 = **整条历史作废**（照 `voidHistory` 的走法，叫 `onVoided` 的人）。三处：

| 哪里 | 现在 | 改成 |
|---|---|---|
| 落定失败的取消（`Step.commit`）：对调回去、回到开头、再封的路上又有组件抛 | 后一个错直接漏出去，这一步关没关没人管 | 别的组件照样收；这一步关了；历史作废；抛 `CommitError`（`cause` = 第一个错，`suppressed` = 后来的，多一个 `voided: boolean`） |
| 撤销重做对调失败、往回对调的路上又抛（`History`） | 记下的「要作废」丢了，漏出去的是后一个错 | 别的照样往回对调；历史作废；抛 `FlipError`（`voided = true`，`suppressed` = 后来的） |
| 越权的收尾（手势）：取消那一步时订阅的人抛了、重做回来又抛 | 盖掉越权的那个错 | 抛的还是 `CommandMisuseError`，那几个挂在它的 `suppressed` 上 |

**定义没写到的，补上**

- **重新打开时，撤掉原来那一条已经做完，订阅的人抛了**（U4）：那一下撤销做完了、不回头——手势照样开出来、命令照样重跑；都做完之后把那个 `ListenerError` 抛出去。这时手势是开着的（从 `gestures.open` 拿）。
- **重新打开时立记号被组件拒了**（U9）：取消（原来那一条重做回来），把拒的那个错原样抛出去，不说成「命令重跑时抛了」。
- **落定之前的门、落定时补写的口里面把这一步关了**（U12）：核心叫完它们查一下这一步还开着没有；关了 = 抛一个说清楚的错（哪个口干的），不接着封。
- **稠密数组账本的号**（第 68 条 S2）：号是只增的整数，记在 32 位的数组里。快用完的时候换一轮（现存的按行的号全部作废、从头数），行为不变。这一条的测试可以经一个下划线开头的内部口把号拨到快用完的地方（写明的例外，在测试旁边注一句）。
- **开发模式的检查**（S3）：`devChecks` 开着时，`loadTable` 放进来之后就有照片；从放进来那一刻起绕过表改数组都抓得到，不用等第一次发布。
- **测试读内部字段的那一处**（S5）：JSON 的账读 `_log` 的那条测试旁边注明是写明的例外。
- **「什么算 JSON」只写一处**（U11）：`checkFreeze` 和 `copyJson` 并成一个走法（原地冻 / 抄一份冻是它的两种用法）。这个库查过、冻过的值记下来（按对象认），再交进来不重新走。

### 6. 规矩：`lib/undo/` 里没有 JSON 字符串

user 1.430：「尽量在进出存储之外不要有json字符串」「存盘系统管serialize」。撤销库不进出存储，所以一处都不许有。

- `lib/undo/` 的每个文件里不许出现 `JSON.stringify`、`JSON.parse`。守卫只查这两个词（加在管 `lib/undo` 禁词的那条守卫旁边）。
- 报错要显示一个值时用一个小函数（新文件 `lib/undo/show.ts`，出口加 `show`）：`show(v: unknown): string`。只显示类型和开头一小段——字符串带引号、超过 40 个字截断加省略号；数、布尔、`null`、`undefined` 照写；清单 = `array(几项)`；字典 = `object(几个键)`；别的 = 它的类型名。**不往里走。** 现在报错里用 `JSON.stringify` 的几处（`json.ts`、`arrays.ts`、`blobs.ts`）换成它。
- **体检换成逐样比**（`check.ts`）：`look()` 交回的可以是任何值（照旧可以是字符串——现在的调法不用改）。两份一样不一样 = 逐样走：原始值按 `Object.is`；清单逐项；字典逐键（键的先后也算）；带类型的数组逐个数；别的东西按是不是同一个对象。不一样时报第一处在哪（一路的键和下标）和两边各是什么（用 `show`）。命令交回的值也这样比。`canon`、`firstDiff` 拿掉。

### 7. 测试（只用 `lib/undo/index.ts`；新文件 `test/undo-json-ports.test.ts`、`test/undo-ranged-bytes.test.ts`，别的加进现有的）

**JSON 的口子，定点**

1. 第 1 节那张表每一格各一条（字典 / 清单 × `sub` 空 / 不空 × 在 / 不在）；键不在时加在最后、照 `ids` 的先后；原位换不挪先后。
2. 放：同一个 id 两次 = 后面的赢；删、插：同一个 id 两次 = 抛，什么都没变。
3. 一条指令里第 k 个目标不合法 = 抛，前 k − 1 个也没做（值、`changes("step")`、记号的账都和没叫过一样）。
4. 找是同时的：一条删里目标的先后不影响结果；一条插的 `before` 照指令开始前的清单找。
5. 带身份的清单的每种不满足（有一项不是字典、缺字段、字段是布尔、两项身份一样）= 走不通（读 = undefined，写 = 抛）；空清单能插。
6. 地址中间穿过清单的一项；`find` 的每种走不通都是 undefined。
7. 键叫 `__proto__`、`constructor`、空串，都当普通的键。
8. 回到记号、取消、撤销、重做之后的值逐样对（用 `sameJson`）；`onPut` 每个名字每条指令至多一次、同一个对象换同一个对象不叫。
9. `touched`：三种动作各自记成什么样；同一处写两次并成一条、`ids` 去重；连写一百次同一批目标，账的长度不变；撤销、重做报的是落定时那一份；`set / setIn` 报整份。
10. 门：内容的组件每条指令问一次、不让 = 什么都没做；看法的组件不问。

**JSON 的口子，随机走**：接进现有的合同随机走（`test/undo-json-kit.ts`）——随机的放、插、删（含不合法的，期望抛且什么都没变），旁边一份普通的 JS 对象当模型照定义做同样的事，每一步之后逐样对；带记号、回到记号、取消、撤销、重做。

**额度**

11. 一份很大的值里改一小处，落定：这一条占的额度不随那份值的大小涨（把值放大十倍，额度差不多）。
12. 撤销之后额度重新估：加一个大的 blob 落定、撤销，历史占的字节涨了；额度很小时照规矩挤。

**能按范围改的字节**

13. 过 blob 的合同测试（接进 `test/undo-blobs-kit.ts` 的随机走：随机的写、改长度、记号、回到记号、取消、撤销、重做，旁边一份普通的 `Uint8Array` 当模型）。
14. 越界、段数对不上、长度不对 = 抛，什么都没变；重叠的段后面的盖前面的；截短再拉长是 0。
15. `toBytes()` 之后再写，先前交出去的那一份不变；构造时交进来的那份之后被改，它不变。
16. 一个 1 MiB 的写一个字节，落定：这一条占的额度是块的量级，不是 1 MiB。
17. `changes`：写了又写回原值 = null；`ranges` 盖得住每个真变了的字节。

**欠账**

18. 一步里 `touch` 一千次同样的行再落定：能落定；写进去的不是有限的数照旧落定失败。（账不涨这一样读代码看，不写测试。）
19. `view.rows` 两次读是同一个数组；`calls`、`entries()` 没变时是同一个数组。
20. 进过门的命令再跑，参数是同一个对象（没再抄）。
21. 第 5 节那张表三处各一条：造一个第二次也抛的假组件，查抛出去的是谁、`suppressed` 里有谁、这一步关了、历史作废了。
22. U4、U9、U12、S2、S3 各一条。
23. 守卫：`lib/undo/` 里没有那两个词；`show` 对大的值不往里走（交一个带 getter 的字典，getter 不被碰到）。
24. 体检：`look()` 交对象、带类型的数组、字符串都行；不一样时报的是第一处的路。

**做完跑一次 `npm test`，报几过几红。**

### 这一刀不做、记着的

- 核心不再知道算不算内容、问锁的口搬到 asset 那一层；`set / setIn` 删掉；asset 写的面换到新口子上、名字从「几何」改成「表」；类型表、契约号 8、文件名、说明解成原生的值——都是下一刀。
- asset 那一层的依赖图现在每次写把整份值走一遍：下一刀拿 `touched` 收窄。
- 稠密数组成批直接改只给小数的列（整数的列没有）：没人提要改，记着。
- 命令抛了之后把记号之后的命令全部重跑（U7 a）：照定义就是这样，不动。
- 有空就量一个数报上来（不写成测试、不卡这一刀）：一个名字下 5000 项的清单，一条 `put` 改每一项的同一处，连 `flush` 一帧多久。

### 五小段的次序（照这个先后做；到 90 分钟停在哪一段就报哪一段）

1. JSON 的口子和 `touched`（第 1 节），第 1 到 10 条和随机走。
2. 额度（第 2 节）和 JSON 字符串的规矩（第 6 节：`show`、体检、守卫）；「什么算 JSON 只写一处」（U11）；第 11、12、23、24 条。
3. 能按范围改的字节（第 3 节），第 13 到 17 条。
4. 热循环里的几处（第 4 节），第 18 到 20 条。
5. 收尾的路上再出错和定义没写到的几处（第 5 节其余），第 21、22 条；`index.ts` 的出口和文件头；`npm test`；施工记录。

## 第七刀：JSON 改成原地改，订阅的合同定下来（上限 75 分钟；到 110 分钟还没完，停下来报做到第几小段）

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-22 晚。user 1.444：「json要做成原地改」；1.446：「订阅变化：顺手做，不记账 好」；1.448：「然后发第七刀」。上限他没给，统筹按 75 分钟写，他改口照他的。
> 设计和为什么 = `ai-docs/20261122-json-in-place-subscription-and-knife-plan.md`（第三、四节是这一刀的依据；和这一页不一样的地方以这一页为准）。
> 写之前重读的：`lib/undo/` 的 json（第六刀之后的）、arrays、core、gestures、blobs、ranged-bytes；`lib/asset-workpiece/` 的 index、refs；`lib/catsup-file/` 的 file、options、door 里装东西的那一段。
> 总则照这一页最上面的。**刀的号重排过：这一刀是第七刀；这一页正文里的「第五刀之二」现在叫第六刀。**
> **11-22 22:4x：定义中途改过**（第 2 节「当场的订阅」、第 2½ 节、第 3 节、第 4 节壳的做法、第 7 节第 7 和 11 条、小段的次序）。上限跟着改：**到 23:59 还没完，停下来报做到第几小段。** 原来的 75 分钟不算了。

**这一刀造什么**

- JSON 组件里面从「冻住的值、改哪条路抄哪条路」改成**原地改、只记被改的地方的旧值**，和稠密数组一个做法。口子（照地址读、放、插、删）和意思不变。
- **订阅变化的合同**：当场的一种（给引用关系表），攒着的一种（给显示、渲染引擎、文件库）。变动报告里不再有「改之前的整份」「改之后的整份」。
- 开发模式的**只读的壳**：补上「不冻住之后，上层误改读出来的值」这一层。
- asset 那一层跟上：读写 JSON 的面换成三种动作；引用关系表接当场的订阅。
- 文件库一处：钉的时候一块内容的字节当场要。失败报告分栏统一。

**靠什么知道对**：这一页的定义。第六刀那批 JSON 的定点和随机走是公开的面上的测试，除了这一页点名要改的几处，应该原样通过。

**这一刀不动的**

- 核心的 `content` 标记、`gate`、列和 JSON 组件的 `view` 选项：原样留着（下一刀搬）。
- asset 那一层的名字（「几何」）、类型表的限制、专放看法的那一份 JSON：下一刀。
- 手势记的命令参数（`copyJson`）照旧是冻住的一份。它不是工件里的数据。
- 稠密数组、blob、能按范围改的字节：不动。

### 1. asset 那一层的读写面换到三种动作（`lib/asset-workpiece/index.ts`；这一段 JSON 组件里面不动）

先做这一段，是为了让后面每个提交整套都是绿的：这一段做完，JSON 组件原来的 `set / setIn` 就没有人用了。

```ts
// 读的面多一个：照地址读。path 从这样东西的 JSON 的根起；空的路 = 整份（同 doc(guid)）。走不通 = undefined。
find(guid: Guid, path: JsonPath): Json | undefined;

// 写的面：setProperty、setIn 拿掉，换成三种动作。at 从这样东西的 JSON 的根起（空的路 = 它最上面那个字典）。
put(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[], values: readonly Json[],
    opts?: { readonly by?: string; readonly sub?: JsonPath }): void;
insert(pass: WritePass, guid: Guid, at: JsonPath, items: readonly Json[],
    opts: { readonly by: string; readonly before?: JsonId }): void;
delete(pass: WritePass, guid: Guid, at: JsonPath, ids: readonly JsonId[],
    opts?: { readonly by?: string; readonly sub?: JsonPath }): void;
```

- 意思照 JSON 组件的同名口，只是地址前面由这一层补上这样东西的 GUID。这样东西不在 = 抛。
- **头三个保留的键**（`_type`、`_etag`、`_timestamp`）不许经这三个口写：`at` 是空的时候 `ids` 里有它们、或者 `at` 的第一步是它们 = 抛，什么都没动。
- 整样东西的加和删照旧是 `add / remove`，不经这三个口。
- `add / remove / copy / repoint / setGeometryNote / setView` 的签名不变，里面改成经 JSON 组件的 `put / delete` 写。
- **换戳**：落定时这一步要换戳的所有东西，一共两条指令（戳一条、时刻一条，各自对着大字典带 `sub`），不再是每样东西写两次。
- 这一段的最后：`JsonStore.set`、`setIn` 和它们里面用的那一套（`rebuild`）删掉；`lib/undo` 自己的测试里用它们的地方换成 `put / delete`。

### 2. JSON 组件里面改成原地改（`lib/undo/json.ts`）

**不变的**：`get / has / keys / find / load / put / insert / delete` 的签名；地址的两种步；带身份的清单的定义；找是同时的、做是照先后的；一条指令先查后做（有一个目标不合法 = 抛，什么都没动）；放重复就盖、删插重复就抛；清单里一项的身份字段不许经改键、删键改掉；门照旧（内容问、看法不问）。

**存法（统筹定的；这里是要点，细的照第 2½ 节，两处不一样以第 2½ 节为准）**

- 活的值是普通的字典和数组，**不冻住**。写直接改到位，不新造一路上的对象。
- **交进来的值一律抄一份**再放进去（`put` 的值、`insert` 的项、`load` 的值都是）。抄的时候顺手查是不是 JSON。交的人之后怎么改他那一份都不影响里面。
  - 这一条是承重的，不是优化：它保证**一份值是一棵树**，里面没有两处是同一个对象。把读出来的一块再 `put` 到别处，两处也各是各的。
  - `load` 也抄：文件库进门时会把同一份解出来的东西先后放进两份工件。
- **账三本，和稠密数组一样**：这一步开头以来的、上一次发布以来的、每两个记号之间的。每本记两样：
  - 每一处（哪个容器里的哪一格）**第一次**被动之前的旧值；同一本账里同一处再写不再记。
  - 增和删：哪张清单、哪几项、当时排在哪。
- 回到记号 = 把那之后的几本倒着放回去。落定 = 把各段并成一条记录；撤销、重做 = 照着记录对调，交回反过来的那一条。**记录里只有变动**，没有整份的旧值，也没有旧清单的指针数组。
- 被拿下来的旧值（被换掉的、被删掉的那一块）由账和记录拿着，撤销时**原样**放回去（同一个对象）。
- 字典里拿掉一个键再放回去（回到记号、撤销），**键的先后要和原来一样**。
- 额度：一条记录占多少 = 它拿着的那些旧值有多大（照第六刀定的那组数算），加上每行账一个固定的数。只随变动涨。
- 「身份 → 位置」的对照：每张清单一份，放不动它（位置没变），增删之后才重建。不许每条指令重建。

**「真没变」怎么算**

- 放：某一处账上的旧值和现在的值逐样一样 = 这一处没变。
- 增删：同一项在这一步里插进去又删掉 = 抵消。删掉一项又插回一模一样的一项 = 算变了。（放宽这一种，是为了不在账里带旧清单。）
- 一步里每一处都没变 = 封不出记录，不进历史。`changes("step")` 同理是 null。这两处照旧是严格的（上面那一种放宽除外）。

**读的规矩（文件头写明）**

- 读出来的是活的：之后有人写了，手里的跟着变。
- 被拿掉的那一块不许再用。
- 要留一份不变的，当场 `copyJson`。

**代价（指导意见，不写成量时间的测试）**

- 改 n 个目标：n 次赋值加至多 n 行账，和容器里一共多少项无关。不许抄清单、不许新造一路上的字典。
- 增、删一项：清单挪一次位。
- 字典删键再放回去：随那一个字典有多少键。

**变动报告（攒着的那一种）**

```ts
export interface JsonChange { readonly key: string; readonly touched: readonly JsonTouched[] }   // before / after 拿掉
```

- `changed` 里有哪些名字：照上面「真没变」算，只报真变了的。
- `touched` 的样子照第六刀（`at` + `children`）。可以多报，不许漏。报出去的每一层都冻住，是这个库自己造的，不是活的值。
- 名字是新来的还是走了的：订阅的人自己 `has(key)` 问。
- 撤销、重做照记录里带着的那一份报。

**当场的订阅**（`onPut` 拿掉，换成它。**11-22 22:4x 改过：上一版「整条指令做完才叫、交四条并排的数组」是错的，统筹的**）

```ts
// 构造的选项：
onWrite?: (name: string, node: Json | null, key: JsonId, before: Json | undefined, after: Json | undefined) => void
```

- **每一下原始的写做完，当场叫一次**（原始的写见第 2½ 节）：`name` 这个名字的值里，容器 `node` 的 `key` 这一格，从 `before` 变成 `after`（undefined = 没有）。
  - 容器是 null = 那本大字典，这时 `key` 就是 `name`，`before / after` 是整份值。
  - 容器是字典 = `key` 是键。容器是带身份的清单 = `key` 是那一项的身份，`before / after` 是那一项。
- 叫的那一刻，树正好是**这一下刚做完**的样子（一条指令可能才做到一半）。`before` 已经不在树上，`after` 在树上。
- 正着写、回到记号、撤销、重做、`load`、封的时候把真没变的名字倒回去：每一下都叫，没有例外。
- 听的人：不许写这个组件（抛）；只用交给它的这五样，不要在里面照地址读这个组件来算账（树是半截的）；不许留着、不许改 `before / after`。
- 它抛：这一下已经做完；这条指令（或者这一次倒着放）照样做完、照样叫完，最后抛第一个。
- 交给它的是真的对象，不是只读的壳。不为叫它造任何对象。
- **上一版错在哪**：值是活的了。倒着放的一批里，一块先被放回去，它里面的格子随后才一格格放回去；攒到整批做完再交，`after` 已经是后面改过的样子，照它数引用会数错（一步里「改一样东西里面的引用，再把它整份换掉」，回到记号或者撤销就错）。冻住的值没有这个问题，所以以前没露出来。

### 2½. 里面的结构（硬的只有三处，别的是参考；统筹 11-22 22:4x 写、22:3x 更正）

> user 1.450：「你可以帮小弟想一下」；1.451：「看一下是不是我们定义没写好，in place怎么弄确实太开放了」。
> **更正（统筹的错）**：这一节一度写成「照做」。写的时候没看你的工作目录——你那时已经照自己的结构写出来了（一行一个对象的账、照旧值摆回去逐样比、不多报、倒着放时先把攒着的叫掉）。**那份结构留着，不照这一节重写。**
> **硬的只有三处**：
> 1. **当场的订阅逐下叫**（第 2 节新写的那一段）。你已经发现「之后」会被后面的写改掉，用「先叫掉」补上了；逐下叫之后这个补法和那张「已经报过的之后」的集合都不用了，听的人也不用把同一个字典的几格并起来看。
> 2. **账和记录里不许带一个字典全部的键**（你现在的 `orders`）。它和第 75 条 X3（旧清单的骨架）是同一种东西：十万个键的字典删一个键，每一步多带十万个指针。只许带被删的那几个键、和它们各自原来排第几。两种做法你挑：照本节二每次删键记它当时的位置；或者留着你「每格只记第一次」的做法，把整份键的先后换成「被删的键 → 它在账开头时排第几」，排回去的时候把它们按原来的位置并回没动过的键里（没动过的键相互的先后本来就没变）。比的时候像清单那样临时倒推。
> 3. **本节八的五条不变量**（你的做法看上去都满足，写进文件头）。
> 你做到了不多报，「定义的补充」第 1、3、4 条就用不着：随机走的对账保持一模一样，不放宽。第 2 条你已经做了。
> 别的（一行一个对象、每个对象记它上面是谁、路上的节点进账）是代价上的事，第二次量了再说，现在不动。

**定义的补充（四条，和上一版一样）**

1. **字典里删掉一个键、又放回去 = 算变了**（哪怕值一样）：放回去的键排在最后，先后变了。回到记号、撤销照旧原样放回原来的位置。那本大字典（名字 → 值）不在这一条里：它不管先后，名字删了又放回一样的值 = 没变（和现在一样）。
2. **一步里某个名字判成「真没变」时，把这个名字在这一步里的写倒回去**（全都没变 = 全倒回去，再交 null）。理由：记录靠对象认容器。这一步要是把一块换成了逐样一样的另一份，树上就换了对象；不倒回去，历史里更早的记录指着的容器就不在树上了，以后撤销会写到空处。
3. **会多报的三种（都收下）**：删项又插回一样的；字典删键又放回；先改了一块的里面、又把这一块整个换成（或者删了又插回）和最开始一样的。**少报不许有。**
4. **随机走怎么对账**：实现报的「变了」必须包含逐样比出来的「变了」；实现多报的名字，只许是这一步（或者这两次发布之间）有过删项、删键、把一块整个换掉的名字；别的名字照旧要求一模一样。封不封得出记录同理。

**一、值**

- 活的值 = 普通的字典、数组、原始值，不冻。每个名字一棵树，树里没有两处是同一个对象。
- `takeIn(v, where)`：查是不是 JSON，交回一棵新的、不冻的树。**永远抄**，这个库冻过的也抄。`put` 的值、`insert` 的项、`load` 的值都过它，全部过完才开始写。
- 对外的 `copyJson` 照旧交冻住的一份（手势的参数用它）。`sameJson` 照旧。
- 往字典里写键：键是 `__proto__` 时用现在的 `def`（`Object.defineProperty`），别的直接赋值。（`__proto__` 直接赋值改的是原型；全都用 `def` 又太慢。）收成一个小函数，五种写和「放回第几位」都用它。

**二、五种原始的写**

改活的值的代码只有这五个函数。正着做、倒着做都走它们。每一个做五件事：改值；往日志记一行（给了日志才记）；往「发布以来」那一本记一行；叫当场的订阅；管身份对照（第七）。

| 种类 | 容器和那一格 | 日志的一行记什么 | 这一行反着做 |
|---|---|---|---|
| 换 `SET` | 字典里已有的键；清单里一个位置（整项换）；大字典里已有的名字 | 容器、键（清单 = 那一项的身份）、位置（只清单）、旧值 | `SET`，把旧值放回去 |
| 加 `ADD` | 字典里没有的键 + 位置；大字典里没有的名字 | 容器、键、位置 | `DEL`，位置照抄 |
| 删 `DEL` | 字典里已有的键 + 位置；大字典里已有的名字 | 容器、键、旧值、位置 | `ADD`，位置照抄 |
| 插 `INS` | 清单 | 清单、身份字段、`{ items, poss }` | `REM`，同一份 `{ items, poss }` |
| 拿 `REM` | 清单 | 清单、身份字段、`{ items, poss }` | `INS`，同一份 `{ items, poss }` |

- **字典里键的位置** = 它在 `Object.keys` 里排第几。-1 = 加在最后（普通地加）。
  - `ADD` 位置 ≥ 0：从那一位起的键连值拿下来，放这个键，再照原来的先后放回去。（数字样子的键 `"12"` 永远排在前面、按大小排；照这个做法结果仍然和原来一样，不用特别处理。）
  - 指令里的加：位置 -1。指令里的删：位置 = 扫一遍 `Object.keys` 得到的（随这个字典有多少键，许的）。倒着做的时候位置照行里的抄，**不再扫**。
  - 大字典不管先后，位置不用。
- **清单的 `{ items, poss }`**：`poss` = 这几项在「有它们的那个数组」里的下标，从小到大。所以 `INS` 和 `REM` 用的是同一份，互为反着做。一条指令一份，不是一项一份。
  - `INS`：数组先加长，从最后一个下标往前一趟——轮到 `poss` 里的下标放新项，不然放旧项；`poss` 用完就停。
  - `REM`：从 `poss[0]` 起往后一趟压紧，改 `length`。
  - 都不许一项一次 `splice`。
- 当场的订阅：`SET / ADD / DEL` 各叫一次；`INS / REM` 每一项叫一次（`key` = 那一项的身份）。

**三、日志**

- 并排的几条数组：种类、名字、容器、键、旧值（`INS / REM` 放那一份 `{ items, poss }`）、位置。不要一行一个对象。
- 「同一处再写不再记」只对 `SET`：`seen` 是 `Map<容器, 键 | Set<键>>`（一个容器只写过一格时直接放那个键，第二格才换成 `Set`）；容器是大字典时用一个 `Set<名字>`。
  - `SET`：这一格在 `seen` 里 = 不记；不在 = 记，放进 `seen`。
  - `ADD`：记，放进 `seen`（这一段里它后面的 `SET` 就不用记了）。
  - `DEL / INS / REM`：都记，不动 `seen`。
- **这一步的日志**一本：记号 = 它的长度；`mark()`、`rewindTo()` 清 `seen`。
- **发布以来的日志**按名字各一本（不要名字那一栏），规则一样；`changes("publish")` 问完全部清空。每一下原始的写都往里记，倒着做的那些写也算。`load` 不记。
- **对调时新开的那一本**不查 `seen`，每一下都记。

**四、三种动作：两趟，先查后做**

- 进门照旧：门和通行证、查形状、找容器（不用再留一路上的节点）。值先全部过 `takeIn`。
- **第一趟**：把每个目标走到「最后那个容器 + 键（清单 = 位置）」，放进并排的数组。所有检查都在这一趟：走不通、不是字典、不是带身份的清单、身份字段不许改、要删的不在、要删的重复、要插的身份重了、清单里整项换时新项的身份得和原来一样。有一个不合法 = 抛，这时什么都还没动。照的是这条指令开始之前的样子。
- **第二趟**照先后写：
  - 放：那一格在 = `SET`，不在 = `ADD`（位置 -1）。在不在是**写的那一刻**看的（同一个目标出现两次，第二次是 `SET`）。原始值换成 `===` 的同一个值 = 这一下不做（不记、不叫）。
  - 插：一下 `INS`。
  - 删字典的键：一趟 `Object.keys` 把各个键的位置找齐，**从位置大的删到位置小的**（每一下记的位置才是它被删那一刻的位置）；每个键一下 `DEL`。
  - 删清单的项：位置排好序，一下 `REM`。
  - 带 `sub` 的：每个目标各自走到底，各自一下。
- 写完记 `touched`（照旧，两本）。

**五、回到记号、封、对调、估、问**

- `mark()`：记下日志的长度；清 `seen`。
- `rewindTo(k)`：照旧先把这些名字「这一步写过哪几处」并进发布那一本的 `touched`；从日志末尾倒着到第 k 个记号的长度，每一行做它的反着做（不给日志）；截断；记号截到 k；清 `seen`。
- `seal()`：
  1. 日志是空的 = 交 null。
  2. 日志里出现过的每个名字，用「真没变」（第六）判。
  3. 真没变的名字：把日志里属于它的行从后往前各做一遍反着做（补充第 2 条。不同名字的行互不相干，可以挑着倒）。
  4. 记录 = 剩下的行（真变了的名字的，照原来的先后）+ 这些名字各自冻好的 `touched`。同一格靠后的 `SET` 可以丢；别的不许丢（「换成逐样一样的另一份」也不许丢，它换了对象）。
  5. 清日志、记号、`seen`、这一步的 `touched`。有真变了的名字 = 交 `{ rec, content }`；没有 = null。
- `swap(rec)`：开一本新的日志；记录的行从后往前各做一遍反着做，每一下记进新的那一本；每个名字的 `touched` 并进发布那一本；交回「新的那一本的行 + 同一份 `touched`」。撤销和重做是同一段代码，对调两次自然等于没动。
- `bytes(rec)`：64 + 每行一个固定的数 + 这一行**独占**的值的大小 + `touched`（照旧的算法）。独占的值 = `SET / DEL` 行的旧值、`REM` 行拿下来的那些项。`ADD` 行不占值，`INS` 行每项只算一个指针。值的大小用现在的 `ownBytes(v, undefined)`。
- `dispose`：不用做事。
- `changes("step")`：日志里出现过的名字，真变了的报出来，`touched` 照这一步的那本。不清账。
- `changes("publish")`：发布那一本里的名字，真变了的报出来，`touched` 照发布的那本；问完两样都清空。
- `load`：过 `takeIn`，放进大字典，叫当场的订阅（`before` = undefined）；不记日志，不记发布。

**六、「真没变」：一个函数，对着一个名字的一串行（照先后）**

- 每一格（容器 + 键）只认它第一次出现的那一行：
  - 字典、大字典的一格：第一行是 `ADD` = 原来不在；是 `SET` 或 `DEL` = 原来在，旧值 = 那一行的旧值。另记这一格后来有没有出现过 `DEL`。
  - 清单的增删：`INS` 的每一项——它的身份在「删了的」集合里 = **变了**；不然放进「插了的」集合。`REM` 的每一项——它的身份在「插了的」集合里 = 从里面拿掉（抵消）；不然放进「删了的」集合。
  - 清单的整项换：记下第一行（位置、旧项）。
- 判：
  - 原来不在的格：现在在 = 变了。
  - 原来在的格：现在不在 = 变了；容器是字典（不是大字典）而且出现过 `DEL` = 变了；不然旧值和现在的值 `sameJson` 不过 = 变了。
  - 清单：两个集合有一个不空 = 变了；都空，再看整项换的，旧项和 `清单[位置]` `sameJson` 不过 = 变了。
- 能当场判的当场判，判出变了就停（`SET` 的第一行当场比；拖动时第一行就停）。一趟里几个名字各判各的，已经判出变了的名字后面的行跳过。
- 它会多报（补充第 3 条的三种），不会少报。理由写在文件头：每一格只认第一行的旧值；全都没变 ⇒ 倒着放回去的每一下都没改内容 ⇒ 现在的样子和开始逐样一样。

**七、身份 → 位置的对照**

以前清单冻住，一改就是新对象；现在是同一个对象，对照会过期。错了就是悄悄写到别的项上。

- 缓存放在这个组件自己身上（`WeakMap<清单, Map<身份字段, 对照 | null>>`），不再只给冻住的数组缓存。
- `INS / REM`：丢掉这张清单的全部对照。
- 清单里的 `SET`（整项换）：这张清单缓存着的每一份，新旧两项那个字段的值 `===` 就留着，不然丢掉（缓存的是 null 的也丢）。
- 字典里的 `SET / ADD / DEL`：键名正好是某个缓存过的身份字段名（另记一个 `Set<字段名>`）= 这个组件的全部对照作废一次。热路上碰不到。
- 这三条在五种原始的写里面做，所以倒着做的时候自然也做了。

**八、不变量**（写在文件头；随机走靠它们）

1. 一棵树：一个名字的值里没有两处是同一个对象；不同名字之间也没有。
2. 倒着放回到原样：任何一段日志倒着放完，树上是那一段开始时的同一批对象、同样的内容和先后。
3. 每一下原始的写发生的那一刻，它的容器在树上。
4. 历史里的每一条记录，轮到它对调的时候，它指着的容器都在树上（靠：后进先出、第 2 条、补充第 2 条）。
5. 缓存着的身份对照和清单现在的样子一致。

**九、还要留意的**

1. `touched` 里的 `at` 冻住（第 75 条 X1，`A.slice(1)` 那一处）。
2. `touched` 的 `ids` 现在是每个目标一次 `Set.add`、两本各一次，热路上不少；先不管，第二次量了再看。
3. 随机走里让一张清单轮着用两个身份字段，专门打第七；加一种会打补充第 2 条的走法（一步里把一块换成逐样一样的另一份，这一步不进历史，然后撤销更早的一步）。

### 3. 引用关系表接当场的订阅（`lib/asset-workpiece/refs.ts`；11-22 22:4x 照新的订阅重写）

- 引用的定义不变：恰好只有一个键 `ref`、值是字符串的对象，任何深度；头三个保留的键不算。
- 「数」一块值 = 它自己是引用算一个；不然往里走；原始值直接过。
- 听 `onWrite(name = GUID, node, key, before, after)`，每一下：
  - 自己记一张「GUID → 它最上面那个字典（真的对象）」：`node === null` 时照 `after` 记或者删。用它认「容器是不是最上面那个字典」，不去问 JSON 组件（开着开发模式时那边交的是壳）。
  - `node === null`（整份加、删、换）：`before` 整份数出来减，`after` 整份数出来加；头三个保留的键不算。
  - `node` 是这样东西最上面那个字典：`key` 是保留的 = 不管；不然 `before` 减、`after` 加。
  - `node` 是清单：`before` 减、`after` 加。
  - `node` 是别的字典：
    - `key` 不是 `"ref"`、而且 `node` 现在没有 `ref` 这个键：`before` 减、`after` 加。绝大多数走这里，一步就过。
    - 不然：算这个字典写之前、写之后各是不是引用（写之前的样子 = 现在的样子把这一格换回 `before`）。两头都不是 = `before` 减、`after` 加。有一头是 = 写之前的整个字典数出来减，写之后的整个字典数出来加。
  - 因为是逐下叫，「写之前的样子」只差这一格，不用把几格并起来看。
- `rewriteRefs / rewriteDoc`：交回的东西反正会被抄进去，不用再冻。`repoint` 的意思不变；写的时候整份换还是只换变了的那几个属性你定，活随被改指的那几样东西的大小涨。
- 文件头那句「靠同一个对象就跳过」拿掉。

### 4. 开发模式：只读的壳（`lib/undo/json.ts` 的 `devChecks` 选项；asset 那一层的 `devChecks` 递给它）

不冻住之后，上层误改读出来的值不会报错。开发模式把这一层补回来。

- `devChecks` 开着时，`get / find` 交出去的是**只读的壳**（它里面再往下读到的也是）：
  - 改它（设、删、定义属性，数组的 `push / sort` 这些）= **当场抛**，说清是哪个组件、是读出来的值不许改。
  - **读被拿掉的那一块**（那一块现在不在这个组件里了）= 当场抛。撤销把它放回去之后又能读。
  - 同一个对象两次读出来的壳是同一个（`find(p) === find(p)`）；`Array.isArray`、`Object.keys`、`sameJson`、`copyJson`、再 `put` 进去，都照常。
- `devChecks` 关着：交出去的就是真的对象，不包。
- 当场的订阅拿到的永远是真的对象。
- `test/asset-workpiece-kit.ts`、`test/catsup-file-kit.ts`、`test/undo-json-kit.ts` 默认把它开着。测试里要留一份旧的来比，先 `copyJson`。

**壳怎么做（定义，照做；11-22 22:4x 加）**

- `shellOf(真的对象, 它上面那个真的对象 | null)`：一个对象一个壳（`WeakMap`），顺手记下「它上面是谁」（另一个 `WeakMap`）。一棵树里一个对象上面是谁不会变（拿下来再放回去，还是放回原处）。
- 壳是 `Proxy`。读属性读到对象 = 交那个对象的壳（它上面 = 自己）。`set / deleteProperty / defineProperty / setPrototypeOf / preventExtensions` = 抛。数组会改自己的方法（`push`、`sort`、`splice`……）不用单独拦，它们走的就是这几个口。
- 每个口先查「还在不在」：从自己往上走，路上有一个在「拿下来的」集合里 = 抛。这个集合由五种原始的写维护：离开树的对象放进去，回到树上的拿出来（`SET / DEL` 的旧值、`REM` 的项离开；`SET / ADD` 的新值、`INS` 的项进来）。只在 `devChecks` 开着时维护。
- `get(name)` = `shellOf(根, null)`。`find(path)` 照旧在真的对象上走，走一步包一步，交最后那个的壳；原始值直接交。
- 组件里面一律用真的对象，壳只在 `get / find` 的出口包。交进来的值可能是壳（把读出来的再 `put`）：`takeIn` 经壳读、抄出真的一份，不用特别处理。

### 5. 文件库和小的两处

- **钉的时候一块内容的字节当场要**（第 73 条 W4；`lib/catsup-file/file.ts` 的 `freeze`）：`toBytes()` 在 `freeze()` 里当场叫，不再晚一拍。交不出字节照旧在 `files()` 那里报。
- 文件库别的不用改：JSON 和表它本来就是钉的那一下当场排版。它的测试里用 `setProperty / setIn` 的地方换写法。
- **失败报告分栏统一**（第 75 条 X4；user 同意）：整条历史作废时，订阅作废的人抛的错，两条路都放进 `listenerErrors`；`suppressed` 只放组件收尾时抛的。动的是 `CommitError` 那一条路。

### 5½. 字典删键只扫一遍（`lib/undo/json.ts`；统筹 11-22 22:4x 加，user 1.452）

现在删一个键要扫一遍这个字典全部的键（找它排第几），而且每删一个都扫：一条指令删很多键、撤销一步里加了很多键的、重做一步里删了很多键的，都是「键的个数 × 这个字典有多少键」。十万个键的字典里一次删几千个键会到秒级。

改成：**找位置的扫只在一处——指令里删的时候，一条指令一个字典扫一遍。倒着做的时候一律不扫。**

- **加的那一行带位置**：加在最后 = 记「最后」；放回第几位 = 记那一位。
- **把加倒回去**（= 删）：不扫。反过来的那一行（删）的位置照加的那一行抄。「最后」照抄成「最后」——放回去的时候就是普通地加。
- **把删倒回去**（= 放回第几位）：照旧。反过来的那一行（加）带上那一位。
- **一条指令删同一个字典的好几个键**：`Object.keys` 只取一次，把各个键的位置找齐，从位置大的删到位置小的（每一下记的位置才是它被删那一刻的位置）。带 `sub` 的各自在各自的字典里扫，照旧。
- 「真没变」里临时倒推键的先后那一段跟着认「最后」。
- 为什么照抄是对的：倒着做的那一刻，树正好是那一下刚做完的样子（不变量第 2 条），所以那个键还在它被放进去的那一位。数字样子的键不受影响：它们放到哪一位都由引擎排，照同一个位置再做一遍结果一样。
- 测试：现有的随机走应该原样通过。定点加一条：一步里往一个字典加三个键、落定、撤销、重做、再撤销，每次键的先后都对；一条指令删中间隔开的三个键、撤销，先后和原来一样。
- **量**（写进施工记录，不是测试）：量的脚本加一种——一个十万个键的字典，一条指令删其中一千个键，落定、撤销、重做各多久。改之前、改之后各量一次。

**5½ 的后半：倒着放的时候，键的先后攒到最后排一次**（统筹 11-22 23:0x 加。小弟量出来：十万个键的字典、一条指令删一千个键，改完前半之后指令 16 毫秒、重做 42 毫秒，**撤销还是 34 秒**——「把删倒回去 = 放回第几位」每个键都把那一位以后的键挪一遍。上面那句「照旧」是统筹漏的。）

- **一次倒着放（回到记号、落定时把没变的名字倒回去、撤销、重做）里，字典的键先不排**：
  - 把删倒回去：这个键直接加在最后（普通地加），值照旧放回去、账照旧记、订阅照旧当场叫。
  - 同时在旁边给这个字典记一份「键应该是什么先后」的清单（只是一串键名）：这一次倒着放里第一次碰到它时取一次 `Object.keys`，之后每一行只动这份清单——放回第几位 = 在清单的那一位插进去；把加倒回去 = 从清单里拿掉（位置照行里带的，「最后」= 清单的最后一个）。
  - **整次倒着放做完**（听的人抛了也要做），每个记了清单的字典排一次：和现在的 `Object.keys` 从头比，找到第一处不一样的位置，从那一位起的键连值拿下来、照清单的先后放回去。没有不一样 = 不动。
- 为什么可以攒：前半做完之后，倒着放的路上没有一处再去看字典里键的真实先后（位置都是照行里带的抄）。所以中间先后不对没有人看得到；做完的那一刻是对的。
- **为什么不是「同一个字典连着的几行并成一下」**（你提的）：并成一下之后，订阅是在这几个键都放回去之后才叫的，听的人看到的容器比「这一下刚做完」多了几个键。引用关系表判断「这个字典是不是引用」看的正是它有哪几个键，会数错（一个字典先后放回 `ref` 和另一个键的时候）。攒先后、不攒内容，每一下叫的时候「有哪些键、值是什么」都是准的。
- **当场的订阅的合同补一句**（第 2 节那一段跟着算）：倒着放的时候，叫的那一刻字典里有哪些键、值是什么是准的；**键的先后要到这一次倒着放做完才排回去**，听的人不许靠它。
- 正着的指令不受影响：加 = 加在最后，删 = 删，本来就不用排。
- 测试：随机走原样通过（它在每次倒着放之后比键的先后）。定点加一条：一步里删一个字典中间隔开的三个键、再加一个新键、再删一个原来的键；落定、撤销、重做、再撤销，每次键的先后都对；一步里先立记号再做同样的事、回到记号，先后对。订阅那一条加一句：撤销放回一个 `ref` 键和另一个键的字典，引用数和从头数的对得上。
- 量：同一个场景（十万个键、删一千个）再量一次撤销，数写进施工记录。

### 6. 量两次（不写成测试，数写进施工记录）

脚本放 `scripts/` 下，不进 `npm test`。场景：一份三维的工件里一样东西，它有一个五千项的带身份的清单，每项里有一个三个数的位置。一个走命令的手势，每帧 `preview` 一条命令再 `flush`，跑六十帧取平均。两种：每帧改全部五千项的位置；每帧只改其中一项。

- 第 1 小段做完量一次（这时还是冻住的存法）。
- 第 5 小段再量一次。

### 7. 测试（只用公开的面）

**第六刀的 JSON 测试**（`test/undo-json-ports.test.ts`、`test/undo-json-kit.ts` 的随机走、`test/undo.test.ts` 里 JSON 的合同测试）：原样通过，只改这几处——

- 断言 `before / after` 的：拿掉，或者换成照地址读现在的值。
- 断言「交进来的值被冻住」的：换成「交进来之后再改它，里面不变」。
- `onPut` 的：换成 `onWrite`。
- `set / setIn` 的：换成 `put / delete`。

**新加的定点**

1. 一份值是一棵树：同一个对象 `put` 到两处，改一处另一处不变；把 `find` 读出来的一块 `put` 到别处，两处互不影响；`load` 之后改交进去的那份，里面不变。
2. 读出来的是活的：读出来一块，再 `put` 改它里面一格，手里那一块跟着变。
3. 撤销原样放回：删掉一项、落定、撤销，放回来的和删之前逐样一样，键的先后也一样；字典删一个中间的键、撤销，键的先后和原来一样（用 `sameJson`，它算先后）。
4. 记录只有变动：一万项的清单里改一项，落定——这一条占的额度和清单长度无关（清单放大十倍，额度差不多）；删一项同理。
5. 账不随写的次数涨：一步里对同一批目标写一百次，落定，额度和写一次一样；预演一百帧（每帧回到记号再写）之后落定同理。
6. 「真没变」：放回原值不进历史；插进去又删掉同一项不进历史；删掉又插回一样的一项进历史（写明是放宽的那一种）。
7. 当场的订阅：每一下原始的写叫一次，交的五样对得上（三种动作各一个例子；一条指令写 n 个目标 = 叫 n 次）；叫的那一刻读到的是这一下刚做完的样子（测试里照地址读一下来验）；回到记号、撤销、重做每放回一格叫一次，`before / after` 对得上；同一处在一段里写第二次也照样叫；原始值换成同一个值不叫；听的人里写这个组件 = 抛；听的人抛 = 这条指令照样做完，最后抛第一个。
8. **只靠订阅维护影子**（这一刀的主验收之一）：接进 JSON 的随机走——一个订阅攒着的那一种的人，手里一份影子，每次发布只照 `changed` 和 `touched` 去 `has / find` 读回来更新影子，然后影子和真的逐样对。带记号、回到记号、取消、撤销、重做。
9. 开发模式的壳：改读出来的值的每种写法都当场抛；读被拿掉的那一块抛、撤销之后又能读；两次读出来是同一个壳；关着时不包。

**asset 那一层**

10. 三种动作经 `writer` 走通；头三个保留的键三种写法都拒；`find` 空的路 = 整份。
11. 引用关系表：往下数、往上数的结果，在随机走里每一步都和「从头数一遍」对得上（随机走里加上会碰引用的写法）。定点：往一个引用里加一个键、删到只剩 `ref`、只改 `ref` 的值、把一个引用整个换掉、引用在没有身份的清单里（整份换那张清单）。一步里「改一样东西里面的引用，再把这样东西整份换掉」，回到记号、撤销、重做之后都和从头数的对得上（上一版的订阅在这里会数错）。
12. `copy`：抄出来的那一份和原来的互不影响（改一份另一份不变）。`repoint` 照旧的定点通过。
13. 换戳：一步里改了三样东西，落定之后三样的戳是同一对新的；只动了一样的不动另两样。

**文件库和小的**

14. 钉了之后再改那一块内容（用能按范围改的字节），`files()` 交出来的是钉的那一下的字节。
15. 分栏：落定失败、收尾回不去、订阅作废的人又抛——那个错在 `listenerErrors` 里，不在 `suppressed` 里。

**做完跑一次 `npm test`，报几过几红。**

### 这一刀不做、记着的

- 撤销那一层不再知道算不算内容；问锁的口搬走；asset 那一层的名字和类型表；专放看法的那一份 JSON：第八刀。
- 显示和走法接订阅：第九刀。
- 文件库里把值转成字符串再解回来当抄的那一处、文件库和 asset 那一层的 JSON 字符串守卫、进门只装一遍：第十刀（和第八刀）。
- 破坏性的动作之前引用关系从头数一遍：做孤儿管理的那一刀。
- 重新打开时立记号被拒、收尾的错丢了（第 75 条 X5）：记着。

### 五小段的次序（每段一个提交，提交之前跑 `npm run test:changed`，每个提交整套都是绿的）

1. asset 那一层的读写面换到三种动作，`set / setIn` 删掉（第 1 节）；第 10、13 条。**做完量第一次。**
2. 分成三个提交（11-22 改；原来是一个）：
   - 2a. **你现在这一版**（原地改；订阅还是攒着的那种、带「先叫掉」的补法；引用关系表照它接）做绿就提交。第六刀的测试照上面改；第 1 到 8 条里和订阅无关的。
   - 2b. 当场的订阅改成逐下叫；引用关系表照第 3 节；第 7、11、12 条。
   - 2c. 账和记录里不带字典全部的键（第 2½ 节开头第 2 处）；第 4 条加一句：一万个键的字典里删一个键，这一条占的额度和键数无关。
3. 开发模式的壳（第 4 节）；第 9 条；三个夹具默认开着。
4. 文件库和分栏（第 5 节）；第 14、15 条。
   - 4½. **字典删键只扫一遍**（第 5½ 节；user 1.452：「找一个合适的时候加到这一刀里面改」）。排在第二次量之前；放在第 4 小段前面还是后面你定。
5. 量第二次；`npm test`；施工记录（开工和做完的时刻、每段的提交、两次量的数、和这一页不一样的地方）。

## 第七刀的补：整批改的性能（先剖析，再照数削；上限 40 分钟，到 60 分钟还没完，停下来报）

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-22 晚 23:1x。第七刀做完之后量出来：拖五千项每帧 13.5 毫秒，比冻住时（10.6–11.1）还慢一点（总账第四节第 77 条 Y1）。统筹问 user 要不要接着追一轮，user 1.454：「好」——统筹读成同意。上限他没给，40 分钟是统筹写的，他改口照他的。
> 不叫「七之二」：它是第七刀没做到的那一半，不另占一个刀号。

**分两步。第一步做完停下来把表发给统筹，不要接着做第二步。**

### 第一步：剖析（只量，不改 `lib/`；上限 15 分钟）

场景就是量的脚本里「每帧改全部」那一种（五千项、六十帧）。要一张表：**一帧 13.5 毫秒里，每一步各占多少毫秒、百分之几**。怎么量你定（`--cpu-prof`、逐样关掉量差、在脚本里垫着量，都行），但每一行要是量出来的，不是估的；量不准的写明量不准。

至少分到这些行：

1. 命令自己造五千个值和五千个身份（这不归我们，当底数）。
2. 手势那一层（`preview`、`flush` 自己的开销，进门抄参数、叫命令之外的）。
3. 回到记号那一半、重写那一半，各多少。
4. 重写那一半里面：抄进来（查 JSON + 抄）；找目标；改值本身；两本账（查是不是第一次 + 造行）；登记「它上面是谁」；身份对照要不要丢的那一下；叫订阅（连引用关系表里面的活）；路上的节点进账；「写过哪几处」。
5. 回到记号那一半里面：同上能分的，加「造反过来的那一行」。
6. 发布（你量过 0.74 毫秒，照旧拆成倒推旧值和冻 `touched` 两样）。
7. 垃圾回收（看得出的话）。

另外量三个参照，放在表下面：

- **下限**：同样五千项，直接对普通对象 `item.at = [x, y, z]` 赋值，一帧多久。
- **稠密数组**：同样的场景换成 `Arrays`——一张五千行、一列三个数的表，一个走命令的手势每帧改全部五千行，一帧多久。user 要的是 JSON 和它一个做法，所以拿它当尺子。
- **不挂引用关系表**：直接用 `JsonStore`（不经 asset 那一层）跑同样的每帧改全部，一帧多久。

做完把表发给统筹（消息里贴表，同时写进施工记录），**停**。

### 第二步：照数削第一批（统筹 11-22 23:3x 写；上限 25 分钟；做完量、报、停）

依据 = 第一步的表（4b47cb62）。只削表上占得大、而且削法**不改任何对外的意思**的五处，外加两处小的。每一处一个提交也行，并成两三个也行；每个提交整套都是绿的。

1. **「每个对象住在哪」那张弱表（`PARENT`）整个拿掉**（表上 3.23 + 0.37 毫秒，最大的一行）。它唯一的读者是「字典的一格被写时，要不要丢掉某张清单的身份对照」。改成不靠它：
   - 另记一个 `Set<字段名>`：给哪张清单按哪个字段建过对照，那个字段名就放进去（只进不出）。
   - 字典的一格真的被写了（换、加、删；正着、倒着都算），而且键名在这个集合里：**全部**对照作废一次（那张对照的弱表换成新的）。键名不在集合里：什么都不做。
   - 清单的插、删、整项换照旧（那几处本来就知道是哪张清单）。
   - 对照和这个集合放在模块一级还是组件自己身上你定；模块一级 = 几个组件一起作废，照样只是多丢。
   - 开发模式的壳用的是它自己那张「上面是谁」，不受影响。
   - 取舍写在文件头不变量第 5 条旁边：这样会多丢（写了一个不是清单项的字典里正好叫 `id` 的键），多丢只是下一次按身份找时重建一遍；**不会少丢**。
2. **引用关系表每被叫一次不造任何对象**（表上 1.38 + 1.35）。现在每次 `new Map()` 收一遍、再倒进两张表；改成数到一个引用就直接记进那两张表。`before`、`after` 都不是对象的，进门就走（`node === null` 时记「最上面那个字典」那一下除外）。
3. **抄进来不为每个值造东西**（表上 0.98）：查环用的集合、记路的数组不每个值新建一份；报错用的那句话（`values[i]`）只在真要抛的时候才拼。
4. **回到记号时不造反过来的那一行**（表上 0.24）：只有对调（撤销、重做）要它。
5. **路上的节点只记账里的行认不出来的**（表上 0.43 + 0.31）：一行账自己就写着是哪个容器，「照旧值倒推」那一段把有行的容器当成写过的就行。路上的节点只记两样：从根到指令的容器这一段（一条指令一次）；`sub` 中间经过、最后没落在它身上的那几层。常见的「清单的每一项里换一格」就一个都不用按目标记。
6. （第 77 条 Y2）**倒着放时，一个字典只从第一次碰到「放回第几位」（位置不是「最后」）起才开始记键的先后**。在那之前只有「拿掉」和「加在最后」，先后不会乱，不用取全部的键。
7. （第 77 条 Y4）`copyJson` 从 `lib/undo/index.ts` 交出去。

**不动的**：两本账怎么查第一次、一行账一个对象、找目标造的小对象、「写过哪几处」、发布时的倒推。这些在表上加起来还有三毫秒上下，留到看了这一批的数再说。第 77 条 Y3（听的人在倒着放的路上抛）这一批不动，统筹另记。

**测试**：现有的全部原样通过（这一批不改任何对外的意思）。随机走里「一张清单轮着用两个身份字段」那一种守第 1 处，照旧要过；再加一步会打第 1 处的：按一个身份字段找过之后，经另一条路把某一项的那个字段改掉，再按它找。第 6 处：一步里往一个字典加一个键，落定、撤销、重做，键的先后都对（已经有就不用加）。

**量**（写进施工记录，表贴给统筹）：

- 同一个脚本，「每帧改全部」「每帧改一项」各一遍。
- 剖析的那张表再出一遍（同样的行），和第一步的并排。
- 十万个键的字典那一种再量一遍；加一种：往十万个键的字典里加一个键，落定、撤销、重做各多久。
- 参照里「直接用 `JsonStore`」「稠密数组」各再量一遍。

做完停。

## 第八刀：asset 那一层——看法归锁、名字和类型表；通知这条缝的错往哪儿交（上限 60 分钟，user 给的：1.458 说 30、1.459 改成 60；到 90 分钟还没完，停下来报做到第几小段）

> 统筹 11-23 凌晨写（Claude Fable 5.2）。写之前重读了 `lib/undo/core.ts`、`lib/asset-workpiece/index.ts`、`refs.ts` 全文，`json.ts` 的文件头、通知那几处、三种动作进门的那几行，`blobs.ts`、`arrays.ts` 的合同，`lib/catsup-file/` 的 `types.ts`、`options.ts`、`rule.ts`、`file.ts`；`painting.ts`、`gestures.ts`、测试只搜了词，没逐行读。**统筹的侦察不是全可信的：和代码对不上以代码为准，写进「和这一页不一样的地方」。**
> user 定的（总账 1.433 到 1.438、1.458）：看法是修改锁的逻辑，撤销那一层不该知道它；看法照样进历史、进文件，抄的时候照带；不一样的只有两处——锁着时让不让改、算不算改过（只动看法不换戳）；质量检查第一处（收通知的人出的错往哪儿交）这一刀顺手做。**标【统筹】的是统筹定的默认，user 没逐条点头。**
> 规矩照旧：两句话顶着（定义自相矛盾、照做会弄坏别的）就停下来报，不自己挑一边；测试只用公开的面（三个库各自的 `index.ts`）；每个提交之前 `npm run test:changed`，每个提交整套是绿的；做完跑一次 `npm test`；施工记录里有「和这一页不一样的地方」一栏。

**做完是什么样**

- `lib/undo/` 里没有 `content`、`gate` 这两个词，没有叫 `view` 的字段，没有「看法」「修改锁」（细的见测试第 13 条）。它多出三个不带意思的口：写之前叫一声、撤销重做之前叫一声、落定时让上层在那一条历史上记一句。
- 问门、「不算改过的地方」那张清单、换不换戳，都在 asset 那一层。门不让时：不算改过的地方能写、能落定、能撤销重做；算改过的不能写，改过的那一条历史不能撤销重做。一步只动了不算改过的地方 = 不换戳。（上层把看法登记进那张清单、把修改锁装在门上，就得到「锁着时看法能动、内容不能动」；asset 那一层自己不说「看法」，user 1.461。）
- asset 那一层四个组件（不按东西分的那一份 JSON 没有了）；名字里没有「几何」；不再管哪种类型许带表、许带内容。
- 收通知的人（引用关系表）抛了：树和历史照样对得上，错有地方交。

### 1. 核心（`lib/undo/core.ts`）

**拿掉**

- 组件的合同：`seal()` 交 `{ rec } | null`；`changes()` 交 `object | null`。都没有 `content`。
- `Entry.content`、`Changes.content`；`Workpiece.gate`；`beforeWrite` 的 `content` 参数；撤销重做里问门的那一行。
- `RefusedError` 留在核心，意思改成：装在下面两个口上的函数用它说「不让」；核心自己不抛它。（留在这一层的理由，不写进注释：手势那一层重新打开时要认它。）

**加三个口**【统筹】

> user 1.460：「定义得用那一层只认识的语法写」。这三个口的定义和注释里只许出现核心自己认识的东西——工件、组件、通行证、一步、历史里的一条、原样带着的值。不许出现表、JSON、blob、手势，更不许出现上面几层的意思。统筹第一稿漏了三处（把组件交来的值拆成「名字」和「细节」两格、拿表名和 blob 的名字举例、注释里提了手势），这一版改掉了。

```ts
/** 写之前的口。组件每一次写之前叫 beforeWrite；通行证查过之后、任何东西动之前，核心把三样原样交给它：
 *  组件的名字；组件交来的 where（一个值，样子由组件自己定，核心不看、不留）；what（给人看的一句）。
 *  它抛 = 这一下不写，什么都没动，它抛的原样抛出去。没装 = 不叫。 */
writeHook: ((component: string, where: unknown, what: string) => void) | null;
/** 撤销、重做之前的口。不管谁叫的 undo / redo：对调任何组件之前叫它，交方向和那一条。
 *  它抛 = 不撤不做，游标没动，没有组件对调过，它抛的原样抛出去。没装 = 不叫。 */
turnHook: ((dir: "undo" | "redo", entry: Entry) => void) | null;
/** 落定时补写的口（原来就有）。多一条：它交回的值原样记在这一步落成的那一条上，核心不看。 */
beforeSeal: ((pass: WritePass, changes: Changes) => unknown) | null;
interface Entry { readonly id: number; readonly meta: unknown; /** beforeSeal 交回的；没装 = undefined。 */ readonly note: unknown }
```

- `Workpiece.beforeWrite(c, pass, where, what)`：查挂没挂、通行证，然后叫 `writeHook`。
- `beforeSeal` 这一步没变时不叫（照旧），那时也没有历史条目。

### 2. 组件（`lib/undo/`）和画的包装

每个组件只说「这一下写在哪儿」，用它自己的词说，交给 `beforeWrite` 当 `where`。三种 `where` 的类型从 `index.ts` 导出。

| 组件 | 拿掉 | 它的 `where` |
|---|---|---|
| 稠密数组 `arrays.ts` | 列的说明里的 `view`；两种变动报告里的 `content` | `{ table, column }`：哪张表、哪一列。不是对着一列的写（加表、删表、加行、删行）`column` = `null` |
| JSON `json.ts` | 构造的 `view` 选项；变动报告里的 `content` | `{ at, by, ids, sub }`：这条指令的地址（见下） |
| blob `blobs.ts` | 变动报告里的 `content`；`BlobHost.beforeWrite` 的 `content` | `{ key, area }`：哪一个、它里面的哪一块。整个换 = `area` 是 `null`；里面的写 = 那个 blob 自己说的一块（字符串） |
| 能按范围改的字节 `ranged-bytes.ts` | `content: true` | 它写的那一块叫 `"bytes"` |

- **表**：`interface ArraysWriteSite { readonly table: string; readonly column: string | null }`。对着同一列反复写交同一个对象（列自己带一份），不每次造。
- **JSON**：`interface JsonWriteSite { readonly at: JsonPath; readonly by: string | undefined; readonly ids: readonly JsonId[]; readonly sub: JsonPath }`。`at` 从大字典起（空 = `ids` 就是名字；不空 = 第一步是名字），是查过样子的那一份；`insert` 的 `ids` 给空数组（那一步是「这张清单里的某一项」，身份用不上）。一条指令叫一次、造一个对象。叫的时刻夹在「通行证」和「动手」之间；它和查参数谁先谁后，照不弄红现有测试的那个先后排，写进施工记录。
- **blob**：`interface BlobsWriteSite { readonly key: string; readonly area: string | null }`。
- **blob 里面的合同**（`BlobInside`、`BlobHost`）：`host.beforeWrite(pass, area: string, what)`；`inside.changes()` 交 `({ readonly areas: readonly string[] } & object) | null`——变了的是哪几块，不许空，可以多报、不许漏；`inside.seal()` 交 `{ rec } | null`。`BlobChange.inside` 的类型跟着改。
- **画的包装**（`src/paint-blob/painting.ts`）【统筹】：两块，`"selection"` 和 `"picture"`。只动选区的令牌写之前报 `"selection"`，别的报 `"picture"`。`changes()`：只有选区动了 = `["selection"]`；别的 = `["picture", "selection"]`（分不清选区动没动，多报）。它对外的 `begin(pass, label, { view })` 不改名（它不在 `lib/undo/` 里）。
- 测试夹具里的小 blob、合同测试里的假组件跟着改。

### 3. asset 那一层：不算改过的地方、门、戳（`lib/asset-workpiece/`）

> user 1.461 定：asset 那一层不说「看法」，用它自己的词——**不算改过的地方**。它只做两件机械的事：只动了这些地方不换戳；门不让时这些地方照样能写。「看法」只留在锁那一层。这一节、这一层的代码和注释里：「算改过」= 会换戳；「门」= `gate`；不出现「看法」「修改锁」（守卫见测试第 13 条）。

**那张清单**：构造时多收一个 `unstamped`，按类型分，冻住之后从 `AssetWorkpiece.unstamped` 读得到。清单里为什么是这些地方，这一层不问。

```ts
/** 一种类型里不算改过的地方：只动了它们不换戳；门不让时它们照样能写。 */
export interface UnstampedSpec {
  /** 表里的列："<种类>.<列名>"。 */
  readonly columns?: readonly string[];
  /** JSON 里的地方：从这样东西的 JSON 的根起的一条路。一步 = 字典的键，或者 { by } = 对着 by 的清单里的每一项。至少一步；第一步不许是头三个保留的键。 */
  readonly paths?: readonly (readonly (string | { readonly by: string })[])[];
  /** 它带的 blob 里面的哪几块。 */
  readonly areas?: readonly string[];
}
interface AssetWorkpieceOptions { /* …… */ readonly unstamped?: Readonly<Record<string /* 类型 */, UnstampedSpec>> }
```

- 类型没登记、样子不对 = 构造时抛。没给 = 每一处都算改过。
- **一下写算不算改过**（没写在清单里的一律算）：
  - 表（`where` 是 `{ table, column }`）：这样东西的类型的 `columns` 里有「种类.列名」= 不算。`column` 是 `null`（加表、删表、行的增删）= 算。
  - JSON（`where` 是 `{ at, by, ids, sub }`）：一下写落在一条完整的地址 L 上——`at` 去掉第一步（名字）++ [那个目标] ++ `sub`；目标那一步：给了 `by` = 那张清单里的一项，没给 = 键。有一条清单里的路 P 是 L 的前缀（逐步对上：键对键相等；`{ by }` 对「`by` 相同的清单项」）= 不算。L 比 P 短（把那一处连同别的一起换掉）= 算。一条指令好几个目标：全部不算才不算。`at` 是空的（整份放、整份删、换戳）= 算。
  - blob（`where` 是 `{ key, area }`）：`area` 是 `null`（整个换）= 算；是字符串 = 在 `areas` 里才不算。
  - 表的说明那一份 JSON：一律算。这样东西不在（这条指令正在加它）= 算。
- **门**：`AssetWorkpiece.gate` 留着（交回原因 = 不让），存在 asset 这一层，不再递给核心。**门只拦算改过的。**
  - 写之前：装在核心的 `writeHook` 上。没装门 = 进门就走，什么都不算。装了：**先问门，门说让 = 走，不分算不算改过**（平常门开着的时候每一下写只多这一问）；门说不让，再看这一下算不算改过——不算 = 放行，算 = 抛 `RefusedError`。所以门的函数只是问话：不算改过的写也会问到它，它不许有别的动作（写进 `gate` 的注释）。
  - 撤销重做之前：装在 `turnHook` 上。同样先问门；门不让、而且那一条的 `note` 说改过（或者没有 `note`）= 抛 `RefusedError`。
- **戳和 note**：`beforeSeal` 里把这一步的变动按东西分一遍「改没改过」——
  - JSON：这样东西「写过哪几处」（`JsonTouched`：`children` 是 `null` = `at` 这一处；不是 = `at` ++ [每个 id] ++ `sub`）里有一处算改过 = 改过。判法和写之前是同一个函数。
  - 表：加表、删表、行的增删 = 改过；`columns`、`columnsAdded`、`columnsRemoved` 里有一列算改过 = 改过。
  - blob：换了人 = 改过；里面变了的 `areas` 里有一块算改过 = 改过。表的说明 = 改过。
  - 改过、落定之后还在的东西换戳（照旧一步一对、两条指令）；**没改过的不换**。
  - **写之前和落定时，对同一下写要判得一样。** `json.ts` 报「写过哪几处」的样子（尤其是清单的插和删）和上面写的对不上时，以两头一致为准，写进「和这一页不一样的地方」。
  - 交回 `true` / `false`（这一步有没有任何东西改过；删掉一样东西也算）当 `note`。
- **拿掉**：`STORES.view`、`setView`、`view()`、`viewKeys()`、`load.view`——不按东西分的那一份 JSON 没有了。规矩的 `check(view, changes)` 那个参数改叫 `reader`（它本来就不是「看法」的意思）。
- **抄**（`copy`）：全抄，清单里的列也抄。
- **类型**：`types` 改成名字的清单（`readonly string[]`）；`TypeInfo` 没有了；「这种类型不许带表 / 带内容 / 带说明」的检查全拿掉（写的口和 `load` 里的都拿）。

### 4. 名字：「几何」改成「表」（`lib/asset-workpiece/`，文件库和测试跟上）

| 原来 | 现在 |
|---|---|
| `addGeometry`、`removeGeometry`、`load.geometry` | `addTable`、`removeTable`、`load.table` |
| `geometryNotes()`、`setGeometryNote`、`load.geometryNotes` | `tableNotes()`、`setTableNote`、`load.tableNotes` |
| `STORES.geometry`（`"geometry"`） | `STORES.tables`（`"tables"`） |
| `STORES.geometryNotes`（`"geometry-notes"`） | `STORES.tableNotes`（`"table-notes"`） |

- 守卫：`lib/asset-workpiece/` 的禁词加 `geometry`、`几何`、`看法`、`修改锁`（和这一层别的禁词一样：大小写都算、注释也算），再加整词小写的 `view`、`views` 和 `setView`、`viewKeys`、`ViewSpec`（`RefsView` 这个现成的名字不算，它说的是「读引用关系的面」）；`lib/catsup-file/` 加 `看法`、`修改锁`。
- **文件库里包里的东西不改**（契约号还是 7）：`geometry.safetensors` 这个文件名、规矩的名字 `"geometry-index"`、`TYPES` 那八行都不动，第十刀再动。文件库这一刀只做三件：跟上改了的名字；钉的时候「这种类型在契约号 7 里不许带表」的东西带了表 = `CannotWriteError`、什么都没钉（和已有的「不许带内容却有 blob」并排）；不算改过的列照旧不写进文件——以前靠列上的标记，现在靠 `aw.unstamped` 认。

### 5. 通知这条缝：收的人抛的错往哪儿交（`lib/undo/json.ts`、`lib/asset-workpiece/`；第 77 条 Y3）

现在的毛病：`onWrite` 抛了，JSON 组件做完再抛；核心收到 `swap` / `rewindTo` / `seal` 抛就当它没做成，树和历史对不上。

【统筹】定成一句：**收的人出的错，是收的人自己的账坏了，不是这一下写坏了。**

- **JSON 组件**：`onWrite` 抛了 = 接住，这一下照样做完、整条照样做完、后面的照样叫它。**七条路都不因为它抛**（`put`、`insert`、`delete`、`load`、`rewindTo`、`seal`、`swap`）——它们成不成只看树。第一个错记在组件上：`get fault(): { readonly error: unknown } | null`（没抛过 = `null`），`clearFault()` 清掉。
- **asset 那一层**（引用关系表的主人）：`assets.fault` 不是 `null` = 引用关系表的账坏了。坏着的时候：
  - 读引用关系（`refs.from`、`refs.to`、不给 `within` 的 `repoint`）= 抛 `RefsBrokenError`（`cause` = 那个错）。不交可能错的数。
  - 落定之前的门（现在不管有没有规矩都装）先查它：坏着 = 抛 `RefsBrokenError`，这一步照旧开着。
  - `AssetWorkpiece.rebuildRefs(): unknown`：照现在的树从头数一遍，数成了 = 账好了、清掉那个错，交回那个错（本来没坏 = `undefined`）。一步开着也能叫。`RefGraph` 为它加一个清空的口。
  - 撤销、重做、取消、回到记号的路上坏了：那一下照样做成，树和历史一致；错在下一次读引用、下一次落定时冒出来。
- 第七刀的测试里钉着「它抛 = 整条做完、最后抛第一个」的那几条，照这一节改。
- asset 那一层的这几行，公开的面上触发不了（得引用关系表自己有毛病才抛）：这一半**没有测试、只靠读**，写进施工记录。

### 6. 测试（只用公开的面；这些是去攻的，写成几条你定）

**核心和组件**

1. 写之前的口每一种写都叫到，交的组件的名字和 `where` 对：表的九种写、JSON 的三种动作（`at` 空、不空、带 `by`、带 `sub`）、blob 整个换和里面的写。它抛 = 值、账、记号都没动，这一步接着能写别的。
2. 撤销重做之前的口：它抛 = 游标没动、没有组件对调过；`Gestures` 重新打开时它抛 `RefusedError` = 和原来门不让时一样。
3. `Entry.note` = `beforeSeal` 交回的那个；没装 = `undefined`；撤销重做之后还是它。
4. 通知这条缝：`onWrite` 在七条路上各抛一次（撤销、重做、落定时倒回没变的名字、回到记号都要有）——那一次操作不抛、树是做完的样子、`fault` 是第一个错、撤销重做的游标动了、同一步里别的组件也对调了；之后的写照样叫它；`clearFault()` 之后是 `null`。

**asset 那一层**（夹具里登记一种类型，它的清单里有一列、一条路、画的 `"selection"`；门是测试自己装的一个开关）

5. 门不让：清单里的列能 `set` / `touch` / 加这一列 / 删这一列；清单里的路能放、插、删；画的选区能写。都能落定，戳一个字没变，文件库不脏；能撤销重做。
6. 门不让，算改过的每一种写都被拒（`RefusedError`，什么都没动）：不在清单里的列、行的增删、加表删表、不在清单里的路、写在清单里那条路上面的（连同别的一起换掉）、一条指令里混着两种目标、整个换 blob、画面、表的说明、`add`、`remove`、`copy`、`repoint`。
7. 戳：只动清单里的 = 不换；两种都动 = 换；只动清单里的那一条历史门不让时能撤销，改过的不能。
8. 同名的列、同样的路，在清单里没有它的类型上算改过。
9. `copy` 之后清单里的列也在、值一样。
10. 任何登记过的类型都能加表、放 blob、写说明。文件库钉的时候：契约号 7 里不许带表的类型带了表 = `CannotWriteError`；清单里的列不在写出来的文件里；只动清单里的 = 不脏。
11. `rebuildRefs()` 没坏时交回 `undefined`，引用关系逐样没变。
12. 随机走（`asset-workpiece-walk`）：`setView` 那几种换成写清单里的列、清单里的路；加随机关门、开门——门不让时算改过的命令被拒而且样子没变，不算改过的命令照做；每隔几步 `rebuildRefs()` 一次、前后的引用关系一样。
13. 守卫：`lib/undo/` 的禁词加 `content`、`gate`（整词、小写，注释也算；`commitGate` 不算）、`view` 当字段用的写法（`view:`、`view?:`、`.view`；`preview`、`TouchView`、`OldView`、`isView`、报错里说的「this view」不算）、`看法`、`修改锁`；`lib/asset-workpiece/` 和 `lib/catsup-file/` 的见第 4 节；各带一条对照。

### 这一刀不做、记着的

- 「每条规矩查一遍是不是只看动了的」：统筹查了，现在只有一条（文件库的「号指着活着的行」）。它是「这样东西的表有任何变动，就把它所有带号的列从头扫一遍」，只挪位置也扫。不在这一刀改：第十刀这条规矩要搬家、说明要解成原生的值，那时一起改成「只在带号的列变了、或者被指的那种行有增删时才查」。
- 类型表加「直接用的 asset」那一行、每种类型都有内容文件名、`arrays.safetensors`、不算改过的列也写进文件、只动了不算改过的地方还没写进文件的另记一笔：第十刀（契约号 8）。
- 判断「真没变」从被写过的格子出发（第 78 条 Z3）：第九刀（user 1.458）。
- 质量检查的第三、四处和 Z4：没排。

### 小段的次序（每段一个提交；到 90 分钟停在哪一段就报哪一段）

1. 通知这条缝（第 5 节；测试第 4、11 条）。
2. 核心、组件、画的包装、asset 那一层的表和锁和戳（第 1、2、3 节里除了「拿掉」「抄」「类型」的；这几样得一起改才绿。不按东西分的那一份 JSON（`STORES.view`）这一段先留着，它的写一律不算改过）；测试第 1、2、3、5、6、7、8 条。
3. 不按东西分的那一份拿掉、抄全抄、类型的限制拿掉（第 3 节剩下的）；测试第 9、10、12 条。
4. 改名和守卫（第 4 节）；测试第 13 条。
5. `npm test`；量的两个脚本（`scripts/json-*.mts`）跟着改到能跑，不用重量；施工记录（开工和做完的时刻、每段的提交、几过几红、和这一页不一样的地方、没有测试只靠读的那几行）。


## 第八刀之后的小修（不算刀；user 1.462：「随手花十分钟修一下」；上限 10 分钟，到 15 分钟还没完停下来报）

> 统筹 11-23 凌晨写。写之前读了 `lib/undo/gestures.ts` 里命令抛了之后重跑的那一段（`#raw`、`#restore`、`run`、`preview`、`reopen`）和 `lib/asset-workpiece/index.ts` 落定的两个口、`rebuildRefs()` 现在的样子。四处都是第四节第 83 条 A2 到 A5。规矩照旧：两句话顶着就停下来报；测试只用公开的面；一个提交，提交之前 `npm run test:changed`；做完报几过几红、和这一节不一样的地方。

**一、落定时那道拦挪到落定之前的门里**（`lib/asset-workpiece/index.ts`；A2）

- 落定之前的门依次查三样：引用关系表的账坏着 = 抛；这一步有算改过的、门又说不让 = 抛 `RefusedError("seal", 原因)`；规矩。这一步照旧开着。
- 落定时补写的口只写戳、交回 note，不再拦。（核心那个口的注释「只写，不拦」又成立了。）
- 「改没改过」那一遍只分一次：门里分完记在手上，补写的口接着用（认交来的 `changes` 是不是同一个对象；不是 = 重分）。
- 测试：一步当中关门的那两条定点照样过；加一句——被拒的那一下，铸戳和取时刻的来源没被叫。

**二、重跑时口说不让，不贴「命令用错了」的标签**（`lib/undo/gestures.ts`；A3）

- `#restore()`（命令抛了之后回到记号、把之后的重跑）里，重跑的那一条抛的是 `RefusedError`：收尾照旧（这一步取消、手势关掉、重新打开的那一条重做回来），**抛出去的是那个 `RefusedError` 本身**。收尾的路上又有抛的 = 抛 `CommandMisuseError`，`cause` 是那个 `RefusedError`，路上抛的在 `suppressed`（错不丢）。重跑时抛别的错 = 照旧。
- `reopen()` 里重跑记下来的命令，抛的是 `RefusedError`：照旧 `_abandon()`（原来那一条重做回来），然后交回 `null`（和撤的那一下被口拒一样：打不开，什么都没动）。收尾的路上有抛的、或者手上攒着撤销时订阅的人抛的那个 = 照旧抛 `CommandMisuseError`（`cause` 是那个 `RefusedError`）。
- 这一节的注释里只说「口」和 `RefusedError`，不说上面几层的东西。
- 测试：一个手势里先跑一条、再让口从此不让、再跑一条 → 抛出来的是 `RefusedError`、手势关了、样子回到手势开始之前；重新打开的那一种 = 原来那一条回来了。asset 那一层的随机走里「只在没有手势开着时开关门」那个绕法放开。

**三、`rebuildRefs()` 数不成 = 记成坏的**（`lib/asset-workpiece/index.ts`；A4）

- 数的路上抛了：引用关系表记成坏的（记这一次抛的），那个错原样抛出去；之后读引用关系、落定照「账坏着」办，直到下一次数成。
- asset 那一层自己记这一个错（JSON 组件的 `fault` 只记收通知时抛的）；查账坏没坏时两处都看，数成了两处都清。交回的 = 原来坏着的那个错（两处都有 = JSON 组件记的那个）；都没有 = `undefined`。
- 这几行公开的面上还是触发不了：没有测试、只靠读，写进施工记录。

**四、零个目标的放、删一律不算改过**（`lib/asset-workpiece/index.ts`；A5）

- 一条放或删，`ids` 是空的、又没给 `by` = 这条指令什么都不写 = 不算改过，门不让时放行。排在别的判断前面：不看 `at` 空不空、类型有没有清单。两份 JSON（东西的、表的说明的）都一样。
- `insert` 不在此列（它交来的 `ids` 总是空的）。
- 测试：门不让时，对着清单里没有路的类型做一条零目标的放和删、写一条本来就没有的表的说明 = 都不抛。

做完在「施工记录」里加一小节（开工和做完的时刻、提交、几过几红、和这一节不一样的地方、没有测试只靠读的那几行）。

**五、账坏着不再挡落定**（`lib/asset-workpiece/index.ts`；user 1.466：「记账之后拿掉」；前四处做完之后追加的，单独一个提交，上限 5 分钟）

- 为什么：引用关系表是从模型算出来的账，它坏了模型没坏；让它挡住落定 = 派生的东西把主要的路卡死（user 1.464：不能让异常的异常把正常逻辑拖垮）。
- 落定之前的门里不再查引用关系表的账。门依次查两样：这一步有算改过的、门又说不让；规矩。
- 不变的：账坏着时读引用关系（`refs.from`、`refs.to`、不给 `within` 的 `repoint`）照样抛 `RefsBrokenError`；`rebuildRefs()` 不变。坏着期间落定的步照常进历史。
- 文件头和 `RefsBrokenError` 的注释里「不让落定」的说法拿掉；施工记录「没有测试、只靠读」那几行里落定之前的门那一行划掉。
- 测试：没有测试钉着这一行（它本来就触发不了），不用加。提交之前 `npm run test:changed`，报几过几红。


## 第九刀：收口——工件用「东西」的话说变了什么（上限 60 分钟，user 1.475 给的；到 90 分钟还没完，停下来报做到第几小段）

> 统筹 11-23 凌晨写（Claude Fable 5.2）。写之前这一段里读过：`lib/asset-workpiece/index.ts`、`refs.ts` 全文，`lib/undo/core.ts` 里清单和发布的口，`json.ts`、`arrays.ts`、`blobs.ts` 各自报「变了什么」的类型，`lib/catsup-file/file.ts` 判脏那一段、`rule.ts` 全文。测试只搜了词。**统筹的侦察不是全可信的：和代码对不上以代码为准，写进「和这一页不一样的地方」。**
> user 定的（总账 1.473、1.475）：底层现在唯一到吹哨级别的是朝上的口太宽；中间层要给应用层搭服务；开两刀、每刀 60 分钟、这一刀做完接着做下一刀。**这一刀做什么、怎么做是统筹定的【统筹】。**
> 规矩照旧：两句话顶着（定义自相矛盾、照做会弄坏别的）就停下来报，不自己挑一边；测试只用公开的面（各库的 `index.ts`）；每个提交之前 `npm run test:changed`，每个提交整套是绿的；做完跑一次 `npm test`；施工记录里有「和这一页不一样的地方」一栏。不碰画画内核那份拷贝、老的 app、上一代的三个库。

**为什么**

asset 那一层订阅的口现在只是转手：把底盘按「四个组件各报各的」排的清单原样递出去，表的名字还是 `<GUID>/<种类>` 拼出来的字符串。听的人都得知道里面有四个组件、各叫什么、名字怎么拆。现在有三处在各自拆（asset 那一层自己换戳时、文件库判脏、文件库那条规矩），上面每来一个人还要再拆一遍。这一刀让 asset 那一层拆一次，往上只说「哪样东西的哪一处」。

**做完是什么样**

- 订阅的人、规矩，拿到的都是按「一样东西」排好的清单。
- `lib/catsup-file` 不再知道 asset 那一层里面有几个组件、表名怎么拼。
- asset 那一层的出口上没有 `STORES`、`tableName`、`parseTableName`。
- 底盘、三种组件、手势库一行不改。四个口、当场通知都不动。

### 1. 清单的样子（`lib/asset-workpiece/`）

这一层认识的东西：一样东西（GUID）、它那份 JSON 里的地址、它的表（种类、列、行）、表的说明、它带的 blob 和 blob 里面的块、算不算改过。只许用这些词。

```ts
/** 一样东西在这一段里变了什么。可以多报，不许漏。 */
export interface AssetChange {
  /** 它那份 JSON 写过的地方，地址从这份 JSON 的根起（样子同 JsonTouched）。
   *  整份放进来、整份拿掉、整份换 = 里面有一条 at 是空的、children 是 null。
   *  头三个保留的键（_type、_etag、_timestamp）上的写不列在这里。没写过 = 空的。 */
  readonly json: readonly JsonTouched[];
  /** 它的表：种类 → 那张表变了什么（样子同 TableChanges）。这一段里加的、拿掉的表不在这里，在下面两栏。 */
  readonly tables: ReadonlyMap<string, TableChanges>;
  readonly tablesAdded: readonly string[];
  readonly tablesRemoved: readonly string[];
  /** 它的表的说明变没变。 */
  readonly notes: boolean;
  /** 它带的 blob：没动 = null；整个换了（放上、拿掉、换成另一个）= replaced 是 true、areas 是空的；
   *  还是同一个、里面改了 = replaced 是 false、areas 是改了的那几块。 */
  readonly blob: { readonly replaced: boolean; readonly areas: readonly string[] } | null;
  /** 这一段里它有没有算改过的地方（只动了不算改过的地方 = false）。 */
  readonly stamped: boolean;
}
/** 这一段里变了的东西。一样东西现在在不在，自己问 reader.has()。 */
export interface AssetChanges {
  readonly why: "commit" | "cancel" | "undo" | "redo" | "frame" | "step";
  readonly assets: ReadonlyMap<Guid, AssetChange>;
}
```

- 冻住的；`assets` 照 GUID 排，`tables` 照种类排（同样的输入逐样相同）。
- 一样东西只要四个组件里任何一个报了它，就在 `assets` 里；哪怕它的 `json` 是空的（比如只有戳变了）。
- 名字不是这一层的写法的条目（表名拆不出 GUID 和种类）：这一层自己从来不造这种名字，碰到了就抛（说清是哪个名字），不悄悄丢。
- 代价（指导意见）：翻译一次随「这一段里变了的东西和地方」涨，不扫全部的东西。

### 2. 谁拿到它

```ts
// AssetWorkpiece
/** 订阅「变了什么」。每次发布叫一次，交按「东西」排好的那一份。几个订阅的人拿到的是同一份。交回退订的函数。 */
onChanges(fn: (c: AssetChanges) => void): () => void;

// Rule
/** reader = 现在的样子。changes = 这一步开头到现在变了什么（why 是 "step"）；null = 从头查全部。 */
check(reader: AssetReader, changes: AssetChanges | null): readonly RuleProblem[];
```

- 每次发布只翻译一次，再交给各个订阅的人。空的清单底盘不叫，这里也不叫。订阅的人抛了，照旧是底盘的 `ListenerError`（别人照样叫到）。
- 落定之前的门、落定时补写的口：翻译一次，「哪些东西改过、要换戳」从 `stamped` 读（原来 `stampTargets` 里那一套拆法并进翻译里，只留一处）。门里翻译好的那一份记在手上给补写的口接着用，这一条照旧。
- 规矩拿到的就是门里翻译的那一份。
- 写之前的口（`unstampedWrite`）不在这一刀里动。

### 3. 文件库跟上（`lib/catsup-file/`）

- 判脏（`file.ts`）：改成对 `c.assets` 里的每一样东西重查一遍。它原来靠「换戳一定在 JSON 那个组件下面」这个里面的习惯，现在不靠了。
- 「号指着活着的行」那条规矩（`rule.ts`）：「这一步哪些东西的表或者说明动过」改成从 `changes.assets` 读（有 `tables`、`tablesAdded`、`tablesRemoved` 或者 `notes`）。查什么、怎么查不改（总账第四节第 82 条那件不在这一刀）。
- 做完之后，`lib/catsup-file` 里不是测试的文件：不 import `STORES`、`tableName`、`parseTableName`；不从撤销库 import `Changes`、`JsonChanges`、`ArraysChanges`、`BlobsChanges`。它别的地方要是还在拼、拆表名，改成用 `reader.kinds()` / `reader.table()`；改不了的停下来报。
- asset 那一层的出口上拿掉 `STORES`、`tableName`、`parseTableName`。测试里还有人用：改成不用；改不了的列出来报，不为它留着出口。
- 守卫（`workpiece-view-imports-guard.test.ts` 里文件库那一组）：加上上面两条 import 的禁令，各带一条对照。
- 文件库的禁词照旧；这一刀在 asset 那一层新起的名字只有 `AssetChange`、`AssetChanges` 和它们的栏，不碰那一层的禁词（`parts`、`placement`、`transform`、`scene`、`geometry`、`view` ……）。

### 4. 测试（只用公开的面；这些是去攻的，写成几条你定）

1. **只靠这份清单维护影子**：测试旁边留一份影子（每样东西的 JSON、每张表的每一列和哪些行活着、blob 是哪一个、说明），只照 `onChanges` 交来的清单去读、去补。随机走（现成的那一套动作，加撤销、重做、预演几帧、取消、回到记号之后发布），每次发布之后影子和真的逐样对。
2. 每一种写，清单里该有的有、栏对：JSON 的放、插、删（地址对；带身份的清单；带里面的路）；表的九种写；加表、删表；写说明、拿掉最后一条说明；blob 放上、拿掉、换成另一个、里面写（`areas` 对）；`add`、`remove`、`copy`、`repoint`。
3. `stamped`：只动不算改过的地方 = false；两种都动 = true；只有戳变了的那一样东西也在 `assets` 里；撤销、重做之后那一次发布里的 `stamped` 照那一条历史。
4. 规矩拿到的那一份：落定之前，规矩里只看 `changes.assets` 就数得出这一步动了哪几样东西、各动了哪种表；`problems()` 照旧交 `null`。
5. 两个订阅的人拿到同一个对象；空的发布不叫；一个订阅的人抛了另一个照样叫到。
6. 文件库现成的测试原样通过（判脏、钉、那条规矩）。
7. 守卫的两条禁令。
8. 第八刀和小修的测试原样通过（门、不算改过的地方、换戳、引用关系表）。

### 这一刀不做、记着的

- 底盘上的四个口、JSON 组件的当场通知：不动。
- 手势的 `changed()`、`flush()` 交回的还是底盘的清单（工具拿得到没翻译的那一份）：记账，下一刀看要不要收。
- 「发布时带上动过的引用」：不做。下一刀里走法自己留一份解析好的数组，旧的摆的是谁从它那里查。
- 文件库那条规矩「不是只看动了的」（第 82 条）：不在这一刀。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. 清单的类型和翻译；`onChanges`、规矩、换戳都改用它（第 1、2 节；测试第 2、3、4、5、8 条）。
2. 文件库跟上；出口收掉三个名字；守卫（第 3 节；测试第 6、7 条）。
3. 影子的随机走（测试第 1 条）；`npm test`；施工记录（开工和做完的时刻、每段的提交、几过几红、和这一页不一样的地方、没有测试只靠读的行）。**做完停下来报，不接着做别的。**

## 第十刀：中间层共用的一套，头三样——走法搬过来、部件的规矩、部件的动作（上限 60 分钟，user 1.475 给的；到 90 分钟还没完，停下来报做到第几小段）

> 统筹 11-23 凌晨写（Claude Fable 5.2）。**第九刀做完、统筹看过之后才发；没发之前不许照做。** 写之前读过：`lib/expansion/` 全文、`lib/asset-workpiece/index.ts` 全文、手势库公开的面、测试夹具里登记命令的写法；设计稿 `20261121-workpiece-as-data-structures-design.md` 第七节（部件）；蓝本 `20261119-two-kinds-of-data-definition.md` 第一节第 5、6 条、第五节；`20261120-knife2-definition-draft.md` 的部件和拼出来的动作。**统筹的侦察不是全可信的：和代码对不上以代码为准，写进「和这一页不一样的地方」。**
> user 定的：部件用 JSON、意思只有走法懂、两条规矩归走法、摆和挪和改指和做成唯一是走法里的命令、走法自己留一份解析好的数组跟着「变了什么」只重算变了的（11-21 设计稿第七节，他看过）；中间层分两族、九样服务先这么写、开两刀（1.475）。**标【统筹】的是统筹定的默认。**
> 规矩照旧：两句话顶着就停下来报；测试只用公开的面；每个提交之前 `npm run test:changed`，每个提交整套是绿的；做完跑一次 `npm test`；施工记录里有「和这一页不一样的地方」一栏。不碰画画内核那份拷贝、老的 app、上一代的三个库。这一刀靠第九刀做出来的 `AssetChanges`。

**这一刀在哪**

工件和应用之间那一层（定义、部件、引用、口岸）新的线上还没有。这一刀起它的头三样，都住在 `lib/expansion/`：读场景（走法）、部件的两条规矩、部件的动作。显示接过来、引用里「它用到的全部」、家当、口岸都不在这一刀。

**做完是什么样**

- `lib/expansion/` 里不是测试的文件不再 import `lib/workpiece`、`lib/undo-tables`。
- 在新的工件上：能摆一份、挪、改摆的是谁、删部件、复制一组、做成唯一，每一条都是命令表里的一条命令，能预演、撤销、重放；自己摆自己、一张清单里部件重了 GUID，落定时被拒。
- 走法留着一份「谁摆着谁」，只靠第九刀的清单跟上，和从头算的逐样一样。

### 1. 走法搬到新的线上（`lib/expansion/`）

它认识的东西：asset（只经 `AssetReader` 读）、部件、物体、摆的是谁、盖掉的 property、`transform` / `display` / `edit` 这三个 property 的意思。它不认识：一步、通行证、历史、发布、戳、门。它只读。

**部件的写法**（照 11-20 定的，不改）：一样东西的 JSON 最上面的 `parts` 键，是一张对着 `guid` 的清单。

```
"parts": [
  { "guid": "<GUID>", "of": { "ref": "<GUID>" }, "override": { "transform": {…}, "display": {…}, "edit": {…}, … }, …别的键 }
]
```

- 没有 `parts` 这个键 = 没有部件。
- 认不出 = `parts` 不是数组，或者有一项不是「字典、`guid` 是字符串、`of` 是恰好一个键 `ref` 而且值是字符串的字典、`override` 没写或者是字典」。**有一项认不出 = 整张认不出，不认一半**：这样东西没有孩子，`partsOf` 交回 `"unreadable"`。
- `guid` 重复不重复，读的时候不查；它是这一刀第 3 节的一条规矩。
- 一个物体的一个 property：部件的 `override` 里有这个键 = 用盖的（整个 property 为单位，不往里补）；没有 = 用它摆的那个 asset 自己的。`transform` 认不出 = 当没写（不动）；读法照现在的 `parseTransform`。
- `hidden`、`locked`、`layer` 照现在的规矩一路往下传。

```ts
import type { AssetReader, Guid, Json } from "../asset-workpiece/index.ts";

export interface PartItem { readonly guid: Guid; readonly of: { readonly ref: Guid }; readonly override?: { readonly [name: string]: Json }; readonly [k: string]: Json | undefined }
/** 一样东西的部件，照先后。读出来的是活的：不许留、不许改。 */
export function partsOf(r: AssetReader, guid: Guid): readonly PartItem[] | "unreadable";

export interface ExpandedObject {
  readonly depth: number;            // 根 = 0
  readonly owner: Guid | null;       // 这个部件住在谁的 parts 里；根 = null
  readonly part: Guid | null;        // 这个部件的 guid；根 = null
  readonly of: Guid;                 // 它摆的是谁；根 = 根自己
  readonly matrix: Float64Array;     // 世界矩阵，12 个双精度，3×4 行优先。只在这一次回调里有效
  readonly hidden: boolean; readonly locked: boolean; readonly layer: Guid | null;
  readonly missing: boolean;         // of 指着的东西不在
  readonly looped: boolean;          // of 在它上面这条路上已经出现过
  /** 从根下来的部件 guid；根 = 空的。要的时候才拼。 */
  path(): Guid[];
}
export type Answer = "descend" | "skip" | "stop";

/** 从 root 往下走：深度优先，孩子照部件的先后，每到一个物体问一次 onObject。
 *  into 给了：到一个孩子之前先拿它摆的是谁问 into；答 false = 这个孩子连同它下面都不走，不为它算任何东西，不问 onObject。
 *  走的路上不许有人写。 */
export function walk(r: AssetReader, root: Guid, onObject: (o: ExpandedObject) => Answer, opts?: { readonly into?: (of: Guid) => boolean }): void;
/** 直白写法：全往下，绕回来的不往下。对数用。 */
export function walkAll(r: AssetReader, root: Guid): { path: Guid[]; owner: Guid | null; part: Guid | null; of: Guid; matrix: number[]; hidden: boolean; locked: boolean; layer: Guid | null; missing: boolean; looped: boolean }[];
/** 一个物体的一个 property：盖了用盖的，没盖用它摆的那个 asset 自己的。根：owner、part 给 null。 */
export function effectiveProperty(r: AssetReader, owner: Guid | null, part: Guid | null, of: Guid, name: string): Json | undefined;
```

- **读摆放只经一处**：从一项部件和它摆的那个 asset 自己的 `transform` 得出旋转、缩放、平移的那一个函数。别处不许直接读 `override.transform`（以后摆放搬进表，只改它）。
- `parseTransform`：新的线自己一份，放在 `lib/expansion/placement.ts`（照上一代那一份抄，读法一个字不改）。上一代那一份原样留在 `lib/workpiece` 里，跟着那个库在第十二刀一起删；两边不互相 import。
- `into` 是为了收掉显示重写那一刀留下的洞（问一份形状的位置表时，平级的兄弟每个被读三次）。有了它，一个不通到目标的兄弟只花「读一下它摆的是谁」。
- 代价（指导意见）：走一遍随走到的物体数；被 `into` 挡掉的孩子每个一次读、一次问。每到一样东西先查一遍它的 `parts` 认不认得出，随那张清单的长度（往下走本来也要看每一项）。
- `walk` 自己不留读出来的任何对象（走完就放手）。走法这个库留着的东西只有第 2 节那一份。

### 2. 走法留的那一份：谁摆着谁（`lib/expansion/`）

设计稿第七节：「走法自己留一份解析好的数组，跟着『变了什么』只重算变了的。这份数组是算出来的，不进撤销、不进文件。」这一刀先留最要紧的一样：每个部件摆的是谁。

```ts
/** 谁摆着谁。从工件算出来的：不是真相，随时能从头重算。 */
export class PlaceIndex {
  /** 照现在的样子从头算一遍。打开文件之后叫一次；怀疑它不对时也叫它。 */
  rebuild(r: AssetReader): void;
  /** 照一份清单补齐：清单里提到的地方重读一遍。同一份清单补两次和补一次一样。 */
  apply(r: AssetReader, c: AssetChanges): void;
  /** owner 的部件直接摆着的东西（去过重，照 GUID 排）。owner 的 parts 认不出 = 空的。 */
  places(owner: Guid): readonly Guid[];
  /** 直接摆着 of 的那些东西（去过重，照 GUID 排）。 */
  placedBy(of: Guid): readonly Guid[];
  /** 从 from 顺着「摆」走不走得到 to（一层一层；from 自己不算；经过不在的东西的那一枝到此为止）。 */
  reaches(from: Guid, to: Guid): boolean;
}
```

- 存法【统筹】：每个有部件的东西一张 `Map<部件的 guid, 它摆的是谁>`，加一张反过来的「谁被谁摆着、几次」。删部件、换摆的是谁时，旧的摆的是谁从第一张里查，不向下面要旧值。
- `apply` 怎么补：清单里一样东西的 `json` 有一处落在 `parts` 上——地址就是 `parts` 或者更上面（整份）= 这样东西整张重读；地址是 `parts` 里的某几项（本身，或者它们的 `of`）= 只重读这几项（读不到 = 没了）；别的地方 = 不管。
- 代价（指导意见）：`apply` 随清单里提到的部件数涨；整张重读随那一张的长度。`reaches` 随走到的东西数。
- 谁叫它：用的人自己接线（`aw.onChanges((c) => index.apply(aw.reader, c))`）。只有这一处叫它；规矩不叫（见第 3 节）。
- 它坏了、不对了怎么办：它是派生的，`rebuild` 一次就好；不为它加任何别的机制（user 1.464）。

### 3. 部件的两条规矩（`lib/expansion/`）

```ts
/** 部件的规矩。交给 AssetWorkpiece 的 rules。index = 用的人自己那一份 PlaceIndex。 */
export function partRules(index: PlaceIndex): readonly Rule[];
```

| 规矩（名字） | 查什么 | 落定时 | 从头查（`problems()`）|
|---|---|---|---|
| `part-guid-unique` | 一张 `parts` 里部件的 `guid` 不重 | 只查这一步 `parts` 被写过的东西；重了 = 一条问题 | 每样东西都查 |
| `no-place-loop` | 一样东西不许直接或者绕着圈摆自己 | 这一步里 `parts` 被写过的那几样，摆着谁从 reader 现读；别的照 index 问；两头拼起来走圈 | 现建一份临时的 index 来查，不动用的人那一份 |

- 圈只看「摆」（部件的 `of`），不看别的引用。经过不在的东西的不算圈。【蓝本第五节第 9 条，你定的】
- `parts` 认不出的东西：两条都不报（它没有孩子）。
- **【11-23 04:4x 统筹改的，小弟报的】`PlaceIndex` 只吃发布，规矩不许改用的人那一份。** 原来这里写「落定时先 `apply`、取消之后下一次发布会补回去」是错的：没发过帧就取消时什么都不发布，index 会停在一个从没发布出去的样子。代价：查圈时这一步碰过的每样东西要把它那张 `parts` 整张读一遍。

### 4. 部件的动作：登记成命令（`lib/expansion/`）

```ts
/** 把部件的动作登记进命令表。名字都以 "part." 或者 "asset." 开头。 */
export function registerPartCommands(table: CommandTable<AssetWriter>): void;
```

新的 GUID 一律由发起的人铸好、写在参数里【蓝本：新 GUID 发起命令的时候定】。参数都是 JSON。

| 命令 | 参数 | 做什么 |
|---|---|---|
| `part.add` | `owner`、`part`（`{ guid, of, override? }`）、`before?` | 往 owner 的 `parts` 里插一项（没有 `parts` 这个键 = 先放一张空的）；插在 `before` 那一项前面，没给 = 最后 |
| `part.remove` | `owner`、`parts`（guid 的清单） | 删这几项 |
| `part.move` | `owner`、`part`、`to`、`before?` | 挪到 to 的 `parts` 里（to 可以就是 owner = 只换先后）；guid 不换，那一项原样 |
| `part.setOf` | `owner`、`parts`、`of` | 这几项改成摆 of |
| `part.setOverride` | `owner`、`parts`、`name`、`values`（和 parts 一样长；一项是 `null` = 拿掉这一格） | 改这几项盖的那个 property。五千个部件一起挪就是这一条：`name` 是 `transform` |
| `asset.duplicate` | `pairs`（旧 guid → 新 guid 的表） | 每样抄一份（只抄一层）；这一组里互相指着的改指新的，指着外面的不动；里面部件的 guid 照抄 |
| `part.makeUnique` | `owner`、`parts`、`guid`（新的） | 这几项摆的得是同一样东西；抄它一份成新的，这几项改成摆新的 |

- 摆一份 = `part.add`；替换 = `part.setOf`；删一样东西照旧是工件的 `remove`（不连坐：摆着它的部件原样留着，变成找不到）。
- 每条命令先查后做：owner 不在、部件不在、`parts` 认不出、参数样子不对 = 抛，说清是哪一样，什么都没写。
- 写只经 `AssetWriter` 的放、插、删、`copy`、`repoint`。读摆放经第 1 节那一处。
- 不做（记着）：做成组件、炸开、挪进另一个定义时带几何的那几种（要建模内核）；口岸的那几条；清孤儿。

### 5. 测试（只用公开的面；这些是去攻的，写成几条你定）

样本手编新的，不拿旧文件转。

1. 走法对笨办法（测试里自己写的递归，直接读 JSON）：空的、一层、三层、同一样东西摆两处、绕回来的、摆着不在的东西、`parts` 认不出的三种、盖了 `transform` / `display` / `edit` 的、盖的 `transform` 认不出的、藏和锁和层一路往下传的。逐个物体比路径、矩阵（逐位）、藏、锁、层、`missing`、`looped`。
2. `into`：一千个平级的兄弟、一个通到目标。包一层 reader 数被问的次数：不通到目标的兄弟每个至多读一次它那一项，不读它摆的那个东西。
3. 一步开着时照样能走，走到的是那一刻的样子。
4. 谁摆着谁对笨办法：随机走（下面第 6 条的命令，加撤销、重做、预演几帧、取消、被规矩拒的一步、整张 `parts` 换掉、删一样东西），每次发布之后 `apply`，三个读法和「从头 `rebuild` 的另一份」逐样一样。
5. 两条规矩：重了 guid 被拒；自己摆自己、绕两层摆回自己被拒；经过不在的东西的不算；两样东西只是互相「提到」（不是摆）不算；被拒之后取消，再做一步合法的，过。`problems()` 在一份手编的坏样本上两条都报得出。
6. 七条命令各一组：做了什么（读出来对）；撤销、重做；预演几帧再落定；参数不对的每一种都抛而且什么都没写。每条命令过一遍现成的体检（`checkCommand`：取消无痕、撤销重做前后一样、重放一样）。
7. 守卫：`lib/expansion/` 里不是测试的文件，出了自己文件夹只许 import asset 那一层的出口和撤销库的出口（都只许 `import type`）；不许 import `lib/workpiece`、`lib/undo-tables`、`lib/commands`、`src/`。
8. 第九刀的测试原样通过。

**上一代的测试和显示那一头**【统筹】：走法的口一换，显示那一头（`src/workpiece-view/scene-source.ts`，还踩着上一代，下一刀才搬）就编不过。做法：把上一代的走法原样另起一个文件名留在 `src/workpiece-view/` 旁边（只给它用），显示那一刀删。`test/expansion.test.ts` 照上面的条目在新的线上重写。别的测试里顺带用到走法的：改成用留着的那一份上一代的；改不了的列出来报，不删。

### 这一刀不做、记着的

- 显示接到新的线上、「场景里哪些变了」怎么说给显示听：下一刀。那时用这一刀的 `PlaceIndex`。
- 引用里「它用到的全部」、带种类的「谁在用它」、家当和孤儿、口岸：后面的刀。
- 走法留的那一份里别的东西（解析好的摆放）：量出来慢再加。
- 手势的 `changed()`、`flush()` 交回的清单没翻译（第九刀记的）。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. 走法搬过来（第 1 节；测试第 1、2、3、7 条；上一代的那一份留给显示）。
2. 谁摆着谁（第 2 节；测试第 4 条的一半：先用直接写的手势随机走）。
3. 规矩和命令（第 3、4 节；测试第 4 条补齐、第 5、6 条）。
4. `npm test`；施工记录（开工和做完的时刻、每段的提交、几过几红、和这一页不一样的地方、删改了哪些老测试、没有测试只靠读的行）。**做完停下来报。**

## 第十一刀：显示接到新的线上——工件 → 走法 → 显示 → 假引擎，竖着的路第一次通（上限 60 分钟，user 1.476 给的；到 90 分钟还没完，停下来报做到第几小段）

> 统筹 11-23 凌晨写（Claude Fable 5.2）。**第十刀做完、统筹看过之后才发；没发之前不许照做。** 写之前这一段里读过：`src/workpiece-view/scene-source.ts`、`mirror.ts` 全文，`display-geometry.ts` 读数据的那一段，引擎接口设计稿（`20261121-render-seam-design.md`），显示重写那一刀的施工单和记录（`20261121-knife6-display-rewrite-workorder.md`）；第九刀做出来的 `AssetChanges`；第十刀的定义（`PlaceIndex`、`walk` 的 `into`）。**第十刀实际做出来的口和这一页用的对不上：以代码为准，写进「和这一页不一样的地方」；对不上到没法照做就停下来报。**
> user 定的：显示排在文件库前面（1.447）；交给引擎的接口（11-21，这一刀不动）；中间层分两族、开这一刀（1.475、1.476）。**标【统筹】的是统筹定的默认。**
> 规矩照旧：两句话顶着就停下来报；测试只用公开的面；每个提交之前 `npm run test:changed`，每个提交整套是绿的；做完跑一次 `npm test`；施工记录里有「和这一页不一样的地方」一栏。不碰画画内核那份拷贝、老的 app、上一代的三个库。

**做完是什么样**

- `src/workpiece-view/` 里不是测试的文件不再 import `lib/workpiece`、`lib/undo-tables`；第十刀留给它的那份上一代的走法删掉。
- 在新的工件上：挪一个部件，假引擎只收到它摆的那一份和它下面的位置表；改一个点，只收到那一份形状；撤销、重做、预演的每一帧、取消之后，假引擎手里的和全部重拿一遍逐份一样。
- 显示不拆底盘的清单，不读引用关系表：听第九刀的 `AssetChanges` 和第十刀的 `PlaceIndex`。
- 交给引擎的接口文件（`src/minccino/contract/scene-source.ts`）和假引擎（`mirror.ts`）不改。
- 施工记录里有两组量出来的数（第 4 节）。

### 1. 「谁摆着谁」补齐时说出变了的边（`lib/expansion/`）

删部件、换摆的是谁之后，照地址读不到「原来摆的是谁」。`PlaceIndex` 自己留着旧的，补齐的时候顺手说出来：

```ts
// PlaceIndex
/** 照一份清单补齐（同第十刀）。交回这一次里变了的边：owner 的部件摆 of 的次数动过（多了、少了、从有到没有、从没有到有）。
 *  一对（owner、of）只出现一次；可以多报，不许漏。什么都没变 = 空的。 */
apply(r: AssetReader, c: AssetChanges): readonly { readonly owner: Guid; readonly of: Guid }[];
```

- 一样东西整个没了：它原来摆着的每一样，各是一条变了的边。
- `rebuild` 不交回这个（从头算之后用的人自己全部重来）。

### 2. 显示（`src/workpiece-view/`）

它认识的东西：走法交出来的物体、一份形状（一个 `definition_type` 是 `mesh` 的 asset）、它的表、引擎的接口。它只读、只听。

**显示几何**（`display-geometry.ts`）：函数体不动，只换读数据的口。

- 它读的那几样写成这个文件自己的一个只读的接口（成员照它现在用到的：有哪几种表、每种的列、行数、整列、「有没有」、哪一行活着、表的说明），不再 import `lib/workpiece`。上一代的 `Geometry` 形状上正好合它，所以对着老内核对数的那个测试（`workpiece-display.test.ts`）原样能跑就留着。
- 另写一个从 `AssetReader` 和一个 GUID 拼出这个接口的小函数。单位照旧看表的说明里 `unit.point.position` 这一条是不是 `1e-6 m`【统筹：新的线上这一条说明的键和值照上一代的写法；第十刀定契约时可以改这一处】。
- 导出一张清单：它读哪几列（`"<种类>.<列名>"`）。下面用。

**上游的那一头**（`scene-source.ts`，类名改成 `AssetSceneSource`）：

```ts
export class AssetSceneSource implements SceneSource {
  /** src = asset 那一层读的面和订阅的口（不要写的面）。eye = 这一层开着吗；null = 物体没有层；不给 = 都开着。
   *  它自己留一份 PlaceIndex（构造时 rebuild 一次），不和别人共用。 */
  constructor(src: { readonly reader: AssetReader; onChanges(fn: (c: AssetChanges) => void): () => void },
              root: Guid, eye?: (layer: Guid | null) => boolean, opts?: { readonly logBytes?: number });
  /** 层的眼睛变了：管眼睛的人叫一声。 */
  eyesChanged(): void;
  /** 全部重来：自己那份「谁摆着谁」从头算一遍；之后对以前的任何号都答「说不清」。load 进来东西之后叫。 */
  reset(): void;
  /** 不再听。 */
  dispose(): void;
  readonly skipped: { readonly missing: number; readonly notMesh: number; readonly unreadable: number };
}
```

- 号：从 1 起。每收到一次发布，照下面的表算出「几何要重拿的」「位置表要重拿的」两组；**两组都空 = 不加号**；不然加一号、记下这两组。`eyesChanged()` 加一号（全部位置表）。`reset()` 加一号（说不清）。
- 一步开着、还没发布的那一段，号不变。谁开着一步，谁在这一帧做完时发布（手势的 `flush()`）；引擎只在发布之后来拉。
- 层的眼睛住在哪这一刀不定，照旧是 `eye` 这个回调【统筹】。

**收到一次发布，要答什么**。先把清单里 X 这样东西的 JSON「写过哪几处」的每一处摆成完整的地址（容器的路 ++ 那个孩子 ++ 里面的路；整处写的就是它自己的路）：

| 清单里有什么 | 几何里要有 | 位置表里要有 |
|---|---|---|
| X 的 JSON 整份（地址是空的：加进来、没了、整份换） | X | X，和 X 下面走得到的 |
| 地址第一步是 `smooth_default` | X | |
| 第一步是 `definition_type` | X | X |
| 第一步是 `transform`、`display`、`edit` | | X，和 X 下面走得到的 |
| 地址就是 `parts`（整张换、加这个键、删这个键），或者是 `parts` 里的一项本身（插、删、整项换） | | X 下面走得到的 |
| `parts` 里某一项的 `override`（整个），或者 `override` 里的 `transform`、`display`、`edit`，或者它们里面 | | 这一项现在摆的那个 asset，和它下面走得到的。这一项照地址读不到了 = 不答（它没了这件事另有一处会报） |
| `parts` 里某一项的 `of` | | 这一项现在摆的那个 asset，和它下面走得到的（原来摆的那个由下一行报） |
| 「谁摆着谁」这一次补齐里变了的边（owner、of；第 1 节） | | of，和 of 下面走得到的 |
| X 的表：四种图元（点、角、面、边）的表加了、没了、行有增删；显示几何读的那几列变了、加了、没了 | X | |
| X 的表的说明 | X | |
| 别的（戳和时刻、别的 property、`parts` 里一项的别的键、`override` 里别的 property、显示几何不读的列、blob） | | |

- 「下面走得到的」= 顺着自己那份「谁摆着谁」往下（`places`，一层一层），只留 `definition_type` 是 `mesh` 的。次序：收到清单先让那一份 `apply`，拿到变了的边，再照表算。
- **点了名不许多答的三格**：只挪一个部件（只写它的 `override.transform`）= 几何是空的，位置表里只有它摆的那一份和它下面的，**没有它的兄弟摆的**；只改一个点 = 位置表是空的；只改显示几何不读的列 = 号不变。
- 一次发布里很多部件一起动（五千个部件一条指令）：先把这一批摆的是谁收成不重复的一组，再各算一次「下面」。指导意见，不为它写测试。

**别的照显示重写那一刀**：`placements(pool)` 只走通到它的那几枝（「谁通得到它」从自己那份「谁摆着谁」往上问 `placedBy`，交给走法的 `into`）；`pathOf` 照同一条走法数到第 i 个；`geometry` 现算、不留；`pools()` 全部走一遍；`matrices` 每次新开；引擎可以分几帧拿、号记开始拿之前的那个。

**留着的状态只许两样**：现在是第几号；最近若干号各要重拿哪些（按字节预算留，超了的最老的丢，问到丢了的 = 说不清）。不许留：每个物体的任何东西、任何顶点数据、任何矩阵、读出来的任何 JSON 对象。

**不用引用关系表**：显示这一头不读 `reader.refs`。它那份「谁摆着谁」是派生的，怀疑不对就 `reset()`（从头算一遍、对以前的号答说不清），不为它加别的机制（user 1.464）。

**守卫**（`workpiece-view-imports-guard.test.ts`）：`src/workpiece-view/` 里不是测试的文件，出了自己文件夹只许 import：asset 那一层的出口（只许类型）、走法的出口、引擎的接口文件、切三角那一行纯数学。钉住行数。再加一条：这个文件夹里不许出现 `WritePass`、`.writer`、`.gestures`、`.history`、`.load`、`.refs`（它只读、只听）。上一代那一半的名单只许减。

### 3. 测试（只用公开的面；这些是去攻的，写成几条你定）

样本手编新的。夹具里登记 `definitions`、`layers`、`materials` 三种类型，命令表用第十刀的 `registerPartCommands`。

1. 变了的边：加部件、删部件、换摆的是谁、整张 `parts` 换掉、删一样东西、撤销、重做——测试自己在补齐前后各抄一份「谁摆着谁、几次」比出差，差里的每一对都在 `apply` 交回的那一份里。
2. 表里的每一行：做那个动作、发布，`changedSince` 里该有的有。点了名不许多答的三格各一条。
3. 少答最容易出在这四种，各一条：删一个部件；把一个部件换成摆别的；删掉一样下面还摆着别的东西的 asset；摆一个还不在的 GUID、之后再把它加进来。原来在下面的、新到下面的那几份都在位置表那一组里。
4. 随机走（这道接口的另一半）：第十刀的七条命令、改自己的 `transform` / `display` / `edit`、改点、加删点、改默认平滑、改种类、改显示不读的列、加删一样东西、撤销、重做、预演几帧（每帧 `preview` 加 `flush`）之后落定或者取消、一步里改了又改回原值、被规矩拒的一步、关开层的眼睛。三个写死的种子，每个至少三百步。三个假引擎：甲每步 `sync`，乙每步 `lose` 再 `sync`，丙每七步 `sync` 一次。每步之后甲和乙逐份比（有哪些形状、每份的顶点数据逐位、每份的位置表逐位），丙来的那一步也和乙比。
5. 号：两组都空不加号；预算外的、`since` 是 0 的、`reset()` 之前的号 = `null`；`changedSince(现在的号)` = 两个空的。
6. 状态不跟着物体数涨：同一把椅子摆一百处和摆一万处，各做同样的十步，显示这一头留着的东西里，除了它那份「谁摆着谁」（随部件数），别的一样多。
7. `pathOf` 和位置表对得上：每份形状的每个 i，`pathOf` 交回的路径用走法走到那个物体，矩阵等于位置表的第 i 个。
8. 显示几何：`workpiece-display.test.ts`（对着老内核对数）原样能跑就留着；另加两条手编的：从 `AssetReader` 拼出来的那个读口交给显示几何，一个方块出十二个三角形、十二条线；单位那一条说明不对 = 读不懂。
9. 守卫的两条。
10. 第九刀、第十刀的测试原样通过。

**老的测试的去留**【统筹】：测显示在上一代工件上的那几个文件（`workpiece-scene-source.test.ts`、`workpiece-mirror.test.ts`、`workpiece-knife6b-source.test.ts`），照上面的条目在新的线上重写，旧的删掉。别的文件里顺带用到显示的：能改成不用就改；改不了的那几条删掉。删了哪些、各是什么理由，施工记录里一条一行。拿不准的不删，列出来报。

### 4. 量（数写进施工记录；代价是指导意见，不写成量时间的测试）

新脚本 `scripts/scene-drag-measure.mts`：

- 甲：一个定义里五千个部件，摆着十来种形状。每帧 = 一条命令挪全部五千个、发布、假引擎 `sync`。量每帧多久，分三段：写和发布；显示算「哪几份要重拿」；假引擎拉。
- 乙：一个定义里十万个部件，每帧只挪一个。同样三段。

### 这一刀不做、记着的

- 硬表面的形状怎么画、带对称的那一半怎么算出来、贴图和颜色过引擎的接口、拾取：归各个部门（自由建模、硬表面、画画），后面的刀。
- 【11-23，user 1.478 之后】这一刀里「显示几何」是自由建模这个部门的东西，上游那一头是公共的。这一刀照现在写死自由建模一种，不为它抽象；硬表面来的时候收成「部门交的能画的样子」。
- 层的眼睛住在哪：没定。
- 镜头剪枝、坐标架、一份形状只补改过的面：引擎那一刀和建模内核那几刀。
- 上一代的工件、撤销库、手势库：这一刀不改不删。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. `PlaceIndex.apply` 交回变了的边（第 1 节；测试第 1 条）。
2. 显示几何换读口；上游那一头搬过来（第 2 节；测试第 2、3、5、6、7、8 条）。这一段做完显示不再踩上一代，留给它的那份上一代的走法删掉。
3. 随机走和三个假引擎（测试第 4 条）；守卫；老的测试的去留。
4. 量甲、乙（第 4 节）；`npm test`；`ai-docs/20261121-old-code-under-new-line.md` 里划掉这一刀退掉的行；施工记录。**做完停下来报。**

## 第十二刀：引用这一组服务——它用到的全部、谁在用它、家当和孤儿（上限 60 分钟，user 1.476 给的；到 90 分钟还没完，停下来报做到第几小段）

> 统筹 11-23 凌晨写（Claude Fable 5.2）。**第十一刀做完、统筹看过之后才发；没发之前不许照做。** 写之前这一段里读过：`lib/asset-workpiece/refs.ts` 全文、`index.ts` 里读引用和 `repoint` 的那几段；蓝本 `20261119-two-kinds-of-data-definition.md` 第五节（依赖图只认 GUID；谁指着谁、哪一种、几次；读法；找不到的原样留着）、`20261118-take-and-offer-design3.md` 3.8（谁在用它、强制删）、定义图稿「清孤儿」那一行；第十刀的定义（`PlaceIndex`）。**第十刀、第十一刀实际做出来的口和这一页用的对不上：以代码为准，写进「和这一页不一样的地方」；对不上到没法照做就停下来报。**
> user 定的：一处断一处修、找不到的引用原样留着、程序不替人选（蓝本）；删一样东西不连坐（1.292）；中间层分两族、开这一刀（1.475、1.476）。**标【统筹】的是统筹定的默认。**
> 规矩照旧：两句话顶着就停下来报；测试只用公开的面；每个提交之前 `npm run test:changed`，每个提交整套是绿的；做完跑一次 `npm test`；施工记录里有「和这一页不一样的地方」一栏。不碰画画内核那份拷贝、老的 app、上一代的三个库、底盘和 asset 那一层。

**这一刀在哪**

中间层共用的那一套里的第三、第六样：引用和「谁在用它」、家当和孤儿。底下有两样原料：asset 那一层不分种类的「谁指着谁、几次」（`reader.refs`，随写随准），走法的 `partsOf`（一样东西的部件各摆着谁，现读）。这一刀把它们合成应用层能直接问的几句话，另加三条命令。

> **【11-23 统筹重读时改的，没发之前】原来写的是拿第十刀的 `PlaceIndex` 来分「摆」和「提到」。不行**：`PlaceIndex` 只吃发布（第十刀定的），`reader.refs` 随写随准，一步开着时这两样不是同一刻的样子，「总次数减摆的次数」会算错、能算出负数。改成两个数都现读（下面「次数怎么分」）。`Dependencies` 不拿 `PlaceIndex`，也不给 `PlaceIndex` 加 `count`。「哪一种」照蓝本由懂的人答：部件归走法，这个库只经 `partsOf` 问，不自己认 `parts` 这个键。

**做完是什么样**

- 能问：一样东西直接用到谁（分「摆」和「提到」）、谁直接在用它、它用到的全部、这份文件里的家当、从给定的根走不到的孤儿。
- 能做：删几样东西（不连坐）、整批改指（替换）。都是命令，能撤销。
- 新库 `lib/dependency/`【统筹】；它不留任何东西，问的时候现算。
- **【11-23 05:3x 统筹补的，小弟问的】`lib/dependency` 进新的线的名单**（户口守卫里的 `LINE` 加一行；登记册规矩第 2 条和变动记录各加一行）。它往外只指向线里的出口，线外没有文件 import 它，所以没有新的一处翻译层，登记册那张表不变。原来这一页漏写了「进名单」。

### 1. 读法（`lib/dependency/index.ts`）

它认识的东西：一样东西（GUID）、用（摆、提到）、次数、根。它只读。

```ts
import type { AssetReader, Guid } from "../asset-workpiece/index.ts";
import { partsOf } from "../expansion/index.ts";

/** 哪一种用法。place = 它的一个部件摆着那样东西；mention = 它的 JSON 里别的地方指着那样东西。 */
export type UseKind = "place" | "mention";
export interface Use { readonly guid: Guid; readonly kind: UseKind; readonly count: number }

/** 谁在用谁。自己不留东西：每一问现读 reader.refs 和 partsOf。一步开着时问 = 那一刻的样子。 */
export class Dependencies {
  constructor(reader: AssetReader);
  /** 它直接用到的（照 guid、再照种类排）。指着不在的东西也列着。 */
  uses(guid: Guid): readonly Use[];
  /** 直接在用它的（同样排法）。 */
  usedBy(guid: Guid): readonly Use[];
  /** 它用到的全部：一层一层走到底（两种用法都走），不含它自己，绕回来不死循环，不在的东西也列着（到它为止）。照 guid 排。 */
  closure(guid: Guid): readonly Guid[];
  /** 家当：这份文件里每一样东西，和它被几样别的东西直接用着（照 guid 排）。 */
  inventory(): readonly { readonly guid: Guid; readonly type: string; readonly users: number }[];
  /** 孤儿：从 roots 出发（两种用法都走）走不到的东西（照 guid 排）。roots 里不在的不管。
   *  **从头数**：不用 reader.refs，把每样东西的 JSON 现翻一遍（破坏性的动作之前不信跟着变动维护的那一份）。 */
  orphans(roots: Iterable<Guid>): readonly Guid[];
}
```

- 次数怎么分：一对（甲、乙）。总次数 = `reader.refs.from(甲)` 里乙那一行。摆的次数 = `partsOf(reader, 甲)` 里 `of` 指着乙的项数，现读；甲的 `parts` 认不出 = 0（照蓝本：认不出的 `parts` 是一个普通的 property，里面的引用都算「提到」）。提到的次数 = 总次数 − 摆的次数。两个数是同一刻读的，一步开着时也对得上；减出负数 = 这个库自己的错，抛。
- `usedBy(乙)`：`reader.refs.to(乙)` 交出指着乙的每一样甲和总次数；对每一样甲照上一条分。
- 什么算根，这个库不定：由问的人给（场景、素材架那些以后才定）。
- `orphans` 从头数时什么算引用：照 asset 那一层的写法（恰好一个键 `ref`、值是字符串的对象，任何深度；头三个保留的键不算）。这句话已经在 asset 那一层写过一遍；这里再写一遍是有意的（两份互相对账，测试第 3 条）。
- 引用关系表的账坏着时 `uses` / `usedBy` / `closure` / `inventory` 会抛（`reader.refs` 抛的原样出去）；`orphans` 不受影响。不为它加别的东西（user 1.464）。
- 代价（指导意见）：`uses(甲)` 随甲的引用数加甲的部件数；`usedBy(乙)` 随指着乙的东西数，加这些东西各自的部件数（一个房间摆了十万样东西，问其中一把椅子谁在用 = 把房间那张清单读一遍）；`closure` 随走到的东西数（不分种类，不读部件）；`inventory` 随东西的个数（只数几样东西在用它，不分种类）；`orphans` 随整份文件。这几句是给面板问的，不放进每帧的路上；每帧要用的问 `PlaceIndex`。

### 2. 三条命令（`lib/dependency/commands.ts`）

```ts
/** 登记进命令表。 */
export function registerDependencyCommands(table: CommandTable<AssetWriter>): void;
```

| 命令 | 参数 | 做什么 |
|---|---|---|
| `asset.remove` | `guids` | 删这几样东西。不连坐：它们用到的东西不动；用着它们的地方原样留着，变成找不到 |
| `asset.repoint` | `map`（旧 guid → 新 guid）、`within?`（guid 的清单） | 整批改指：把指着旧的都改成指着新的；给了 `within` = 只改这几样东西身上的 |
| `asset.removeOrphans` | `guids` | 和 `asset.remove` 一样，名字不同（历史里看得出这一步是清孤儿）。**删哪些由参数写死**：界面先问 `orphans`、人勾了，再发命令；命令自己不重新算谁是孤儿 |

- 每条先查后做，不对就抛、什么都没写。**【11-23 05:2x 统筹改的，小弟问的】必须在的**：`asset.remove` / `asset.removeOrphans` 的 `guids`；`asset.repoint` 的 `within`；`map` 里的新 guid。**可以不在的**：`map` 里的旧 guid——把指着已经不在的东西的引用改指到一样在的东西上，是这条命令的正经用法（一处断一处修）；原来写的「有一个 guid 不在 = 抛」把它也拦了，是统筹写粗了。旧 guid 的样子照旧要查。`map` 是空的、旧的和新的是同一个、同一个旧的出现两次：抛。
- 强制删 = 界面先问 `usedBy` 给人看，再发 `asset.remove`；这个库不拦「还被用着」。

### 3. 测试（只用公开的面；这些是去攻的，写成几条你定）

1. 对笨办法：测试里自己写「把每样东西的 JSON 翻一遍数引用、数部件」，`uses`、`usedBy`、`closure`、`inventory` 逐样一样。样本：摆着的、提到的（材质、层）、部件盖的 property 里又提到别的、同一样东西又摆又提到、指着不在的、互相指着的、自己指自己。
2. 随机走（第十刀的命令加这一刀的三条，加撤销、重做、取消、预演几帧），每一步之后同第 1 条对；**一步开着的中间也对**（每条命令写完还没落定的那一刻、预演的每一帧之后）：这时 `uses`、`usedBy` 和笨办法一样，没有负数。
3. `orphans` 和「`inventory` 里从根走不到的」两条路算出来一样；故意让一处引用只有其中一条路看得见（比如根是不在的东西），两边各自的说法对。
4. 三条命令各一组：做了什么；撤销、重做；`checkCommand`；有一个 guid 不在 = 抛、什么都没写。删了一样被用着的东西之后：用它的地方还在、`uses` 里还列着它、`reader.has` 是 false。
5. `asset.repoint` 之后「摆」和「提到」的次数各自对；`within` 只改给的那几样。
6. 守卫：`lib/dependency/` 里不是测试的文件，出了自己文件夹只许：`import type` asset 那一层和撤销库的出口；从走法的出口只许拿 `partsOf`。读的那个文件里不许出现 `WritePass`、`PlaceIndex`、`"parts"` 这个字面量。
7. 前三刀的测试原样通过。

### 这一刀不做、记着的

- 口岸的「谁在用它」要扫项目里别的文件：口岸那一刀。
- 素材架、什么算根：没定。
- 「不在的样子」里「还在装」那一种：多文件和口岸之后才有。
- 带种类的引用除了「摆」以外的种类：现在只有两种，用到再加。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. `Dependencies` 的五个读法（第 1 节；测试第 1、3、6 条）。
2. 三条命令（第 2 节；测试第 4、5 条）。
3. 随机走（测试第 2 条）；`npm test`；施工记录。**做完停下来报。**

## （作废，11-23 上午；以下面「第十三刀（改）」那一节为准）第十三刀：依赖图做成一张（乙的第一刀）——部件图和「提到」记在一处，只跟着发布走；做到一半另外现读（上限 60 分钟，user 1.502 给的；到 90 分钟还没完，停下来报做到第几小段）

> 统筹 11-23 上午写（Claude Fable 5.2）。user 1.502：「如果只是摆着谁，只是部件的话，那个不叫依赖图，应该叫部件图。那么乙就可以做。然后每刀一个小时做。」
> 写之前这一段里读过：`lib/expansion/` 全部六个文件、`lib/dependency/` 两个文件、`lib/asset-workpiece/refs.ts` 全文和 `index.ts` 里喂引用表、规矩、发布的那几处、`lib/undo/json.ts` 文件头和倒回去那一段、`src/workpiece-view/scene-source.ts` 用索引和听发布的那两段；蓝本 `20261119-two-kinds-of-data-definition.md` 第五节；`20261123-knife13-who-places-whom-options.md`。
> **词（user 定的）**：**部件图** = 只有「谁摆着谁」的那一张。**依赖图** = 部件图加上「提到」（后半句是统筹的读法）。**定义图** = 存着的数据本身。代码注释和施工记录里只用这三个词，不写「摆放索引」「引用账」。
> **标【统筹】的是统筹定的默认。** 规矩照旧：两句话顶着就停下来报；测试只用公开的面；每个提交之前 `npm run test:changed`，每个提交整套是绿的；做完跑一次 `npm test`；施工记录里有「和这一页不一样的地方」一栏。不碰画画内核那份拷贝、老的 app、上一代的三个库。**这一刀不碰 `lib/undo`、`lib/asset-workpiece`、`lib/catsup-file`**（底层那份引用表退役是下一刀的事）。**做完停下来报，不接下一刀。**

**这一刀在哪**

线以下。现在「谁摆着谁」有六处各算一遍，各是不同时刻的样子（那一页第一节的表）；昨晚三次错都出在这。这一刀把它收成设计里的那一张依赖图，中间这一层的人都改成问它。底层那份随写随准的引用表这一刀不拆，只是中间这一层不再读它。

**做完是什么样**

- 新的一张依赖图。它记：每样东西的每个部件摆着谁、这个部件别的地方提到谁；每样东西在部件以外的地方提到谁；反过来各被谁摆着、被谁提到、几次。
- **它只在一处被喂：每次发布。** 它答的永远是「发布出去的样子」。
- 要问「这一刻」（一步开着、还没发布）时：用它的 `now(c)`，这一步碰过的东西当场重读，别的照图。`now` 不往图里写。
- 部件的规矩、显示、第十二刀的问法都改成问它。`PlaceIndex` 删掉。显示不再自己留一份。
- 中间这一层（`lib/expansion`、`lib/dependency`、`src/workpiece-view`）不是测试的文件里不再出现 `.refs`、`rebuildRefs`、`RefsBrokenError`。
- **验收的一条**：第十二刀记成待办的那条原样随机走（不调 `rebuildRefs()`）改成问依赖图，转绿。底层那个毛病（总账第四节第 90 条）的顺序在随机走里照走。

### 1. 依赖图（新文件 `lib/expansion/graph.ts`【统筹：住在认识部件的这一层，所以「哪一种」由它自己答，底层不用知道有「摆」】）

```ts
import type { AssetChanges, AssetReader, Guid } from "../asset-workpiece/index.ts";

export type UseKind = "place" | "mention";
export interface Use { readonly guid: Guid; readonly kind: UseKind; readonly count: number }
export interface PlaceEdge { readonly owner: Guid; readonly of: Guid }

/** 读法。依赖图自己（发布出去的样子）和 now(c) 交回的那个（这一刻）都是它。 */
export interface GraphReads {
  // —— 部件图：只有「摆」——
  /** owner 的部件直接摆着的东西（去过重，照 guid 排）。parts 认不出 = 空的。 */
  places(owner: Guid): readonly Guid[];
  /** 直接摆着 of 的那些东西（去过重，照 guid 排）。 */
  placedBy(of: Guid): readonly Guid[];
  /** 从 from 顺着「摆」走不走得到 to（from 自己不算；经过不在的东西的那一枝到此为止）。 */
  reaches(from: Guid, to: Guid): boolean;
  // —— 依赖图：摆 + 提到 ——
  /** 它直接用到的（照 guid 排；同一样东西摆在前、提到在后；次数是 0 的不列）。指着不在的东西也列着。 */
  uses(guid: Guid): readonly Use[];
  /** 直接在用它的（同样排法）。 */
  usedBy(guid: Guid): readonly Use[];
  /** 它用到的全部：一层一层走到底（两种都走），不含它自己，绕回来不死循环，不在的也列着（到它为止）。照 guid 排。 */
  closure(guid: Guid): readonly Guid[];
  /** 几样别的东西直接用着它（自己用自己不算）。 */
  userCount(guid: Guid): number;
}

export class DependencyGraph implements GraphReads {
  constructor();
  /** 接上一份工件：从头算一遍，并且自己去听它的发布。只许接一次；没接之前读 = 抛。 */
  attach(src: { readonly reader: AssetReader; onChanges(fn: (c: AssetChanges) => void): () => void }): void;
  /** 不再听。 */
  dispose(): void;
  /** 从头算一遍（load 进来东西之后、怀疑它不对时）。算完叫一遍 onApplied 的人（两个参数都是 null）。 */
  rebuild(): void;
  /** 每次补齐之后叫，照登记的先后。c = 那一次发布的清单；edges = 那一次里「摆」变了的边（一对只出现一次，可以多报不许漏）。
   *  两个都是 null = 从头算过，听的人自己全部重来。它里面抛了 = 接住、记在 fault 上，别人照叫（照底层订阅的规矩）。 */
  onApplied(fn: (c: AssetChanges | null, edges: readonly PlaceEdge[] | null) => void): () => void;
  /** 这一刻的读法。c = 这一步到现在变了什么（落定前交给规矩的那一份）。这一步碰过的东西当场重读，别的照图。
   *  **不改图。** 用完就扔；c 之后又有人写了，这一个作废（不查）。 */
  now(c: AssetChanges): GraphReads;
  /** 不接工件、只照现在的样子算一份读法（规矩的「从头查」用）。 */
  static scan(reader: AssetReader): GraphReads;
  // …GraphReads 的七个读法：答「发布出去的样子」
}
```

**没有公开的 `apply`。** 补齐只在它自己听发布的那一下做。这是「只有一处喂」的硬保证：别人想喂也没有口。

**存法**【统筹；对规模敏感，照这个做】：

```
每样有引用的东西一条：
  parts     部件的 guid → { of: 它摆的是谁；mentions: 这一项里除了 of 之外的引用，照出现的先后，可以重复 }
  extra     一张 parts 里 guid 重了的那几项（规矩不许，打开文件时可能有）：另记，照样算进两种次数；
            这样东西再有逐项的写 = 整条重读（照 PlaceIndex 现在的做法）
  own       parts 以外的地方提到谁 → 几次
  unreadable   parts 认不出：它没有部件；那一格当普通的 property，里面的引用全算进 own
反过来一张：被用的 → 用它的 → { place 几次；mention 几次 }
```

- 什么算引用：恰好一个键 `ref`、值是字符串的对象，任何深度；最上面头三个保留的键（`_type`、`_etag`、`_timestamp`）不算。和底层那一份、第十二刀 `orphans` 里那一份是同一句话。
- 部件的 `of` 是「摆」。这一项里别的地方的引用（`override` 里的、别的键里的）是「提到」。parts 以外的引用是「提到」。
- 旧值都是它自己留的：删部件、换摆的是谁、换掉 `override` 里指着的材质，都从这一条里查原来是谁，不向读的面要旧值。

**照一次发布补齐**（清单里每样东西 X，只看它的 `json` 那一栏）：

| 清单里 X 的 JSON 有什么 | 做什么 |
|---|---|
| 整份（地址是空的：加进来、没了、整份换） | X 这一条整个重读 |
| 落在 `parts` 本身（整张换、加这个键、删这个键），或者按 guid 认不出是哪一项 | `parts` 整张重读 |
| 落在 `parts` 里某几项的里面（这一项本身、它的 `of`、它的 `override` 或者 `override` 里面任何深度、它别的键） | 只重读这几项（读不到 = 没了；读到认不出的一项 = 整张重读） |
| 落在 `parts` 以外（第一步不是 `parts`，也不是头三个保留的键） | `own` 重数：把这份 JSON 除了 `parts` 那一格以外的全翻一遍 |
| 只有头三个保留的键 | 不管 |

- **和 `PlaceIndex` 现在的判法不一样的一处**：它只认「这一项本身、它的 `of`、`override` 这个键本身」，`override` 里面更深的写它当成不相干。依赖图要记 `override` 里的提到，所以凡是落在一项里面的写，这一项都重读。
- 同一份清单补两次和补一次一样。
- 交回的边：owner 的部件摆 of 的次数这一次动过的那几对（第十一刀定的那个意思，原样）。
- 代价（指导意见）：随清单里提到的部件数，加上被写过 parts 以外的那几样东西各自「除了 parts 之外」的大小；整张重读随那一张的长度。不随全部东西。

**`now(c)`**：

- 这一步碰过的 = `c.assets` 里 `json` 那一栏不空的每样东西。
- 对它们：第一次用到时当场把整份重读成上面那样的一条，留在这个读法里（不进图）。
- 正着问（`places`、`uses`、`closure`、`reaches` 走的每一步）：问的是碰过的 = 用现读的；不是 = 照图。
- 反着问（`placedBy`、`usedBy`、`userCount`）：图里的，去掉碰过的那几样在图里的那几笔，加上它们现读的那几笔。第一次反着问时把碰过的全部读完。
- 代价（指导意见）：随这一步碰过的东西各自整份的大小。和第十刀的规矩现在的价一样（它已经把碰过的东西的 parts 整张读一遍）。
- **为什么不往图里补**：没发过帧就取消时底层什么都不发布，补进去的回不来（第十刀卡住的那一次）。所以图只吃发布；这一刻的样子现算现扔。这一处和蓝本的字面不一样（蓝本写依赖图在一步开着时也准、读之前先补齐），user 1.502 说乙可以做，统筹照同意算。

### 2. 改用法

**部件的规矩**（`lib/expansion/part-rules.ts`）：`partRules(graph: DependencyGraph)`。

- 「不许摆出圈」落定时：`const v = graph.now(c)`；对这一步 `parts` 被写过的每样东西 g 问 `v.reaches(g, g)`。不再自己现读、自己拼。
- 从头查（`c === null`）：`DependencyGraph.scan(r)`，对每样有部件的东西问。
- 「部件的 guid 不重」不变。

**显示**（`src/workpiece-view/scene-source.ts`）：

- 构造多收一张图：`new AssetSceneSource(src, graph, root, eye?, opts?)`【统筹：参数的先后你定】。它不再 `new` 任何索引，不再直接听 `src.onChanges`，改成听 `graph.onApplied`。
- 收到 `(c, edges)`：照第十一刀那张表算两组，`edges` 就用交来的。收到 `(null, null)`：对以前的任何号答「说不清」（原来 `reset()` 做的事）。`reset()` 这个公开的口拿掉：从头算由 `graph.rebuild()` 发起。
- 「往上问」「往下走」改问图的 `placedBy`、`places`。
- 层的眼睛那一半（`eyesChanged`）不变。
- 它拿到的是图的读法和订阅，没有别的。

**第十二刀的问法**（`lib/dependency/index.ts`）：`new Dependencies(reader, graph)`。

- `uses`、`usedBy`、`closure`、`inventory` 改成问图。**它们答的是「发布出去的样子」**；一步开着时要这一刻的，调用的人用 `graph.now(c)`。
- `orphans` 不变：照旧从头数，不问图。
- 第十二刀「减出负数分两种说」的那两句跟着没了（那条路不再读底层的引用表）。图自己发现次数对不上（比如要减的那一笔不在）= 抛，写「依赖图自己的错」。
- `lib/dependency/commands.ts` 这一刀不动。`asset.repoint` 不给范围时照旧走底层（下一刀改）。

**删**：`lib/expansion/place-index.ts`；`lib/expansion/index.ts` 的出口上拿掉 `PlaceIndex`，加上依赖图的那几样。`partsHit` 要是还有人用就搬进 `parts-read.ts`，没人用就删。

**守卫**：

- `lib/expansion`、`lib/dependency`、`src/workpiece-view` 里不是测试的文件：不许出现 `.refs`、`rebuildRefs`、`RefsBrokenError`、`PlaceIndex`。`lib/dependency/commands.ts` 的 `w.repoint(p, map, within)` 不算（它没有碰那三个名字）。
- `lib/dependency` 出自己文件夹：`import type` asset 那一层和撤销库的出口；从走法的出口只许拿依赖图的那几样类型。原来「只许拿 `partsOf`」那一条换成这一条。
- 显示那个文件夹出文件夹的 import 行数照实重新钉。
- `new DependencyGraph(` 只许出现在测试和夹具里（这一刀还没有真的 app 用它）【统筹】。

### 3. 测试（只用公开的面；这些是去攻的，写成几条你定）

笨办法 = 测试里自己写的：把每样东西的 JSON 翻一遍，数部件的 `of`（摆）、数别的引用（提到）。

1. **发布之后对笨办法**。随机走合用第十、十一、十二刀已有的走法（七条部件命令、三条引用的命令、直接改 JSON、加删东西、撤销、重做、预演几帧后落定或取消、被规矩拒的一步、一步里改了又改回原值），**另加两种顺序**：一步里新建或复制一样东西 → 改它里面的一处引用 → 删掉它；手势里跑成几条命令之后再跑一条失败的。每次发布之后，图的七个读法逐样等于笨办法。**全程不调 `rebuildRefs()`。** 第十二刀记成待办的那条原样随机走改成这一条，要绿。
2. **`now(c)` 对笨办法**。每条命令写完还没落定的那一刻、预演的每一帧之后、被规矩拒了之后、一条命令失败退回去之后：`now` 的七个读法逐样等于笨办法在那一刻的答案。问之前抄一份图的全部答案，问之后再比：图没变。
3. **取消**。没发过帧就取消：图和这一步开始之前逐样一样，也等于笨办法。发过几帧再取消：等于笨办法。
4. **变了的边**。发布前后各抄一份「谁摆着谁、几次」比出差，差里的每一对都在 `onApplied` 交来的边里（第十一刀第 1 条搬过来）。
5. **`override` 里的提到**。部件盖的 property 里指着一种材质：`uses(owner)` 里有「提到那种材质」；把它换成另一种 → 跟上；删掉这一项 → 没了；整张 `parts` 换掉 → 对。这一条攻的是上面「和 `PlaceIndex` 不一样的一处」。
6. **认不出的 parts**。换成不是数组的：它没有部件，里面的引用全算提到；再换回来：对。
7. **只有一处喂**。图上没有公开的补齐的口（测试里照名字查出口）。两张图接同一份工件，走同样的步，逐样一样。`attach` 第二次 = 抛；没 `attach` 就读 = 抛。
8. **听的人抛了**：记在 `fault` 上，别的听的人照叫，图自己照常。
9. **显示**：第十一刀的测试（含三个假引擎的随机走）原样过，只改怎么造显示。`graph.rebuild()` 之后显示对以前的号答「说不清」。
10. **第十二刀的测试**：`uses`、`usedBy`、`closure`、`inventory` 改成对「发布出去的样子」；原来「一步开着的中间也对」那一句改成对 `graph.now(c)`（并进上面第 2 条也行）。「分两种说」那几条删。`orphans`、三条命令的测试不变。
11. **规矩**：第十刀的测试原样过，只改怎么造规矩。
12. 守卫的那几条。前面各刀别的测试原样过。

**老测试的去留**【统筹】：`test/place-index.test.ts` 改成测依赖图（同样的断言），改名你定。别的能改成不用 `PlaceIndex` 就改。删了哪些、各是什么理由，施工记录里一条一行。拿不准的不删，列出来报。

### 4. 量（数写进施工记录；代价是指导意见，不写成量时间的测试）

`scripts/scene-drag-measure.mts` 的甲（五千个部件每帧全挪）、乙（十万个部件每帧挪一个）再量一遍，和第十一刀的数并排写：写和发布；图补齐；显示算要重拿哪几份；假引擎拉。图补齐那一段单列。

### 这一刀不做、记着的

- 底层的引用表、当场通知、`rebuildRefs()`、`RefsBrokenError`：下一刀（乙的第二刀）。
- `asset.repoint` 不给范围时照旧问底层那份引用表：下一刀改。所以这一刀做完，那条命令还踩着底层那个毛病。
- asset 那一层公开「这一步到现在变了什么」的口：这一刀用不到（规矩落定前本来就拿得到那份清单）。
- 部件的命令每条把主人的整张清单认一遍（欠账页省 9）：不动。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. 依赖图本体：存法、`attach` / `rebuild` / 照发布补齐 / `onApplied`、七个读法、`scan`（第 1 节；测试第 1、4、5、6、7、8 条）。这一段 `PlaceIndex` 还留着，别人还没换。
2. `now(c)`（测试第 2、3 条）。
3. 改用法：规矩、显示、第十二刀的问法；删 `PlaceIndex`；守卫（第 2 节；测试第 9、10、11、12 条）。
4. 量；`npm test`；施工记录。**做完停下来报，不接下一刀。**

## 第十五刀：工件不认识引用——数据的差归底层和工件，引用的差归管引用的模块；删旧的口；削算差

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-23 下午。user 1.539：「重新分的层：底层和工件只说数据的话。那么重新做吧。严格的按照单一职责和无知原理好好做一下」。**上限 60 分钟**（user 没另给，照 1.502 每刀一个小时）。做完停下来报，不接下一刀。
> **这一刀改的是上一刀放错层的东西，错在定义，不在施工。** 11-20 定过「管引用的模块是听变动清单的，工件和原子不懂它」（总账 2.306、2.307）；第十四刀的定义让工件去算引用的差，违反了这一条。user 1.536：「关键是工件不应该知道引用啊。」

**两条原则（user 定的）**

- **单一职责**：一件事只有一个地方说。
- **无知**：每一层只用自己认识的词；下面一层不知道上面一层有什么、要什么。
- **每一个模块可以交它这一层认识的差**（user 1.540 拍的）：容器交数据的差；工件把它分到每样东西上；管引用的模块交引用的差；部件图交「摆变了的边」。

**每一层认识什么词**

| 层 | 认识的词 | 不认识的 |
|---|---|---|
| 容器和撤销（`lib/undo`） | 名字、值、路、写、一步、发布、差（加、删、换） | 一样东西、引用、部件 |
| 工件（`lib/asset-workpiece`） | 一样东西（GUID）、类型、JSON、表、字节、保留的键、戳、规矩、门、变动清单 | **引用**、部件 |
| 管引用的模块（`lib/dependency`） | 引用、指着、次数、改指、孤儿 | 部件、摆 |
| 部件（`lib/expansion`） | 部件、of、摆、认不认得出、主人 | — |

**差是什么**

- **数据的差**（底层出，工件转手）：这一段里所有的写净下来的结果，三种——**加**（这一处原来没有）、**删**（这一处现在没有）、**换**（这一处从甲变成乙）。它是净的（写了又写回不算；同一处写几次只说头尾），带着「原来是什么」。它里面没有任何意思。
- **引用的差**（管引用的模块翻）：椅子减一次、桌子加一次。只有管引用的模块认识什么是引用。

```
容器和撤销 ──数据的差──▶ 工件（只转手：分到每样东西上、去掉保留的键）
                              │ 变动清单：哪里写过 + 数据的差（有人要才算）
                              ▼
                     管引用的模块：数据的差 → 引用的差（同一份清单只翻一次）
                              ├──▶ 依赖图
                              └──▶ 部件图（只挑「某个部件的 of」那一种）──▶ 显示
```

**拖动一帧里，每个被写的项被读几遍（做完之后应该是这样）**

| 环节 | 读什么 | 几遍 |
|---|---|---|
| 底层出数据的差（有人要才算） | 被写的那一格前后两个值 | 一遍 |
| 管引用的模块翻 | 上一行交来的那两个值里有没有引用 | 同一遍里 |
| 依赖图、部件图 | 翻好的差（挪位置时是空的） | 不读 |
| 部件上「哪些主人变了」 | 写的位置，一批看一次 | 不读 |
| 规矩（只在落定时） | 同上 | 不读 |
| 显示 | 被挪的部件现在的位置 | 一遍 |

### 1. 工件：`refs` 那一栏换成数据的差；和引用有关的全部搬走

```ts
// lib/asset-workpiece
export interface AssetChange {
  // json、tables、tablesAdded、tablesRemoved、notes、blob、stamped：不动
  /** 它那份 JSON 这一段里每一处真变了的地方：加（before 是 undefined）、删（after 是 undefined）、换。
   *  路从这份 JSON 的根起；头三个保留的键上的不交。规矩同底层的 JsonChange.diff（它就是那一个，换了个起点）。
   *  **有人叫才算。** 只在拿到这份清单的那一下能叫（之后写过、发布过 = 抛）；before 只在 visit 那一下里能读。 */
  jsonDiff(visit: JsonDiffVisit): void;
}
/** 保留的键（工件自己的词）。管引用的模块数引用时要跳过它们。 */
export const RESERVED_KEYS: ReadonlySet<string>;
```

- 三种清单（发布的、规矩拿到的「这一步开头到现在」、`unpublished()`）上都有 `jsonDiff`；没人叫就一点不花。
- **从工件里拿掉**（搬到第 2 节，或者第 3 节删）：`AssetChange.refs`、`RefChange`、`eachRefIn`、`refChangesOf`、`isRef`、`rewriteDoc` / `rewriteRefs`、写的面上的 `repoint`；`refs.ts` 这个文件最后不在了，`RESERVED` 搬进 `index.ts` 改叫 `RESERVED_KEYS`。

### 2. 管引用的模块：什么是引用，只在这里说（`lib/dependency/refs.ts`，新文件）

```ts
/** 一个引用 = 恰好一个键 ref、值是字符串的字典。全仓只有这一处说。 */
export function isRef(v: unknown): v is { readonly ref: Guid };
/** 一份 JSON 里的每一个引用（任何深度；头三个保留的键不算）。 */
export function eachRefIn(doc: AssetDoc | undefined, f: (target: Guid) => void): void;
/** 一处引用的增减（意思同上一刀：at = 走得到的那一段路，exact = at 正好是引用所在的那一格）。 */
export interface RefChange { readonly at: JsonPath; readonly exact: boolean; readonly target: Guid; readonly d: 1 | -1 }
/** 一份清单里每样东西的引用加了哪些、减了哪些：把每样东西的 jsonDiff 翻一遍。
 *  同一份清单只翻一次（记在这份清单上，再叫交同一份）；第一次叫要在拿到清单的那一下。 */
export function refChanges(c: AssetChanges): ReadonlyMap<Guid, readonly RefChange[]>;
/** 把一个值里指着 map 里旧的那些引用换成新的；没有要换的 = 交回原来那个值本身。 */
export function rewriteRefs(v: Json, map: ReadonlyMap<Guid, Guid>): Json;
/** 整批改指：within 里每样东西，最上面哪个键里有要换的，就把那个键的值整个换成改好的；没有要换的不写。
 *  用的是工件普通的「放」。语义和原来工件上的 repoint 一样（within 里每样都必须在；交回改了几样东西）。 */
export function repoint(w: AssetWriter, pass: WritePass, map: ReadonlyMap<Guid, Guid>, within: Iterable<Guid>): number;
```

- 上一刀小弟处理的那种情况（引用被原地改：只换它里面 `ref` 那一格，或者往里加一个键、它不再是引用）照搬过来，那几条测试跟着搬。
- **依赖图**：每次发布用 `refChanges(c)`；`now()` 用 `refChanges(src.unpublished())`；从头数用 `eachRefIn`。
- **部件图**（`lib/expansion`）：同样从 `refChanges` 拿，只挑 `exact` 而且 `at` 正好是 `["parts", { by: "guid", is }, "of"]` 的；整行重数那一枝不变。`lib/expansion` 可以运行时 import `lib/dependency/refs.ts`（户口守卫跟着改）。
- **找孤儿**（`orphans`）：从头数照旧谁也不问，但「什么算引用」改用 `eachRefIn`，不再自己另写一份（要对账的是「从头数」和「照差补」，不是两份引用的写法）。
- **命令**：`asset.repoint` 和 `part-commands.ts` 里复制一组那一处改用这里的 `repoint`。`asset.repoint` 不给 `within` = 当场从头数出谁指着这些旧的（`eachRefIn` 把每样东西翻一遍），不问依赖图（统筹 639c8032，理由不变：改数据之前不信照差补的那一份）。旧的可以不在、新的必须在，不变。

### 3. 删旧的口（纯删）

- `lib/undo/json.ts`：`onWrite` 这个选项、`JsonWriteListener`、`fault` / `clearFault()`、`_inWrite`、为叫它留的那几处。文件头里讲 onWrite 的那一段换成一句指到 `diff`。
- 工件：`RefGraph`、读的面上的 `refs`（`RefsView`）、`rebuildRefs()`、`RefsBrokenError`、`refsFault`、`needRefs`、`RefCount`。`refs.ts` 整个文件。
- 第十二刀留的那条待办的重现测试（总账第四节第 90 条）删掉，换成第 5 节第 6 条。
- **守卫**：
  - `lib/asset-workpiece` 的源码（注释也算）里不许出现「引用」、整词 `ref`、`refs`、`repoint`。
  - `lib`、`src` 里不许再出现 `onWrite`、`RefGraph`、`rebuildRefs`、`RefsBrokenError`、`refsFault`、`reader.refs`。
  - `isRef` 的定义全仓只有 `lib/dependency/refs.ts` 一处。

### 4. 削算差（`lib/undo/json.ts` 的 `_diff`；`lib/expansion/parts-read.ts`）

数据的差改成有人叫才算之后，一次落定只算一遍（规矩那份清单没有人叫）。另外：

1. **走到一张清单，不把整张旧清单编索引。** 花的力气只随这一段里这张清单进、出、换掉的项数，加上被写到的项数；不随清单的长度。做法【统筹】：这张清单在这一段的账上没有行 = 原来的每一项就是现在的同一个对象，按现成的身份对照（`idIndex`）取现在的那一项当两边；账上有行 = 只给那几行涉及的项建对照。
2. **一批同样位置的写整批走。** 一条 `touched`（同一个 at、by、sub 的一批 ids）：公共的那一段路只走一次，每个 id 只做「取这一项、照 sub 走到那一格、比前后」；不为每个 id 建节点。只有同一个 id 被好几条 `touched` 碰到时才细分。
3. **不为每一处抄一份路。** 交给 visit 的 at 是底层自己的数组，只在 visit 那一下里有效，听的人要留就自己抄（现在唯一的听的人 `refChanges` 只在真记下一条引用时才抄）。写进 `JsonDiffVisit` 的说明里。
4. `partChanges` 对一条 `touched` 整批判一次（同一批的位置形状一样），只有判成要记项的才逐个取 id。

### 4½. 补：数值的写用覆盖，只有结构的写用差（13:1x；user 1.542 提的全局规则，统筹落成下面这样）

user：「如果列表的话，我们用差；但是如果数值的话，我看不出来用差的好处在哪里。能不能作为一个全局规则，就是数值的用覆盖？……比如说像移动啊什么，这种是用覆盖，就只有数据结构层面的用差。」

- **覆盖** = 只说「这一处被写过」，现在的值谁要谁自己读。重复说一遍、多说一遍都不坏事。**差** = 加、删、换，带原来的值；要一条不多一条不少。
- 表和字节的清单本来就是覆盖（只说哪几行、哪几块被写过）。这一条把 JSON 也对齐。

**落到底层**（`lib/undo/json.ts`）【统筹】：

- **纯数值** = 数、字符串、布尔、空，或者只装这些的数组（数组里可以再套数组，里面没有字典）。
- **数值的写** = 一格换下来的值和换上去的值都是纯数值。原来没有这一格、现在没有这一格都不算。
- 每一条 `touched` 多一个记号 `plain: boolean`：并进这一条的写全是数值的写 = true。只许从 true 变成 false，不许反过来（一处在这一段里只要有一下不是数值的写，它所在的那一条就是 false）。倒回去、撤销、重做照同一条规矩并。
- **`diff` 只交结构的差**：`plain` 的条目它不走、不比、不交。挪五千个部件的位置，`diff` 一处都不走。
- 代价：写的时候多看一眼换下来的和换上去的值里有没有字典（随那两个值的大小）。

**落到管引用的模块**（`lib/dependency/refs.ts`）：

```ts
/** 一样东西的引用在这一段里的变化：一串加减；或者 "recount" = 说不细，把这样东西那一行照现在的样子重数。 */
export function refChanges(c: AssetChanges, reader: AssetReader): ReadonlyMap<Guid, readonly RefChange[] | "recount">;
```

- 结构的差里数引用（before 里的减、after 里的加），照旧。
- **引用被原地改不细算**（上一刀那段往上看一层的 `ups` 不搬）。下面三种 = 这样东西交回 `"recount"`：
  1. 一条 `plain` 的 `touched`，它的路最后一步是 `ref` 这个键（只看路，不读值、不逐项看）；
  2. 结构的差里，一处的路最后一步是 `ref` 这个键；
  3. 结构的差里，一处是往字典里加一个键或者删一个键，而那个字典现在有 `ref` 这个键（用 `reader` 读它的上一层）。
- 可以多报 `"recount"`，不许漏。正常的改指（把整个 `{ ref }` 换成另一个、清单的项进出）走的是结构的差，不会落到 `"recount"`。
- **依赖图**看到 `"recount"`：把这样东西那一行拿掉，照 `eachRefIn(reader.doc(guid))` 重数。**部件图**看到它：和 `partChanges` 说 `"all"` 一样，整行重数。

**第 4 节跟着变**：第 1 条（走到一张清单不把整张旧清单编索引）照做——插删部件时会走到。第 2、3 条（一批整批走、不抄路）不用做了，`plain` 的条目整条跳过之后剩下的本来就少；顺手能做就做，不占时间。第 4 条（`partChanges` 一批判一次）照做。

**测试加三条**：`plain` 对不对（数值换数值 = true；加键、删键、值里有字典、同一处先数值后结构 = false；倒回去再写之后不会从 false 变回 true）；`diff` 不交 `plain` 的那几处，别的不变；原地改引用（只换 `ref` 那一格、往引用里加一个键、再删掉）= `"recount"`，重数之后两张图等于笨办法。

### 5. 测试（只用公开的面；这些是去攻的，写成几条你定）

1. 底层的数据的差：上一刀 `undo-json-diff.test.ts` 那几条原样过；加两种——十万项的清单只写一项、插删过的清单再写别的项，结果对。
2. 工件的 `jsonDiff`：等于底层那一份换了起点；保留的键从不交；过了那一下再叫 = 抛；没人叫时不算（给底层的 `diff` 套一个计数的壳来看）。
3. `refChanges` 对笨办法：每一种清单按「谁指着谁」加起来 = 起点和现在两次全文重数的差；`exact` 的那几条照 `at` 读得到那个引用；同一份清单叫两次交回同一个对象；引用被原地改的那几条。
4. `repoint`：原来工件上那几条测试搬过来原样过；`asset.repoint` 不给范围 = 从头数。
5. 两张图对笨办法（现成的）：`settled`、`now()` 任何时候等于笨办法。
6. 随机走里要有「一步里新建一样东西、改它里面的引用、再删掉它」和「一条命令失败退回去」。
7. 第 3 节的三条守卫。显示、第十、十二刀的测试改成新的接法之后原样的断言都过。

### 6. 量（数写进施工记录；代价是指导意见）

脚本 `scripts/scene-drag-measure.mts`，甲、乙，两种走法（每一下都落定；真的预演），和第十三刀（改）、第十四刀的数并排，三列。规矩关着再量一遍。写清每个数是哪一种走法。

### 这一刀不做、记着的

- 每样东西一个只在内存里、只增的号（user 1.535 让权衡过，没定）。
- 一张表重算也失败之后每次发布都再试一次。
- 表和字节的清单带数据的差。
- 谁来看 `fault`。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. 第 1、2 节（搬）+ 测试第 2、3、4、5 条。
2. 第 3 节（删、守卫）+ 测试第 6、7 条。
3. 第 4 节（削）+ 测试第 1 条。
4. 量、`npm test`、施工记录。**到 50 分钟还没到这一段：停下手上的，直接做这一段，照实写做到哪。**

碰到这一页没写的事，或者两句话顶着：停下来问统筹。**工件里还有这一页没列到的、认识引用的地方：停下来报，不自己判断留不留。**

## 第十六刀：算出来的表——身份表常在、每张表一本账、问到才刷新；删掉往上带原来的值那一套

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-23 下午。user 1.554「开始做」。设计 = `ai-docs/20261123-derived-data-design.md`（user 1.550–1.553）。**上限 60 分钟**，做完停下来报，不接下一刀。
> **和那一页有一处不一样（统筹定的，已告诉 user）**：那一页写「容器每写一行，前后各叫表一次」。读完 `json.ts` 之后改成：**容器每写一下，只在每张表的账上记一笔「写过哪里」；有人问表的时候，表才把账上的行重算。** 理由：写到一半时不跑任何别人的代码；撤销、退回、对调已经有一套「写过哪里」的账（`_tPub`），照它再记几本就行，不用给五种改到位的原子加接点；预演退回去重写的同一行只算一次。代价：表要自己记着每一行原来贡献了什么。

**user 定的（照做）**：孩子是 JSON 的数组，这是真相，不改。十万个部件是照毛病用的，不为它打洞；「随文件大小涨」指总的对象数，单个对象的孩子数线性可以，但不反复数。

**三类**（设计页）：表（问到的那一刻一定对）；规矩（落定前的门，问表）；事后的（显示，听发布）。

**拖动一帧里谁读什么（做完之后应该是这样）**

| 环节 | 读什么 | 几遍 |
|---|---|---|
| 命令找要改的部件 | 身份表里按身份取 | 不过清单 |
| 底层写 | 被写的那一格 | 一遍 |
| 底层记账 | 在每本账上记一笔 | 不读数据 |
| 依赖图 | 没人问就不动 | 不读 |
| 部件图（发布时刷新） | 账上的那几项，各一遍 | 一遍 |
| 规矩（落定时） | 问部件图 | 不读清单 |
| 显示 | 这一刀不动（同一种形状的位置表整张重拿） | 照旧 |

### 1. 底层容器（`lib/undo/json.ts`）

**1.1 身份表常在。** 带身份的清单的「身份 → 那一项」【统筹：记那一项的对象，不记位置】：

- `_ins`、`_del`、`_item` 当场跟着改（加、拿掉、换成新的对象），不再 `INDEX.delete(L)`。撤销、重做、退回走的也是这三个，不用另管。
- 整张清单是新对象（整个放进来、load）= 第一次用到时编一次，照旧。
- 位置：只有整项换、删项、插在某一项前面要用，用时在清单里找（一批一起找，一遍）。按身份走进一项里面写（`sub` 不空）不许找位置。倒着放的那几种用账上记的位置，不找。
- 不变量 5（字典里写到一个键、键名是某张清单用过的身份字段名 = 全部作废重编）照旧留着，它是兜底。
- `find` / `stepIn` / `_container` 都走这张表。

**1.2 游标：每张表一本「写过哪里」的账。**

```ts
/** 一本账：从开账（或者上一次 take）到现在，哪些名字的哪里被写过。 */
export interface JsonCursor {
  /** 交出来并清账。每个名字一串 JsonTouched（整个加、拿掉、换 = at 空的那一条；plain 照并的规矩）。没写过 = null。
   *  可以多报（写了又倒回去的也在），不许漏：放、插、删、回到记号、落定时倒回没变的名字、撤销、重做都要记到。load 不记。 */
  take(): ReadonlyMap<string, readonly JsonTouched[]> | null;
  close(): void;
}
// JsonStore
openCursor(): JsonCursor;
```

- 做法【统筹】：现在往 `_tPub` 记的每一处（`put` / `insert` / `delete` 末尾、`_rewindNames`、`swap`），同样往每本开着的账记一笔。收成一个小函数，别散着写。
- 账只会并（同一处再写不多一条），不会无限长。没有账开着 = 一点不多花。

**1.3 删（第 4 段做）**：`_diff`、`JsonChange.diff`、`JsonDiffVisit`、`trieOf`、`oldIndex`、`revocable`、`_gen`，`OldView` 里只给 `_diff` 用的那几个口（`_named` 要的留着）。`changes("unpublished")` 和核心的 `Step.unflushed()` 没人用了一起删。`plain` 留着。

### 2. 工件（`lib/asset-workpiece`）

```ts
export interface AssetCursor {
  /** 从开账（或者上一次 take）到现在，哪些东西的 JSON 的哪里被写过（保留的键上的不列）。没有 = null。 */
  take(): ReadonlyMap<Guid, readonly JsonTouched[]> | null;
  close(): void;
}
// AssetWorkpiece
cursor(): AssetCursor;
```

- 读的面上「找一项」就是现成的 `find(guid, ["parts", { by: "guid", is }])`，不加新口。
- 第 4 段删：`AssetChange.jsonDiff`、`unpublished()`。

### 3. 公共零件（新，`lib/derived/`；只许 import `lib/undo` 的类型）

```ts
/** 两头都能查的次数表：a → { b: 次数 }，b → { a: 次数 }。只记，不知道意思。 */
export class PairCounts<A, B> {
  bump(a: A, b: B, d: number): void;          // 掉到零以下 = 抛（表的毛病）
  from(a: A): ReadonlyMap<B, number> | undefined;
  to(b: B): ReadonlyMap<A, number> | undefined;
  clear(): void;
}
/** 一张表的看护（现在的 lib/dependency/derived.ts 搬过来，加上账）。问表之前叫 fresh()。 */
export class Derived<T> {
  constructor(who: string, take: () => T | null, apply: (t: T) => void, rebuild: () => void);
  /** 把账上的补进表。补的时候抛了 = 记下第一个错（fault）、从头重算；重算也抛 = 这张表读不了，fresh() 抛，直到下一次重算成。 */
  fresh(): void;
  /** 明着从头重算（load 之后）。抛了原样往外抛。 */
  rebuild(): void;
  readonly fault: { readonly error: unknown } | null;
}
```

两张图里重复的 `Rows` / `bump` / `overlay` / `Reads` 能并的并到这里。名字、里面怎么写你定，对外的意思照上面。

### 4. 管引用的模块（`lib/dependency`）

- `DependencyGraph(src)`，`src = { reader, cursor() }`。一张 `PairCounts<Guid, Guid>`（谁指着谁）。**行 = 一样东西。**
- 读法直接在图上：`uses / usedBy / closure / userCount`，每个读先 `fresh()`。**没有 `settled`、`now()` 两份了，只有这一刻。**
- 刷新：账上的每样东西 g，只要有一条不是 `plain` 的，或者有一条 `plain` 而路的最后一步是 `ref`（第十五刀 `refChanges` 里判 recount 的那一条搬过来）→ 这一行重数：减掉表里 g 那一行，照 `eachRefIn(reader.doc(g))` 加回去。g 不在了 = 减掉那一行。
- 删（第 4 段）：`refChanges`、`RefChange`、`RefRow`、`GraphSource.unpublished`。`isRef`、`eachRefIn`、`rewriteRefs`、`repoint`、`orphans`、三条命令不动。`inventory(reader, dep)`、`usesAt(dep, parts)`（去掉 `when`）跟着改。

### 5. 部件那一层（`lib/expansion`）

**5.1 部件图。** `PartGraph(src)`，`src = { reader, cursor(), onChanges }`。

- 表：`PairCounts<Guid, Guid>`（主人 → 摆着谁、几次）＋ 每个主人一份「每一项现在摆着谁 / 认不出」【统筹：`Map<主人, Map<部件的身份, of | 认不出>>`；整张认不出另记】。**行 = 清单的一项。**
- 刷新：账上的每样东西，照 `partChanges` 现在的分法——整样、整张 parts、说不出哪一项 = 这个主人的每一项重来；说得出哪几项 = 只重来那几项（`reader.find` 取那一项；不在了 = 拿掉）。一项重来 = 减掉自己记着的它原来摆的，加上现在的，记下现在的。
- 读法直接在图上：`places / placedBy / placeCount / reaches`，每个读先 `fresh()`。没有 `settled`、`now()`。`PartGraph.scan(reader)` 留着（对拍和规矩的从头查用）。
- **往上交的差**：`onSettled(fn)` 的样子不变（`fn(c, edges)`；两个 null = 从头来过）。图听工件的发布：发布时 `fresh()`，把上一次发布以来攒下的变了的边交出去、清掉。边在每次刷新里攒（发布之间有人问过图、刷新过，也不丢）。
- 显示（`scene-source.ts`）：`parts.settled.xxx` 改成 `parts.xxx`，别的不动。

**5.2 命令（`part-commands.ts`）。** 去掉 `partsOfOwner` 那张每次现编的表和每次整张的 `partsIn`：要哪个部件就 `w.find(owner, ["parts", { by: "guid", is: id }])`，只查拿到的那几项认不认得出。要整张清单的命令（抄一组之类）照旧自己走。部件不在、清单不是带身份的清单 = 照旧报错（话可以变，测试跟着改）。

**5.3 规矩（`part-rules.ts`）。**

- 不许摆出圈：问 `graph().reaches`（就是这一刻），不再 `now()`。
- 不许重号：只在整张 parts 被写、整样东西被加或者整份换的时候查那个主人（插、删一项，容器当场就拒了重的）。`partChanges` 的 `roster` 照这个收窄。

### 6. 测试（只用公开的面；去攻的，写成几条你定）

1. 身份表：插、删、换项、撤销、重做、回到记号、预演退回重写之后，`find` 按身份取到的都对；十万项的清单里插、删一项之后再按身份写另一项，不重编整张（给编表的那一段套一个计数的壳看）。
2. 游标：放、插、删、回到记号、落定时倒回没变的名字、撤销、重做、取消，每一种之后 `take()` 都报到那几处；连着 `take()` 两次第二次是 null；两本账各记各的；`close()` 之后不再记。
3. 依赖图、部件图对笨办法：随机走（现成的那两套，带原地改引用、一步里新建再删、命令失败退回），**任何时候**（一步开着写到一半、预演的帧之后、落定、取消、撤销、重做之后）读出来的 = 从头数的。
4. 部件图交的边：每次发布交的边盖住「上一次发布和这一次之间真的变了的边」（可以多不许少）；发布之间有人读过图也一样。
5. 命令：十万个部件的主人上挪一个，命令里不过整张清单（给 `partsIn` 套计数的壳，或者你觉得更直接的办法）。
6. 表坏了：刷新时抛 = `fault` 记下、从头重算、读照常；重算也抛 = 读就抛，写不受影响。
7. 守卫：`lib/derived` 只 import `lib/undo` 的类型；`lib`、`src` 里不再出现 `jsonDiff`、`refChanges`、`unpublished`、`partsOfOwner`，两张图上不再有 `settled`、`now`。原有的守卫都过。

### 7. 量

脚本照旧，甲、乙，两种走法，和第十三刀（改）、第十四刀、第十五刀并排四列；十万个部件加、删一个那一组也再量一遍。写清每个数是哪一种走法。对着上面「谁读什么」那张表说对不对得上。

### 这一刀不做、记着的

- 显示把同一种形状的位置表整张重拿。
- 依赖图的行细到清单的一项（现在行是一样东西：有人盯着「谁用着它」的时候在很大的一样东西里拖动，每帧会把它重数一遍）。
- 拖动的命令整个换字典（`part.setOverride`）。
- 属性表那一边算出来的东西（显示用的几何）。
- user 说做完这一刀之后要好好收拾一轮：这一刀里看到该收拾的，记在施工记录最后一节，不顺手做。

### 小段的次序（每段一个提交、全套绿；到点停在哪一段就报哪一段）

1. 第 1.1、1.2 节 + 第 2 节的 `cursor()` + 测试第 1、2 条。
2. 第 3 节 + 第 4 节（先不删）+ 测试第 3 条依赖图那一半、第 6 条。
3. 第 5 节 + 测试第 3 条部件图那一半、第 4、5 条。
4. 删（1.3、第 2 节的两样、第 4 节的删）+ 守卫 + 量 + `npm test` + 施工记录。**到 50 分钟还没到这一段：停下手上的，量，照实写做到哪。**

碰到这一页没写的事，或者两句话顶着：停下来问统筹。


## 第十七刀：收拾——表的名单、load 记进账、拿掉「纯数值」的记号、削旧零件、测试收拾

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-24。user 1.557「开始做收拾，代码也做，并一刀」。**上限 60 分钟**，做完停下来报，不接下一刀。
> **这一刀不加功能、不改设计**：把第十三到十六刀留下的零碎收干净。碰到觉得该大改的，记在施工记录里，不做。

### 1. 算出来的表的名单（被动的）

```ts
// lib/derived
export interface Listed { rebuild(): void; readonly fault: { readonly error: unknown } | null }
/** 算出来的表的名单。只登记、只被问；它不叫名单里的任何东西做事。 */
export class DerivedList {
  add(name: string, table: Listed): void;     // 名字重了 = 抛
  /** 有哪些表、各自坏没坏过（照名字排）。 */
  list(): readonly { readonly name: string; readonly fault: { readonly error: unknown } | null }[];
}
```

- 工件带一份：`AssetWorkpiece` 上一个只读的 `derived: DerivedList`。工件只是拿着这张名单，自己不叫里面的任何东西。
- 两张图建的时候自己登记（`src.derived.add("DependencyGraph", this)`、`"PartGraph"`）：`src` 多一个 `derived`。这样漏不掉。
- **没有**「全部重建」「驱动刷新」这类口：表是问到才自己刷新的。user 1.555 问有没有 hub，这是被动的名单，不是中枢。

### 2. load 记进账

- `JsonStore.load` 往每本开着的账记一笔「整个加」（at 空的那一条）；**不**记进发布的那本（load 不发布，照旧）。
- 两张图在 load 之后不用再叫 `rebuild()`：下一次问到时自己补。`rebuild()` 留着（坏了手动重来、测试用）。注释里「load 之后叫 rebuild」的话改掉；测试里为这个叫的 `rebuild()` 拿掉；加一条：建好图之后再 load，一问就对。
- 部件图：账上来自 load 的，下一次发布时照常把边交出去。显示这一刀不动。

### 3. 拿掉「纯数值」的记号

- `JsonTouched.plain`、`isPlainVal`、并的那条规矩（只许从是变不是）、`mayChangeRefs`、`endsInRef` 都删。往上的话只剩「哪里被写过」。
- 依赖图：账上有这样东西 = 这一行重数（问到的时候）。
- 理由【统筹定的】：这个记号原来是为了决定哪些写进「差」；差整个没有了。现在只剩依赖图一处拿它少重数，而拖动的命令写的是字典，它几乎不起作用。
- `undo-json-plain.test.ts` 删；别处断言 `plain` 的跟着改。

### 4. 削旧零件

- `OldView` 削成只剩落定时「哪些名字真变了」要的那一个问法和它用到的。
- 两张图里重复的小检查（`needXxxSource` 这类）你看着并，不强求。

### 5. 测试和注释收拾

- 几份长得差不多的假的源（依赖图的、部件图的、`ref-walk-kit.ts` 里的）合成一个。
- 标题、注释里还提着 now / settled / 比对的人 / 引用的差 / 数据的差 / 当场的订阅 这些已经没有的东西的，改成只说现在。`lib`、`src` 的注释同样：文件头里的沿革留一两行，不留大段。
- `exact-math.test.ts` 那条老警告：消掉（登记进 `EXPENSIVE_FILE_READERS`，或者你看该怎么消）。

### 6. 守卫

- `lib`、`src` 里 `JsonTouched` 上不再有 `plain`；不再有 `mayChangeRefs`。
- 名单：建一个工件、接上两张图，`derived.list()` 里正好这两张。原有的守卫都过。

### 7. 量

同一个脚本再量一遍，和第十六刀并排两列。应该没有变化；有变化 = 说为什么。

### 小段的次序（每段一个提交、全套绿；到点停在哪一段就报哪一段）

1. 第 1、2 节。
2. 第 3 节。
3. 第 4、5、6 节。
4. 量、`npm test`、施工记录。**到 50 分钟还没到这一段：停下手上的，量，照实写做到哪。**

碰到这一页没写的事，或者两句话顶着：停下来问统筹。


## 第十八刀：命令的登记——每条命令登记参数的样子和一句说明；查参数的样子只在一处；能列出全部命令

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-24。user 1.558「如果没问题的话，我们先做一下命令的登记吧」。**上限 60 分钟**，做完停下来报，不接下一刀。
> 来历：user 1.489（手势接的是指令，指令登记，上层用）、1.494（要的是一串「名字加参数」的命令能照着放一遍；语言不另做，就用 JavaScript）；统筹 2.508、2.510。
> 这是线以下的契约之一：命令的名字和参数，上面每一家（手势、面板、键位、脚本、探针）都要踩。

**现在的样子（统筹读的）**：底层的命令表（`lib/undo` 的 `CommandTable`）一条命令只登记名字和一段「照参数写」的程序，能列出名字。十条命令分在两家（`lib/expansion` 七条、`lib/dependency` 三条），两家各手写了一套查参数的小函数（`bad`、`argsOf`、`guidArg`、一串不许重……），长得一样。手势、落定、历史里记着每一步调了哪几条命令、马后炮，都已经有，**这一刀不动它们**。

**做完之后**：

- 一条命令登记四样：名字、一句说明、参数的样子（数据）、照参数写的程序。
- 查参数的样子只在登记册一处；各家的命令只查样子之外的事（在不在这份文件里、两串是不是一样长……）。
- 能列出全部命令和它们参数的样子（给脚本、面板、键位、探针用）。
- 生成一页命令清单，给 user 过目。

### 1. 登记册（新，`lib/command-registry/`；中间层；不动底层的命令表）

```ts
/** 参数的样子：数据，能列出来给人和脚本看。只收现在十条命令用得到的九种，以后用到再加。 */
export type Shape =
  | { readonly kind: "guid" }                                              // 小写 8-4-4-4-12
  | { readonly kind: "string" }                                            // 非空的字符串
  | { readonly kind: "number" } | { readonly kind: "boolean" }
  | { readonly kind: "json" }                                              // 任何 JSON
  | { readonly kind: "list"; readonly of: Shape; readonly unique?: true }  // 非空的清单；unique = 里面不许重
  | { readonly kind: "map"; readonly keys: "guid" | "string"; readonly of: Shape; readonly allowEmpty?: true }   // 字典，键随便取、值同一种样子；默认非空
  | { readonly kind: "tuple"; readonly of: readonly Shape[] }              // 定长
  | { readonly kind: "record"; readonly fields: { readonly [key: string]: Param } };   // 固定键的字典：多出来的键、少了必有的键 = 不对（统筹 11-24 补，小弟问的）
export interface Param { readonly shape: Shape; readonly optional?: true; readonly doc?: string }
export interface CommandSpec<W> {
  readonly name: string;      // "<组>.<动作>"：正好两段，字母开头
  readonly doc: string;       // 一句说明，英文，给开发的人和脚本看（界面上的叫法以后归 i18n，照名字查，不在这里）
  readonly params: { readonly [key: string]: Param };
  run(w: W, pass: WritePass, args: { readonly [key: string]: Json }): unknown;
}
export interface CommandInfo { readonly name: string; readonly group: string; readonly doc: string; readonly params: { readonly [key: string]: Param } }
export class CommandRegistry<W> {
  /** 底层的那张表（交给工件）。只有登记册往里登记。 */
  readonly table: CommandTable<W>;
  define(spec: CommandSpec<W>): void;    // 名字不合规矩、重名、说明空、样子写错 = 抛
  list(): readonly CommandInfo[];        // 照名字排；冻住的
  get(name: string): CommandInfo | undefined;
}
```

- `define` 把 `run` 包一层登记进 `table`：先照 `params` 查（参数不是字典、多出来的键、少了必有的键、样子不对 = 抛 `<名字>: …`，什么都没写），查过了才叫 `spec.run`。可省的参数没给 = `args` 里没有这个键。
- 组 = 名字里点前面那一段，不另登记。
- 「现在能不能做」不加问法：试跑一遍再取消就是答案（预演那一套）。
- **「什么算 GUID 的样子」新的线里只留一处**：工件里已经有 `isGuid`，加一个出口，登记册和别处都用它。两家命令文件里各自的 `GUID_RE` 删掉，`lib/catsup-file/door.ts` 那一份也换成工件的出口。老程序（`src/identity/guid.ts`）和冻住的旧读法（`src/format/legacy/guid.ts`）里的不动。
- **第九种 `record`（统筹 11-24 补）**：`part.add` 的 `part` 是固定键的字典 `{ guid, of, override? }`，原来的八种说不出来。不拿 `json` 顶：那样清单上只写得出「json」，查样子也回到各家手写。`override` 用 `map`（键 string、值 json、`allowEmpty`）。
- 它认识的词：名字、组、说明、参数的样子。不认识引用、部件。

### 2. 十条命令搬过去

- `registerPartCommands(reg)`、`registerDependencyCommands(reg)` 收登记册。各自手写的 `bad` / `argsOf` / `guidArg` / 查一串不许重 这些，能由 `params` 说的都删掉，换成 `params`。样子之外的检查（在不在、长度对不对、新旧相同……）留在 `run` 里。
- 行为不变：同样的调用，写进去的东西一样。报错的话可以变，测试跟着改，一条一行记下。
- **user 1.559 看了名字之后补的两条（11-24）**：`part.setOf` 改名成 `part.repoint`（名字不好懂；统筹定的默认，user 可能再换），参数和行为不变；`asset.duplicate` 的说明写清它是浅的（只抄列出来的；组里互相指着的改指新的；指着组外的照旧共用；抄不抄表和字节照实写）。
- **user 1.560、1.561 又定的两条（11-24）**：删掉 `asset.removeOrphans`（它和 `asset.remove` 是同一件事的两份；撤销栏里显示什么归界面，手势的标签和命令名是两样），登记的命令剩九条；`asset.duplicate` 改名 `asset.shallowCopy`。
- **user 1.562 定的名字（11-24）**：`asset.repoint` 改名 `asset.remapUsers`；asset 和 user 这对词进官方字典，命令的说明里说「谁指着它」的统一用 user / users。原来的 `part.setOf` 叫 `part.setAsset`（user 1.563 定）。
- **两条命令各拆成两条（11-24）**：`part.setOverride` → `part.setProperty` ＋ `part.revertProperty`（user 1.567 定；null 是普通的值，不再表示拿掉）；`part.move` → `part.setOwner`（换主人，放到最后，新主人不许就是原来的）＋ `part.reorder`（同一个主人里换先后）（user 1.569 同意；1.566 定了和词典对齐、用 owner 不用 parent）。登记的命令十一条。
- **部件里那一格 `of` 改叫 `asset`（user 1.568 批；11-24）**：存的字段、`part.add` 参数里的那一格、`part.setAsset` 的参数、类型和函数参数里意思相同的 `of`。文件格式的号升一号，不写转换，样本重编。排在拆分之后，单独一个提交；时间不够就不开这一段，另起一刀。
- 守卫：`lib`、`src` 里只有 `lib/command-registry` 叫底层的 `table.define`；各家只经登记册。

### 3. 一串命令照着放一遍（证明，不加新口）

- 对外跑一条命令 = 现成的 `gestures.do({ name, args })`；跑一串 = 脚本自己循环。这一刀不加新的口。
- 测试：在一份工件上用命令做一串事（十条命令都用到，中间带撤销重做）；从历史里把每一条的调用取出来；在另一份同样起点的工件上照着跑一遍；两份存出来的文件字节一样。

### 4. 命令清单（生成的）

- `scripts/` 里一个小脚本，把 `reg.list()` 写成 `api/commands.md`：一条命令一节——名字、说明、每个参数的样子和可不可省。生成物，不手改，提交进仓。
- 测试：重新生成一遍和仓里那一份比，不一样 = 红（清单过期）。

### 5. 测试（只用公开的面；去攻的，写成几条你定）

1. `define` 拒什么：名字不是两段、重名、说明空、样子写错（不认识的 kind、tuple 没有项……）。
2. 查参数：每一种样子各一组对的和错的；多出来的键、少了的键、可省的没给；查不过 = 什么都没写、历史不多一条。
3. `list()` 里的名字正好等于底层那张表的 `names()`；`group` 对。
4. 第 3 节那一条。第 4 节那一条。
5. 原有的十条命令的测试都过（报错的话变了的跟着改）。
6. 第 2 节的守卫。

### 6. 户口

- `lib/command-registry` 进新的线（十五个文件夹）。它 import `lib/undo`（值：`CommandTable`）和工件的那一个 GUID 的出口。守卫里的名单你加；给人看的那一页（`ai-docs/20261121-translation-registry.md`）统筹补。
- `lib/expansion`、`lib/dependency` 对登记册只 import 类型。

### 这一刀不做、记着的

- 「改东西只能经登记过的命令」的全仓守卫（上面的壳还没有，到做壳的时候立）。
- 直接写的手势（画的一笔）怎么登记。
- 界面上命令的叫法（i18n）。
- 新命令（自由建模那十几条）：这一刀只搬现有的十条。

### 小段的次序（每段一个提交、全套绿；到点停在哪一段就报哪一段）

1. 第 1 节 + 测试第 1、2 条。
2. 第 2 节 + 测试第 3、5、6 条。
3. 第 3、4、6 节 + 测试第 4 条。
4. `npm test`、施工记录。**到 50 分钟还没到这一段：停下手上的，照实写做到哪。**

碰到这一页没写的事，或者两句话顶着：停下来问统筹。**哪一条命令的参数用这九种样子说不出来：停下来报，不自己加第十种。**


## 第十九刀：部件里那一格 `of` 改叫 `asset`（文件格式里的字）

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-24。user 1.568「of改成asset可以」「of改成asset，现在改文件格式还来得及」。第十八刀里小弟估着做不完、照统筹给的线没开，另起这一刀。**上限 60 分钟**，做完停下来报，不接下一刀。
> 只改这一个字，不动行为。

**改什么**

1. **存的字段**：部件的一项从 `{ guid, of: { ref }, override? }` 变成 `{ guid, asset: { ref }, override? }`。
2. **命令**：`part.add` 的 `part` 那个 record 里 `of` → `asset`；`part.setAsset` 的参数 `of` → `asset`（`{ owner, parts, asset }`）。
3. **代码里意思相同的 `of`**：凡是「这个部件用的那个 asset」的，都改叫 `asset`——类型里的字段（`PartItem`、`PlaceEdge` 这类）、函数的参数名、路里的那一步（`["parts", { by: "guid", is }, "of"]`）、注释。英文里普通的介词 of 不动；登记册里样子的字段 `of`（`list` / `map` / `tuple` 的 `of`）是另一个意思，不动。
4. **文件格式的号**：文件库的号叫 `CONTRACT`（`lib/catsup-file`，写在 `manifest.json` 的 `contract` 里；比自己新、比自己旧都拒开并说明）。升一号。**不写任何转换**；老号的文件照现有的规矩拒开、说清原因。
5. **样本**：测试里的样本照新的写法重编，不拿旧样本当标准。
6. `override` 这个键不改：它是词典里「覆盖」的词，是个名词【统筹定的】。

**测试**：原有的全过；加一条——存着旧字 `of` 的一项现在算认不出（和别的认不出的项同一个待遇），不悄悄当成 `asset` 读。清单 `api/commands.md` 重新生成。

**守卫**：`lib/expansion`、`lib/dependency`、`lib/command-registry`、`src/workpiece-view` 里不再有 `.of.ref`、`of: { ref` 这类写法（带对照）。

**施工记录写在新的一页**：从这一刀起，施工记录不再追加在这一页最后，写在 `ai-docs/20261124-big-knife-worklog.md`（你的文件，你建）。这一页归统筹。原因：这一页两个会话都在改，统筹按路径提交时把你没提交的草稿带进去过（第十八刀）。

一段一个提交也行，分两段（源码 + 号；测试和样本）也行，你定。到 50 分钟还没做完：停下手上的，照实写做到哪。碰到这一页没写的事：停下来问统筹。


## 第二十刀：命令分两级——底层命令登记进来；清点上层命令里的检查

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-24。设计 = `ai-docs/20261124-command-tiers-design.md`；user 1.572：「三条规矩 同意」「批量和高效 同意」「名字先按你的来」「做」。**上限 60 分钟**，做完停下来报，不接下一刀。施工记录写在 `ai-docs/20261124-big-knife-worklog.md`。

**三条规矩（user 同意的，照做）**

1. 写只有一个口：命令拿到的只有工件写的面。上层命令在里面直接叫写的面，**不**另过一遍登记册去叫底层命令。
2. 不变量是规矩，不是上层命令里的检查。上层命令里的检查只为了早一点、说得好懂一点地报错。
3. 历史里记调的人叫的那一条。

### 1. 登记册：两处小的加法

- **级**：`CommandSpec` 多一个必有的 `tier: "low" | "high"`；`CommandInfo` 带着它。现有十一条里 `asset.remove` 是 `"low"`，其余十条 `"high"`。
- **样子**：加第十种 `{ kind: "union"; of: readonly Shape[] }`（几种里合上一种就算对）；`list` 加可省的 `allowEmpty?: true`（默认还是非空）。底层命令的「路」和「身份」要用：路 = 可以空的清单，每一步是 string 或者 `record { by: string, is: string | number }`；身份 = string 或 number。十种说不出来的照旧停下来报。

### 2. 底层命令（新的库 `lib/asset-commands/`，一个出口 `registerAssetCommands(reg)`；它对登记册只 import 类型）

照工件写的面一一对应，参数原样往下交，写的面抛什么就是什么（头三个保留的键照旧不许写）。四条新的：

| 名字 | 对着写的面的 | 参数 |
|---|---|---|
| `asset.add` | `add` | `guid`；`type`（string）；`properties?`（map string → json，可以空） |
| `asset.setValues` | `put` | `guid`；`at`（路）；`ids`（一串身份，不许重）；`values`（和 ids 一样长）**或者** `value`（一个值给全部）——两个正好给一个；`by?`（string）；`sub?`（路） |
| `asset.insertItems` | `insert` | `guid`；`at`（路）；`by`（string）；`items`（一串 json）；`before?`（身份） |
| `asset.removeValues` | `delete` | `guid`；`at`（路）；`ids`（一串身份，不许重）；`by?`；`sub?` |

- `asset.remove` 已经有了，搬进这个库，`tier` 是 `"low"`。
- **不登 `asset.copy`**【统筹定的】：抄一样东西已经有 `asset.shallowCopy`，只抄一样时两条做的事一样，同一样东西不做两份。写的面上的 `copy` 照旧给上层命令用。
- 表的那几条、字节：这一刀不登。
- 英文说明照词典写（asset、user、owner、property、路 = path）。

### 3. 上层命令加一处

- `part.setProperty` 也收「一个值给全部」：`values`（一样长）或者 `value`，两个正好给一个。别的上层命令不动。

### 4. 清点（先做，写进施工记录，同时发给统筹；**不自己加规矩**）

把十条上层命令 `run` 里的检查一条一条列出来，每条归一类：

- **报错用的**：不查也不会把数据写坏（东西不在、参数互相对不上……）。
- **不变量**：不查的话，用底层命令照样能把数据写成那样，而且那样是坏的。每条写明：现在有没有规矩（落定前的门）或者底层容器自己拦着；没有的标出来。

清点完接着做第 1–3 节，不用等统筹回话。标出来「没有人拦」的那几条，统筹定怎么办。

### 5. 测试（只用公开的面；去攻的，写成几条你定）

1. 四条新命令各自和直接叫写的面结果一样；路指到 property 里的一格、指到清单里按身份找的一项；一批；`value` 一个值给全部；`values` 和 `value` 都给、都不给 = 拒。
2. 撤销、重做；照着放一遍那条测试改成十五条都用到。
3. 规矩照旧拦得住底层命令：用 `asset.setValues` 把部件摆出圈、用它整张换 `parts` 换出重号，落定时被拒，什么都没变。
4. 用底层命令把 `parts` 写成认不出的样子：不崩，那个主人照「认不出」待，别的东西照常。
5. 保留的键写不了。`list()` 里每条带着级；清单 `api/commands.md` 重新生成，按级分两段（底层在前）。
6. 守卫：`lib/asset-commands` 进新的线（十六个文件夹），它 import 工件（类型）、登记册（类型）；别的原有的都过。

### 这一刀不做、记着的

- 表的命令、它们的参数能不能带二进制的数组；字节登不登记。
- 「传操作不传结果」的上层命令（一个变换挪很多部件）：等有了懂摆放的那一层再做。
- 抄一样东西时表先共用、写到才抄（user 还没定）。

### 小段的次序（每段一个提交、全套绿；到点停在哪一段就报哪一段）

1. 第 4 节（清点，只写文档）。
2. 第 1 节 + 测试第 5 条里级那一半。
3. 第 2、3 节 + 测试第 1–4 条。
4. 清单、守卫、`npm test`、施工记录。**到 50 分钟还没到这一段：停下手上的，照实写做到哪。**

碰到这一页没写的事，或者两句话顶着：停下来问统筹。


## 第十四刀：工件发布时直接交「引用的差」；算出来的东西只听这一种清单；旧的口删掉

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-23 中午。user 1.526：「好，按照更健康的方式修，一刀做，得四十五分钟。」**上限 45 分钟（user 给的）。** 做完停下来报，不接下一刀。
> user 1.528：「为什么上面需要知道旧值。上面真正需要知道的是delta吧」；1.529：「对，差应该是下面这一层（哪一层？）算，而不是上面每个手写。让小弟改吧」——照这两句定的形状：差在工件那一层（`lib/asset-workpiece`）算，旧值只在底层和工件这两层之间递，往上交的只有差。
> 缘起和判据在总账 1.521 到 1.529、2.537 到 2.541。两把尺子（user 1.525）：真相是不是只有一份；算出来的东西什么时候作废，这句话有没有变长、长出特例。

**词**：旧值 = 一处数据被改之前的那个值（部件从摆椅子换成摆桌子，旧值是椅子）。差 = 「椅子减一次，桌子加一次」。

**现在的毛病（读代码数的）**：

- 「这一处原来是什么」两处能答：底层的账（为了撤销）；比对的人自己留的旧记录（十万部件 28.6 兆），每次发布把写过的项整项重读来比。
- 「什么算一个引用」写了两处：工件（`refs.ts` 的 `isRef`）、比对的人（`eachRef`）。
- 算出来的东西靠四种信号更新：每一下写当场通知（`onWrite`）；发布的清单；「这一步开头到现在」；「预演的帧碰过的地方」（`#frames`）。
- 「写到了哪」的认法两份（比对的人的 `touched`、部件图的 `partsTouched`），规矩也拿后一份自己认位置。
- 「坏了之后怎么办」七处状态。

**做完是什么样**：

```
底层的账（旧值只在这里）
   │  这一处从什么变成了什么（只交给工件）
   ▼
工件（认识引用的那一层）──发布的清单里多一栏：哪些引用加了、减了──┬──▶ 依赖图
                                                              └──▶ 部件图 ──▶ 显示
部件这件事上「哪些主人变了」：一个纯函数，写在「一项认不认得出」旁边；部件图和规矩都用它
```

- 算出来的东西只听一种清单：**上一次发布到现在，哪些地方变了、哪些引用加了减了。**「这一刻」= 做完的样子叠上同一种清单里还没发布的那一段。
- 没有了：每一下写当场通知、底层的引用表、「比对的人」这个模块连它的旧记录、预演的帧碰过的地方。
- 第四节第 90 条那个毛病没有人再踩。

### 1. 底层和工件

**1.1 JSON 组件说得出「这一处从什么变成了什么」**（`lib/undo/json.ts`）。`JsonChange` 多一个口：

```ts
/** 一处真变了的地方。at = 从这个名字的值的根起的路。
 *  before = 这一份清单的起点时这一处的值（那时没有 = undefined）；after = 现在的值（现在没有 = undefined）。 */
export type JsonDiffVisit = (at: JsonPath, before: Json | undefined, after: Json | undefined) => void;
export interface JsonChange {
  readonly key: string;
  readonly touched: readonly JsonTouched[];   // 不动
  /** 把这个名字在这一段里每一处真变了的地方交给 visit。只在拿到这份清单的那一下能叫。 */
  diff(visit: JsonDiffVisit): void;
}
```

1. **同一个容器就往里走，换了一个就在这里报。** 起点时的样子和现在并排走，只走被写过的路。一处前后是同一个字典（或同一张清单）对象 = 往里比它的键（它的项）；前后不是同一个对象、有一边不是容器、有一边没有 = 在这一处报一次，不再往里。
   - 字典里：加的键报 `(…键, undefined, 现在的值)`；删的键报 `(…键, 原来的值, undefined)`。
   - 清单里：项的地址照账上那张清单的身份字段写成 `{ by, is }`；进来的项、出去的项、换掉的项各报一次。没有身份字段的数组不往里走，整个当一个值。
2. **只报真不一样的。** before 和 after 逐样一样（和「真没变」同一个判法）= 不报。
3. **before 是起点时的样子。** 一块东西在这一段里先被改了里面、后来整个被换下来，交出去的 before 要把里面摆回起点时的样子（现成的 `OldView` 管的就是这件事）。不需要摆回去的，交的就是账上那一块本身，不抄。
4. before 只在 visit 这一下里能读。`devChecks` 开着时之后再读 = 当场抛。
5. 报的地方互不包含。先后不作数。整个名字放进来、拿掉、换成另一份 = 报一次，at 是空的。
6. 代价（指导意见）：只走被写过的路；每一处报一次；除了第 3 条那种不抄值。

**这个口只给工件用。** 表和字节的清单不带（只有 JSON 里能有引用；这一处不对称是有意的）。

**1.2 多一种问法：上一次发布到现在，不清账。** 组件的合同 `changes(since)` 的 `since` 多一个值 `"unpublished"`：算法和 `"publish"` 一样，只是问完不清账、可以反复问。三种容器（JSON、稠密数组、字节，连画的包装 `src/paint-blob/painting.ts`）都认。核心：`Step.unflushed(): Changes`（`why` 是 `"unflushed"`）。**画的包装那里如果不是「去掉清账那一句」这么简单，停下来报统筹，不硬做。**

**1.3 工件交引用的差**（`lib/asset-workpiece/`）：

```ts
/** 一处引用的增减：这样东西的 JSON 里，at 这条路上指着 target 的引用多了一个（d = 1）或者少了一个（d = -1）。
 *  at = 从这份 JSON 的根起、走得到的那一段路（字典的键一路往里；清单的项要这一段里是按身份写到它的才走得进）。
 *  exact = at 正好就是这个引用所在的那一格。false = 引用在 at 里面更深的地方，中间隔着走不过去的
 *  （没有身份的数组；被整个放进来、拿掉、换掉的清单）。 */
export interface RefChange { readonly at: JsonPath; readonly exact: boolean; readonly target: Guid; readonly d: 1 | -1 }
export interface AssetChange {
  // …原来的不动…
  /** 这一段里它的引用加了哪些、减了哪些。同一处同一个指向一加一减抵掉的不在里面。先后不作数。 */
  readonly refs: readonly RefChange[];
}
/** 一份 JSON 里的每一个引用（照 asset 这一层的写法；头三个保留的键不算）。「什么算一个引用」只在这一层说。 */
export function eachRefIn(doc: AssetDoc, f: (target: Guid) => void): void;
class AssetWorkpiece {
  /** 上一次发布到现在变了什么（样子同发布的清单，`refs` 也在）。只读，不清账。没有一步开着 = null。 */
  unpublished(): AssetChanges | null;
}
```

- `refs` 怎么来：对 `diff` 交来的每一处，before 里的每个引用减一次，after 里的每个引用加一次；路 = 这一处的路，加上值里面一路的键。当场算好（一份普通的冻住的数组），所以拿到清单的人不碰旧值、也没有「只在那一下能读」的事。
- 三种清单（发布的、规矩拿到的「这一步开头到现在」、`unpublished()`）上都有 `refs`。
- `pending()`（上一刀加的）拿掉。
- 代价（指导意见）：随这一段里真变了的地方的个数，加上被整个放进来、拿掉、换掉的那些值的大小。拖动只改位置时，每一处是两串数，里面没有引用。

### 2. 依赖图、部件图直接听工件；「比对的人」这个模块删掉

**2.1 依赖图**（`lib/dependency/graph.ts`）：`new DependencyGraph(src)`，`src = { reader, onChanges, unpublished }`。

- 建的时候照现在的样子从头数一遍（`eachRefIn`）；每次发布照每样东西的 `refs` 加减；`now()` = 做完的叠上 `src.unpublished()` 的 `refs`；`rebuild()` = 从头数（load 进来东西之后叫）。
- `settled` / `now()` 和四个读法不变。它不看 `at`。

**2.2 部件这件事上「哪些主人变了」只认一次**（写在 `lib/expansion/parts-read.ts`，紧挨着 `readableItem`；「一项认不认得出看哪几个键」只在这个文件里说）：

```ts
/** 一份清单里，部件这件事上哪些主人变了。只看每样东西 json 那一栏里落在 parts 上的写的位置，不读任何值。
 *  roster = 部件的名单可能变了：整样东西或者 parts 本身被写；有项被整个写（进、出、换）；某一项的 guid 被写。
 *  placing = 摆着谁、认不认得出可能变了：roster 里的，加上某一项的 of（它本身或者里面）、某一项的 override 这个键本身。
 *  items = 要重查的项：主人 → 那几项的 guid；"all" = 整张（整样东西、parts 本身、认不出是哪一项、不是按 guid 写到的项）。
 *  别的位置（override 里面更深的、项里别的键）= 不算。可以多报，不许漏。 */
export function partChanges(c: AssetChanges): {
  readonly roster: ReadonlySet<Guid>; readonly placing: ReadonlySet<Guid>;
  readonly items: ReadonlyMap<Guid, ReadonlySet<Guid> | "all">;
};
```

**2.3 部件图**（`lib/expansion/part-graph.ts`）：`new PartGraph(src)`，`src` 同上。

- 次数的记法不变：一项最上面的 `of` 是一个引用就记一次（认不认得出另打记号、读时滤掉）。
- 每次发布，对清单里每个主人：`partChanges(c).items` 说 `"all"` = 这个主人那一行照现在的清单重数、记号整张重查，这一次它的 `refs` 不看；否则 = 照它的 `refs` 里「`exact`，而且 `at` 正好是 `["parts", { by: "guid", is }, "of"]`」的那几条加减，记号只重查 `items` 里那几项。
- `now()` 同样的做法，叠在 `src.unpublished()` 上，不改表。
- `onSettled`、`scan`、读法不变。`rebuild()` = 从头来过，叫一遍听的人两个 null。`partsTouched`、`PART_SLOT` 删掉。

**2.4 规矩**（`part-rules.ts`）：`part-guid-unique` 只查 `partChanges(c).roster` 里的主人；`no-place-loop` 只查 `placing` 里的主人（问 `parts.now()`；没有要查的主人就不问）。规矩不再自己看位置。从头查不变。

**2.5 坏了之后一句话**（两张图都照它；写在一个小的共用件 `lib/dependency/derived.ts` 里，`lib/expansion` 可以运行时 import 这一个文件，户口守卫跟着改）：

> 算出来的表更新时出了错：记下这个错（`fault`，只记第一个）；这张表从真相重算；重算也出错 = 读它就抛那个错，直到下一次重算成功。**订阅的口里不往外抛**（一次发布不因为算出来的东西出错而报错）。

上一刀的 `broken`（两张图各一个）换成它。谁来看 `fault`、给人看什么，归以后接线的那一刀。

**2.6 删**：`lib/dependency/diff.ts` 整个（`RefDiffer`、`KeyedSlot`、`RefAt`、`RefDelta`、`RefNow`）；`test/ref-differ.test.ts` 里还有用的搬到工件的测试里。`usesAt(dep, parts, when)`、`inventory(reader, dep)`、`orphans` 的面不变。显示的构造不变（它听 `parts.onSettled`）。接线：建工件 → `new DependencyGraph(aw)`、`new PartGraph(aw)` → 规矩在建工件时就要 `PartGraph`，所以照上一刀的先后（先建图、后接上）——**这一处你看现在的代码怎么顺就怎么定，定了写进施工记录**。

### 3. 删底层旧的口（纯删；前两节做完、全套绿了再删）

- `lib/undo/json.ts`：`onWrite` 这个选项、`JsonWriteListener`、`fault` / `clearFault()`、`_inWrite`、为叫它留的那几处。文件头里讲 onWrite 的那一段换成一句指到 `diff`。
- `lib/asset-workpiece/`：`RefGraph`（`refs.ts` 里留 `RESERVED`、`isRef`、改指用的 `rewriteDoc` / `rewriteRefs`）、读的面上的 `refs`、`rebuildRefs()`、`RefsBrokenError`、`refsFault`、`needRefs`。`repoint(pass, map, within)` 的 `within` 变成必给。
- `asset.repoint` 这条命令不给 `within` 时：范围 = **当场从头数出来的**「谁的 JSON 里指着这些旧的」（把每样东西用 `eachRefIn` 翻一遍），不问依赖图。旧的可以不在、新的必须在，不变。**【12:2x 改，统筹】**原来写的是问 `dep.now().usedBy`。理由：依赖图现在只靠差一路加减，中间漏一条差不会自己好；改指是改数据的动作，照第十二刀找孤儿的同一条规矩——改数据之前不信跟着变动维护的那一份。`registerDependencyCommands` 不用多收依赖图。代价：随整份文件，这条命令本来就少用。
- 第十二刀留的那条待办的重现测试（第 90 条）删掉，换成第 4 节第 4 条里的那一种。
- 守卫（`lib`、`src` 的源码里不许再出现）：`onWrite`、`RefGraph`、`rebuildRefs`、`RefsBrokenError`、`refsFault`、`reader.refs`、`RefDiffer`、`pendingWrites`、`partsTouched`、工件上的 `pending(`；`.diff(` 这个口只许工件叫。

### 4. 测试（只用公开的面；这些是去攻的，写成几条你定）

1. **底层的「从什么变成什么」对得上**（JSON 组件的随机走）：每一种清单的起点各留一份深抄；拿到清单时——每一处的 before 和那份深抄在这条路上的值逐样一样；把每一处的 after 照路放进那份深抄，得到的和现在逐样一样；没有一处 before 和 after 逐样一样；报的地方互不包含。发布、取消、撤销、重做、预演的帧（回到记号再跑）、写了又写回、先改里面再整个换掉、清单的插删，都要走到。
2. `"unpublished"`：问之前之后各问一次 `"step"`、再发布一次，三份都和没问过一样；三种容器各一条。
3. before 过了那一下再读 = 抛（`devChecks` 开着）。
4. **引用的差对笨办法**（现成的 `test/ref-walk-kit.ts`）：每一种清单的 `refs` 按「谁指着谁」加起来 = 起点和现在两次全文重数的差；`exact` 的那几条照 `at` 去读，读到的正是那个引用。随机走里要有「一步里新建一样东西、改它里面的引用、再删掉它」和「一条命令失败退回去」。
5. **两张图对笨办法**：`settled`、`now()` 任何时候等于笨办法，发过几帧之后也是；问之前之后 `settled` 和读的面都没变。
6. **「哪些主人变了」不漏**（对拍）：随机走的每一次落定，照 `partChanges` 查的规矩，和「每样东西都查」的规矩，判的一样；部件图的次数和记号等于整份重算。
7. 第 3 节的守卫。显示、第十、十二刀的测试改成新的接法之后原样的断言都过。
8. 坏了之后：让一张图补差时抛一次——错进了 `fault`、这一次发布没有报错、表重算过、读法照常对；重算也抛的那一种，读就抛。

### 5. 量（数写进施工记录；代价是指导意见）

脚本 `scripts/scene-drag-measure.mts`。甲（五千个部件每下全挪）、乙（十万个部件每下挪一个），各量两种走法，和第十三刀（改）的数并排：

- **每一下都落定**（上两刀量的就是这一种）：`gestures.do`。
- **真的预演**（新加）：一步里每帧 `preview` 加 `flush`，60 帧之后落定一次。每帧的数和最后落定那一下的数分开记。

再量一次算出来的东西一共占多少内存（照上一刀的量法）。

### 这一刀不做、记着的

- 表和字节的清单带「从什么变成什么」。
- 「谁关心哪一类改动」的声明（现在每个听的人看一眼就够）。
- 谁来看 `fault`。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. 第 1 节（底层的 `diff`、`"unpublished"`；工件的 `refs`、`eachRefIn`、`unpublished()`，`pending()` 删）+ 测试第 1 到 4 条。
2. 第 2 节（依赖图、部件图直接听工件；`partChanges`；规矩；坏了之后一句话；`diff.ts` 删）+ 测试第 5、6、8 条。
3. 第 3 节（删底层旧的口、`asset.repoint`、守卫）+ 测试第 7 条。
4. 量、`npm test`、施工记录。**到 38 分钟还没到这一段：停下手上的，直接做这一段，照实写做到哪。**

碰到这一页没写的事，或者两句话顶着：停下来问统筹。底层那一段照现成的 `OldView` 做不出第 1.1 节第 3 条的话，先报，不绕。

## 第十三刀（改，以这一节为准）：比对的人、依赖图、部件图——三样各管一件，单向传一份清单；两个时刻都问得到（上限 60 分钟，从这一节发出算起；到 90 分钟还没完，停下来报做到第几小段）

> 统筹 11-23 上午写（Claude Fable 5.2）。**上面那一节「第十三刀：依赖图做成一张」作废**：它把部件图和依赖图并成了一张，让依赖图自己去认部件清单。user 1.506 问「依赖图为什么懂“摆”？」，1.512 问「单一职责和数据共享怎么兼容」，统筹改成这一节，user 1.513 说「做」。
> 已经交的两段（3321baf1、d6afd78f）不回退：`lib/expansion/graph.ts` 里认引用、细到项、按次数记、现读、听的人出错怎么办这几段和它的测试，照这一节重排着用。
> **词（user 定的）**：定义图 = 存着的数据本身。**依赖图 = asset 之间的引用**（谁指着谁、几次），不懂「摆」。**部件图 = 父亲表**（谁的部件摆着谁、几次），只有它懂「摆」。这一节新起一个名字：**比对的人** = 记着上一次做完时每一处引用指着谁，每次操作做完比出「引用变了什么」。
> user 定的：乙可以做、每刀一个小时（1.502）；底层那个毛病并进乙里一起修（1.503，落在下一刀）；两个时刻都要问得到、「会悄悄问错时刻」该堵就堵（1.510、1.511）；中间层有权限动底层，但不过度封装（1.508）。**标【统筹】的是统筹定的默认。**
> 规矩照旧：两句话顶着就停下来报；测试只用公开的面；每个提交之前 `npm run test:changed`，每个提交整套是绿的；做完跑一次 `npm test`；施工记录里有「和这一页不一样的地方」一栏。不碰画画内核那份拷贝、老的 app、上一代的三个库、`lib/undo`、`lib/catsup-file`。**`lib/asset-workpiece` 只许加第 0 节那一个只读的口。做完停下来报，不接下一刀。**

**三样东西，各管一件；数据单向走**

```
工件每次发布的「变了什么」
        │
        ▼
   比对的人（lib/dependency/diff.ts）      主人：旧记录。只认「引用」这种写法和它在哪。不认「摆」。
        │  「引用变了什么」（一串：哪样东西的哪一处，指着谁，多了还是少了）
        ├──────────────► 依赖图（lib/dependency/graph.ts）    主人：「谁在用我」表。全都记。不认「摆」。
        └──────────────► 部件图（lib/expansion/part-graph.ts） 主人：父亲表。只记「某个部件的 of」那些。只有它认「摆」。
                                   │ 「摆变了的边」
                                   ▼
                                 显示
```

- 没有两样东西写同一块数据。依赖图和部件图互相不知道对方。
- `lib/dependency` 不 import `lib/expansion`（方向反过来：`lib/expansion` 可以 import `lib/dependency`）。`lib/dependency` 里不是测试的文件不许出现 `parts`、`place`、`摆`、`部件`。

### 0. 底层加一个只读的口（`lib/asset-workpiece/index.ts`）

```ts
// AssetWorkpiece
/** 一步开着：这一步开头到现在变了什么（就是落定前交给规矩的那一种清单，why = "step"）。没有一步开着 = null。只读，不清账。 */
pending(): AssetChanges | null;
```

- 这是这一刀唯一碰底层的地方。它不是新的钩子，是把本来就在落定前交给规矩的那份清单多给一个读的口。
- 清单说的是「这一步开头到现在」，可能比「上一次发布到现在」多（中间发过帧）。用的人把它当「可能变了的地方」，多了无妨。

### 1. 比对的人（新文件 `lib/dependency/diff.ts`）

```ts
import type { AssetChanges, AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { JsonId } from "../undo/index.ts";

/** 「最上面的 key 这个键是一张对着 by 的清单」。懂的人在建它的时候告诉它；它自己不知道这张清单是什么意思。 */
export interface KeyedSlot { readonly key: string; readonly by: string }
/** 一处引用在哪。key = 这样东西最上面的哪个键。
 *  这个键是登记过的清单、而且现在成一张清单：item = 哪一项，field = 这一项最上面的哪个键，direct = 这个引用就是 field 那一格的值本身。
 *  不是：item、field 都是 null，direct = 这个引用就是 key 那一格的值本身。 */
export interface RefAt { readonly key: string; readonly item: JsonId | null; readonly field: string | null; readonly direct: boolean }
export interface RefDelta { readonly user: Guid; readonly at: RefAt; readonly target: Guid; readonly d: 1 | -1 }
export interface RefNow { readonly user: Guid; readonly at: RefAt; readonly target: Guid }

type Source = { readonly reader: AssetReader; onChanges(fn: (c: AssetChanges) => void): () => void; pending(): AssetChanges | null };

export class RefDiffer {
  constructor(opts?: { readonly keyed?: readonly KeyedSlot[] });
  /** 接上一份工件：把现在的样子读成旧记录，并且自己去听它的发布。只许接一次；没接之前别的都抛。接完叫一遍 onDiff 的人（两个 null）。 */
  attach(src: Source): void;
  dispose(): void;
  /** 从头读一遍（load 进来东西之后、怀疑它不对时、它坏了之后）。读完叫一遍 onDiff 的人（两个 null）。 */
  rebuild(): void;
  /** 每次发布比完之后叫，照登记的先后。c = 那一次的清单；deltas = 这一次引用变了什么。两个都是 null = 从头来过，听的人自己照 all() 重建。 */
  onDiff(fn: (c: AssetChanges | null, deltas: readonly RefDelta[] | null) => void): () => void;
  /** 旧记录里的每一处引用（= 上一次发布时的样子）。听的人从头重建时用。 */
  all(): Iterable<RefNow>;
  /** 这一刻和上一次发布之间，引用差了什么。现比，不存，不动旧记录。没有一步开着 = 空的。 */
  pending(): readonly RefDelta[];
  /** 接着的那份工件读的面（听的人要现读时用）。 */
  readonly reader: AssetReader;
  /** 听的人抛过的第一个错；clearFault() 清掉。 */
  readonly fault: { readonly error: unknown } | null; clearFault(): void;
  /** 它自己比到一半抛了 = 坏了：之后 all()、pending() 都抛「先 rebuild()」，不交可能错的东西；rebuild() 之后好。 */
  readonly broken: { readonly error: unknown } | null;
}
```

- 什么算引用：恰好一个键 `ref`、值是字符串的对象，任何深度；最上面头三个保留的键（`_type`、`_etag`、`_timestamp`）不算。
- 一处引用的次数就是它出现的次数：同一格里指着同一样东西两次 = 两条。
- **「现在成一张清单」**：登记过的那个键的值是数组，每一项是字典、有 `by` 这个字段、值是字符串或者有限的数。**不要求互不相同**【11-23 10:5x 统筹改的，小弟问的：原来写了「互不相同」，身份重了时比对的人就不把它当清单、部件图收不到这些 of，和走法（重了照样认得出、每一项都在摆）说的不一样】：同一个身份下可以有好几项，这几项里的引用 item 都是那个身份；一个登记过的键只要现在有重的身份，落在它里面的写一律整个键重读，不走逐项。不成 = 整个键照普通的值记（item 是 null）。成和不成之间来回变 = 这个键的引用全部先减后加（at 变了）。
- **旧记录的存法**【统筹；对规模敏感，照这个做】：每样东西 → 每个最上面的键 → 普通的键：这一格里的引用（指着谁、是不是 direct），照出现的先后；登记过又成清单的键：项的身份 → 这一项里的引用（field、direct、指着谁），照出现的先后。**旧值只在这里留一份**，依赖图和部件图都不许另留。
- **照一次发布比**（清单里每样东西只看 `json` 那一栏，把每一处写摆成完整的地址）：整份 = 这样东西整条重读；落在一个普通的键上或者里面 = 这个键重读；落在登记过的清单的某几项里面 = 只重读这几项（读不到 = 这一项没了）；落在清单本身（整张换、认不出是哪一项）= 这个键重读。重读出来和旧记录不一样的地方，就是这一次的 `RefDelta`；旧记录换成新的。没变的不报。
- `pending()`：拿 `src.pending()` 那份清单，照上面同样的法子比，**只算差、不换旧记录**。
- 代价（指导意见）：比一次随清单里提到的项数，加上被写过的普通键各自的大小；整张清单换随那一张的长度。不随全部东西。
- 听的人抛了：接住、记在 `fault` 上，别人照叫（照底层订阅的规矩）。**它自己抛了**：记在 `broken` 上，叫一遍听的人（两个 null 不叫——它没东西可交），往外抛；之后读 = 抛，直到 `rebuild()`。这一条是「算出来的东西坏了只挡住用它的功能，不交错的答案」。

### 2. 依赖图（`lib/dependency/graph.ts`）

```ts
export interface RefCount { readonly guid: Guid; readonly count: number }
export interface DepReads {
  /** 它直接指着谁、各几次（照 guid 排）。指着不在的东西也列着。 */
  uses(guid: Guid): readonly RefCount[];
  /** 谁直接指着它、各几次（照 guid 排）。 */
  usedBy(guid: Guid): readonly RefCount[];
  /** 它用到的全部：一层一层走到底，不含它自己，绕回来不死循环，不在的也列着（到它为止）。照 guid 排。 */
  closure(guid: Guid): readonly Guid[];
  /** 几样别的东西直接指着它（自己指自己不算）。 */
  userCount(guid: Guid): number;
}
export class DependencyGraph {
  /** 自己去听 differ。differ 接上工件之前、之后建都行。 */
  constructor(differ: RefDiffer);
  /** 做完的：上一次发布时的样子。 */
  readonly settled: DepReads;
  /** 这一刻：做完的，叠上 differ.pending()。不改表。用完就扔。 */
  now(): DepReads;
}
```

- **没有不说时刻的问法。** `DependencyGraph` 上只有 `settled` 和 `now()` 两个口，七个读法不直接挂在它身上。这是堵「悄悄问错时刻」的那一处。
- 存：正着、反着两张按次数的表（一对东西一个数）。它不留任何旧值，不读工件。
- 听到 `(c, deltas)`：照 `deltas` 加减。听到 `(null, null)`：清空，照 `differ.all()` 重建。
- 次数减到零以下 = 抛「依赖图自己的错」。**（11-23 11:25 补：抛了之后怎么办见 4½ 第 2 条。）**

### 3. 部件图（新文件 `lib/expansion/part-graph.ts`；`place-index.ts` 删掉）

```ts
import type { KeyedSlot, RefDiffer } from "../dependency/index.ts";
/** 建 RefDiffer 时交给它的那一句：parts 是一张对着 guid 的清单。 */
export const PART_SLOT: KeyedSlot;   // { key: "parts", by: "guid" }
export interface PlaceEdge { readonly owner: Guid; readonly of: Guid }
export interface PartReads {
  /** owner 的部件直接摆着的东西（去过重，照 guid 排）。parts 认不出 = 空的。 */
  places(owner: Guid): readonly Guid[];
  /** 父亲：直接摆着 of 的那些东西（去过重，照 guid 排）。 */
  placedBy(of: Guid): readonly Guid[];
  /** owner 的部件摆 of 几次。 */
  placeCount(owner: Guid, of: Guid): number;
  /** 从 from 顺着「摆」走不走得到 to（from 自己不算；经过不在的东西的那一枝到此为止）。 */
  reaches(from: Guid, to: Guid): boolean;
}
export class PartGraph {
  constructor(differ: RefDiffer);
  readonly settled: PartReads;
  now(): PartReads;
  /** 每次发布补完之后叫。c = 那一次的清单；edges = 那一次里「摆」变了的边（一对只出现一次，可以多报不许漏）。两个 null = 从头来过。 */
  onSettled(fn: (c: AssetChanges | null, edges: readonly PlaceEdge[] | null) => void): () => void;
  static scan(reader: AssetReader): PartReads;   // 不接工件，照现在的样子算一份（规矩的「从头查」用）
}
```

- 它从 `deltas` 里只收这一种：`at.key === "parts"`、`at.item !== null`、`at.field === "of"`、`at.direct`。别的不看。
- **认不出的 parts**（走法的认法，`parts-read.ts`：不是数组、或者有一项认不出）= 这样东西没有部件。部件图照走法的认法走，不照比对的人的：
  - 次数照 `deltas` 一直记着；另记一份「哪些东西的 parts 现在认不出」。读的时候认不出的东西当它什么都不摆（正着是空的，反着把它滤掉）。所以认得出、认不出来回变时不用重数，只改这个记号。
  - 记号怎么跟上：发布的清单里这样东西的 `parts` 被写过——落在某几项里面 = 只查这几项认不认得出（记着这样东西有几项认不出）；落在 `parts` 本身 = 整张查一遍。
  - 一样东西的记号变了 = 它摆着的每一样都算「摆变了的边」。
- 它不留任何旧值：换摆的是谁时，旧的那一条从 `deltas` 里的「少了」来。
- `now()`：做完的表，叠上 `differ.pending()` 里它收的那一种；这一步碰过 `parts` 的东西的记号现查。

### 4. 改用法

**分「摆」和「提到」**（`lib/expansion/uses.ts`，新的小文件）：`usesByKind(dep: DepReads, parts: PartReads, guid)`、`usedByKind(dep, parts, guid)`，交回第十二刀那种带种类的清单（同一样东西摆在前、提到在后）。提到的次数 = 依赖图的次数减部件图的次数。**两个参数必须是同一个时刻的**（都 `settled` 或者都 `now()`）；减出负数 = 抛。

> **11-23 11:25 改（统筹；4½ 第 1 条）**：这两个函数不再对外。对外的只有 `usesAt(dep: DependencyGraph, parts: PartGraph, when)`。

**第十二刀的问法**（`lib/dependency/index.ts`）：`Dependencies` 那个类拿掉。留下：`inventory(reader, dep: DepReads)`、`orphans(reader, roots)`（照旧从头数，谁也不问）。**11-23 11:25 改（统筹；4½ 第 1 条）：`inventory(reader, dep: DependencyGraph)`，它自己取 `dep.now()`。**出口加上比对的人和依赖图。它不再 import 走法。

**部件的规矩**（`part-rules.ts`）：`partRules(parts: PartGraph)`。查圈落定时用 `parts.now()`，从头查用 `PartGraph.scan(r)`。

**显示**（`scene-source.ts`）：构造多收一张部件图，听 `parts.onSettled`，不再自己留索引、不再直接听工件。往上问、往下走用 `parts.settled`。收到两个 null = 对以前的号答「说不清」；公开的 `reset()` 拿掉。

**接线的先后**（测试夹具里写一个小函数，三处都用它）：`differ = new RefDiffer({ keyed: [PART_SLOT] })` → `dep = new DependencyGraph(differ)`、`parts = new PartGraph(differ)` → 建工件时 `rules: partRules(parts)` → `differ.attach(aw)` → 显示。

**`lib/expansion/graph.ts`**：拆完删掉。`lib/dependency/commands.ts` 不动。

**守卫**：
- `lib/dependency` 不是测试的文件：出自己文件夹只许 `import type` asset 那一层和撤销库的出口；不许 import `lib/expansion`；不许出现 `parts`、`place`、`摆`、`部件`、`.refs`、`rebuildRefs`、`RefsBrokenError`。
- `lib/expansion`、`src/workpiece-view` 不是测试的文件：不许出现 `.refs`、`rebuildRefs`、`RefsBrokenError`、`PlaceIndex`。
- `DependencyGraph`、`PartGraph` 的出口上，读法只经 `settled` 和 `now()` 拿得到（照名字查原型上没有那几个读法）。
- 户口守卫：`lib/dependency` 已经在新的线里；`lib/expansion` → `lib/dependency` 是线里对线里。显示那个文件夹出文件夹的 import 行数照实重钉。

### 4½. 补两处（11-23 11:25，统筹读完第 1、2 段之后；都是定义里留的口子，不是做错）

做在第 3 段之后、第 4 段之前，单独一个提交。

**1. 堵「把两个时刻混着问」。** 第 4 节原来写的 `usesByKind(dep: DepReads, parts: PartReads, guid)` 让调的人自己交两份读法，交成一份 `settled` 一份 `now()` 时只有减出负数才抛，别的时候悄悄答错。这正是第十二刀定义出过的那一种错。改成：

```ts
// lib/expansion/uses.ts
export type Moment = "settled" | "now";
export interface UseReads {
  uses(guid: Guid): readonly Use[];      // 原来 usesByKind 的答案
  usedBy(guid: Guid): readonly Use[];    // 原来 usedByKind 的答案
}
/** 一个时刻的分种类读法。它自己在同一下从两张图各取一份（settled 取两个 settled，now 取两个 now()），调的人交不进读法。 */
export function usesAt(dep: DependencyGraph, parts: PartGraph, when: Moment): UseReads;
```

- 收两份读法的那两个函数留在文件里面，不出口。减出负数照旧抛（现在只剩「有一张图错了」一种意思，报错的话跟着改）。
- `inventory(reader, dep: DependencyGraph)`：`reader` 读到的永远是这一刻，所以图那一边它自己取 `dep.now()`（没有一步开着时 `now()` 就是 `settled`，不多花），不收 `DepReads`。
- 规矩照这一条本来就是对的（`parts.now()`）。**显示例外**：它照第十一刀的合同只在发布之后拉，那一刻 `reader` 和 `settled` 是同一个样子，继续用 `parts.settled`；预演时一步一直开着，它用 `now()` 会每次把这一步碰过的地方重读一遍。
- 以后的规矩：把 `reader` 和一张图放在一起算、又可能在一步做到一半时被叫的函数，收的是图、自己取 `now()`；把两张图放在一起算的函数，收的是两张图和一个时刻。

**2. 依赖图、部件图自己出了错，之后不许接着答。** 现在它们补一次差补到一半抛了（次数减到零以下，或者别的），比对的人把这个错记在 `fault` 上，它们自己的表停在补了一半的样子，读法照常答。第 1 节写过「算出来的东西坏了只挡住用它的功能，不交错的答案」，这两张图漏了。补上：

- 两个类各加 `readonly broken: { readonly error: unknown } | null`。自己处理一次 `onDiff` 时抛了 = 记在自己的 `broken` 上，照旧往外抛（比对的人照旧记 `fault`）。之后 `settled` 和 `now()` 的读法都抛「这张图坏了，先叫比对的人 rebuild()」。
- 听到两个 null、照 `differ.all()` 重建成功 = `broken` 清掉。重建时又抛 = 还是坏的。
- `PartGraph` 的 `onSettled` 听的人抛了不算它坏（表是对的），照现在这样往外抛。
- 测试两条：给依赖图、部件图各接一个假的比对的人，交一条多减的差 → `broken` 记上、两个时刻的读法都抛；假的比对的人再叫一遍两个 null → 好了。真的那一套里造不出这种差，所以用假的。

### 5. 测试（只用公开的面；这些是去攻的，写成几条你定）

笨办法 = 测试里自己写的：把每样东西的 JSON 翻一遍，数引用（依赖图用），数认得出的 parts 里的 `of`（部件图用）。

1. **比对的人对笨办法**：随机走（合用第十到十三刀已有的走法，**含一步里新建或复制 → 改引用 → 删掉、命令失败退回去**；全程不调 `rebuildRefs()`）。每次发布之后：`all()` 逐条等于笨办法现数的；这一次的 `deltas` 等于发布前后各抄一份 `all()` 的差。
2. **两张表做完的**：每次发布之后，`dep.settled` 四个读法、`parts.settled` 四个读法逐样等于笨办法。第十二刀记成待办的那条原样随机走改成这一条，要绿。
3. **这一刻**：每条命令写完还没落定、预演的每一帧之后、被规矩拒了之后、一条命令失败退回去之后，`dep.now()`、`parts.now()` 逐样等于笨办法在那一刻的答案；问之前之后各抄一份 `settled` 的全部答案和 `differ.all()`，没变。没有一步开着时 `now()` 等于 `settled`。
4. **取消**：没发过帧就取消、发过几帧再取消，`settled` 都等于笨办法。
5. **变了的边**：发布前后各抄一份「谁摆着谁、几次」比出差，差里的每一对都在 `onSettled` 交来的边里。认得出、认不出来回变时，它摆着的每一样都在边里。
6. **细到项**：十万项的清单里改一项，比对的人只重读那一项（拿「读了几次」数，不量时间；`reader` 包一层数 `find` 和 `doc` 的次数）。
7. **认不出的 parts**：换成不是数组的 → 部件图里它什么都不摆，依赖图里引用照数；有一项认不出 → 同样；改回来 → 对。没登记清单的比对的人（`keyed` 不给）：依赖图照样对，部件图里什么都没有。
8. **分摆和提到**：`usesByKind`、`usedByKind` 对笨办法；两个参数不是同一个时刻时能减出负数的那种样子 = 抛（造一个）。
9. **只有一处喂、没有不说时刻的问法**：三样的出口上没有公开的补齐的口；`DependencyGraph`、`PartGraph` 身上直接调读法 = 没有这个成员。
10. **坏了**：给比对的人一个读到一半会抛的假 `reader`：`broken` 记上、往外抛、之后 `all()` / `pending()` 抛、两张表的读法抛；`rebuild()` 之后都好。听的人抛了：记在 `fault` 上，别人照叫。
11. 显示、规矩、第十二刀的命令和 `orphans`、`inventory`：原来的测试改成新的接法之后原样的断言都过。
12. 守卫的那几条。前面各刀别的测试原样过。

**老测试的去留**【统筹】：`test/dependency-graph.test.ts`、`test/place-index.test.ts` 照新的三样重排（同样的断言能留就留）。删了哪些、各是什么理由，施工记录里一条一行。拿不准的不删，列出来报。

### 6. 量（数写进施工记录；代价是指导意见，不写成量时间的测试）

`scripts/scene-drag-measure.mts` 的甲、乙两组再量一遍，和第十一刀的数并排：写和发布；比对的人；两张表；显示算要重拿哪几份；假引擎拉。另记旧记录占多少：乙那个场景（十万个部件）建好之后，比对的人那份旧记录大概多少字节【量法你定，写清怎么量的】。

### 这一刀不做、记着的

- 底层的引用表、当场通知、`rebuildRefs()`、`RefsBrokenError`：下一刀。`asset.repoint` 不给范围时照旧问底层那份引用表，所以这一刀做完那条命令还踩着底层那个毛病。
- 让底层在报「变了什么」时带上旧值（那样连旧记录都不用留）：记着，不做。
- 部件的命令每条把主人的整张清单认一遍（欠账页省 9）：不动。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. 第 0 节的口；比对的人（第 1 节；测试第 1、6、10 条里它的那一半）。
2. 依赖图、部件图、`usesByKind`（第 2、3 节和第 4 节第一条；测试第 2、3、4、5、7、8、9 条）。这一段做完 `graph.ts` 的内容都有了新家。
3. 改用法：规矩、显示、第十二刀的问法；删 `graph.ts`、`place-index.ts`；守卫（测试第 11、12 条）。
4. 量；`npm test`；施工记录（含已经交的那两段）。**做完停下来报，不接下一刀。**

## （作废，11-23 组会之后；不许照做）原来的第九刀草稿：部件和显示切到新的线

> 统筹 11-23 凌晨写（Claude Fable 5.2）。写之前读了：`lib/expansion/` 全文；`src/workpiece-view/scene-source.ts`、`mirror.ts` 全文，`display-geometry.ts` 读数据的那一段；`lib/asset-workpiece/index.ts`、`refs.ts` 全文；`lib/undo/core.ts` 里发布和一步的口；`lib/undo/json.ts` 的文件头、账、`OldView`、「写过哪几处」怎么攒；规划那一页（`20261122-json-in-place-subscription-and-knife-plan.md` 第四到七节）、引擎接口设计稿（`20261121-render-seam-design.md`）、显示重写那一刀的施工单和施工记录（`20261121-knife6-display-rewrite-workorder.md`）。测试只搜了词，`gestures.ts` 只看了公开的面。**统筹的侦察不是全可信的：和代码对不上以代码为准，写进「和这一页不一样的地方」。**
> user 定的：部件先用 JSON、留好迁移的口子，走法读摆放只经一处（1.436）；显示排在文件库前面（1.447）；「判断真没变从被写过的格子出发」这一刀顺手做（1.458）；定义只用那一层自己认识的词（1.460）；异常的异常不许拖垮正常的路（1.464）；交给引擎的那道接口（11-21，1.327 到 1.342，这一刀不动它）。**标【统筹】的是统筹定的默认，user 没逐条点头。**
> 规矩照旧：两句话顶着（定义自相矛盾、照做会弄坏别的）就停下来报，不自己挑一边；测试只用公开的面（各库的 `index.ts`，`src/workpiece-view/` 各文件的导出）；每个提交之前 `npm run test:changed`，每个提交整套是绿的；做完跑一次 `npm test`；施工记录里有「和这一页不一样的地方」一栏。不碰画画内核那份拷贝、老的 app 的行为。

> **【11-23 体检之后，统筹】这一稿有三处没照设计稿（`20261121-workpiece-as-data-structures-design.md` 第七节），发之前要改回去**：① 「不许摆自己」「一张列表里部件不重名」两条规矩归走法，不是推给文件进门和口岸；② 摆、挪、改指、做成唯一是走法里的命令，这一稿里没有；③ 设计里「快」的答案是走法自己留一份解析好的数组、跟着「变了什么」只重算变了的，这一稿写成了「不留任何东西、不建索引」。另外第 1 节（发布带上动过的引用）、第 4 节（判断真没变）等 user 对体检里那两件的回答（总账第四节第 84 条 H1、H2）。

**这一刀在哪**

新的线到现在是横着铺的库。走法（`lib/expansion`）和显示（`src/workpiece-view`）还踩在上一代的工件上（`lib/workpiece`，第十二刀要删的那个）。这一刀把它们换到 asset 那一层上，原地换，不留两份。做完之后第一次有一条竖着的路：

```
asset 那一层 ──(走法：部件 → 一个个物体)──→ 显示（每份形状的三角形和线、每份形状的位置表）──→ 假引擎
     └── 每次发布：「变了什么」+「哪些引用动过」──→ 显示算出「哪几份要重拿」
```

**做完是什么样**

- `lib/expansion/`、`src/workpiece-view/` 里不是测试的文件不再 import `lib/workpiece`、`lib/undo-tables`。
- 部件是什么意思只有走法认识：一样东西的 JSON 里 `parts` 那张清单的一项。asset 那一层照旧不知道部件。读一个部件摆在哪只经走法里的一处。
- 显示不再翻带号的账，改成听 asset 那一层每次发布交来的两样。它自己不写任何东西。
- 交给引擎的接口文件（`src/minccino/contract/scene-source.ts`）和假引擎（`mirror.ts`）不改。
- JSON 组件判断「真没变」只走被写过的路。
- 施工记录里有三组量出来的数（第 6 节）。

### 1. asset 那一层：发布时带上动过的引用（`lib/asset-workpiece/`）【统筹】

为什么要：发布的清单只说「哪几处被写过」，不带旧值。删掉一处引用之后，听的人照地址读不到「原来指着谁」。引用关系表是当场跟着每一下写走的，它知道。

```ts
/** 一条引用：from 这样东西的 JSON 里指着 to（指着没有的东西也算）。 */
export interface RefEdge { readonly from: Guid; readonly to: Guid }

// AssetWorkpiece
/** 订阅「变了什么」。每次发布叫一次。c = 这一次的清单；moved = 上一次发布到现在，次数动过的引用：
 *  一对（from、to）只出现一次；可以多报（动过又回到原数的也在里面），不许漏。load 进来的不算。
 *  几个订阅的人拿到的是同一份。交回退订的函数。 */
onChanges(fn: (c: Changes, moved: readonly RefEdge[]) => void): () => void;
```

- 引用关系表（`RefGraph`）：次数每动一下记一对（from、to），攒着；加一个「交出来并清空」的口。存法【统筹】：`Map<from, Set<to>>`，不为每一下造对象。
- asset 那一层在每次发布时取一次，再交给各个订阅的人。空的清单核心不叫订阅的人，那一次不取，留给下一次。
- `load.asset` 进来的引用不算变动：放进去之后把攒的丢掉。
- `rebuildRefs()` 从头数的时候数到的照样记进去（等于下一次发布把全部引用都报一遍，多报无害）。不为它另加开关。
- 别的不变：`onChanges` 原来的订阅的人（文件库）不用改；订阅的人抛了照旧是核心的 `ListenerError`。
- 这一层的禁词照旧（`parts`、`placement`、`transform`、`scene`、`部件`、`摆放`……），这个口的名字和注释里只有「引用」。

### 2. 走法（`lib/expansion/`）

它认识的东西：asset（只经 `AssetReader` 读）、部件、物体、摆的是谁、盖掉的 property、`transform` / `display` / `edit` 这三个 property 的意思。它不认识：一步、通行证、历史、发布、戳、门。它只读。

**部件的写法**（照 11-20 定的，不改）：一样东西的 JSON 最上面的 `parts` 键，是一张对着 `guid` 的清单。

```
"parts": [
  { "guid": "<GUID>", "of": { "ref": "<GUID>" }, "override": { "transform": {…}, "display": {…}, "edit": {…}, … }, …别的键 }
]
```

- 没有 `parts` 这个键 = 没有部件。
- 认不出 = `parts` 不是数组，或者有一项不是「字典、`guid` 是字符串、`of` 是恰好一个键 `ref` 而且值是字符串的字典、`override` 没写或者是字典」。**有一项认不出 = 整张认不出，不认一半**：这样东西没有孩子，`partsOf` 交回 `"unreadable"`。
- `guid` 重复不重复走法不查（那是规矩和文件进门的事，记账）。
- 一个物体的一个 property：部件的 `override` 里有这个键 = 用盖的（整个 property 为单位，不往里补）；没有 = 用它摆的那个 asset 自己的。`transform` 认不出 = 当没写（不动）；读法照现在的 `parseTransform`。
- `hidden`、`locked`、`layer` 照现在的规矩一路往下传。

```ts
import type { AssetReader, Guid, Json } from "../asset-workpiece/index.ts";

export interface PartItem { readonly guid: Guid; readonly of: { readonly ref: Guid }; readonly override?: { readonly [name: string]: Json }; readonly [k: string]: Json | undefined }
/** 一样东西的部件，照先后。读出来的是活的：不许留、不许改。 */
export function partsOf(r: AssetReader, guid: Guid): readonly PartItem[] | "unreadable";

export interface ExpandedObject {
  readonly depth: number;            // 根 = 0
  readonly owner: Guid | null;       // 这个部件住在谁的 parts 里；根 = null
  readonly part: Guid | null;        // 这个部件的 guid；根 = null
  readonly of: Guid;                 // 它摆的是谁；根 = 根自己
  readonly matrix: Float64Array;     // 世界矩阵，12 个双精度，3×4 行优先。只在这一次回调里有效
  readonly hidden: boolean; readonly locked: boolean; readonly layer: Guid | null;
  readonly missing: boolean;         // of 指着的东西不在
  readonly looped: boolean;          // of 在它上面这条路上已经出现过
  /** 从根下来的部件 guid；根 = 空的。要的时候才拼。 */
  path(): Guid[];
}
export type Answer = "descend" | "skip" | "stop";

/** 从 root 往下走：深度优先，孩子照部件的先后，每到一个物体问一次 onObject。
 *  into 给了：到一个孩子之前先拿它摆的是谁问 into；答 false = 这个孩子连同它下面都不走，不为它算任何东西，不问 onObject。
 *  走的路上不许有人写。 */
export function walk(r: AssetReader, root: Guid, onObject: (o: ExpandedObject) => Answer, opts?: { readonly into?: (of: Guid) => boolean }): void;
/** 直白写法：全往下，绕回来的不往下。对数用。 */
export function walkAll(r: AssetReader, root: Guid): { path: Guid[]; owner: Guid | null; part: Guid | null; of: Guid; matrix: number[]; hidden: boolean; locked: boolean; layer: Guid | null; missing: boolean; looped: boolean }[];
/** 一个物体的一个 property：盖了用盖的，没盖用它摆的那个 asset 自己的。根：owner、part 给 null。 */
export function effectiveProperty(r: AssetReader, owner: Guid | null, part: Guid | null, of: Guid, name: string): Json | undefined;
```

- **读摆放只经一处**：从一项部件和它摆的那个 asset 自己的 `transform` 得出旋转、缩放、平移的那一个函数。别处不许直接读 `override.transform`（以后摆放搬进表，只改它）。
- `parseTransform`：新的线自己一份，放在 `lib/expansion/placement.ts`（照上一代那一份抄，读法一个字不改）。上一代那一份原样留在 `lib/workpiece` 里，跟着那个库在第十二刀一起删；两边不互相 import。
- `into` 是为了收掉显示重写那一刀留下的洞（问一份形状的位置表时，平级的兄弟每个被读三次）。有了它，一个不通到目标的兄弟只花「读一下它摆的是谁」。
- 代价（指导意见）：走一遍随走到的物体数；被 `into` 挡掉的孩子每个一次读、一次问。每到一样东西先查一遍它的 `parts` 认不认得出，随那张清单的长度（往下走本来也要看每一项）。
- 走法不留读出来的任何对象（走完就放手），不建索引。

### 3. 显示（`src/workpiece-view/`）

它认识的东西：走法交出来的物体、一份形状（一个 `definition_type` 是 `mesh` 的 asset）、它的表、引擎的接口。它只读、只听。

**显示几何**（`display-geometry.ts`）：函数体不动，只换读数据的口。

- 它读的那几样写成这个文件自己的一个只读的接口（成员照它现在用到的：有哪几种表、每种的列、行数、整列、「有没有」、哪一行活着、表的说明），不再 import `lib/workpiece`。上一代的 `Geometry` 形状上正好合它，所以对着老内核对数的那个测试（`workpiece-display.test.ts`）原样能跑就留着。
- 另写一个从 `AssetReader` 和一个 GUID 拼出这个接口的小函数。单位照旧看表的说明里 `unit.point.position` 这一条是不是 `1e-6 m`【统筹：新的线上这一条说明的键和值照上一代的写法；第十刀定契约时可以改这一处】。
- 导出一张清单：它读哪几列（`"<种类>.<列名>"`）。下面用。

**上游的那一头**（`scene-source.ts`，类名改成 `AssetSceneSource`）：

```ts
export class AssetSceneSource implements SceneSource {
  /** src = asset 那一层读的面和订阅的口（不要写的面）。eye = 这一层开着吗；null = 物体没有层；不给 = 都开着。 */
  constructor(src: { readonly reader: AssetReader; onChanges(fn: (c: Changes, moved: readonly RefEdge[]) => void): () => void },
              root: Guid, eye?: (layer: Guid | null) => boolean, opts?: { readonly logBytes?: number });
  /** 层的眼睛变了：管眼睛的人叫一声。 */
  eyesChanged(): void;
  /** 全部重来：之后对以前的任何号都答「说不清」。load 进来东西之后、从头数过引用之后叫。 */
  reset(): void;
  /** 不再听。 */
  dispose(): void;
  readonly skipped: { readonly missing: number; readonly notMesh: number; readonly unreadable: number };
}
```

- 号：从 1 起。每收到一次发布，照下面的表算出「几何要重拿的」「位置表要重拿的」两组；**两组都空 = 不加号**；不然加一号、记下这两组。`eyesChanged()` 加一号（全部位置表）。`reset()` 加一号（说不清）。
- 一步开着、还没发布的那一段，号不变。谁开着一步，谁在这一帧做完时发布（手势的 `flush()`）；引擎只在发布之后来拉。
- 层的眼睛住在哪这一刀不定，照旧是 `eye` 这个回调【统筹】。

**收到一次发布，要答什么**。先把清单里 X 这样东西的 JSON「写过哪几处」的每一处摆成完整的地址（容器的路 ++ 那个孩子 ++ 里面的路；整处写的就是它自己的路）：

| 清单里有什么 | 几何里要有 | 位置表里要有 |
|---|---|---|
| X 的 JSON 整份（地址是空的：加进来、没了、整份换） | X | X，和 X 下面走得到的 |
| 地址第一步是 `smooth_default` | X | |
| 第一步是 `definition_type` | X | X |
| 第一步是 `transform`、`display`、`edit` | | X，和 X 下面走得到的 |
| 地址就是 `parts`（整张换、加这个键、删这个键），或者是 `parts` 里的一项本身（插、删、整项换） | | X 下面走得到的 |
| `parts` 里某一项的 `override`（整个），或者 `override` 里的 `transform`、`display`、`edit`，或者它们里面 | | 这一项现在摆的那个 asset，和它下面走得到的。这一项照地址读不到了 = 不答（它没了这件事另有一处会报） |
| `parts` 里某一项的 `of` | | 这一项现在摆的那个 asset，和它下面走得到的（原来摆的那个由动过的引用报） |
| 动过的引用（from、to），不管是哪一种引用 | | to，和 to 下面走得到的 |
| X 的表：四种图元（点、角、面、边）的表加了、没了、行有增删；显示几何读的那几列变了、加了、没了 | X | |
| X 的表的说明 | X | |
| 别的（戳和时刻、别的 property、`parts` 里一项的别的键、`override` 里别的 property、显示几何不读的列、blob） | | |

- 「下面走得到的」= 顺着引用关系表往下（`refs.from`，不分哪一种引用），只留 `definition_type` 是 `mesh` 的。多出来的（经材质、经层连到的）多答无害。
- **点了名不许多答的三格**：只挪一个部件（只写它的 `override.transform`）= 几何是空的，位置表里只有它摆的那一份和它下面的，**没有它的兄弟摆的**；只改一个点 = 位置表是空的；只改显示几何不读的列 = 号不变。
- 一次发布里很多部件一起动（五千个部件一条指令）：先把这一批摆的是谁收成不重复的一组，再各算一次「下面」。指导意见，不为它写测试。
- 清单里不认识的组件的名字：不管。

**别的照显示重写那一刀**：`placements(pool)` 只走通到它的那几枝（「谁通得到它」从引用关系表往上问 `refs.to`，交给走法的 `into`）；`pathOf` 照同一条走法数到第 i 个；`geometry` 现算、不留；`pools()` 全部走一遍；`matrices` 每次新开；引擎可以分几帧拿、号记开始拿之前的那个。

**留着的状态只许两样**：现在是第几号；最近若干号各要重拿哪些（按字节预算留，超了的最老的丢，问到丢了的 = 说不清）。不许留：每个物体的任何东西、任何顶点数据、任何矩阵、读出来的任何 JSON 对象。

**引用关系表的账坏着**：`refs.from` / `refs.to` 抛 `RefsBrokenError`，显示不接、原样抛出去，不为它加任何东西（user 1.464）。怎么办是接到界面那一刀的事。

**守卫**（`workpiece-view-imports-guard.test.ts`）：名单分两半。上一代的那一半（`lib/workpiece` 自己的那几行）只许减。新的线的那一半这一刀重写：`lib/expansion/` 只许 `import type` asset 那一层的出口；`src/workpiece-view/` 只许 import asset 那一层的出口、撤销库的出口（只许类型）、走法的出口、引擎的接口文件、切三角那一行纯数学。钉住行数。另加一条：这两个文件夹里不是测试的文件不许出现 `WritePass`、`.writer`、`.gestures`、`.history`、`.load`（它们只读、只听）。

### 4. JSON 组件：判断「真没变」只走被写过的路（`lib/undo/json.ts`；第四节第 78 条 Z3）

现在的毛病：判断一个名字前后一样不一样（落定、问变了什么都用它），是从这个名字的值的根往下比；路上的每个容器把自己的每一项都看一眼，字典有加删键时还把全部的键抄一份、排一次。十万个键的字典加一个键，落定七十多毫秒。

**「真没变」的意思一个字不改**（文件头里那一段），结果必须和现在逐样一样，不多报、不少报。改的只是怎么算：

1. 每本账除了「路上有哪些节点」，再记「每个节点下面，路上的是哪几个孩子」。
2. 比一个容器，它前后是同一个对象时：
   - **它自己没有账** = 只往下比路上的那几个孩子，别的孩子不看。
   - **字典有账** = 把这几本账里它的行按键归并，每个键得出「账开头有没有、有的话旧值是什么」和「现在有没有」。开头没有、现在有，或者开头有、现在没有 = 变了。开头没有、现在也没有 = 不管它。两头都有：中间被删过 = 这个字典照现在的老办法整个比（键的先后可能动了）；没被删过 = 比旧值和现在的值。另外，路上的孩子里自己那一格没有账的，照样往下比。
   - **清单有账** = 只有「换掉一项」的行：比每一行的旧项和现在那一位上的项，加上路上的孩子里自己那一位没有账的。有插、删的行 = 照现在的老办法整张比。
   - 路上的孩子已经不在这个容器的那一格里了（被换下来、删掉了）= 不单独比，它那一格的账会比到。
3. 前后不是同一个对象（整块被换下来的）= 照现在的老办法逐样比。随那一块的大小，省不掉。

- 代价（指导意见）：随被写过的格数和路上的节点数涨，不随容器里一共多少项涨。两种例外随那一个容器的项数涨，和现在一样：清单有插删；字典里有删了又放回去的键。
- 存法【统筹】：「路上的孩子」跟着已有的「路上的节点」一起记，不为每一下写造小对象（一条指令五千个目标时尤其）。具体用什么你定，写进施工记录。
- **拖五千项那一种不许因此明显变慢**：改之前、改之后各量一次（`scripts/json-in-place-measure.mts`）。慢了一成以上 = 停下来报，不自己挑。
- 第四节第 83 条 A7：asset 那一层落定时分「改没改过」靠「写过哪几处」现在的样子。这一节不改「写过哪几处」报出来的样子；动到了就停下来报。
- 这一层的禁词照旧（`guid`、`asset`、`content`、`gate`……）。

### 5. 测试（只用公开的面；这些是去攻的，写成几条你定）

样本一律手编新的，不拿旧文件转。夹具里登记 `definitions`、`layers`、`materials` 三种类型就够。

**asset 那一层**

1. 动过的引用：加引用、删引用、换指、删一样东西、撤销、重做、回到记号之后发布、取消——每次发布，测试自己在发布前后各抄一份「谁指着谁、几次」比出差，差里的每一对都在交来的那一份里。load 进来的不在里面。两个订阅的人拿到同一份。空的发布不叫。

**走法**

2. 对笨办法（测试里自己写的递归，直接读 JSON）：空的、一层、三层、同一样东西摆两处、绕回来的、摆着不在的东西、`parts` 认不出的（不是数组；有一项少 `guid`；有一项 `of` 不是引用）、盖了 `transform` / `display` / `edit` 的、盖的 `transform` 认不出的、藏和锁和层一路往下传的。逐个物体比路径、矩阵（逐位）、藏、锁、层、`missing`、`looped`。
3. `into`：一千个平级的兄弟、一个通到目标。包一层 reader 数被问的次数：不通到目标的兄弟每个至多读一次它那一项，不读它摆的那个 asset。
4. 一步开着时照样能走，走到的是那一刻的样子。

**显示**

5. 表里的每一行：做那个动作、发布，`changedSince` 里该有的有。点了名不许多答的三格各一条。
6. 少答最容易出在这四种，各一条：删一个部件；把一个部件换成摆别的；删掉一样下面还摆着别的东西的 asset；摆一个还不在的 GUID、之后再把它加进来。原来在下面的、新到下面的那几份都在位置表那一组里。
7. 随机走（这道接口的另一半）：挪部件、藏、换层、加部件（摆已有的、摆新的、摆还不在的）、删部件、换摆的是谁、改孩子的先后（删了再插到别处）、改点、加删点、改默认平滑、改种类、改显示不读的列、加删一样东西、撤销、重做、预演几帧（每帧 `preview` 加 `flush`）之后落定或者取消、一步里改了又改回原值、被门拒的一步、关开层的眼睛。三个写死的种子，每个至少三百步。三个假引擎：甲每步 `sync`，乙每步 `lose` 再 `sync`，丙每七步 `sync` 一次。每步之后甲和乙逐份比（有哪些形状、每份的顶点数据逐位、每份的位置表逐位），丙来的那一步也和乙比。
8. 号：两组都空不加号；预算外的、`since` 是 0 的、`reset()` 之前的号 = `null`；`changedSince(现在的号)` = 两个空的。
9. 状态不跟着物体数涨：同一把椅子摆一百处和摆一万处，各做同样的十步，上游对象里留着的东西一样多。
10. `pathOf` 和位置表对得上：每份形状的每个 i，`pathOf` 交回的路径用走法走到那个物体，矩阵等于位置表的第 i 个。
11. 不写：整套显示的测试跑完，没有任何一步是显示开的；守卫那两条。

**JSON 组件**

12. 现有的随机走和「只靠订阅维护影子」原样通过（它们就是「不多报、不少报」的对照）。
13. 定点，每种都对「变了的名字是哪些」：十万项的清单里改一项、换一项；十万个键的字典加一个键、删一个键、改一个键；加了又删；删了又放回同一个键（它原来是最后一个 = 没变；不是最后一个 = 变了）；数字样子的键删了又放回；一块被整个换下来之后回到记号；路上的孩子被换下来之后又写它里面。

**老的测试的去留**【统筹】：测走法、显示在上一代工件上的那几个文件（`expansion.test.ts`、`workpiece-scene-source.test.ts`、`workpiece-mirror.test.ts`、`workpiece-knife6b-source.test.ts`），照上面的条目在新的线上重写，旧的删掉。别的文件里顺带用到走法、显示的（`commands-check`、`exact-math-switch`、`workpiece-knife5`、`display-old-line`）：能改成不经走法和显示的就改；改不了的那几条删掉。删了哪些、各是什么理由，施工记录里一条一行。拿不准的不删，列出来报。

### 6. 量（数写进施工记录；代价是指导意见，不写成量时间的测试）

新脚本 `scripts/scene-drag-measure.mts`：

- 甲：一个定义里五千个部件，摆着十来种形状。每帧 = 一条指令挪全部五千个、发布、假引擎 `sync`。量每帧多久，分三段：写和发布；显示算「哪几份要重拿」；假引擎拉。
- 乙：一个定义里十万个部件，每帧只挪一个。同样三段。
- 丙（第 4 节改之前、之后各一次）：十万个键的字典加一个键——指令、落定、撤销、重做各多久；十万项的清单里改一项，发布一次多久；`json-in-place-measure.mts` 的拖五千项。

### 这一刀不做、记着的

- 「谁在哪张清单里摆着谁」的索引（让问位置表只随这份形状摆了几处涨）：不做。乙那一组数量出来，连同设计由 user 定。
- 层的眼睛住在哪、上锁时显示怎么办：第十刀、第十一刀。
- 部件的 `guid` 在一张清单里不重复、不许摆出圈：是规矩，记给第十刀和口岸那一刀。
- 镜头剪枝、坐标架、每份形状只补改过的面：引擎那一刀和建模内核那两集（设计稿第十三、十七节）。
- 上一代的工件、撤销库、手势库：这一刀不改不删（第十二刀）。
- 质量检查的第三、四处和 Z4：没排。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. asset 那一层：发布带上动过的引用（第 1 节；测试第 1 条）。
2. 走法（第 2 节；测试第 2、3、4 条；`expansion.test.ts` 重写）。
   - 走法的出口一换，显示那一头（还踩着上一代）就编不过。两种做法都行，写进施工记录：第 2、3 段并成一个提交；或者第 2 段里把上一代的走法原样另起一个文件名多留一个提交（只给 `scene-source.ts` 用），第 3 段删掉。做完这一刀时走法只有一份。
3. 显示（第 3 节；测试第 5 到 11 条；守卫；老的测试的去留）。这一段做完，`lib/expansion`、`src/workpiece-view` 不再踩上一代。
4. 量甲、乙，丙的「之前」（第 6 节）。
5. JSON 组件判断「真没变」（第 4 节；测试第 12、13 条）；量丙的「之后」。
6. `npm test`；`ai-docs/20261121-old-code-under-new-line.md` 里划掉这一刀退掉的行；施工记录（开工和做完的时刻、每段的提交、几过几红、三组数、和这一页不一样的地方、删了哪些老测试、没有测试只靠读的行）。做完停下来报。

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


### 第二刀「blob 和画」（00:52:44 开工，01:22:44 做完四小段，没到 40 分钟的点）

> 写的人：Claude Opus 5.5（Catsup小弟，大刀第二刀），2026-11-22。

1. **做了什么**：
   - 6b75a35c 第 1 小段：核心加「整条历史作废」：`Workpiece.voidHistory(c, why)`、`History.onVoided`、`FlipError.voided`。组件在自己的 swap 里叫作废 = 这一次对调算失败：对调过的对调回去，然后作废，抛 `FlipError`（`voided = true`）。开头那件也在这个提交里：读 `_log` 的测试注明是写明的例外。
   - a9b96c69 第 2 小段：`lib/undo/blobs.ts`，里面是 `WorkpieceBlob` / `BlobInside` / `BlobHost`、`Blobs`、`RawBytes`。测试里的小 blob 放在 `test/undo-blobs-kit.ts`。
   - 8295200f 第 3 小段：`src/paint-blob/painting.ts`，摊开着的那一半：`begin`、合同的几个口、作废、后门、门、`distrust()`。字节那一半的代码也写在这个文件里，测试留到第 4 小段。画的 subject 放在 `test/undo-painting-kit.ts`。同一个提交里登记了户口，见下面第 3 条。
   - 7ebeefe7 第 4 小段：字节那一半的定点测试，加上混着走。
2. **跑了什么、过没过**：
   - 每个提交之前跑 `npm run test:changed`，四次都判成全套，都绿。最后在 7ebeefe7 上跑了一次 `npm test`：3346 过、0 红、10 待办。5 条待办是老的，5 条是画的关口，见第 4 条。**现在全套绿的最近提交 = 7ebeefe7。**
   - 点名跑 `undo.test.ts`：98 过、5 待办。
   - 故意改坏，每处都红了：第 1 小段 5 处；第 2 小段 9 处，其中「封到一半不放回」头一次没抓到，补了一条定点之后红；第 4 小段在 `painting.ts` 上 6 处（后门不拦、看法令牌改了内容不抛、`distrust` 不作废、拿着的字节不看中间改没改、撤销顺着翻、折回不用拿着的字节）。
   - 定义里的定点测试 11 条都写了，都过。「往一层里写一块和原来一模一样的像素」测了两种：
     - 写在没有图块的空层上：内核不封步，不报。过。
     - 写在已经画过的地方：内核照样封一步，画报「内容变了」，历史多一条。过不了，写成待办。
3. **和这一页不一样的、这一页没写的**：
   - 户口。第 5 节写着「进户口守卫的名单、登记册加一行」，我照做了，但下面三处都写着「只许降」或「只许统筹点头才加」，所以单独列出来，统筹不同意就退回：
     - 户口守卫：`src/paint-blob` 进新的线，现在是九个文件夹。第 5 处有 5 条往外的 import，`PIN_OUT` 从 11 升到 16。另加一条守卫：`src/paint-blob` 往外只许指向 `lib/undo/index.ts` 和 `src/paint/kernel/`。第 5 处的去向我写的是「等统筹定」。
     - 内核守卫 ②（`test/paint-kernel-guard.test.ts`）：只放行 `src/paint-blob/painting.ts` 这一个文件。
     - 内核口的白名单（`test/paint-kernel-surface.test.ts`）：多了 `StepOrderError`、`WriteToken`、`UndoStep` 三个名字。
   - 核心：`FlipError` 多带一个 `listenerErrors`，跟 `CommitError` 一样。组件做完自己的 swap 之后才叫作废的，它交回的记录照收。
   - `Blobs.load` 放进来的不进「上一次发布以来」那本账。`rewindTo` 回去的 blob 进那本账（随机走查出来的：以前漏报）。
   - 画拿着两份字节：打开时的那份，和最近一次 `toBytes` 编出来的那份。所以「撤销回到原来 = 原来那份对象」「重做回到改过的 = 重编的那份」都成立。
   - 画为每个内核步记一行「上一步是谁、碰没碰内容」，从摊开起一直涨，`distrust`、折回、`release` 时清掉。这是知道的增长，没量过多大。
   - 折回时要重编的，编码是异步的：编好之前像素留在内存里，`toBytes` 等它编好；编码失败只发一条警告，像素还在内存里，再摊开照样能用。
   - `distrust` 之后，这一步和这一次发布都照「内容变了」报（不知道变没变就当变了）。
   - 测试里的例外三处，都在文件头或旁边写明了：node 里的 zip 和 XML 垫片；内核的 `Selection` 类（选区组件只收现成的 `Selection`，没有别的公开造法）；第 7 条伸手进内核，把图块组件的 `swapRecord` 换掉。
   - 画的 subject 的影子：一次写成功之后，被写的那张画的影子照内核现在的样子重新拍。写本身对不对是内核的事，这里验的是历史对不对。JSON 那一份的影子是自己算的，这一处比它松。
4. **画的关口**（第 6 节）：
   - **过不了的是哪一条**：合同里「只报真不一样的」和「没变不动历史」。按这一页的定义，变没变按位置算；内核把净变化为零的写也封成一步，位置就动了，于是多报，历史也多一条。撞上的写有三种：
     - 在已经有图块的层上写一模一样的像素。图块组件只要图块换过手就封，不比字节。
     - 选区换成范围一样的新对象。选区组件只在是同一个对象时才认作没变（`sealRecord` 里的 `o.v === this._cur`）。
     - 加一层再删掉：内核封两步，位置走了两格。
   - **挡着的口**：内核的 `HostedSteps.onStep`，只要有一个组件封出了东西就交来一步；图块组件和选区组件的 `sealRecord` 都不比内容。
   - **试过什么**：
     - 上面三种写各直接试了一次：空层上写一样的像素不封步；画过的地方写一样的像素封步，报 `content: true`；同样范围的选区报 `content: false`（照片其实没变）；加一层再删掉报 `content: true`。
     - 把合同测试的判法临时放松成「只查少报」，跑了 70 次随机走，看看红的是不是只有这一类。结果多报 33 次，「没变却动了历史」9 次，别的错一次都没有：没有少报、没有样子不对、没有没 release。这个放松的判法只是临时脚本，已经删了，测试里照旧是原来的判法。
     - 没改合同，没改笨办法的判法，随机写里照样有这三种写。
   - **写成待办的**：
     - 摊开着的随机走种子 4、12、13（12、13 是带「一模一样的像素」那一组）；
     - 混着走种子 45；
     - 「往一层已经画过的地方写一块和原来一模一样的像素：不该报、不该多一条历史」。
     别的种子照跑，都绿。
   - **要过这一条有两条路，都越过这一页的定义，所以没做**：画在封步时比内容（图块逐字节比，选区比遮罩）；或者内核的组件自己认出净变化为零。走哪条由统筹定。
5. **户口有没有变**：变了，新加了第 5 处，见第 3 条。现在往外 16 条 import，往里 0 个文件。

### 第三刀「手势和命令表」（01:43 开工，02:11 做完五小段，02:16 写完这一节，没到 45 分钟的点）

> 写的人：Claude Opus 5.5（Catsup小弟，大刀第三刀），2026-11-22。

1. **做了什么**：
   - d7ae2612 第 1 小段：核心的落定之前的门 `Workpiece.commitGate`，加定点 1；登记册第 5 处的去向改成「长期留着」。
   - 6e4f9a0e 第 2 小段：`lib/undo/gestures.ts`，包括命令表、手势的五个动作、落定、`do`、直接写的手势。`json.ts` 加了 `copyJson`。例子命令放在 `test/undo-gestures-kit.ts`。测试对上老的第 11 到 18 条，加新定点 3 到 6、10、11。
   - f98f5ec0 第 3 小段：重新打开、`topSession`、`replay` 的测试。对上老的第 23 到 29 条，加新定点 7 到 9。
   - e6b9b3ca 第 4 小段：`lib/gesture-policy/index.ts`，只 import `lib/undo/index.ts`，里面是五格的小表、四张预设和 `GesturePolicies`。测试 `test/gesture-policy.test.ts` 对上老的第 19 到 22 条和第 33 条，加新定点 2。户口守卫里 `lib/gesture-policy` 进名单。
   - 8c279322 第 5 小段：`lib/undo/check.ts` 的 `checkCommand`。出口加了 `checkCommand`，`lib/undo` 的禁词加六个。测试 `test/undo-check.test.ts` 有体检，还有随机三百步跑 20 个种子。
2. **跑了什么、过没过**：
   - 每个提交之前都跑了 `npm run test:changed`，都绿；第 4 小段那次判成全套，3398 过 0 红。
   - 最后在 8c279322 上跑了一次 `npm test`：3433 过、0 红、10 待办，10 条待办都是第二刀就有的。`tsc` 干净。**现在全套绿的最近提交 = 8c279322。**
   - 新测试：`undo-gestures` 32 条，`gesture-policy` 16 条，`undo-check` 35 条。
   - 故意改坏：
     - 预演不倒回上一次预演：体检红。
     - `backTo` 不丢 `calls`：随机走红，种子 7、2026。
     - 走的人在小表退一级时不丢写过的：随机走红，种子 34、377。
     - 小表退一级退成原地：只有定点 P5 红，随机走不红。随机走比的是前后一致，不比小表按得对不对。
     - 体检第 3 条不比游标：不红，见第 3 条。
3. **和这一页不一样的、这一页没写的**：
   - **定点 4（直接写的手势加画）**：画在令牌开着时 `changes()` 什么都不报；核心发布时报告是空的就不叫订阅的人。所以测的是 `flush().why === "frame"`，没测订阅的人收到几次。
   - **定点 7 的额度那一半**：核心的挤法是「最新的一条一直在」，挤不掉原来那一条。测试照核心写：挤到只剩它，照旧 `"restored"`；「原来那一条不在了」只测作废那一种。统筹回了：照这样，施工单前面那一句统筹刀末自己改。
   - **重新打开时撤的那一下，订阅的人抛了（`ListenerError`）**：原样往外抛。撤已经做完，没有手势开着，原来那一条在重做那一头。统筹回了：照这样，统筹记账。
   - **越权怎么认**：命令跑的时候，落定的门换成一个会抛的。命令把那个错原样抛出来 = 越权；吞掉了 = 什么都没发生，不算越权。老的库把吞掉的也算越权，第 7 节写明了改。
   - **重新打开的手势**（定义没写到）：
     - 里面的命令越权：原来那一条重做回来。
     - 落定没成（`CommitError`）：同样重做回来。
     - 重跑记下的参数时抛了：`CommandMisuseError`，带 `cause`，原来那一条重做回来，没有手势开着。
   - **`replay` 里空的一条**：什么都不落定。
   - **体检认名字**：`Gestures` 不露命令表。`gestures.ts` 加了 `commandTableOf`，用 WeakMap 记每个 `Gestures` 用的哪张表。它只给 `check.ts` 用，不进 `index.ts` 的出口，`Gestures` 的公开面没变。
   - **体检第 4、5 条**：起点本来就有历史时，只看这一下多出来的那一条；没多出来 = 样子也得没变，不撤也不重放。老的起点总有一条搭起来的历史，没有这个问题。
   - **体检新加的两个保险**：`make()` 交回的东西有手势或一步开着 = 抛；`look()` 不交串 = 抛。
   - **体检第 3 条的「游标没变」**：游标是核心保证的，命令那一头造不出红来，所以弄坏它测试也不红。这一条留着当保险。
   - **小表怎么记**：哪个手势用哪张小表，记在 `GesturePolicies` 里，按手势对象认（WeakMap）。传进来没冻住的小表，拷一份冻住再记，调的人之后改手上那份不影响。四张预设照原样记，`policyOf` 交回的就是那一张。
   - **新定点 2 / 老的第 22 条**：老的用「规矩会拒」，新核心没有规矩表，换成落定的门来拒。
   - **随机三百步**：
     - 四张预设里没有一张的撤销键是「退一级」，不补走不到小表替手势 `backTo` 的那条路，所以补了一张。
     - 直接写的手势开着时，写、立记号、撤销键多给了几次。量过：退一级 68 次，其中 2 次真丢了写过的。
     - 种子 20 个，每一步都对拍。
   - **老测试里的「字节、戳、isDirty、freeze」那几半**：新核心没有这些，那是三维的工件那一层的事，归第四刀。都换成 `look` 的串，加上历史的条数和游标。
   - **户口**：`lib/gesture-policy` 进名单，现在是十个文件夹。另加一条：它往外只许指向 `lib/undo/index.ts`，统筹点过头。往外的条数没变（它指向的就在线上），往里 0 个。
   - **禁词**：加了 `policy`、`save`、`interrupt`、`idle`、`存盘`、`按键`；`lib/undo` 现有的文件一个都没有。
4. **老的逐条对上**（G = `commands-gestures`，P = `commands-policy`，R = `commands-reopen`，C = `commands-check`；新的写测试名的开头）：

| 老的 | 新的 | 对不上的地方 |
|---|---|---|
| G0 同名第二次、names、没有 run / replay 不对 | undo-gestures「同名第二次 = 抛…」 | replay 不对那半没有：新命令表没有 replay 这一格（命令都能重放） |
| G1 第 11 条 预演看到的就是落定的 | undo-gestures「老 G1」 | |
| G2 第 12 条 每一帧不依赖上一帧 | 「老 G2」 | |
| G3 第 14 条 取消无痕 | 「老 G3」 | 字节、戳、isDirty → 样子 + 历史的条数和游标 |
| G4 第 15 条 净变化是零 = nothing | 「老 G4」 | 戳没变那半没有（新核心没有戳） |
| G5 第 16 条 命令抛了 | 「老 G5」 | |
| G6 第 16 条之二 退到保存点之后再抛 | 「老 G6」 | |
| G7 第 17 条 3.7 的表 | 「老 G7」 | |
| G8 第 17 条 越权 | 「老 G8」+「老 G8 的另两种」 | 命令里叫撤销 = 核心自己抛，照「命令抛了」走；吞掉 = 不算越权（第 7 节） |
| G9 第 17 条 名字不认识、参数不是 JSON | 「老 G9」 | |
| G10 第 17 条 绕开底座 | 「老 G10」+ gesture-policy「老 P6」 | freeze 那半没有（新核心没有 freeze）；beforeSave(leaving) 关得掉 = 小表里 |
| G11 第 18 条 预演一千帧 | 「老 G11」 | |
| G12 do 交回返回值 | 「老 G12」 | |
| G13 import 只有自己和 workpiece | 户口守卫「lib/gesture-policy 出去的 import…」+ undo「lib/undo 只 import 自己目录里的文件…」 | |
| P1 四种预设 ×4 | gesture-policy「HELD」「HOVER」「PANEL」「MICRO」 | 逐格表照老的原样，一格没改 |
| P2 预设冻住、没有手势开着 | 「老 P2」 | 多测了重做那一头空的、beforeSave 种类不对 = 抛 |
| P3 3.4 第 1 条 小表不合法 | 「老 P3 + 老 R2」 | begin、reopen 都测 |
| P4 close none | 「老 P4」 | |
| P5 第 20 条 退一级 | 「老 P5」 | |
| P6 第 21 条 离开 | 「老 P6」 | 「freeze 不抛」= 核心没有一步开着 |
| P7 第 22 条 落定被拒 | 「老 P7 / 新定点 2」 | 规矩拒 → 落定的门拒 |
| R1 第 1 条 只打开最上面一条 | undo-gestures「老 R1」 | |
| R2 第 2 条 reopen(3) | gesture-policy「老 P3 + 老 R2」 | 「类型上过不了」那半没单写，运行时那半测了 |
| R3 第 23 条 | undo-gestures「老 R3」 | |
| R4 第 24 条 不改就落定、取消 | undo-gestures「老 R4」+ gesture-policy「老 R4」 | 落定、取消两种在前者，离开、打断两种在后者 |
| R5 第 27 条 打不开的都交 null | 「老 R5」 | 「条数不够」照之二改成「一条历史都没有」 |
| R6 带记号的 | 「老 R6」 | |
| R7 改成一条命令都没有 | 「老 R7」 | |
| R8 PANEL 重新打开、撤销键取消 | gesture-policy「老 R8」 | |
| R9 第 28 条 topSession | undo-gestures「老 R9」 | |
| R10 第 29 条 replay | 「老 R10」 | 「none 的」那半没有（命令都能重放） |
| C30 十二条例子 ×13 | undo-check「… 过体检」×13 | stroke 换成直接写的手势，不是命令，不进体检；removeItem 两种：起点有历史 / 没有 = 抛 |
| C30b 体检抓得到 | 「老 C30b」 | 多测了交回值不一样、只第一次抛、越权、起点开着、look 不交串 |
| C31 随机三百步 ×3 | 随机三百步 ×20 +「合起来每种动作都走到过」 | |
| C32 对着假引擎 ×3 | 没对上 | 显示还在老的线上，第六刀切换时补（第 7 节） |
| C33a 挤出再拉高 | gesture-policy「老 C33a」 | 历史只比 calls（新核心没有字节） |
| C33b 刀连切三刀 | 「老 C33b」 | |
| C33c 之二第 4 条 调上一刀 | 「老 C33c」 | 字节一样 → look 一样 + 历史的命令和记号一样 |

   新的、老的没有的：定点 1、3、4、5、7（两半）、8、9、10；重跑抛了、重新打开里越权和落定没成；「记下的小表」。
5. **户口有没有变**：多了一个文件夹 `lib/gesture-policy`，往外的条数没变，往里 0 个文件。

### 第四刀「三维的工件」（02:53 开工，03:28 做完六小段，没到 60 分钟的点）

> 写的人：Claude Opus 5.5（Catsup小弟，大刀第四刀），2026-11-22。

1. **做了什么**：
   - caf422ef 第 1 小段：稠密数组的成批直接改 `ArrayTable.touch`。声明的那一下三本账都记；失效照第 1 节；落定时查是不是有限的数。出口加了 `TouchView`。定点在 `test/undo-touch.test.ts`，稠密数组的合同随机走加了这个动作（`test/undo-arrays-kit.ts`）。
   - 10ace879 第 2 小段：画不许漏报（`blobs.ts`、`painting.ts`）；核心的 `beforeSeal`；JSON 的 `onPut`。测试在 `test/undo-hooks.test.ts`；第三刀的定点 4 换成真看报告（`test/undo-gestures.test.ts`）。
   - e397892a 第 3 小段：手势那一层收干净。拿掉临时换门；`Gestures` 公开 `table` / `history` / `busy`，不再露 `workpiece`；删了 `commandTableOf`。`check.ts`、`lib/gesture-policy` 跟着换调法。
   - b30cf69e 第 4 小段：`lib/asset-workpiece/index.ts` 前一半（四个组件、读写两个面、`load`、每个写的进门查、`copy`、`repoint`）和 `refs.ts`（依赖图、改指）。kit 是 `test/asset-workpiece-kit.ts`，十四条例子命令。定点 1、5、6、9。户口守卫和登记册一行也在这一段（见第 3 条）。
   - 4af9c130 第 5 小段：戳（`beforeSeal`）、规矩（`commitGate`）、`problems()`；定点 2、3、4、7、8；十四条命令加一个会抛的调法，十五个过体检（`look` 算上戳）。
   - fea65b82 第 6 小段：`test/asset-workpiece-walk.test.ts` 随机走对笨办法（20 个种子 × 300 步），户口守卫文件里加 `lib/asset-workpiece` 的禁词守卫。2f59d91e 给定点 2 补一条（见第 3 条）。
2. **跑了什么、过没过**：
   - 每个提交之前都跑了 `npm run test:changed`，每次都判成全套，依次 3443、3455、3457、3467、3493、3515、3516 过，都是 0 红。
   - 在 fea65b82 上跑了一次 `npm test`：3515 过、0 红、10 待办，10 条待办都是第二刀就有的；红线守卫过，画画内核那一套 637 过。`tsc` 干净。2f59d91e 上 `test:changed` 也是全套：3516 过 0 红。**现在全套绿的最近提交 = 2f59d91e。**
   - 新测试：`undo-touch` 10 条，`undo-hooks` 11 条，`asset-workpiece` 36 条，`asset-workpiece-walk` 21 条（20 个种子各一条 + 合起来每种动作都走到过）。随机走 20 个种子合起来铸了 433 对戳；每种动作都走到过，规矩拒了的也有。
   - 故意改坏：
     - 第 1 小段：`touch` 少记账，两处各少记一本：合同随机走都红。
     - 第 2 小段：拿掉三处补的报法（笔没抬时两种问法都报；一步开着每次都问到；落定那一次也问到）：三处都红。
     - 第 5 小段，6 处，每处 1 到 5 条红：
       - 不写戳；
       - 看法也打戳；
       - 几何的看法也打戳；
       - 拆掉规矩的门；
       - 依赖图只加不减；
       - 依赖图跳过对象。
     - 第 6 小段，随机走对着 7 处弄坏：
       - 抓到 4 处：
         - 表的看法也打戳，3 红；
         - 整张表去掉不打戳，12 红；
         - 挑戳的时候不滤掉已经不在的，21 红；
         - 依赖图只加不减，21 红。
       - 「blob 总打戳」「blob 里面报内容变了也不打戳」两处随机走不红，见第 3 条。这两处在定点 7 都红。
       - 「依赖图跳过数组」随机走不红，这是等价的改法，见第 3 条。
3. **和这一页不一样的、这一页没写的**：
   - **第 1 节 `touch`**：
     - 拿掉整张表之后，这张表上交出去的视图也失效。第 1 节列的失效里没有这一种。
     - 落定时查「是不是有限的数」，只查还活着的行、还在的列和表。这一步里后来删掉的行、换掉的列或整张表不查。
     - `rows` 每次交一份拷贝，调的人改它不影响账。
   - **第 2 节 画不许漏报**：统筹读出来的两处之外，落定那一次发布也会漏问。所以落定时把这一步碰过的 blob 并进「发布时要问的」里。这是照「每一次被问都要问到」做的，拿掉它测试会红。
   - **第 4 节 越权改了意思的测试，四条**：
     - 命令里落定（有东西 / 空的）；
     - 命令把落定的错吞掉；
     - 重新打开的手势里命令落定。

     现在都照第 4 节写：历史里多出半截的一条，手势关掉，抛 `CommandMisuseError`。别的测试只换调法，意思没变。
   - **户口守卫提前到第 4 小段**：`lib/asset-workpiece` 一 import `lib/undo/index.ts` 守卫就红，等到第 6 小段那一段就交不了绿。照第 6 节和 `lib/gesture-policy` 的先例：
     - 进名单，现在十一个文件夹；
     - 另加一条，往外只许指向 `lib/undo/index.ts`；
     - 登记册记一行。

     往外 16 条、往里 0 个，数没变。
   - **一样东西有哪几张表**：记一份「用过的种类」，只增不减，`kinds()` 挨个问。不扫全部表名，名单可能比真有的多，问到没有的就跳过。
   - **`sources` 交回的不是非空的串**：落定时抛，手势还开着。这一页没写。
   - **只删东西的一步不铸**：还在的东西里没有要换的。
   - **定点 8**：照这一页跳过下划线开头的字段。扫的时候看到 `history._wp` 确实摸得到核心，留给第六刀「库外不碰下划线字段」那条守卫。
   - **kit**：
     - 看法的列 `sel` 用 f64，因为 `touch` 只给 f64，随机走要成批改看法的列；
     - 规矩是「`tint` 不许是负数」。
   - **随机走**：
     - 加东西一律用没用过的 GUID。同一步删了又加回同一个 GUID 没在这里走，补成定点 2 的一条（2f59d91e）：
       - 带着戳的，加回来戳是 null，JSON 净变了，换新的一对，blob 跟着没了；
       - 本来就没戳、一字不差的，净变化是零，落定交回 `nothing`，不铸。
     - 第 6 节列的动作里没有画，所以 blob「自己没换、里面变了」这一路随机走走不到。那两处弄坏由定点 7 抓。
     - 依赖图对数组那一支，跳过它就落到「前后整块各数一遍」，结果一样，只是慢，所以不算漏。
     - 笨影子比的「内容」：
       - JSON 不算戳；
       - 表按对象是不是同一个、活着的行、内容的列来比，看法的列不算；
       - blob 按对象是不是同一个。

       表和 blob 撤销、重做之后还是原来那个对象，先量过。
     - 开着手势时只比已经在影子里的；新出来的该是 null。
   - **禁词**：`lib/asset-workpiece` 一个都没有；守卫带一行对照，确认真会红。`component` 照全局那条，也是 0。
4. **户口有没有变**：多了一个文件夹 `lib/asset-workpiece`，往外只指向 `lib/undo/index.ts`（在线上），往外的条数没变，往里 0 个文件。老的 `lib/workpiece`、`lib/undo-tables`、`lib/commands` 和它们的测试没动，画画内核的拷贝没动。

### 第五刀「文件库」（12:16 开工，12:43 做完五小段，没到 40 分钟的点）

> 写的人：Claude Opus 5.5（Catsup小弟，大刀第五刀），2026-11-22。

1. **做了什么**：
   - 57bcf543 第 1 小段：垫底两件。
     - `lib/undo`：`WorkpieceBlob.format`（非空、不含 `/`；`Blobs.load` / `set` 进门查，拒了什么都不动），`RawBytes(bytes, format)`。画的包装 `format` 恒为 `"ora"`。
     - `lib/asset-workpiece`：第五个组件「几何的说明」（`STORES.geometryNotes`，读 `geometryNotes`、写 `setGeometryNote`、`load.geometryNotes`；`remove` 一起拿掉、`copy` 照抄、变了换戳问门、不进依赖图）和 `busy`。
   - 746c9e67 第 2 小段：排版。`lib/catsup-file/types.ts`（契约号 7、八行类型表）、`format.ts`（JSON 的写法和读法、几何的读和写、`CannotWriteError`）。户口守卫的线上加 `lib/catsup-file`，登记册一行。
   - 79f82b8c 第 3 小段：进门。`files.ts`（`FileSource`、`memoryFiles`、`zipFiles`、`writeZip`）、`rule.ts`（`INDEX_RULE`）、`options.ts`、`door.ts`（`inspect`、`Door.open(drop)`、`OpenRefusedError`）、`file.ts`（`CatsupFile`、`create`、`applySnapshot`）、`index.ts`。**`CatsupFile` 的钉和回话整个写在这个提交里**，定点留到第 4 小段。kit = `test/catsup-file-kit.ts`（手写的五个包：盒子、带洞的面、房子、带 PNG 的材质、带 ora 的画）。
   - 861a6b45 第 4 小段：钉和回话的定点（第 2–9、12、13 条），`test/catsup-file-save.test.ts`。同一个提交里改了两处库：
     - `format.ts` 读几何多查两样：BOOL 只有 0 / 1；optional 的「没有」那一格是 0（见第 3 条）。
     - `door.ts` 放进试的工件时被拒的，照那个文件夹报丢得掉（见第 3 条）。
   - 66b0683d 第 5 小段：随机走 `test/catsup-file-walk.test.ts`（20 个种子 × 300 步）；户口守卫文件里加四条；登记册一行。
   - （跟着这一节一起提交）第 9 条补强：原来删的是没有备注的那一列，等于没测「删列之后备注还在」；改成删有备注的 `fc.hole`，写出去再读回来那条备注还在。
2. **跑了什么、过没过**：
   - 每个提交之前跑了 `npm run test:changed`，每次都判成全套，依次 3524、3532、3579、3594、3599 过，都是 0 红、10 待办（10 条都是第二刀就有的）；红线守卫过，画画内核那一套 637 过。`tsc` 干净。
   - 新测试：`catsup-file-format` 8 条，`catsup-file-door` 48 条（第 10 条那张坏包的表 39 行算在里面），`catsup-file-save` 14 条，`catsup-file-walk` 1 条（20 个种子合起来至少存 200 次、做成 3000 步，不到就红），户口守卫多 4 条（现在 11 条）。
   - 样本全是新编的：手写字节的五个包（`manifest.json` 和每份 JSON 的全文写在 kit 里，几何用 `writeSafetensors` 照手写的数造；F32 那几条 `writeSafetensors` 不收，测试里手拼文件头）；经公开的面造的在第 12 条（`create` → 手势 → 钉 → `writeZip` → `zipFiles` → 打开）和随机走。没读那 18 个冻住的包、老格式样本、老代码写的字节。
   - 故意改坏：
     - 存盘名单少一样（不给 `full` 时丢掉第一样）：随机走种子 7919 第 15 步红。
     - 「没有」那一格不查：坏包表那一行红。
     - 规矩少查一样东西：两条红（坏包表「号指着越界的行」、第 8 条落定被拒）。
     - 四条守卫：往禁词里加 `scene`、随机走的测试 import `door.ts`、`lib/asset-workpiece` 和 `src/` 各 import 一次字节库：都红。中间两次我把相对路径写错了一层，那两次不算，改对路径重弄过才算。
3. **和这一页不一样的、这一页没写的**：
   - **几何的说明来回之后按名字排**：safetensors 文件头里的 `__metadata__` 写的时候排序，读回来的说明是按名字排的，不是写进去的先后。测试照排过的比。
   - **JSON 里像整数的键先后会变**：文档是 JS 的对象，`"1"`、`"20"` 这种键 JS 自己排在最前面，写出去也就排在最前面。手写的样本里没有这种键，没测。
   - **只有看法列的种类，写出去就没了**：看法不写，一个种类的列全是看法，文件里就没有它的数组，读回来没有这个种类。随机走里的 `k` 带着内容的列，没走到这一路。
   - **认内容文件靠名字前缀**：文件名的前缀（点之前）是八行里某一行的内容名（`image`、`audio` ……）才当内容文件；是别的类型的内容名 = 「这个类型不带内容」，谁的都不是 = 「不是这个类型有的文件」。这一页只写了两种情况，没写怎么分。
   - **进门试的那一份工件，内容一律放 `RawBytes`**：不叫工厂，免得一张画建两次。所以工厂建出来的格式名不对，`inspect` 看不出来，`open()` 时才抛（普通的 `Error`，不是 `OpenRefusedError`）。第 13 条照这个测的。
   - **丢掉的那几条在 `differences()` 里 `guid` 是 null**：丢的是路径，不一定认得出是哪样东西。
   - **「钉的时候号指着死行 = 抛」从公开的面到不了**：文件库的工件一直装着 `INDEX_RULE`，死号在落定那一下就被拒了。这一条在排版那一段（`format.ts` 的 `writeGeometry`）测。第 8 条从公开的面测的是落定被拒。
   - **存档点的戳 = `_etag`，另外比 `_type`**：类型换了也算改过；换了类型的那样东西，`remove` 里有它原来那个类型的文件夹。
   - **读几何多查两样**（第 4 小段加的）：BOOL 只许 0 / 1；optional 列标成「没有」的那一格必须是 0。这两样工件的表进门会查，以前这样的文件会让 `inspect` 自己抛出去。现在报成那个文件夹的问题，丢得掉。BOOL 里有 2 的包 `writeSafetensors` 不肯造，所以坏包表里只有「没有那一格不是 0」那一行；BOOL 的查法没有测试。
   - **进门多一道保险**：放进试的工件时被拒的（照理第 5 节都查过了，不该有），报成那个文件夹丢得掉，`reason` 是 `load: …`，不让 `inspect` 抛出去。现在没有测试走到它。要不要留着由统筹定，不留就删掉那几行。
   - **第 5 条看法的列用 f64**：`touch` 只给 f64，和第四刀的 kit 一样。
   - **测试只经公开的面，有一个写明的例外**：第 2 小段的 `test/catsup-file-format.test.ts` 直接 import `lib/catsup-file/format.ts`，因为那里要一个字节一个字节对单个文件，公开的面上只看得到整份包。守卫里写成名单 `CATSUP_FILE_INSIDE`，只许减。这一条还没改成经公开的面，**算没做完的**；要改的话，把那 8 条拆进手写包、经 `inspect` / `freeze` 比字节。
   - **禁词**：`lib/catsup-file` 一个都没有（大小写都算，注释也算）；守卫带一行对照，确认真会红。
4. **户口有没有变**：多了一个文件夹 `lib/catsup-file`，往外只指向 `lib/undo/index.ts`、`lib/asset-workpiece/index.ts`、`lib/binary-layout/index.ts`（都在线上），往外 16 条、往里 0 个文件，数没变。`lib/` 和 `src/` 里 import 字节库的只有 `lib/catsup-file` 和老的 `lib/workpiece/codec.ts`。老的 `lib/workpiece`、`lib/undo-tables`、`lib/commands` 和它们的测试没动，画画内核的拷贝没动。

### 第五刀之二「撤销库的口子」（19:24:29 开工，20:06:43 做完五小段并跑完 `npm test`，没到 1 小时的点）

> 写的人：Claude Opus 5.5（Catsup小弟，大刀第五刀之二），2026-11-22。

1. **做了什么**（一段一个提交，都在 `lib/undo/` 和测试里）：
   - 5513d508（19:35:43）第 1 段：JSON 组件的口子。放 / 插 / 删、带身份的地址、`find`、变动报告每个名字带 `touched`；`show.ts`（报错里显示值）。测试 = 新文件 `test/undo-json-ports.test.ts`（第 7 节第 1–10 条）+ `undo-json-kit` 的随机走。
   - 6eab2486（19:43:46）第 2 段：额度和「什么算 JSON」。记录估多大不再转字符串，撤销重做之后重新估；`checkFreeze` / `copyJson` 并成一个走法（U11），冻过的值按对象记下；`check.ts` 逐样比、拿掉 `canon`；`arrays.ts`、`blobs.ts` 报错里的 `JSON.stringify` 换成 `show`。测试第 11、12、23、24 条。
   - 9b5ab202（19:50:37）第 3 段：新文件 `lib/undo/ranged-bytes.ts`（`RangedBytes`，4096 字节一块、改哪块抄哪块），`index.ts` 出口加 `RangedBytes`、`RangedBytesChanges`。测试 = 新文件 `test/undo-ranged-bytes.test.ts`（第 13–17 条）+ `undo-blobs-kit` 的 `rangedSubject` 随机走。
   - e9aae57b（19:54:25）第 4 段：热循环。arrays 不再另记「声明了哪些行」，落定时照这一步旧值的账查碰过的 f64 格；`TouchView.rows` 同一个数组；进过门的命令再进门原样用；`Gesture.calls`、`History.entries()` 没变时交回同一个冻住的数组。测试第 18–20 条（`test/undo.test.ts`）。
   - 5ac5aa20（20:05:52）第 5 段：收尾的路上再出错 + 定义没写到的几处。
     - `core.ts`：`CommitError` 多 `suppressed`、`voided`；`FlipError` 多 `suppressed`；落定失败的取消、撤销重做往回对调，每一下都包起来，别的照样收，回不去 = 经核心内部的 `History._voidNow` 作废整条历史（叫 `onVoided`）；U12 门 / 口叫完查这一步还开着没有。
     - `gestures.ts`：`CommandMisuseError(message, { cause, suppressed })`；越权的收尾把取消、重做回来抛的收下挂上；U4、U9 在 `reopen()`。
     - `arrays.ts`：S2 账本的号每个 `Arrays` 自己数、快用完换一轮（`_setBookSeqForTest` 是测试用的下划线口）；S3 `loadTable` 放进来就拍照。
     - 测试第 21 条（表的三行各一条）、第 22 条（U4、U9、U12、S3 各一条，S2 两条：一条定点、一条随机走）。
2. **跑了什么、过没过**：
   - 每段提交之前跑了 `npm run test:changed`，都是 0 红。第 3、4、5 段那几次都判成全套：3644、3647、3656 过，10 待办（都是以前就有的），红线守卫过，画画内核那一套 637 过。第 1、2 段是压缩之前做的，当时的条数这里没留下，不写。
   - 最后 `npm test`：327 个文件，3656 过，0 红，10 待办，红线守卫过，画画内核 637 过；`tsc` 0 错。末尾有一条和这一刀无关的提醒：`exact-math.test.ts` 读文件花了 2.2 秒、没进 `test/par.mjs` 的 `EXPENSIVE_FILE_READERS`。没动它。
   - `test:changed` 末尾建议跑探针 `probe-autosave-resume-race`（同步那边的）。这一刀没碰 `src/`，没跑。
   - 故意改坏（第 5 段）：换轮时列的账不重新盖号 → S2 定点那条红；`loadTable` 不拍照 → S3 那条红。改坏之后都还原了。
   - 禁词（`guid|etag|asset|paint|policy|save|interrupt|idle|存盘|按键`，注释也算）和 `JSON.stringify` / `JSON.parse` 在 `lib/undo/` 里都是 0 处。
3. **和这一页不一样的、这一页没写的**：
   - 第 1 段：清单里那一项的身份字段不许经键改掉、拿掉（改了就不再是带身份的清单）。对着大字典一次写好几个名字时 `onPut` 抛了，别的名字照样写完，最后抛第一个。地址里有一步写坏了 = 抛。`ids` 是空的也问门。
   - 第 2 段：额度估计里节点的每一格算 8 字节。所以长清单里改一项，估的数随清单长度涨，第 11 条用窄的骨架测。撤销重做之后重新估时抛了，当对调失败处理。第三刀那条「`look()` 必须交字符串」照第 6 节拿掉了。
   - 第 3 段：发布之后，「这一段自己抄过的块」也清空。不然发布交出去的那一份会被原地改掉，下一次报不出变化。release 是经「把历史挤掉」测的。
   - 第 4 段：这一步旧值的账里也有普通写法写的格，落定时再查一遍不碍事。optional 列「没有」的格跳过。`backTo` 什么都没去掉时 `calls` 还是同一个数组。进过门的命令按对象认，历史里记的就是那几个对象。
   - 第 5 段：
     - **S5 没动**：`test/undo.test.ts` 读 `_log` 那条旁边的注释第二刀已经写了。
     - **落定失败的取消**：封了的那份记录往回对调抛了，就不再 `dispose` 它（它的状态不可信，历史也作废了）。`dispose` 抛的只挂在 `suppressed` 上，不算回不去。取消那一份发布不是订阅的人抛的（是组件的 `changes` 抛了），也挂在 `suppressed` 上，`CommitError.changes` 交一份空清单。
     - **作废时说是谁**：落定和对调两处都写回不去的那个组件，`why` 写清是哪一下回不去。
     - **`onVoided` 的人抛的，两处放的地方不一样**：落定那条挂在 `CommitError.suppressed` 上，排在组件的错后面（`CommitError.listenerErrors` 原来就是取消那一份发布的订阅者，没挪）；对调那条照旧在 `FlipError.listenerErrors`，`suppressed` 只放往回对调抛的。要不要统一由统筹定。
     - **U4 之后命令重跑又抛**：抛 `CommandMisuseError`，撤销时那个 `ListenerError` 挂在 `suppressed` 的第一个。
     - **U9 取消的路上订阅的人又抛了**：没有地方挂，丢了。拒的那个错是原样抛的，不能往它身上加东西。没有测试走到这一路。
     - **U12** 抛的是普通的 `Error`（不是 `RefusedError`、`CommitError`）。口里面那次落定已经进了历史，外面不再封第二条。
     - **S2 号的做法**：以前是整个文件一个全局计数，现在每个 `Arrays` 自己数。按行的号带「第几代」。换一轮 = 代数加一、号从头数，还开着的账（这一步的、发布以来的、每段的）换新号、把记过的行重新盖上；别的按行的号代数对不上，下次被碰到时整条清掉。改坏「列不重新盖号」时，只有定点那条红，随机走那条没红：随机走没走到「同一行在换轮前后都写、再回到记号」。
     - **S3 抓到之后**：照片不重拍，这一步之后的取消那一次发布也会再抛同一处。这是开发检查原来就有的样子，没改。
     - `CommandMisuseError` 的构造改成 `(message, { cause?, suppressed? })`，以前的 `new CommandMisuseError(msg, { cause })` 照样能用。
4. **户口有没有变**：没有新文件夹。`lib/undo/` 里的文件还是只 import 同一个文件夹里的 `./x.ts`；多的文件是 `ranged-bytes.ts`、`show.ts`。`lib/asset-workpiece`、`lib/catsup-file`、`src/paint-blob`、`lib/gesture-policy` 没动，老的 `lib/workpiece`、`lib/undo-tables`、`lib/commands` 和画画内核的拷贝没动。

### 第七刀「JSON 改成原地改，订阅的合同定下来」（21:29:11 开工，23:08 做完五小段和 4½ 两半、跑完 `npm test`；过了 75 分钟的上限，没到 110 分钟的点，中间统筹加了 4½ 前后两半）

> 写的人：Claude Opus 5.5（Catsup小弟，大刀第七刀），2026-11-22。

1. **做了什么**（一段一个提交）：
   - f1661594（21:37:17）第 1 段：asset 那一层的读写面换成放 / 插 / 删 + `find`，`set` / `setIn` / `rebuild` 拿掉；量的脚本 `scripts/json-in-place-measure.mts`（不进 `npm test`），量了第一次。
   - 12e05738（22:30:24）2a：JSON 组件原地改。值不冻，写在原处；交进来的一律抄；三本账；「真没变」只看账倒推；原样放回；onWrite 先做成一条指令做完叫一次；引用关系表接 onWrite。
   - 7e9ca961（22:37:07）2b：订阅改成逐下叫（五种原始的写，每做完一下当场叫）；引用关系表照第 3 节逐下数。
   - fc98d586（22:42:03）2c：账和记录里不带字典全部的键。删键每一下都记、带上删之前排第几，倒回去放回那一位。
   - dfae5c3e（22:48:02）第 3 段：开发模式的只读壳 `devChecks`，三个夹具默认开着。
   - d9cc18a8（22:57:05）4½ 前半（第 5½ 节）：字典删键只扫一遍。指令里一个字典扫一次，倒着做一律不扫，位置照那一行抄（加在最后 = 记「最后」）；「真没变」倒推时认「最后」。
   - aff7c932（23:01:34）第 4 段（第 5 节）：`freeze()` 里当场叫 `toBytes()`；落定失败、收尾回不去、整条历史作废时，`onVoided` 的人抛的进 `CommitError.listenerErrors`（和 `FlipError` 一样），`suppressed` 只放组件收尾时抛的。
   - 51b94161（23:06:34）4½ 后半（第 5½ 节后半）：倒着放的时候键的先后攒到最后排一次（`_play` 包住 `rewindTo`、落定时倒回没变的名字、`swap`）；订阅的合同补那一句。
2. **两次量**（第 6 节，`node scripts/json-in-place-measure.mts`，node v24.21.0，五千项，六十帧，前五帧不算）：

   | | 第一次（第 1 段后，冻住的存法） | 第二次（全部做完） |
   |---|---|---|
   | 每帧改全部：平均 / 中位 / 最慢 | 10.6–11.1 / 8.7–9.3 / 32–46 ms | 13.5 / 10.9–11.7 / 31–32 ms |
   | 每帧改全部：落定 | 3.1–3.6 ms | 4.6–6.0 ms |
   | 每帧改一项：平均 / 中位 | 0.30–0.33 / 0.29–0.32 ms | 0.029–0.034 / 0.023–0.024 ms |
   | 每帧改一项：落定 | 0.67–0.69 ms | 0.15–0.17 ms |

   - 「每帧改全部」那 13.5 毫秒拆开看：`flush`（新建 OldView 的那一份在这里面）平均 0.74 毫秒，剩下的是 `preview`（回到记号倒着放五千格 + 命令放五千格）。统筹说的「超过 2 毫秒再动 OldView」，我读成 OldView 那一份超过 2 毫秒；它不到 1 毫秒，**OldView 和 `_marks` 都没动**。
   - 4½ 要的那一种（十万个键的字典，一条指令删一千个键）：

     | | 指令 | 落定 | 撤销 | 重做 |
     |---|---|---|---|---|
     | 4½ 之前（1 次） | 10983 ms | 86 | 32310 | 11430 |
     | 4½ 前半之后（1 次） | 16 | 109 | 34515 | 42 |
     | 4½ 后半之后（单独跑，3 次中位） | 15.7 | 100.7 | 153.9 | 70.7 |
     | 第二次量里（5 次中位） | 14.9 | 86.2 | 123.6 | 66.6 |

3. **跑了什么、过没过**：
   - 每段提交之前都跑了 `npm run test:changed`，每次都判成全套（这一刀改到了 `test/run.mjs`），都是 0 红：3656（第 1 段）、3673（2a）、3674（2b）、3675（2c）、3679（第 3 段）、3683（4½ 前半）、3685（第 4 段）、3687（4½ 后半）。
   - 最后 `npm test`：328 个文件，3687 过，0 红，10 待办（都是以前就有的），红线守卫过，画画内核 637 过；`tsc` 0 错。
   - 故意改坏（改完都还原了）：
     - 2a 三处各有红；2b 引用关系表两处 11 / 8 红；2c 两处 16 / 10 红；第 3 段五处 1–7 红。
     - 4½ 前半四处 2 / 5 / 5 红，倒推不照引擎排 1 红。
     - 第 4 段：`toBytes` 退回微任务 1 红，作废的错放回 `suppressed` 2 红。
     - 4½ 后半：不排 25 红，插的位置错 25 红。
   - 禁词和 `JSON.stringify` / `JSON.parse` 在 `lib/undo/` 里都是 0 处；`lib/` 里英文 component 的守卫过。这一刀没碰 `src/`，探针没跑。
4. **和这一页不一样的、这一页没写的**：
   - 第 1 段：只测 `setIn` 走下标的那两条随 `setIn` 一起拿掉了。`setIn` 的随机走换成字典里放 / 删一格；kit 里 `setIn` 的参数换成 `at` + `name`；引用关系的测试改的是 `mat.ref`。
   - 2a / 2b：
     - `load` 抄一份进来，也叫 onWrite，不记进发布那本。
     - `repoint` 没有要换的就不写；它按 property 逐个放，`copy` 出来的不再和原来共用 property 对象。
     - `setView(undefined)` 走 `delete`（ids 为空）；戳是两次带 `sub` 的放。
     - 「真没变」逐样比，比施工单的放宽更严。
     - 放回同一个对象算真写；原始值换成同一个值不算。
     - 读 `_log` 的那条测试改读 `_segs`。
     - onWrite 在 `swap` / `seal` 里抛：这一下照样做完、最后抛。这是一处风险，没有专门的测试。
     - 2a 先做的是一条指令攒一批叫，2b 换成逐下叫。
   - 2c：每一行删带位置（这一页写的是「键的先后」整份记）。
   - 第 3 段：
     - 报错文字写「this store」，不写 component（`lib/` 里英文 component 的守卫）。
     - 第 9 条关着不包那一条用同一个对象的比较代替 `isProxy`（`node:util` 的类型 tsc 拿不到）。
     - `copyJson` 不在公开的面上，经 `put` 测。
   - 4½ 前半：
     - 把「加在最后」倒回来、反过来的那一行照抄「最后」。
     - 「真没变」倒推完照引擎排键的规矩排一次：数组下标样子的键在前、照数排。
     - 加了一条：数字样子的键混着加删撤重做，和普通对象一样。
   - 第 4 段：
     - 第五刀之二第 21 条那条老测试照新分栏改了（以前 `onVoided` 抛的在 `suppressed` 第二个）。
     - 第 14 条要的「能按范围改的字节」，是在测试里给 kit 的命令表多定义两条（`setRanged` / `writeRanged`），没有加进 kit。
     - `toBytes()` 同步抛的也包成被拒的 Promise，交不出字节照旧在 `files()` 那里报。
     - 文件库的测试里已经没有 `setProperty` / `setIn`。
   - 4½ 后半：
     - 「放回第几位」是插进清单的那一位；「最后」的数字样子的键照引擎的规矩插在前头那一段。
     - 拿掉时，那一位对不上就按名字找。
     - **重做比前半那次慢一点（42 → 67–71 毫秒）**：重做也是一次倒着放，每个删都在清单里挪一次位。
     - **代价跟着变了**：一次倒着放里，只要一个字典加过删过键，就取一次 `Object.keys`、做完比一遍。所以撤销「往十万个键的字典里加了一个键」现在要走十万个键一遍；以前是常数。
     - 订阅那一条：撤销放回 `ref` 键和另一个键的字典，测在 `test/asset-workpiece.test.ts` 第 11 条旁边。
5. **户口有没有变**：
   - 没有新文件夹，`lib/undo/` 没有新文件，里面还是只 import 同一个文件夹里的 `./x.ts`。
   - `lib/asset-workpiece` 多传一个 `devChecks`。
   - `lib/catsup-file/file.ts` 只改了 `freeze()` 那一处。

### 第七刀的补 第一步「剖析」（23:19:47 开工，23:26 做完；没到 15 分钟的点；只量，`lib/` 没动）

> 写的人：Claude Opus 5.5（Catsup小弟），2026-11-22。

1. **怎么量的**（脚本 = 新文件 `scripts/json-batch-profile.mts`，不进 `npm test`；场景同量的脚本的「每帧改全部」：五千项、量 60 或 200 帧、前 5 帧热身不算；node v24.21.0）：
   - 粗的几行：在原型上包计时（`JsonStore` 的 `rewindTo` / `put` / `changes` / `_named`，每帧只叫几次，包的开销可以不计）；命令里自己掐造值和 `w.put` 的时间；垃圾回收用 `PerformanceObserver` 收 gc 条目。跑了 3 次。
   - 细的几行：`node:inspector` 只在量的那 200 帧里开 CPU 采样（每 25 微秒一个），按「文件:行」收自己的时间，再沿调用栈往上找最近的 `rewindTo` / `put` / `changes` 分到哪一半。跑了 2 次，下表取平均，两次之间每一类差不到一成。采样合计 13.66 ms/帧（开着采样墙上 13.3–14.0，不开 12.9–14.1）。
   - 行里内联进来的小函数，算在它源码的那一行上（比如 `isObj` 在 `resolve` 里算找目标，`hasOwn` 在 `_key` 里算改值本身）。
2. **一帧里每一步各占多少**（百分比按 13.66 ms 算）：

   | 哪一步 | ms/帧 | 占 |
   |---|---|---|
   | 1. 命令自己造五千个值（身份是先建好的一个数组，每帧不另造） | 0.07–0.09 | 0.6% |
   | 2. 手势和核心那一层（preview / flush 里除去叫命令和三个组件之外的） | 0.11 | 0.8% |
   | 　asset 那一层（`w.put` 拼路、转给 `JsonStore`） | 0.08 | 0.6% |
   | **3. 重写那一半（`JsonStore.put`）** | **8.16** | **59.7%** |
   | 　登记「它上面是谁」（`_key` 里 `PARENT.set(v, d)` 那一行） | 3.23 | 23.6% |
   | 　叫订阅（引用关系表 `refs.write` 1.38 + `_say` 0.03） | 1.41 | 10.3% |
   | 　抄进来（`copyIn` → `take`：查 JSON + 抄） | 0.98 | 7.2% |
   | 　两本账（`first` 查是不是第一次 + 造行、push） | 0.87 | 6.4% |
   | 　路上的节点进账（`_marks`） | 0.43 | 3.1% |
   | 　找目标（身份 → 位置、`resolve`、`_container`） | 0.43 | 3.1% |
   | 　身份对照要不要丢（`PARENT.get(d)` + `INDEX.get(L)?.delete(k)`） | 0.32 | 2.3% |
   | 　「写过哪几处」（`addT` 两本：`new Set(ids)` + 加身份） | 0.27 | 2.0% |
   | 　改值本身（`hasOwn` / 比旧值 / `d[k] = v`） | 0.13 | 1.0% |
   | 　分派（put 里逐个叫 `_key` 的循环） | 0.08 | 0.6% |
   | **3. 回到记号那一半（`JsonStore.rewindTo`）** | **3.41** | **25.0%** |
   | 　叫订阅（引用关系表） | 1.35 | 9.9% |
   | 　两本账（发布那一本：查第一次 + 造行） | 0.46 | 3.4% |
   | 　登记「它上面是谁」（放回去的是原来那个对象） | 0.37 | 2.7% |
   | 　路上的节点进账（这一段的 dirty 并进发布那本） | 0.31 | 2.3% |
   | 　造反过来的那一行（`_undo` 交回的新行） | 0.24 | 1.7% |
   | 　倒着放的循环（走账 + `hit.add`） | 0.22 | 1.6% |
   | 　身份对照要不要丢 | 0.19 | 1.4% |
   | 　「写过哪几处」（`addAcc`） | 0.14 | 1.0% |
   | 　改值本身 | 0.11 | 0.8% |
   | 　抄进来、找目标 | 0 | 倒着放不抄不找 |
   | 　回到记号的壳 / 键的先后（`_play`） | 0.01 | 0.1% |
   | **6. 发布（`changes("publish")`）** | **0.63** | **4.6%** |
   | 　倒推旧值（`_named` + `OldView`） | 0.60 | 4.4% |
   | 　冻 `touched` | 0.014 | 0.1% |
   | **7. 垃圾回收** | **1.18** | **8.6%** |

   粗的那一套对得上：重写 8.3–8.9 ms，回到记号 3.4–4.3 ms（这两个数里包着当时碰上的垃圾回收），发布 0.68–0.79 ms（`_named` 0.66–0.76）；垃圾回收每帧 1.2–1.7 ms（每帧 0.37–0.4 次）。
3. **三个参照**（各自单独一个进程，平均 / 中位）：

   | | 一帧 |
   |---|---|
   | 下限：普通对象 `item.at = [x, y, z]` | 0.10–0.11 / 0.04–0.05 ms |
   | 稠密数组：`Arrays` 一张五千行、一列三个数的表，走命令的手势每帧 `set` 全部五千行 | 0.98–1.07 / 0.84–0.95 ms |
   | 直接用 `JsonStore`（不挂引用关系表、不经 asset 那一层） | 9.2–10.0 / 6.6–7.7 ms |
   | 对照：经 asset 那一层（同一个脚本，单独一个进程） | 13.5–14.0 / 10.8–12.4 ms |

   经 asset 那一层比直接用 `JsonStore` 多 4 毫秒左右，比上表里订阅 + asset 那一层的 2.8 毫秒多。剩下的我读成：引用关系表每一下 `new Map` 多出来的垃圾回收。这一点没有单独量。
4. **量不准的、没坐实的**：
   - **`PARENT.set` 那 3.2 毫秒的原因没坐实。** 同一行在回到记号那一半只要 0.37 毫秒。两边的差别是：重写放进去的是这一帧新抄的数组，弱表里是新键；倒回去放的是原来那个数组，键已经在里面。单独一个小对照（node 里一张弱表，五千个新数组 vs 五千个已经在里面的）是 1.0 ms 对 0.24 ms，方向对，但量级（1.0）对不上真场景的 3.2。我猜是真场景里弱表一直挂着上几帧死掉的数组，要等垃圾回收才清掉，表越涨越大；这是猜的，没量。
   - 垃圾回收是谁造的垃圾，分不出来。每帧新造的大宗有：命令的五千个数组、抄进来的五千份、两本账的行、倒回去造的反过来那一行、引用关系表每一下一个 `new Map`（两半合计一万个）。
   - 「两本账」里查第一次（`Map` 按对象查）和造行没拆开：同一行代码。
   - 采样是按行分的，`_key` 里 788 行同时有 `first` 的循环和造行，算进两本账；789 行 `d[k] = v` 算改值本身。
5. **户口有没有变**：多一个脚本 `scripts/json-batch-profile.mts`。`lib/` 没动，测试没动，没跑 `npm test`。

### 第七刀的补 第二步「照数削第一批」（23:30:27 开工，23:45 做完；Claude Opus 5.5，Catsup小弟）

**提交**：296de148（七处 + 测试）、c364d4f9（抄进来查环改用「上面这几层」的数组 + 量的脚本加「字典加一个键」）。两次提交前都跑了全套：3690 过 0 红。

**做了什么**（编号照这一页）：
1. `PARENT` 整个拿掉。另记 `INDEXED_BY`（模块一级，`Set<字段名>`，只进不出）：`idIndex` 建对照时放进去；`_key` 真写了一格、键名在里面 = `INDEX` 换成新的弱表。清单插、删、换一项照旧。取舍写在文件头不变量 5 下面。
2. 引用关系表：数到一个引用直接记进两张表（`#add`），不先收进一个 Map。**先记加的、再记减的**，没变的一对引用中途不会掉到 0、被删掉又重建。判断「是不是引用」、数键都用 `for…in` 加自己的键判断，不取 `Object.keys`（不造数组）。
3. 抄进来：报错那句话真要抛的时候才拼。路径数组、「哪一处」、查环用的东西共用一份，套着叫（交进来的值的读取器里再叫抄进来）时里面那一次用自己的。**查环改成「上面这几层」的数组**：头 32 层在数组里一个一个比，更深的才进 Set。
4. `_undo` 加一个参数，表示要不要交回反过来的那一行。回到记号、落定时倒回没变的名字都传「不要」，只有对调传「要」。
5. `resolve` 不再把最后落脚的容器放进路上的节点（`sub` 中间经过的照旧放）；从根到指令容器那一段照旧一条指令一次。`OldView` 遇到同一个对象时，除了查路上的节点，再查它在账里有没有行：有行 = 写过。
6. 倒着放时一个字典只在第一次碰到「放回第几位」（位置不是「最后」）才取一次 `Object.keys` 开始记；删键时没记着的字典就直接删。`_orderOf` 没人用了，删掉。
7. `copyJson` 从 `lib/undo/index.ts` 交出去。

**测试**：
- 随机走里每走一步，按 id 或 k 找一次，和模型比（`undo-json-kit.ts findCheck`）。它用自己的随机数，原来那几条走法一步不变。弄坏第 1 处（拿掉作废那一行）：种子 703、704 在这一步上红，第 131 行原有的那条也红。
- 第 6 处三条（`undo-json-in-place.test.ts` 末尾）：一步里加一个键再落定、撤销、重做；同一步里加在最后、删前面的、加数字样子的键混着来；预演时每帧回到记号再加键、删键，然后落定、取消。
- 第 1 处单独的那条测试原来就有：「对着 k 找过一次，再对着 id 改一项里的 k：再对着 k 找 = 新的；撤销之后又是旧的」。

**和这一页不一样的地方**：
- **第 2 处「前后都不是对象就进门走」只用在不碰 ref 的写上。** 碰 ref 的字典（字典自己有 ref 键，或者写的就是 ref 这一格）照旧整个字典重数。原因：`{ref: "a"}` 把 ref 换成 `"b"`，或者删掉别的键、让字典变成引用，前后两个值都不是对象，引用数照样会变。照字面进门就走会少记，和「不改对外的意思」冲突。我按「不改意思」做了，没有停下来问。
- 第 3 处第一版用的是共用一个 Set，每次叫先清空。剖析出来抄进来反而从 0.98 涨到 2.14 毫秒。我的推断（没去引擎里核）：V8 清空一个 Set 会换一张新底表，而且每个值加一个删一个，表会反复重整。所以改成上面说的数组，多了 c364d4f9 这一个提交。
- 量的脚本 `scripts/json-in-place-measure.mts` 加了 `dictAdd`。

**量**（node v24.21.0，这台机器；每一项先跑热身帧）：

| | 第七刀（e9cae119） | 这一步（c364d4f9） |
|---|---|---|
| 每帧改全部：平均 / 中位 | 13.466 / 11.68 ms | 5.56–6.48 / 4.65–5.27 |
| 每帧改全部：落定 | 5.957 | 4.09（另有一次 8.45，是刚跑完全套、负载 4.4 时量的） |
| 每帧改一项：平均 / 落定 | 0.029 / 0.170 | 0.028 / 0.21–0.23 |
| 十万键字典删一千键：指令 / 落定 / 撤销 / 重做 | 14.857 / 86.174 / 123.629 / 66.644 | 15.5 / 84.9 / 132.5 / 42.8（第一次提交后那遍：13.8 / 85.5 / 133.2 / 39.9） |
| 十万键字典加一个键：指令 / 落定 / 撤销 / 重做 | 没量过 | 0.09 / 72–76 / 41–45 / 35–46 |
| 参照：直接用 JsonStore（平均 / 中位） | 9.2–10.0 / 6.6–7.7 | 5.0–6.8 / 3.7–6.7 |
| 参照：稠密数组 | 0.98–1.07 / 0.84–0.95 | 0.90–0.93 / 0.82–0.83 |
| 对照：经 asset 那一层（同一进程） | 13.5–14.0 | 7.3–7.6 |

「加一个键」的指令本身只要 0.09 毫秒，可落定、撤销、重做都要几十毫秒，随字典的键数涨。我推断是发布时的倒推：字典里有加或删，倒推那一段就给整个字典拷一份键、排一次序。这只是读代码的推断，没剖析过。按这一页，「发布时的倒推」这一批不动。

**剖析表**（同一个脚本 `PROF=1`、25 微秒采样，两次取平均；行号照新文件重新对过，一行归哪一类和第一步一样；单位 ms/帧）：

| 行 | 第一步 | 这一步 |
|---|---|---|
| **重写那一半** | **8.16** | **4.06** |
| 　登记「它上面是谁」（PARENT） | 3.23 | 0（拿掉了） |
| 　叫订阅（引用关系表 + `_say`） | 1.41 | 0.85 |
| 　抄进来 | 0.98 | 1.32（见下面） |
| 　两本账 | 0.87 | 0.61 |
| 　找目标 | 0.43 | 0.45 |
| 　路上的节点进账 | 0.43 | 0.01 |
| 　身份对照要不要丢 | 0.32 | 不到 0.005 |
| 　写过哪几处 | 0.27 | 0.21 |
| 　改值本身 | 0.13 | 0.36 |
| 　分派 | 0.08 | 0.05 |
| **回到记号那一半** | **3.41** | **1.33** |
| 　叫订阅 | 1.35 | 0.16 |
| 　两本账 | 0.46 | 0.39 |
| 　PARENT | 0.37 | 0 |
| 　路上的节点 | 0.31 | 不到 0.005 |
| 　造反过来的那一行 | 0.24 | 0.03（只剩分派） |
| 　倒着放的循环 | 0.22 | 0.07 |
| 　身份对照 | 0.19 | 不到 0.005 |
| 　写过哪几处 | 0.14 | 0.13 |
| 　改值本身 | 0.11 | 0.35 |
| **发布** | **0.63** | **0.74** |
| 　倒推旧值（OldView，含内联进 `_named` 的那一句） | 0.60 | 0.72 |
| 　冻 touched | 0.014 | 0.02 |
| **垃圾回收** | **1.18** | **0.79** |
| 采样合计 | 13.66 | 7.22 |

没解释清的三处：
- 抄进来：每个值单独造的东西已经拿掉了，可这一行还是比第一步高（1.32 对 0.98）。热的是查空洞（`i in v`）、`a.push`、`copyIn` 进门那几行。为什么高，我确认不了。可能是内联变了以后，采样归到的行跟着变了。
- 改值本身：两半各从 0.1 左右涨到 0.35。我推断是 `PARENT.set` 那一行没了以后，原来归在它身上的 `_key` 时间（同一段内联代码）现在落在了别的行上。没核。
- 发布：涨了 0.1。每个对象多查一次「它在账里有没有行」，这一项算在倒推里。

### 第八刀「asset 那一层：不算改过的地方、名字和类型表、通知这条缝」（00:32:26 开工，01:19 做完五小段并跑完 `npm test`，没到 60 分钟的点；Claude Opus 5.5，Catsup小弟）

**每段的提交**（每个提交之前跑过 `npm run test:changed`，每次都走到了全套）：

| 段 | 提交 | 时刻 | 全套 |
|---|---|---|---|
| 1. 通知这条缝（第 5 节；测试第 4、11 条） | 5dd26ac5 | 00:39 | 3697 过 0 红 |
| 2. 核心、组件、画的包装、asset 那一层的清单和锁和戳（测试第 1、2、3、5、6、7、8 条） | 31cb308c | 01:01 | 3724 过 0 红 |
| 3. 不按东西分的那一份拿掉、抄全抄、类型的限制拿掉（测试第 9、10、12 条） | f07ca9e0 | 01:12 | 3730 过 0 红 |
| 4. 改名和守卫（第 4 节；测试第 13 条） | 87b82e19 | 01:17 | 3733 过 0 红 |
| 5. 两个量的脚本跟上、`npm test`、这一节 | 这一节所在的提交 | 01:19 | `npm test` 3733 过、0 红、10 待办（老的） |

- 弄坏过的：第 2 段两处（写的钩子不叫、翻的钩子不叫）都红；第 3 段把落定时那道拦拿掉 = 两条红；第 4 段往三个目录各塞一个禁词 = 三条守卫各红。
- 量的两个脚本：`types` 改成 `["thing"]`、去掉那个类型强转；`json-batch-profile.mts 500 10` 和 `json-in-place-measure.mts` 都跑通了。照这一页，没有重量，数不写进来。

**和这一页不一样的地方**：
1. 核心写的钩子 `writeHook(name, where, what)` 第一个参数叫 `name`，没用页上那个词（`lib/` 的守卫不许出现它）。
2. JSON 组件写的口：问钩子那一下排在查地址的样子、查参数之后。坏参数先抛普通的错，不先问门（统筹 2.480 第 3 条要写明的就是这条）。
3. 落定时分「改没改过」：`children` 是 `null` 的那一条算改过（它只从 `at` 为空的写来；测试第 5 条守着；统筹 2.480 第 4 条）。
4. ids 为空的插入 = 一个泛泛的 `{by}` 项，照清单比；ids 为空、又不带 `by` 的放 / 删什么都不写，当作不算改过。所以门不让时，对着清单里有路的类型做一条零个目标的放 / 删会放行，清单里没路的类型照旧被拒（统筹 2.480 第 2 条，两种不一致，没改）。
5. blob：`areas` 缺、或者是空的 = 算改过；`areas` 里有不是字符串的 = 拒。
6. 「抄全抄」和「文件库照 `aw.unstamped` 跳过清单里的列」提前到第 2 段做了：拿掉列上的标记，这两处就得跟着改。
7. `makeUnstamped` 遇到不认识的键就拒，页上没写。
8. 核心那几条老的「看法」测试改写成钩子测试，意思不变。
9. 测试工具里小 blob 的两块地方叫 `"view"` / `"value"`。这只是测试里的名字，库不认它。
10. 测试第 5 条里「文件库不脏」那一半由 `test/catsup-file-save.test.ts` 守。
11. 手势重开（`reopen`）撞上门的 `RefusedError` 那条测试在 `test/undo-gestures.test.ts`。
12. **页上没写、施工时钉的（先做后报）**：落定时，这一步有算改过的、门又不让 = 铸戳之前就抛 `RefusedError("seal", 原因)`，这一步照旧开着；这一步只删了东西（删掉的不盖戳）也拦。不加的话，门在一步当中关上、这一步只删了东西，照样落进历史。统筹 2.481 记了账：位置该挪到落定之前的门里，留不留、挪不挪等 user。没返工。
13. **发现、没修**：一步当中门关上 → 手势的恢复（命令抛了以后回到记号、把记号之后的调用重跑一遍）重跑时被门拒，报出来的是 `CommandMisuseError`「X threw when run again with the same args」，标签不对。第 12 条的随机走只在没有手势开着时开关门，绕开了它。交统筹定。
14. 文件库「这种类型不许带内容却有 blob」以前到不了（asset 那一层先拦了），现在到得了，有测试。并排加了「契约号 7 里不许带表却带了表或表的说明」= `CannotWriteError`，什么都没钉。
15. 第 12 条的随机走：加了一样带 `parts` 清单的东西（`gid(7)`）；原来的 `setView` 命令换成 `setLook`，写清单里的两条路（`look`、`parts[按 id].look`）；还随机开关门、每隔几步叫 `rebuildRefs()`。`asset-workpiece.test.ts` 里「removeTable 这样东西没有这种」现在报 `no kind`（以前类型那一道先拦了）。
16. 第 4 段的范围：`lib/workpiece/` 的 `addGeometryKind` 是老模块自己的口，不在这次改名里。文件库 `door.ts` / `types.ts` 里的 `T.geometry` 和报错里的 `does not carry geometry` 属于 `TYPES` 那八行，照页不动。`load.table` 报错的前缀从 `geometry <GUID>` 改成 `table <GUID>`。
17. `lib/undo/arrays.ts` 的 `touch` 头注释还是第 2 段之前的说法（「看法的列不问门」），照现在的样子改了。
18. 统筹 2.480 第 1 条：`rebuildRefs()` 数到一半自己抛了，手上是半张表，又没有记号说它坏了。定义没写这种情况，没改。

**没有测试、只靠读的几行**（第 5 节末：得引用关系表自己有毛病才走得到，公开的面上触发不了）：
- `lib/asset-workpiece/index.ts:239–242` `needRefs`：`assets.fault` 不是空的 = 抛 `RefsBrokenError(cause)`。
- `:247–248` `refs.from` / `refs.to`，`:399` 不给 `within` 的 `repoint`：都先经 `needRefs`，坏着时走上面那个分支。
- ~~`:475` 落定之前的门里的 `needRefs(inner)`：坏着 = 不让落定、这一步照旧开着。~~（第八刀之后的小修第五处拿掉了这一行：账坏着不再挡落定。）
- `:561–567` `rebuildRefs()`：坏着时把那个错交回去、清掉它（没坏时交回 `undefined` 那一半有测试，`test/undo-json-fault.test.ts`）。
- JSON 组件那一边（`onWrite` 抛了，七条路照样做完、第一个错记在 `fault` 上）有测试：`test/undo-json-fault.test.ts`。

### 第八刀之后的小修（01:26:42 开工，01:35 做完四处，没到 10 分钟的点；Claude Opus 5.5，Catsup小弟）

- **提交**：这一节所在的那一个提交（代码、测试、这一节一起）。
- **测试**：提交之前 `npm run test:changed` 走到了全套 = 3740 过、0 红、10 待办（老的）。新加的：`test/undo-gestures.test.ts` 5 条（第二处）、`test/asset-unstamped.test.ts` 2 条（第一、四处）；随机走放开了门在手势当中开关。
- **弄坏过**：重跑被拒不走新的收尾 = 14 红；`reopen()` 被拒不交回 null = 1 红；落定之前的门里不拦 = 14 红；零目标那一条拿掉 = 1 红。都已还原。

**和这一节不一样的地方**：
1. 随机走放开门在手势当中开关之后，门关着时「样子不许变」那一条，对预演、以及让手势结束的跑和落定，不查了，重放对样子、影子对戳那两道照查。原因：这三样都是倒回去、不是写。预演先把上一次预演倒回去；重跑被拒等于这一步取消；重新打开的手势落定时走「和原来一样就恢复」那条路，这一步被取消，可重做回来又被门拒了，抛 `RefusedError`，原来那一条留在重做那头。页上没写这一条。
2. 随机走里，`cause` 是 `RefusedError` 的 `CommandMisuseError`（收尾时重做回来又被门拒）照「门拒了」那一类收下，不当越权。
3. 第二处的测试，用一个只拒重做的翻的口，走到「收尾的路上又有抛的」：抛的是 `CommandMisuseError`，`cause` 是 `RefusedError`，`suppressed` 里是重做被拒的那个；`reopen()` 那一边也测了这一种。另外加了一条预演被拒。
4. 第四处只改了写的口：零个目标的放、删什么都不写，落定时就没有东西可分。`ids` 空、但给了 `by` 的，照旧照清单比（有测试：没有清单的类型 = 拒）。`insert` 总带 `by`，所以不用另加区分，自然不在此列。
5. 第三处：数到一半抛了时，JSON 组件的 `fault` 原样留着（页上没写动不动它）。查账时两处都有，`RefsBrokenError` 的 `cause` 取 JSON 组件那个，和 `rebuildRefs()` 交回的取法一样。
6. 第一处：门里分好的结果，门和规矩都让了才记到手上；补写戳的口拿到手就清掉；认不出是同一份清单就重分。

**没有测试、只靠读的几行**（`lib/asset-workpiece/index.ts`；引用关系表自己出毛病才走得到，公开的面上触发不了）：
- :248 `needRefs` 查账两处都看（`assets.fault ?? refsFault`）；只有这一层记着错时，走的就是这条。
- :579 `rebuildRefs()` 数到一半抛了 = 记成坏的、原样抛出去。
- :580–582 数成了交回原来坏着的那个、两处都清（只有 `refsFault` 有、JSON 组件没有的那一半）。

### 第八刀之后的小修第五处「账坏着不再挡落定」（01:45:49 开工，01:47 做完，没到 5 分钟的点；Claude Opus 5.5，Catsup小弟）

- **提交**：这一节所在的那一个提交。落定之前的门里拿掉了 `needRefs(inner)` 那一行，门现在依次查两样：这一步有算改过的、门又不让；规矩。文件头、`RefsBrokenError`、`needRefs` 的注释里「不让落定」的说法改成「落定照常」。读引用关系、不给 `within` 的 `repoint` 照旧抛 `RefsBrokenError`；`rebuildRefs()` 没动。
- **测试**：提交之前 `npm run test:changed` 走到了全套 = 3740 过、0 红、10 待办（老的）。照这一节没加测试。
- **记录跟着改的**：第八刀那一节「没有测试、只靠读」里落定之前的门那一行划掉了；上一小节里 `rebuildRefs()` 的行号往上挪了一行（:579、:580–582）。
- **和这一节不一样的地方**：没有。

### 第九刀「收口——工件用『东西』的话说变了什么」（03:56:46 开工，04:14 做完三小段并跑完 `npm test`，04:16 写完这一节；没到 60 分钟的点；Claude Opus 5.5，Catsup小弟）

**每段的提交**（每个提交之前跑过 `npm run test:changed`，每次都走到了全套）：

| 段 | 提交 | 时刻 | 全套 |
|---|---|---|---|
| 1. 类型和翻译；`onChanges`、规矩、换戳都拿它（测试第 2、3、4、5 条；第 8 条 = 第八刀和小修的测试照旧绿） | d12a8b65 | 04:06 | 3749 过 0 红 |
| 2. 文件库跟上、出口拿掉三个名字、守卫两条（测试第 6、7 条） | 094bd9a7 | 04:08 | 3751 过 0 红 |
| 3. 影子随机走（测试第 1 条）、`npm test`、这一节 | 8a63f188（这一节另一个提交） | 04:14 | `npm test` 3768 过、0 红、10 待办（老的） |

- 新测试：`test/asset-changes.test.ts` 9 条（第 2–5 条）；`test/asset-changes-walk.test.ts` 17 条（16 个种子 × 400 步 + 覆盖面一条：五种发布、十二种直接写、回到记号再发布、规矩拒了都走到，发布一千次以上）；守卫两条（各带对照）。
- 弄坏过：翻译里故意漏报六处（说明、blob 里面改、按身份的清单、加的表、表里的写、只有戳变了的不列），影子走各红 15–17 条；守卫拿真文件弄坏三处（文件库 import `parseTableName`、import `JsonChanges`、出口上加回 `parseTableName`），三处各红。都已还原。

**和这一页不一样的地方**：
1. 文件库跟着改的那两处（`rule.ts` 的「这一步哪些东西动过」、`file.ts` 的判脏）放在第 1 段，没等第 2 段：`Rule.check` 和 `onChanges` 的类型一换，这两处就编译不过。第 2 段只剩拿掉出口、守卫和测试。
2. 出口上还多了两个类型：`JsonTouched`、`TableChanges`（照原样从撤销库转出去）。`AssetChange` 的两栏是这两个类型，用的人要写出它们的名字，又不许从撤销库 import 它们。页上只说出口拿掉哪三个名字，没说加不加这两个。
3. `tableName` 在这一层里已经没人用，直接删了；`STORES`、`parseTableName` 这一层里还用，只是不出口。
4. `asset-workpiece.test.ts` 开头那条「名字和表名的小工具」改成从读写的口钉同样的意思：`kinds` / `table` 认坏名字交空，`addTable` 坏种类、坏 GUID 照样抛。「『变了什么』照旧不翻译」那条改成「改说明 = 那样东西的 `notes` 是 true」。
5. 订阅的人抛了，照旧是底盘的 `ListenerError`；它带的 `changes` 是底盘那一份，不是 `AssetChanges`。
6. 冻住的是 `AssetChanges`、每个 `AssetChange`、`json` 和种类的几个数组；两张 `Map`（`assets`、每样东西的 `tables`）是 `Map` 本身，`Object.freeze` 拦不住 `set`，和底盘的清单一样。`TableChanges`、`JsonTouched` 原样转过来（底盘冻好的）；没有保留键上的写时，`json` 就是底盘那个数组。
7. 每次发布只翻译一次：用 `WeakMap` 按底盘交来的那一份清单记着，所以几个订阅的人拿到同一个对象。落定之前的门翻译的是「这一步开头到现在」（`why` = `"step"`），落定那一次发布翻译的是「上一次发布到现在」，两份清单不同，各翻一次。
8. 手势的 `changed()` / `flush()` 照旧交底盘的 `Changes`（页上说记下来）。
9. `onChanges(fn)` 进门先查 `fn` 是函数，不是就抛，页上没写。
10. blob：底盘报的 `inside` 是 null、又是同一个 blob 时，`areas` 是空的，照旧算改过（第八刀的规矩）。
11. 影子走里 blob 里面改只在一样东西（`gid(3)` 上的 `RangedBytes`）上走；每样东西的 JSON 按身份的清单只有 `gid(7)` 的 `parts`。

**没有测试、只靠读的几行**（`lib/asset-workpiece/index.ts`）：
- :662–664 表名拆不出 GUID 和种类 = 抛、带着那个名字。这一层自己从来不造这种名字，公开的面上触发不了。
- :538 补写戳的口认不出是门里翻好的那一份清单 = 自己再翻一次。底盘的落定总是拿同一份清单先叫门、再叫补写戳的口，走不到这一半。
- :604 `onChanges` 交进来的不是函数 = 抛。
- 「花的时间随变了的东西涨、不随全部东西涨」：翻译只走底盘报的那几样和那几张表，`unstampedOf` 每样东西查一次。读代码看的，没量。

### 第十刀「中间层共用的一套，头三样——走法搬过来、部件的规矩、部件的动作」（04:15:42 开工，04:47 做完三小段，04:48 跑完 `npm test`，04:52 写完这一节；没到 60 分钟的点；Claude Opus 5.5，Catsup小弟）

**每段的提交**（每个提交之前跑过 `npm run test:changed`，每次都走到了全套）：

| 段 | 提交 | 时刻 | 全套 |
|---|---|---|---|
| 1. 走法搬到新的线上（第 1 节；测试第 1、2、3、7 条；上一代的走法另起文件留给显示） | 4011ac9a | 04:26 | 3778 过 0 红 |
| 2. 谁摆着谁（第 2 节；测试第 4 条前一半：直接写的手势随机走） | ea99e1f4 | 04:30 | 3780 过 0 红 |
| 3. 两条规矩和七条命令（第 3、4 节；测试第 4 条后一半、第 5、6 条） | 14709a7e | 04:47 | 3811 过 0 红 |
| 4. `npm test`、这一节 | （这一节另一个提交） | 04:48 | `npm test` 3811 过、0 红、10 待办（老的） |

- 新测试：`test/expansion.test.ts` 10 条（第 1、2、3、7 条）；`test/place-index.test.ts` 3 条（手写的一份；直接写的手势 16 个种子 × 300 步；七条命令走的 12 个种子 × 300 步，覆盖面那一句要求七条命令、整张换、加删东西都成过，两条规矩都拒过，拒后取消、预演、几种发布各走到 3 次以上）；`test/part-commands.test.ts` 30 条（第 5 条 7 条；第 6 条七条命令各三条〔做了什么 + 撤销重做 + 预演几帧再落定；参数不对的每一种；`checkCommand` 三遍〕+ 另两条）。第 8 条 = 第九刀的测试原样绿。
- 弄坏过（都已还原）：第 1 段五处（盖的 transform 认不出时退回那个 asset 自己的、层不往下传、问 into 之前先读了那样东西、override 不查、圈晚一层才认），每处走法那个文件红 2 条；第 2 段五处（override 这个键换掉不重读、逐项的字典写不管、拿掉时不减重了 guid 的那几项、最上面的 parts 键不管、认不出的一项当成没了），每处随机走红；第 3 段十五处（unique 落定时不查、圈不现读只问 index、圈从自己算起、`problems()` 动用的人那份、圈只看整张换的、add 不管 before、没有 parts 键不先放空的、setOverride 整个盖掉、duplicate 连外面的也改指、duplicate 不改指、makeUnique 不查同一样、add 不先查重、setOverride 的 null 不拿掉、拿掉本来没有的格、move 的 before 是自己不先查），十五处都红。第一轮判红绿的脚本有错（把「20 红」里的「0 红」当成了全绿），报了两处没红：「圈从自己算起」手动重跑是 20 红；「setOverride 整个盖掉」那时补了一条测试（已经盖着别的格的只换这一格）。改了判法之后十五处都红；第一轮 setOverride 那处本来红没红，没再查。

**和这一页不一样的地方**：
1. **【统筹 11-23 04:4x 改的定义，小弟报的】`no-place-loop` 不动用的人那份 index。** 页上原来写「落定时先照这一步的清单 `apply`」。照那样做，随机走种子 1 第 2 步和两条手写测试红：没发过帧就取消时什么都不发布，规矩补进去的 index 就停在一个从没发布出去的样子。停下来报，统筹定 A：这一步 `parts` 被写过的那几样摆着谁从 reader 现读，别的照 index 问，拼起来走圈；`problems()` 现建一份临时的 index；B、C 不做。代价：查圈时这一步碰过的每样东西把它那张 `parts` 整张读一遍，随那张清单的长度。页上第 2、3 节统筹已改（2164aedb）。
2. 走法：`partsOf` 对不在的东西交空的。根的那个 asset 自己的 `transform` 也算进矩阵；根不问 `into`（只在到一个孩子之前问）。页上「`transform` 认不出 = 当没写（不动）」读成：盖的认不出 = 不动（单位矩阵），也算盖了，不退回它摆的那个 asset 自己的。
3. 多了一个文件 `lib/expansion/parts-read.ts`（`parts` 认不认得出；走法、index、规矩、命令四处共用）。
4. 上一代的走法留在 `src/workpiece-view/previous-walk.ts`：`parseTransform` 用 `lib/workpiece` 出口那一份（两份读法不互相 import，照页），但合成矩阵的式子（`composeChild`、`rotation3`）是从 `lib/expansion/placement.ts` 拿的。显示那头只换了 import，探针没跑。
5. `PlaceIndex.apply`：除了页上的「这几项本身，或者它们的 `of`」，`override` 这个键本身被换掉也重读那一项（换成不是字典 = 整张认不出，不重读就和 `rebuild` 对不上）。一张 `parts` 里 guid 重了（规矩不许，打开文件时可能有）：重的那几项另记一份，都算进 `places` 和反过来那张；这样东西再有逐项的写 = 整张重读。
6. 两条规矩判「这一步 `parts` 被写过」用的是和 index 同一个判法（`partsHit`，从 `place-index.ts` 出给同文件夹用）：可以多查，不漏。
7. 命令的参数：`part.add` 的 `part.of`、`part.setOf` 的 `of` 是 GUID 字符串，存进去是 `{ "ref": … }`。GUID 的样子（小写 8-4-4-4-12）只对 owner、to、of 和新铸的（`part.guid`、`asset.duplicate` 的新旧、`makeUnique` 的 `guid`）查；指已有部件的（`parts`、`part`、`before`）只要是非空字符串（第 1 节对文件里的部件 guid 只要求字符串）。`asset.duplicate` 的 `pairs` 写成清单 `[[旧, 新], …]`，不是字典。
8. 页上没写、做了的检查：多出来的参数名、`part` 里多出来的键、`parts` 里同一个部件写两次、`part.move` 的 `before` 就是被挪的那一项、owner 的 `parts` 里 guid 已经重了（命令一律不在坏清单上动手）——都抛。
9. `part.setOverride` 的 `null` 落在本来就没有的格上 = 不写；全是这种 = 这一步什么都没改。
10. 多了两个文件 `lib/expansion/part-rules.ts`、`part-commands.ts`（`index.ts` 转出口）。
11. 随机走（测试第 4 条后一半）：被规矩拒了、手势还开着时不拿 index 对（没发布）；取消发布了之后再对。一步开着时调 `problems()` = 照开着的样子报、不改用的人那份，多写了一条测试钉住。直接写的那个随机走种子从 24 减到 16（时间）。

**删改了哪些老测试**（没有删的；第九刀的测试没动）：
- 老的 `test/expansion.test.ts` 改名 `test/expansion-previous.test.ts`，改指 `src/workpiece-view/previous-walk.ts`；第 15 条（源码守卫）改测副本：上一代走法的 import 只有 `lib/workpiece` 的出口和 `lib/expansion/placement.ts` 的式子。`test/expansion.test.ts` 照第 5 节在新的线上重写。
- `test/workpiece-knife5.test.ts` 第 11 条（读法只留一份）：改成新的线上只在 `lib/expansion/placement.ts`，上一代的走法用 `lib/workpiece` 出口那一份。
- `test/workpiece-scene-source.test.ts`：`walkAll` 改从 previous-walk 拿（一行）。

**没有测试、只靠读的几行**：
- `lib/expansion/place-index.ts:120、122` 反过来那张数到零以下 = 抛：自己账里的不变量，公开的面上触发不了。
- `lib/expansion/place-index.ts:157` 逐项的身份不是字符串 = 整张重读：按 guid 的清单在这一层只交字符串。
- `lib/expansion/index.ts:87` 矩阵数组走到第 8 层以下时翻倍：没专门测更深的；随机对笨办法那条走到几层没数过。
- 代价（`apply` 随清单里提到的部件数；查圈随这一步碰过的那几张 `parts` 和走到的东西数；不随全部东西）：读代码看的，没量。

### 第十一刀「显示接到新的线上——工件 → 走法 → 显示 → 假引擎」（04:53:23 开工，05:17 做完三小段，05:20 跑完 `npm test`，05:24 写完这一节；没到 60 分钟的点；Claude Opus 5.5，Catsup小弟）

**每段的提交**（每个提交之前跑过 `npm run test:changed`，每次都走到了全套）：

| 段 | 提交 | 时刻 | 全套 |
|---|---|---|---|
| 1. `PlaceIndex.apply` 交回变了的边（第 1 节；测试第 1 条） | 67e5efd6 | 04:57 | 绿；数字是压缩之前那一次的输出，没记进来 |
| 2. 显示几何换读口；上游那一头搬到新的线上；上一代的走法删了（第 2 节；测试第 2、3、5、6、7、8 条） | 777fe9be | 05:10 | 3826 过 1 红：测试分档的守卫——`test/par.mjs` 的贵文件表里还写着删掉的两个文件。拿掉那两行，点名重跑相关 6 个文件 58 过 0 红就提交了；全套下一次在第 3 段 |
| 3. 随机走三个假引擎（测试第 4 条）；守卫（第 9 条）；老测试的去留 | d0f7115e | 05:17 | 3834 过 0 红 |
| 4. 量甲、乙；`npm test`；欠账页；这一节 | （这一节另一个提交） | 05:20 | `npm test` 3834 过、0 红、10 待办（老的）；红线守卫过；画画内核那一套 637 过 |

- 新测试：`test/asset-scene-source.test.ts` 48 条。第 2 条：表里每一行一条（每行一份新的场景，答两组照数逐个对），点名不许多答的三格各一条。第 3 条：四种少答各一条（假引擎甲一路跟、乙每次新开一个从头拉，两边比，外加具体断言）。第 5、6、7、8 条各若干。第 4 条：三个写死的种子各 300 步。`test/place-index.test.ts` 加了第 1 条（两条随机走在每次发布前后各抄一份「谁摆着谁、几次」比出差；手写一条逐个动作对交回的是哪几对）。`test/workpiece-view-imports-guard.test.ts` 加了四条（第 9 条，各带对照）。
- 第 4 条随机走走到的：七条部件命令、改自己的 `transform` / `display` / `edit`（含删掉）、改点、加点、删点、默认平滑、种类、显示不读的列（加、改、拿掉）、单位那一条说明（对的 / 不对的）、边那张表拿掉又放回、加删一样东西、撤销、重做、预演几帧（每帧 `preview` + `flush`）后落定或取消、一步里改了又改回原值、被规矩拒的一步（让一个部件摆它的 owner）、关开两个层的眼睛（`eyesChanged()`）。每个种子都要求这些全「成过」，否则红。甲每步 `sync`，乙每步 `lose` 再 `sync`，丙每七步 `sync`；每次发布之后甲和乙逐份比（有哪些形状、几何逐位、位置表逐位），丙来的那一步丙和乙比。一个种子比 400 次上下。
- 弄坏过（都已还原，`cmp` 对过）：
  - 第 1 段两处：整张重读时拿掉旧的不记、只记从零到有的。各 3 红。
  - 第 2 段五处，各红 7 / 6 / 1 / 1 / 8：不收变了的边；部件那一项改了答成整个 owner 下面；`smooth_default` 不答几何；不读的列也答；`pathOf` 不停。
  - 第 3 段对着最后那版随机走弄坏源头八处。红的种子数（共 3 个）和整个文件红几条：

    | 弄坏的地方 | 随机走红几个种子 | 整个文件红几条 |
    |---|---|---|
    | 不收变了的边 | 3 | 10 |
    | `smooth_default` 不答几何 | 2 | 3 |
    | 关眼睛不加号 | 2 | 3 |
    | 部件那一项改了不答它摆的 | 2 | 9 |
    | 表的说明改了不答 | 0 | 2 |
    | 加了表不答 | 2 | 3 |
    | 拿掉表不答 | 1 | 2 |
    | 改种类不答 | 3 | 4 |

    「表的说明」那一处随机走看不见，原因在结构上：显示只读单位那一条说明，它只决定一份形状读不读得懂；读不懂的不在 `pools()` 里，假引擎跟着 `pools()` 增减就接住了，几何本身没有变。所以这一处只有第 2 条（逐格对答案）能抓。
  - 守卫三处（在 `mirror.ts` 末尾临时加一行再还原）：asset 那一层带值 import、注释里写 `.history`、import 上一代的工件。各红。

**量（第 4 节；脚本 `scripts/scene-drag-measure.mts`，node v24.21，这台 WSL；60 帧，前 5 帧热身不算；规矩装着，开发检查关着）**：

| 场景 | ① 写和发布 | ② 显示算要重拿哪几份 | ③ 假引擎拉 | 一帧合计 | 第一次整份拉 | 每帧引擎拿到 |
|---|---|---|---|---|---|---|
| 甲：五千个部件、十种形状，每帧一条 `part.setOverride` 挪全部 | 平均 18.9 / 中位 15.9 / 最慢 47.6 ms | 3.0 / 2.1 / 12.0 | 5.3 / 4.2 / 12.9 | 27.2 / 24.8 / 54.3 | 23.6 ms | 几何 0 份、位置表 10 份 |
| 乙：十万个部件、十种形状，每帧挪一个 | 19.8 / 19.2 / 26.1 | 0.02 / 0.02 / 0.07 | 12.8 / 10.5 / 108.8 | 32.7 / 29.8 / 127.7 | 171.5 ms | 几何 0 份、位置表 1 份 |

- 三段怎么分：
  - ① = `gestures.do` 整段，减掉显示听发布那一下。
  - ② = 显示听发布那一下（`apply` + 按表答两组 + 记一号），加上假引擎 `sync` 里那一次 `changedSince`。
  - ③ = `sync` 整段，减掉那一次 `changedSince`。
  - 两处都是在脚本里包一层计时，没有改源码。
- `RULES=0`（不装规矩）再跑一次：① 甲 19.1、乙 19.4 ms，和装着时一样。
- 乙的 ① 拿 CPU 剖析看过：44% 的自身时间在第十刀的 `lib/expansion/part-commands.ts` `partsOfOwner`（每条命令把 owner 整张 `parts` 认一遍，随清单长），其次 `partsIn` 10%。所以「挪一个部件 20 ms、随部件数涨」在第十刀的命令那一头，不在规矩，也不在显示。这一刀没动它，报给统筹。
- 乙的 ③ 主要是走法：拉那一份的位置表要从根往下走，根的 `parts` 十万项每次都整张认一遍（`partsIn`），`into` 问十万次，再走到那一种的一万处。这是「位置表按一份整张交」这个接口本身的价钱。最慢那一帧 108.8 ms 是垃圾回收那一下（剖析里 GC 占 5%）。

**和这一页不一样的地方**：
1. 显示几何的读口：`DisplayTables`，成员照页上列的那几样（有哪几种表、每种的列、行数、整列、「有没有」、哪一行活着、表的说明）。另外出了一个 `READ_COLUMNS`，就是显示读的那十一列；上游那一头拿它判「改的是不是显示读的列」，两处用的是同一份名单。拼读口的小函数叫 `tablesOf(reader, guid)`。上一代的 `Geometry` 形状上合它，`workpiece-display.test.ts` 一个字没改，原样过。
2. 答两组时，「这样东西自己」只在它是网格体时才进位置表那一组。整份 JSON 换掉、`definition_type` 改了这两行例外：不管是不是网格体都答它（变成不是网格体时假引擎要把它拿掉）。页上只说「可以多报」；不是网格体的东西没有位置表，答了只是多拉一次空的，所以收窄了。
3. `parts` 底下按字符串（不是按 guid 那一项）写的地方，答成「owner 下面全部」。这是保守的答法，页上没写到这一种。
4. `geometry(pool)` 对不是网格体的交 `null`。`skipped.notMesh` 把根和组都算进去：凡是走到、要画、又不是网格体的都算。
5. 测试里自己加了七条命令：`mesh`、`note`、`addCol`、`delCol`、`nudge`、`dropTable`、`putTable`。原因：夹具的 `touch` 只收 f64 的列，而形状的列是 i32 / u8。
6. 留着的号用 `64 × (1 + 几何那组的份数 + 位置表那组的份数)` 字节估，按这个估法丢最老的，没去量真实字节。第 5 条用 `logBytes: 64 × 3` 钉了「超了丢最老的、问到丢了的 = null」。
7. 守卫：页上「上一代那一半的名单只许减」写成了一份名单（`lib/workpiece`、`lib/undo-tables`、`lib/commands` 这三样，被显示那个文件夹里哪些文件 import），现在是空的、钉 0。另加一条：`previous-walk.ts` 不许回来。出文件夹的 import 钉 7 行：
   - 显示几何 3 行（asset 那一层、引擎的接口、切三角）；
   - 假引擎 1 行（引擎的接口）；
   - 上游那一头 3 行（asset 那一层、走法、引擎的接口）。
8. 欠账页 `ai-docs/20261121-old-code-under-new-line.md`：划掉了第二节第一行（老的展开、老的提供者、老的场景当标准答案）。最后一个这样用它们的 `test/workpiece-scene-source.test.ts` 这一刀删了；查法 = 新的线上的测试里 import 老的提供者、`WorldView`、老的展开、`sceneFromDocument` 的，现在一个都没有（`test/display-old-line.ts` 只剩第一节第三、七行的东西）。第五节时间表「接到界面那一集」那格的「对老版本的对数测试」说的是同一样，那一格我没动。那一页没有「显示踩着上一代工件」「上一代的走法」这两行（11-21 写的时候 `lib/workpiece` 还算新的线），所以没得划，也没自己加；要不要补一行再划，请统筹定。
9. 统筹补的三句都照做了：
   - 显示那份 `PlaceIndex` 只在 `onChanges` 里 `apply`。
   - `apply` 交回的边包括整张重读、guid 重了的那几项、一样东西整个没了。这在第 1 段做的，测试第 1 条按发布前后的差对过，不漏。
   - `previous-walk.ts` 删的时候，它借 `placement.ts` 那两个式子的 import 跟着一起没了。

**删改了哪些老测试**（一条一行）：
- `test/workpiece-scene-source.test.ts` 删：测的是显示在上一代工件上的那一头。新的线上重写成第 2、3、5、6、7 条。它拿老的提供者对数的那一半，新的线上没有对应物，同样的意思由第 7 条（对笨办法）接住。
- `test/workpiece-mirror.test.ts` 删：假引擎对着上一代工件。新的 = 第 4 条随机走、第 3 条。
- `test/workpiece-knife6b-source.test.ts` 删：第六刀之二上游那一头，在上一代工件上。新的 = 第 2、5、6 条。
- `test/expansion-previous.test.ts` 删：只测上一代的走法（那个文件这一刀删了）。新走法的测试第十刀已经在 `test/expansion.test.ts`。
- `test/commands-check.test.ts` 第 32 条（第六段：对着假引擎）删：显示不再读上一代工件。同样的意思 = 第 4 条。
- `test/workpiece-knife5.test.ts`：第 12 条删，它测的是上一代走法，同样的意思在 `test/expansion.test.ts` 第十刀第 1 条。第 11 条去掉了查上一代走法的那一半。
- `test/par.mjs` 贵文件表里删掉的两个文件那两行拿掉了。
- `test/workpiece-display.test.ts`（对着老内核对数）原样留着、原样过；它用的 `test/display-old-line.ts` 也没动。

**没有测试、只靠读的几行**：
- `src/workpiece-view/scene-source.ts` 拿掉一种显示不读的表（比如 `uv`）不答。测试只测了「加」这一种表（第 2 条 `addGeo uv`），「拿掉」那一边是对称的写法，没单测。
- 留着的号按字节估（第 6 处）：估法是 64 字节一份，没有拿真实内存对过。
- 代价：② 随这一步碰过的东西和它们下面的走（`#meshBelow` 照 `PlaceIndex.places` 往下），不随全部东西。这是读代码看的；量出来甲 3 ms、乙 0.02 ms，和这个说法对得上。

### 第十二刀「引用这一组服务——它用到的全部、谁在用它、家当和孤儿」（05:24:46 开工，05:53 做完三小段，05:58 写完这一节；没到 60 分钟的点；Claude Opus 5.5，Catsup小弟）

**每段的提交**（每个提交之前跑过 `npm run test:changed`）：

| 段 | 提交 | 时刻 | 全套 |
|---|---|---|---|
| 1. `Dependencies` 五个读法；`lib/dependency` 进新的线的名单（户口守卫 `LINE` 一行、登记册规矩第 2 条和变动记录各一行）；测试第 1、3、6 条 | 81828032 | 05:36 | 绿；数字是压缩之前那一次的输出，没留下来 |
| 2. 三条命令；测试第 4、5 条 | d978cf18 | 05:39 | 3867 过、0 红、10 待办（老的） |
| 3. 随机走两条（统筹 11-23 定）；底层毛病的三条重现待办；减出负数分两种说 | 100b620b | 05:53 | 3871 过、0 红、14 待办（多出的 4 条都是这一刀的，见下）；红线守卫过；画画内核那一套 637 过 |

- `npm test`：第 3 段提交前那一次 `test:changed` 走到了全套（333 个文件，同上一行的数），代码和这一节提交时一样，没有再跑第二遍。
- 新测试：`test/dependency.test.ts` 37 条 + 1 条待办；`test/asset-workpiece.test.ts` 末尾 3 条待办（那个文件原来的 49 条不变）。
- 测试第 2 条随机走（照统筹定的分两条）：
  - 跑的那一条：6 个种子 × 250 步，约 1 秒。每一下之后先 `rebuildRefs()` 把引用关系表从头数一遍，再对五个读法和孤儿的两条路；手势开着的中间也对。走到的：第十刀的七条部件命令、这一刀的三条命令、夹具里直接改 JSON 的（加提到、整张 `parts` 换掉、加一样东西）、坏参数、规矩拒了，以及开、跑、预演、发一帧、落定、取消、`do`、撤销、重做。测试末尾逐样查「每样都走到过」（22 样）。
  - 待办那一条：一样的走法，不重数。现在第 3 个种子第 166 步落定之后红，`usedBy` 列着已经不在的东西。
- 弄坏过（都已还原，`cmp` 对过）：
  - `lib/dependency/index.ts` 七处，对着最后的测试重跑。第 1 段当时弄坏的那六处，逐条的清单压缩之前没留下来，这里是重新弄坏的：

    | 弄坏的地方 | 这个文件红几条 |
    |---|---|
    | `uses`：同一样东西摆几次只算一次 | 13 |
    | `usedBy`：摆的次数恒为 0（全算提到） | 14 |
    | `uses`：摆过的不划掉（剩下的再拆一遍） | 12 |
    | 同一样东西里，「摆」和「提到」的先后反过来 | 12 |
    | `closure` 不排序 | 12 |
    | `inventory`：自己用自己也算一个用的人 | 12 |
    | `orphans` 从头数时不进清单 | 8 |
  - `lib/dependency/commands.ts` 九处，第 2 段当时做的，那时这个文件 33 条。各红：不查 guid 在不在 1；不查新的在不在 2；不查旧的和新的是同一个 1；不查 map 空 1；`within` 不传 1；只删第一样 2；不查重复 1；交回的数不对 2；不查旧的那个 guid 的样子 1。第一处原先估计会被手势回滚盖住、测不到，结果也红了。
  - 第 3 段「分两种说」三处：条件恒假红 2；条件恒真红 1；去掉「不在」那一半红 1。
  - 四条重现待办临时换成 `it`：四条全红，三条重现的表现都是 `refs.to(Z)` 里留着 Y。换回之后 `cmp` 对过。
  - 守卫（测试第 6 条）的对照写在测试里：拿摆放索引、注释里写那个名字、`"parts"` 用双引号写，各自都会被抓到。

**和这一页不一样的地方**：
1. `lib/dependency` 进新的线的名单：页上原来没有这一句，统筹 05:3x 补进来，照做了。改的是 `test/workpiece-view-imports-guard.test.ts` 的 `LINE` 一行，`ai-docs/20261121-translation-registry.md` 规矩第 2 条和变动记录各一行。
2. `asset.repoint` 的定义是统筹 05:2x 改的：
   - 旧的可以不在，但样子照查；新的必须在；`within` 里的必须在。
   - `map` 是 JSON 字典（旧 → 新），所以「同一个旧 guid 写两次」写不出来，没有为它做查。
   - `map` 空的、或者旧的和新的是同一个，都抛。
3. 三条命令都交回一个数。`asset.remove` 和 `asset.removeOrphans` 交回删了几样；`asset.repoint` 交回 `w.repoint` 给的数（改了几处）。页上没说交回什么。
4. `inventory` 的 `users` 不算自己用自己。页上写的是「被几样别的东西直接用着」，我把「别的」读成不含自己，写进了注释。
5. `orphans` 只翻走到的那些东西的 JSON，页上写的是「每样东西」全翻。走不到的东西里面指着谁，不影响答案，所以结果一样、读得少。
6. `uses` 多一处抛：甲的部件摆着某样东西，引用关系表里甲却一行都没有。这是页上「减出负数」那一句的一种（总次数 0、摆的大于 0），表里没有那一行时也照抛。
7. 同一样东西的两种用法，摆在前、提到在后。页上只写了「照 guid、再照种类排」。
8. `commands.ts` 自己写了一份查参数的小函数（guid 的样子、参数是不是字典、有没有不认识的参数），和走法那边的长得像，但不从那边拿。原因是守卫第 6 条只许从走法的出口拿 `partsOf`。
9. 测试第 3 条「故意让一处引用只有其中一条路看得见」：经公开的面造不出引用关系表和 JSON 对不上的样子（除了下面那个毛病）。所以用的是页上括号里那一类：
   - 根是不在的东西；
   - 根里有不在的、有重复的；
   - 只有往回看得见的引用：便签指着椅子，从椅子走不到便签。
10. 守卫第 6 条「读的那个文件里不许出现」连注释也扫。所以 `index.ts` 的注释里说「摆放索引」，不写那个类名。
11. 减出负数分两种说（统筹 11-23 第 3 段定的）。照样抛，只改说法：
    - 总次数本身是负的，或者列着的那样东西不在 →「引用关系表的账和 JSON 对不上（先 `rebuildRefs()`）」；
    - 只有摆的比总次数多 →「这个库自己的错」。

    「不在」只在要抛的那条路上才问 `has`。**缺口**：列着的东西不在、次数是正的、又没减出负数，这时不抛（照「只改错误信息」，没有加新的抛），`usedBy` 会把那样不在的东西列出来。原样随机走那一条红的就是这一种。测试用的是一个假的 reader（只答 `has`、`doc`、`guids`、`refs`），两种说法各造了样子。
12. 测试第 2 条分成「重数的要绿」和「原样的记待办」两条，是统筹定的，原因见下一节。

**底层的一个毛病：一步里「新建、改引用、再删」，倒回去之后引用关系表记错账**（`lib/undo/json.ts` 倒回去那条路；这一刀照统筹的话没动它，统筹记在总账第四节第 90 条）

- 最短的重现：一个直接手势里，`add(Y，里面一处指着 Z)` → 把那一处改成指着 Q → `remove(Y)` → 落定。取消也一样。
- 表现：Y 已经不在了，`refs.to(Z)` 却是 `[{Y, 1}]`，`refs.to(Q)` 是 `[{Y, −1}]`；撤销、重做都带着这笔错账。手势开着的时候是对的。
  - 只 add 再 remove（中间不改引用）：没事。
  - 改一样本来就在的东西、再删掉它：没事。
  - add 换成 copy、「改」换成限定在 Y 里的 repoint：一样出。
- 命令手势里一条命令跑失败、整段退回去时也会出：三条命令跑完再跑一条失败的，手势还开着时就是错账。随机走里录到过一回，那次 Y 收到四下通知，第一下同样落在已经离开树的字典上。
- 录到的通知（临时给 `RefGraph.write` 套一层日志录的，没进仓）：
  - add：名字那一层 Y，不在 → `{m: Z}`；
  - 改引用：Y 的字典里 m，Z → Q；
  - remove：名字那一层 Y，`{m: Q}` → 不在；
  - 落定（`seal` 把开头和结尾一样的名字倒回去）或取消（`rewindTo`）时只多了一下：Y 原来那个字典里 m，Q → Z。那一刻 Y 不在树上，违反 `json.ts` 文件头的不变量 3（「每一下原始的写发生的那一刻，它的容器在树上」）。名字那一层的放回、删掉都没有通知。
  - 引用关系表照这一下记账：Y→Z +1，Y→Q −1。
- 原因的读法（**没逐行核**）：同一段里，一个名字最上面那一层只记一次旧值（不在），后面整份删掉没有另记一行。倒回时先在已经离开树的字典上放回里面那一行（照样叫通知），名字那一层「不在 → 不在」算同一个值，不做也不叫。
- 往外的后果：
  - `refs.from` / `refs.to` 列着不在的东西，次数可能是负的，一直错到下一次 `rebuildRefs()`；
  - `Dependencies` 的 `uses` / `usedBy` 碰到负数就抛「引用关系表的账不对」；次数是正的那一种不抛，照列；
  - `inventory` 的使用者数多算；
  - 不带 `within` 的 `repoint` 不抛，跳过不在的东西；
  - 树本身（`has` / `doc`）是对的。
- 试过的：每一下之后都 `rebuildRefs()`，40 个种子 × 250 步全绿（压缩之前跑的；现在常驻的是 6 个种子）。所以这一刀的随机走只撞到这一个毛病。
- 留下来的：
  - `test/asset-workpiece.test.ts` 末尾三条待办（落定、取消、命令跑失败退回去）；
  - `test/dependency.test.ts` 的原样随机走一条待办。
  - 测试体都照样过类型检查、不跑；修好之后把 `waiting` 换成 `it`。
- 没核的：
  - 原因那一段没有逐行对 `json.ts` 的代码；
  - 预演抛了退回去那一种没单独做重现（随机走里有预演失败，但没拆出最短的顺序）。

**没有测试、只靠读的几行**：
- 引用关系表坏着时，`uses` / `usedBy` / `closure` / `inventory` 原样抛 `reader.refs` 抛的，`orphans` 不受影响。这一刀没有造「表坏着」的测试，是读代码看的：四个读法都直接调 `reader.refs`，没有 try。
- 代价那几句（各自随什么涨）是读代码看的，这一刀没有量的任务。
- 第 11 处说的缺口（不在、次数是正的、不抛）是照统筹的话留下的，没有为它写测试；原样随机走那条待办红在这一种上。

### 第十三刀（改）「比对的人、依赖图、部件图」（10:52:07 开工，11:32 做完三小段和 4½，11:36 写完这一节；没到 60 分钟的点；Claude Opus 5.5，Catsup小弟）

**每段的提交**（每个提交之前跑过 `npm run test:changed`）：

| 段 | 提交 | 时刻 | 全套 |
|---|---|---|---|
| 原来那一版第十三刀第 1 段：依赖图本体（`lib/expansion/graph.ts`：部件图 + 提到，只跟着发布走） | 3321baf1 | 10:37 | 绿（改之前交的；这一版里它的内容第 3 段删了，见下） |
| 原来那一版第十三刀第 2 段：一步开着时问这一刻的测试 + 取消 | d6afd78f | 10:41 | 绿（同上；测试文件第 2 段退役） |
| 1. 底层只读的口 `pending()`（和帧发布过的地方取并）+ `pendingWrites()`；比对的人 `RefDiffer`（`lib/dependency/diff.ts`）；测试第 1、6、10 条它的那一半 | 8d357fee | 11:03 | 绿 |
| 2. 依赖图 `DependencyGraph`、部件图 `PartGraph`（`lib/expansion/part-graph.ts`）、分摆和提到；测试第 2、3、4、5、7、8、9 条 | b349394d | 11:16 | 绿 |
| 3. 改用法：规矩、显示、第十二刀的问法接到比对的人 + 两张表；删 `lib/expansion/graph.ts`、`place-index.ts`；守卫（测试第 11、12 条） | dc73b3bc | 11:28 | 3890 过、0 红、13 待办 |
| 4½. 分种类只经 `usesAt(dep, parts, 时刻)`；`inventory` 收依赖图本身；两张图各自的 `broken` | 2ad0c09f | 11:32 | 3893 过、0 红、13 待办；红线守卫过；画画内核那一套 637 过 |
| 4. 量；这一节 | （这一节这个提交） | 11:36 | 只改了这一页 |

- `npm test`：4½ 提交前那一次 `test:changed` 走到了全套（335 个文件，上一行的数），代码和这一节提交时一样，没有再跑第二遍。待办 13 条都是老的（比第十二刀少一条：第十二刀不重数的那条随机走这一刀从待办改成了真跑）。
- 测试文件：`test/ref-differ.test.ts` 6 条；`test/dep-part-graph.test.ts` 18 条（4½ 加的三条在「4½：两张图有一张错了；两张图自己坏了」那一组）；`test/dependency.test.ts` 17 条（改成接比对的人 + 两张表）；`test/place-index.test.ts` 4 条（改成对 `PartGraph`）；`test/ref-walk-kit.ts` 是几个测试共用的笨办法和接线，不是测试文件。
- 没做逐处弄坏的那一轮。

**量（第 6 节；脚本 `scripts/scene-drag-measure.mts`，第 3 段改成新的接法；node v24.21，这台 WSL；60 帧，前 5 帧热身不算；开发检查关着）**：

段的意思：① 写和发布 = `gestures.do` 整段减掉发布之后那一下（规矩落定时问 `parts.now()` 算在这里）；④ 比对的人 = 发布到它开始告诉听的人；⑤ 依赖图、⑥ 部件图 = 各自补表那一下；② 显示 = 听 `onSettled` 那一下 + 假引擎 `sync` 里那一次 `changedSince`；③ 假引擎拉 = `sync` 整段减掉 `changedSince`。第十一刀没有 ④⑤⑥：那时显示自己那份 `PlaceIndex.apply` 算在 ② 里，现在等于 ⑥ + ②。数是平均 / 中位 / 最慢，ms。

| 场景 | 哪一刀 | ① 写和发布 | ④ 比对的人 | ⑤ 依赖图 | ⑥ 部件图 | ② 显示 | ③ 假引擎拉 | 一帧合计 |
|---|---|---|---|---|---|---|---|---|
| 甲：五千个部件，每帧一条 `part.setOverride` 挪全部 | 十一 | 18.9 / 15.9 / 47.6 | — | — | — | 3.0 / 2.1 / 12.0 | 5.3 / 4.2 / 12.9 | 27.2 / 24.8 / 54.3 |
| 甲 | 十三（改） | 32.2 / 32.1 / 58.6 | 9.7 / 8.5 / 20.5 | 0.01 / 0.01 / 0.11 | 2.1 / 1.6 / 7.9 | 2.1 / 1.7 / 7.2 | 4.5 / 3.9 / 13.5 | 50.6 / 48.1 / 91.4 |
| 乙：十万个部件，每帧挪一个 | 十一 | 19.8 / 19.2 / 26.1 | — | — | — | 0.02 / 0.02 / 0.07 | 12.8 / 10.5 / 108.8 | 32.7 / 29.8 / 127.7 |
| 乙 | 十三（改） | 43.5 / 40.9 / 130.5 | 0.02 / 0.02 / 0.06 | 0.00 / 0.00 / 0.03 | 0.01 / 0.01 / 0.01 | 0.02 / 0.02 / 0.06 | 12.4 / 11.4 / 18.7 | 56.0 / 53.2 / 147.9 |

- 第一次整份拉：甲 20.2 ms（第十一刀 23.6）；乙 168.8 ms（171.5）。每帧引擎拿到的份数和第十一刀一样（甲 几何 0、位置表 10；乙 几何 0、位置表 1）。
- `RULES=0`（不装规矩）：① 甲 18.8（第十一刀 19.1）；乙跑了三次 25.0 / 23.4 / 20.6（第十一刀 19.4，一次）。乙这几 ms 分不出是不是噪声；没装规矩时乙的剖析和第十一刀一样：`partsOfOwner` 34%、`partsIn` 11%，没有新冒出来的。
- **① 比第十一刀多出来的那一截是规矩（甲 +13 ms、乙 +18 ms）；原因是我第 3 段换的一个判断，不是定义的事**：
  - 第十一刀的规矩用 `place-index.ts` 的 `partsHit`：只认落在 `parts` 本身、某一项本身、某一项的 `guid` / `of` / `override` 这个键上的写。写进 `override` 里面更深的地方（`part.setOverride` 写的是 `override.transform`）它答「没碰」，两条规矩都不查。所以那时装不装规矩一样。
  - 第 3 段删 `place-index.ts` 时，规矩改用部件图的 `partsTouched`。它是给部件图重算记号用的，凡是写进某一项里面就算碰了那一项（再深也算）。所以现在每帧拖动两条规矩都查：`part-guid-unique` 把主人那张 `parts` 整张认一遍（乙剖析里 `dupProblems` 22%），`no-place-loop` 问一次 `parts.now()`（叠比对的人的 `pending()`，甲上大约等于再比一遍 ④）。
  - 意思上两种判断都不漏（写进 `override` 里面更深的地方改不了 guid、`of`、认不认得出），只是现在多查。改回窄的要在 `lib/expansion` 里再有一份「这段写落在 parts 的哪里」的认法，和统筹记账的「`partsTouched` 和比对的人的 `touched` 是同一种路径的两份认法」是一类事，所以这一刀没改，报统筹定。
- ④ 甲 9.7 ms 是新的一段：每帧五千项各被写一次，比对的人每项重读一遍、比出「引用没变」。剖析里是 `add`（diff.ts:94）7%、`#items`（diff.ts:311）7%、`eachRef` 4%，还有垃圾回收 12%。乙只碰一项，0.02 ms。
- **旧记录占多少**（乙那个场景：十万个部件、十种形状）：28.6 MB，约 300 字节 / 部件。量法：`node --expose-gc` 跑；场景建好、什么都没接时 `gc()` 两次记 `process.memoryUsage().heapUsed`；接上比对的人（`attach`，它把每样东西读一遍记下旧记录和按项的索引）再 `gc()` 两次记一次，差就是它那份旧记录连索引。再建依赖图、部件图各记一次差：都约 0（十万个部件只摆着十种形状，两张表按「谁 → 谁、几次」攒，一共几十行）。每个部件在旧记录里是一条引用（`of`）：一个冻住的记录对象 + 一个位置对象 + 按项索引里的一格。

**和这一页不一样的地方**：
1. 第二条规矩（B 规则）：一张 `parts` 里 guid 重了也照数。这是统筹改的定义，照做。
2. 底层 `pending()` 交回的是这一步写过的地方，和这一步发布过的帧碰过的地方取并：帧发布过的地方也一起重读（第 1 段补的，统筹核过、说是定义漏想的情况）。
3. 底层加了 `pendingWrites()`（比对的人重读一步里碰过的哪几项要用）。
4. 随机走里给部件写 `itemGuid` 的那一下拿掉了（新的线上没有这个口）。
5. 比对的人里有几处防御性的「到不了」分支（抛「这是比对的人的毛病」），测试打不到。
6. 部件图收差时还按 `direct` 筛一遍；有了记号之后这一筛是多余的，留着。
7. 记号存的是认不出的那几项的 id，整张认不出存 `true`。
8. 原来那一版第 1 段的 `test/dependency-graph.test.ts` 第 2 段退役：手写的几组搬进 `test/dep-part-graph.test.ts`，改成新的接法。
9. `onSettled` 交来的边可以多报、不排序；测试比较时自己排。
10. 第十刀的户口守卫放宽了一处：`lib/expansion` 可以 `import type` `lib/dependency`。这一刀 `lib/expansion` 对它没有运行时的 import。
11. 判断「是不是 id」不查 `Number.isFinite`（JSON 进来的数都是有限的）。
12. 测试的接线工具 `wired()` 多一个 `load` 选项（先装东西，再接比对的人）。
13. `partsTouched` 在文件里 `export`（规矩用），不进 `lib/expansion/index.ts`。
14. 比对的人坏着时，显示什么都听不到（部件图不叫 `onSettled`），比对的人 `rebuild()` 之后听到两个 null、整份重来。
15. 显示原来那条「`reset()` 之后对以前的号答说不清」的测试，改成 `differ.rebuild()`。
16. 显示的构造是 `(src: { reader }, parts: PartGraph, root, …)`。
17. `test/dependency.test.ts`：「底层引用表」那一组（负数、`reader.refs`）删了，这个库不再读 `reader.refs`；负数由 `dep-part-graph` 第 8 条和 4½ 的假比对的人那一条管。第十二刀 `rebuild = true` 那一种随机走拿掉；不重数的那一种从待办改成真跑。五个读法的那个拼法（`five()`）是测试这边的，不是库的面。
18. `test/place-index.test.ts` 文件名没改，内容改成对 `PartGraph`；「同一份差交两次」那一条删了（部件图只听比对的人，喂不进两次）。
19. 户口守卫的出入口名单重钉过：没变。
20. 量的脚本里，没有发布的帧（甲第 0 帧写的是原样）各段记 0。
21. 两张图坏着时，再来的非 null 差整个不收（不补、部件图也不叫 `onSettled` 的听的人），和比对的人坏着时一样；听到两个 null、重建成功才清掉；重建又抛就还坏着。
22. `usesAt` 认 `parts` 用 `instanceof PartGraph`（同一个文件夹）；认 `dep` 看形状（有 `now()`、`settled.userCount`），因为 `lib/expansion` 对 `lib/dependency` 只 `import type`（第 10 条）。
23. 4½ 的三条测试用测试里一个只有那几样的假比对的人（两张图的构造只认形状）。
24. 第 8 条「两个时刻混着 = 抛」改成：两个时刻各自对；交读法、交错的东西、时刻写错 = 抛（现在交不进混着的时刻了）。

**删改了哪些老测试**（一条一行）：
- `test/dependency-graph.test.ts` 删（第 2 段）：原来那一版第十三刀第 1 段的，对着 `lib/expansion/graph.ts`。手写的几组搬进 `dep-part-graph.test.ts`。
- `test/dependency.test.ts` 删一组「底层引用表 / 负数」：理由见上第 17 条。
- `test/dependency.test.ts` 第十二刀 `rebuild = true` 的随机走拿掉：比对的人和两张表不读底层引用表，「每一下先从头重数」在这条线上没有对应物。
- `test/place-index.test.ts` 删「同一份差交两次」：理由见上第 18 条。
- `test/asset-scene-source.test.ts` 的 `reset()` 那一条改成 `differ.rebuild()`：`reset()` 拿掉了。
- `test/dep-part-graph.test.ts` 第 8 条「混着时刻 = 抛」重写：理由见上第 24 条。

**统筹记账、这一刀不动的两件**（知道了）：比对的人的 `#frames` 攒的是每一帧写的原样，一次长的预演里随帧数一直涨；`partsTouched` 和比对的人的 `touched` 是同一种路径的两份认法（上面量那一节的规矩多查，是这同一类事又多了一处）。

**以后的规矩照 4½ 做了**：把两张图放在一起算的函数收两张图和一个时刻（`usesAt`）；既要 reader 又要一张图、一步当中可能被叫的，收图本身、自己取 `now()`（`inventory`）。显示照旧用 `parts.settled`。

### 第十四刀「工件发布时直接交引用的差，两张图直接听工件」（12:16:09 开工，12:44 做完第 1、2 段，12:46 量完，12:50 写完这一节；第 3 段没做；没到 45 分钟的上限；Claude Opus 5.5，Catsup小弟）

**每段的提交**（每个提交之前跑过 `npm run test:changed`）：

| 段 | 提交 | 时刻 | 全套 |
|---|---|---|---|
| 1. 底层交「这一处从什么变成什么」（`JsonChange.diff`，before = 起点时的样子）、`"unpublished"` 这种问法（`Step.unflushed()`）、工件算引用的差（`AssetChange.refs`、`refChangesOf`、`eachRefIn`、`AssetWorkpiece.unpublished()`） | 034bc414 | 12:31 | 绿 |
| 2. 两张图直接听工件（`DependencyGraph(src)` / `PartGraph(src)`，src = 工件）；坏了之后的同一句话 `lib/dependency/derived.ts`；`partChanges` 分 roster / placing / items；规矩只看 `partChanges`；删比对的人（`lib/dependency/diff.ts`）、`PART_SLOT`、工件 `pending()`；量的脚本照新接法 | d9b98b1b | 12:44 | 3898 过、0 红、13 待办；红线守卫过；画画内核那一套 637 过 |
| 3. 底层旧的口删掉（onWrite / fault / RefGraph / reader.refs / rebuildRefs / RefsBrokenError）、`repoint` 的 `within` 必给、`asset.repoint` 不给 `within` 时当场从头数（统筹 639c8032） | **没做** | — | — |
| 4. 量两种走法；这一节 | （这一节这个提交） | 12:50 | 只改了这一页和量的脚本 |

- 第 1 节两处留意的都没卡住：before 摆回起点时的样子照现成的 `OldView` 做得出来（没绕）；`"unpublished"` 就是发布那一种去掉清账那一句，三种容器 + 画各认一处（第 1 段提交里写明）。
- `npm test`（第 2 段提交时的代码，336 个文件）：3898 过、0 红、13 待办（都是老的）。这一节的提交只多改了量的脚本（加「真的预演」那一种走法），类型检查过，没再跑全套。

**第 3 段做到哪**：一行没动。还在的：工件上 onWrite / fault / `RefGraph` / `reader.refs` / `rebuildRefs` / `RefsBrokenError` 这一套（第 2 段之后已经没有 lib 里的使用者听它，守卫照旧拦 `reader.refs` / `r.refs` 在 lib/dependency、lib/expansion 里出现）；`repoint` 的 `within` 还是可选；`asset.repoint` 不给 `within` 时还在问底层引用表（统筹 639c8032 那一条没落）；第 90 条那个测试还在；守卫、测试第 7 条没写。

**量**（`node --expose-gc scripts/scene-drag-measure.mts 60 60`，规矩装着、开发检查关着，60 帧平均，前 5 帧热身不算；墙上时间 ms；同一台机器，这一刀的数和第十三刀（改）不是同一次跑的，噪声几毫秒）：

「每一下都落定」= 每帧 `gestures.do` 一条 `part.setOverride`（上一刀量的就是这一种；规矩每帧都查）。

| | 甲 第十三刀（改） | 甲 第十四刀 | 乙 第十三刀（改） | 乙 第十四刀 |
|---|---|---|---|---|
| ① 写和发布 | 32.2 | 54.9 | 43.5 | 61.8 |
| ④ 比对的人 | 9.7 | （没有了，算进 ①） | — | （没有了，算进 ①） |
| ⑤ 依赖图 | 0.01 | 0.02 | — | 0.02 |
| ⑥ 部件图 | 2.1 | 0.27 | — | 0.02 |
| ② 显示算要重拿哪几份 | 2.1 | 2.0 | — | 0.04 |
| ③ 假引擎拉 | 4.5 | 4.8 | 12.4 | 13.4 |
| 一帧合计 | 50.6 | 61.9 | 56.0 | 75.3 |

- 规矩关着（`RULES=0`）：甲 ① 53.6 / 合计 62.8；乙 ① 61.7 / 合计 74.7。第十三刀（改）规矩关着是甲 ① 18.8、乙 ① 20.6–25.0。**规矩这一刀几乎不花了**（挪部件 = 只写 transform，roster / placing 都空，两条规矩都不查也不问部件图），**多出来的是工件发布时算引用的差**：剖析（`--cpu-prof`）里 `refChangesOf` → `JsonChange.diff` 的走法占甲全程 CPU 的 39%、乙的 29%。它在 `commit` 里（`translate` 那一下），所以算进 ①。
- 合计比上一刀多：甲 +11 ms（+22%），乙 +19 ms（+34%）。上一刀比对的人那 9.7 ms 没省下来，反而换成了更贵的一截。**照实报，不是这一刀的目标结果；怎么削交统筹定**（我能看到的：diff 按写过的地方走，甲每帧写 5000 处 transform，每处都要走到、比 before，哪怕 transform 里根本没有引用；乙只写一处也要 ~18 ms 多，说明有和整份文件或整张 parts 一起长的一截，没来得及查是哪一步）。

「真的预演」= 一个手势开着，每帧 `preview` 一条命令 + `flush` 发一帧（规矩不查），60 帧之后 `commit` 一次（规矩在这里查）：

| | 甲 每帧 | 甲 最后 commit 一次 | 乙 每帧 | 乙 最后 commit 一次 |
|---|---|---|---|---|
| ① 写和发布 | 34.3 | 28.0 | 31.9 | 13.7 |
| ⑤ 依赖图 | 0.01 | 0.01 | 0.01 | 0.01 |
| ⑥ 部件图 | 0.74 | 0.01 | 0.02 | 0.01 |
| ② 显示 | 2.7 | 0.01 | 0.03 | 0.01 |
| ③ 假引擎拉 | 5.1 | 0.01 | 10.0 | 0.01 |
| 一帧合计 | 42.9 | 28.1 | 41.9 | 13.7 |

- 最后 commit 那一下引擎拉到的是 0（这一下没有新的变化要发，最后一帧 flush 已经发过）；commit 的 ① 是规矩查 + 撤销记录收尾。规矩关着：甲每帧 ① 36.1、commit 16.3；乙每帧 32.4、commit 14.3。
- 上一刀没有量这一种，没有可比的。

**内存**：第十三刀（改）比对的人那份旧记录（乙十万个部件）28.6 MB → 没有了。两张图从头数之后各自多占的堆，乙那个场景量出来都在噪声里（依赖图 −0.1 MB、部件图 0.0 MB：十万个部件只摆着十种形状，两张表各十来行）。工件这一刀多不多占没单独量。

**和这一页不一样的地方**：
- 工件的 `pending()` 第 1 段没删、第 2 段删的（比对的人还靠它，比对的人退了一起删）。
- 字典里只换了键的先后不报成引用的差（第 1 段的测试照这个钉的）。
- 守卫「lib/dependency、lib/expansion 里不许出现 `.refs`」收窄成只拦 `reader.refs` / `r.refs`（工件交来的清单上那一栏也叫 `refs`，照写法拦会拦到它）；加了反例。
- lib/dependency 许带值 import `eachRefIn`（从头数要用）；lib/expansion 许运行时 import `../dependency/derived.ts`（坏了之后的同一句话两张图共用）。`GraphSource` / `needSource` 也住 `derived.ts`。
- 接线：规矩收「交回部件图的函数」——`partRules(() => parts)`（部件图要听工件，得等工件建好；规矩只在落定时叫，那时候已经有了）。先后 = 建工件（带规矩）→ 装 → `new DependencyGraph(aw)` → `new PartGraph(aw)`。也还收部件图本身。
- 部件图的听的人抛了：照旧每个都叫到、往外抛第一个；从工件那边出去就是工件包的 `ListenerError`（`.cause` = 第一个）。
- 定义里的测试第 6 条（「同一份 JSON 只读一次」那种细的）随 `test/ref-differ.test.ts` 删了，没在新文件里重写。「没登记清单」那条测试删了（这个说法没有了）。
- 第 3 段整段没做（上面「第 3 段做到哪」）。

**删了 / 改了的测试**（一条一行）：
- `test/ref-differ.test.ts` 整个删（比对的人退役）；`test/run.mjs` 去掉它那一行。
- `test/dep-part-graph.test.ts` 重写：两张图接一个假的来源（`fakeSource`：reader + onChanges + unpublished），照工件交的 refs 加减 / 整行重数 / 坏了之后读就抛 / 重算好了恢复。
- `test/dependency.test.ts`：接法改成 `LateGraphs`（先建工件再 attach）；守卫文件名单换 `derived.ts`、断言 `diff.ts` 不在；`.refs` 守卫收窄 + 反例；带值 import 许 `eachRefIn` + 反例。
- `test/expansion.test.ts`：守卫许 `../dependency/derived.ts`。
- `test/asset-scene-source.test.ts`、`test/place-index.test.ts`、`test/part-commands.test.ts`：只改接线（`wired` / `graphs()` 照新先后）。
- `test/ref-walk-kit.ts`（不是测试文件）：`Graphs` / `LateGraphs` / `graphs()` / `wired({rules, load})`。

### 第十五刀「工件不认识引用」（13:02:01 开工，13:31 做完三小段，13:36 量完，13:38 写完这一节；没到 60 分钟的上限；Claude Opus 5.5，Catsup小弟）

| 段 | 提交 | 时间 | 全套 |
|---|---|---|---|
| 1. 第 1、2 节（工件交数据的差 `jsonDiff`，引用的事搬到 `lib/dependency/refs.ts`）+ 4½（数值的写用覆盖，`plain`）+ 测试第 2–5 条 | f52ea687 | 13:19 | 3911 过、0 红、10 待办 |
| 2. 第 3 节（删 `JsonStore` 的 `onWrite` 一串）+ 三条守卫 + 随机走加「原地改引用」 | c8568b6b | 13:26 | 3899 过、0 红、10 待办 |
| 3. 第 4 节第 4 条（`partChanges` 一条 touched 整批判一次）+ 测试 | e36e45c5 | 13:31 | 3903 过、0 红、10 待办 |
| 4. 量、`npm test`、这一节 | （这一节这个提交） | 13:38 | `npm test`（e36e45c5，340 个文件）：3903 过、0 红、10 待办 |

**没做的**：第 4 节第 1–3 条（`_diff` 的削法）和测试第 1 条（十万项那条，跟着第 1 条）——照统筹 13:1x 定的次序放最后，等 user 定往上的清单带不带「原来的值」；`refChanges` 精确加减那一半照统筹说的留着。待办从第十四刀的 13 条降到 10 条：第十二刀发现的那条（同一步新建、改引用、再删，倒回去留下负数）在新的接法下不再是待办，三条都绿。

**弄坏过**（都已放回）：`refChanges` 永远不交 `"recount"` → 8 红（`dep-ref-changes`、`dep-refs-live`、`dep-part-graph` 含两条随机走）；工件源码里塞一个「引用」→ 守卫红；`partChanges` 第三步以后整批不判 → 1 红；前三步只判第一个 id → 1 红（只有部件图对从头数那条抓得到：规矩只看主人、不看哪几项）。

**量**（`node --expose-gc scripts/scene-drag-measure.mts 60 60`，规矩装着、开发检查关着，60 帧平均，前 5 帧热身不算；墙上时间 ms；三刀的数不是同一次跑的，噪声几毫秒）

「每一下都落定」= 每帧 `gestures.do` 一条 `part.setOverride`：

| | 甲 第十三刀（改） | 甲 第十四刀 | 甲 第十五刀 | 乙 第十三刀（改） | 乙 第十四刀 | 乙 第十五刀 |
|---|---|---|---|---|---|---|
| ① 写和发布 | 32.2 | 54.9 | 17.9 | 43.5 | 61.8 | 22.4 |
| ④ 比对的人 | 9.7 | — | — | — | — | — |
| ⑤ 依赖图 | 0.01 | 0.02 | 20.0 | — | 0.02 | 18.1 |
| ⑥ 部件图 | 2.1 | 0.27 | 0.72 | — | 0.02 | 0.03 |
| ② 显示算要重拿哪几份 | 2.1 | 2.0 | 2.4 | — | 0.04 | 0.04 |
| ③ 假引擎拉 | 4.5 | 4.8 | 5.3 | 12.4 | 13.4 | 11.5 |
| 一帧合计 | 50.6 | 61.9 | 46.2 | 56.0 | 75.3 | 52.0 |

规矩关着（`RULES=0`）：甲 ① 17.3 / ⑤ 19.5 / 合计 45.3；乙 ① 22.2 / ⑤ 19.0 / 合计 53.3（第十四刀规矩关着：甲 ① 53.6 / 合计 62.8，乙 ① 61.7 / 合计 74.7）。规矩照旧几乎不花。

「真的预演」= 一个手势开着，每帧 `preview` + `flush`，60 帧之后 `commit` 一次（第十三刀（改）没量这一种）：

| | 甲每帧 第十四刀 | 甲每帧 第十五刀 | 甲 commit 第十四刀 | 甲 commit 第十五刀 | 乙每帧 第十四刀 | 乙每帧 第十五刀 | 乙 commit 第十四刀 | 乙 commit 第十五刀 |
|---|---|---|---|---|---|---|---|---|
| ① 写和发布 | 34.3 | 17.5 | 28.0 | 2.4 | 31.9 | 16.4 | 13.7 | 0.21 |
| ⑤ 依赖图 | 0.01 | 17.3 | 0.01 | 0.02 | 0.01 | 14.6 | 0.01 | 0.02 |
| ⑥ 部件图 | 0.74 | 0.15 | 0.01 | 0.01 | 0.02 | 0.03 | 0.01 | 0.01 |
| ② 显示 | 2.7 | 3.0 | 0.01 | 0.01 | 0.03 | 0.03 | 0.01 | 0.01 |
| ③ 假引擎拉 | 5.1 | 4.6 | 0.01 | 0.01 | 10.0 | 8.2 | 0.01 | 0.01 |
| 一帧合计 | 42.9 | 42.5 | 28.1 | 2.4 | 41.9 | 39.1 | 13.7 | 0.25 |

规矩关着：甲每帧 ① 17.9 / 合计 44.1、commit 12.2（只一个样本，和规矩开着的 2.4 对不上，没查）；乙每帧 ① 18.6 / 合计 44.6、commit 0.18。

- **① 掉下去、⑤ 涨上来 = 记账换了地方，不是依赖图变慢了**：数据的差现在是有人叫才算，第一个叫的是依赖图（它问 `refChanges`，`refChanges` 叫 `jsonDiff`），所以算差的时间记进了 ⑤；部件图再问是同一份（按清单对象记住了）。①+⑤ 比第十四刀的 ①：甲 37.9 对 54.9，乙 40.5 对 61.8；每一下都落定的合计比第十三刀（改）低一点、比第十四刀低 25–30%。
- **⑤ 里那 15–20 ms 是什么**（`node --cpu-prof` 跑乙 40 帧，按函数自己花的时间排）：第一 `partsOfOwner`（`lib/expansion/part-commands.ts:38`，命令按 guid 找部件，算在 ① 里，第十一刀报过）1684 ms；第二 `oldIndex`（`lib/undo/json.ts:396`，`_diff` 走到 parts 这张清单时给整张旧清单编索引）1360 ms。就是第 4 节第 1 条要削的那一下：乙每帧只挪一个部件，也读了十万项。
- **拖动在这里不是「数值的写」**：`part.setOverride` 写的是 `override.transform` = `{ position: [...] }` 一整个字典，4½ 判成结构的写（值里有字典），照走差。所以「拖动全是数值的写、两种做法数一样」后一半对（拖动不碰引用，精确加减和整行重数都没东西可加减），前一半在这个脚本的写法下不成立。要让拖动走覆盖，要么写进 `transform.position` 那一格（数组），要么 4½ 的规则改；交统筹定，这一刀没动。

**拖动一帧里每个被写的项被读几遍**（对着定义开头那张表）：

| 环节 | 定义 | 现在 |
|---|---|---|
| 底层出数据的差 | 被写的那一格前后两个值，一遍 | 一遍（有人叫才算，同一份清单只算一次），**但不止那一格**：`_diff` 给整张旧 parts 清单编索引，乙每帧读十万项。第 4 节第 1 条做完才对得上 |
| 管引用的模块翻 | 同一遍里 | 对（`refChanges` 在 diff 的 visit 里翻） |
| 依赖图、部件图 | 不读 | 对（两张图只拿 `refChanges` 交的结果，挪位置时是空的；⑤ 的时间是替大家付的那一遍差） |
| 部件上「哪些主人变了」 | 写的位置，一批看一次 | 对（第 3 段起） |
| 规矩（只在落定时） | 不读 | 对（规矩开着 / 关着 ① 差在噪声里） |
| 显示 | 被挪的部件现在的位置，一遍 | 这一刀没动（② 甲 2.4、乙 0.04） |

**内存**（同一个脚本，乙十万个部件，gc 两次后量）：依赖图 2.2–2.3 MB（两次跑），第十四刀量的是 −0.1 MB。没查是噪声还是真的多了（`refChanges` 的记忆是按清单对象的 WeakMap，不该留着）。

**统筹 13:2x 要的那组数（给 user 定带不带「原来的值」用）**：十万个部件住在一样东西里（十种形状，规矩装着），往里加一个部件、删一个部件。「一律整行重数」= 临时在 `lib/dependency/refs.ts` 的 `refChanges` 里加一行：全局开关开着时，凡是 json 那一栏有写的东西一律交 `"recount"`（两张图都整行重数）；量的脚本放在作业的临时目录，没进库；量完那一行已放回，`git status` 干净。40 帧平均，前 5 帧热身不算，同样的跑了三次，差在 ±2 ms 里：

| | 精确加减：合计 / 依赖图 / 部件图 | 一律整行重数：合计 / 依赖图 / 部件图 |
|---|---|---|
| (a) 每一下落定 · 加一个 | 99.1 / 18.0 / 0.04 | 104.9 / 15.7 / 12.2 |
| (a) 每一下落定 · 删一个 | 102.7 / 19.1 / 0.04 | 104.5 / 15.8 / 11.8 |
| (b) 真的预演每帧 · 加一个 | 85.5 / 41.6 / 0.07 | 82.4 / 20.1 / 15.0 |
| (b) 真的预演每帧 · 删一个 | 118.1 / 52.7 / 0.06 | 75.7 / 15.2 / 15.3 |

- 精确加减那一列的「依赖图」= 替两张图付的那一遍数据的差（同上，`_diff` 给整张旧清单编索引）；部件图自己几乎不花。整行重数那一列不算差：依赖图 15–20 = 把那一样东西整份翻一遍数引用，部件图 12–15 = 把十万项的 parts 那一行重数。
- 整行重数随清单长度涨，是它本来的样子；精确加减现在也随长度涨，只是因为第 4 节第 1 条没做。第 1 条做了之后精确加减那一列应该掉到只随改了几项，这次没量（没做）。
- 预演时精确加减比落定贵一倍多（41.6 / 52.7 对 18.0 / 19.1）：没查为什么，只记数。
- 合计里剩下的大头（每帧 60–80 ms）在 ①：`partsOfOwner` 和规矩落定前问部件图，这一刀没动。

**和这一页不一样的地方**：
- 守卫（第 3 节）的例外：上一代的 `lib/workpiece` 里还有自己的 `RefGraph` / `isRef`，画画那边还在用；两条守卫都把它明列成例外，名单只这一项（统筹 13:2x 定，欠账页已记）。名单里的库不在了守卫就红，提醒把名单删掉。
- `JsonWriteSite` 留着：删 `onWrite` 一串时它一起没了，写前规矩（工件的 `beforeWrite`）还在用，补回来（统筹确认）。
- `test/ref-walk-kit.ts` 的写法表：加了 `inPlace`（原地改引用）三份之后「规矩拒了」被摊薄到 5 次以下，`dep-part-graph` 第 3 条的「走到了」红；把 `bad` 也加到两份，没降门槛；「走到了」检查加 `写:inPlace`。
- `test/part-changes-batch.test.ts`：本来想写「一批改三项的 guid、第三项撞名 = 拒」，写不了：部件的 guid 是清单的身份键，底层不让写，撞名走不到规矩这一层；换成「一批整项换三项、第三项成环 = 拒」。
- 拖动不是数值的写（见上「量」第三条）。
- 量的数 ⑤ 变大是记账换了地方（见上）。

**删掉 / 改了的测试**（一行一条）：
- `test/asset-workpiece.test.ts`「repoint：不给 within…」→ 搬到 `test/dep-refs-live.test.ts`（`repoint` 现在住管引用的模块）。
- `test/asset-workpiece.test.ts`「第七刀第 11 条：引用关系表接当场的订阅」两条 → 搬到 `dep-refs-live`「依赖图接工件」，对的是依赖图，不再是工件自己的表。
- `test/asset-workpiece.test.ts`「第四刀定点 4：依赖图任何时候都等于从头数的」两条 → 搬到 `dep-refs-live`（说明那条改成「说明不进依赖图」）。
- `test/asset-workpiece.test.ts`「第十二刀发现…（待办）」→ `dep-refs-live` 三条，绿，不再是待办。
- `test/asset-workpiece.test.ts`「第十四刀第 1.3 节：写在引用里面一个键…」→ 换成 `dep-ref-changes`「第十五刀 4½：原地改 = recount；整个换掉照常交加减」。
- `test/asset-workpiece.test.ts`「第八刀第 5 节：asset 那一层的 rebuildRefs()」→ 删（没有 `rebuildRefs` 了）。
- `test/asset-ref-changes.test.ts` → 改名 `test/dep-ref-changes.test.ts`，对 `refChanges`（不再对工件清单上的 refs 那一栏）。
- `test/undo-hooks.test.ts`「第七刀第 2 节：JSON 的 onWrite」四条 → 删。
- `test/undo-json-fault.test.ts` 整个文件（`onWrite` 抛了七条路照样做完、`fault` 只记第一个，共 7 条）→ 删。
- `test/undo-json-in-place.test.ts`「关着时不包…当场的订阅拿到的是真的对象」→ 去掉订阅那一半，改名「关着时不包（改得动 = 真的对象）」。
- `test/undo-json-ports.test.ts`「回到记号、取消、撤销、重做之后的值逐样对；onWrite 每一下写叫一次」→ 去掉 `onWrite` 那一半，值的断言留着；「同一个值」那条改成断言拿到的是新包的、内容一样。
- `test/dep-part-graph.test.ts`：「走到了」加 `写:inPlace`。
- 新的：`test/asset-json-diff.test.ts`、`test/undo-json-plain.test.ts`、`test/dep-refs-live.test.ts`、`test/dep-refs-guard.test.ts`、`test/part-changes-batch.test.ts`。

### 第十六刀「算出来的表」（15:11:13 开工，15:54 做完四段，15:57 量完，写完这一节；没到 50 分钟那个点；Claude Opus 5.5，Catsup小弟）

| 段 | 提交 | 时间 | 全套 |
|---|---|---|---|
| 1. 底层身份表常在（记那一项、不记位置；`_ins` / `_del` / `_item` 当场跟着改）＋游标 `openCursor()`；工件 `cursor()`；测试第 1、2 条 | b69daa0e | 15:17 | 3908 过、0 红 |
| 2. 公共零件 `lib/derived`（`PairCounts`、`Derived`）＋依赖图换过去（行 = 一样东西，问到才 `fresh()`；没有 settled / now） | 33a7328b | 15:30 | 3910 过、0 红 |
| 3. 部件图换过去（行 = 一项，补账之间攒边、发布时交）；命令不再现编主人的那张表；规矩、`usesAt`、显示直接问图；测试第 3–5 条 | 0756e8e0 | 15:45 | 3911 过、0 红、10 待办 |
| 4. 删算差那一族（底层 `_diff` / `JsonChange.diff` / OldView 里只给算差用的问法 / `_gen`、各组件 `changes("unpublished")` 和 `Step.unflushed()`、工件 `jsonDiff` 和 `unpublished()`、`refs.ts` 的引用的差）＋守卫（测试第 7 条） | 28532dda | 15:54 | `npm test`（340 个文件）：3897 过、0 红、10 待办（老的） |

第 4 段的守卫 `test/derived-guard.test.ts` 三条各带对照；弄坏三处（`lib/derived` 里加一个 lib/undo 的值 import、加一行写着旧名字的注释、给部件图加 `now()`）三条各红，已还原。第 4 段删了 771 行、加了 147 行（18 个文件）。

**量**（`node --expose-gc scripts/scene-drag-measure.mts 60 60`，规矩装着、开发检查关着，60 帧平均，前 5 帧热身不算；墙上时间 ms；四刀的数不是同一次跑的，噪声几毫秒）。走法一 = 每一下落定（`gestures.do`）：

| | 甲 第十三刀（改） | 甲 第十四刀 | 甲 第十五刀 | 甲 第十六刀 | 乙 第十三刀（改） | 乙 第十四刀 | 乙 第十五刀 | 乙 第十六刀 |
|---|---|---|---|---|---|---|---|---|
| ① 写和发布 | 32.2 | 54.9 | 17.9 | 20.0 | 43.5 | 61.8 | 22.4 | 1.0 |
| ④ 比对的人 | 9.7 | — | — | — | — | — | — | — |
| ⑤ 依赖图 | 0.01 | 0.02 | 20.0 | 0.00 | — | 0.02 | 18.1 | 0.00 |
| ⑥ 部件图 | 2.1 | 0.27 | 0.72 | 0.09 | — | 0.02 | 0.03 | 0.01 |
| ② 显示算要重拿哪几份 | 2.1 | 2.0 | 2.4 | 2.6 | — | 0.04 | 0.04 | 0.02 |
| ③ 假引擎拉 | 4.5 | 4.8 | 5.3 | 4.5 | 12.4 | 13.4 | 11.5 | 11.2 |
| 一帧合计 | 50.6 | 61.9 | 46.2 | 27.2 | 56.0 | 75.3 | 52.0 | 12.2 |

走法二 = 真的预演（一个手势开着，每帧 `preview` + `flush`，60 帧之后 `commit` 一次）：

| | 甲每帧 第十四刀 | 甲每帧 第十五刀 | 甲每帧 第十六刀 | 甲 commit 第十五刀 | 甲 commit 第十六刀 | 乙每帧 第十四刀 | 乙每帧 第十五刀 | 乙每帧 第十六刀 | 乙 commit 第十五刀 | 乙 commit 第十六刀 |
|---|---|---|---|---|---|---|---|---|---|---|
| ① 写和发布 | 34.3 | 17.5 | 17.6 | 2.4 | 1.74 | 31.9 | 16.4 | 7.05（中位 0.24） | 0.21 | 0.18 |
| ⑤ 依赖图 | 0.01 | 17.3 | 0.00 | 0.02 | 0.00 | 0.01 | 14.6 | 0.00 | 0.02 | 0.00 |
| ⑥ 部件图 | 0.74 | 0.15 | 0.08 | 0.01 | 0.01 | 0.02 | 0.03 | 0.02 | 0.01 | 0.01 |
| ② 显示 | 2.7 | 3.0 | 2.8 | 0.01 | 0.01 | 0.03 | 0.03 | 0.02 | 0.01 | 0.01 |
| ③ 假引擎拉 | 5.1 | 4.6 | 4.5 | 0.01 | 0.00 | 10.0 | 8.2 | 14.2 | 0.01 | 0.00 |
| 一帧合计 | 42.9 | 42.5 | 24.9 | 2.4 | 1.76 | 41.9 | 39.1 | 21.3（中位 12.6） | 0.25 | 0.20 |

- 乙的真预演里有一帧 ① 408 ms（平均因此 7.05、中位 0.24），③ 也有一帧 104 ms。再跑一次照样有（① 最慢 389 ms，平均 6.74、中位 0.25）。前面的甲只跑 8 帧时（`--trace-gc`，平时是 60 帧），乙的真预演 ① 最慢 0.41 ms、平均 0.25，那一帧没有了：它跟着前面甲留下的堆走，不是乙这条路自己的开销。那次跑出来的大回收（Mark-Compact）每次 60–85 ms，没对上是哪几次凑成的 400 ms，没再往下查。
- ⑤ 拖动时是 0：没人问依赖图，它不动（定义的「谁读什么」表：依赖图「没人问就不动」）。第十五刀 ⑤ 的 15–20 ms 是替两张图付的那一遍数据的差，这一刀整个拿掉了。
- ⑥ 部件图发布时补账，只补账上那几项：甲（挪五千项）0.09，乙（挪一项）0.01。
- 规矩落定时问部件图，算在 ①；乙 ① 从 22.4 掉到 1.0 = 命令不再现编主人的那张表（按身份表取那一项）＋规矩不读清单。
- 甲 ① 还有 20 ms：甲每帧写五千项，底层写和记账随写了几项涨，和定义的表对得上（「底层写：被写的那一格，一遍」，乘五千）。
- ② ③ 这一刀不动，和定义一样（显示照旧整张重拿那种形状的位置表）。
- 对着「谁读什么」那张表：七行都对得上。命令找部件 = 身份表按身份取（测试第 5 条：十万部件挪一个，身份表一次没重编）；底层写一格、记账不读数据；依赖图不读；部件图读账上那几项；规矩问部件图；显示照旧。

**内存**（同一个脚本，乙十万个部件，gc 两次后量）：依赖图 2.3 MB（24 字节 / 部件，第十五刀量的 2.2–2.3），部件图 3.5 MB（37 字节 / 部件）。底层身份表常在的那一份没单独量（它在工件里，什么都不接时就有）。

**十万个部件加、删一个**（统筹第十五刀要的那一组再量；临时脚本在作业的临时目录，没进库；40 帧平均，前 5 帧热身不算；同样的跑了三次，写范围）。第十六刀起两张图问到才补：部件图在发布时补（发布的听的人之间计时）；依赖图没人问不动，这里每一下之后问它一次 `userCount`，那一栏 = 这一问花的时间。

| | 第十五刀 精确加减：合计 / 依赖图 / 部件图 | 第十五刀 一律整行重数：合计 / 依赖图 / 部件图 | 第十六刀：合计 / 问一次依赖图 / 部件图发布时补 |
|---|---|---|---|
| (a) 每一下落定 · 加一个 | 99.1 / 18.0 / 0.04 | 104.9 / 15.7 / 12.2 | 16.7–17.4 / 15.3–16.0 / 0.01 |
| (a) 每一下落定 · 删一个 | 102.7 / 19.1 / 0.04 | 104.5 / 15.8 / 11.8 | 17.7–18.6 / 15.2–16.0 / 0.01 |
| (b) 真的预演每帧 · 加一个 | 85.5 / 41.6 / 0.07 | 82.4 / 20.1 / 15.0 | 22.9–23.7 / 20.3–21.2 / 0.10–0.13 |
| (b) 真的预演每帧 · 删一个 | 118.1 / 52.7 / 0.06 | 75.7 / 15.2 / 15.3 | 18.1–18.4 / 15.0–15.4 / 0.11–0.12 |

- 第十六刀那一列的「依赖图」不是每一下都要付的：没人问就是 0。问的时候 15–21 ms = 那一样东西（十万个部件住的那一份）整行重数一遍，是定义写的样子（依赖图的一行 = 一样东西，可能改了引用就整行重数）。【更正，统筹 16:0x 指出，量过】原来这里写「拖动只写 transform，有人问也不重数」，错了：`part.setOverride` 写进去的是 `{ position }` 这个字典，账上那一笔是 `plain: false`，`mayChangeRefs` 判成可能改了引用。十万部件挪一个之后问依赖图一次 = 平均 14.9 ms（整行重数），紧接着账空再问 = 0.01 ms（20 帧，临时脚本，没进库）。拖动时没人问就还是 0。
- (a) 部件图那一栏 0.01：规矩在落定前已经问过部件图，补账在那时做了（算在合计里），发布时账是空的。合计减掉依赖图那一问 ≈ 1.4–2.7 ms = 写 + 规矩 + 部件图补一项。
- 第十五刀合计里剩下的大头（每帧 60–80 ms，在 ①：现编主人的那张表）这一刀没有了。

**和这一页不一样的地方**

- 第 2 段到第 3 段之间，`usesAt` 临时问的是部件图的 `now()`（部件图那时还没换）；第 3 段换完就直接问图，已经没有了。
- 部件的花名册（`roster`）收窄：插、删、换一项不再把整张清单查一遍重号；重号只在说不出哪几项、整张换的时候查。
- 命令不再因为「同一个主人里别的一项认不出」就拒（以前现编整张表，碰到认不出的一项就拒）；身份重复照样拒，消息走出错那条路上现查的 `whyNot`（这是我加的，定义没写怎么报重复）。
- 测试第 5 条（十万部件挪一个）用 `jsonIdentityBuilds()` 看身份表没重编，外加「远处一项认不出照样成」证明命令没过整张清单；定义写的是「不过清单」，没写怎么证明。
- 「原地改引用之后两张图 = 笨办法」那条从 `dep-ref-changes.test.ts` 搬进 `dep-refs-live.test.ts`（它只用两张图，不用引用的差），那个文件整个删了。
- 测试的工具文件 `test/undo-json-kit.ts` 去掉算差模式（`opts.diff`、对拍差的那一段）。
- `undo-json-plain.test.ts` 跨 flush 那条：以前看 `changes("unpublished")` 的 plain，改成开一个游标、写、flush、再写一次结构的，看游标交出来的 plain 是 `[false]`。
- `refs.ts` 留下 `mayChangeRefs`（第 2 段依赖图用它判「这一行要不要重数」）：任何不是 plain 的、或 plain 但地址最后一段是 `ref` 的，都算可能改了引用。定义没说这个判断放哪，放在说「什么算引用」的那一处。
- OldView 留着：落定时 `_named` / `same` 用它把没变的名字倒回去（定义第 4 段只说删算差，没说 OldView）；只给算差用的几个问法删了。

**删掉 / 改掉的测试**（一条一行）

- 第 3 段 `dependency.test.ts`「inventory 交依赖图的读法没抛」→ 删（只有一刻，没有读法可交）。
- 第 3 段 `dep-part-graph.test.ts`「两个时刻各自对」「交依赖图的读法」「时刻写错」→ 删。
- 第 3 段 依赖图坏了那条 → 改成假的源让 `doc()` 抛（以前是看 settled 照旧）。
- 第 3 段「假的源只让依赖图少一次」→ 改写（不再有发布时的那一次）。
- 第 3 段 部件图原型那条 → 改（原型上不再有 settled / now）。
- 第 3 段「settled 还是这一步开始前的样子」→ 删。
- 第 3 段 部件图坏了「多减」→ 换成「补账抛了 = 从头重算」。
- 第 3 段「手写…门口」里 `before` 那个断言翻过来（只有这一刻）。
- 第 3 段「override 认不出」去掉「settled 照旧」那一行。
- 第 3 段 `usesAt`「交部件图的读法」→ 换成假的长得像的图（看它拒）。
- 第 3 段 `part-commands` 规矩那条 `k.ix` 改成问这一刻。
- 第 3 段 一步当中的随机走加上边的核对。
- 第 4 段 `test/asset-json-diff.test.ts` 整个删：「发布的、一步开着时 unpublished() 的 jsonDiff…」「jsonDiff 只在拿到清单的那一下能叫」「工件 jsonDiff = 底层 diff」。
- 第 4 段 `test/undo-json-diff.test.ts` 整个删：「带身份的清单那一套…对得上」「setIn 也对得上」「先改里面再整个换掉」「写了又写回原值」「换成一样的一份」「只在拿到清单的那一下能叫」「unpublished 不清账」（JSON、稠密数组、字节三条）「before 只在 visit 那一下里能读」。
- 第 4 段 `test/dep-ref-changes.test.ts` 整个删：「引用的差对笨办法（随机走）」「原地改 = recount；整个换掉照常交加减」；第三条搬走（见上）。
- 第 4 段 `test/undo-json-plain.test.ts`「diff 不报 plain」两条 → 删；跨 flush 那条改问游标（见上）。
- 新的：`test/undo-json-identity-cursor.test.ts`（第 1、2 条）、`test/derived.test.ts`、`test/derived-guard.test.ts`（第 7 条），部件图第 3–5 条加在原有文件里。

**以后要收拾的（这一刀没做，只记）**

- `test/par.mjs` 跑全套时警告 `exact-math.test.ts` 读文件、花 2.1 秒、没进 `EXPENSIVE_FILE_READERS`（不是这一刀的，这一刀每次全套都冒）。
- 还有几个 describe 的标题提着 now / settled（说的是「以前有」），可以改成只说现在。
- `ref-walk-kit.ts` 和几个测试里假的依赖图源、假的部件图源各写了一份，长得差不多，可以合成一个。
- OldView 现在只给落定时倒回没变的名字用，可以削成只剩那一个问法。
- 底层还在算每一笔写是不是 plain，lib 里只有 `mayChangeRefs` 用它；值不值得留着，等看。
- 依赖图问一次 = 那一样东西整行重数（十万部件那份 15–21 ms）：定义写的就是这样；以后大的东西改引用很勤时，这是第一个会涨的地方。

### 第十七刀「收拾」（10:40:44 开工，10:58 做完三段，11:00 量完，11:03 写完这一节；没到 50 分钟那个点；Claude Opus 5.5，Catsup小弟）

| 段 | 提交 | 时间 | 全套 |
|---|---|---|---|
| 1. `lib/derived` 的被动名单 `DerivedList`（登记、照名字列、各自坏没坏过现问表；没有「全部重建」「驱动刷新」）；工件带 `derived`；两张图建的时候自己登记（`DependencyGraph` / `PartGraph`）；`JsonStore.load` 往每本开着的账记一笔「整个加」（`at = []`、`children = null`），不记进发布的那本 | 40cab81f | 10:46 | 3900 过、0 红、10 待办 |
| 2. 拿掉「纯数值」：`JsonTouched.plain`、`isPlainVal`、`mayChangeRefs`、`endsInRef` 删；依赖图问到时，账上有的每一样东西都重数那一行 | 996c158f | 10:49 | 3896 过、0 红 |
| 3. OldView 削到一个问法；两份假源并成一个；标题和注释里的 now / settled / 比对的人 / 引用的差 / 数据的差改成现在的样子，lib、src 文件开头的历史收成一两行；量的脚本去掉恒为 0 的那一栏；`exact-math.test.ts` 进 `EXPENSIVE_FILE_READERS`；守卫 | 7a62d4e5 | 10:58 | 3897 过、0 红、10 待办 |
| 4. 量 + 这一节 + `test/par.mjs` 一行注释改正（见下） | 本节的提交 | 11:03 | 只动了文档和一行注释；`exact-math` 单跑 10 过 |

守卫和弄坏：第 1 段弄坏两处（拿掉 load 记账那一行、拿掉部件图的登记），`derived-list` 各红，已还原。第 3 段的新守卫第一次跑就抓到一处真漏网：`lib/dependency/refs.ts` 里我自己写的历史注释提了 `mayChangeRefs` 这个名字，红，改掉注释后绿；第十五刀的守卫（工件不提「引用」）也抓到我改写工件文件开头时写进去的「引用」二字，改成「哪里指着哪一样」。全套那条 exact-math 的提醒不再出现。

**量**（同一台机器、同一段时间，第十六刀那一版 40659d64 解到临时目录和这一版并排跑；`node --expose-gc scripts/scene-drag-measure.mts 60 60`，规矩装着、开发检查关着，60 帧平均，前 5 帧热身不算；墙上时间 ms）。一帧合计：

| | 第十六刀记的 | 第十六刀那一版今天两遍 | 第十七刀三遍 |
|---|---|---|---|
| 甲 走法一（每一下落定） | 27.17 | 27.18 / 28.21 | 28.93 / 28.46 / 28.41 |
| 乙 走法一 | 12.21 | 13.36 / 12.36 | 12.47 / 13.04 / 12.23 |
| 甲 走法二（真的预演，每帧） | 24.92 | 25.58 / 25.77 | 25.13 / 26.36 / 26.37 |
| 乙 走法二（每帧） | 21.29 | 22.32 / 21.47 | 18.51 / 22.76 / 22.18 |
| 甲 走法二最后 commit 一次 | 1.76 | — | 1.84 |
| 乙 走法二最后 commit 一次 | 0.20 | — | 0.21 |

拆开（第十七刀第二遍，走法一）：甲 ① 20.71、⑤ 0.00、⑥ 0.10、② 2.93、③ 4.72；乙 ① 1.04、③ 11.97。内存（乙十万部件，gc 两次后 heapUsed 差）：依赖图 2.3 MB、部件图 3.5 MB，和第十六刀一样。乙走法二最慢一帧照旧 400 ms 上下（第十六刀已记，和 gc 有关）。

为什么没变：这两条走法上，依赖图的读法（`uses` / `usedBy` / `closure` / `userCount`）一次都没被叫——包了 `DependencyGraph` 原型上的方法数过，甲乙各 20 帧都是 0 次（数法在临时脚本里，不进库）。所以「账上有就重数」在这两条路上根本不跑；拿掉记号以后 `put` 里还少算一步；load 记账只在装的时候发生。甲两版之间差 0.2–1.7 ms，第十六刀那一版自己两遍就差 1.0 ms，看不出是变化。

十万部件住在一样东西里、往里加一个 / 删一个（第十六刀那份临时脚本，不进库；40 帧平均，每一下之后问一次 `userCount`），两版同一段时间各跑两遍，一帧合计（括号里是依赖图那一问）：

| | 第十六刀那一版 | 第十七刀 |
|---|---|---|
| (a) 每一下落定 · 加 | 17.08（16.12）/ 17.99（16.62） | 18.14（16.78）/ 17.58（16.23） |
| (a) 每一下落定 · 删 | 18.32（15.63）/ 18.81（16.23） | 19.54（16.84）/ 18.51（16.02） |
| (b) 真的预演每帧 · 加 | 23.19（20.43）/ 23.80（21.16） | 24.50（21.73）/ 23.47（20.90） |
| (b) 真的预演每帧 · 删 | 19.55（16.34）/ 19.35（15.96） | 19.02（16.03）/ 18.32（15.20） |

加删一项写进去的东西本来就带引用，第十六刀时也不算「纯数值」、也是整行重数，所以这里本来就不该变；量出来两版的范围叠在一起。

**和这一页不一样的地方**

- 守卫 `test/workpiece-view-imports-guard.test.ts` 原来只准工件 import `lib/undo/index.ts`；第 1 节要工件带一份名单，所以放进了 `lib/derived/index.ts`。给人看的那份登记 `ai-docs/20261121-translation-registry.md` 要补一行（统筹的地方，我没动）。
- 第 2 节「两张图 load 之后不用再叫 `rebuild()`」：代码和测试里都没有 load 之后专门叫 `rebuild()` 的地方，没有可删的；改成加一条测试，证明图建好之后再 load、一问就对。`asset-scene-source` 里那条叫 `rebuild()` 的测试测的是坏了重来，留着，只改了标题。
- load 进来的东西，部件图在下一次发布的时候把它们带来的边一起交出去（测了）。load 本身不发布，所以听 `onSettled` 的人要等下一次发布才知道。
- 名单的名字重了就抛，所以一个工件上每种图只能接一张。现有代码和测试里没有接两张的地方（全套绿）。
- 第 4 节 OldView：本来对外就只剩一个问法（`same`），这一刀只拿掉了里面的 `has` 和 `_named` 的默认参数。
- 「几份差不多的假源」：只有 `test/dep-part-graph.test.ts` 里有两份（依赖图一份、部件图一份），并成了 `fakeSource`；`ref-walk-kit.ts` 用的是真工件，没有假源。
- 测试工具 `ref-walk-kit.ts` 的口 `settled` 改叫 `published`（只在测试里）。部件图公开的 `onSettled` 没改名：那是接口，改名不归这一刀。
- `needDepSource` / `needPartSource` 没合：两个在不同的库里，`lib/expansion` 对 `lib/dependency` 只许 `import type`。
- 守卫「`JsonTouched` 上没有 `plain`」没有按字面扫 `plain` 这个词：lib、src 里「plain object」的说法有 86 处。改成运行时查（一步写完，从游标取出的每一条，键正好是 `at`、`children`，带对照），再扫三个删掉的名字（`mayChangeRefs`、`endsInRef`、`isPlainVal`）。
- 量的脚本去掉了第十四刀起恒为 0 的「④ 比对的人」那一栏和内存那行里恒为 0 的一项，「旧记录」改叫「内存」；别的栏和第十六刀的口径一样。
- 更正：第 3 段在 `test/par.mjs` 给 exact-math 那一行注的是「2.7 s」，这个数没有出处；全套里那条提醒报的是 2.2 秒（第十六刀记的是 2.1 秒）。第 4 段改成「2.1–2.2 s」。

**删掉 / 改了的测试**

- `test/undo-json-plain.test.ts` 整个删（4 条：数换数算纯数值、加删键不算、先数后结构的不算、跨 flush 带着记号）：记号没了。
- `test/undo-json-identity-cursor.test.ts` 两处「load 不记」改成「load 记一笔整个加」。
- `test/asset-changes.test.ts`、`test/undo-json-ports.test.ts`、`test/dep-part-graph.test.ts` 期望里的 `plain` 拿掉，断言的意思没变。
- `test/dep-part-graph.test.ts` 两份假源并成一个，17 条照旧过。
- `test/workpiece-view-imports-guard.test.ts` 放进 `lib/derived/index.ts`，标题跟着改。
- 只改标题和注释、不改断言的：`asset-scene-source`（「两张图 `rebuild()` 之前的号 = 说不清；之后的照常」）、`dependency`（「diff.ts 不在了（第十四刀退役）」）、`dep-part-graph`、`place-index`、`part-commands`、`asset-workpiece-walk`、`expansion`、`asset-workpiece-kit.ts`、`ref-walk-kit.ts`。
- 新的：`test/derived-list.test.ts`（3 条：名单本身；接上两张图正好两张、再接一张同名的抛；图建好之后再 load）；`test/derived-guard.test.ts` 加一条（账上一条的键）和三个名字。

**以后要收拾的（这一刀没做，只记）**

- `ai-docs/20261121-translation-registry.md` 补一行：工件可以 import `lib/derived`。
- 一个工件上每种图只能接一张。哪天真要接两张（比如两套规矩各接一张部件图），名单上的名字得带上能区分的东西。
- 部件图公开的 `onSettled` 名字里还带着 settled。
- 只收了这一刀碰到的那些文件的开头历史；别的测试文件开头还是好几行。
- `ref-walk-kit.ts` 里先建工件、后接图的那个工具和 `wired()` 看着有一截重叠，没细比。
- 拿掉记号以后，凡是写过的东西，问到时都整行重数。这一刀量的两条路上看不出差别（见上）；以后要是出现「只改数、改得很勤、又很勤地问依赖图」的路，这里会是第一个涨的地方。

### 第十八刀「命令的登记」（11:23:46 开工，11:44 做完三段，11:53 做完第 4 段，11:55 写完这一节；没到 50 分钟那个点；of → asset 那一段没开；Claude Opus 5.5，Catsup小弟）

| 段 | 提交 | 时间 | 全套 |
|---|---|---|---|
| 1. `lib/command-registry`：`CommandRegistry`（带着底层的 `CommandTable`；`define` / `list` / `get`）、九种样子（第九种 `record` 和 `map` 的 `allowEmpty` 是统筹看了我的问题之后补的）；工件给 `isGuid` 开了出口；测试第 1、2 条 | 37520a8e | 11:31 | 3913 过、0 红、10 待办 |
| 2. 两家命令经登记册登记；手写的 `argsOf` / `guidArg` / `partIdArg` / `idList` / `isObj` / `GUID_RE` 删掉；`lib/catsup-file/door.ts` 的 `GUID_RE` 换成工件的 `isGuid`；守卫和测试第 3、5、6 条 | 62a6d9a1 | 11:36 | 3915 过、0 红、10 待办 |
| 3. 照着放一遍（`test/command-replay.test.ts`）；`scripts/gen-commands.mts` 生成 `api/commands.md`，清单过期 = 测试红；user 定的改名、删掉一条（见下） | 480e4e4f | 11:44 | 3915 过、0 红、10 待办 |
| 4. 统筹 11:50 那条总的：`part.setOverride`、`part.move` 各拆成两条，一共十一条；清单重新生成；`setAsset` 那行注释改成 user 1.563 定的 | 46c324ff | 11:53 | 3921 过、0 红、10 待办 |
| 5. 统筹 11:52 那条：部件里的 `of` 改叫 `asset` | 没做 | — | — |
| 这一节 | 1cfbc571 | 11:55 | 只改文档；全套沿用第 4 段那一遍 |

**第 5 段为什么没开**：统筹的话是「这一段估着做不完：不要开这一段」。第 4 段 11:53:47 提交后估了一下：
- 要改的源码：`lib` 里 5 个文件（`lib/expansion` 的 parts-read、part-commands、part-graph、index，`lib/dependency/commands.ts`；`lib/command-registry` 里的 `of` 是样子的字段，不算）。
- 要改的测试：样本、调用里写着 `of` 的 32 个文件。
- 还要升文件库的格式号：文件库在哪里记这个号我没找到（`lib/catsup-file` 里没有叫 version 的东西），得先查。

这些要在 12:23 前做完，还要再跑一遍全套、写完这一节，做不完。所以照统筹的话没开，一行也没改。

**十一条命令现在的名字**：`asset.remapUsers`、`asset.remove`、`asset.shallowCopy`、`part.add`、`part.makeUnique`、`part.remove`、`part.reorder`、`part.revertProperty`、`part.setAsset`、`part.setOwner`、`part.setProperty`。清单 `api/commands.md` 是生成的，给 user 过目。

弄坏过：
- 把 `api/commands.md` 里改掉一个词，过期那条测试红，还原后绿。
- 测试第 6 条的守卫（只有登记册叫底层的 `define`）第 2 段弄坏过一处，红了，已还原。

**和这一页不一样的地方**

- 改名、拆开、删掉（行为的总和没变；说明跟着改）：
  - `part.setOf` 先改成 `part.repoint`（user 1.559，原名不好懂），再改成 `part.setAsset`（user 1.563「叫setasset吧，有宾语，好懂」）。
  - `asset.duplicate` → `asset.shallowCopy`（user 1.561）。说明写明它是浅的：
    - 只抄列出来的几样；
    - 这几样里一个用着另一个的，改成用它的抄本；
    - 没列出来的照旧用原来那一份（共用）；
    - 要深抄，就把它用到的全部也列进来（依赖图的 closure）。
    - 没加 deep 开关。
  - 抄不抄表和 blob（统筹让我核的）：
    - 抄 JSON 属性、全部的表（死行抄过去照旧是死行）、表的说明；**blob 不抄**。
    - 我在工件上实跑过：源有 blob，抄出来的没有。
    - 工件的 `copy`（`lib/asset-workpiece/index.ts:378`）本来就只抄这三样，命令没有另外补。已写进说明。
  - `asset.removeOrphans` 删掉（user 1.560：它和 `asset.remove` 是同一样东西两份）。
    - 清孤儿 = 界面用 `orphans()` 列出来，开一个自己起名字的手势（`begin({ label })`），里面跑 `asset.remove`。
    - `orphans()` 没动。
  - `asset.repoint` → `asset.remapUsers`（user 1.562）。
  - `part.setOverride` 拆成两条（user 1.567「我想的就是setproperty，然后加一个revert更舒服」）：
    - `part.setProperty { owner, parts, name, values }`：**`null` 现在是普通的值**，存成 null。以前给 null = 拿掉。
    - `part.revertProperty { owner, parts, name }`：拿掉这一格；本来就没有这一格的照原来的做法跳过，不报错、不写。
  - `part.move` 拆成两条（user 1.569「setOwner和reorder同意」）：
    - `part.setOwner { owner, part, to }`：放到新主人的最后。`to` 等于 `owner` 就抛：「to is the current owner (to change the order, use part.reorder)」。
    - `part.reorder { owner, part, before? }`：给了 `before` 插到它前面，不给就放最后。`before` 是它自己就抛。
    - 原来「挪到别的主人并指定位置」= 调的人在一个手势里先后跑这两条（测试里就是这么做的，一步撤销）。
  - 中间我照统筹 11:45 那条把 `part.move` 改名成过 `part.setOwner`（一条），11:46 那条一到就整个撤回了，没提交过。
- 说明照词典写：
  - asset = 被用的，user = 用着它的，主人 = owner。
  - 说明里不出现 repoint、parent、move；override 不当动词用。
  - `part.add` 参数里那个键还叫 `override`：它是文件里的键，改不改见「以后要收拾的」。
- 守卫的名单（新的线加 `lib/command-registry`，十五个文件夹）第 1 段就加了，没等第 3 段：第 1 段一建这个文件夹，`workpiece-view-imports-guard` 就红了。
- `part.add` 的 `part` = `record { guid: string, of: guid, override?: map(string → json，可以空) }`。`before`、部件的身份照原来的要求只是非空字符串（`string`），没借这一刀收紧。
- 有一处比原来严一点：`override` 的键是 `map` 的 `"string"`，空字符串当键现在会被拒，原来不拒。全套没有测试碰到它。
- 查的先后变了：样子先查（登记册），在不在后查（各家的 run）。所以参数里既有样子错、又有东西不在的，报的是样子那一句。两种情况都什么都没写。
- 「什么算 GUID 的样子」：新的线里只剩工件的 `isGuid` 一处（登记册、`door.ts` 都用它）。`src/identity/guid.ts`、`src/format/legacy/guid.ts` 没动（老程序和冻住的旧读法；统筹把「全仓只留一处」收窄成了「新的线里只留一处」）。
- 测试第 6 条的守卫怎么认「叫底层的 define」：
  - `X.define(` 后面第一个参数不是 `{`，就算叫底层的表（登记册的 `define` 收的是 `{ name, … }`）；`customElements.define` 不算。
  - 上一代 `lib/workpiece/`、`lib/undo-tables/`、`lib/commands/` 和 `src/vendor/` 不扫。只扫 `lib`、`src`，测试的夹具不在里面。
- 照着放一遍：
  - 十一条命令都用到，十二下调用（`asset.remove` 两下，其中一下就是清孤儿那个自己起名字的手势）。
  - 中间撤销、重做两回（`setProperty` 之后、`remapUsers` 之后）。
  - 调用从 `history.entries()` 每一条的 `gestureMeta(e).calls` 取，在同样起点的另一份上用 `gestures.do` 照跑，两份 `freeze({ full: true }).files()` 逐字节一样。
  - 对照：和起点不一样；少放最后一下就不一样。
  - 没加新的口。
- 过期测试直接 import 脚本 `scripts/gen-commands.mts` 的 `commandsPage()` 来比。脚本里用 node 的那两样（写文件、认「是不是被直接跑」）改成动态 import，因为仓里的 tsconfig 没有 node 的类型。
- 清单页首写一次九种样子各是什么意思，每个参数只写样子的名字。原来每行都写「（非空）」，套在 list 里会成「（非空）（非空，不许重）」，读着乱。

**删掉 / 改了的测试**

- `test/part-commands.test.ts`：
  - 五处报错的期望改了（第 2 段）：
    - `part.move` 的 part 给 7：「is not a part guid」→「part 7 is not a non-empty string」。
    - `setOverride` 的 name 给 ""：「name is」→「name "" is not a non-empty string」。
    - `setOverride` 的 name 给 3：「name is」→「name 3 is not a non-empty string」。
    - `setOverride` 的 values 给 1：「as long as parts」→「values is a non-empty list」。
    - `duplicate` 的 pairs 给 `[[g2]]`：「is [old, new]」→「pairs[0] is a list of 2」。
  - 第 4 段：每条命令一格的表从七格变九格。
    - `part.move` 那一格换成 `part.setOwner`：放到最后；坏参数加了「to 就是原来的主人」「带 before = unknown arg」。
    - 加一格 `part.reorder`。
    - `part.setOverride` 那一格换成 `part.setProperty`：P2 那一格原来给 null 是拿掉，现在存成 null。
    - 加一格 `part.revertProperty`。
  - 第 4 段：「move 到没有 parts 的东西、move 只换先后」改成在一个手势里先 `setOwner` 再 `reorder`，查一步撤销两条、重做；只换先后改用 `reorder`。
  - 第 4 段：「setOverride：拿掉本来就没有的格 = 不写」改用 `revertProperty`，加一句「null 存进去，不是拿掉」。
  - 第 4 段：十万部件那条，换先后用 `reorder`、挪去别处用 `setOwner`，断言没改。
- 四处随机走（`dependency`、`asset-scene-source`、`place-index`、夹具 `ref-walk-kit`），第 4 段：
  - `move` 一格拆成 `setOwner`、`reorder` 两格；`setOverride` 一格拆成 `setProperty`、`revertProperty` 两格。
  - `setProperty` 不再发 null，拿掉改走 `revertProperty`。
  - `setOwner` 有 15% 发 `to = owner`，应该抛。
  - 覆盖清单跟着改，全绿。
- 第 4 段，直接写的调用：
  - `asset-scene-source` 一处「同一个主人、没给 before 的 move」改成 `reorder`。
  - 别的直接写的 `setOverride`（值都不是 null）改成 `setProperty`，断言没改：`asset-scene-source`、`dep-part-graph` 四处、`place-index` 一处，还有脚本 `scripts/scene-drag-measure.mts`。
- `test/dependency.test.ts`：
  - 出口守卫加 `lib/command-registry/index.ts`（只许类型），带两条对照（第 2 段）。
  - 「asset.removeOrphans：删哪几样照参数」改成「清孤儿 = 先问 orphans()，自己起名字的手势里跑 asset.remove」（第 3 段）：查撤销栏里是手势的名字、历史里记的是 `asset.remove`，撤销、重做，对五个读法。
  - 「参数不对」那一组去掉 `removeOrphans` 那七句；体检去掉两条（`removeOrphans`、`removeOrphans 有不在的`）。
  - 随机走里那一格改叫 `orphans`，照 `orphans()` 的结果发 `asset.remove`；覆盖清单去掉 `成:asset.removeOrphans`。
- `test/ref-walk-kit.ts`：随机走的命令名单去掉 `removeOrphans`。
- `test/expansion.test.ts` 守卫许 `lib/expansion` 只拿登记册的类型（第 2 段）。
- 夹具 `test/asset-workpiece-kit.ts`：`commands(t)` 收一张表，`Kit` 带 `reg`。用它的测试改成经 `k.reg` 登记，断言没改：`asset-scene-source`、`place-index` 两处、`part-commands`、`dep-part-graph` 两处、`ref-walk-kit`、`dependency` 的 `world()`。脚本 `scripts/scene-drag-measure.mts` 也一样。
- 第 3 段的改名（`setOf`、`duplicate`、`repoint`）在九个测试文件里跟着替换，断言没改。
- 新加的：
  - `test/command-registry.test.ts`（17 条：define 拒什么、九种样子各一组对的错的、整份参数、可省、查不过什么都不写、十一条名字等于底层表、守卫带对照）。
  - `test/command-replay.test.ts`（2 条）。
  - `workpiece-view-imports-guard` 加一条：登记册只 import `lib/undo/index.ts`、`lib/asset-workpiece/index.ts`。

**以后要收拾的（这一刀没做，只记）**

- **`of` → `asset`（user 1.568 批了）没做**，规模见上面「第 5 段为什么没开」。建议另起一刀，先查文件库在哪里记格式号。
- `part.add` 参数里、存着的部件里那个键还叫 `override`（文件里的字），说明里已经不当动词用。要不要跟 `of` 一起改名，等 user。
- 代码里的函数名还带着 repoint：`lib/dependency/refs.ts` 的 `repoint`、`rewriteRefs`、写口 `AssetWriter.repoint`；`test/dependency.test.ts` 里的 `RP` 和「repoint …」那些中文标签也还在。统筹说这一刀不改。
- `asset.shallowCopy` 不抄 blob：欠账页那句「抄一样东西时不带它那块字节」照旧成立。要不要带、带的话浅抄时 blob 算不算「列出来的」，没定。
- 夹具 `test/asset-workpiece-kit.ts` 里的例子命令（`setProp`、`add`、`remove` 这些）还是直接登记在底层那张表上，不经登记册。守卫只扫 `lib`、`src`，管不到它们。
- 守卫是按字面认的：经别名、算出来的名字去叫底层的 `define`，认不出来。
- `scripts/gen-commands.mts` 手写着登记哪两家（部件、引用）。以后加一家要在那里加一行；不加的话清单和测试一起漏掉它，没有守卫会红。
- 「改东西只能经登记过的命令」的全仓守卫、直接写的手势怎么登记、i18n：照这一页，这一刀都不做。
- 好几个只是跟着改名的测试文件头上没加 edited 那一行。
- `ai-docs/20261121-translation-registry.md` 要补一行：`lib/command-registry` 进新的线，它只 import `lib/undo` 和工件的 `isGuid`（统筹补）。


## 第二十一刀：document——唯一的装配口；手势的口换成定了的名字；命令改名

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-25。user 1.605：「要不先不磨蹭先开工吧」。设计 = `ai-docs/20261124-document-and-yuanying-design.md` 第二节、`ai-docs/20261124-yuanying-api-contract.md`「怎么叫」。**上限 60 分钟**，做完停下来报，不接下一刀。施工记录写在你的 `ai-docs/20261124-big-knife-worklog.md`。
> 这一刀里的名字都是 user 定的（总账 1.600、1.603、1.604、1.605），不许改、不许加别名。碰到这一页没写的事，或者两句话顶着：停下来问统筹。

**用语（user 定的，照这个写注释和报错）**：手势里面是一条一条命令。命令只在手势里跑，没有手势外面的命令。历史里的一条，是一个落定了的手势。

### 1. 改名（先做，纯机械，一个提交）

| 现在 | 改成 | 级 |
|---|---|---|
| `asset.setValues` | `asset.setPropertyValues` | 底层 |
| `asset.insertItems` | `asset.insertPropertyItems` | 底层 |
| `asset.removeValues` | `asset.deletePropertyValues` | 底层 |
| `asset.remove` | `asset.delete` | 底层 |
| （没有） | `asset.copy`，参数 `from`、`to`，都是 guid：写的面上的 `copy` 一一对应 | 底层，新登记 |
| `part.remove` | `part.delete` | 上层 |

- user 的话：删一律用 delete（东西没了）。`part.remove` 这一条他没逐字点，是统筹照同一条规矩改的；他不同意再改回。
- 写的面上的方法名（`put`、`insert`、`delete`、`remove`、`copy`）这一刀不动。
- `asset.shallowCopy`、`part.makeUnique` 里面照旧直接叫写的面，不经 `asset.copy`。
- 清单重新生成；测试里的名字跟着改。改完底层六条、上层十条。

### 2. 新的库 `lib/document`

**它是新的线里唯一把「工件、规矩、命令、算出来的表」拼到一起的地方。它自己不存任何东西、不做任何判断，只装配和转手。**

```ts
// lib/document/index.ts
/** 一张登记单：一层或者一个部门交的。三样都可以没有。 */
export interface Registration {
  readonly name: string;
  /** 往登记册里登记命令。 */
  commands?(reg: CommandRegistry<AssetWriter>): void;
  /** 交规矩。tables() 在文档建好之后才叫得到东西：规矩只许把它存着，到 check 里面再叫。 */
  rules?(tables: () => DocumentTables): readonly Rule[];
  /** 建自己的表（建的时候表自己登记进工件的名单），交回要挂到 document 上的读法。 */
  tables?(src: TableSource): Partial<DocumentTables>;
}
/** 表建在什么上面：读的面、开账、听发布、名单。就是现在部件图、依赖图收的那个 src。 */
export interface TableSource { readonly reader: AssetReader; cursor(): AssetCursor; onChanges(fn: (c: AssetChanges) => void): () => void; readonly derived: DerivedList }
/** 自带的三张登记单交出来的读法。 */
export interface DocumentTables { readonly dependency: DependencyGraph; readonly parts: PartGraph }

/** 新的线自带的三张登记单，照这个先后：底层命令、管引用的、部件。 */
export const STANDARD_REGISTRATIONS: readonly Registration[];

export interface DocumentOptions {
  readonly sources: Sources;
  readonly registrations: readonly Registration[];
  readonly quotaBytes?: number; readonly devChecks?: boolean;
  readonly unstamped?: AssetWorkpieceOptions["unstamped"];
  readonly blobs?: FileOptions["blobs"];
}
/** 新建一份空的文档。 */
export function createDocument(opts: DocumentOptions, manifest: { readonly conventions: Json; readonly writtenBy: string }): Document;
/** 进门检查；open 交回文档。blocking、droppable、open(drop) 的意思照文件库的 Door。 */
export function inspectDocument(source: FileSource, opts: DocumentOptions): Promise<DocumentDoor>;
export interface DocumentDoor { readonly blocking: readonly Problem[]; readonly droppable: readonly Problem[]; open(drop?: readonly string[]): Document }
```

**装配的先后**（只在这个库里写一次）：

1. 照登记单的先后叫 `commands`，得到登记册。
2. 照先后叫 `rules`，交给它一个取表的函数；这时表还没有，规矩只许存着这个函数。
3. 经文件库造工件（`create`，或者 `inspect` 再 `open`）：命令表、规矩一起递进去。文件库自己那一条规矩照旧排在前面。
4. 照先后叫 `tables`，交给它工件。
5. 订上「历史作废」（第 4 节）。

进门检查时试的那一份工件用的是同一套规矩；那时规矩只走「从头查」那条路，不问表。

自带的三张登记单写在 `lib/document/standard.ts`：底层命令（`registerAssetCommands`）；管引用的（`registerDependencyCommands`、`new DependencyGraph(src)`）；部件（`registerPartCommands`、`partRules(() => tables().parts)`、`new PartGraph(src)`）。「到时候再给」的那个函数从此只在这一个文件里出现。

### 3. document 的口

```ts
export interface Document {
  // ---- 手势（名字 user 定的）----
  beginGesture(label: string): void;
  appendCommand(name: string, args?: Json): unknown;
  modifyPreviousCommand(name: string, args?: Json): unknown;
  insertMark(): number;
  rollbackToMark(mark: number): void;
  publishFrame(): void;
  commitGesture(): "committed" | "nothing";
  cancelGesture(): void;
  runGesture(commands: readonly Call[], opts?: { readonly label?: string }): unknown[];
  readonly gestureOpen: boolean;
  /** 开着的手势里现在的那张命令清单（没有手势开着 = null）。 */
  readonly gestureCommands: readonly Call[] | null;
  // ---- 历史 ----
  undo(): boolean; redo(): boolean; canUndo(): boolean; canRedo(): boolean;
  // ---- 修改门 ----
  setWriteLock(fn: ((what: string) => string | null) | null): void;
  // ---- 读（这一刀原样交现成的面，不改名）----
  readonly reader: AssetReader;
  readonly dependency: DepReads;
  readonly parts: PartReads;
  readonly file: Omit<CatsupFile, "workpiece">;
  readonly tables: { list(): readonly { readonly name: string; readonly fault: { readonly error: unknown } | null }[] };
  commands(): readonly CommandInfo[];
  // ---- 听 ----
  onChanges(fn: (c: AssetChanges) => void): () => void;
  cursor(): AssetCursor;
  onBroken(fn: (e: Broken) => void): () => void;
  // ---- 这一刀暂时留着的（第二十二刀收回）----
  /** 显示还要部件图的 onSettled。第二十二刀把那一段搬出部件图之后，这个口拿掉。 */
  readonly partGraph: PartGraph;
}
```

**手势的八个口，意思照「一张命令清单」说**【统筹定的；名字是 user 的】：

| 口 | 意思 |
|---|---|
| `beginGesture(label)` | 开一个手势，清单是空的。已经有手势开着 = 抛 |
| `appendCommand` | 在清单末尾加一条并跑它，交回命令的返回值。命令抛了 = 这一条没加上，手势照旧开着，样子没变，原样抛 |
| `modifyPreviousCommand` | 把清单最后一条换成这一条：退掉最后一条，跑新的。新的抛了 = 原来那一条还在，样子没变，原样抛。清单是空的 = 抛 |
| `insertMark()` | 交回现在清单有几条。不写任何东西 |
| `rollbackToMark(m)` | 退到清单只有 m 条时的样子。m 不是 0 到现在的条数之间的整数 = 抛，什么都没动 |
| `publishFrame()` | 发布一帧 |
| `commitGesture()` | 落定。规矩或者修改门不让 = 抛，手势照旧开着。清单是空的、或者真没变 = `"nothing"` |
| `cancelGesture()` | 回到手势开头，历史没动 |

- 没有手势开着就叫后七个 = 抛。
- `runGesture(commands, { label })`：开，照先后 `appendCommand`，落定，交回每条的返回值。任何一条抛了、或者落定被拒 = 取消，什么都没变，原样抛。`commands` 是空的 = 抛。`label` 没给 = 第一条命令的名字。已经有手势开着 = 抛。
- **不变量（测试靠它）**：任何时候，文档的样子 = 手势开头的样子，照先后跑过 `gestureCommands` 里的每一条。
- 做法【统筹】：建在 `lib/undo` 现成的手势上，**不改 `lib/undo`**。加一条 = 现成的「跑一条」再「立一个记号」，所以第 k 个记号 = 跑完第 k 条之后；换最后一条 = 回到倒数第二个记号、跑新的、立记号，跑不成就把原来那一条重跑回来；退到 m = 回到第 m 个记号。立记号被拒 = 这一条没加上，原样抛。`lib/undo` 手势上现成的 `preview`、`do`、`reopen` 原样留着，document 不用它们。
- **`reopenGesture` 这一刀不做。** user 问了要不要，没定。
- 历史：`undo()`、`redo()` 交回做没做；修改门不让 = 抛那个拒绝，原样。有手势开着时叫 = 抛。
- `setWriteLock(fn)`：就是把 `fn` 装到工件的门上；`null` = 拿掉。
- 清单里列第三段「历史（2 条）」：`history.undo`、`history.redo`，各一句说明，写明它们不是编辑命令（不在手势里跑、不进历史、不能预演）。这两行从 `lib/document` 的一个常量来；生成脚本和「清单不过期」的测试跟着改。

### 4. 历史作废的那一声

底层倒不回去、整条历史作废时（核心已经会叫 `onVoided` 的人）：document 照先后做——名单上每张表从头重算（哪张重算也抛了，记下，接着做别的）；规矩从头查一遍；然后叫 `onBroken` 的人，交 `{ who, why, tables: 每张表重算成没成, problems: 从头查出来的 }`。听的人抛了不拖累别的听的人。

### 5. 守卫和户口

- `lib/document` 进新的线（第十七个文件夹）。它可以 import 新的线里别的库的出口；**新的线里别的库不许 import 它**。
- `lib/`（除了 `lib/document`、`lib/catsup-file`）和 `src/` 里，不许出现 `new PartGraph(`、`new DependencyGraph(`、`partRules(` 的调用。测试不算。
- `scripts/` 里那三个量的脚本这一刀不搬，在守卫里点名放过，脚本头上加一行说明「没有经 document 装配，规矩是手递的」。
- 户口页 `ai-docs/20261121-translation-registry.md` 跟着加一行。

### 6. 测试（新文件 `test/document.test.ts`；只用 document 的口；这些是去攻的，写成几条你定）

1. **规矩不是可选的**：用自带的三张登记单建一份；用底层命令写出摆出圈、写出重号，落定都被拒，什么都没变。不给部件那张登记单建一份：部件的命令不在清单里，同样的写落得下来。
2. **手势的不变量**：随机做八个口（含抛的命令、被拒的落定），每一下之后，文档的字节 = 另开一份、从同一个开头照 `gestureCommands` 依次跑出来的字节。
3. `modifyPreviousCommand`：新的抛了，原来那一条还在；清单空 = 抛；换了之后清单的长度不变。
4. `rollbackToMark`：退回去之后再加，和一开始就这样加的字节一样；错的记号 = 抛、什么都没动。
5. **拖动的样子**：开；加一条「挪」；换最后一条 N 次；落定 → 历史多一条，里面只有一条命令，参数是最后一次的。同样的过程改成取消 → 历史没动，原来等着重做的那些还在。
6. `runGesture`：几条一口气，历史里一条、记着这几条；中间一条抛、或者落定被拒 = 什么都没变。
7. 历史和修改门：`undo`、`redo`、`canUndo`、`canRedo`；门说不让时，算改过的命令落不了定、`undo` 被拒，原因带得出来；拿掉门之后照常。
8. **打开文件也走 document**：存出去，`inspectDocument`，`open`：命令、规矩、表都在，表的读法和存之前一样。包里造一处摆出圈：进门检查报得出来。
9. **历史作废**：造一个倒不回去的情况（比如一个里面能改的字节，对调时抛）：`onBroken` 被叫，交来的东西里每张表都重算过。
10. 守卫两条；清单三段（底层 6、上层 10、历史 2）不过期。
11. 现有全套照过。

### 补：小弟第 1 段之后问的四件（统筹 11-25 21:2x 定）

1. **「坏了」时重算哪些表：名单上的全部。** 给 `lib/derived` 的 `DerivedList` 加一个口 `rebuildAll(): readonly { readonly name: string; readonly error: unknown | null }[]`：照名字的先后把名单上每张表 `rebuild()` 一遍；哪张抛了，记下它的错、接着做下一张；交回每张的结果（`error` 是 `null` = 重算成了）。document 在历史作废时叫它。
   - 为什么不是「只重算登记单交回来的那几张」：那样一张表只要建了却没交回来，坏了之后就没人重算它，又是一处靠人记得。名单是唯一知道全部表的地方。
   - 第十七刀说名单「只被问，不叫任何表做事」，那句话管的是平时的同步（名单不当调度的中心）。这个口只在「坏了，全部整张重来」时用，不调度平时的补账。注释照这个改。
   - 这是元婴里面多的一个口，不在 document 对外的面上。统筹定的，已经告诉 user。
2. **`onBroken` 交的东西**：`{ who, why, tables, problems }`；`tables` 就是 `rebuildAll()` 交回来的那一份（`{ name, error }`）；`problems` = 从头查规矩的结果。不用 `fault` 这个词（它在名单上的意思是第一次坏的那个错）。
3. **清单第三段的常量**叫 `HISTORY_ACTIONS`，每行 `{ name, doc }`。
4. 你照现成规矩做的三件，都同意：
   - `modifyPreviousCommand` 把原来那一条重跑回来时也抛了 = 算命令用错了：取消整个手势，再抛。
   - 没有哪张登记单交 `parts` 时，读 `parts`、`partGraph` 抛，错里写清没有登记单交了它；`dependency` 同理。两张登记单交同一样 = 建的时候抛。
   - `file` 交出去的是一个只转手的对象，从它摸不到工件。加一条测试：它转手的成员 = 文件库那个对象对外的成员去掉 `workpiece`，文件库以后加了成员而这里没跟上，这条测试会红。

### 这一刀不做、记着的

- `reopenGesture`；读的口改名；`cursor` 改名（user 说 openCursor 怪，新名字没定）。
- 表的登记带承重和拍照、规矩申报问哪张表、公共的对拍、把显示那一段从部件图里搬出来 = 第二十二刀。
- 账扩到表和字节；attribute 这一层；网格的记法。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. 第 1 节（改名）。
2. 第 2、3 节 + 测试第 1–7 条。
3. 第 4 节 + 测试第 8、9 条。
4. 第 5 节、清单第三段、`npm test`、施工记录。**到 50 分钟还没到这一段：停下手上的，直接做这一段，照实写做到哪。**


## 第二十二刀：算出来的表怎么登记——承重、拍照、公共的对拍；把显示那一段从部件图里搬出来

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-25。user 1.607：「开，做」。设计 = `ai-docs/20261124-document-and-yuanying-design.md` 第四、六节。user 定过的（总账 1.579–1.584）：算出来的表分承重和不承重（承重 = 规矩或者写之前要问它）；合租只许读，房客不往承重的表里加代码；部件图里给显示用的那一段是不良设计，搬出来。**上限 60 分钟**，做完停下来报，不接下一刀。施工记录写在你的 `ai-docs/20261124-big-knife-worklog.md`。
> 碰到这一页没写的事，或者两句话顶着：停下来问统筹。要加这一页没列的口子、要给对外的东西起名字：停下来问。

**这一刀要立住的三句话**

1. 一张表上名单，要交出「从头算」和「拍照」。交了，它就自动被对拍。
2. 规矩只许问承重的表，而且要说明自己问哪几张。
3. 规矩在落定前要问的表（现在就是 `PartGraph`），只在被问到时补账。它不听发布，不替别人攒东西。（11-25 22:0x 统筹改：原来写的是「承重的表」，把 `UnsavedAssets` 也圈进去了，和第 1 节「它照旧听发布」顶着。见下面「补」第 4 件。）

### 1. 名单的合同（`lib/derived`）

```ts
export interface Listed {
  rebuild(): void;
  readonly fault: { readonly error: unknown } | null;
  /** 承不承重：规矩或者写之前要问它 = true。 */
  readonly loadBearing: boolean;
  /** 拍照：这张表现在规范的样子（先把账上的补进去）。普通的 JSON；同样的内容拍出来逐字一样（键、清单都排好）。 */
  snapshot(): Json;
  /** 从真相从头算一份照片。不动这张表；不读别的表；不读这张表自己记着的任何东西。 */
  scratch(): Json;
}
```

- `add(name, table)`：这五样缺一样、类型不对 = 抛。
- `list()` 每行多一格 `loadBearing`。
- 新口 `photos(): readonly { readonly name: string; readonly loadBearing: boolean; readonly snapshot: Json | undefined; readonly scratch: Json | undefined; readonly error: unknown | null }[]`：照名字的先后，每张表拍两张。哪张抛了，`error` 记下、两张照片给 `undefined`，接着拍下一张。名单自己不比。
- 现有三张照这个补上：

| 名单上的名字 | 在哪 | 承重 | 照片里是什么（两张要逐字可比） |
|---|---|---|---|
| `PartGraph` | `lib/expansion` | 是 | 每个摆着东西的主人：它摆着谁、各几次。照主人、照被摆的排好 |
| `DependencyGraph` | `lib/dependency` | 否 | 每样指着别人的东西：它指着谁、各几次。排好 |
| `UnsavedAssets`（新上名单） | `lib/catsup-file` 的 `CatsupFile` | 是 | 和存档点不一样的东西的 GUID，排好 |

- `UnsavedAssets`：`CatsupFile` 建的时候把自己那份「改过的名单」登记进工件的名单。`rebuild` = 把存档点上的和现在在的每样东西都重查一遍；`scratch` = 同样的查法现算一份，不动名单。它照旧听发布来维护，不改喂法。
- 容器里「身份 → 那一项」那张表不上名单（它在容器里面，拍不了照）。在施工记录里记一笔。

### 2. 规矩说明自己问哪几张表

- `lib/asset-workpiece` 的 `Rule` 多一格可省的 `readonly asks?: readonly string[]`：它问名单上的哪几张表。工件自己不看这一格。
- `no-place-loop` 写上 `asks: ["PartGraph"]`。别的规矩现在都不问表，不写。
- document 装配到最后（表都建好之后）查：每条规矩 `asks` 里的每个名字，必须在名单上、而且 `loadBearing` 是 `true`。不在 = 抛；不承重 = 抛。错里写清哪条规矩、哪张表、为什么。

### 3. 公共的对拍

- document 多两个读的口：
  - `checkRules(): readonly RuleProblem[]`：规矩从头查一遍。
  - `tables.photos()`：转手名单的 `photos()`。`tables.list()` 每行跟着多 `loadBearing`。
- `devChecks` 开着时：每次发布之后（落定、取消、撤销、重做、发布一帧），document 把 `photos()` 比一遍；有哪张表两张照片不一样、或者拍的时候抛了 = 抛，错里写清哪张表。这个听的人排在所有登记单的表后面。
- 新的测试底座 `test/document-walk-kit.ts`，以后每一刀都用它：
  - 收一个造文档的函数、几组种子、每组几下；可以再收几种额外的动作。
  - 随机做：手势的八个口和 `runGesture`（命令从底层六条、上层十条里随机挑，参数有对的也有乱写的）、撤销、重做、存一次再确认。
  - **乱写的要有**：指着不在的东西；摆出圈；同一张清单里重号；非数；参数的样子不对；一条写了一半就抛的命令（由测试自己的一张登记单登记）。
  - 每一下之后查三样：`photos()` 里每张表两张照片逐字一样；`checkRules()` 是空的；没有手势开着时，撤到头 = 开头的样子，再重做到底 = 刚才的样子（这一样可以隔几下查一次）。
- **新表一上名单就自动被这套查到**，不用为它另写对拍。

### 4. 把显示那一段从部件图里搬出来

- `PartGraph` 变回纯的：只在被问到时补账。**删掉**它听发布的那一下、攒边的那几样、`onSettled`、从头重算之后叫人的那一下。它建的时候不再要 `onChanges`。
- 新的一张不承重的表 `PlaceChanges`（`lib/expansion`，名单上也叫这个名字）：
  - 自己开一本账；自己记着每个主人上一次摆着谁（每一项 → 摆着谁）。
  - 听发布：把账上的补进去，比出「摆」变了的边（主人、被摆的那一样；一对只出现一次；可以多报，不许漏），叫 `onSettled(c, edges)` 的人。从头重算过 = 交两个 `null`。这些意思和现在部件图上的一模一样。
  - 「一个主人的清单怎么读成每一项摆着谁」只写一份，两张表各拿各的一份数据。不许抄两遍。
- 显示改接：`AssetSceneSource` 收的是部件的读法（`PartReads`）和一个能 `onSettled` 的东西，不再收 `PartGraph` 这个类。
- document：`partGraph` 这个口拿掉；多一个 `placeChanges: { onSettled(fn): () => void }`。部件那张登记单同时建这两张表。
- 守卫：`lib/expansion/part-graph.ts` 里不许出现 `onChanges`、`onSettled`（注释也算）。

### 5. 测试（这些是去攻的，写成几条你定）

1. 名单的合同：缺一样 = 抛；`list()` 带承重；`photos()` 里一张表拍的时候抛了，别的照拍。
2. 规矩问表：自带的三张登记单装得起来。造一条规矩说它问 `DependencyGraph` → 建文档抛。说它问一张不在的表 → 抛。
3. **对拍抓得到错**：测试自己登记一张表，照账补的那条路故意写错一处（比如删东西时不减）。底座跑起来必须红，红的时候点得出这张表的名字。
4. 底座在自带的文档上：10 组 × 150 下，全绿。
5. `devChecks`：开着，那张故意写错的表在发布的那一下就被报出来；关着不报。
6. 搬出来之后：`PlaceChanges` 每次发布交的边，盖得住发布前后两次从头数出来的差；显示原有的测试换成新接法之后原样的断言都过；守卫红得了。
7. `UnsavedAssets`：底座里「存一次再确认」之后它的两张照片照样一样；它在名单上、承重。
8. 现有全套照过。

### 6. 量（数写进施工记录；代价是指导意见）

`scripts/scene-drag-measure.mts` 改成新的接法，照原来的两种走法各量一遍，和第十六刀的数并排。搬出来之后「谁摆着谁」的行多存一份、账多补一遍，这是知道的代价，照实写多了多少。

### 补：小弟第 1 段时问的（统筹 11-25 21:5x 定）

1. **`PairCounts` 加一个口 `rows()`**：照 a 交出每一行 `[a, 那一行]`，只读，不排序。**空的行不交；次数是零的那一格不交**（「减到零了」和「从来没有过」拍出来要一样）。理由是小弟说的：拍照要交整张表现在的样子，包括工件里已经没有的东西留下的行——那正是对拍最该抓的。只加这一个。
2. **照片的样子**：成对的数组，不用对象（像数字的键会被 JS 挪到前面）。部件图 `[[主人, [[被摆的, 次数], …]], …]`，只列读得出东西的主人；依赖图 `[[谁, [[指着谁, 次数], …]], …]`；`UnsavedAssets` `[GUID, …]`。都照字符串排好。同意。
3. **`UnsavedAssets` 在文件关了之后**：不抛。`snapshot()` 和 `scratch()` 都交 `null`（这张表不在了），`rebuild()` 什么都不做。理由：关了文件之后再有一次发布，开着开发检查的对拍不该为这个报错；两张照片一样就是「没走样」。（小弟提的是抛「this file is closed」，统筹改成这样。）

4. **（统筹自己写顶了的一处，11-25 22:0x 补）`UnsavedAssets` 照旧听发布，不改成问到才补。** 理由：账现在只记 JSON。一次只动几何（或者只动字节）的修改，戳换了，账上却看不见这样东西；改成照账补，它就漏了，存盘跟着漏。发布的清单里每样变了的东西都在，所以它现在只能听发布。等账扩到表和字节之后再看要不要换。
5. **底座和开发检查什么时候比照片：发布之后。** 听发布的表（`UnsavedAssets`、`PlaceChanges`）要到发布之后才跟得上。所以底座在比照片之前，要是有手势开着、而且上一次发布之后又写过，就先 `publishFrame()` 再比。开发检查的自动比本来就在每次发布之后，不用改。问到才补的表不受影响：它们拍照时自己会补账。

6. **（统筹写漏的，11-25 22:0x 补；小弟的读法，同意）规矩从头查只在没有手势开着时查。** 手势开着的时候，中间的样子可以暂时不合规矩（比如暂时摆出圈）：规矩是落定前才查的，一步里面不保证。所以底座的三样是：照片每一下都比（照第 5 件，先发布再比）；`checkRules()` 是空的，只在没有手势开着时查；撤到头、重做到底，只在没有手势开着时查。

### 这一刀不做、记着的

- 账扩到表和字节；attribute 这一层；网格的记法；读的口和 `cursor` 改名；`reopenGesture`。
- 三个量的脚本搬到 document 上。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. 第 1 节 + 测试第 1、7 条的前一半。
2. 第 2 节 + 测试第 2 条。
3. 第 3 节 + 测试第 3、4、5 条。
4. 第 4 节 + 测试第 6 条。
5. 第 6 节、`npm test`、施工记录。**到 50 分钟还没到这一段：停下手上的，直接做这一段，照实写做到哪。**

## 第二十三刀：账扩到表和字节；字节会「抄一份」，抄一样东西连字节一起抄

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-25 夜。user 1.612：「做下一刀」。设计 = `ai-docs/20261124-document-and-yuanying-design.md` 第五节；欠账页「账只记 JSON 那一边」「复制一样东西不抄它的字节」。user 定过的：表和字节的账现在做（1.584 那一轮）；字节可以改长度、抄一样东西时字节和 attribute 用同一个策略（1.611）。**上限 60 分钟。** 做完停下来报，不接下一刀。
> 碰到这一页没写的事，或者两句话顶着：停下来问统筹。要加这一页没列的口子、要给对外的东西起名字：停下来问。

**这一刀要立住的三句话**

1. 表和字节的写也进账：哪样东西的哪张表的哪一列、哪样东西的字节。回到记号、取消、撤销、重做、打开文件时放进来的，也进。**可以多报，不许漏。**
2. 开账的人说自己要哪几样（JSON、表、字节）；不要的不记、不花。没有人开账 = 一点不多花。
3. 抄一样东西 = 它自己的 JSON、表、字节全抄，抄完各自独立。哪一种字节不会抄 = 整条抛，什么都没动。

**每一层认识什么（照旧）**：`lib/undo` 只说名字、表、列、行、块；`lib/asset-workpiece` 把名字翻成「哪样东西」。守卫里的禁词照旧。

### 0. 上一刀留的一件小事（第 1 段顺手）

`lib/document` 的 `comparePhotos`：两张照片按结构比，不转成字符串（user 11-22：进出存储之外不要有 JSON 字符串）。`lib/undo/json.ts` 有现成的 `sameJson`，够得着就用它，够不着在 `lib/derived` 放一份。`lib`、`src` 里别的地方有没有拿 `JSON.stringify` 比东西的，搜一遍，报数，不改。

### 1. 容器的账（`lib/undo`）

```ts
// arrays.ts
/** 一张表在这一段里被写过什么。四栏可以同时有。可以多报，不许漏。 */
export interface TableTouched {
  /** 整张表加了、拿掉了、换成了另一张（loadTable 也算）。true = 别的三栏不用看，整张重看。 */
  readonly whole: boolean;
  /** 活着的行变了（加行、删行；回到记号、对调把行的死活改了也算）。true = 每一列都要当成变过。 */
  readonly rows: boolean;
  /** 有哪些列变了（加列、删列；删了又加回一个同名的也算）。 */
  readonly columnsChanged: boolean;
  /** 被写过的列的名字（去过重、照字符串排好）。 */
  readonly columns: readonly string[];
}
export interface ArraysCursor {
  /** 交出来并清账：表的名字 → 写过什么。没有 = null。 */
  take(): ReadonlyMap<string, TableTouched> | null;
  /** 不再记（之前记下没交的照样能 take）。 */
  close(): void;
}
class Arrays { openCursor(): ArraysCursor }

// blobs.ts
export interface BlobsCursor {
  /** 交出来并清账：哪些名字下的 blob 被换过（放上、拿掉、换成另一个），或者它里面被写过。没有 = null。 */
  take(): ReadonlySet<string> | null;
  close(): void;
}
class Blobs { openCursor(): BlobsCursor }
```

- **什么时候记**（两个容器都一样，照 `JsonStore._noteT` 的做法：每一处往「上一次发布以来」那本记的地方，同时往每本开着的账记）：
  - 每一下写（表：加表、删表、加行、删行、set、setHas、touch、加列、删列；blob：set、里面的 `beforeWrite`）。
  - 回到记号、取消：被放回去的每一处。
  - 撤销、重做（`swap`）：记录里的每一处。
  - 打开文件时放进来的（`loadTable`、`load`）：记一笔整个加（同第十七刀 JSON 的 load）。
- **不经容器的写不许漏**（这是这一节最容易错的地方）：
  - 成批直接改的视图（`touch`）：从声明到失效，它那一列算一直在被写。这中间每一次 `take` 都报到这一列；失效之后的第一次 `take` 也报到。
  - 里面能改的 blob：一步开着时，这一步里里面被写过的（现成的 `_touched`），每一次 `take` 都报到；落定、回到记号时再记一笔。（`blobs.ts` 文件头那句「一步开着时每一次都问到」是同一个意思，照它。）
- 不记到行；blob 不记到里面的哪一块。多报多少你定，写进施工记录；不许拿「整步碰过的表全记成 whole」这种办法省事。
- 代价（指导意见）：没有账开着 = 不花；开着 = 每一下写多一次往集合里放名字，不随行数涨。

### 2. 工件的账（`lib/asset-workpiece`）

```ts
/** 一样东西在这一段里被写过哪里（按要的那几样；没要的那几栏是空的 / false）。 */
export interface AssetTouched {
  /** 它那份 JSON 写过的地方（同现在：保留的键上的不列）。 */
  readonly json: readonly JsonTouched[];
  /** 它的表：种类 → 写过什么（照种类排好）。 */
  readonly tables: ReadonlyMap<string, TableTouched>;
  /** 它的表的说明被写过。跟着 tables 要。 */
  readonly notes: boolean;
  /** 它带的 blob 被换过，或者里面被写过。 */
  readonly blob: boolean;
}
export interface AssetCursor {
  /** 交出来并清账：照 GUID 排好。没有 = null。可以多报，不许漏。 */
  take(): ReadonlyMap<Guid, AssetTouched> | null;
  close(): void;
}
/** 开一本账。want 必须给，至少要一样；只开要的那几个容器的账。 */
cursor(want: { readonly json?: boolean; readonly tables?: boolean; readonly blob?: boolean }): AssetCursor;
```

- 四个容器各开各的（`assets`、`tables`、`blobs`、`table-notes`），`take` 的那一下按「哪样东西」并起来。只动了保留的键的东西不出现（同现在）。
- **现有的三张表**（依赖图、部件图、PlaceChanges）改成 `cursor({ json: true })`，读 `.json`；`place-book.ts`、`partChangesIn`、管引用那边吃的还是 `ReadonlyMap<Guid, readonly JsonTouched[]>` 也行，在各自 `take` 的地方转一下，你挑改动少的那种，写进施工记录。
- document：`TableSource.cursor`、`Document.cursor` 跟着改成带 `want`，原样转手。这是契约上一个口的样子变了，统筹报 user；名字不动（`cursor` 改不改名他没定）。

### 3. 一张跟着表和字节走的假表，进公共的随机走（只在测试里）

- 测试里用一张登记单登记一张假表（名字你起，比如 `TestColumnSums`），不承重：每样东西每张表——活着几行、每一列在活着的行上加起来是多少；每样东西的字节——多长、所有字节加起来是多少。照账补（`cursor({ tables: true, blob: true })`，只重算账上报到的那几样）；`scratch` 从读的面从头算。
- 同一张登记单再登记几条只在测试里用的底层命令，直接叫写的面：加表、删表、加行、删行、set、setHas、成批直接改（`touch` 之后隔着别的读再写）、加列、删列；放一个按范围改的字节、写几段、改长度、拿掉；抄一样带表带字节的东西。
- `test/document-walk-kit.ts` 的「可选的额外动作」把它们掺进随机走。每一下比照片（公共底座现成会比）；撤到头、重做回来照旧查。
- 这些命令的名字是测试自己的，不进 `api/commands.md`。**表和字节的正式命令这一刀不登记**（名字等 user）。

### 4. 字节会「抄一份」（`lib/undo`）；抄一样东西连字节一起抄（`lib/asset-workpiece`）

```ts
export interface WorkpieceBlob {
  // format、toBytes、memoryBytes、release、inside：不动
  /** 抄一份：交回一个新的、还没放进任何 Blobs 的 blob。它的样子 = 调的那一下的样子（一步开着时含这一步写的），格式名一样；
   *  之后两边各改各的，互不影响。当场交回，不等。新的那一份没有历史。不会抄 = 抛。 */
  clone(): WorkpieceBlob;
}
```

- `RawBytes.clone()`：新的一个，拿着同一份字节（那份字节本来就不许改）。
- `RangedBytes.clone()`：新的一个，抄一张块的清单，块共用；两边之后写到哪块抄哪块（原来那一个的 `_mine` 要清，同 `toBytes` 的道理）。`maxLength` 一样。
- `src/paint-blob/painting.ts`：你看它抄不抄得了（**画画内核那份拷贝 `src/paint/kernel/` 不许改**）。抄得了就做；抄不了 = `clone()` 抛一句说得清的话，报统筹，统筹记欠账。别的实现了 `WorkpieceBlob` 的（测试的底座）跟着补。
- 写的面 `copy(pass, from, to)`：`from` 带着 blob = 把它 `clone()` 出来的那一份放到 `to` 下面。`clone()` 在动手写之前叫（和表一样「先在外面拼好」）：它抛 = `copy` 抛，什么都没动。拼好之后后面的写抛了，抄出来没放进去的那一份要 `release()`。
- 命令的说明跟着改：`asset.copy`（properties, tables and blob）、`asset.shallowCopy`（去掉 not the blob）；`api/commands.md` 重新生成。`part.makeUnique` 不用改代码，跟着就对了，加一条测试钉住。
- 额度：记录里拿着抄出来的那一份，`memoryBytes()` 照整份算（块是共用的，所以是多估）。不改，写进施工记录。

### 5. 测试（只用公开的面；这些是去攻的，写成几条你定）

1. `Arrays` 的账：每一种写各有一笔、栏对；回到记号、取消、撤销、重做各有一笔；`loadTable` 有一笔；两本账互不影响；`close` 之后不再记；视图那两句（活着时每次 `take` 都报、失效后再报一次）。
2. `Blobs` 的账：换、拿掉、里面写、改长度；一步开着时每次 `take` 都报到这一步里面写过的；回到记号、撤销、重做；`load`。
3. 工件的账：`want` 管得住（没要的那几栏空着；一样都没要 = 抛）；表名翻成「哪样东西的哪个种类」；整样东西拿掉 = 三栏都报到；只动保留的键 = 不出现。
4. 第 3 节那张假表：公共底座 10 组 × 150 下全绿。对照：容器的账故意漏掉一种（比如回到记号不记、视图失效后不报、`swap` 不记）→ 底座红，错里点得出那张假表。
5. `clone`：抄出来的和原来的字节一样；之后两边各写各的互不影响（两个方向都试）；一步开着时抄 = 含这一步写的；撤销原来那一个不影响抄出来的；抄出来的能放到别的名字下；`RangedBytes` 抄完块是共用的（`memoryBytes` 之外你想个看得出来的办法，看不出来就不测这一句）。
6. 抄一样东西：带字节的抄完 `to` 有字节、一样、独立；撤销、重做；`clone` 抛的那种 blob = `copy` 抛、`to` 不在、什么都没变；`asset.shallowCopy`、`part.makeUnique` 抄出来的带着字节。
7. 现有的测试改成新的接法之后，原样的断言都过。弄坏几处、几处红，照旧报。

### 6. 量（数写进施工记录；代价是指导意见）

- 甲、乙两种走法和第二十二刀末并排（没有人开表的账，应该不变）。
- 加一格：一张一百万行的表，每帧用成批直接改的视图挪全部行。没有账开着 / 开着一本要表的账、每帧 `take` 一次，各多少。

### 这一刀不做、记着的

- 表和字节的正式命令（整块换、按范围写、改长度、表的那几条）：名字等 user。`reopenGesture`：等 user。
- 账记到行；字节的账记到里面哪一块。
- 文件库的 `UnsavedAssets` 喂法不变（照旧听发布）。
- 表也做成「写到才抄」。字节「中间插一段、删一段」。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. 第 0 节 + 第 1 节（容器的账）+ 测试第 1、2 条。
2. 第 2 节（工件的账、三张表和 document 改接）+ 测试第 3、7 条。
3. 第 3 节（假表进随机走）+ 测试第 4 条。
4. 第 4 节（抄一份、抄一样东西带字节）+ 测试第 5、6 条。
5. 量、`npm test`、施工记录。**到 50 分钟还没到这一段：停下手上的，直接做这一段，照实写做到哪。**

## 第二十四刀：行号——图元的表这一层的正确性（几何的地基第一刀）

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-25 夜。user 1.617：「进，行，开」。设计 = `ai-docs/20261125-attribute-spec.md`（〇、三、四、五、八节）。user 定过的：我们要的正确性只有「数组里当下标用的数，指的是不是正确的下标」，不管退化几何（1.598）；这种列的类型叫「行号」（1.605）；`reopenGesture` 进 document 的口（1.617）。**上限 60 分钟。** 做完停下来报，不接下一刀。
> 碰到这一页没写的事，或者两句话顶着：停下来问统筹。要加这一页没列的口子、要给对外的东西起名字：停下来问。

**这一刀要立住的四句话（规范页第〇节的「行标」四条）**

1. **有效**：行号列里每个数，指着目标那种图元里一个活着的行；或者这一格空着。
2. **删别的不挪**：删掉一个图元，别的图元的行号不变。（现成，不动。）
3. **不被顶替**：这一步里死掉的行号，这一步不发给新的图元。
4. **存盘不丢**：存盘重新编号时，所有行号列跟着改；再打开，指着的还是原来那个图元。

守这四句的东西不认识任何一种网格，只认识列的类型。**不管**：退化的几何、一张面的角连不连得成一圈、「一段到哪为止」那种列（`face.corner_end` 这一刀还是普通的整数列，下一刀网格的记法把它换掉）。

**每一层认识什么**：`lib/undo` 只知道「这一列的数是行号、带着一个它不解释的名字 `of`」；`lib/asset-workpiece` 知道「`of` 是同一样东西的另一种图元」，守第 1 句；`lib/catsup-file` 知道怎么把类型写进文件、照类型改号。守卫里的禁词照旧（`lib/asset-workpiece` 里不许出现 geometry、几何、引用、ref）。这一刀不改 kind 这个词（下一刀改叫 domain）。

### 0. 上一刀留的小事 + `reopenGesture`（第 1 段）

1. `src/paint-blob/painting.ts`：摊开着时 `clone()` 交回**收着的**一份——只拿着 `exportData()` 的那份只读数据（`_foldData`），不当场 `_build`。（user 1.614–1.616。）
2. 三本账关掉之后统一：`close()` 之后 `take()` 一律交 null（JSON 那本原来是「还能取走没交的」，改成一样；它的那条测试跟着改）。
3. `cursor(want)` 报错里那一次 `JSON.stringify` 换成现成的 `show` 一类。
4. document 加一个口（名字是 user 的）：

```ts
/** 把历史最上面那一条重新打开成手势（转手 lib/undo 现成的 reopen）：撤掉它、照记下来的命令重跑一遍、每条后面一个记号。
 *  打开了 = true：gestureOpen 是 true，gestureCommands 就是那几条，之后照平常用（改上一条、回到记号、落定、取消）。
 *  打不开 = false，什么都没动（没有历史、最上面那一条不是命令的手势、有手势开着、被门拒了）。lib/undo 抛的原样抛。
 *  取消 = 原来那一条回来（lib/undo 现成的）。 */
reopenGesture(): boolean;
```

   测试：重新打开 → 改上一条 → 落定 = 历史还是那么多条、样子是新的；重新打开 → 取消 = 和打开之前一样、能撤能重做的条数不变；打不开的几种 = false；公共的随机走里加「重新打开」这个动作。

### 1. 容器：列的类型加一种「行号」；这一步里死掉的行号不回收（`lib/undo/arrays.ts`，第 2 段）

```ts
export interface ColumnSpec {
  readonly name: string;
  readonly type: "f64" | "i32" | "u8" | "bool" | "index";
  /** 只在 type 是 "index" 时有，而且必须有：这一列的数是哪一种东西的行号。非空的字符串。容器不解释它，原样带着、原样交出来。 */
  readonly of?: string;
  readonly width?: number;
  readonly optional?: boolean;
}
```

- `"index"`：存成 32 位整数。一格 = 0 到 2147483647 的整数（负数、小数 = 写的当场拒，同别的类型的查法）。宽度上限同 `i32`。可以 `optional`：空着 = 不指着谁，空着的格里照旧是 0。**没有拿 −1 当「没有」这种约定。**
- `of` 和 `type` 对不上（不是 index 却给了 `of`；是 index 没给、给了空串、不是字符串）= 加列、加表、放进来的当场抛。
- 凡是比两个 spec 一样不一样的地方，把 `of` 算进去。
- **`addRows`**：新行照旧先填空号、最小的先。**但这一步里被删过的行号（不管它是不是这一步里才加的），到这一步结束（落定或者取消）之前不发出去**；不够就往后长。回到记号把那一下删撤回了 = 那一行又活了，不算空号。没有一步开着的写（放进来）不适用。
  > **11-27 更正（统筹）：上面这句定义有漏洞，错是它带进去的。** 它按「这一步里发生过什么」说，没说退回记号之后那个行号还算不算「删过」；照字面是算，于是一条命令里先加一行再删掉、退回、照原参数重跑，新行往后挪一格（c2296077 修）。对的说法：**不发的 = 这一步里现在还算数的删行记录删掉的行号；退回记号，这本账也回到记号那时。** 写这句时统筹没列「谁依赖发出来的行号」（重跑命令的那几处），也没攻过它。
- 容器不查行号指着谁（它不知道 `of` 是谁）。

### 2. 工件自带的规矩 + 文件照类型读写 + 显示和样本改接（第 3 段，一起换，绿了再提交）

**工件（`lib/asset-workpiece`）自带一条规矩，名字 `"index"`，不用装、关不掉，排在递进来的规矩前面：**

- 每样东西、每张表、每一个行号列（`of` = T）：
  - 这样东西有 T 这种图元的表；没有 = 一条毛病（哪怕这一列一行活的都没有）。
  - 每个活着的行、每一格（`optional` 的只看「有」的）：那个数是 T 那张表里活着的一行。
- 一样东西点名第一处就够。落定前照这一步的差查（只查表动过的东西）；`problems()` 从头查。两种查法结果要一致（公共的随机走现成会比）。
- 代价（指导意见）：这一步没写过行号列、目标那张表的死活也没动过的东西，不扫它的数组。
- `lib/catsup-file/rule.ts` 的 `INDEX_RULE` 删掉（连同 `options.ts`、`index.ts` 里的）。门那边原来靠它的地方改成靠工件自带的这一条，哪些拦着、哪些能丢，行为照旧。
- 表的说明里的 `index_of` 从此没有任何意思，哪里都不读它。

**文件（`lib/catsup-file`）——写进文件的东西，钉在这里：**

- 行号列写成 `I32` 的数组（和 `i32` 一样的字节）。
- 文件头多一条**保留的键 `index_of`**，值是一个 JSON 字典：`"<种类>.<列名>"` → `"<目标的种类>"`，照键的字符串排好。一个行号列都没有 = 不写这个键。
- 读：文件头里的 `index_of` 说到的列读成行号列。它的值不是字典、点到的列不在、那一列不是 `I32`、目标不是这份文件里的种类 = 读不懂（照旧交回原因，不抛）。文件头里别的键照旧都是说明。
- 写：照类型改号（现成的改号，原来读说明，改成读类型）。活着的行里行号指着死行 = `CannotWriteError`，照旧。
- 说明的键不许是 `index_of`：写的面当场拒。
- 契约号 `CONTRACT` 8 → 9。新的线零兼容：8 的文件照「号不对」现成的处理，不转。

**显示和样本：**

- `src/workpiece-view/display-geometry.ts`：`corner.point`、`edge.point` 要是行号列、`of` 是 `point`；不是 = 认不出。`face.corner_end` 这一刀照旧。
- 测试的底座和样本里原来靠说明声明 `index_of` 的地方，改成直接造行号列。

### 3. 进公共的随机走 + 存了再开（第 4 段）

- 上一刀那套只在测试里用的表的命令里加：加一列行号、写行号（对的；指着死行的；指着不在的行的）、加一列行号指着不在的种类、删被指着的行、删被当目标的那张表、同一步里删了又加。
- 每一下：没有手势开着时 `checkRules()` 是空的（底座现成）；乱写的被拒之后和之前一样。
- 一条专门的：同一步里删第 r 行、再加一行，新行不是 r；一个还指着 r 的行号在落定时被拦住（规范页第五节最后一条的那个例子）。
- 存了再开：每个图元带一个不重样的标签（一列数）。存之前、打开之后，每个行号「指着的那一行的标签」一样。中间有死行（存的时候会重新编号）。

### 4. 量（数写进施工记录；代价是指导意见）

- 甲、乙和第二十三刀末并排（应该不变）。
- 加一格：一样东西里一百万个角（每个角一个指着点的行号），每步只写点的位置列。落定里 `"index"` 这条规矩花多少（照上面的指导意见，应该不随角数涨）；再量一次每步改一个行号的。

### 这一刀不做、记着的

- 网格的记法（面和角之间只用行号，`face.corner_end` 退役）、「认得出的网格」一处说、kind 改叫 domain、老程序的属性代码搬上来：下一刀起。
- 表和字节的正式命令（`asset.setBlobLength` 这个名字 user 批了，那一组到登记时一起做）。
- 一百万行成批直接改一帧 300 毫秒那件（欠账页）：不动。
- 存盘会写坏 `face.corner_end` 的洞：这一刀还在，下一刀随记法换掉。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. 第 0 节（小事四件，含 `reopenGesture`）。
2. 第 1 节（容器：行号类型、不回收）+ 它们的单条测试。
3. 第 2 节（工件自带的规矩、文件、显示、样本，一起换）。
4. 第 3 节（随机走、存了再开）。
5. 量、`npm test`、施工记录。**到 50 分钟还没到这一段：停下手上的，直接做这一段，照实写做到哪。**

### 补：小弟第 2 段之后问的一件（统筹 11-25 23:5x 定）

**整张表被顶替**（同一步里把被指着的那张表整张拿掉、再用同一个名字加一张新的；新表的行从 0 起，原来指着旧表第 3 行的行号现在指着新表的第 3 行，是活的，第 1 句查不出来）。这是第 3 句「不被顶替」在整张表上的同一件事，统筹写漏了。加进第 3 段，放在工件自带的那条 `"index"` 规矩里，**只在照这一步的差查的时候查**（从头查没有「这一步」，不查它）：

- 一样东西的某种图元 T 的表在这一步里**换了一张**（这一步的差里它既在拿掉的里面、又在加上的里面）；
- 而这样东西里有一个行号列 `of` = T，它**不是这一步里新的**（它所在的表不是这一步加的或者换的，这一列也不是这一步加的）；
- 而且这一列里至少有一个活着的、有值的格；
- = 一条毛病，说清是哪一列还带着旧表的行号。

也就是：换掉一张被指着的表，指着它的行号列得跟着换成新的列（拿掉再加，或者它所在的表一起换）。只在原地改那一列的格不算——从差里分不清「重写过」和「忘了改」。整样东西拿掉再加回来（所有表都是新的）自然过。

测试加一条：换目标表而不换行号列 = 被拒、和之前一样；连行号列一起换 = 过；随机走的测试命令里有这种动作。

## 第二十五刀：成批直接改这条路写紧——交出去的结果一个字不变

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-25 夜。user 1.621：「能不改变数据结构和契约的优化做，让小弟做」；1.619：「json不做chunking，百万量级只是为了代码的高效，而不是逼出复杂性」。依据 = 总账 2.618（统筹逐行读的）和第二十三刀施工记录里的剖析（一百万行成批直接改一帧约 300 毫秒：声明 230–260、发布约 43、写数 1.3）。**排在第二十四刀后面：第二十四刀报完就接着做这一刀，不用等统筹再发。上限 40 分钟。** 做完停下来报，不接下一刀。

**这一刀只有一句话**：把 `lib/undo/arrays.ts` 里成批直接改（`touch`）那条路上多做的事拿掉，**任何交出去的东西一个字不变**。

**不许动的**

- 任何对外的口、类型、报错的话；`TouchView` 的样子（`rows` 照旧是去过重、照给的先后）。
- 账本里存的东西和先后（每本账里每一格第一次被动之前的值、按行的号）；落定的记录；`changes("step" | "publish")`、三本新账 `take()` 交出来的内容。
- 存法（列还是连续的一整块数组）。不加「块」，不加「整列 / 一段」这种新说法。
- 每帧发布的「真变没变」比对**不拿掉**（拿掉会多报，是另一件事，没批）。

**验收**

- 原有的测试一条不改、全过。**要改某条测试才能过 = 停下来报，不改。**
- 加一条对拍（只用公开的面）：同一串随机的写（`touch` 的行号有升序的、乱序的、带重复的、稀疏的；夹着 `set`、加行删行、立记号、回到记号、发布、落定、撤销、重做），和一份照最笨的办法写的参照比：视图的 `rows`、每次 `changes()`、撤销重做之后的值，逐样一样。

**做的三处（照总账 2.618；别的地方看到同样的啰嗦可以一起收，写进施工记录）**

1. **去重**：`touch` 交进来的行号严格递增 = 不可能有重复，不建集合；不是严格递增才走原来的去重。数组少抄几遍。
2. **留旧值**：一次声明的那些行，每本账一趟记完——那一列按行的号只取一次、账里的数组一次长够、连着的一段行整段抄；不是每一行调三次函数。账里的东西和先后不变。
3. **比对和排序**（`diff`、`sortedUnique`）：行号攒在定长的整数数组里，不往普通数组里一个个推；本来就是升序、没有重复时不排序不去重。交出去的内容不变。

落定时查「是不是有限的数」那一趟看一眼，本来就紧就不动。

**量（数写进施工记录）**：`scripts/table-touch-measure.mts` 改前改后交替各两遍（一百万行整体挪）；剖析里原来那三处现在各占多少；甲、乙并排（应该不变）。不设目标数，量出来多少报多少。

**小段**：1. 去重 + 留旧值 + 对拍的测试；2. 比对和排序；3. 量、`npm test`、施工记录。提交标题以「大刀第二十五刀第 N 段」开头。碰到「要改结果才能快」的地方：停下来报，不做。

## 第二十六刀：表里没有默认数——行号列必须可以空着；不可以空着的列，加行、加列时必须把值一起给

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-26 凌晨。user 1.625：「行号列一律是「可以空着」的那种……可以」「我们应该要从0开始数」；1.627：「每行一个字节：现成的，容器不用改」「（加行时必须把值一起给） 改」。来历 = 总账 2.621–2.624：容器的规矩「没写的格就是 0」等于给每一列配了一个没人说过的默认值，行号（第 0 行）、位置（原点）、槽号（第 0 个槽）都会悄悄是它。**排在第二十五刀后面：第二十五刀报完就接着做这一刀，不用等统筹再发。上限 60 分钟。** 做完停下来报，不接下一刀。
> 碰到这一页没写的事，或者两句话顶着：停下来问统筹。要加这一页没列的口子、要给对外的东西起名字：停下来问。

**这一刀要立住的三句话**

1. 表里没有「没人写就是 0」的格。一格要么有人给过值；要么它在可以空着的列里，空着。
2. 行号列必须是可以空着的那种。空着记在旁边那条「有没有」里（每行一个字节，现成的）；行号从 0 数；没有拿 −1、拿 0 当「没有」。
3. 存法不变（列还是连续的一整块数组；「有没有」还是每列一条字节数组）。

### 1. 容器（`lib/undo/arrays.ts`）

```ts
/** 加 count 行，交回它们的行号（照旧先填空号、这一步里死掉的不发）。
 *  values：列名 → 数，长度 = count × 那一列的宽，照交回的行号的先后。
 *  **每一个不可以空着的列都必须给**。可以空着的列：给了 = 这些新行有值；没给 = 这些新行空着。
 *  缺了一个不可以空着的列、给了不在的列、长度不对、数不合那一列的类型 = 抛，什么都没动。 */
addRows(pass: WritePass, count: number, values?: Readonly<Record<string, ArrayLike<number>>>): number[];
/** 不可以空着的列：表里有行（end > 0）就必须带 data（长度照旧 = 行数 × 宽），不带 = 抛。
 *  可以空着的列：不带 data = 每一行空着（照旧）。 */
addColumn(pass: WritePass, spec: ColumnSpec, data?: ArrayLike<number>): void;
```

- `type: "index"` 的列必须 `optional: true`；不是 = 加列、加表、放进来的当场抛。
- 文件头和注释里「新行各格是 0」这句话拿掉。空着的格里存的数照旧规定是 0、没有意思（现成的规矩，不动）。
- `addTable`、`loadTable` 本来就带着每一列的数据，不动。回到记号、撤销、重做照旧。
- 账、三本底账、`changes()`：新行的格算被写过（照旧）。

### 2. 上面跟着改的

- **工件的写的面**（`lib/asset-workpiece`）：加行、加列的口照同样的规矩转手（名字不变，加行多一个 `values`）。`copy` 本来就整张带数据，不动。自带的规矩 `"index"` 不用改（它只看有值的格）。
- **文件**（`lib/catsup-file`）：文件头的 `index_of` 点到的列必须带 `.has`，没有 = 读不懂。契约号 `CONTRACT` 9 → 10，零兼容。
- **显示**（`src/workpiece-view/display-geometry.ts`）：`corner.point`、`edge.point` 是可以空着的行号列；一个活着的角、一条活着的边那一格空着 = 认不出。
- **所有加行、加列的地方**（测试的底座和命令、量的脚本、样本）：照新的口给值；行号列改成可以空着的。`lib/workpiece`（老的那一份）不动。

### 3. 测试（只用公开的面；这些是去攻的，写成几条你定）

1. 加行：不可以空着的列缺一个 = 抛、什么都没变；都给了 = 新行就是给的值；可以空着的列没给 = 空着、给了 = 有值；填空号时也一样（旧的数不漏出来）。
2. 加列：不可以空着的列、表里有行、不带数据 = 抛；表里一行都没有 = 可以；可以空着的列不带 = 全空着。
3. 行号列不是可以空着的 = 抛（加列、加表、放进来各一条）。
4. 新加的角不写行号 = 那一格空着，落定过（规矩只看有值的格），显示说认不出；不会指着第 0 行。
5. 文件：行号列没有 `.has` = 读不懂；存了再开「有没有」不变。
6. 公共的随机走（上两刀那两套）改成新的口之后全绿。原有的断言除了「新行是 0」那一类，都不改；要改别的 = 停下来报。

### 4. 量

甲、乙并排；一百万行整体挪（第二十五刀之后的数）；`index-rule-measure` 换成可以空着的行号列再量一遍；内存：一百万个角的行号列多了多少（应该是每行一个字节）。

### 小段的次序（每段一个提交；到点停在哪一段就报哪一段）

1. 第 1 节（容器）+ 测试第 1、2、3 条。
2. 第 2 节（工件、文件、显示、所有调的地方）+ 测试第 4、5 条。
3. 测试第 6 条（随机走改接）。
4. 量、`npm test`、施工记录。**到 50 分钟还没到这一段：停下手上的，直接做这一段，照实写做到哪。** 提交标题以「大刀第二十六刀第 N 段」开头。

### 补（第二十六刀）：「标成有」这条路也是默认数（统筹 11-26 00:5x）

`setHas(pass, column, rows, true)` 把空着的格标成「有」，那一格的数就是没人写过的 0——和「新行是 0」是同一件事。照这一刀的第 1 句：

- `setHas` 只许标成「没有」（`has` 给 true = 抛）。一格从空着变成有，只有一条路：`set` 写值。
- 工件写的面上对应的口跟着；测试和底座里用 `setHas(…, true)` 的地方改成直接 `set`。
- 加在第 1 段；测试加一条：`setHas(…, true)` = 抛、什么都没变。

## 第二十七刀：网格的记法；几何和字节的十二条命令；别的三件有时间就做（几何的地基收尾）

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-26 凌晨。user 1.630：「1 同意 2 甲 3 批」（面多存一列「第一个角」；画的一笔走甲；命令表的名字）。1.609：面和角之间只用行号。1.628：写真相的口要收成一个。设计 = `ai-docs/20261125-attribute-spec.md` 第六节、契约页的原子表；大厂怎么存面的第一个角 = 总账 2.626。**排在第二十六刀后面：第二十六刀报完就接着做，不用等统筹再发。上限 60 分钟。** 做完停下来报，不接下一刀。
> **照新的做法（user 1.629 之后统筹定的）**：段不规定，你自己定怎么提交；测试只钉三类（会写坏文件的、会让文档不对的、公共的随机走）；故意弄坏只对新加的拦做一次；量只做第 6 节写的那一格；施工记录写短。碰到这一页没写的事、两句话顶着、要给对外的东西起名字：停下来问统筹。
> **先后**：甲、乙两部分必须做完；丙、丁、戊有时间就照这个次序做，到点没做的写进施工记录，留给后面。

# 甲、网格的记法

**这一刀要立住的三句话**

1. 一份自由建模的几何里，行和行之间的关系全部是行号列。没有「一段到哪为止」这种列（`face.corner_end` 退役）。
2. 「这几张表认不认得出是一份网格、每张面的角照先后是哪几个」只在一处说（`lib/mesh`，新）。显示和以后的拾取、内核都问它，不各写一份。
3. 下标都对、但不成形的数据落得下来：读的那一处交回「认不出」或者跳过那张面，不抛、不转不完。

### 1. 写进文件的东西：一份自由建模的几何的列（钉在这里）

| 列 | 类型 | 意思 |
|---|---|---|
| `point.position` | f64，宽 3 | 位置。单位写在说明里：`unit.point.position` = `1e-6 m`（照旧） |
| `corner.point` | 行号 → `point`（可以空着，下同） | 这个角在哪个点上（照旧，上一刀已是行号列） |
| `corner.face` | 行号 → `face` | 这个角属于哪张面（新） |
| `corner.next` | 行号 → `corner` | 同一张面上，下一个角是谁（新） |
| `face.corner` | 行号 → `corner` | 这张面的第一个角（新；user 1.630 同意。和 BMesh 的 `l_first`、半边结构里面存的那条半边是同一个东西） |
| `edge.point` | 行号 → `point`，宽 2 | 边的两头（照旧） |
| 边和面上的标记（`edge.sharp_edge`、`edge.smooth`、`edge.soft`、`edge.hide_edge`、`edge.uv_seam`、`face.hide_poly`、`face.material_slot`） | 照旧 | 照旧 |

- `face.corner_end` 没有了。一张面可以一列都没有（它的行还在）。
- 契约号 `CONTRACT` 10 → 11，零兼容：带 `face.corner_end` 的老样本不转，照新的写法重编。
- 这三列都不许空着才算认得出（见第 2 节）；空着本身落得下来。

### 2. `lib/mesh`（新）：认得出的网格，一处说

```ts
/** 读表用的那几样（就是显示原来自己的 DisplayTables，多了列的类型）。 */
export interface MeshTables {
  readonly note: unknown;
  kinds(): readonly string[];
  rows(kind: string): number;
  alive(kind: string, row: number): boolean;
  columns(kind: string): readonly { readonly name: string; readonly width: number; readonly type: string; readonly of?: string }[];
  column(kind: string, name: string): { readonly length: number; readonly [i: number]: number };
  has(kind: string, name: string): { readonly length: number; readonly [i: number]: number } | null;
}
/** 每张面的角，照环的先后。 */
export interface FaceRings {
  /** 第 f 张面的角是 corners 里 start[f] 到 start[f + 1] 这一段（死的面 = 空）。长度 = 面的行数 + 1。 */
  readonly start: Int32Array;
  /** 角的行号。一张面的第一个 = face.corner 指着的那个，后面照 corner.next 走。 */
  readonly corners: Int32Array;
}
export type MeshRead =
  | { readonly kind: "mesh"; readonly rings: FaceRings }
  | { readonly kind: "unreadable"; readonly detail: string };
/** 不抛。随点、角、面、边的个数走一趟，不转不完（顺着 next 走的步数有上限 = 那张面的角数）。 */
export function readMesh(t: MeshTables): MeshRead;
/** 从 asset 那一层读的面和一个 GUID 拼出 MeshTables（原来显示里的 tablesOf 搬过来）。 */
export function meshTablesOf(r: AssetReader, g: Guid): MeshTables;
```

**认不出（整份）**：第 1 节那五列缺了、类型或宽度或 `of` 不对；单位的说明不对；一个活着的角的 `point`、`face`、`next` 有空着的；一张活着的、有角的面的 `corner` 空着，或者它指着的角不在这张面上；一个活着的角的 `next` 在另一张面上；一张活着的面的角连不成正好一圈（有几圈、有没连上的、绕不回来）。元婴已经保证行号指着活着的行，这里照样不许因为坏数据崩（当认不出）。
**不算认不出**：一张面不到三个角、面积是零、两个角在同一个点上、没人用的点——这些面照旧只是不出三角形（现在显示里的做法不变）。

`lib/mesh` 可以 import `lib/asset-workpiece` 的类型；`lib/asset-workpiece`、`lib/undo`、`lib/catsup-file` 不许 import 它（守卫）。它是肉身，不是元婴：它错了，文档还是对的。

### 3. 显示改接（`src/workpiece-view/display-geometry.ts`）

- 「每张面的角」从 `readMesh` 拿；自己不再读 `corner.face`、`corner.next`，也不再有 `DisplayTables`、`tablesOf`（换成 `MeshTables`、`meshTablesOf`）。别的算法（法向、扇、线）不动，只把「第 f 张面的第 i 个角」换成从 `FaceRings` 取。
- `READ_COLUMNS` 里 `face.corner_end` 换成 `corner.face`、`corner.next`。
- 守卫：`src` 和 `lib` 里除了 `lib/mesh`，没有别的文件出现 `corner.next`、`corner.face` 这两个名字（测试除外）。

### 4. 样本、底座、别的造网格的地方

测试底座、对着老内核对数的测试、量的脚本、`tools/convert-legacy`（在的话）里造这种网格的地方，全部照新的写法造。搜 `corner_end`，`lib`、`src`、`scripts`、`tools` 里一处都不剩（`lib/workpiece` 那份老的不动、不算）。

### 5. 测试（只用公开的面；下面是清单，重复的可以不写，在施工记录里说一句）

1. `readMesh`：正常的（三角、四边、多边、几张面共点）；第 2 节每一种认不出各一条；每一种「不算认不出」各一条；`next` 绕成死循环的不转不完。
2. 显示：原来对着老内核对数的测试，样本换成新写法之后，原样的断言都过。
3. 改一张面不动别的面：给一张面加一个角（加一行、改两格）、删一个角，别的面和角的行号都不变，显示出来的别的面一个数不变。
4. 存了再开（上一刀的洞）：中间删过面和角，存、再开，每张面那一圈点（照标签比）和存之前一样。
5. 公共的随机走里，测试命令加「造一张面 / 给面加角 / 删面」；每一下 `readMesh` 不抛。
6. 守卫两条（第 2、3 节）。弄坏几处、几处红，照旧报。

### 6. 量

只量一格：十万张四边面的网格，`readMesh` 一趟多少、显示现算一趟多少（和这一刀之前比）。

### 这一刀不做、记着的

- 老程序的属性代码（`src/attr`）搬上来；自由建模的命令。
- 「每张面有哪些角」现在是每次现算，不留；做成一张照账补的表等有人要。
- 「每张面有哪些角」现在每次现算；做成照账补的表等有人要。

# 乙、几何和字节的十二条命令（`lib/asset-commands`；名字 user 1.630 批的，一个字不许改）

都是底层命令（原子）：单独叫、单独落定，文档还对；或者被拒、什么都没变。都只是把写的面上现成的动作登记成按名字叫的命令。

| 命令 | 参数 | 做什么 |
|---|---|---|
| `asset.addElements` | guid、domain、count、values | 加几个图元。不可以空着的列，值必须在 values 里一起给（第二十六刀的规矩）。交回行号。这种图元的表还不在 = 这一下把它建出来（一列都没有的表） |
| `asset.deleteElements` | guid、domain、rows | 删几个图元。还有行号指着 = 落定时被 `"index"` 拒 |
| `asset.addAttribute` | guid、domain、spec、values? | 加一列。不可以空着的列、表里有行 = 必须带 values。这种图元的表还不在 = 这一下把它建出来 |
| `asset.deleteAttribute` | guid、domain、name | 删一列 |
| `asset.setAttributeValues` | guid、domain、name、rows、values | 写一列里的几格 |
| `asset.deleteAttributeValues` | guid、domain、name、rows | 把几格变成空着（只对可以空着的列） |
| `asset.setGeometryNote` | guid、key、value | 写一条几何的说明 |
| `asset.deleteGeometryNote` | guid、key | 删一条 |
| `asset.setBlob` | guid、format、bytes | 放上或者整个换掉字节（放的是按范围改的那一种，`RangedBytes`） |
| `asset.deleteBlob` | guid | 拿掉字节 |
| `asset.setBlobRange` | guid、offset、bytes | 盖写一段；超出现在的长度 = 拒 |
| `asset.setBlobLength` | guid、length | 改长度：变长补 0，变短截掉 |

- **没有「加一种图元」「删一种图元」的命令**（user 11-19：表不需要声明）。一种图元的表在第一次往里加图元或者加列时出现；它一行都没有、一列都没有了之后的那一次落定里拿掉【统筹定的细节，做不顺就停下来问】。
- **参数里的一串数和字节**：登记册现在只收 JSON。给它多许一种叶子：数的数组（`Float64Array`、`Int32Array`、`Uint8Array`）；进门照旧抄一份、冻不住就不冻（命令拿到的是自己的那一份）。普通的数的数组也收。改法挑最小的；登记册的口要变样子 = 先停下来把样子发统筹。
- `api/commands.md` 重新生成，底层那一段从 6 条变成 18 条。
- 上两刀那套只在测试里用的 `testCols.*` 命令，能换成正式命令的换掉，换不了的（故意乱写的）留着。

# 丙、直接写的手势收窄成「只能写一张画的里面」（`lib/undo`；user 1.630 选的甲）

- `Gestures.begin` 的 `direct` 不再是 true / false：改成说清写哪一个——哪个装 blob 的组件、哪个名字。它交出来的通行证只让一种写过：那个名字下那个 blob **里面**的写（`BlobsWriteSite` 的 `area` 不是 null）。写 JSON、写表、换掉或者拿掉 blob、写别的 blob 的里面 = 当场拒，什么都没动。
- 不带这个说明的直接写的手势 = 没有了。
- 工件那一层照样转手（名字 = GUID）。**document 上现在不开这个口**，到接画那一站再开。
- 带着这种手势落定的那一步照旧不能重新打开（现成）。
- 测试：通行证写那张画的里面 = 过；写别的每一种 = 拒。

# 丁、kind 改叫 domain（规范页第八节第 5 条；Blender 就叫 attribute domain）

新的线里凡是「图元的种类」这个意思的 kind（读的面的 `kinds()`、参数名、注释里的「种类」），改成 domain（`domains()`）。别的意思的 kind（比如交回的结果里分种类的那个字段）不动。`lib/workpiece`（老的那一份）、画画内核不动。纯改名，行为不变。

# 戊、读的面上的 `doc(guid)` 拿掉（契约页「要你定的」第 9 条；user 1.628「要」）

它等于照空的路读（`find(guid, [])`）。调的地方换过去。纯改写，行为不变。

### 重排（统筹 11-26 01:1x；user 1.634：一刀的时间由他逐刀批，刀按逻辑相关性排）

上面这一节「第二十七刀」把五件事捆在了一起。照逻辑分成两刀，内容不变：

- **第二十七刀 = 丁 + 甲**：先把 kind 改叫 domain（纯改名，放最前，后面的新代码直接用新词），再做网格的记法。都是「一份网格在表里长什么样」。
- **第二十八刀 = 乙 + 丙 + 戊**：十二条命令登记、直接写的手势收窄、`doc(guid)` 拿掉。都是「写真相、读真相有哪几个口」。

上面写的「上限 60 分钟」「排在第二十六刀后面不用等统筹再发」作废：每一刀的时间等 user 批，批了统筹才发。流程照减负版。

## 第二十九刀：老的自由建模内核接到新的表上（读进去、算、把结果写回表）

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-26 凌晨。**还没发：时间等 user 批。** 路线图上是「自由建模接上」的前一半；后一半（第一批建模命令）是第三十刀。user 定过的：这一轮老内核当一步里的工作副本（11-23 的大局图）；几何内核对属性无感，只知道数挂在哪、什么类型（11-13）；同一样东西绝不做两份（11-13）；表里没有默认数、行号从 0 数、行号是这一次打开里的身份（11-25、11-26）。统筹读了 `src/mesh/mesh-kernel.ts`、`columns.ts`、`reserved-columns.ts`、`src/attr/`、`src/mesh/ops/` 的清单。
> 流程照减负版。碰到这一页没写的事、两句话顶着、要给对外的东西起名字：停下来问统筹。

**这一刀只有一句话**：新的线里多一处转接——把一样东西的几何从表读成老内核（`MeshKernel`）的一份工作副本；在副本上随便跑老内核的操作；再把副本和表的差写回表。**这一刀不出任何建模命令。**

**不许动的**：老内核和它的操作（`src/mesh/`、`src/attr/`）一行不改、不抄一份；老的编辑器照旧用它们。转接是新的线里**唯一** import 老内核的地方（跨世界的 import，照画的那个先例登记进守卫的名单）。

### 1. 转接住哪、交出什么

新文件 `src/freeform/kernel-bridge.ts`【名字统筹起的，肉身，不是契约】：

```ts
/** 一样东西的几何读成老内核的一份工作副本。认不出（lib/mesh 的 readMesh 说的）= 交回原因，不抛。 */
export function loadKernel(reader: AssetReader, guid: Guid): { readonly kind: "loaded"; readonly work: KernelWork } | { readonly kind: "unreadable"; readonly detail: string };
/** 工作副本：老内核 + 记着内核里的号和表里的行号怎么对上。调的人在 kernel 上随便跑老内核的操作。 */
export interface KernelWork { readonly kernel: MeshKernel /* 别的成员你定 */ }
/** 把副本现在的样子和读进来时的差写回表（在一步里叫，用写的面）。没变的东西一格都不写。写完表认得出（readMesh）而且再读进来和副本一样。 */
export function writeBack(writer: AssetWriter, pass: WritePass, guid: Guid, work: KernelWork): void;
```

### 2. 对得上的规矩（这一刀要立住的）

1. **行号是身份，不许白换。** 副本里没动过的点、边、面，写回之后还是原来那一行。内核里新造的 = 新加的行；内核里删掉的 = 删行。内核自己的号和表的行号不保证相等（内核删了马上回收最小的号；表这一步里删过的号不回收），所以转接自己记一张对照，不靠「号相等」。
2. **角的身份 = 它在哪张面上、哪个点上。** 老内核里角不是独立的东西（一张面的角是连着的一段，面的环一改就整段重排）。写回时：同一张面、同一个点上的角还是原来那一行；环上多出来的点 = 新角；没了的 = 删。`corner.next`、`face.corner` 照新的环重写（面的第一个角 = 环上第一个点的那个角）。
3. **位置只写动过的点。** 表里的位置是微米（双精度），内核里是米。来回换算有尾数，所以没动过的点一格都不写；动过的写 米 × 10⁶。
4. **列（属性）照名字对。** 这一刀只接白模用得到的：点的位置；边上的标记五列（`sharp_edge`、`smooth`、`soft`、`hide_edge`、`uv_seam`）；面上的 `hide_poly`、`material_slot`；裸线。每一列在内核里的声明（挂在哪、类型、缺省值、并成时怎么取）从 `src/attr/reserved.ts` 那张现成的表拿，不另写。表里空着的格 ↔ 内核里的缺省值：读进去时空着 = 缺省值；写回时只写变了的格，变成缺省值的写成空着（可以空着的列）。**角上的浮点列（贴图坐标那一类）这一刀不接**，表里有这种列的东西 = 读得进来，但写回时碰到面的环变了 = 抛一句说得清的话（下一步再做），不许悄悄丢。
5. **不认识的列原样留着。** 表里有、上面第 4 条没列到的列，写回时：没动的行不碰；新加的行，可以空着的列 = 空着；不可以空着的列 = 抛（这一刀不知道该给什么值）。
6. **写回之后 `"index"` 那条规矩要过**：先删还是先加、先写哪一列你定，但落定时没有行号指着死行。同一步里删过的行号不会发给新行（容器管的），转接不用绕。

### 3. 测试（只钉这三类）

- **会让文档不对的**：读进来不做任何事就写回 = 一格都没写（看这一步的差是空的）。在副本上跑老内核现成的操作（从 `src/mesh/ops` 里挑几种代表：挤出、环切、刀、倒角、删面、合并点、造面），写回，落定过；再读进来，和写回前的副本逐样一样（每张面的环上的点的位置、标记、裸线）。
- **行号不白换**：每种操作之后，没被碰到的点、边、面、角（照上面第 1、2 条的说法）行号不变；撤销 = 表回到原样。
- **公共的随机走**：加一条测试命令「随机挑一种老内核的操作跑一下再写回」，每一下 `readMesh` 认得出、底座照旧查。
- 守卫：新的线里 import `src/mesh/`、`src/attr/` 的只有这一个文件。

### 4. 量（一格）

一万张面、十万张面的网格：读进来一趟多少、写回一趟多少（改一个点；改全部点）。这是「每条命令都从表重读一遍内核」这种做法的底价，数报上来统筹再和 user 说要不要留一份跨步的副本（那是加算出来的数据，要 user 批）。

### 这一刀不做、记着的

- 建模命令（第三十刀）；角上的浮点列；硬表面；跨步留着的内核副本；把 `src/attr`、`src/mesh` 搬家。

## 第三十刀：第一批建模命令（十二条）

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-26 凌晨。user 1.645：「命令同意，都做，到时候我批时间」。**还没发：时间等 user 批。** 路线图上是「自由建模接上」的后一半。建在第二十九刀的转接（`src/freeform/kernel-bridge.ts`）上。名字是 user 批的，一个字不许改；参数的样子是统筹定的。
> 流程照减负版。碰到这一页没写的事、两句话顶着、要给对外的东西起名字：停下来问统筹。

**这一刀只有一句话**：十二条按名字叫的建模命令，每一条都是一层薄壳——查参数、把几何读进老内核、跑老内核现成的一个操作、把差写回表。**不新写任何建模算法**；老内核和它的操作一行不改。

### 1. 住哪、怎么装

- 新文件 `src/freeform/commands.ts`（肉身）。交出一张登记单 `FREEFORM_REGISTRATION`（名字 `"freeform"`，只有命令，没有规矩、没有表）。document 的标准登记单不动；要用建模命令的人把这一张加在后面。
- 都是上层命令。`api/commands.md` 重新生成，多出 `mesh.*` 一组十二条。

### 2. 每一条的规矩（十二条都一样）

1. **参数里指图元一律用行号**（这样东西自己的表里的行号）。命令把行号翻成内核里的号；翻不出来（不在、死了、不是整数）= 抛，什么都没变。转接要多交出什么查法你定。
2. **长度一律用米**（数据存 SI；表里是微米，换算归转接）。
3. **东西得是一份自由建模的几何**：不是 = 抛。一张几何的表都没有的定义 = 当成空的网格（`mesh.addPrimitive` 靠这一条；写回时把那六列和单位的说明建出来）——转接要补这一条。
4. **老操作自己说不行的**（比如刀的落点不合规、填不出面）= 抛，话里带上它给的原因，什么都没变。
5. **交回新造出来的图元的行号**：`{ points, edges, faces }`（没有的那一类是空的）。工具以后拿它当新的选中。
6. 一条命令单独落定之后 `readMesh` 认得出、`"index"` 的规矩过。

### 3. 十二条

| 命令 | 参数（除了 guid） | 老内核里的 |
|---|---|---|
| `mesh.addPrimitive` | kind、frame（放在哪、朝哪）、size、segments? | `addPrimitive`（kind、frame 的样子照老的） |
| `mesh.transformPoints` | points、xform（照老内核 `Xform` 的样子） | **不经内核**：直接成批写 `point.position` |
| `mesh.extrudeRegion` | faces?、edges?、points?、offset | `extrudeAndOffset` |
| `mesh.cutFace` | face、path（一串落点，照老的 `KnifeStop`） | `knifeCheck` + `knife` |
| `mesh.cutLoop` | edge、cuts?、t? | `loopCuts` |
| `mesh.deleteElements` | points?、edges?、faces?、dissolve? | `deleteSelection` |
| `mesh.insetFaces` | faces、distance | `insetFaces` |
| `mesh.bevelEdges` | edges、width、segments? | `bevelEdges` |
| `mesh.mergePoints` | points、target（"center" / "first" / 一个位置） | `mergeVerts` |
| `mesh.fillFaces` | points?、edges?、faces? | `fillOrBridge`（填、桥接）和 `makeFaceRing`（造面），照老的那条菜单动词的走法 |
| `mesh.setEdgeMarks` | edges、mark（sharp / smooth / soft / hide / seam）、on | 老的标记的规矩（`src/mesh/edge-mark-rules.ts`、保留的列的小函数） |
| `mesh.flipFaces` | faces | `flipFaces` |

`mesh.transformPoints` 不读内核：拖动每帧都跑它，直接写位置最快；点不在 / 死了 = 抛。

### 4. 测试（只钉三类）

- **会让文档不对的**：每条命令经 document 跑一次典型的，落定过、`readMesh` 认得出；和「直接在老内核上跑同一个操作」的副本逐样一样（对拍）。乱写（不在的行号、参数样子不对、老操作说不行）= 被拒、什么都没变。撤销、重做回得去。
- **一条龙**：从一个空的定义起——加方块 → 环切 → 挤出 → 挪点 → 删面 → 存了再开，每一步认得出，存开前后一样。
- **公共的随机走**：十二条命令带着随机的参数掺进去，每一下 `readMesh` 认得出、底座照旧查。
- 守卫：`src/freeform` 之外没有别的新的线的文件 import 老内核。

### 5. 量（一格）

一万张面的网格上，每条命令跑一次多少毫秒；`mesh.transformPoints` 挪全部点多少。

### 这一刀不做、记着的

- 工具、手势、预演的快路、选择；对称；角上的浮点列（贴图坐标）；硬表面。
- 「写回每次把整份从头比一遍」「每条命令重读整个内核」这两处的代价（第二十九刀量的）：不动。

### 补（第三十刀）：测试照 user 11-26 定的来（常驻的只留三样）

第 4 节改成：

- **留进常驻的**：十二条命令带着随机的参数登记进公共的随机乱走（一处，`test/document-walk-kit.ts` 那一套）；一条龙（空的定义起，加方块 → 环切 → 挤出 → 挪点 → 删面 → 存了再开，存开前后一样）并进「存了再开」那一份。
- **只在开发时用、做完不留**：每条命令和「直接在老内核上跑同一个操作」的对拍；乱写被拒；撤销重做。跑过、把数报上来就行，测试文件不提交（或者提交前删掉）。
- 不做故意弄坏。守卫只留一条（`src/freeform` 之外不 import 老内核），现成的。
- **第二十八刀留下的一件并进来（先做）**：十二条 `asset.*` 几何和字节的底层命令现在没有常驻的覆盖。把它们登记进公共的随机乱走；乱走里原来那套测试专用的 `testCols.*`，能换成正式命令的换掉，换不了的（故意乱写的）留着。`test/direct-gesture-guard.test.ts` 留着（它顶的是「写真相只有一个口」，算红线那一类）。

### 补（第二十八刀丙）：不做「把直接写的手势收窄 / 拿掉」，改成「它不出元婴」（统筹 11-26 02:3x）

- user 1.652：「那九十三处测试怎么办？能不能高效的处理它？十分钟内处理完。」
- 统筹看了代码之后定的：那 93 处不改。原来的丙把「写真相只有一个口」理解成「把撤销库里这扇门拿掉 / 收窄」，这才逼着所有测里面几层的测试改走命令。「只有一个口」说的是元婴往外的口（document）：那里本来就没有它，通行证也不出 document（核过 `lib/document/index.ts`）。产品代码这一侧有第二十八刀加的守卫。
- 画的一笔（user 1.630 选的甲）：接画那一站在 document 上加一个窄口，里面开一步、往外只交那一张画的里面。不在撤销库的 core 里认字节的样子（小弟提的那种拦法不用做了）。
- 小弟这边没有要做的。

### 补（第三十刀之前）：把那扇门上的测试收掉——上限 10 分钟，做完不停，直接进第三十刀

> user 1.653：「关键是这些测试都是什么？牛的还有没有价值？为什么要偏偏保它？……会不会旧的测试里面依照一些旧的约定，然后这些旧的约定实际上是基于旧的错的架构，然后他们反而把我们新写的代码给弄污染了。」
> user 1.654：「好，那么花五到十分钟把这个屁股擦完，然后进第三十刀，我给你四十分钟，全做。」
> **统筹改口：上一段「93 处测试不改」作废。** 产品代码里没有人用直接写的手势，它今天留在库里只因为测试在用；这些测试又让里面几层的口每改一次就要跟着改一片。没有理由保它们。

1. **用那扇门的测试，除了第 2 条点名的，删。** 整个文件删，或者只删用到它的那几条，哪个快用哪个。不许为了留下它去改写。被牵连红的内部测试同样处理。
2. 点名留下的：
   - `undo-gestures.test.ts`、`gesture-policy.test.ts`：测的是这扇门自己，不动。
   - 存盘的三份（`catsup-file-format`、`catsup-file-save`、`catsup-file-walk`）：属于「存了再开」。里面那 8 处改成走命令（十二条 `asset.*` 现在有了）；走命令造不出来的那种状态的几条删掉。
   - `kernel-bridge.test.ts`、`mesh-read.test.ts`：第三十刀当开发用的测试留着，**第三十刀收尾时删**。
3. 删之前每个文件看一眼：有没有红线的几条（写的门锁着还写得进去；存盘写坏；撤销重做丢东西），而公共乱走和存盘三份都没盖到。有 = 留下那几条、改成走 document 或命令，施工记录里写一句。拿不准 = 留着，报统筹。
4. 库里这扇门本身这次不动（画的一笔以后要用窄的那一种，到接画那一站在 document 上重新设计）。量的脚本不管。
5. **第三十刀收尾时**把 `direct-gesture-guard` 扩到 `test/`：除了第 2 条头两个文件和它自己，测试里也不许再开这扇门。
6. **老程序的守卫（11-16 之前写的）撞到新的线的代码**：把新的线的目录从那条守卫里排除，不改新代码，施工记录里写一句。今晚 `paint-start-guard` 那一次统筹处理反了，转接已经绕过去的不回头改。
7. 到 10 分钟没弄完：剩下的记一句、并进第三十刀收尾，不停下来报。

**第三十刀：user 批 40 分钟，两批十二条全做。** 次序照「补（第三十刀）」：十二条 `asset.*` 接进公共乱走 → 十二条 `mesh.*` → 一条龙。到点照实报做到哪。

## 第三十一刀（草稿，等 user 定了标【等】的几条再发）：整理——旧测试下架、没人用的机制拿掉

> written 2026-11-26 03:0x by Claude Fable 5.2（Catsup统筹）。user 1.657：「第三十一招刀，我们专门做整理，对那些旧的测试进行系统性整理，把那些有问题的旧的测试全都给下架下线，只留最精简、最重要的测试。然后第二部分是把这些被旧的测试带歪的东西整理出来，让它修。……最怕的就是说会长出很多没有必要的机制。我们好好的精简一下机制。」
> 依据是统筹读代码清点的（只读，没跑测试；as-of 8cba6f0c）。判断「有没有人用」的办法：把每个文件的 import 解析到真文件，从 document、文件库、底层命令、显示、转接、画的包装出发往下走；另查 `src`、`tools`、`scripts`。时间等 user 批。
> **这一刀只删、只改名单，不新写机制，不新写测试。** 每删一样跑一次全套；红的如果是内部的老测试 = 删它，如果是留下名单里的 = 停下来报。

### 甲、整库删（没有任何程序 import，只有测试在用）【等】

| 库 | 行 | 是什么 |
|---|---|---|
| `lib/workpiece` | 2728 | 筑基第一版的工件（11-16 到 11-21） |
| `lib/commands` | 456 | 筑基第一版的命令和手势 |
| `lib/undo-tables` | 3283 | 第 2 集的数据层（11-17），被 `lib/undo` 取代 |
| `lib/gesture-policy` | 113 | 存盘、按键时手势开着怎么办的那张表；照 `lib/commands` 第三段一格不改搬的，没有产品文件 import |

连同：import 它们的测试和夹具（清点时 20 个文件 5049 行：`commands-*`、`workpiece*.test`、`workpiece-knife*`、`workpiece-savepoint`、`undo-tables-*`、`gesture-policy.test`、`display-old-line.ts`、`frozen-workpieces.ts`）、`test/fixtures/workpiece-frozen/`、只为它们存在的守卫和脚本。别的守卫里点到这几个库名字的行跟着删。

### 乙、大刀这一版的测试：留下的名单（别的都删）

- 公共的随机乱走：`document-walk-kit.ts`、`document-walk.test.ts`、`column-sums-kit.ts`、`column-sums-walk.test.ts`、`index-walk.test.ts`，加第三十刀的 `freeform-walk*` 和一条龙。
- 最外面的口：`document.test.ts`、`document-reopen.test.ts`、`command-registry.test.ts`（参数进门查不过 = 什么都没写）、`command-replay.test.ts`（只留「命令清单不过期」；重放那一半随丁 1 删）。
- 存了再开、文件的字节：`catsup-file-kit.ts`、`catsup-file-save/walk/door/format.test.ts`、`binary-layout.test.ts`、`binary-layout-zip64.test.ts`、`node-zip-codec.ts`。
- 撤销重做不丢东西（容器的合同，对着 `WorkpieceComponent` 那个窄的口）：`undo-contract.ts`、`undo-arrays-kit.ts`、`undo-blobs-kit.ts`、`undo-json-kit.ts`、`undo-painting-kit.ts`、`undo.test.ts`（只留合同那一半和核心的撤销重做；钉着内部口的定点删）。
- 显示：`asset-scene-source.test.ts` 暂留到真引擎那一站（到时换成挂在公共乱走上的对照，然后删）。
- 守卫只留按 import 查的：`workpiece-view-imports-guard`、`derived-guard`、`dep-refs-guard`、`binary-layout-guard`、`paint-kernel-guard`、`paint-kernel-surface`。按字眼查的并成一份，只留「下面一层的源码里不出现上面一层的词」那一种，注释不算。
- 夹具：留下的测试还在用的就留，没人用的删。
- 清点时照这个名单：留 30 个文件 7039 行，删 23 个文件约 4400 行（`asset-commands`、`asset-geometry-commands`、`derived*`、`part-commands`、`part-asset-word`、`undo-arrays-index`、`undo-cursors`、`undo-hooks`、`undo-json-in-place`、`undo-json-ports`、`undo-ranged-bytes`、`undo-touch*`、`undo-gestures*`、`kernel-bridge`、`mesh-read`、`ref-walk-kit`……）。

### 丙、老程序的测试（292 个文件 31329 行，含 43 个扫源码的守卫）【等】

这条分支上默认不跑：不挪文件，`par.mjs` 的名单分成两份，老程序的那一份要另给参数才跑。这条分支不改老程序。

### 丁、手势这一层（`lib/undo/gestures.ts`）：document 用到的只有 `begin`、`run`、`mark`、`backTo`、`flush`、`commit`、`cancel`、`calls`、`reopen`

1. 删（元婴里面的接线，统筹定）：`Gesture.preview`、`Gesture.changed`、`Gesture.marks`、`Gesture.reopened`、`Gestures.do`、`Gestures.replay`、`Gestures.busy`。document 自己用 `backTo` + `run` 做了预演和一口气跑完，这几样是照筑基第一版的测试表搬来的平行的一套。
2. 直接写的手势（`direct`、`pass`、`GestureMeta.direct`）【等】：删。画的窄口到接画那一站在 document 上重新设计。`direct-gesture-guard`、两个量的脚本里用到的地方跟着处理。
3. 会话记号（`session`、`topSession`）【等】：user 11-21 定过历史里要给会话做记号；现在 document 的口没接。留着还是这次拿掉，等他说。

### 戊、别的没人用的

1. 成批直接改（`ArrayTable.touch`，连同账里「活着时每次都报」那一路）【等】：没有一条命令在用（挪点的命令用的是普通的写）；测试里 54 处。
2. 数学小库（`lib/exact-math` 832 行 + 测试）【等】：新的线里 7 处直接用引擎自带的数学（`lib/expansion/placement.ts`、`src/workpiece-view/display-geometry.ts`），没有一处从它拿。
3. 小的，统筹定、直接删：`Workpiece.attached`、`RangedBytes` 上只有测试在读的 `ranges` / `lengthBefore`、`lib/expansion` 的 `walkAll`（测试专用）、`src/workpiece-view/mirror.ts`（对账用的假引擎，搬去 `test/`；留下的测试不用它就删）。
4. **不动**（等 user 定「读这一边的边界」时一起定）：`DependencyGraph.closure`、`inventory`、`effectiveProperty`——现在没人用，但属于「各层的解释」那一类。

### 己、名字

命令早已改叫 `asset.remapUsers`；库里面还叫 `repoint` 的函数和文件里的字（产品 4 个文件 16 处）跟着改成 remapUsers。纯改名，统筹定，不用等。（11-26 03:0x 更正：草稿原来写「命令名还是 asset.repoint」是错的。）

### 统筹还没审到的（这一刀不包括）

两个大容器的里面（`lib/undo/json.ts` 1020 行、`arrays.ts` 966 行，只查了对外的口）；出错时的那一套（`FlipError`、`CommitError`、`ListenerError`、`CommandMisuseError` 和它们带的三张清单，看着是照攻击清单长出来的）；文件库和字节库的里面。

### 第三十一刀：发单（user 1.658：「审完之后，三十一刀修这些旧东西的问题，给你三十分钟。」）——上限 30 分钟

user 没有逐条回草稿里标【等】的六条。统筹的读法（已当面告诉 user）：甲、丙、丁 2 照统筹倾向的做；戊 1（成批直接改）、丁 3（会话记号）、戊 2（数学小库）**一样都不动**。

**做的，照这个次序（每一步跑一次全套，绿了提交）**

1. **丙**：`par.mjs` 的名单分成两份，老程序的那一份默认不跑、另给参数才跑；`test-tiers-guard` 跟着改。先做这一步，后面每次全套都快。
2. **甲**：删 `lib/workpiece`、`lib/commands`、`lib/undo-tables`、`lib/gesture-policy`，连同 import 它们的测试和夹具、`test/fixtures/workpiece-frozen/`、只为它们存在的守卫和脚本；别的守卫和户口登记册里点到它们的行跟着删。
3. **乙**：大刀这一版的测试照「留下的名单」收。名单上加一个：`undo-touch-reference.test.ts`（成批直接改这次不动，它的对照先留着）。`exact-math` 的两个测试也留。
4. **丁 1 + 丁 2**：手势这一层删七样没人用的（`preview`、`changed`、`marks`、`reopened`、`do`、`replay`、`busy`）和直接写的手势（`direct`、`pass`、`GestureMeta.direct`）。`direct-gesture-guard` 删。两个量的脚本里用到直接写的：五分钟内能改成走命令就改，不能就删。`command-replay.test.ts` 只留「命令清单不过期」。**`session`、`topSession` 不动。**
5. **戊 3 + 己**：四处小的没人用的口删掉；库里面 `repoint` 的名字改成 remapUsers（纯改名）。
6. 收尾：`npm test`、tsc；施工记录写短，报这几个数的前后——测试文件数、测试条数、每次默认跑的文件数、`lib/` 的行数。

**规矩**

- 只删、只改名单、只改名。不新写机制，不新写测试。
- 删了之后红的：内部的老测试 = 删它；留下名单里的 = 停下来报。
- 删的时候发现产品代码其实在用（统筹清点错了）：那一样不删，报统筹。
- 统筹同时还在审两个大容器的里面、出错时的那一套、文件库的里面；审出来要修的会在头 12 分钟内追加到这一段后面，之后的留到下一刀。
- 到 30 分钟照实报做到哪，停。

**追加（统筹审完剩下三块之后，03:0x；只这一条）**

7. 删 `lib/undo/check.ts`（命令的体检，100 行）：它是照筑基第一版的 `checkCommand` 搬的，产品里没人用，留下的测试也不用，它靠的 `do` / `replay` 这一刀也删了。放在第 4 步里一起做。`show.ts` 表那边还在用，不动。

统筹看过、这一刀不动的：容器里面的几本账（撤销、回到记号、发布、给算出来的表的账）每一本都对得上一条现行的要求；开发检查（`devChecks`）是 user 知道的那一套；文件库对外的口都有人用。出错时「收拾的时候又出错」那一层（`CommitError` / `FlipError` 带的 `suppressed`、`listenerErrors`、`voided`）记进欠账页，以后单独看。

## 第三十二刀：接真引擎——新的线里的东西第一次画到屏幕上（user 1.664 批 45 分钟）

> written 2026-11-26 03:2x by Claude Fable 5.2（Catsup统筹）。统筹读过：`src/minccino/contract/scene-source.ts`、`stream.ts`、`render-provider.ts` 的口；`src/workpiece-view/scene-source.ts` 开头的说明；设计稿 `ai-docs/20261121-render-seam-design.md` 第〇、五节。渲染器 `render3.ts` 和老程序的块提供者只看了有多大、口叫什么，没读里面。说法没跑过，对不上的地方以代码为准、报统筹。

**事实**

- 引擎（`src/minccino`）真正吃的是块流 `StreamProvider`（`contract/stream.ts`）；渲染器 `Renderer3`（`providers/three/render3.ts`）经 `setProvider` 拿它。老程序的实现是 `src/editor/stream-provider.ts`。
- 新的线交出来的是 `SceneSource`（`contract/scene-source.ts`）。现在没有任何真引擎的代码吃它，只有测试里的假引擎。11-21 的设计稿写的是「引擎的实现以后重写」。
- 所以这一刀 = 一个转接：把 `SceneSource` 翻成块流，交给现成的渲染器。**引擎和老程序一行不改。** 它是肉身、过渡的：引擎以后重写成直接拉 `SceneSource`，它就没了。和老内核的转接一个性质。

**造什么**

1. `src/workpiece-view/stream-adapter.ts`（新）：`SceneStreamProvider implements StreamProvider`，构造时拿一个 `SceneSource`。
   - `pull()`：记着上次看到第几号；照 `changedSince` 只重拿要重拿的几何和放置；答 null = 全部重拿。号没变 = 交回上次那一份，什么都不算。
   - 一份几何 → 三角形一块、线一块。块的 `version` 用自己的计数器，重拿过才加；重拿 = 整份重传（`dirty.grown`），不做「只传改过的段」。
   - 位置：`SceneSource` 给的是双精度的米（这份几何自己的坐标），块里是单精度，在这里转。坐标很大时单精度不够的事不在这一刀（设计稿第十六节）。
   - 颜色：新的线还没有材质（user 定的，材质纪元再做）。渲染器的着色器要的颜色属性给一个固定的灰。要哪些属性、叫什么名字，对着 `src/editor/stream-provider.ts` 和着色器看；只对名字，不抄它的结构。
   - 放置：`placements(pool)` 的每个矩阵 → 一个 `Placement`；`slot` 用 `pathOf` 拼出来的稳定的键；`tier` 0。
   - 它只读 `SceneSource`：不认识工件、document、命令。
2. 一个只给开发看的页面（不动 `index.html`，不进产品的入口）：造一个 document（标准登记 + `FREEFORM_REGISTRATION`）→ `AssetSceneSource` → `SceneStreamProvider` → `Renderer3` → 画一帧。相机固定一个斜着看的角度，画风用渲染器缺省的。页面留一个给探针用的口（跑一串命令、再画一帧）。放哪、怎么进 build，照仓里现成的做法，你定，报统筹。
3. 无头截图两张（照仓里现成的探针的办法，一律无头）：① 空的定义里 `mesh.addPrimitive` 一个方块；② 接着环切、挤出一块、挪几个点之后。图放在不进 git 的地方，把路径报统筹（统筹推给 user）。
4. 守卫 #6（新的线往老程序引谁的名单）：转接引 `src/minccino/contract/stream.ts` 的类型、页面引渲染器，这两类统筹先同意，登记进名单和登记册。

**不做**：改引擎、改老程序；材质、贴图、高亮、拾取、淡出、顶点小圆点（设计稿第五节那张账）；界面；量快慢。

**测试（照 11-26 的规矩）**

- 常驻的只加一处，挂在公共的随机乱走上：每次发布之后，一直跟着走的那个转接手里的块和放置，和现造一个新的转接全部重拿的，逐样一样。`AssetSceneSource` 自己的对照（跟着走的假引擎 = 从头重拿的）也挂在同一处。挂上之后 `asset-scene-source.test.ts` 删（它本来就只留到这一站）；`ref-walk-kit`、`source-mirror` 没人用了就删。
- 开发用的随便写，不留进仓。截图不进测试（要显卡）。

**次序**：1 → 2、3（先看到图）→ 测试那一处。到点还看不到图：照实报卡在哪，不为了出图去改引擎。要改引擎才接得上的地方：停下来报。

## 第三十二刀之后的小刀：量经 document 拖动的那条路 + 数学小库接上（user 1.664 批 10 分钟）

第三十二刀做完写一句报统筹，不等回话，接着做这一把；两把都做完再停下细报。

1. **量（先做，只量不改）**：新脚本 `scripts/document-drag-measure.mts`，全程经 document 的口。造一样东西，`asset.addAttribute` 建 `point.position`，`asset.addElements` 加 N 行（N = 1 万、10 万、100 万）。`beginGesture` → `appendCommand("asset.setAttributeValues", 全部行的新位置)` → 60 帧，每帧 `modifyPreviousCommand(同一条命令，换一组值)` + `publishFrame()` → `commitGesture()` → `undo()`。报每帧的中位数，拆成三截（退回记号、重跑这一条、发一帧），再报落定一次、撤销一次。旁边并排放现成的 `table-touch-measure` 在同一台机器上的数（原地写的那条快路）。用底层命令不用 `mesh.transformPoints`，是因为只有点的表 `lib/mesh` 认不出；这里量的是容器和手势这条路的底价。
2. **数学小库接上**：`lib/expansion/placement.ts` 那 2 处（摆放的旋转算矩阵）改成从 `lib/exact-math` 拿。`src/workpiece-view/display-geometry.ts` 那 5 处**不接**【统筹定，已报 user】：它们只算给显卡看的法线和角度，单精度、不进真相，接了每个顶点多花时间。规矩 = 会写进真相、或者命令会拿去算真相的数，用数学小库；只喂显卡的用引擎自带的。不新写守卫。施工记录里记一句：老内核里的操作全用引擎自带的数学，命令算出来的位置现在仍然不保证每台机器每一位一样，要等老内核重写。
3. 到 10 分钟照实报做到哪。

## 写紧一刀：经 document 拖动的那条路（user 1.669 批 15 分钟；第三十二刀之后）

> written 2026-11-26 03:4x by Claude Fable 5.2（Catsup统筹）。user：「拖动这条路写紧同意，就三十二刀之后花十五分钟把它写紧。」和第二十五刀同一类活：不改数据结构，不改契约，不加新的口。

**量出来的（你量的，一百万个点，毫秒 / 帧）**：退回记号 88.91 + 重跑命令 188.81 + 发一帧 11.15 = 290.16；原地写的快路 26.09。

**做什么**：照剖析从大到小把这条路写紧，做到哪算哪。你剖析里的三样是起点：

1. 普通的一批写（`ArrayTable.set`）每一格各记一笔账。行号严格递增时一趟记完，像第二十五刀给 `touch` 做的那样（`noteMany` 那一路能共用就共用，不抄第二份）。
2. 退回记号时把上一帧写的整列放回去的那一截。
3. 命令的参数进门时查形状、抄一份的那一截（数的数组一次抄完，不一个数一个数地查和抄）。

**规矩**

- 交出去的东西逐样不变：发布的清单、三本账、落定封的记录、撤销重做的结果。守卫是现成的容器合同（随机走）和公共乱走；开发时可以另写和笨办法的对照，不留进仓。
- 不动 `touch` 那条快路的对外行为，不动 document 的口，不动命令的登记。
- 每改一处用 `scripts/document-drag-measure.mts` 量一次，三档都报，改前改后并排。
- 为了快要加一张算出来的表、一种新的存法、一个新的口：停下来报，不做。
- 15 分钟到点照实报做到哪、每一截降了多少。

## 第三十三刀：渲染器只认新接口——吃几何的那一段和高亮照新的重写，老的路一条不留（时间等 user 批；统筹估 60 分钟）

> written 2026-11-26 03:5x by Claude Fable 5.2（Catsup统筹）。user 原话：「miccino是渲染引擎啊，这个引擎我们要」「既然我们要保，我觉得不如重写接口」（1.666）；「三十三刀就是把甲和丙都重写下。然后丙的话是说，如果贴图还没做的话，可以先空的」（1.668）；「脑程序不要管，脑程序不要管，我们只接收新接口」（1.669，脑程序 = 老程序）；「恼的怒不要留，不要留任何恼的怒……脑的结构不要有任何 adapt，完全按照新的做」（1.671，= 老的路不要留、老的结构不要适配）；「我们当时写了那么久的 derived data，不就是为了推嘛」（1.670）。
> 统筹读过：两道接口的契约文件、`scene-source.ts` 的说明和 `changedSince`、渲染器的方法表、`render()` 开头和 `syncPools`。高亮那 225 行（`syncMarks` 到 `markMaterial`）只看了方法名。对不上的地方以代码为准、报统筹。

### 一、接口

**内容那一道 `src/minccino/contract/scene-source.ts`（改）**

```ts
export interface SceneSource {
  /** 开一本账：从开账起哪几份几何、哪几份摆放要重拿，记在这本账上。可以开好几本，各记各的。 */
  cursor(): SceneCursor;
  pools(): readonly PoolId[];
  geometry(pool: PoolId): PoolGeometry | null;
  placements(pool: PoolId): PoolPlacements;
  pathOf(pool: PoolId, i: number): string[];
  /** 反查：这条路径（从根下来的部件 GUID）是哪一份几何的第几个摆放。不在 = null。 */
  placementOf(path: readonly string[]): { readonly pool: PoolId; readonly index: number } | null;
}
export interface SceneCursor {
  /** 上一次 take 到现在要重拿的。什么都没变 = 两个空的。null = 全部重拿（开账后的第一次；上游从头重算过）。 */
  take(): SceneDelta | null;
  close(): void;
}
```

- **拿掉**：`revision`、`changedSince`、留着的那段日志和它的字节预算、「隔太久说不清」。这一套是照筑基第一版工件那本带号的日志做的；新的线是「变了推一句，谁晚点看就开一本账」，这一步跟上。
- `PoolGeometry.tris` 加 `face: Int32Array`（每个三角形来自哪张面的行号）；`lines` 加 `edge: Int32Array`（每段线来自哪条边的行号）。
- 材质：只有现成的 `groups`（按面上的材质槽号分的段）。**不加**问材质的口，等材质纪元；贴图和画跟着材质进来。
- 包围球、双精度转单精度、线画成细线还是粗线、没有材质时的颜色：归引擎，不进这道接口。

**每帧那一道 `src/minccino/contract/render-provider.ts`（改）**

```ts
/** 改画的段：哪一份几何的第几个摆放上，哪几张面 / 哪几条边换一个材质槽画。rows 不给 = 这个摆放上的全部。 */
export interface Mark { readonly pool: PoolId; readonly index: number; readonly domain: "face" | "edge"; readonly rows?: ArrayLike<number>; readonly material: FaceSlot | LineSlot }
// FrameInput：marks 照旧每帧现给（新的 Mark）；加 front?: () => readonly { pool: PoolId; index: number }[]（共面时赢的那几个摆放；不给 = 都一样）
// RenderProvider：setSource(src: SceneSource | null) 取代 setProvider
```

变淡 = 整个摆放的一条 `Mark`（`faceDim` / `edgeDim`，不给 rows）。`front` 和变淡这一刀界面都不给（等处境和选择那一刀），渲染器照接口接住就行。

### 二、删（老的路一条不留）

- `src/minccino/contract/stream.ts` 整个；渲染器里 `setProvider`、吃块的 `syncPools` / `uploadFaces` / `uploadLines`、老的 `Mark` 指法。
- 贴图材质和画挂在老格式上的那些：渲染器里的 `textureFor` / `texMatFor` / 贴图槽 / 活的图 / `paintGl` / `resetPaintState` / `offscreenGpu` / `live*` / `onTextureReady`，连同 `providers/three/live-image.ts`、`offscreen-gpu-gl.ts`、`contract/offscreen-gpu.ts`。它们的喂法全是老结构；材质纪元和接画那一站照新的重做（要参考去 git 里看）。**【统筹的读法，已单独告诉 user；他说留就不删这三个文件】**
- `src/workpiece-view/stream-adapter.ts`（过渡的转接）。
- 老程序从这条分支的编译里拿出去：`tsconfig` 排除编不过的老目录，文件不删。新的线够得着的老文件必须留在编译里（`src/mesh`、`src/attr`、`src/kernel` 里被引到的、`src/paint/kernel`、`src/format/triangulate.ts`、`src/minccino`）。排除了哪些目录写进施工记录。`scripts/build.sh` 和老程序的页面不管。
- `test/run-old.mjs` 那份名单停用（`--old` 说一句老程序在这条分支上不编译了）。引擎自己的四个测试（`minccino-guard`、`minccino-vocabulary`、`minccino-preset`、`minccino-material`）挪进默认名单：过得了的留，过不了的报统筹，不为了让它过去改引擎。

### 三、写

1. 显示那一层 `src/workpiece-view/scene-source.ts`：号和日志换成账（每本开着的账 = 几何要重拿的一组 + 摆放要重拿的一组 + 一个「全部」的记号）；`placementOf`。`display-geometry.ts` 交出 `face`、`edge` 两个对照。
2. 渲染器 `src/minccino/providers/three/`：`setSource` 开一本账；每帧取账，null = 全部重拿。逐份拿几何上传（双精度转单精度；面的颜色用缺省的灰；线照当前的线稿设定出细线或粗线，线稿设定换了 = 线全部重拿）；逐份拿摆放设矩阵；包围球自己算。显卡画面丢了、换了源 = 当成全部重拿。新代码放新文件还是留在 `render3.ts`，你定。
3. 高亮：照新的 `Mark`。行号换成顶点段靠 `face` / `edge` 对照（反过来的表只在有人指到那一份时建，那一份重拿时作废）；之后「踢掉再画」的做法照旧。指着不在的行、不在的摆放 = 当没有，不抛。
4. 开发页改用 `setSource`。截图三张：方块；环切 + 挤出 + 挪点；第三张 = 第二张上选中顶上一张面和一条边。

### 四、测试（照 11-26 的规矩）

- 常驻只加一处，挂在公共乱走上：一直跟着账走的假引擎（`test/source-mirror.ts` 改成开账）手里的几何和摆放 = 现开一本账全部重拿的。挂上之后 `asset-scene-source.test.ts` 删；`ref-walk-kit` 没人用就删。
- 渲染器没有无头能跑的测试（要显卡）：三张截图是验收，不进测试。开发用的不留。

### 五、次序，和停

① 接口 + 显示那一层的账 + 乱走上的对照 → ② 渲染器吃几何 + 删老的路 + 老程序出编译 + 前两张图 → ③ 高亮 + 第三张图。到点照实报做到哪一步。

要动画风、后处理、辅助几何、头显、网格、截图、预算这些和几何从哪来无关的部分才接得上：停下来报，不自己改。

### 补（第三十三刀）：user 批 45 分钟；贴图和画的三个显卡文件隔离，不删

- user 1.673：「好，给四十五分钟。然后贴图的话和显卡文件，你先隔离起来，到时候可以参考。」
- **时间 45 分钟**（统筹估的是 60）。照第五节的次序做，到点照实报做到哪一步；高亮那一步没做完就停在那里，不赶。
- 第二节第 2 条改成：`providers/three/live-image.ts`、`providers/three/offscreen-gpu-gl.ts`、`contract/offscreen-gpu.ts` **不删，隔离**——挪出引擎的源码目录，放到一个不参加编译的参考目录里（仓里有现成的放法就照现成的；没有就新开 `reference/minccino-texture-paint/`，加进 `tsconfig` 的 exclude），带一页说明：从哪个提交挪来的、三个文件各管什么、渲染器里原来接它们的是哪几个方法（那几个方法照旧从渲染器里删，要看去那个提交里看）。它们依赖的老类型（`TextureRef`、`LiveImage`、`ChangedCells`、`MaterialRef`）跟着放进同一个目录，不留在引擎里。
- 引擎开一本账、画的时候取：user 1.672 同意了。
- **内存里不留（user 1.674：「显卡上有一份……没有这个是最好的」）**：顶点数据传上显卡之后，渲染器这边的数组放掉（three 的属性默认会一直拿着数组，上传之后要放）。包围球在上传那一下算好。`face` / `edge` 两个对照比顶点小得多：留着，还是高亮指到那一份时再向上游要一遍，你定，报统筹。显示那一层照旧现算、交出去不留。

## 小刀：脏归算出来的表——摆放的变动改成开账，显示那一层不被推（user 1.680 批 15 分钟；排在第三十三刀之后）

> written 2026-11-26 04:0x by Claude Fable 5.2（Catsup统筹）。user：「专门一个同步点，我觉得这个思路不错」「脏不脏应该跟归 derived data」（1.678）；「好，批准。十五分钟。」（1.680，批的是 document 上那个口的改动）。
> 统筹读过：`lib/expansion/place-changes.ts` 全文、`place-book.ts` 开头、`lib/document/index.ts` 里接它的三处、`src/workpiece-view/scene-source.ts` 攒账那一节的位置。第三十三刀做完写一句报统筹，不等回话，接着做这一把；两把都做完再停下细报。

**现在**：`PlaceChanges` 每次发布被叫一次（`src.onChanges`），当场补账、把攒下的边推给 `onSettled` 的人；显示那一层被推之后当场算出「哪几份要重拿」，记进引擎开的账。写的那条路上，这两处都在干活。

**改成**：谁都不在发布时干活。引擎到同步点取账，那一刻才一路补上来。

1. **`PlaceChanges`（`lib/expansion/place-changes.ts`）**
   - 拿掉：听发布（`src.onChanges`、`#published`）、`onSettled`、`#fns`、`#tell`、`Settled` 这个类型。`PlaceSource` 不再要 `onChanges`。
   - 加：`cursor(): PlaceCursor`，`PlaceCursor = { take(): readonly PlaceEdge[] | null; close(): void }`。每本开着的账自己攒一组边（一对只记一次）和一个「全部」的记号。
   - `take()`：先补账（现成的 `#d.fresh()`；补账时冒出来的每条边记进**每一本**开着的账），再交这本账攒下的、清掉。null = 全部重来（开账后的第一次；从头重算过）。没变 = 空的。
   - `rebuild()`、补账坏了从头重算：每本开着的账立「全部」。重算也坏：`take()` 原样往外抛（错落在画的那一头，不在发布里）。
   - `snapshot()` / `scratch()` / `fault` / `loadBearing` 不变；它照旧在算出来的表的名单上。没有开着的账时补账照做（拍照要用），边不攒。
2. **document（契约，user 批了）**：`placeChanges: { onSettled(fn) }` 换成 `placeChanges: { cursor(): PlaceCursor }`。登记单拿到的 `TableSource` 照旧。
3. **显示那一层（`src/workpiece-view/scene-source.ts`）**
   - 构造时不再订阅任何东西。要的是：读的面、开工件的账的口（`cursor(want)`）、部件的读法、`places: { cursor(): PlaceCursor }`、根、眼睛。
   - `cursor()`：这本账底下开两本——工件的账（只要它读的那几样：表、说明、它读的那几处 JSON）和摆放的账。
   - `take()`：开账后的第一次 = 把底下两本取掉、交 null。之后 = 取底下两本，照原来 `#settled` 用的那张表翻成几何一组、摆放一组（`AssetChange` 换成 `AssetTouched`：整张 / 行有增删 / 写过哪几列，信息够）；摆放的账交 null = 交 null。
   - 它自己留着的只有：开着的那几本账（各带一个「眼睛变了」的记号）。原来「攒账」那一节整段拿掉。
   - `close()` 把底下两本一起关。
4. **意思上变了的一处，写进文件开头**：引擎取账看到的是取的那一刻写到哪算哪，不再等发布。工具照旧在让出之前把这一帧要写的写完。
5. **测试**：不加新的。公共乱走上现成的那一处（跟着账走的假引擎 = 现开一本账全部重拿的）就是它的守卫；确认手势开着、还没发布的时候那一处也在比。`PlaceChanges` 的拍照对拍照旧。
6. 到 15 分钟照实报。量不做。

### 补（小刀：脏归算出来的表）：只换机制，外面看到的行为一样不变（统筹 11-26 04:1x 改；user 1.681 指出原来那两处「看起来也不是好事」）

上面第 1 条里「重算也坏：`take()` 原样往外抛」和第 4 条「引擎取账看到的是取的那一刻写到哪算哪，不再等发布」**作废**，是统筹写错的。改成：

- **发布这道闸门留着。** 显示那一层听发布，但只立一个记号（每本开着的账一个，不算任何东西）。引擎 `take()`：开账后的第一次交 null；之后没有这个记号 = 交「没变」（两个空的），底下两本账不取、留着；有记号 = 清掉记号，取底下两本、翻。所以画面什么时候动和现在一样：只在发布之后。
- **表坏了照现在的做法收拾，不往画的那一头抛。** `PlaceCursor.take()`：补账坏了、从头重算成了 = 交 null（全部重来）；重算也坏 = 也交 null，错照旧记在这张表的 `fault` 上。现在 `#published` 里就是这么做的（交两个 null、不往外抛），搬到 `take()` 里意思不变。
- 文件开头写的那句改成：发布时这一层只立记号；翻账在引擎取账的那一刻。

## 第三十四刀：拾取——重新做，照老规矩的意思，用新的东西（user 1.688 批 40 分钟）

> written 2026-11-26 04:3x by Claude Fable 5.2（Catsup统筹）。user：「拾取本身重新做可以参考老代码，但是用新的东西」（1.686，语音里说成「实体本身」「脑代码」，1.687 更正）；「不要留任何老的路……老的结构不要有任何 adapt，完全按照新的做」（1.671）；「三十四刀给四十分钟」（1.688）。
> 统筹读过：`src/editor/pointer-frame.ts` 全文、`src/editor/pick.ts` 的 `occlusionTest` 和 `pickEntity`、各文件 import 了谁、`camera.ts` 对外的口。`screen-index.ts`、`marquee.ts`、`solver.ts` 没读里面。这一刀是肉身：这里错了，文档还是对的。

**做什么**：屏幕上一个位置 → 哪一个摆放上的哪张面 / 哪条边 / 哪个点。读的是新的线自己的东西（走法、认得出的网格、显示几何），不读、不适配老的合成视图和老内核的编号。

### 一、原样搬（它们不认识老结构，是数学和 user 定过的规矩）

- `src/editor/pointer-frame.ts`（指针的度量，user 2026-09-08 定的：桌面的单位 = 视场角的八百分之一，头显 = 度；没有虚拟屏）和 `src/editor/camera.ts`（相机的数学，`OrbitCamera` 实现指针的度量）用 `git mv` 搬到新目录 `src/view/`，意思一个字不改；它们借的向量小函数（`src/kernel/geom.ts`）照旧引，进守卫 #6 的名单。头显那一份（`xr-pointer-frame.ts`）不搬。
- 开发页的手写相机换成 `OrbitCamera`。

### 二、新写 `src/pick/index.ts`

```ts
export interface PickHit {
  readonly path: readonly string[];        // 从根下来的部件 GUID（和 placementOf 的路径同一种）
  readonly asset: Guid;                     // 哪一份几何
  readonly domain: "point" | "edge" | "face";
  readonly row: number;                     // 那一份几何自己表里的行号
  readonly at: Vec3;                        // 点中的地方，世界坐标，米
  readonly locked: boolean;                 // 这个物体一路传下来是不是锁着（选不选由上面定）
}
export interface PickOptions {
  readonly tolerance: number;               // 边的容差，本帧的量纲
  readonly pointTolerance?: number;         // 点自己的半径；不给 = tolerance
  readonly kinds?: { readonly points?: boolean; readonly edges?: boolean; readonly faces?: boolean };
  readonly xray?: boolean;
}
export function pickAt(reader: AssetReader, root: Guid, pf: PointerFrame, vp: Viewport, x: number, y: number, opts: PickOptions): PickHit | null;
```

数据从哪来：物体 = `walk`；一份几何的三角形和线 = `displayGeometry`（`tris.face`、`lines.edge` 已经带着行号；**切三角形只许这一份**，所以点得中的 = 画出来的）；点 = 那一份的 `point.position` 活着的行；点、边挨着哪几张面 = 角的表。每点一下现读现算，不留任何东西。

### 三、带过来的规矩（每一条的出处；意思照老的，代码不抄）

| 规矩 | 出处 | 这一刀 |
|---|---|---|
| 量距离只经指针的度量，不看屏幕坐标 | user 09-08 | 留 |
| 点 > 边 > 面。点、边取容差之内度量上最近的；面取沿射线最近的 | 老的 `pickEntity` | 留 |
| 点、边只在看得见的时候参赛：被前面的面挡住的不算 | user 09-07「有时候选择会选到面后面的东西」 | 留 |
| 一个点不被自己挨着的面挡；边上的点不被这条边两侧的面挡（按挨着判，不按贴不贴在平面上判） | user 10-27「有些侧面的点选不中」 | 留 |
| X 光 = 永远不挡；X 光时只拾点和边，不拾面 | user 10-29 | 留 |
| 点 / 边 / 面三个开关，关掉的那一级不参赛，下一级顶上 | user 10-28 | 留 |
| 点自己的半径可以单给 | 自由建模那个 14 像素的常量 | 留成参数；常量到工具那一站再接 |
| 藏着的物体不参赛、也不挡后面的 | 新的线的走法里 `hidden` 的意思 | 新加 |
| 屏幕上的索引（只看指针附近的候选） | 性能用的算出来的数据 | **不带**。先做对的；要加先报统筹和 user |
| 对这一次拾取透明的面和边（跳过这一下动作新生的） | N / T 那条 | 不带，到工具那一站 |
| 折线点不中、软边看情况可不可拾 | 硬表面的折缝；平滑边 | 不带。这一刀边一律可拾；软边跟处境走，第三十五刀定 |
| 面心的小点 | user 10-29 说先关着 | 不带 |
| 框选、套索 | `marquee.ts` | 不带，第三十五刀 |

### 四、看得见的

开发页给探针加一个口：在一个屏幕位置点一下 → 交回 `PickHit` → 用 `placementOf(path)` 换成标记画出来。截图三张：点中一张面；点中一条边；点中一个点（点没有标记可画，图上用辅助几何画一个小方块，或者只在探针的输出里报，你定）。

### 五、测试（照 11-26 的规矩）

- 常驻只加一处，挂公共乱走：随机挑一个摆着的、认得出的网格体的一张活着的面，从它中心沿法线退出去一段、朝中心看，`pickAt` 必须交回一张面，而且点中的地方不比那张面的中心更远（挑的那张自己，或者挡在它前面的）。
- 开发用的随便写，不留进仓。
- 量一次、只报不改：一万张面的东西上点一下多少毫秒。

### 六、不做

吸附和推理引擎（`solver.ts`）；处境（哪些能选）；选区存哪；高亮悬停；头显。到点照实报做到哪。要改元婴里的口、要加算出来的数据才做得下去：停下来报。

## 小刀：四样解释各挂一处对照（user 1.690 批 10 分钟；第三十四刀之后）

> written 2026-11-26 04:3x by Claude Fable 5.2（Catsup统筹）。user：「什么算一个引用？什么算一个部件？部件盖过之后的覆盖原理，还有物体怎么一个个展开？这个可以是契约。」「这一层我建议是放在元婴里面，因为它也是在免疫系统里面有正确性的要求。」（1.684、1.685）；「式样解释各挂一个对照，可以三十四刀结束了之后花十分钟做。」（1.690）。第三十四刀做完写一句报统筹，不等回话接着做这一把；两把都做完再停下细报。

**为什么**：这四样现在只有间接的对照看着（依赖图、部件图、显示的拍照对拍，两边用的是同一份定义，定义错了一起错）；`effectiveProperty` 没有人调、没有测试。

**做什么**：在公共乱走上给四样各挂一处「和笨办法比」。笨办法写在测试这一边的一个夹具文件里，**照契约页「各层的解释」那一节和各自文件开头的话自己写，不调被测的那一份、也不调它底下的小函数**。

| 哪一样 | 被测的 | 笨办法比什么 |
|---|---|---|
| 什么算一个引用 | `eachRefIn` | 随机挑一样东西，自己递归数它 JSON 里的引用（头三个保留的键不算），目标和次数一样 |
| 什么算一个认得出的部件 | `partsOf` | 随机挑一个主人，自己读它的 `parts`：认得出时每一项一样；认不出时两边都说认不出 |
| 部件盖过之后的值 | `effectiveProperty` | 随机挑一个部件和一个 property 名字（有盖的、没盖的、主人认不出的都要碰到）：盖了用部件的，没盖用它摆的那个东西自己的 |
| 物体怎么展开 | `walk` | 自己写的递归展开，比展开出来的每一个物体：深度、主人、部件、摆的是谁、矩阵、藏着、锁着、层、不在了、转圈了，先后也一样。单个部件的摆放读成矩阵可以用 `placement.ts` 那一处（它不在这四样里）；往下乘、往下传自己写 |

**规矩**

- 两边对不上：停下来报统筹，说清是哪一边照着哪句话。不自己改被测的那一份，也不改笨办法去凑。
- 每一处挂上之后把被测的那一份弄坏一下，确认会红（这是新加的看守，照规矩做一次）。
- 乱走现在要是碰不到某一种情况（比如带 property 覆盖的部件、转圈的摆放），照实报「没碰到」，不为它新造一套命令。
- 10 分钟到点照实报做到第几样。

## 第三十五刀：选区、现在在哪一层、编辑器场景（user 批 45 分钟）

> written 2026-11-26 04:4x by Claude Fable 5.2（Catsup统筹）。做完写一句报统筹；施工单最后要是已经有「第三十六刀」那一节，不等回话接着做（user 1.697：「按顺序做。落完第三十六刀，停下来等我。」），没有就停下等。

**user 定的（原话在总账 1.691 到 1.697）**

- 图元的选区 = 图元表上的一列，叫 `select`（「这个就确实是 blend 的做法」）。
- 部件的选区照 Blender：记在视图层上，不记在部件身上（「记在部件上确实有问题」）。这一条换掉 11-21 的「部件的选区按它们所在的定义记」。
- 加一种东西叫**编辑器场景**（和游戏里的场景分开）：管视图层、选中了哪些物体、编辑器的相机。「现在在哪一层」要存。
- 名字：`editor_scenes`、`root`、`view_layer`、`active_path`、`selected`、`active`。（04:5x 改：`editor_camera` 从这里拿掉，见下面相机那一条。）对 user 说「选区」，不说「选择」；不说「处境」，说「现在在哪一层」。
- 早先定过、照旧有效（总账 1.390、1.434、1.435、1.437）：选区算看法——不算改过、锁着也能选、进撤销、进文件、抄的时候照带。

**数据长什么样**

```jsonc
// 一样东西，类型 editor_scenes；主文件 editor_scene.json；不带几何、不带内容
{
  "root": { "ref": "<根定义的 GUID>" },        // 内容：换根算改过
  "view_layer": {                                // 不算改过的地方（整个键）
    "active_path": ["<部件的 guid>", "..."],    // 现在进到哪一层；[] = 在根这一层
    "selected": [["<部件的 guid>", "..."]],     // 选中的部件；每个是一条从根下来的路
    "active": null                               // 活动的那一个（最后选上的那条路）；没有 = null
  }
}
```

- 路 = `walk` 交的路、`PickHit.path`、`SceneSource.pathOf` 的那一种（从根下来的一串部件 guid）。路里的 guid 是普通的串，不是引用；路可以断（部件删了），**读的时候断了的当没选，不清、不修**。
- **编辑器的相机不在这样东西身上**（04:5x 改；user 1.699：「它是视图的东西，是 Workbench，不是 Workpiece。Workbench 不算不进取消，只是保存的时候随手挠」；早先 1.273、1.386：工作台归壳、是一个登记处、存盘时壳递给装包的函数、不进工件、不能撤销、不标脏）。相机是工作台里按编辑器场景记的一个键（名字 editor camera）。这一刀不碰它：不给它留格子，不登记进不算改过的清单。
- 视图层只有一个，也不会为了分层渲染变成好几个（user 1.698：渲染归层管；四视图也归一个编辑器相机管）。它管的就是「选了什么、现在在哪一层」。
- 图元的选区：定义的几何的 `point`、`edge`、`face` 三张表各一列 `select`：一个字节的整数（表支持的最小的整数类型；没有合适的报我），宽 1，~~不可以空着，0 = 没选、1 = 选中~~，不算改过。**（11-26 第四十刀审地基时更正：这一列可以空着；选中 = 有、并且是 1；没选 = 空着，不存 0。user 定过「表里没有默认数」，统筹当时定成不可以空着是定错了。）****第一次要选的时候才加这一列（填 0）；没有这一列 = 这张表里没有选中的。** 这一刀不动 `lib/mesh` 认不认得出一张网格的判法。
- 【统筹】不算改过的地方的清单：`definitions` 的 `point.select`、`edge.select`、`face.select`；`editor_scenes` 的 `view_layer`。写成一份 `STANDARD_UNSTAMPED`，放在 `lib/document/standard.ts`，和 `STANDARD_REGISTRATIONS` 并排；开文档的人照它给。

**这一刀不加命令。** 选、取消选、进出层级，全部用现成的底层命令写：`asset.addAttribute`、`asset.setAttributeValues`、`asset.setPropertyValues`。加命令是加口子，要 user 批；做的时候发现现成的命令写不了这几处，停下来报，不自己加。

**要做的**

1. **文件库**：`TYPES` 加 `editor_scenes`；`CONTRACT` 11 → 12；**不算改过的列照写进文件**（现在 `writeGeometry` 把它们跳过了，和 user 定的「选区进文件」对不上；读回来照普通的列读）。施工记录里当时跳过要是另有理由，停下来报。`asset.copy`、`asset.shallowCopy` 带不带 `select`：要带（user 1.437「抄的时候看法一视同仁」）；现在不带 = 报我。
2. **读的那一头**（新的小库 `lib/editor-scene/index.ts`，只读，不登记命令、不建表）：

   ```ts
   export interface EditorScene { readonly root: Guid; readonly activePath: readonly string[]; readonly selected: readonly (readonly string[])[]; readonly active: readonly string[] | null }
   /** 不在、类型不对、样子认不出 = null（照 partsOf 的做法：不修、不补）。 */
   export function readEditorScene(reader: AssetReader, scene: Guid): EditorScene | null;
   /** 这条路走到的那样东西；[] = root 自己；断了 = null。只用 partsOf 一步一步走。 */
   export function assetAtPath(reader: AssetReader, root: Guid, path: readonly string[]): Guid | null;
   /** select 列里是 1 的活着的行（照行号排）；没有这一列 = []。 */
   export function selectedElements(reader: AssetReader, asset: Guid, domain: "point" | "edge" | "face"): number[];
   ```

3. **把一下点击变成命令调用**（`src/select/index.ts`；纯函数，只交「名字 + 参数」的清单，不自己开手势、不写数据）：

   ```ts
   export type SelectMode = "replace" | "toggle";
   export function clickCalls(reader: AssetReader, scene: Guid, hit: PickHit | null, mode: SelectMode): readonly Call[];
   export function enterCalls(reader: AssetReader, scene: Guid, path: readonly string[]): readonly Call[];   // active_path = path；走不通 = 抛
   export function exitCalls(reader: AssetReader, scene: Guid): readonly Call[];                             // 去掉最后一段；已经在根 = 空的
   ```

   - 点中的东西相对「现在这一层」分三种：它的路等于 `active_path` = 这一层自己的图元 → 写那样东西的 `select` 列；它的路比 `active_path` 长 = 这一层的直属部件底下 → 写 `view_layer.selected`，选的是「`active_path` 加一段」那条路，`active` 跟着换；别的（在这一层外面）或者没点中 = 空处。
   - `replace`：先清掉这一层的选区（这一层那样东西三张表里选中的行、`selected` 里这一层的直属部件），再选点中的；点在空处 = 只清。`toggle`：点中的那一个反过来；点在空处 = 什么都不做。
   - 别的层的选区不碰（user：进出不同层级之后，之前那一层的选区还在）。
   - 框选、套索、选成环、「点 / 边 / 面」的开关都不在这一刀。
4. **画出来**（`src/workpiece-view/`）：照数据算标记，每次发布之后重算一次：
   - 这一层自己的图元：只标在 `active_path` 对着的那一份摆放上（同一个定义摆在别处的那几份，几何跟着变，不标）。面、边用第三十三刀现成的高亮槽，`rows` 给选中的行。点：`Mark` 没有点这一种，这一刀交一份「哪一份摆放、哪些行」的清单，开发页照第三十四刀的办法盖小方块；渲染器里画点等工具的底座那一刀。
   - 选中的部件：它底下的每一份摆放整份标上。
5. **开发页**：根从编辑器场景读，不再写死；点一下 = `pickAt` → `clickCalls` → 一个手势落定 → 高亮从数据来。加能叫到的口：选（两种方式）、进、出、撤销。
6. **老内核的桥**：`select` 这一列不进老内核。十二条 `mesh.*` 跑完之后：留下来的行原值不动，新加的行 = 0。做不到 = 停下来报，不改老内核。

**测试（常驻的只这几样，都挂在现成的地方）**

- 公共乱走照 `STANDARD_UNSTAMPED` 开文档，并且挑得到 `select` 列和 `view_layer`。
- 存了再开：`select` 列和编辑器场景原样回来。
- 红线：只写了不算改过的地方的一步，那样东西的戳不变；修改锁锁着时，加 `select` 列、写 `select`、写 `view_layer` 都写得进，别的照旧写不进。这一道新看守弄坏一次确认会红。
- 顺手（收你小刀的报告）：乱走里 `part.setProperty` 改成从真有的部件里挑，并且会写 `transform`、`display.hidden`、`edit.locked`、`display.layer`，让「覆盖」和「往下传」的对照碰得到；报各碰到多少次。对照红了 = 停下来报，不改哪一边去凑。

**图**（`scripts/engine-view/out/`，接着第三十四刀的号）：① 根这一层选两张面（第二张用 toggle）；② 根这一层点中一个子部件（整份高亮）；③ 进到子部件里选一张面；④ 退出来（部件的选中还在）再进去（面的选中还在）；⑤ 一路撤销回到 ①。

**停下来问的**：锁着时这几处过不了门；要改 `lib/undo`、`lib/asset-workpiece`、`lib/document` 对外的口；现成的底层命令写不了这几处；桥对不上行。

**报**：三句（做了什么；测试——你跑的；和这一页不一样的地方）+ 图的路径 + 一个数：一万张面的东西上全选一下多少毫秒。

## 第三十六刀：吸附和对齐（user 批 60 分钟；做完停下，等 user）

> written 2026-11-26 04:5x by Claude Fable 5.2（Catsup统筹）。读的是老程序的 `src/editor/solver.ts`、`tools/mesh-snap.ts`、`src/scene/world-view.ts` 的读接口，和 11-23 的留档 `ai-docs/20261123-snap-engine-data-needs.md`。老文件一行不改、不删，留着当参考（清点旧代码那一步一起处理）。

**user 定的（总账 1.692、1.695；原话在那里）**

- 自由建模和硬表面是**两个对齐的逻辑，两个系统**，不合成一台。
- 每一种几何交一份很平的「能吸的样子」，两个系统读同一份。
- 不平的面、挡没挡住，按三角形算。
- 参考线、参考点、圆这些，现在不做，留着位置，等它们回来一起接。
- 硬表面那一套现在没人用，顺便一口气做。
- 规则照抄：「基本上都是规则照抄和机械翻译」。**这一刀不改任何一条吸附的规则、不改任何一个常数。**

**新的线里放哪**

```
src/snap/
  shape.ts        能吸的样子（一样东西一份，本地坐标；现算，不留）
  world.ts        把场景里看得见的每一份摆放排成一份（世界坐标要用时现乘）
  align/          硬表面的对齐引擎
    solve.ts      判断：给目标清单和指针，挑出赢的那个点 —— 原样搬
    targets.ts    从 world 长出目标清单 —— 照新的数据重写
    occlusion.ts  挡没挡住、线上被挡的那几段 —— 按三角形重写
    plane.ts      挑画在哪个平面上 —— 判断原样，读几何的地方重写
  freeform.ts     自由建模的吸附：点（含原点）> 线（边、三根轴）> 面 —— 规则原样，读几何的地方重写
  increments.ts / intent.ts / hysteresis.ts   整格整角、意图门、防抖 —— 原样搬
```

**一、能吸的样子**

```ts
// src/snap/shape.ts
export interface ElementRef { readonly asset: Guid; readonly domain: "point" | "edge" | "face"; readonly row: number }   // 来历：哪样东西、哪种图元、哪一行
export interface SnapShape {
  readonly asset: Guid;
  readonly points:   { readonly count: number; readonly position: Float64Array /* 米，xyz */; readonly row: Int32Array };
  readonly segments: { readonly count: number; readonly ends: Int32Array /* 两头各是第几个 points */; readonly row: Int32Array };
  readonly faces:    { readonly count: number; readonly loopStart: Int32Array; readonly loop: Int32Array /* 一圈各是第几个 points */;
                       readonly plane: Float64Array /* 法向 xyz + 距离，一张 4 个数 */; readonly planar: Uint8Array /* 这一圈点都在这张平面上（容差 coplanarTol）= 1 */;
                       readonly row: Int32Array };
  readonly tris:     { readonly count: number; readonly corners: Int32Array /* 三个角各是第几个 points */; readonly face: Int32Array /* 属于第几张 faces */ };
  readonly coplanarTol: number;   // 多近算在同一个平面上（米）；照老的那把尺
}
/** 这样东西的几何认不出、或者它这一种几何还不会交 = null。按 definition_type 分发；现在只有 mesh 一种会交。 */
export function snapShapeOf(reader: AssetReader, asset: Guid): SnapShape | null;
```

- 藏着的图元不进这一份（老的：藏着的不当目标、也不挡）。补出来的边（显示几何里 `edge = -1` 的）不进 `segments`。
- 三角形和拾取、渲染是同一份切法（`displayGeometry`），不另切。
- 表里的「第几个」只在这一份里有意思，不出这个文件夹；往外说哪一个图元，一律用 `ElementRef`（老的类型里凡是内核编号的地方都换成它，要说哪一份摆放时再加上路）。
- 洞、圆心现在没有东西会填，不加这两栏；硬表面那种几何回来时再加。
- **不留**：每问一次现算。屏幕索引不做。要留一份算好的 = 为了快加数据，得先报统筹和 user。

```ts
// src/snap/world.ts
export interface SnapPart { readonly path: readonly string[]; readonly shape: SnapShape; readonly matrix: Float64Array;
                            readonly tier: 0 | 1 | 2 /* 相对现在这一层：0 自己；1 父母、孩子、父母的孩子；2 别的 —— 老的 tierOf 的意思 */ }
export interface SnapWorld { readonly parts: readonly SnapPart[]; readonly frame: { readonly origin: Pt3; readonly x: Pt3; readonly y: Pt3; readonly z: Pt3 } /* 现在这一层的原点和三根轴 */ }
/** 走 walk：藏着的、不在的不进，转圈的不往下；同一样东西的 shape 一次调用里只算一次。 */
export function snapWorldOf(reader: AssetReader, root: Guid, activePath: readonly string[]): SnapWorld;
```

**二、硬表面的对齐引擎（`src/snap/align/`）**

- **原样搬**（和老文件比，只许动 import 和类型名；报两边的行数）：`solvePoint`、`intersect1D`、`Constraint` / `Locus` / `ConTag` / `ToolTarget`、`RANK`、`EPS` / `frameEps` / `epsScale`、`TIER_EPS` / `TIER_DIST`、`carrierIntersect`、`lineFaceIntervals`、挑平面那一半里不读几何的（`mkAxisPlane`、`inferAxisByDirection`、`grazing`、`pickByFacing`、`axisPlane`、`cameraPlane`、`resolvePlane` 和 `resolveRectPlane` 的裁决次序）。`ConTag.kind` 一个不少，没数据的那几种也留着。
- **照新的数据重写**（意思照老的逐条对，下面每条老文件里都有一段）：
  1. 端点：每个点；手里的不算。
  2. 中点、边上：每条线段；手里的点只是把一条旧边切开时，两侧并回一条（`edgeTargets` 的并链，那一段的注释写着为什么）；链的两头有一头在手里 = 整条不算。
  3. 原点；从锚点、原点、充能过的点出发的三根轴线（斜面上再加面里的两个方向）；`lines: false` 时不出。
  4. 轴 × 面、轴 × 边。**轴 × 面只对平的面出。**
  5. 面 × 面的交线，裁到两张面的范围里。**只对平的面出。** 手里的面不出。
  6. 充能过的边的延长线，和它跟附近的边、别的延长线的交点。
  7. 工具自带的目标、透视点、画面平面兜底：原样。
  8. **现在不出、位置留着**：参考点、参考线、参考圆、参考球、格点、圆心。`targets.ts` 里写一句它们各自等什么数据，欠账页我来记。
- **挡没挡住**（`occlusion.ts`）：射线打三角形。贴在面上的点不算被那张面挡（`coplanarTol`）；不被自己挨着的面挡；手里的面透明，除非 `hand.opaque`。线上被挡的那几段（`occludedSpansOnLine`）同样按三角形。
- **挑平面**：指针下的面是平的 = 老的面锁；**不平的 = 不出面锁，照指针下没有面往下裁**。「落在面上」的那一点按三角形算。
- **手里拿着的**照来历问：

  ```ts
  export interface AlignHand { has(point: ElementRef): boolean; faces?(face: ElementRef): boolean; readonly opaque: boolean }
  ```

  同一样东西摆了好几份，问的是同一个 `ElementRef`，所以每一份里的那个点都算在手里。
- 入口照老的两个：`snapPoint(world, pf, vp, x, y, tolPx, query)` 和 `resolvePlane(world, pf, vp, x, y, tolPx, opts)`；`AlignQuery` 的栏不变（`hand` 换成上面这个）。

**三、自由建模的吸附（`src/snap/freeform.ts`）**

`meshSnapTarget` 的规矩一条不改：吸附圈里最近的点（含原点）> 线（边上最近的点、三根轴）> 指针射线打到的面；会动的点、连着它们的边和面不算；没有遮挡；**只吸现在这一层自己的几何**（老的也是）。

```ts
export function freeformSnap(world: SnapWorld, pf: PointerFrame, vp: Viewport, x: number, y: number, radiusPx: number,
                             moving: { has(point: ElementRef): boolean }): { readonly p: Pt3; readonly kind: SnapKind } | null;
```

**四、原样搬的小文件**：`increments.ts`、`intent.ts`、`snap-hysteresis.ts`。`pp-stops.ts`（推拉的高度停靠）和 `guide-curves.ts`（参考圆、参考球的数学）不搬，等推拉和参考几何回来。

**规矩**

- 新的文件不 import 老的 `src/editor`、`src/scene`、`src/mesh`、`src/kernel`，除了纯数学的 `geom.ts`、`xform.ts` 和 `Pt3` 这类类型（照第三十四刀登记进守卫）。
- 不加命令，不碰元婴的口，不加任何留着的数据。
- 碰到判断那一半里夹着读几何的、搬不动的；碰到两句话顶着；碰到要改规则才写得下去的：停下来报，不自己定。

**怎么知道翻对了**

- 常驻的只挂两处，都在公共乱走上，都是算出来的：① 朝一个看得见、没被挡的点正对着问（两个系统各问一次）→ 交回的点离它不超过容差；② 朝一个画出来的三角形的中心正对着问 → 交回的点在那条射线上，不比中心远。各弄坏一次确认会红。
- 开发时怎么查你定（照老测试改几条当脚手架可以），做完不留进仓。老测试的期望值不是标准：对不上先看是老的规矩还是翻错了，拿不准报我。

**开发页和图**：指针移到哪，画出吸到的点和它是哪一种（两个系统能切）。图：硬表面那一套 ① 端点 ② 中点 ③ 边上 ④ 面上 ⑤ 给一个锚点，吸在它出发的轴线上；自由建模 ⑥ 点 ⑦ 边 ⑧ 面。

**量和写紧**（04:5x 改；user 1.700：「一万张面还是一个比较小、比较常见的模型，那确实是值得优化一下」）：一万张面上问一次，两个系统各多少毫秒，拆成三截：算能吸的样子、长目标、求解；拾取点一下也再量一次。第三十四刀量到的「算一次显示几何 43 毫秒」花在哪，拆开报；**写得啰嗦的地方（重复分配、重复走表、一次问里同一样东西算两遍）写紧算这一刀的活**，报前后的数。**不许做的照旧**：留一份算好的、屏幕索引、任何跨两次问还留着的数据——这些要 user 批，统筹带着你的数去问。

**报**：三句（做了什么；测试——你跑的；和这一页不一样的地方）+ 原样搬的那几段两边的行数 + 图的路径 + 上面的数 + 现在不出的目标清单。做完停下，等 user。

## 第三十七刀：留一份算好的，加屏幕索引（user 批 45 分钟）

> written 2026-11-26 05:5x by Claude Fable 5.2（Catsup统筹）。做完停下，细报，等 user。

**user 定的**

- 「嗯，一万张面还是一个比较小、比较常见的模型，那确实是值得优化一下。」（总账 1.700）
- 「留一份算好的加屏幕索引，按blender的路走」（1.701）。统筹查到的 Blender 的做法：点、边、面的查找树缓存在网格自己的运行时数据上；用之前看有没有、有效没有，没有才建；几何变了作废（总账 2.636，有出处）。
- 「45分钟」「一百万个面的时候，不应该全部都是吸附开启，这个是设计的问题，以后慢慢想。然后这个时候用屏幕的索引图其实没用，因为它这个是空间逻辑。」（1.702）——大世界不靠这一刀的办法，那是以后的设计；这一刀管的是一万到十万张面这种常见的模型。
- 这是为了快加的一份算出来的数据，user 批了。它和 1.674「显卡上一份、内存里不留」的关系：给渲染器上传的那一份照旧不留；这一刀留的是给拾取和吸附读的「能吸的样子」。

**现在的数**（第三十六刀小弟量的，一万零八十二张面的球，从零问一次）：拾取 35 到 58 毫秒；自由建模的吸附约 26；硬表面的对齐，面上约 50、极点约 255。里面每次都有 24 到 35 毫秒是把整个模型重新翻一遍；硬表面的求解自己还有 26 到 231。

**要做的**

1. **留着的那一份**（`src/snap/cache.ts`）

   ```ts
   export interface SnapCache {
     /** 现在的世界。先取账（同步点）：几何变了的东西，丢掉它那一份样子；摆放、藏没藏、现在在哪一层变了就重摆；没变的原样交回（同一个对象）。 */
     world(root: Guid, activePath: readonly string[]): SnapWorld;
     /** 这个世界在这台相机、这个视口下的屏幕索引。相机、视口、世界都没变 = 原样交回。投不到屏幕的度量（VR）= null，引擎退回全扫。 */
     index(world: SnapWorld, pf: PointerFrame, vp: Viewport): ScreenIndex | null;
     close(): void;   // 关账
   }
   export function openSnapCache(src: { readonly reader: AssetReader; cursor(want: { readonly json?: boolean; readonly tables?: boolean }): AssetCursor },
                                 places: { cursor(): PlaceCursor }): SnapCache;
   ```

   - 样子按「哪样东西」留一份：同一样东西摆一万处也只有一份。世界坐标、屏幕坐标不留在样子上。
   - **作废只靠账，取账的时候才翻；写的时候什么都不做。** 开账的办法照显示那一层（`src/workpiece-view/scene-source.ts`：工件的账一本、摆放的账一本）。
   - **任何时候问到的都等于从头算的**，包括手势开着、写了还没发布的时候。怎么做到你定（比如还没发布的写碰到的那几样东西这一次现算、不存），写进施工记录。
   - 它是肉身自己的缓存：不进文件、不进撤销，不登记成 document 上的表，不碰元婴的口。
   - 一样东西的几何变了，它这一份整个重算；只补变了的那几行以后再说。
2. **屏幕索引**（`src/snap/screen-index.ts`）：照老的 `src/editor/screen-index.ts` 的做法——点、线段、面按屏幕上的格子登记；查的时候只看指针附近的格；交回的是超集，调用的人照旧做精确的判定，所以结果不变；屏幕上太大的面进一张常驻的表、不逐格登记；**按每一份摆放各建各的**，相机或视口变了全部重建，某一份的样子或摆放变了只重建它。比老的多登记一样：三角形（给遮挡和「面上」用）。老的是按相机的戳判相机变没变的：戳在不在搬过来的相机上你看；要给指针的度量的契约加东西，先报我。
3. **两个系统和拾取都读它**
   - `snapPoint`、`resolvePlane`、`freeformSnap`：候选只从指针附近的格子里长；遮挡只打视线经过的那几格里的三角形。**规则不改，结果不变。** 没给索引时照旧全扫。
   - `pickAt` 改成读同一份世界和索引，不再自己走一遍、自己切三角形。规矩（点先于边先于面、挡不挡、X 光、三个开关、藏着的不参赛也不挡）一条不改。入口怎么收（收 cache，还是收世界和索引）你定，报我。
4. **顺手改一处**（第三十六刀和 user 定的不一样的那处）：硬表面的对齐里，指针落在不平的面上，「面上」的落点按三角形算（user 1.695）。面锁、面和面的交线、轴穿面照旧只对平的面出。
5. 开发页开一个 cache 用起来。

**常驻的检查**（挂在公共乱走上，都是算出来的）

- 每一下之后，`cache.world()` 和从头算的 `snapWorldOf()` 逐栏一样（手势开着的时候也比）。
- 同一处，有索引问和没索引问，两个系统和拾取交回的一样。
- 第三十四、三十六刀的检查改成走 cache 这条路，样本数不许变少。
- 弄坏一次确认会红：漏掉一种作废（比如只挪了点、不丢那一份样子）。

**量**（同一个球，同样四行：拾取点一下、自由建模、硬表面面上、硬表面极点）：每行四个数——第一次问；什么都没变再问；挪了球上一个点之后再问；相机动了之后再问。另报留着的那一份占多少内存，和老的「从零问一次」并排。

**不许做的**：别的跨两次问留着的数据（比如把求解的结果留到下一帧）；改规则和常数；加命令；碰元婴的口。

**停下来问的**：作废靠账做不到「任何时候等于从头算」；要给指针的度量加东西；拾取照新的读法有一条规矩对不上。

**报**：三句（做了什么；测试——你跑的；和这一页不一样的地方）+ 上面的表 + 内存。做完停下，等 user。

## 小刀：极点那 226 毫秒（user 批 10 分钟）

> written 2026-11-26 by Claude Fable 5.2（Catsup统筹）。user 1.708：「第 37 刀之后，极点那 226 毫秒要不要现在追 可以，10 分钟」。做完停下，报，等 user。

**现状**（第三十七刀你量的）：硬表面的对齐，指针在球的极点（142 条边挤在一点），什么都没变再问还要 226 毫秒；别处 3 毫秒。

**做什么**

1. 先量清这 226 毫秒花在哪一层：这一次问有多少个候选、求解里两两配了多少对、每一对各判了几次挡没挡、每次打多少个三角形。报这几个数。
2. 只做**结果不变**的写紧，能做哪样做哪样：
   - 同一条线上被挡的那几段，一次问里只算一次（配多少对都用同一份）。
   - 同一个点挡没挡，一次问里只判一次。
   - 先照规则把候选排好，从最好的往下判挡，判到赢家就停，后面的不判。
3. **不改规则，不改赢家，不改常数。** `solve.ts` 这一回可以和老文件不一样，只要交回的一样。
4. 怎么知道没变：改之前的求解留一份在测试这边当对照（临时的，不进仓），在公共乱走的样本和极点上逐字比；现成的四道常驻检查照旧绿。

**不许做的**：跨两次问留着的数据；丢候选（比如「太多了就只看前几个」）。

**报**：第 1 条的那几个数；极点和面上改前改后各多少毫秒；做了哪几样；10 分钟到点做到哪报到哪。

## 第三十八刀：工具的底座，加「选」和移动、旋转、缩放（user 批 40 分钟；极点小刀做完就接着做）

> written 2026-11-26 15:0x by Claude Fable 5.2（Catsup统筹）。做完停下，细报，等 user。

**user 定的（总账 1.707 到 1.712；原话在那里）**

- 底座和自由建模内核的重写合着做：底座本身单独先做，连同选、移动、旋转、缩放；之后一把工具连同它那条命令的新写法一起做。
- 界面不重写。**留着不动的**：界面长什么样、点哪里出什么；界面的零件；键位、立场、手感、放置这几张表。**照新的做的**：每一块界面的数据从哪来、怎么知道变了——不照老的接线翻。
- 「拿东西还是旧的 adapter 的思路」：界面不向编辑器要东西来自己读。界面是算出来的数据的下游，和渲染器一个做法：开账，同步点取，只更新变了的、看得见的。
- 清点那一页（`ai-docs/20261126-shell-calls-into-editor-census.md`）只当功能清单，不当接口的蓝本。**底座对外长什么样照这一页定，不照老编辑器的方法表定。**
- 手感和规则不重新调：规则和常数原样搬，只重写碰数据的那一半（和吸附引擎同一种活）。
- 11-13 定过、照旧有效的（`ai-docs/20261113-tool-base-wave2-workorder.md` 里他定的那几条，和这一页顶着的地方报我）：工具只说自己要什么；预演和落定是同一条命令；马后炮 = 换参数重跑；起手和收尾归底座。笔的规矩 = `ai-docs/20261113-freeform-pen-grammar.md`（轻按是找，重按是落，抬笔是全部落定）。

**底座是什么**（`src/tools/`）

指针和键进来，命令调用出去。它自己不存模型的任何东西。

```ts
// src/tools/base.ts
export interface ToolBase {
  // —— 进来的（都是「让它做一件事」）——
  setTool(id: string): void;
  pointer(e: PointerInput): void;   // 按下 / 移动 / 抬起 / 离开 / 取消；带设备种类、压力、屏幕坐标、这一刻的度量（PointerFrame）和视口
  key(e: KeyInput): void;           // 按下 / 松开；经键表认成动作（锁轴、取消、打数的字……）
  // —— 出去的：底座的状态是一份算出来的数据，下游开账来读 ——
  readonly state: ToolState;        // 此刻的样子，只读
  cursor(): ToolCursor;             // take() 交回这一段里变了哪几栏；null = 全部重读（开账后第一次）
  close(): void;
}
export interface ToolState {
  readonly tool: string;
  readonly gesture: null | { readonly tool: string; readonly phase: string };   // 手势在不在、到哪一步
  readonly locks: { readonly axis: "x" | "y" | "z" | null; readonly plane: "xy" | "yz" | "xz" | null };
  readonly typing: string | null;   // 正在打的数
  readonly hint: string;            // 提示行
  readonly snap: null | { readonly at: Pt3; readonly kind: string };   // 这一帧吸到哪、哪一种（给界面画标记）
  readonly guides: readonly { readonly a: Pt3; readonly b: Pt3; readonly axis: "x" | "y" | "z" | null }[];   // 锁轴线、提示线
}
export function openToolBase(deps: {
  readonly doc: Document;            // 只用它公开的口：手势那几个、reader、开账
  readonly scene: Guid;              // 哪一个编辑器场景
  readonly snap: SnapCache;          // 拾取和吸附读的那一份
  readonly tools: readonly Tool[];
}): ToolBase;
```

```ts
// src/tools/tool.ts —— 一把工具 = 一个模块
export interface Tool {
  readonly id: string;
  /** 按下的那一刻：这把工具要不要起一个手势。不要 = null（比如点在空处、锁着）。 */
  begin(ctx: ToolCtx, at: PointerSample): ToolGesture | null;
  /** 没按下时指针动了：只许改提示和吸附的标记，不许动数据。 */
  hover?(ctx: ToolCtx, at: PointerSample): void;
}
export interface ToolGesture {
  readonly label: string;
  /** 这一帧的命令调用（预演）。落定时用的就是最后一帧交的这一份。null = 这一帧不动数据。 */
  frame(ctx: ToolCtx, at: PointerSample): readonly Call[] | null;
  /** 打了数：照这个数交命令调用。不收打数的工具不写。 */
  typed?(ctx: ToolCtx, text: string): readonly Call[] | null;
}
```

- **工具只交命令调用，不碰 document。** 开手势、每帧退回去重跑、发布、落定、取消，全归底座，用 document 现成的口（拖动那条路第三十二刀之后写紧过，照那个用）。
- **`ToolCtx` 做窄**：只读的 reader、编辑器场景读出来的那几样（现在在哪一层、选区）、拾取、两个吸附、这一刻的度量和视口、按着的修饰键、锁、配置表里这把工具的那几项、往状态里写提示和吸附标记。老的 `ToolCtx` 有六十来个口，**不照它列**；一把工具真要用到这里没有的，加之前报我。
- 转视角不归底座（那是壳的事：手指管相机、笔管工具）。底座只收已经判给工具的指针。

**这一刀的三把工具**

1. **选**：点一下 = 拾取 → `src/select` 的 `clickCalls` → 一步。按着的键是换还是加减，照立场表那一行。双击一个部件 = 进去；双击空处 = 退一层（老规矩）。框选、套索不在这一刀。
2. **移动、旋转、缩放**（自由建模的图元）：规矩照老的 `tools/mesh-transform.ts` 和 `tools/selecting.ts` 搬，一条不改——不推断；过变换中心、垂直视线的平面上相对拖；X / Y / Z 锁轴、再按一下锁面；Shift 管吸附（自由建模那一套：点先于线先于面）；打数；按下的三分法（按在选区上或空处 = 动选区；按在选区外的东西上 = 动它，落定的那一步里选区换成它）；笔的轻按重按。交出去的命令 = `mesh.transformPoints`。
   - `mesh.transformPoints` 核一下是不是真的不经老内核；经的话改成直接写点的坐标那一列，参数、交回、拒绝的情况不变。
3. 选中的是部件时的移动（改它的摆放）：有余力才做；做不到照实报，不硬塞。

**搬过来的东西**

- `src/controller/` 整个文件夹进新的线（键位、立场、手感、放置、锁轴这些表，原样；只有 `typed-input.ts` 那一处往老东西的引用要改）。读打数用的那个解析要是纯的，一起搬。
- **手感表只留一份**：`src/controller/feel.ts` 进了新的线之后，第三十六刀新起的 `src/view/feel.ts` 删掉，引用改过去。
- 新的文件不引老的 `src/editor`、`src/scene`、`src/mesh`、`src/kernel`（纯数学照旧登记）。

**常驻的检查**（挂在公共乱走上，算出来的）

- 随机的一串指针和键经底座跑出来的结果，和把底座交出去的同一串命令调用直接经 document 跑，数据逐字一样。
- 手势取消之后，数据和开手势之前逐字一样，历史没有多一步。
- 红线：修改锁锁着时，选照样能选，移动、旋转、缩放一个字都写不进。

**开发页和图**：用脚本模拟笔和鼠标。图：① 点选一张面 ② 拖着移动到一半（预演）③ 落定之后 ④ 按 X 锁轴移动，画出轴线 ⑤ 打数移动 1 米 ⑥ 旋转 ⑦ 缩放 ⑧ 一路撤销回去。标记、轴线、提示行照 `ToolState` 画，不另外问底座要东西。

**不许做的**：加命令；碰元婴的口；让工具直接写数据；留跨两次手势的数据；改规则和常数。

**停下来问的**：一把工具要 `ToolCtx` 里没有的东西；老规矩里有一条在新的数据上说不通；11-13 那一页和这一页顶着。

**报**：三句（做了什么；测试——你跑的；和这一页不一样的地方）+ 图的路径 + `ToolCtx` 最后有哪些口 + 搬了哪些文件。做完停下，等 user。

## 第三十九刀：页面起来（user 批 30 分钟：「39刀给30分钟，没做完和我报，尽量做完」）

> written 2026-11-26 15:1x by Claude Fable 5.2（Catsup统筹）。排在第三十八刀之后（user 1.714：「页面放工具之前，持久化放工具之后」）。做完停下，细报，等 user。

**user 定的**

- 界面不重写（1.707）。留着不动的：界面长什么样、点哪里出什么；界面的零件；键位、立场、手感、放置这几张表。照新的做的：每一块界面的数据从哪来、怎么知道变了；老的那个总接线的文件属于这一部分（1.711）。
- 界面不「拿东西」（1.709、1.710）：不向谁要一整份数据来自己读、自己走；界面是算出来的数据的下游，开账、同步点取、只更新变了的、看得见的。
- 工作台（1.273、1.386、1.699）：归壳；一个登记处，几乎就是一张键的表，本文件、本机、本库三种家；不进工件、不能撤销、不标脏；编辑器的相机是工作台的东西，按编辑器场景记。
- 这一刀**不接持久化**（1.713、1.714：那是专门的一刀，在工具四刀之后）：不碰同步库、图库、IDB。

**这一刀点亮的**：画布和渲染；转视角；笔和鼠标送到底座；左边的工具栏；撤销和重做；提示行；吸附的标记和锁轴线。别的界面元素留在页面里、藏起来，不删、不接线。

**先后（统筹排的；时间比估的少一半，到点做到哪报到哪，不为了做完乱接）**

1. **先做**：新的总接线、界面的同步点、画布和渲染、手势路由、工具栏、撤销重做、提示行。这一半证明的是「界面当下游」这个做法，最要紧。
2. **再做**：工作台的登记处，相机住进去。来不及的话相机先由总接线直接拿着，在文件头和报告里写明。
3. **最后**：吸附的标记和锁轴线走渲染器的 overlay；图。

工作台的键归哪个家 user 定了（1.717），见第 4 条。

**要做的**

1. **新的总接线**（`src/app/boot.ts`，新写）。老的 `main.ts`、`session.ts` 不改、不进编译，留着核对功能用。`index.html` 的骨架、样式、图标、文字原样用。
2. **界面的同步点**（`src/app/ui-sync.ts`）

   ```ts
   /** 界面的一块：造的时候开自己要的账；sync 里取账，变了才动自己那几处。 */
   export interface UiPart { sync(): void; close(): void }
   /** 每帧一次：先叫每一块的 sync，再画。 */
   export function startUiLoop(parts: readonly UiPart[], draw: () => void): { stop(): void };
   ```

   - **界面的任何一块不许**：拿着 reader 把数据整份走一遍；每帧去问「现在是什么」再自己比。只许取账。
   - 这一刀的几块：工具栏（听底座的账）、提示行（听底座的账）、撤销重做的钮（听「能不能撤销」变没变）。
3. **手势路由**：`src/app/gestures.ts` 的规矩原样搬（鼠标、笔、手指谁是工具谁是相机；手掌；多指轻点撤销重做；画到一半转视角；笔的轻按重按那几处）。出口换成两个：相机的动作 → 工作台里的编辑器相机；判给工具的指针 → 底座的 `pointer()`。
4. **工作台的登记处**（`src/workbench/`，新写）

   ```ts
   export type Home = "file" | "device" | "library";   // 本文件 / 本机 / 本库
   export interface WorkbenchKey<T> { readonly name: string; readonly home: Home; readonly initial: T; check(v: unknown): v is T }
   export interface Workbench {
     get<T>(key: WorkbenchKey<T>, scope?: Guid): T;        // scope = 按哪个编辑器场景记；不给 = 不分
     set<T>(key: WorkbenchKey<T>, value: T, scope?: Guid): void;
     cursor(): { take(): readonly string[] | null; close(): void };   // 变了哪些键；null = 全部重读
     exportFile(): Json;            // 本文件那一家整份拿出来（接持久化那一刀存盘时用）
     importFile(j: Json): void;     // 打开时放回去；样子不对的键用 initial，不修、不抛
   }
   ```

   - 这一刀登记三个键，**都归本文件、都按编辑器场景记**（user 1.717：「相机和当前工具都归文件，包括编辑模式和在哪个层次里面」）：`editor_camera`（编辑器相机）；`tool`（手上是哪把工具）；`mode`（编辑模式，就是老程序里的工作台：自由建模、硬表面……现在只有自由建模一个值，工具栏照它取放置表的那一栏）。**加别的键先报我。**
   - 「现在在哪一层」不在工作台里：它已经在文件里，住在编辑器场景的视图层上（`active_path`，进撤销，第三十五刀）。这一刀不动它。
   - 本文件的家这一刀只在内存里（第四十四刀才真的随文件存）。本机、本库的家这一刀没有键用，不接。
   - 它不进工件、不进撤销、不标脏；写它不经命令。
5. **相机**：`src/view/camera.ts` 的相机由壳拿着，状态住在工作台的 `editor_camera` 键里；手势改相机 = 写这个键。
6. **工具栏**：样子照老的，分组照放置表（`src/controller/placement.ts`）。只出底座里有的工具（现在是选、移动、旋转、缩放）。**以后加一把工具，工具栏这边不用改**：它照底座里登记了哪些工具自己长。
7. **撤销、重做**：钮、键（照键表）、双指和三指轻点（手势路由的老规矩）→ document 的 undo / redo。
8. **提示行、吸附的标记、锁轴线**：照底座的 `ToolState` 画。提示行是页面上的字；标记和线走渲染器一帧里现成的 `overlay`。
9. **开机**：内存里新建一份空的，加一个编辑器场景、一个根，根里放一个方块（经命令）。这是接持久化之前临时的开机内容，在文件头写明。
10. 开发页（脚本截图用的那一张）照旧留着。

**规矩**

- 样子不改：没接上的元素藏起来，不删它的 HTML 和样式。
- 新的文件不引老的 `src/editor`、`src/scene`、`src/mesh`、`src/kernel`、`src/format`。
- 红线的守卫照旧绿：不碰 localStorage 以外的任何存储（device-kv 是登记过的），不碰同步库。

**图**（无头打开真的页面，合成的笔、鼠标、手指事件）：① 开机的样子 ② 点工具栏换成移动（高亮跟着变）③ 用笔拖一张面 ④ 双指转视角 ⑤ 撤销。

**停下来问的**：不轮询就没法知道「能不能撤销」变没变（那要 document 加口，得 user 批）；要改渲染器的契约；手势路由有一条规矩接不上；要加工作台的键。

**报**：三句（做了什么；测试——你跑的；和这一页不一样的地方）+ 图 + 原样搬了哪些文件、改了哪些 + 藏起来没接的元素清单。做完停下，等 user。

## 第四十刀：新内核的头一块——拉出、删除和溶解、补面、翻面、边的标记（user 批：地基 30 分钟 + 功能 30 分钟）

> written 2026-11-26 15:4x by Claude Fable 5.2（Catsup统筹）。做完停下，细报，等 user。

**user 定的**

- 时间：「好，30分钟地基30分钟功能」（1.719；换掉 1.718 的 45 分钟）。
- 底座和自由建模内核的重写合着做：一把工具连同它那条命令的新写法一起做（总账 1.708）。
- 手感和几何算法不重新调：规则和常数原样搬，只重写碰数据的那一半（1.705）。真会和老的不一样的只有三种：老的毛病不搬（碰到报我）；属于老结构的约定不带；他新定的规矩。
- 老的路一条不留、不适配老的结构（1.671）。重写自由建模内核是他排的（1.686）。
- 属性那一套照属性规程（`ai-docs/20261112-attribute-protocol.md`，他逐节过过）：操作只申报来历，不提属性；内核对属性的意思无感。

**两段（user 1.719；怎么分是统筹的读法）**

- **第一段：地基，30 分钟。** 邻接、原子、来历这三样，加上五条命令换成新写法（没有命令用它，地基验不了）。溶解做不出就留在转接上。**这一段做完先提交、写一句报我，不等回话接着做第二段**；我边审你边做。
- **第二段：功能，30 分钟。** 开头那四件小事；删除工具；拉出工具（要给工具的接口加一处，先报我）。
- **「地基要做扎实」（user 1.720）**：地基那一段没做扎实，不进第二段；30 分钟到了地基还差着，接着做地基，功能让路，功能做多少算多少、照实报。（这一条盖掉统筹原来写的「不挪另一段的时间」。）
- 「扎实」指的六样，地基那一段提交之前自己对一遍：① 每个原子做完 `lib/mesh` 认得出、行号列的规矩过，有检查看着；② 操作只调原子，没有绕过去直接写那六列的；③ 来历照七种把结构留全，没做的明着抛，没有悄悄当新长的；六列之外的列只在 `provenance.ts` 一处填；④ 现算的邻接两头对得上，有检查；⑤ 名字和拆法照属性规程 7.1、7.2，对不上的列出来报统筹；⑥ 没有为赶时间留的特例和待办，真留了写在报告最上面。
- 地基那一段提交之后统筹逐行审。

**这一刀是后面三刀的地基，先把三样东西立起来**（`src/freeform/kernel/`）

1. **读的那一半：邻接**（`adjacency.ts`）。网格在表里只有六列（`lib/mesh`），没有「这个点挨着哪些角」「这条边挨着哪些面」。这里从表现算出来：点 → 角；点对 → 边；边 → 面；面 → 一圈角。
   - 纯函数，一条命令里算一次，**不留**（跨命令留着 = 为了快加数据，要 user 批；先量）。
   - 工具要读的东西（下面几刀的选成环、扩选）以后也问这一个文件，不另写一份。
2. **写的那一半：原子**（`atoms.ts`）。照属性规程 7.1 那张表收成共用的函数，直接经工件的写的面写表：加点、挪点、建面（给一圈点，缺的边补上）、删面、删边、删点、翻面、写值。**这一刀只做这五条命令用得到的**；分边、分面、并面、并边、焊点、拷贝留给后面三刀，名字和位置先照那张表留好。
   - 原子保证：做完之后 `lib/mesh` 认得出、行号列的规矩过。操作只调原子，不直接写那六列。
3. **来历 → 别的列的值**（`provenance.ts`）。原子申报来历（规程第四节的七种）；六列之外的每一列（边的标记、面的材质槽、角上的坐标、`select`、人自己加的列……）该填什么，**只在这一处照规程第五节的规矩表算**。原子和操作不认识这些列的意思。
   - 这一刀用得到的来历：新长、删除、原样、翻面时角按位置对应。结构照七种留全，没做的那几种明着抛「还没做」，不悄悄当成新长。
   - 规矩照规程第五节和老的 `src/attr` 现在的做法搬。规程和老代码对不上、或者规程没写到的：停下来报我，不自己定。

**五条命令的新写法**（`src/freeform/commands.ts` 里换掉这五条的里面；不再经老内核的转接）

| 命令 | 拆成原子（规程 7.2） | 规矩从哪搬 |
|---|---|---|
| `mesh.addPrimitive` | 加点 + 建面，全是新长 | `src/mesh/ops/primitives.ts` |
| `mesh.deleteElements` | 删面 / 删边 / 删点；溶解 = 删掉并把周围并起来 | `src/mesh/ops/delete.ts`。溶解要用到并面、并边：这一刀做得出就做，做不出就这一支先留在转接上，照实报 |
| `mesh.fillFaces` | 建面（新长，不指旁边） | `src/mesh/ops/make-face.ts` |
| `mesh.flipFaces` | 翻面 | `src/mesh/ops/orient.ts` |
| `mesh.setEdgeMarks` | 写值 | `src/mesh/edge-mark-rules.ts`（开一个关另一个那几条） |

- 参数、交回、拒绝的情况照 `api/commands.md` 现在写的，不变。命令的说明里「the old kernel's …」那种话改掉。
- 另外七条这一刀不动，照旧走转接。

**两把工具**（`src/tools/`）

1. **拉出**（新建方块这些）：规矩照老的 `tools/mesh-create.ts` 搬——点一下 = 配置里的尺寸；按住拖 = 拖出大小；松手之后转朝向、再点一下落定；平的形状拖出长宽比。
   - 底座现在只会「按住拖、抬起落定」。拉出是两步的，要让工具在抬起时能说「还没完」。**这是给工具的接口加一处：你提一个最小的加法，先报我一句再写。**
2. **删除**：规矩照老的 `tools/mesh-erase.ts` 搬（Ctrl = 溶解）。
3. 补面、翻面、边的标记没有工具，是菜单上的动作；菜单还没接，这一刀只做命令。

**开头顺手的四件小事**（第三十九刀留下的，不另算时间）

- 锁轴线的颜色：移动工具里把轴填上（红绿蓝照轴）。
- 撤销 / 重做之后，提示行说撤了什么、重做了什么（照老页面的话）。这句话归页面说，不往底座里塞。
- 工具的图标和名字：从 `boot.ts` 搬到 `src/controller` 里单独一张表（一行一把工具）。加一把工具 = 工具模块 + 几张表各一行，`boot.ts` 不用动——这一刀加拉出和删除时照这个走一遍。
- 拍页面的脚本留进 `scripts/`。

**常驻的检查**（挂在公共乱走上，都是算出来的；不拿老内核的输出当标准）

- 现成的照旧绿：十二条命令的乱走、`lib/mesh` 认得出、存了再开一样。
- 新加不超过三条，你挑最能抓毛病的，比如：翻面两次 = 原样（连角上的列逐字一样）；现算的邻接两头对得上（边挨着的面，反过来那张面的环上有这条边）；来历是「删除」的行，别的列里没有还指着它的。各弄坏一次确认会红。

**量**：一万张面的东西上，这五条命令各跑一次多少毫秒，和走转接时的 49 到 63 并排；其中现算邻接占多少。

**不许做的**：新的文件引老的 `src/mesh`、`src/attr`、`src/kernel`（纯数学照旧登记）；抄老内核自己的数据结构；跨命令留数据；加命令、改命令的参数；改规则和常数。

**停下来问的**：规程和老代码对不上；一条老规矩在新的表上说不通；底座的接口要加东西；溶解做不出来。

**报**：三句（做了什么；测试——你跑的；和这一页不一样的地方）+ 页面上的图（拉出一个方块、转朝向、删一张面）+ 上面的数 + 原子最后有哪几个、来历做了哪几种。做完停下，等 user。

## 小刀：向量小函数接上数学小库（user 批 15 分钟；第四十刀做完之后接着做）

> written 2026-11-26 by Claude Fable 5.2（Catsup统筹）。user 1.724：「用新的数学库，可以现在做一个小刀接上数学库，15分钟」。做完写一句报统筹，停下。

**现状**（统筹数的）：新的线里有二十来个文件从老内核借东西——`src/kernel/geom.ts` 的 `Pt3`、`add3`、`sub3`、`scale3`、`dot3`、`cross3`、`len3`、`dist3`、`normalize3`、`ptKey3`、`PlaneParams`、`canonicalPlane`、`distToPlane`、`planeBasis`、`pointInRing`、`COPLANAR_TOL_DEFAULT`；`src/kernel/kernel.ts` 的 `Pt3`；`src/scene/xform.ts` 的 `Xform`、`applyDir`、`applyPt`。每借一处在户口守卫上登记一条。另外其中 `len3`、`dist3`、`normalize3` 里面直接用的是引擎自带的 `Math.hypot`，绕过了数学小库（`lib/exact-math`：别处用数学函数只许从它拿）。

**做什么**

1. 数学小库里加一个向量的文件（`lib/exact-math/vec3.ts`；`index.ts` 那条「不许有函数体」的守卫不动它）：上面这些名字和类型，**名字不改**，照老的意思抄过来；里面要开方、要三角函数的地方一律从数学小库拿（`hypot` 等），不直接用 `Math.*`。矩阵那三样（`Xform`、`applyDir`、`applyPt`）同样放进来，或者并排一个文件，你定。文件头写明：老内核的那一份老程序清掉时删。
2. 新的线里所有借老内核这几样的地方，改成引新的这一个。
3. 户口守卫：这一类往外的登记拿掉，名单照实降。
4. `pointInRing` 牵着老内核的精确判定（`kernel/exact/predicates.ts`）。拷得干净就一起拷；拷不干净就只留它这一条登记，报我。`COPLANAR_TOL_DEFAULT` 是一个容差的常数，放进手感表（`src/controller/feel.ts`）还是跟着向量文件，你提、报我。

**要你知道的**：`len3`、`dist3`、`normalize3` 换成数学小库的开方之后，最后一两位可能和原来不一样。这是要的（每台机器每一位都一样）。哪条检查因为这个红了，先看它是不是在拿老内核算出来的位当标准；是就改检查，拿不准报我。

**不许做的**：改名字；改意思；顺手把别的老文件也搬过来。

**报**：一句话——换了几处、名单从多少降到多少、有没有因为最后几位红的检查。

## 小刀：留着的数据照戳认（user 批 15 分钟；接在「向量小函数接上数学小库」之后）

> written 2026-11-26 by Claude Fable 5.2（Catsup统筹）。做完写一句报统筹，不等回话接下一把小刀。**这一把动元婴读的那一面，提交之后统筹要读。**

**user 定的（总账 1.722 到 1.725）**

- 留着的算出来的数据现在靠「表被写过没有」判过不过期，拖动时每帧都过期（一万面开吸附拖一帧 40 毫秒，29 是重切、9 是重建索引，查询只有 0.05）。
- 「时刻怎么定义。关键是为什么用 stamp 不够」→ 统筹答、他批（1.724「可以」）：对一样东西，时刻 = 它的戳；戳只差两处（手势里内容在变戳不变；不算改过的地方不换戳）。所以只加一句问法。

**一、读的那一面加一句问法**（`lib/asset-workpiece` 的 `AssetReader`；契约页统筹来改）

```ts
/** 这样东西在现在开着的这一步里，「算改过」的地方被写过没有。
 *  照这一步的账答：写过一次就是 true，写了又写回去也是 true（不比内容）；退回记号把那几笔退掉之后，账上没有了 = false。
 *  【统筹 11-26 傍晚更正：上面「写了又写回去也是 true」是统筹写错了。这句问法用的是落定时换不换戳的那一本账，那本账是比内容的，
 *   所以写了又写回去 = false，落定时也不换戳，承诺照样成立。小弟照对的做了（462257b7）。】
 *  只写了不算改过的地方 = false。没有开着的步 = false。这样东西不在 = false。 */
touchedInStep(guid: Guid): boolean;
```

- 名字是统筹提的，报给 user 了，他要改就改名。
- 它为 false 的时候：这样东西的内容就是它的戳（`_etag`）说的那个样子。这句话是这个口的全部承诺，写进文件头。
- 落定前铸戳本来就要数「这一步里谁变了」。这句问法问的是同一本账，不另记一份。

**二、「照戳留一份」的小函数**（放 `lib/derived`，几十行；只吃递进来的问法，不引别的）

- 按「哪样东西」留一份，记着留的时候的戳。
- 问的时候：`touchedInStep` 是 true → 现算、不存、原来留着的不丢；false → 戳和留着的一样就交留着的，不一样（或者还没有）就现算、存下。戳是 null（还没落定过）→ 现算、不存。
- 第四十一刀的邻接也用它，所以写成能再用的，但不要做成一套东西：一个小类或者一个函数就够。

**三、`src/snap/cache.ts` 里「能吸的样子」改用它**

- 手写的那个「哪些写会让我过期」（`touchesShape`）删掉。世界怎么重摆照旧靠账。
- 样子认出来是同一个，屏幕索引那一头照现在的做法就会跟着不重建——核一下是不是真的这样。

**常驻的检查**：现成的那一道（留着的世界 = 从头走的，手势开着时也比）照旧绿，不新加。弄坏一次确认会红：让它在 `touchedInStep` 是 true 的时候也交留着的。

**量**：一万面的球，用移动工具开着吸附拖，一帧改前约 40 毫秒，改后多少，拆成重切、重建索引、查询三截。

**停下来问的**：这一步的账上分不出「算改过的写」和「不算改过的写」；戳是 null 的情况多到这个办法用不上；要动 `lib/undo`。

## 小刀：改工具选项的那一条界面（user 批 15 分钟；接在上一把之后；做完停下）

> written 2026-11-26 by Claude Fable 5.2（Catsup统筹）。user 1.724：页面上改不了工具的选项、只拉得出圆圈——「为什么，不懂，为什么不做感觉」。

**做什么**

1. 老页面底下那一条「工具的选项」（`src/app/context-bar.ts` 里画选项的那一段），样子原样搬。它照工具配置表（`src/controller/tool-config.ts`）里手上这把工具那一行自己长，不认识具体哪把工具。
2. 选项的值住工作台：登记一个键 `tool_options`（本文件，按编辑器场景记；值 = 工具 → 选项 → 值）。`ToolCtx.config.options` 从它读。user 没回这个键归哪个家，先照「本文件」做（和手上是哪把工具一样），做出来他判。
3. 这一条界面是下游：开工作台的账和底座的账，取账才动，不每帧问。
4. 这一刀只点亮配置表里现在有的那几行（拉出）。别的工具没有选项就不出这一条。

**图**（真的页面）：把形状换成方块 → 拉出一个方块 → 转朝向 → 落定。

**不许做的**：给调试口开改选项的后门；改配置表的形状。

**报**：一句话 + 图的路径。做完停下，等 user。

## 第五十刀（最早叫第四十一刀）：挤出、插入、倒角（时间没批；user：「到时候我会和你讨论如何批量的做」；统筹估 80 分钟）

> **2026-11-26 18:2x 序号重排（user 1.734：「刀的序号重新排一下」「41刀30分钟 42刀30分钟 43刀 20分钟 然后之前的41是44刀，到时候我会和你讨论如何批量的做」）**：第四十一刀 = 底座补齐（30 分钟）；第四十二刀 = 算出来的数据收成一套（30 分钟）；第四十三刀 = 合并（20 分钟）；第四十四刀 = 挤出、插入、倒角（原第四十一刀；时间没批）；第四十五刀 = 切割、环切（原四十二）；第四十六刀 = 合并点、选成环、扩选、软选择（原四十三）；第四十七刀 = 接持久化（原四十四）；第四十八刀 = 收尾（原四十五）。**这一页、总账、欠账页里 11-26 18:20 之前写的「第四十一刀」到「第四十五刀」指的是原来的号。**
> 这一节里说的「开头四件」的第 4 件（那句问法同一个账的状态只翻一次）搬到新的第四十二刀做；「邻接照戳留一份」留在这一刀，邻接一出生就登记进名单。

> written 2026-11-26 17:3x by Claude Fable 5.2（Catsup统筹）。**user 没批时间之前不开工。** 做完停下，细报，等 user。

**user 定的**

- **「命令就是原子，一条命令把整件事做完，包括做完之后选着什么；里面复用的只是肉身的一个库」**（1.727、1.728）。所以：工具照旧一次交一条命令；工具不拿命令的结果去叫第二条；「一条一条拿返回值」发生在命令里面（命令叫库里的小函数、拿到行号、接着用）。
- 「落定时才选上、预演里新面不是选中的样子」不能接受（1.725）：选区在命令里写，预演每帧重跑，预演里就是对的。
- 留着的算出来的数据要收进制度（1.726「需要修」）：邻接用小刀二的「照戳留一份」。
- 照旧的：手感和几何算法原样搬、只重写碰数据的那一半；老的路一条不留；属性照规程；常驻的测试只有三样；地基的形状不照好测来定。

**开头四件（先做，各自一个提交）**

1. **改名**。`src/freeform/kernel/atoms.ts` → `core.ts`；`Atoms` → `Core`、`openAtoms` → `openCore`、`ATOMS` → `CORE`。名字照 Blender 的 BMesh core（只有它能直接改拓扑；上面一层才是操作）。「原子」这个词以后只指命令；注释里指这些小函数的地方改成「内核库的小函数」。属性规程 7.1 的表不用动（统筹已经加了说明）。
2. **挪点收进内核库**。`movePoints` 收成一遍查完（现在是先查一遍再写一遍），`mesh.transformPoints` 改走它，原子之外直接写坐标的那条路删掉。量：一万面拖整个球一帧，改前 4.8 毫秒，改走老的 `movePoints` 是 17.4；这次写紧之后多少。**还明显慢：把数和慢在哪报我，不自己留第二条路。**
3. **拉出、删除补上「做完之后选着什么」**。照老工具落定之后那几句的意思，搬进命令里：
   - `mesh.addPrimitive`：新造的选上（照老的 `Editor.addPrimitive` / `tools/mesh-create.ts`）。
   - `mesh.deleteElements`：没有要写的（行没了）。
   - 写选区的那几句收成内核库里一个小函数（「换成这一批」：三张表的 `select` 一起管，没选的格空着），下面三条命令也用它。

4. **`touchedInStep` 问一次别把整本账翻一遍**（统筹读小刀二时记的；元婴里面的接线，口的样子和承诺一个字不变）。现在每问一样东西 = 把这一步的账整个收一次、连内容都比一遍、再翻译一次；摆世界时每样东西问一次，花的 = 东西的样数 × 这一步写过的格数。收成：同一个账的状态只翻一次，之后每问一样东西是查一下。怎么知道「账没变」由你提最小的做法（比如核心上一个只增的数，每次写、退回记号、开关一步时加一），**先报我一句再写**；不许交出一份可以被人拿着过期用的集合。量：一个世界里 1000 样不同的东西、这一步里写过一万个点，摆一次世界，改前改后。

**邻接照戳留一份**：`adjacencyOf` 改用小刀二的那个小函数。预演每帧从手势开头的样子重跑，戳没变、这一步里也没动过，所以每帧不用重算。量改前改后（拖着挤出一帧）。

**内核库要补的**

- 小函数：拷贝点（一份）、分边、分面、「给一张面换一圈点」（面留着原来的行，环换掉；改环的都走这一个，欠账里记着的那个「重新登记这张面」）。
- 来历：一份（点、边）、一块（面；取样处的结构留好，面边上的列现在还没有，没有可取样的）、新长指旁边（面上的列跟旁边那张面，角上的空着）。没做的照旧明着抛。

**三条命令的新写法**（`src/freeform/commands.ts`；不再经老内核的转接；参数、交回、拒绝的情况照 `api/commands.md` 不变）

| 命令 | 拆法（规程 7.2） | 做完之后选着什么 | 规矩从哪搬 |
|---|---|---|---|
| `mesh.extrudeRegion` 面 | 拷贝顶上那圈点 + 被挤的面换一圈点（面 = 原样，行不变）+ 每条边界边建一张侧面（新长，旁边 = 被挤的面）+ 挪点；顶上那圈边 = 原来那条的一份 | 被挤的面原来选着就还选着（原样，不用写）；侧面不选 | `src/mesh/ops/extrude.ts` |
| 同上，边 | 拷贝点 + 建面（墙：新长，旁边 = 挨着的那张面） | 选区从原来的边搬到新的那排边上：原来选着的才搬，原来的那条不再选着 | 同上 |
| 同上，点 | 加点 + 补一条边（裸线的标记由命令写） | 同上，搬到新点上 | 同上 |
| `mesh.insetFaces` | 加一圈点 + 原面分成里面一张（留着原来的行）和外面一圈；都是原面的一块 | 里面那张照原来的；外面一圈不选（「一块」会把选中带过去，命令要清掉） | `src/mesh/ops/inset.ts` |
| `mesh.bevelEdges` | 分边 + 分面 + 建面（倒角带、角上的补片：新长，旁边 = 相邻的面）+ 挪点；段数大于 1 时带子中间的纵向边由命令标成平滑 | 被倒的边原来选着：新长出来的面（带子和补片）选上，别的清掉；原来没选着：不选 | `src/mesh/ops/bevel.ts` |

- 老工具里「一开始有选区才留选区」那个条件，在命令里就是「被操作的东西原来选没选着」，不加参数。
- 规矩表给得出的（原样、一块、一份）命令不用写；给不出的，命令点名写 `select` 那一列。
- 倒角里不封闭的扇、宽度被夹住、跳过了几条：照老的算，放在命令交回的东西里（现在的交回里没有 = 停下来报我，那是改契约）。
- 挤出 0：照老规矩拒掉（「会长出叠在一起的面」）。

**两把工具**（`src/tools/`）

1. **挤出**（照老的 `tools/mesh-pull.ts`）：面沿法向（几张面 = 一个区域、方向 = 法向平均；正对着面 = 屏幕竖直方向）；边和点 = 屏幕空间自由拖；Shift = 吸附反过来；锁轴 = 沿那根轴；打数 = 多长。
2. **插入 / 倒角**（照老的 `tools/mesh-inset.ts`，同一格按目标分）：面 = 插入（往面中心拖 = 深；宽度的下限 = 几何容差）；选中的边 = 倒边（往外拖 = 宽）；打数 = 宽度。
3. 工具配置表各加一行；图标和名字那张表各加一行；`boot.ts` 不动。

**这一刀不做，记欠账**（统筹已记）

- 操纵手柄（三根箭头加中心）、键盘起手（按 E / I / Ctrl+B 在光标处开始）、手势里的右键（挤出的「原地留下」）、落定后改参数的小窗（倒角的段数只在那里改，所以页面上这一刀只有 1 段）。这四样是底座的事，几把工具共用，等 user 排。
- 倒点：十二条命令里没有它，加命令要 user 批。只选了点时提示一句「倒点还没搬过来」，不做别的。

**等 user 点头的一处（没点头就不做，照实报）**：落定之后，底座把命令交回的东西给工具看一眼，工具只拿它说一句提示（「删除了 3 处」「有 2 条边倒不了」「宽度被夹住了」）。提议的样子：

```ts
// src/tools/tool.ts，ToolGesture 上加一个可选的
/** 落定之后叫一次。results = 这一步里每条命令交回的东西，顺序同交出去的那串调用。只许交回一句提示；这里不能再叫命令、不能写数据。 */
settled?(ctx: ToolCtx, results: readonly unknown[]): string | void;
```

**常驻的检查**：现成的照旧绿（十二条命令的乱走、`lib/mesh` 认得出、存了再开一样）。新加不超过两条，要是算出来的对照，你挑，比如：插入之后里面一张加外面一圈的面积 = 原面的面积；挤出 d 之后顶上每个点 = 原来的位置 + d、底下那一圈没动。各弄坏一次确认会红。开发时写的别的测试不留进仓。

**量**（一万面）：三条命令各一次；拖着挤出一帧（邻接留一份的前后）；拖整个球一帧（挪点收进库的前后）。和走转接的 42 到 48 并排。

**不许做的**：加命令、改命令的参数；工具拿命令的结果再叫命令；跨步留数据（邻接那一处除外，它走「照戳留一份」）；新的文件引老的 `src/mesh`、`src/attr`、`src/kernel`；抄老内核的数据结构；改规则和常数；为了好测去定库的形状。

**停下来问的**：规程和老代码对不上；一条老规矩在新的表上说不通；命令交回的东西不够用；挪点写紧之后还明显慢；倒角 30 分钟还没成形（先交挤出和插入，倒角照实报做到哪）。

**报**：三句（做了什么；测试——你跑的；和这一页不一样的地方）+ 页面上的图（挤出一张面、插入、倒一条边，各一张，新面在预演里是不是选中的样子要看得出来）+ 上面的数 + 内核库现在有哪几个小函数、来历做了哪几种。做完停下，等 user。

## 第四十一刀：底座补齐——操纵手柄、键盘起手、手势里的右键、落定后改参数的小窗（user 批 30 分钟）

> **2026-11-26 18:2x 序号重排（user 1.734：「刀的序号重新排一下」「41刀30分钟 42刀30分钟 43刀 20分钟 然后之前的41是44刀，到时候我会和你讨论如何批量的做」）**：第四十一刀 = 底座补齐（30 分钟）；第四十二刀 = 算出来的数据收成一套（30 分钟）；第四十三刀 = 合并（20 分钟）；第四十四刀 = 挤出、插入、倒角（原第四十一刀；时间没批）；第四十五刀 = 切割、环切（原四十二）；第四十六刀 = 合并点、选成环、扩选、软选择（原四十三）；第四十七刀 = 接持久化（原四十四）；第四十八刀 = 收尾（原四十五）。**这一页、总账、欠账页里 11-26 18:20 之前写的「第四十一刀」到「第四十五刀」指的是原来的号。**

**时间和次序（user 批的是 30 分钟，统筹估的是 60；次序是统筹排的）**：照下面的次序做，每一样一个提交；30 分钟到了，手上这一样做完就停，报做到哪一样、哪几样没做，不赶工、不为了凑齐去省规矩。次序：开头两件小的 → 手势里的右键 → 落定后的提示 → 键盘起手 → 操纵手柄 → 落定后改参数的小窗。

> written 2026-11-26 17:5x by Claude Fable 5.2（Catsup统筹）。user 1.731：「你这个漏的东西，对，找一刀加进去。」**没批时间之前不开工。** 做完停下，细报，等 user。
> 这四样是第三十八刀就该搬、统筹的单子漏掉的。放在挤出、插入、倒角那一刀之前：它们都要用这四样，先有了，后面的工具一次写全。

**开头两件小的（user 1.733 看图时指出「立方体面的朝向有问题」之后统筹加的）**

- 拍图的脚本：删一张面那一步拍完之后撤销掉，后面的图里不要留着一个开着口的方块（user 看到的是里面，读成了朝向反了）。
- 确认一次并留一条常驻的、算出来的检查：`mesh.addPrimitive` 造出来的封闭形状（方块、球这些）每张面朝外——有向体积是正的。红了 = 停下来报我。

**照旧的规矩**：手感和规矩原样搬（老的在 `src/editor/tools/mesh-handles.ts`、`transform-gizmo.ts`、`handle-pick.ts`，各把老工具的 `startModal`、`commitInPlace`、`offerAfterthought`）；只重写碰数据的那一半；`src/editor` 一行不动，不认识老结构的数学照第四十刀的做法搬进新的线；界面零件原地接过来（小刀三定的做法）；界面是下游（开账、同步点取）；工具照旧一次交一条命令。

**给工具的接口加的五处（都是可选的；肉身里面的接线，统筹定，已报 user）**

```ts
// src/tools/tool.ts
export interface Tool {
  /** 键盘起手：不按着键、在光标处开始，跟着鼠标走；按下 = 落定，Esc / 右键 = 取消。没有这个口 = 这把工具不能键盘起手。
   *  variant = 同一把工具的几种起法（插入那一格：inset / bevel）。交回 null = 现在起不了（比如没有选区），提示里说为什么。 */
  beginAtCursor?(ctx: ToolCtx, at: ToolPointer, variant?: string): ToolGesture | null;
  /** 这把工具用哪一家手柄；没有 = 不出手柄。 */
  readonly handles?: "move" | "rotate" | "scale" | "pull";
}
export interface ToolGesture {
  /** 手势里按了右键。交回一串调用 = 照它落定（挤出的「原地留下」、拉出的「直接落定」）；没有这个口或者交回 null = 取消。 */
  secondary?(ctx: ToolCtx, at: ToolPointer): readonly Call[] | null;
  /** 落定之后叫一次：这一步可以回头改的参数。changed(values) 交回换了参数之后的那串调用（同一条命令，换参数）。没有 = 不出小窗。 */
  afterthought?(ctx: ToolCtx): { readonly title: string; readonly fields: readonly ParamFieldDef[]; readonly values: Readonly<Record<string, ParamValue>>; changed(values: Readonly<Record<string, ParamValue>>): readonly Call[] | null } | null;
  /** 落定之后叫一次。results = 这一步里每条命令交回的东西，顺序同交出去的那串调用。只许交回一句提示；这里不能再叫命令、不能写数据。 */
  settled?(ctx: ToolCtx, results: readonly unknown[]): string | void;
}
// ToolCtx 上加一处只读的：这一下按在哪个把手上（没有 = null）。锁照老的意思：axis = 只沿 / 绕这根，plane = 只在这个面里，都没有 = 中心。
// readonly grip: { readonly axis?: Vec3; readonly plane?: Vec3; readonly id: string; readonly say: string } | null;
```

**一、操纵手柄**（老规矩 user 10-29、10-30 定的，一条不改）

- 手柄 = 锁轴 / 锁面的另一个入口。**底座管**：什么时候出、朝哪、按在哪个把手上、这一帧画什么；工具只从 `ctx.grip` 读这一下的锁。
- 怎么叫出来 = 点第二下：第一下 = 选；隔过连击窗口再点选区 = 出手柄；出来以后再点选区或者点手柄没拖 = 换朝向（物件 → 世界 → 法向）；选到别的、点空处 = 收起。第二下弹不弹按设备（`stance.ts` 的 `HANDLES_ON_TAP`）。
- 手柄开没开、朝向是哪一种：住工作台（和工具的选项同一个键 `tool_options` 里的 handles 组，几把工具共用），不进工件。
- 画：走渲染器现成的那条路（老的 `ViewState.xformGizmo`）。新的线里这条路不通了 = 停下来报我，不另画一套。
- 接上：移动、旋转、缩放三把工具。挤出那一家（pull）的把手做好、先不接工具（第四十八刀接）。

**二、键盘起手**

- 底座收到起手的键（键位表里登记：G 移动、R 旋转、S 缩放；E 挤出、I 插入、Ctrl+B 倒角的行先登记好，工具第四十八刀才有）：换到那把工具，在光标最后的位置叫 `beginAtCursor`，之后不按着键也每帧问 `frame`；按下 = 落定；Esc、右键 = 取消。
- 底座已经有「等着」这一种阶段（拉出的第二步）；键盘起手用同一种，不另加阶段。

**三、手势里的右键**：底座收到右键 → 有 `secondary` 就照它交回的落定，没有或者交回 null 就取消。拉出接上「右键直接落定」（老规矩）。

**四、落定后改参数的小窗**（老的右下「刚才：」）

- 落定之后底座问一次 `afterthought`，有就把它放进工具的状态（界面开账读）。人在小窗里改了一个值：**底座撤掉刚才那一步，用 `changed(values)` 交回的调用重做一步**（同一条命令，换参数）。之后人做了别的事（另一个手势、撤销、换工具）= 小窗收起。
- 只在「历史最上面那一步就是刚才那一步」时才许改；不是 = 小窗已经收起了。撤掉再重做失败（命令拒了）= 回到改之前的那一步，提示里说为什么，不许停在撤掉了的样子上。
- 小窗的界面：照老页面右下那一块的样子，零件用接过来的 `field-control`；自己一个文件，照界面是下游做。
- 接上：拉出（对齐、尺寸、段数、朝向——照老的 `mesh-create.ts`）。

**五、落定后的提示**：底座落定之后把命令交回的东西给 `settled`，它交回的那句话进提示行。接上：删除（「删除了 N 处」，照老的话）。命令现在交回的东西里没有要说的数 = 停下来报我（改交回的 = 改契约）。

**常驻的检查**：底座现成的那几条照旧绿。新加不超过两条，要是真能抓毛病的，比如：小窗改一个值之后，历史的条数不变、撤销一次回到手势之前；键盘起手再 Esc，工件一个字节没变。各弄坏一次确认会红。

**不许做的**：工具拿命令的结果再叫命令；手柄的状态进工件；为小窗给命令加参数；改规则和常数；另画一套手柄。

**停下来问的**：渲染器画手柄的路不通；老规矩在新的底座上说不通；命令交回的东西不够；撤掉再重做在一步里做不干净（要 document 加口 = 改契约，先报）。

**报**：三句 + 页面上的图（手柄弹出来、换一次朝向；按 G 起手拖到一半；拉出落定后在小窗里把段数改掉的前后）+ 这五处接口最后的样子。做完停下，等 user。

### 补（第五十刀，最早叫第四十一刀）：底座补齐和操纵手柄做完之后，那一刀的「不做」里那四样改成做

- 挤出：接上 pull 那一家手柄（拖箭头 = 沿那根轴，拖中心 = 换一种拖法）；右键 = 原地留下（挤出 0，新长出来的在选区里）；E 键盘起手。
- 插入 / 倒角：I、Ctrl+B 键盘起手；倒角落定后的小窗里改宽度和段数；`settled` 说「几条边倒不了」「宽度被夹住了」。
- 第四十一刀单子里「等 user 点头的一处」（`settled`）并到底座补齐里做，那一段不用再等。

## 第四十三刀：算出来的数据收成一套——照戳的和照账的进同一张名单（user 批 30 分钟）

> **2026-11-26 19:0x 序号再顺移一位（user 1.736：「编号顺移，42 20 min」）**：四十一 = 底座补齐（做完）；**四十二 = 操纵手柄（20 分钟）**；四十三 = 算出来的数据收成一套（30 分钟）；四十四 = 切三角形只算一处（20 分钟）；四十五 = 挤出、插入、倒角（时间没批）；四十六 = 切割、环切；四十七 = 合并点、选成环、扩选、软选择；四十八 = 接持久化；四十九 = 收尾。这一页里 18:20 到 19:00 之间写的「第四十二刀」到「第四十八刀」，没改到的地方照这张对照往后挪一位。名单的入口 `tables` 改叫 `derived`（同一条）。
> written 2026-11-26 18:3x by Claude Fable 5.2（Catsup统筹）。接在第四十二刀之后。做完停下，细报，等 user。

**user 定的（1.731、1.733、1.734）**

- 算出来的数据是这段时间核心讨论的东西。
- 留着的、不在名单上的那几样：**进名单**。
- 那句问法改名 **`modifiedInStep`**（「不要用touch」）。
- 「照戳留着的只许读算改过的地方」没有东西拦：他让统筹想。统筹的办法（已报他，他给这一刀批了时间）：不把整个读的面交给算的人，只交一个窄的。
- 随整个世界变慢的那几处（吸附的世界一有变动整个重走、屏幕索引、这句问法问一次翻整本账）：**不急，大场景做**。这一刀不碰。

**底层只有两种（统筹的设计，已报 user）**，按「它读的是什么」分：

| | 读什么 | 怎么知道自己旧了 | 现成的 |
|---|---|---|---|
| 照戳留一份 | 只读一样东西里算改过的地方 | 戳 + `modifiedInStep`。戳对得上就用，对不上就重算；没有「作废」 | `lib/derived` 的 `KeepByStamp` |
| 照账补 | 东西之间的关系 | 账（哪些东西的哪里被写过） | `lib/derived` 的 `Derived` |

拼出来的（吸附的世界、屏幕索引、界面）不是第三种：只读前两种的结果、听前两种的信号；「一有变动整份重来」是它现在最懒的写法。

**一、改名**：`touchedInStep` → `modifiedInStep`（`lib/asset-workpiece`、`lib/derived` 的 `StampQuery`、用到的地方、注释、契约页那一行）。意思和承诺一个字不变。

**二、名单的入口改名，再开两个口（改契约）**

- **入口 `tables` 改叫 `derived`**（user 1.736：「table让人不知道是什么，用derived」）：`document.tables` → `document.derived`，上面现成的 `list()`、`photos()` 跟着走；注册里库用来挂表的那个钩子（`tables?(src)`）和 `DocumentTables` 这些名字里的 tables 一并改成 derived，全仓不留两个叫法。
- 加的两个口叫 `derived.add`、`derived.addPerAsset`（下面代码里写的 tables 都读成 derived）。

```ts
// lib/document：tables 上现在只有 list()、photos()。加两个：
/** 登记一样算出来的数据（照账补的、拼出来的都走这个）。交回的函数 = 从名单上拿掉（谁开谁关）。名字重了 = 抛。 */
add(name: string, listed: Listed): () => void;
/** 登记一样「每样东西一份、照戳留着」的数据，并交回读它的口。
 *  compute 拿到的不是整个读的面，是只看得见这一样东西里算改过的地方的那个窄的（见第三节）。
 *  photo = 把一份值拍成普通的 JSON（可以是摘要：各数组的长度 + 散列），同样的内容拍出来逐字一样。 */
addPerAsset<V>(name: string, spec: { compute(reader: AssetReader, guid: Guid): V; photo(value: V): Json; readonly loadBearing: boolean }): PerAsset<V>;
export interface PerAsset<V> { get(guid: Guid): V; forgetExcept(keep: ReadonlySet<Guid>): void; close(): void }
```

- `addPerAsset` 里面就是 `KeepByStamp` 加上问法（戳、`modifiedInStep`）加上名单要的五样：`rebuild` = 放掉留着的；`fault` = null；`snapshot` = 留着的、现在还作数的那几份各拍一张；`scratch` = 同样那几样现算一遍各拍一张。`KeepByStamp` 的 `compute` 改成建的时候给一次，`values()` 那个只为量用的口拿掉。
- `DerivedList` 加「拿掉一行」。名单别的不动，`Listed` 还是五样，不加第六样。
- 乱走时自动对照是现成的（`devChecks`：每次发布之后名单上每一样拍两张比），新登记的自动被看着。

**三、窄的读法（元婴里面的接线；`lib/asset-workpiece`）**

- `compute` 拿到的 `reader` 和平常的读的面长得一样，但是：读**别的东西** = 抛；读**不算改过的列、不算改过的路** = 抛（`columns()` 里也不列它们）；整份 JSON（`doc`）= 抛，要读就照路读。抛的话写清「照戳留着的数据只许读这一样东西里算改过的地方：<读了什么>」。
- 「不算改过」的名单用工件现成的那一份（`unstampedOf`），不另写。
- 真要读选区这类东西的数据（比如选中的高亮），不能走 `addPerAsset`，走 `add` 自己听账。
- **`compute` 一返回，那个窄的读的面就作废（再读 = 抛）**（统筹 18:4x 补）：留着的值必须是算好的普通数据，不许是闭着读的面的函数——不然留着的那一份过后读到的是后来的数据。现在的 `MeshCut` 里 `hideFace`、`hideEdge` 就是这样的函数；能吸的样子用到它们的地方，这一刀先在 `compute` 里面用完，不带出去。

**四、三样进名单**（`src/snap/cache.ts`）

| 名字（你起，照现成那三张的起法） | 走哪个口 | 承不承重 | 对照 |
|---|---|---|---|
| 能吸的样子 | `addPerAsset` | 不 | 现算一份比 |
| 吸附的世界 | `add` | 不 | 留着的 = 从头走的（`test/snap-check.ts` 现在手写的那一段搬进它的 `snapshot` / `scratch`） |
| 屏幕索引 | `add` | 不 | 留着的 = 用同一台相机从头建的 |

- 世界和索引的 `rebuild` = 记成要重来；过期怎么判照旧，这一刀不改。
- `test/snap-check.ts` 里和名单重复的那一段删掉（常驻的只留一处）。
- 显卡里的网格这一刀不登记（另有设计，等 user 定）。

**常驻的检查**：不新加。弄坏三次确认现成的会红：① 写过也交回留着的样子 ② 样子的 `compute` 里去读 `select` 列（应该当场抛）③ 世界该重摆时不重摆。

**量**：一万面的球开吸附拖一帧，改前 3.3 毫秒，改后多少（窄的读法那一层不该量得出来）。

**不许做的**：留着的东西进工件、进文件；`Listed` 加第六样；为了登记去改过期怎么判；碰「问一次翻整本账」那件（大场景做）；给 `compute` 留一个能拿到整个读的面的后门。

**停下来问的**：窄的读法挡住了样子现在正经在读的东西（那说明样子在读戳管不到的，报我，不放行）；`add` / `addPerAsset` 的样子要改；名单拿掉一行牵出别的。

**30 分钟的次序**：改名 → `addPerAsset` + 窄的读法 + 能吸的样子 → `add` + 世界、索引 → 删重复的检查。到点手上这一样做完就停，报做到哪。

**报**：三句 + 名单现在列出来的每一行（名字、承不承重）+ 三次弄坏各红在哪 + 上面的数 + 两个口最后的样子。做完停下，等 user。

## 第四十四刀：合并——切三角形只算一处（user 批 20 分钟）

> **2026-11-26 19:0x 序号再顺移一位（user 1.736：「编号顺移，42 20 min」）**：四十一 = 底座补齐（做完）；**四十二 = 操纵手柄（20 分钟）**；四十三 = 算出来的数据收成一套（30 分钟）；四十四 = 切三角形只算一处（20 分钟）；四十五 = 挤出、插入、倒角（时间没批）；四十六 = 切割、环切；四十七 = 合并点、选成环、扩选、软选择；四十八 = 接持久化；四十九 = 收尾。这一页里 18:20 到 19:00 之间写的「第四十二刀」到「第四十八刀」，没改到的地方照这张对照往后挪一位。名单的入口 `tables` 改叫 `derived`（同一条）。
> written 2026-11-26 18:4x by Claude Fable 5.2（Catsup统筹）。接在第四十三刀之后。做完停下，细报，等 user。

**user 定的**：「同一件事算了不止一遍 合并」（1.733）。

**统筹核过的现状**

- 切三角形的代码已经只有一份（`src/workpiece-view/display-geometry.ts` 的 `meshCut`，第三十六刀拆出来的）。但显示来拿几何时切一次，能吸的样子切的时候又切一次：同一样东西、同一个戳，算两遍。
- 「从根展开」那一件这一刀**不做**：走法只有一份（`lib/expansion` 的 `walk`），六处在用——三处只走通到目标的那几枝（本来就省），三处走全部（显示数有哪些形状、选中的部件下面有哪些摆放、吸附的世界）。把走全部的三处合成一处 = 留一张「展开出来的每一份摆放」的表，牵着藏没藏怎么往下传、每个物体留什么，是要先出设计的事；统筹已报 user，等他定。
- 显卡里的网格进名单这一刀也**不做**：它在引擎里面，什么时候来拿由引擎的帧定，要对照得让引擎那一头说得出自己拿着什么；同样等设计。

**做什么**

1. **切好的网格留一份**：`derived.addPerAsset`，一样东西一份，照戳留。`compute` = `meshCut`；`photo` = 摘要（各数组的长度 + 散列）；不承重。
   - 留着的必须是普通数据：`hideFace`、`hideEdge` 现在是函数，改成算好的数组（一格一个 0 / 1）。别的字段该是什么还是什么。
   - 谁开：页面起来时开一次（放在 `src/workpiece-view/` 里一个小文件，不写在 `boot.ts` 里面），显示那一层和吸附的留着的一份都拿同一个。
2. **两处都读它**：`displayGeometry` 不再自己切；能吸的样子的 `compute` 里读「切好的」那一份（同一样东西、同一个戳，允许；别的东西的不许）。
3. 一样东西不在世界里了，留着的放掉（照能吸的样子现在的做法）。

**常驻的检查**：不新加（进了名单，乱走时自动对照）。弄坏一次确认会红：切好的那一份该重算时交回旧的。

**量**（一万面的球）：挪一个点落定之后，显示重拿加吸附第一次问，一共切几次、多少毫秒（改前两次，改后一次）；留着的多了多少字节。

**不许做的**：改切法、改显示出来的三角形和线；留着的值里带函数或者读的面；动 `walk` 的六处；为了量得好看去动别的。

**停下来问的**：显示出来的东西和改之前有一个数不一样；窄的读法挡住了 `meshCut` 现在在读的列。

**报**：三句 + 上面的数 + 名单现在的每一行。做完停下，等 user。

## 第四十二刀：操纵手柄（user 批 20 分钟；统筹估的是 30）

> **2026-11-26 19:0x 序号再顺移一位（user 1.736：「编号顺移，42 20 min」）**：四十一 = 底座补齐（做完）；**四十二 = 操纵手柄（20 分钟）**；四十三 = 算出来的数据收成一套（30 分钟）；四十四 = 切三角形只算一处（20 分钟）；四十五 = 挤出、插入、倒角（时间没批）；四十六 = 切割、环切；四十七 = 合并点、选成环、扩选、软选择；四十八 = 接持久化；四十九 = 收尾。这一页里 18:20 到 19:00 之间写的「第四十二刀」到「第四十八刀」，没改到的地方照这张对照往后挪一位。名单的入口 `tables` 改叫 `derived`（同一条）。
> written 2026-11-26 18:5x by Claude Fable 5.2（Catsup统筹）。小弟 18:43 在第四十一刀里照单子「画手柄的路不通 = 停下来报」停下，这一把另起。

**时间和次序**：开头两件小的（第四十一刀留下的：换了参数什么都没变时那句提示改成说实情；施工记录补一条短的）→ 下面第 1 到 3 步（画风那一层接上、手柄的几何搬进来、画手柄的小文件）→ 第 5 步（底座管手柄、接上移动）→ 旋转、缩放 → 第 4 步（页面上写死的收掉）。每一步一个提交。20 分钟到了，手上这一步做完就停，照实报做到哪；不赶工，不为了凑齐去省规矩，手柄的规矩一条不许改。

**为什么不通**：老的画法是三段——编辑器状态里的手柄 → `src/editor/overlay.ts`、`overlay-lines.ts` 交出「辅助几何」（只有种类和颜色角色）→ `src/look/aux.ts` 的 `translateAux` 翻成线宽、深度、颜色 → 渲染器。新页面（第三十九刀）没走这条路：吸附点和锁轴线是 `boot.ts` 里直接写死线宽、颜色交给渲染器的，**绕过了画风那一层**。

**统筹定的路（不引 `src/editor` 的那两份）**

1. `src/look/aux.ts` 和它牵着的 `stroke-font.ts` 没有引老编辑器的东西，是画风那一层现成的：原地接过来，算新的线的文件（小刀三接界面零件的做法）。
2. 手柄的几何和拾取（`transform-gizmo.ts`、`handle-pick.ts`，和它用到的 `camera.ts`、`plane-gizmo.ts` 里那几个纯数学函数）不认识老结构：照第四十刀的做法搬进新的线，向量改引 `lib/exact-math/vec3`，`PointerFrame` 用新的线自己的；老文件不动。
3. `overlay.ts`、`overlay-lines.ts` 里画手柄的那两小段：搬成新的线里一个小文件，只认手柄这一样，不带老的 `ViewState`。交出的是辅助几何，一律经 `translateAux` 给渲染器。
4. **顺带把页面上写死的收掉**：吸附点、锁轴线也改成「辅助几何 → `translateAux`」。做完之后 `boot.ts` 里不留写死的线宽和颜色。
5. 手柄的规矩、底座管什么、工具从 `ctx.grip` 读什么：照上面第四十一刀「一、操纵手柄」那一段，不变。接上移动、旋转、缩放。

**常驻的检查**：不超过一条，比如手柄弹出来、换朝向、收起这一串之后工件一个字节没变（手柄的状态不进工件）。

**报**：三句 + 图（手柄弹出来；换一次朝向；拖一根箭头到一半）+ 页面上原来写死了哪几样、现在各走哪个角色。

## 第四十六刀：几何引擎收窄·上——立起接口，算法和元婴隔开（user 1.743 批 45 分钟）

> **2026-11-26 19:3x 又插一把、编号自动顺移（user 1.747「可以，你放在合理的地方」）**：四十三 算出来的数据收成一套；四十四 切三角形只算一处；**四十五 引擎手里的那一份进名单**；四十六 几何引擎收窄·上（45 分钟，已批）；四十七 几何引擎收窄·下；四十八 挤出、插入、倒角；四十九 切割、环切；五十 合并点、选成环、扩选、软选择；五十一 接持久化；五十二 收尾。这一页里 19:30 之前写的「第四十五刀」到「第五十一刀」，没改到的地方往后挪一位。

> **2026-11-26 19:2x 插了两把、编号自动顺移（user 1.742：「刀表 以后自动改编号可以吗」——以后插刀统筹自己顺移，不再问）**：四十一 底座补齐（做完）；四十二 操纵手柄；四十三 算出来的数据收成一套；四十四 切三角形只算一处；**四十五 几何引擎收窄·上；四十六 几何引擎收窄·下**；四十七 挤出、插入、倒角；四十八 切割、环切；四十九 合并点、选成环、扩选、软选择；五十 接持久化；五十一 收尾。这一页里 19:20 之前写的「第四十五刀」到「第四十九刀」，没改到的地方照这张对照往后挪两位。

> written 2026-11-26 19:0x by Claude Fable 5.2（Catsup统筹），19:1x 照 user 1.739 改。**user 1.739 定了：做，归肉身，接口成批，内存版要做，放在挤出插入倒角之前单独一把，专门收窄。时间没批，没批之前不开工。**

**user 说的**

- 1.737：「然后复杂的几何操作，是否应该自由建模抽象出一个中间服务层，读的是asset，但是以后我们写几何代码的时候不应该知道asset，我建议要，然后以后硬表面建模也有这个中间层？」
- 1.738：「好处就是把算法，比如环切之类的，和元婴隔开。最好是尽量窄一点，接口的用处就是告诉你你需要什么不需要什么」
- 1.739：「几何的中间层 做，这个归肉身，或者这么说，它负责把不同编辑模式的几何引擎变成深模块窄接口，需要收窄」「接口得是成批的 可以」「一个接口可以有两个实现，测试的时候很有用，建议做」「专门收窄，其他上面的地方比如接线也要收……现在是这个模块能有多独立」

**现状（统筹核过）**：雏形有了——读的那一半（`lib/mesh`、`kernel/adjacency.ts`）、加点建面这些小函数（`kernel/atoms.ts`）、来历（`kernel/provenance.ts`）。没立成一层：算法和命令的壳混在 `src/freeform/commands.ts` 一个文件里；命令里有三处直接读表；小函数的接口上还带着「点名写某一列」这种不归算法管的口。

**两样东西，不是三层（user 1.740 改了统筹的分法）**

> user 1.740：「几何的算法……只认识中间层给的接口 对」「几何的服务（中间层）……错误，接口不懂asset，实现懂」「命令的壳 看看需要不需要吧，也许有点过度设计。只要一个统一的命令注册入口就行，其他的都private」。1.741：「对， 多参考blender」。

| | 是什么 | 懂不懂 asset |
|---|---|---|
| **接口** `MeshView` / `EditMesh` | 几何的话：点、边、面、一圈、谁挨着谁；加点、建面、分边…… | **不懂** |
| 接口的实现一：写在 asset 的表上 | 把接口上的每一句落到表和列上，照来历填别的列 | 懂（只有它懂） |
| 接口的实现二：内存版 | 内存里几条数组 | 不懂 |
| **算法**（环切、倒角、挤出……） | 只对着接口写 | 不懂 |

- **不立「命令的壳」这一层。** 模块对外公开的只有一个登记的入口；算法、两个实现、每条命令那几行胶水（查参数、开网格、叫算法、写选区）都是私有的，不算一层。
- **对着 Blender 看**（统筹照自己知道的写，没现查）：asset 的表 ↔ `Mesh`（属性数组）；这个接口 ↔ `BMesh`（`bmesh_core` 的那些改动 + `bmesh_query` 的那些问法）；算法 ↔ `bmesh/operators`、`bmesh/tools`（倒角在那里）；每条命令那几行胶水 ↔ `editmesh_*.cc` 里各个操作的 exec（它在操作做完之后照输出的槽去改选区）。两处不一样：Blender 进编辑模式时把 `Mesh` 整份转成 `BMesh`、出来时转回去，我们不转，实现一直接在一步里写表；Blender 里每个操作自己叫插值函数管属性，我们是申报来历、规矩表统一填。写算法、起名字、拆小函数时先看 Blender 那一头怎么分的。

**接口（这一层的全部；放在 `src/freeform/kernel/edit-mesh.ts`，只有类型）**

```ts
/** 只读的网格。算法和工具读几何只经它。一个图元 = 它那种图元里的一个行号。 */
export interface MeshView {
  pointAlive(p: number): boolean; edgeAlive(e: number): boolean; faceAlive(f: number): boolean;
  /** 点在哪（米）。成批：rows 里每个点三个数，写进 out。 */
  pointAt(p: number): readonly [number, number, number];
  pointsAt(rows: ArrayLike<number>, out: Float64Array): void;
  /** 一张面的一圈点（照先后）；一条边的两个点。 */
  ringPoints(f: number): number[]; edgePoints(e: number): readonly [number, number];
  /** 谁挨着谁。 */
  edgeRowsOfPair(a: number, b: number): number[]; facesOnPair(a: number, b: number): number[];
  edgesOfPoint(p: number): number[]; facesOfPoint(p: number): number[]; pointUsed(p: number): boolean;
}
/** 能改的网格。算法改几何只经它。每一下申报来历（哪一种、从谁来）；别的列填什么不归算法管。 */
export interface EditMesh extends MeshView {
  /** 这条命令开始时的样子（不跟着改）。 */
  readonly start: MeshView;
  addPoints(...): number[]; movePoints(...): void; copyPoints(...): number[];
  buildFaces(...): { faces: number[]; edges: number[] }; addEdges(...): { rows: number[]; added: number[] };
  splitEdge(...); splitFace(...); joinFaces(...); joinEdges(...); weldPoints(...); setRing(...);
  deleteFaces(rows): void; deleteEdges(rows): void; deletePoints(rows): void; flipFaces(rows): void;
  /** 做成了但有要抱怨的（跳过了几处、被夹住了）。一小块普通数据：代号加几个数。 */
  comment(c: { readonly code: string; readonly [k: string]: string | number }): void;
}
```

- 参数的样子照现在 `Atoms` 上的，没做的照旧明着抛；这一刀不新做小函数。
- **成批**（user 1.739「可以」）：读和改都以一批行号为单位，一个一个问的那几句只是方便的写法；算法里对一大片东西做事时用成批的那几句。
- **接口上没有的**：哪样东西（guid）、表、列、戳、撤销、选区、「点名写某一列」。写选区、写边的标记是登记命令的那个文件里的胶水做的：它开实现一时另拿到一个写列的口和这条命令的账（新长了哪些、谁是谁的一份），算法拿不到。
- `kernel/atoms.ts` 改名跟着接口走（`edit-mesh-on-asset.ts` 这一类，你起），原来定的改名 `core` 不用了。

**这一刀搬什么**

1. 已经换成新写法的五条命令（新建、删除、补面、翻面、边的标记）：几何那一段搬进 `ops/`，一个操作一个文件，签名 `(m: EditMesh, 参数) => 给胶水用的普通数据`；登记和胶水留在 `commands.ts`（私有）：查参数 → 开实现一 → 叫算法 → 写选区。`kernel/make-face.ts`（填面的规矩）是算法，搬进 `ops/`。
2. 命令里三处直接读表的，收到接口后面。
3. **守卫**：`src/freeform/ops/` 下的文件只许 import `../kernel/edit-mesh.ts`（类型）、`lib/exact-math`、同一个目录。弄坏一次确认会红。
4. 工具读几何的口先开好不接：`ToolCtx` 上 `meshView(asset): MeshView | null`（挤出要法向、以后的选成环要邻接，都从它读，不读表）。
5. `comment` 这一刀只到接口：记在这条命令的账上，胶水读得到。往上交到文档（`gestureComments`）是元婴的口，挤出插入倒角那一刀开头做。
6. 还走老内核转接的七条不动。

**硬表面**：这一刀不做。到时候同样三层，中间层自己一份（平面、带洞的环、组是它的词）；底下「来历决定别的列填什么」那一套两家共用。

**常驻的检查**：不新加（守卫那一条算结构上的）。纯搬：现成的全绿、五条命令的乱走一个数不变。

**量**：一万面五条命令各一次，改前改后并排（不该量得出差别；差了 = 接口那一层写啰嗦了，报我）。

**内存版（user 1.739「建议做」）**

- 同一个 `EditMesh` 接口的第二个实现：不靠 asset、不靠文档，就是内存里几条数组（点的位置、每张面的一圈、边）。放在 `src/freeform/kernel/edit-mesh-in-memory.ts`。它不管来历填别的列（没有别的列），只记来历的账。
- 用处一：写算法、试算法时不用起文档。用处二：**当算出来的对照**——公共乱走里，同一条命令在文档上跑一遍、同一个算法在内存版上跑一遍，几何（点的位置、每张面的一圈、边）逐个一样。这条挂进现成的十二条命令的乱走，不另起一个测试文件；先接已经搬成算法文件的那五条。
- 弄坏一次确认会红：让 asset 上的那个实现建面时把一圈倒过来。

**不许做的**：给接口加上面没列的口；算法文件里出现 guid、表、列的名字；为了搬去改算法；内存版里再抄一份算法（两个实现跑的是同一份算法文件）。

**停下来问的**：有一条算法离了表读不了它要的东西（说明接口缺一句，报我，我定加不加）；胶水和算法之间要传的东西说不清归谁。

**报**：三句 + `ops/` 下现在有哪些文件、各多少行 + 接口最后的样子 + 上面的数。做完停下，等 user。

## 第四十七刀：几何引擎收窄·下——模块对外只有一个登记的入口（user 1.751 批 30 分钟：「47 30分钟，然后到这里停，我会帮你整理大局」）

> **做完就停，后面不接别的刀。** 30 分钟的次序（统筹 20:3x 排的，和下面写的不一样的地方以这里为准）：① 一个登记的入口 → ② 认识网格的读法搬进模块 → ③ 守卫 → ④ 四把工具搬进模块、读几何经 `MeshView` → ⑤ 第四十二刀留下的那件（页面上写死的吸附点、锁轴线）放最后，来不及就留着。

> **2026-11-26 19:3x 又插一把、编号自动顺移（user 1.747「可以，你放在合理的地方」）**：四十三 算出来的数据收成一套；四十四 切三角形只算一处；**四十五 引擎手里的那一份进名单**；四十六 几何引擎收窄·上（45 分钟，已批）；四十七 几何引擎收窄·下；四十八 挤出、插入、倒角；四十九 切割、环切；五十 合并点、选成环、扩选、软选择；五十一 接持久化；五十二 收尾。这一页里 19:30 之前写的「第四十五刀」到「第五十一刀」，没改到的地方往后挪一位。

> **2026-11-26 19:2x 插了两把、编号自动顺移（user 1.742：「刀表 以后自动改编号可以吗」——以后插刀统筹自己顺移，不再问）**：四十一 底座补齐（做完）；四十二 操纵手柄；四十三 算出来的数据收成一套；四十四 切三角形只算一处；**四十五 几何引擎收窄·上；四十六 几何引擎收窄·下**；四十七 挤出、插入、倒角；四十八 切割、环切；四十九 合并点、选成环、扩选、软选择；五十 接持久化；五十一 收尾。这一页里 19:20 之前写的「第四十五刀」到「第四十九刀」，没改到的地方照这张对照往后挪两位。

> written 2026-11-26 19:1x by Claude Fable 5.2（Catsup统筹）。user 1.739：「专门收窄，其他上面的地方比如接线也要收」「现在是这个模块能有多独立」。**时间没批之前不开工。**

**统筹核过的现状**

- **写的那一头已经是独立的**：全仓只有 `boot.ts` 一个文件引 `src/freeform`，引的是「登记命令」那一个函数。别人要改网格，只能发命令。
- **读的那一头不是**：认识「这是一份网格、它的表长什么样」的代码散在自由建模外面八个文件里——显示那一层判是不是网格、能吸的样子、拾取、四把工具各自读表、`boot.ts`。这些地方每一处都知道表和列。

> **20:5x 改定（user 1.753：「你确定这样对？元婴不是博物馆，是需要积极改变的」）**：模块对外 = `{ registration, tools }`，`registration` 是一张普通的注册单，一次登记完，没有第二段。为此元婴补两处（`lib/document`）：① 注册单的 `derived(src)` 钩子拿到的 `src` 上加 `addPerAsset`，文档建好之后的 `document.derived.addPerAsset` 拿掉（`document.derived.add` 留给每个视图一份的那种）；② `document.derived.get(name)` 照名字拿到注册单的钩子交回的那一样。显示那一层、吸附照名字读，页面的总接线不再递把手。下面这段里写成一个函数 `registerFreeform(...)` 的地方照这个读。统筹 20:4x 回小弟的「分两段、不动元婴」作废——分两段的根子是第四十三刀把 `addPerAsset` 放错了地方。

**做什么：模块对外只有一个登记的入口，别的全是私有的**（user 1.740：「只要一个统一的命令注册入口就行，其他的都private」）

```ts
// src/freeform/index.ts —— 自由建模这个模块对外的全部：一个函数
export function registerFreeform(to: { commands: CommandRegistry; derived: DerivedRegistry; tools: ToolRegistry }): void;
```

- **写**：登记它的命令（现在就是这样）。
- **读**：它算给别人用的数据——显示用的几何、能吸的样子——由它登记进算出来的数据的名单（`derived`），别人照名字从名单上读，不 import 模块里的东西、不读网格的表。这两样数据的形状（引擎的 `PoolGeometry`、吸附的 `SnapShape`）是用的人那一头定的，模块照着交。
- **工具**：它的四把工具跟着同一个入口登记给底座。工具读几何经 `MeshView`，不读表。
- 做法：认识网格的那几段读法（切三角形、显示用的几何、能吸的样子）和四把工具搬进 `src/freeform/`；显示那一层、吸附、拾取不再自己判是不是网格；`boot.ts` 里只剩叫一次这个函数。工具的底座（`src/tools/base.ts`、`tool.ts`）留在原处，是公共的。
- **守卫**：`src/freeform` 之外只许 import `src/freeform/index.ts`；之外的肉身文件不许引 `lib/mesh`、不许按 `"point" / "edge" / "face" / "corner"` 读表（元婴里守规矩的 `lib/mesh` 自己除外）。弄坏一次确认会红。
- 硬表面以后照同一个样子交它自己的那一个函数。这一刀只有自由建模一个，入口照它实际用到的定，不替硬表面预留口。

**开头先做（第四十二刀留下的，统筹 19:5x 并进来）**：页面上写死的吸附点、锁轴线改走「辅助几何 → `translateAux`」（老画风表里有对应的角色：线 `lock`，标记 `snap`、颜色按吸附的种类）。做完 `boot.ts` 里不留线宽和颜色的数。拍图对一下：吸附点会从现在的青色方点变回老的样子（按种类上色的球）。

**其余是纯搬**：页面上看到的、点得中的、吸得到的一个数不变；现成的检查全绿。

**量**：一万面的球，开吸附拖一帧、挪一个点落定之后显示重拿，改前改后并排。

**停下来问的**：有一处读法搬不干净（它同时在读网格之外的东西）；入口上要加上面没列的东西。

**报**：三句 + `src/freeform` 之外还有哪些文件认识网格（应该只剩元婴的 `lib/mesh`）+ 这份登记最后的样子 + 上面的数。做完停下，等 user。

### 补（第四十二刀）：到点没做完的三样（user 1.745 批：「继续做完，再给10分钟」；排在第四十三刀之后）

**10 分钟的次序（统筹排的）**：下面的 1（旋转、缩放接上）→ 3（拍三张图）→ 2（页面上写死的两样）。到点手上这一样做完就停，照实报；2 来不及就留着（欠账已记）。

> written 2026-11-26 19:2x by Claude Fable 5.2（Catsup统筹）。第四十二刀 18:59–19:18 做到第 4 步（底座管手柄、接上移动）。

1. 旋转、缩放接上手柄（各自那一家把手；规矩照老的；没开时点空处照移动那样走老的三分法）。
2. 页面上写死的两样改走「辅助几何 → `translateAux`」：锁轴线（现在写死：线、宽 2 像素、三色加灰、穿透）、吸附点（现在写死：10 像素方点、青色、穿透）。做完 `boot.ts` 里不留线宽和颜色的数。照老的画风表里它们各自的角色；老的里没有对应角色 = 停下来报我。
3. 拍图的脚本加三张：手柄弹出来、换一次朝向、拖一根箭头到一半。

## 第四十五刀：引擎手里的那一份进名单（user 1.747「可以，你放在合理的地方」；时间照统筹估的 25 分钟）

> **2026-11-26 19:3x 又插一把、编号自动顺移（user 1.747「可以，你放在合理的地方」）**：四十三 算出来的数据收成一套；四十四 切三角形只算一处；**四十五 引擎手里的那一份进名单**；四十六 几何引擎收窄·上（45 分钟，已批）；四十七 几何引擎收窄·下；四十八 挤出、插入、倒角；四十九 切割、环切；五十 合并点、选成环、扩选、软选择；五十一 接持久化；五十二 收尾。这一页里 19:30 之前写的「第四十五刀」到「第五十一刀」，没改到的地方往后挪一位。
> written 2026-11-26 19:3x by Claude Fable 5.2（Catsup统筹）。接在第四十四刀之后（放这里的理由：它和前两刀是同一件事——算出来的数据全部进名单；做完之后名单外留着的 = 0）。设计 = `ai-docs/20261126-expansion-merge-and-engine-held-design.md` 第五节。做完停下，细报，等 user。

**是什么**：渲染引擎手里留着每份形状的网格和位置表（在显卡上），是照我们给的数据抄过去的，也是算出来的数据。它什么时候来拿新的由引擎自己的帧定。这一刀让它进名单，乱走时自动对照。

**做什么**

1. **引擎多一个只读的问法**（引擎和显示之间那份接口上，不是元婴的契约；统筹定，已报 user）：我手里每份形状的摘要——几何一个、位置表一个。摘要 = 收到那份数据时顺手算的（各数组的长度 + 散列）。真引擎和假引擎都要有；摘要怎么算写成一个公共的小函数，两头用同一个。
2. **登记进名单**（`derived.add`，名字你起，照现成的起法；每个视图一份，带视图的名字）：
   - `rebuild` = 叫引擎全部重拿；
   - `snapshot` = 先叫引擎把账上的拿完（就是它每帧开头做的那一下），再问它手里的摘要；
   - `scratch` = 现在从头问显示那一层每份形状该是什么，拍同样的摘要；
   - 不承重。
3. 乱走时自动对照（现成的）。看住的是整条路：显示那一层把账翻成「哪几份要重拿」翻得对不对、引擎重拿得对不对。现有专门看这条路的测试，和名单重复的那一段删掉。

**弄坏两次确认会红**：显示那一层少报一份要重拿的；引擎收到要重拿却不拿。

**量**：一万面的球，挪一个点落定一次，引擎重拿多花多少（算摘要那一下；指导意见）。

**不许做的**：把显卡上的数据读回来比；引擎为了答这句问法多留一份顶点数组；改显示那一层怎么翻账。

**停下来问的**：真引擎那一头拿不到收到的数组（已经交给显卡、手里没有了）——那就在交出去之前算，位置不对报我；`snapshot` 里叫引擎「把账上的拿完」在测试里做不到。

**报**：三句 + 名单现在的每一行（名单外留着的应该是 0）+ 两次弄坏各红在哪 + 上面的数。做完停下，等 user。

## 第四十八刀：面的角进接口，当一等的图元（user 1.754 批 15 分钟；统筹估的是 30；接在第四十七刀之后，做完停）

> **15 分钟的次序（统筹排的；20:5x 改小）**：接口上加角 → 两个实现跟上 → 对照加比角、弄坏一次 → 挪点开算法文件并进对照。**「没做的那几个改动在类型上留好角的来历」拿掉**（统筹开大了：替还没做的东西预先设计；那些参数的形状留到做它们的那一刀定）。`PerAsset` 上没人叫的 `forgetExcept` 顺手拿掉。

> **2026-11-26 20:5x 又插两把、编号自动顺移（user 1.752「修」）**：四十七 几何引擎收窄·下（在做，做完停）；**四十八 面的角进接口；四十九 命令出错收成两种（`comment` 通道）**；五十 挤出、插入、倒角；五十一 切割、环切；五十二 合并点、选成环、扩选、软选择；五十三 接持久化；五十四 收尾。这一页里 20:50 之前写的「第四十八刀」到「第五十二刀」，没改到的地方往后挪两位。**user 1.751：第四十七刀做完就停，他来整理大局；下面这两把的时间都没批。**
> written 2026-11-26 20:5x by Claude Fable 5.2（Catsup统筹）。user 1.752：「面的角在接口上不是一等的。 修，我一开始的设计就是一等的」。

**为什么**：属性规程第三节里角是一类图元（某张面的某个顶点，一张 n 边形面上有 n 个）；表里角本来就有自己的行（`corner.point`、`corner.face`、`corner.next`，`face.corner` 指着第一个角）。第四十六刀立接口时只留了点、边、面，是统筹单子的漏。贴图坐标、每个角上的数据以后都挂在角上，按角切开、按角写值都要经它。

**接口上加的**（`src/freeform/kernel/edit-mesh.ts`）

```ts
// MeshView
cornerAlive(c: number): boolean;
/** 一张面的一圈角（照先后，从这张面的第一个角起）。ringPoints(f) 留着 = 这一圈角各自的点。 */
ringCorners(f: number): number[];
cornerPoint(c: number): number;
cornerFace(c: number): number;
/** 用着这个点的角（活着的）。 */
cornersOfPoint(p: number): number[];
// EditMesh
/** 建面多交回每张新面的一圈角（照环的先后）。 */
buildFaces(rings): { faces: number[]; edges: number[]; corners: number[][] };
// 翻面：角的行不变，先后倒过来（现在就是这样，写进说明）。
// 还没做的那几个（分面、并面、换一圈点、焊点、拷贝）做的时候：每个新角申报来历——从哪个老角来、是一份、还是在老面上哪个位置取样（规程第四节）。形状这一刀先定在类型上，实现照旧明着抛。
```

- 头注释里「一个图元 = 它那一种图元里的一个行号」改成四种：点、边、面、角。面边、面的一侧（规程里的第五、六类）表里还没有，等有了再进。
- 两个实现都要有：内存版给角也留行，行号怎么分配和写在 asset 表上的那个一样。
- 公共乱走里的对照加比角：每个角在哪个点、哪张面、在环里第几个。弄坏一次确认会红（建面时角的先后错一位）。
- 胶水那边写列的口本来就认 `corner` 这一种表，不用动。
- 开头顺手（第四十六刀留下的）：挪点开 `ops/transform-points.ts`，并进对照。

**不许做的**：给角另起一套身份（它就是角那张表的行号）；在接口上出现 `corner.next` 这种表里怎么串的细节。

**报**：三句 + 接口最后的样子 + 对着 Blender 的面角（BMLoop）看还差什么。

## 第四十九刀：命令出错收成两种，`comment` 通道接通（user 1.755 批 15 分钟；统筹估的是 35；接在第四十八刀之后，做完停）

> **15 分钟的次序（统筹排的）**：元婴的两个口（先单独提交）→ 命令登记那一层查参数的地方改成 `comment` → 中间层的 `comment` 接上、补面的字符串改掉 → 工具的 `settled` 改成拿 `comment` → 清点剩下的命令列成表。到点照实报做到第几步。
> **20:5x 改小（统筹开大了）**：不要 `document.gestureComments` 那张和 `gestureCommands` 对着、跟着退回记号走的清单。元婴只加两样：命令里说一句的口；文档上一句问法「最近一次叫命令时它说了什么」（下一次叫命令就换掉；不留清单、不管退回、不进历史、不进文件）。底座每叫一条命令之后读一次，这一帧要用的自己攒。下面正文里写 `gestureComments` 的地方照这个读。

> **2026-11-26 20:5x 又插两把、编号自动顺移（user 1.752「修」）**：四十七 几何引擎收窄·下（在做，做完停）；**四十八 面的角进接口；四十九 命令出错收成两种（`comment` 通道）**；五十 挤出、插入、倒角；五十一 切割、环切；五十二 合并点、选成环、扩选、软选择；五十三 接持久化；五十四 收尾。这一页里 20:50 之前写的「第四十八刀」到「第五十二刀」，没改到的地方往后挪两位。**user 1.751：第四十七刀做完就停，他来整理大局；下面这两把的时间都没批。**
> written 2026-11-26 20:5x by Claude Fable 5.2（Catsup统筹）。user 1.736（`comment` 定名）、1.752：「命令出错也修。但是有两种，well defined自己不panic的是comment。未知错误还是丢」。

**两种（user 定的）**

| | 是什么 | 怎么说 | 命令怎么收场 |
|---|---|---|---|
| 认得的 | 命令自己认得、自己处理、不慌的：只做了一部分；这一下做不成而且说得清为什么（这一圈补不了面、挤出是 0、宽度被夹住） | `comment` | 照常结束，可能什么都没写 |
| 不认得的 | 没料到的错、坏了不变量 | 抛 | 整条不写 |

- ~~统筹的读法：调的人给错了参数算「不认得的」那一边，照旧抛。~~ **user 1.755 改：「检查参数应该是comment」**——参数检查不过也是认得的那一种：`comment`，命令照常结束，一格不写。抛只留给没料到的错。

**做什么**

1. 元婴的口（样子在契约页「命令的三种结果」那一节，标题跟着改成两种）：命令里 `comment(c)`；调用的人 `document.gestureComments`（和 `gestureCommands` 对着，退回记号跟着退，落定后清，不进历史不进文件）。**动元婴，写完先单独提交，统筹逐行读。**
2. 逐条清点十二条建模命令和九条部件命令：现在用抛、用交回一个字符串、用交回空来表示「认得的做不成」的，列一张表发统筹，统筹定哪些改成 `comment`；定了再改。已知的：补面交回字符串。
3. 中间层接口上的 `comment` 接到元婴的口上；工具接口里 `settled(ctx, results)` 改成 `settled(ctx, comments)`，工具不再看命令的返回值；小窗里「按这个值做不成」的话从 `comment` 来。
4. 属性规程第六节的「报告」并进来（哪几列的值不是干净照来历得来的 = 一种 `comment`）。

**常驻的检查**：不超过一条——随机乱走里，命令结束之后工件没变的，要么有 `comment`、要么这条命令本来就可以什么都不做；不许悄悄什么都没做。

**报**：三句 + 那张清点的表最后怎么分的 + 元婴两个口最后的样子。



## 第五十、五十一刀（合并；user 1.772 批 40 分钟，1.777 为第五处另给 15 分钟）：元婴四处，另加第五处

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-26 21:4x。来历：user 1.754 让统筹想还应该动元婴的；1.759「1345同意，2同意但是需要讨论一下」；1.760「那么问一句」「12并同意」。原来的五处，①② 并成这里的第一处。
> 名字：user 1.774「step叫historystep，好懂一点」→ `topHistoryStep`、`HistoryStepId`（原来写的是 topStep、StepId）。
> 都动元婴：**每一处单独一个提交，统筹逐行读**。新名字都是暂定的，统筹报给 user。到 40 分钟停在哪报哪。

**一、历史最上面是哪一步；换参数重做上一步**

`lib/document` 加两样：

- `topHistoryStep(): HistoryStepId | null`——现在撤销历史最上面是哪一步；没有 = null。`HistoryStepId` 是一个数，每落定一步给一个新的，只在内存里有意义，不进文件。同一步撤销再重做回来，还是原来的号。
- `adjustLastGesture(step: HistoryStepId, commands: readonly Call[]): HistoryStepId | null`——把最上面那一步换成这一串命令重做。
  - `step` 不是最上面那一步 = 抛（调的人先问 `topHistoryStep()`）。有手势开着 = 抛。
  - 新的一串和那一步记下的一字不差 = 什么都不做，交回原来的 `step`。
  - 新的一串跑出来什么都没变 = 原来那一步原样留着，交回 null。
  - 成了 = 新的那一步顶替原来那一步（历史里不多出一步），交回新的 `HistoryStepId`；发布一次。
  - 中间抛了 = 回到原来那一步还在最上面的样子，原样往外抛。
  - `lastComments()` = 新的那一串里最后跑的那条说的。
- `commitGesture()` 的返回不改。落定之后要这一步的身份，问 `topHistoryStep()`。

肉身跟着改：

- `src/tools/base.ts` 的 `changeAfterthought`：现在那一串（重新打开、比命令、回到开头、换命令、落定、什么都没变再重做回来）换成「问 `topHistoryStep()` 是不是记下的那一步 → `adjustLastGesture`」。`sameCalls` 没人用了就删。
- 落定后改参数的小窗记下 `HistoryStepId`。底座自己听账：`topHistoryStep()` 不是记下的那一步了 = 小窗收起。`src/app/boot.ts` 撤销、重做里那两句 `base.closeAfterthought()` 删掉。
- `reopenGesture()` 还有没有别人用，报一句；没人用了先不删。

**二、清掉撤销历史**

- `document.clearHistory(): void`——撤销、重做两头都清空；数据不动；有手势开着 = 抛。之后 `canUndo()`、`canRedo()` 是假，`topHistoryStep()` 是 null。`lib/undo` 里有现成的就转手。
- `src/app/boot.ts` 开机建完场景之后叫一次。验收：开机后一直撤销，撤不动，页面不坏。

**三、每样东西一份的数据，东西没了就放掉**

- `addPerAsset` 留着的那一份：发布之后，已经不在了的东西的那一份放掉。东西被撤销带回来 = 重新算。名单上的照片跟着少。不加新的口。

**四、显示那一层自己立的「发布过」的记号删掉**（11-26 22:18 第三次改；前两稿「一本账只记发布过的」「加一句问法 `modifiedSincePublish`」都作废）

- 第一稿作废的原因：查环的规矩在落定的门里问部件图，门在发布之前，账必须连没发布的也有。
- 第二稿作废的原因：要答那一句，得把第十六刀第 4 段（28532dda）有意删掉、还上了守卫的那一族（`unpublished`）接回来。
- 现在：**元婴一个口都不加。** 只动 `src/workpiece-view/scene-source.ts`：`Book` 上的 `published` 和构造里那条订阅删掉，`take` 每次直接翻底下两本账；`eyes`、`reset` 不动；文件头的说明跟着改。
- 为什么可以删【统筹读代码的结论】：那个记号挡的只是「上一次取了之后还没发布过 = 这次不翻」。发布过一次之后又写了、还没发布的那一段，它本来就挡不住。引擎只在一帧开头来拉，写的人在同一个事件里写完就发布。

**五、「查参数不过」的接法收到元婴一处**（统筹 11-26 21:55 加的，排最后，时间不够就不做、报统筹）

第四十九刀做完之后的现状：自由建模自己有一个私有的 `BadArgs` 加一个模块里的全局变量 `mayHaveWritten` 来猜「写过没有」；部件那 9 条命令（元婴）自己的检查还在抛。

- 登记那一层（`lib/command-registry`）对外给一种错，类名 `CommandCanceled`（user 1.779 定；原来叫 `BadArgs`），任何登记的命令都能抛它，**构造时带一整句 comment（代号 + 字段）**。登记那一层接住：这条命令到现在一格没写 = 把那一句原样说出去、交回 undefined；写过了 = 原样往外抛。登记那一层自己查参数样子的那几处照旧说 `badArgs`。
- **代号怎么起（user 1.778）**：「错误名字尽量写原因实质而不是意图，比如cannotfill关键是某些几何情况」。代号写当时是什么情况，不写想做什么没做成；一种情况一个代号，相关的行号、条数当字段。`cannotFill` 收回，补面那十来种原因各起各的，什么时候改等 user 批时间。
- 「写过没有」：`lib/undo` 的 `WritePass` 上加一个只读的数 `editVersionCounter`（user 1.780 定名；原来叫 `writes`），用这张通行证每写一下加一，加在 `Workpiece.beforeWrite`；登记那一层叫 run 之前记下，接到 `CommandCanceled` 时比前后。写了又写回去也算写过。
- `badArgs` 分两类（user 1.779）：登记那一层查参数的样子照旧说 `badArgs` + why；命令自己查出来的情况各起各的代号。这一刀只做机制，现有的地方先抛 `CommandCanceled({ code: "badArgs", why })`；小弟做完交一张「命令自己查出来的情况」的表，统筹起代号，下一小刀统一换。
- 自由建模删掉自己的 `BadArgs` 和 `mayHaveWritten`。
- 部件那 9 条里查参数的 `bad()`（`part-commands.ts` 第 96 行往后：已经在了、是它自己、给了两样、不在、重了、摆的不是同一样）改抛它；第 38–72 行「读不出来」的是数据坏了，照旧抛。

**次序**：四先清点发出去；等回的时候做一；然后四、二、三、五。

**会红的**

- 一：公共的随机乱走加「换参数重做上一步」这一种走法（顶替、什么都没变、一字不差、抛了回去），之后撤销重做照旧对得上。
- 四：一步开着、写了还没发布时来取 = 取到这一段；随后发布、再取 = 不重复不漏，引擎那边的样子和从头重拿的一样。一次性的，跑完删。
- 二、三：各弄坏一次给统筹看，跑完删。

## 第五十二、五十三刀：instanced object 的表（原来编号 53、53½；时间没批，批了才发）

> 写的人：Claude Fable 5.2（Catsup统筹），2026-11-26 21:3x。设计和出处 = `ai-docs/20261126-objects-and-instance-list-design.md`（第一¾节为准）。user 1.763「物体表用工业界的方法做」；1.765–1.768：instance、instance id、照 ECS、不进文件、object 这个词不留。

**词（只有这几个）**

**两层的词（user 11-26 1.771：「definition part owner」「instancedobject parent children」）**：设计那一层 = definition、part、owner；场景那一层 = instanced object（类型名 `InstancedObject`）、parent、children。owner 和 parent 分属两层，不混用。

- definition、part、owner：照旧。
- **instanced object**（下面说短了就是 instance；user 1.770 定名）：场景里真的东西。从 definition 实例化出来、载进内存的那一份——根自己，或者某个部件在某一条路上的那一次。表里一行。现在的 `ExpandedObject` 就是它，只是走一遍就丢。
  - 实例化之后它可以脱离 definition（user：「车一开，轮子一掉，就脱离definition的定义了」）。所以【统筹的读法】：parent 是这一行自己的一列，不是每次从设计现算的；一行可以没有 part（根现在就没有）。
  - 今天编辑器里每一行都还跟着设计，所以整张表能从设计重走出来、能拿来对照。这是今天的事实，不写成表的定义。
- **instance id**：一个数 = 下标加代数。只在内存里有意义。
- **路**：从根下来的一串部件的 GUID（现在的 `path()`）。能存。
- **parent、children**：instance 之间的。和 owner 不是一回事：owner 是一样东西，parent 是一个 instance。
- object 不是名词。「这里该有一个、可能没载进来」就是一条路。

**表**（元婴，`lib/expansion/instances.ts`；一个根一张；登记进名单）

- 一行一个 instance，列按下标排、定宽：parent、part、asset、matrix（12 个双精度）、hidden、locked、layer、missing、looped。列名和意思照 `ExpandedObject`，不另起。
- 读法：`root`、`alive(id)`、`instance(路)`（没有 = undefined）、`path(id)`、`parent(id)`、`children(id)`（照部件的先后）、每一列一个读法；另有按下标成批读列的口，给显示和引擎的 for 循环。拿死的编号读 = 抛，`alive` 除外。
- 今天根下面的全部实例化；表的定义不承诺「全部」。
- 绕回来的、找不到的，照 `walk` 现在的规矩：占一行，下面不再有。

**怎么保持对**

- 照账补。某个定义的 parts 变了 → 它的每一个 instance 下面那一层重对（多的生、少的死）。某个部件的位置、藏、锁、层变了，或者某个定义自己的这几样变了 → 受影响的行连同下面的重算那几列。
- **还活着的 instance，编号不变。** 死了再生的不保证一样。
- `rebuild` = 整张丢掉、用 `walk` 重走，编号全换。
- 每次交出「这一次生了哪些、死了哪些、哪些的列变了」，给后面照着补的人。形状照元婴里现成的账，不另发明。

**硬规矩**

1. instance id 不进文件、命令的参数、撤销历史、选区。这些地方写路。点中的结果拿到 instance id，当场换成路再往下传。
2. 和「从头重走」对照时按路对，不按编号对。

**会红的**

- 名单的自动对照：照账补出来的每一行每一列 = 从头重走的（按路对）。弄坏一次：漏补一种变动 = 红。
- 公共的随机乱走加一步：随时把表 `rebuild`（编号全换），之后照旧走，所有检查照过。弄坏一次：让某处把编号留过一次 `rebuild` = 红。
- 按字眼查的守卫加一条：`InstanceId` 不许出现在 `lib/catsup-file`、命令的参数类型、选区的类型里。

**第五十二刀（统筹估 45 分钟）**

0. 先清点，5 分钟内发统筹，回了再动手。现在所有「从根走」和「自己认世界里哪一个」的地方——`src/workpiece-view/scene-source.ts` 的四处 `walk`、`src/snap/world.ts`、`src/freeform/tools/create.ts`、引擎的 `placementsDigest` 和「这份形状的第几个」、`src/app/hierarchy-window.ts`——每处一行：现在怎么认、换成读表的哪一句。同一份 document 同时有几个根在用，也报。
1. 表、读法、照账补、`rebuild`、登记进名单。
2. 上面三样会红的。
3. 接第一处读的人：`src/snap/world.ts`。

**第五十三刀（统筹估 35 分钟）**

- 显示那一层的四处 `walk` 改成读表；引擎里「这份形状的第几个」换成 instance id；拾取的结果交 instance id、当场换成路；选中的标记照路找 instance。
- 做完之后 `lib/expansion` 外面没有人叫 `walk`（守卫）。
- **收尾交一张事实清单（user 1.773 要的，统筹拿去判断；只列事实，不判断收不收）**：新的线里每一处自己留着的算出来的东西、自己认「世界里哪一个」的地方——在哪个文件、留的是什么、按什么认（路、instance id、第几个、自己的行号）、在不在名单上、什么时候重算。元婴里现有的几张图（依赖图、部件图、摆放的账）各自现在管什么，也各列一行。

**清点之后定的（11-26 22:47；和上面写的不一样的地方照这里）**

1. `src/app/hierarchy-window.ts` 是老线，不在范围（上面第 0 步里那一处是统筹写错的）。
2. 绕回来的、找不到的：表里各占一行，下面不展开。`walk` 自己会往绕回来的下面走，现在是来的人各自停的；这条规矩收进元婴。
3. 藏着的那一枝表里有行。「这一行画不画」只写一处：hidden、missing，加一个「这个层的眼睛开没开」的判断；`scene-source` 和 `snap` 共用，**两处传同一个真的眼睛**。锁不归它。（11-26 23:05 统筹改：① 原来写的 looped 是统筹写错——绕回来的那一行自己照画、只是不往下，照现在的行为；② 这个函数是显示的词，放肉身里显示和吸附都够得着的一处，不当元婴的口；③ `document.instances(root)` 对外只交读法（root、alive、instance、path、parent、children、各列、columns、cursor），名单那五样和 close 不上读的面。）
4. `lib/editor-scene` 的 `assetAtPath(root, 路)` **不换**：它答的是设计那一层的问题（这条路指着哪样东西），没有实例化也要答得出。
5. 一个根一张表。document 上按根取表：第一次问才建，**不放掉，跟 document 同寿命**；名单上每张各登记一行。（app 里现在只有一个根；测试里一份 document 同时开两个。）根那样东西不在了 = 表里一行、标着找不到；撤销回来照账补回来，根那一行的 id 不变。（11-26 23:12 统筹改：原来写的「根没了就放掉」收回——拿着表的人会因为别人问了另一个根而被关掉，吸附那边为它长了「每次现问、比是不是同一张」的补丁；它也没解决还在、但没人看了的根。根多了怎么放记在欠账页，到时候照「谁拿着」来设计。）
8. （11-26 23:12 加）接了表的账的地方不再开摆放的账（`PlaceChanges`）：摆放、藏、锁、层、生、死都在表的账里。吸附、显示都照这条。做完 `PlaceChanges` 没人读了写进事实清单，先不删。
9. （11-26 23:2x 加；小弟做显示时停下来问的）**一个活着的 instance id，它的 parent、part、asset 一辈子不变**；会变的只有 matrix / hidden / locked / layer / missing / looped。部件改指（摆的东西从甲换成乙）= 那一行连同下面整枝死、新的一行生。账里死了的那些行带上死时的 asset（`diedAsset`，和 `died` 一一对上；名字暂定）。起因：显示要知道「哪份形状少了一个摆放」，行一死就读不到它原来摆的是谁；换了摆的东西时旧的那份少了一个摆放，账里也看不出来。显示不自己留「id → 形状」的对照。
6. `SceneSource` 的「这份形状的第几个」换成 instance id，contract 跟着改；`pathOf(pool, i)` 在 src 里没人用，删掉。选中的标记交 instance id。
7. `src/snap/cache.ts` 认回同一个摆放，从拼路的字符串改成认 instance id；拾取的结果交出去之前换成路。

**停下来问统筹的**：要给表加上面没列的列或读法；照账补需要元婴现在没有的账；有东西非存 instance id 不可。

## 第五十四刀：实例图收尾（user 1.783：都做、刀少一点、放在做工具之前）

> 统筹 2026-11-26 夜。时间等 user 批（统筹估 45 分钟）。**第 0 步先清点发统筹，回了再动手**：第 2 条的读法要什么形状（显示拿到行之后怎么成批读矩阵）、第 3、4 条现在各住在哪。动元婴的单独提交，统筹逐行读。

1. **删「摆放变了」的老账**（user 1.783「删」）：`lib/expansion/place-changes.ts`、`document.placeChanges`、登记单上的 `placeChanges`、名单上那一行、`test/document-walk.test.ts` 里测它自己的三条。`place-book.ts` 部件图还在用的留着，只有老账用的那一半删掉。取代它的是 instanced object 的表自己的账（`cursor()`：生了的、死了的带死时摆的是谁、列变了的）。
2. **表加一个读法：摆着这样东西的那些行**（表里已经有这份索引，没对外）。显示找「某份形状的全部摆放」改用它：不再从根往下走表、不再问部件图。名字统筹报 user，暂定名小弟清点时提。
3. **每样东西的显示几何**收进「每样东西照戳留一份」那一族（和能吸的样子、切好的网格一样登记），显示的上游不再自己留。
4. **选中的标记**从产品页搬出来，进名单一行（留着的 = 现在交给引擎的那一份；从头算的 = 照选区和表现算）。

- 会红的：名单的对照（第 3、4 条新登记的两行自动进公共乱走）；第 2 条的读法对笨办法（把表从头扫一遍，挑出摆着这样东西的行）。
- 不做：给表加别的列；动吸附（下一刀）。

**清点之后定的（11-27 00:3x；和上面写的不一样的地方照这里）**

1. 第 2 条的读法是两个原子（小弟提的，统筹同意）：`instancesOf(asset)`——摆着这样东西的活行的 instance id，先后稳定（一行活着的时候，它相对别的活行的先后不变），画不画不归它；`matricesInto(ids, out)`——成批读矩阵，有一个不是活的 = 抛、out 一格不写。名字暂定，统筹报 user。
2. **槽号不出元婴**：出去的号只有 instance id（过期一读就抛）。显示不用 `columns()`；`columns()` / `InstanceColumns` 产品里没人用的话记进第五十六刀删。
3. **第 3 条取消**：显示几何本来就哪儿都不留、每次现算，没有游离的东西可收（统筹 11-26 23:35 那张清单里读错了）；不为它新开一份留着的。
4. 第 4 条照做：产品页里留着的那一份搬到 `src/workpiece-view` 里一个小的持有者，名单上一行。
5. `place-book.ts` 里只有老账用的那一半（边的回调）连同老账一起删。

## 第五十五刀：吸附直接读表（user 1.783）

> 时间等 user 批（统筹估 40 分钟）。**先清点发统筹**：谁读吸附的世界里每个摆放的哪几栏（拾取、工具、屏幕索引）；工具现在从 `ctx.world()` 拿的东西里，哪几样要换地方拿。

- 吸附的世界里每个摆放那条记录（id、路、形状、矩阵、层级档、锁）不再留：路、矩阵、锁直接读表的列；形状照旧按东西查；「相对当前这一层是什么」只算一处（显示那边已有一份的话用同一份，清点时报）。
- 名单上「世界」那一行拿掉；屏幕索引留着，它的从头算的对照改成从表摆。
- 不调任何数值、门槛、权重（几何轮的事，user 1.756）。红了先报，不改查法。

**清点之后定的（11-27 00:5x；和上面写的不一样的地方照这里）**

1. 世界只留：表、这一次摆的 instance id（深度优先、画得出来、有形状的）、帧、每个 id 的档。路、矩阵、锁问表；形状照旧按东西查。读的人（拾取、两套吸附、屏幕索引、工具）手里拿的从那条记录换成 id。元婴不加口。
2. **名单上「世界」那一行留着**（上面写的「拿掉」作废）：世界还留着 id、档、帧，是算出来的东西；它的从头算照 `walk` 摆，正好从用的人这一头对表。拍照内容不变。屏幕索引那一行的从头算也照旧。
3. 世界是活的读法，只在两次写之间用，要留值自己拷（user 1.782 的规矩）；写进 `SnapWorld` 的说明。小弟查过：新的线的工具里只有按下时留的帧是跨写的，它本来就是值。
4. 层级档新的线只有吸附这一处在算（第 1 版那张表在老线，随老线走）；改成按表算，意思不变。
5. 「没写再问 = 同一个对象」那条检查留着。

**「55 补」（user 1.786「没做完的一起做」：第五十四刀没做完的两件，吸附做完接着做，不另开刀；上限 30 分钟是统筹给的）**

1. 乱走开头的场景补厚的补丁落下来（一份有几何的形状摆两处、选区落到画得出来的摆放上；column-sums 门槛 250 → 200，只是覆盖下限）。
2. 查它带出来的那条红（被拒的「改上一条命令」抛了之后东西变了）。先报抛的是哪句、走的哪条路、原来那一步在哪，再动产品代码。是元婴的毛病 = 单独提交，统筹逐行读；合同：这个口不管从哪里抛，抛了 = 回到原样。
3. 落完把「矩阵错位」「写过不现算」「少交最后一个」各弄坏一次，要红。

## 第六十刀（原五十六、五十七、五十八）：收紧一轮（user 1.783、1.795：先系统地找收紧的机会、全部放在一起，再从高处重新审视接口的设计，找规律、找大的结构；统筹先做这份审视，写完给 user，再定施工）

> **怎么审（user 1.817，11-27）**：「到时候研究怎么收紧的时候，对着大局图想，就大概能明白每个口是干什么的，不该干什么，该干什么，少干了什么，多干了什么。」
> 做法（统筹的读法）：拿 `ai-docs/old-big-pictures/20261127-code-and-design-map.svg` 当底，按图上的器官一个个过；每个器官对邻居开的口列出来，每个口填五栏——是干什么的、不该干什么、该干什么、少干了什么、多干了什么；判的依据是图上那一格写的职责。各器官的结果摆在一起再找规律（user 1.795）。


> 时间等 user 批（统筹估 30 分钟）。

1. 「号只在两次写之间有效」的两样守卫（契约页那一节；user 1.782：不要弄复杂）：已有的守卫文件里一条按字眼查的；公共乱走里一种捣乱（两笔之间插撤销和别的写，之后要么照常、要么明着取消）。
2. 前两刀之后没人用的口、文件、参数删掉（清点列出来；元婴的口统筹报 user）。
3. 第五十二到五十五刀新加的口过一遍，能窄的窄。
4. 测试里手写的「哪些代号算取消」的名单改成不靠名单：要一个结构上的信号，接口统筹先定。
5. 引擎里「挑哪个摆放画在最前面」换了认法，补一张无头截图。
6. 统筹自己：补读没逐行读的那几块（显示的上游、引擎那两处的改动）。

**统筹 11-27 00:3x 勘探出来的候选——只是底稿，不作数**（user 1.785：「我是说54 55好了勘探一下新的情况」。统筹把 1.784 读错了先后，在第五十四、五十五刀之前就查了；这两刀做完之后照新的样子重新勘探一遍，以那一次为准。下面是第五十四刀之前的样子，自己读代码和搜的，没跑测试。）

- 查过、干净的：肉身绕过 index 直接伸进元婴里面的文件 0 处；空的 catch 0 处；console 输出 0 处；`ToolCtx` 的 16 句问法都有工具在用；新的线里把路拼成字符串当身份的只剩表自己拍照的两处；新的线的测试里的待办只有吸附那一条（归几何轮）。
- 7. **元婴对外没人用的口**。`Document` 的 30 个口里产品代码没人叫的 7 个：`reopenGesture`（已被 `adjustLastGesture` 取代）、`gestureCommands`（只有测试叫）——这两个可以删；`placeChanges`（第五十四刀删）；`checkRules`、`onBroken`、`dependency`、`setWriteLock`（等界面和修改锁）留着。各库 index 交出去、库外面产品代码没人叫的函数：`lib/expansion` 的 `usesAt`（连测试都不用）、`effectiveProperty`（只测试）；`lib/dependency` 的 `rewriteRefs`（没人）、`eachRefIn`、`isRef`（只测试）；`lib/undo` 的 `copyArgs`、`copyJson`、`sameArgs`、`jsonIdentityBuilds`（没人）；`lib/document` 的 `inspectDocument`（只测试）。`lib/catsup-file`、`lib/binary-layout` 的不算（等接持久化那一刀）。随签名带出去的类型不算。
- 8. **最底层容器里的全局状态**（`lib/undo/json.ts` 模块顶上五个会变的：`NUMS`、`BUILDS` 两个计数，`inBusy` 一个记号，`INDEXED_BY` 一张登记，`INDEX` 一份按清单对象留着的身份对照）。`INDEX` 是名单外的算出来的数据。跟不跟得上统筹还没核——统筹自己读，不占小弟。
- 9. **写着「过渡」没有刀号的一处**：`src/minccino/contract/view.ts`「相机的来源（6c，过渡期）」。另外三处有刀：`grab-relay.ts`、`stance.ts` 的两张表（第 60 刀「工具配置表搬全」）、`boot.ts`「开机内容是临时的」（第 61 刀）。
- 10. **类型上的逃生口**（`as any`、`as unknown as`、`@ts-ignore` 一类）：`lib` 11 处、`src/freeform` 1 处。
- 11. **表成批读的那一面（`columns()` / `InstanceColumns`）**：第五十四刀定了槽号不出元婴、显示不用它；产品里没人用的话整个删掉（原来想的「把能改的数组换成只读的类型」不用做了）。
- 12. （11-27 01:2x 加，不是底稿）**「换参数重做上一步」改成用三个现成的动作拼**：撤销 → 跑新的一串 → 抛了或者什么都没变就把原来那一步重做回来。小弟核过拼得出来（重做那一头只在新的一步真落定、有记录时才丢）。现在它架在「重新打开一笔」那套机关上（先照记下的命令白跑一遍、再退掉），那套机关除了它只有 `document.reopenGesture` 在用，产品里没人叫。拆掉要删 `reopenGesture`、`gestureCommands` 两个口，等 user 点头。
- 13. （同上）**现有的几份随机乱走改成抽奖**（user 1.789）：单独的一段、不算标准测试；每次几秒、种子每次新抽并打印、不设「做够多少次」的门槛；找到红的报统筹、缩成最短的一串、加进第五十六刀的攻击清单。

**重新勘探（11-27 01:3x；user 1.785：第五十四到五十六刀做完之后照新的样子查；以这一份为准，上面标了底稿的那几条作废）**。统筹自己读代码和搜的，没跑测试。

- 甲、**对抗性的清单补完**：攻击第 7、9、11、12 条；底座的往返检查改成「撤几步重做几步」（原来「重做到底」只在重做那一头空着时才对）。
- 乙、**查清一处红**：`adjustLastGesture` 在「新的一串什么都没变」「新的一串里有一条抛」两种出口下，这一步没碰的东西被盖了新戳；只在整份剧本里出。
- 丙、**随机乱走改成抽奖**（user 1.789）：现在五份配置、种子写死、一共约七千步、带「做够多少次」的门槛 → 单独的一小段、每次几秒、种子新抽并打印、不设门槛；抽到红的缩成最短的一串进攻击清单。
- 丁、**「换参数重做上一步」改成三个现成的动作拼**（撤销 → 跑新的 → 没成就重做回来），拆掉「重新打开一笔」那套机关；要删 `reopenGesture`、`gestureCommands` 两个口（产品里都没人叫），等 user 点头。
- 戊、**没人用的口**（库外面的产品代码没人叫）：实例表的 `columns()` / `InstanceColumns`；`lib/expansion` 的 `usesAt`（连测试都不用）、`effectiveProperty`；`lib/dependency` 的 `rewriteRefs`（没人）、`eachRefIn`、`isRef`；`lib/undo` 的 `copyArgs`、`copyJson`、`sameArgs`、`jsonIdentityBuilds`（没人）；`lib/document` 的 `inspectDocument`。`document.parts` 现在产品里也没人叫（显示不问部件图了），留不留等 user。文件库、二进制布局那两个库的不算（等接持久化）。
- 己、**元婴里只给测试用的钩子**：表上的 `_looked`、JSON 容器的 `BUILDS`（配 `jsonIdentityBuilds`）。另有两处写明的例外（拨账的号、zip64 的门槛）不动。
- 庚、**「号只在两次写之间有效」的两样守卫**：照小弟的清单数，跨笔留着行号或 id 的工具是零处，所以只是立个门。
- 辛、**加部件的参数两种写法**：`part.add` 里摆的是谁收光秃秃的 guid，存进去是 `{ ref: guid }`。改不改归 user（元婴的口）。
- 壬、**统筹自己读**：表里按行记头一次写的那几份戳、JSON 容器的身份对照在撤销路上；显示、引擎、标记、吸附那几个只看了说明的提交。
- 癸、没刀号的过渡一处（`src/minccino/contract/view.ts` 相机的来源）；类型上的逃生口 12 处；引擎「挑哪个摆放画在最前面」补一张无头截图。
- **不在这一刀、另写定义的**：行号只增、中心化的填洞（user 1.794 的设计）。


## 第五十六刀：对抗性的场景（user 1.789–1.790；常驻测试是对抗性的，随机只是抽奖）

> 统筹 2026-11-27 01:2x。user 批：10 分钟写、10 分钟调测试，一共 20 分钟。**顶替「55 补」**（user 1.791「替换补厚场景这个任务」）：补丁不落；那条红不单独查，写成下面攻击清单第 8 条里的具体样子。
> **规范是 user 11-17 就定过的，统筹 11-26 提「常驻三样」时把它丢了**（考古：总账 1.36–1.38、2.47）：验收和常驻用**手写的攻击清单**——每一条 = 名字、一串操作、专门要查的事，同一个跑法跑每一条；**随机的是单独的一段，不算标准测试**，每次只花几秒钟、种子每次新抽并打印，找到红的 → 报统筹 → 缩成最短的一串 → 加进攻击清单 → 再修。
> user 11-27：「对，尽量不要用随机测试」「常驻测试是对抗性的，随机是用来发现的，每次随便做一点就行」「随机可以想成抽奖。可以买，但是不能依靠它来承重」「专门一刀做这个场景，10分钟写，10分钟测试折腾」。

**做什么**（不随机，一个测试文件）

1. **一份写死的场景**，用公开的命令造，情况带齐：三层嵌套；同一份有几何的东西摆两处（位置不同）；藏着的一枝、锁着的一枝、带层的、盖了摆放的部件；摆着一样不在的东西；空的定义；不是自由建模几何的一样（带表、带字节）；选区落在第一处摆放的几个面上；当前这一层不在根上；两个根。十来样东西，小而全。
2. **一份攻击清单**，照先后一条一条走，每一步之后用底座现成的通用检查（名单上每一行留着的 = 从头算的；抛了 = 落定的东西和撤销历史没变；撤到头 = 开头、重做到底 = 刚才；规矩从头查是空的）。先写这十二条，到点写不完的报统筹：
   1. 同一份形状摆两处，只动第二处的摆放——位置表里两份各对各的。
   2. 藏起父亲那一枝再显——下面的行都在、都不画、再都画。
   3. 部件改指（甲换成乙）再撤销——旧行整枝死、新行生、撤销回来。
   4. 删掉一样摆着的东西再撤销——那一行标着找不到、回来之后根那一行的 id 没变。
   5. 试着摆出圈——被规矩拒，什么都没变。
   6. 选中第一处摆放的几个面——选中的标记只落在那一处；换到第二处所在的层再问。
   7. 一笔里追加、倒回记号、再追加、发布一帧、取消——回到原样。
   8. 换参数重做上一步的四种出口：成了、什么都没变、一字不差、被拒——每种之后东西和撤销重做的历史都对。**「55 补」查清的那条红写成这一条里的具体样子。**
   9. 自由建模删一个点（留洞）、落定、再加一个点（填洞）、撤销两步——行和内容回到原样。
   10. 掺坏参数的命令（坏的数、不活的行、不在的东西）——被拒，没变。
   11. 进到第二层，问吸附的世界和「当前这一层的矩阵」；把这一层删掉再问——交「没有」。
   12. 存了再开一样；名单上每一行从头来过一样、旧的 instance id 全死。
3. **收尾查一样**：名单上每一行在这一趟里变过、不是一直空的。一行从头到尾是空的 = 红（今晚的「空对空」）。
4. 今晚不红的那三处（矩阵错位、写过不现算、少交最后一个）各弄坏一次，要在这里红。

**不做**：不动现有的那几份随机乱走（它们改成「抽奖」——每次几秒、种子新抽、不设门槛——排在收紧那一刀）；「55 补」那个补丁不落进随机乱走，里面「一份形状摆两处、选区落到画得出来的摆放上」搬进这份场景。

## 第五十七刀：两段（user 1.795）

> 统筹 2026-11-27 02:3x。前一段 10 分钟，后一段 30 分钟。动元婴的单独提交，统筹逐行读。红了先报，不改查法。

**前一段（10 分钟）：盖新戳那一处 + 补四条攻击**

1. 查清 `adjustLastGesture` 在「新的一串什么都没变」「新的一串里有一条抛」两种出口下，为什么这一步没碰的东西被盖了新戳（只在整份剧本里出）。先报：是哪条路盖的、盖的时候那样东西在不在这一步的账上。是元婴的毛病 = 报统筹，修法统筹定。
2. 攻击清单补第 7、9、11、12 条；底座的往返检查改成「撤几步重做几步、回到原来的位置」。
3. 到点停在全绿的地方，没查清的照实报。

**后一段（30 分钟）：行号只增、中心化的填洞**

定义 = `ai-docs/20261127-rows-only-grow-central-compaction-definition.md`（十条规矩、会红的场景、能删掉和变简单的十一处）。

1. **第 0 步先清点发统筹，回了再动手**：定义第六节那四样，加上第五½节的十一处逐条核（哪些真能删、能削多少、有没有漏的）。user 说了，时间给得长是要多找简化的机会——清点时看到别的能跟着变简单的，列出来。
2. 先后：表（加行接在末尾、删行不让号、末尾不缩、撤销加行让号；删那本小账和找洞）→ 内存里的那份几何同改 → 填洞那条命令（历史里明着的一步；排紧的算法和存盘共用一份）→ **自动整理的中心**（定义第七节，user 1.797：规则和开关配置在一个单独的模块里，不埋进表或者工件；头两行 = 死行占的内存到线、死行过半）→ 攻击清单加定义第三节那几条。到点做不到中心那一步：停在全绿的地方，**不许把门槛临时写进表或者工件里顶着**，报统筹。
3. 「离开物体编辑」在新的线里要是还没有这个动作：填洞的命令和后两种触发照做，离开编辑那一条接不上就报统筹，不为它造一个动作。
4. 量一次报数：一张四边面在表里实际占多少字节；删加十万次之后表有多大、填一次要多久。

**第五十七刀收工（统筹记，11-27 凌晨）**：前一段做完（e16e619c、cb3e884e、802ff312、c1e87f7f）。后一段只做了第 1、2 步——表的行号只增（f4f7a764）、没留撤销记录的一步落定时把发出去的号收回（563fc13a）、内存那份几何也只往后接号（f8e660f1）、补一条攻击（2d686368）；小弟报全套 413 过 0 红（他跑的）。**填洞的命令、规则的模块、照它办事的那一段没做，挪进第五十八、五十九刀，做法也换了。**

攻击清单补两行（在 `test/undo.test.ts`）：⑤½ 一步里加行又删掉、落定成「没变」，号要收回、活不活那一列和这一步开始时逐字节一样；⑤¾ 同一步甲表留了记录、乙表只有生了又死的行，撤销后乙表的末尾和活不活那一列回到这一步之前，重做回去，死号不再发。

小弟报了没做的两件（记着）：文档那份几何的「开始时的样子」有两处弄坏了没有测试红（这一条命令里删掉的、新长的行），读它的只有手柄一处——进第六十刀的素材；`bornEdgePts` 可以直接读边表那一列、`rowBytes` 改成查常数——第五十八刀末有空就做。

## 第五十八刀：竖着的一刀——一行的数据只有一个住处、填洞只记让出来的号、一条历史可以串几笔（user 1.804–1.812，批 45 分钟）

定义 = `ai-docs/20261127-rows-only-grow-central-compaction-definition.md` **第八节**（8.2 用法表、8.3 甲乙丙、8.4 场景 1–14、8.6 清点、8.7 分段）。

1. **第 0 步清点（只读）发统筹，回了再动手**：8.6 的五条。
2. 分三段，每段一个提交，动元婴的统筹逐行读：甲（表：落定和对调时搬，不抄）→ 乙（填洞）→ 丙（一条串几笔、接在后面）。
3. 这一刀不做：财政部（下一刀）；清点里报出来、第八节没列的别的容器的毛病（只报）。
4. 停下来问的：第八节没写的事；两句话顶着；要加没列的口；清点发现选区或者当前元素是一串行号存在 JSON 里。

## 第五十九刀：财政部（user 1.812，批 10 到 15 分钟）

定义 = 同一份第八节的丁和场景 15，约束照第七节第 0–7 条。一个独立的深模块（user 1.813：像元婴一样相对独立、窄接口；从元婴看它在外面，和壳一样；不是「在壳里」），只交回该叫的命令、不执行，不 import 壳；壳在一步落定之后、离开物体编辑时问它，把命令用「接在后面」的手势跑掉。`lib/` 里搜不到它。

## 第六十一刀：自由建模的接口——清点 → 接口 → 实现（user 1.824–1.827，11-27；时间没批）

user 定的排法（1.827）：「改成上面的排法，先开一刀接口，然后再搬操作。对，先清点，然后是接口，然后是操作。」目的见下面「是筑基的实战验收」那一段。

1. **清点（只读，写成一页表）**：老的自由建模内核里七个操作——挤出、插入、倒角、切面、环切、合并点、溶解——加上选成环、扩选。每个操作一行，七栏：
   - 在老代码哪个文件、多少行；
   - 它读什么（要哪些邻接的问法；`src/freeform/kernel/edit-mesh.ts` 的 `MeshView` 上有没有）；
   - 它对拓扑做的改动拆成原子是哪几个（对照接口上那十六个名字；有没有十六个之外的）；
   - 新长出来的点、边、面、角，每一列的值从哪来（来历）；
   - 做不成的情况、现在悄悄跳过的情况；
   - 做完之后选中什么；
   - 它碰了哪些不是几何的东西（撤销、选区、属性表、对称、显示）。
   读老代码只为知道它要什么；不抄它的数据结构，不拿它的输出当标准。
2. **接口（统筹写，user 定名字）**：照清点的表，把接口上七个空壳（`copyPoints`、`splitEdge`、`splitFace`、`joinFaces`、`joinEdges`、`weldPoints`、`setRing`）的签名和意思写全，连同来历的规矩；先列用法的表、每条性质配会红的场景、自己攻一遍。交 user 看。
3. **实现（小弟）**：两份实现都做；每个原子单独配对抗性的测试（单独叫一下：表对、网格认得出、属性跟着走）。

停下来问的：清点发现有操作要的东西十六个原子拼不出来；有操作离不开不是几何的东西。

**做到哪（2026-11-27）**：第 1 步统筹做完 = `ai-docs/20261127-freeform-old-kernel-inventory.md`。第 2 步的稿 = `ai-docs/20261127-freeform-base-provenance-and-inheritance.md`（user 定：分两层同意、来历系统地解决、名字 user 定 = 列属性继承规则；三层 user 定 = 底座是舒服的数据结构、中层是共用的规则和几何、上层是几何拓扑算法；来历只对点和面说、边和角由中层推）。第 3 步：user 批「底座和中层45分钟」「甲45分钟，做」（总账待记 1.834、1.835）——甲 = 底座 + 中层的规则和给上层的口，已发小弟；乙 = 五个现成动作，user 批 45 分钟（「同意，乙同时做读，45分钟」，总账待记 1.839），甲按时做完接着做。丙 = 读的一侧（显示、吸附、拾取、工具各读各的网格收成一份）并进这一刀、整个放到第 62 刀之前（user 同意）：统筹先清点、反思三角面切分、写设计，和乙同时做；实现的时间没批。没回、先记着的：读的一侧（显示、吸附、工具各读各的网格）什么时候收。

## 现行刀表（统筹 2026-11-26 20:5x 立；以后每次改刀都改这一张）

> **为什么立这一张**：user 1.760「渲染器我说了需要移除掉adapter我说了很多遍了，然后内核转接也是，你为什么总是忘」。原因（统筹查的）：要删的过渡的东西只记在欠账页里、写着「到那一刀删」，没有刀号；统筹给 user 列刀表时只照「接下来做什么」列，欠账页里没有刀号的那些每一次都掉出去。**规矩（统筹给自己立的）：凡是「过渡的、转接的、要删的、省事先这样的」，必须在这张表里有一行、有刀号；欠账页里只留说明，不留「以后再说」。** 编号自动顺移（user 1.742）。时间一律等 user 批，没批的不发。

| 号 | 做什么 | 时间 | 单子 |
|---|---|---|---|
| 47 | 几何引擎收窄·下：模块对外一张注册单；工具搬进模块；页面写死的吸附点、锁轴线改走画风那一层 | 批 30 分钟；**做完**（约 25 分钟；总账第四节 133） | 有 |
| 48 | 面的角进接口；挪点开算法文件并进对照 | 批 15 分钟 | 有 |
| 49 | 命令出错收成两种，`comment` 接通；参数检查不过也走 `comment` | 批 15 + 20 分钟；**做完**（总账第四节 134、135）；部件那 9 条命令自己的检查并进第 50、51 刀第五处 | 有 |
| 50 | 元婴：问「历史最上面是哪一步」`topHistoryStep`；换参数重做上一步 `adjustLastGesture`（原 51） | user 1.772、1.777：50、51 合并 40 + 15 分钟；**做完**（约 34 分钟；总账第四节 136） | 有 |
| 51 | 元婴：`clearHistory`；每样东西一份的数据放掉；显示那一层的「发布过」记号删掉；命令做不成的接法收到登记那一层（`CommandCanceled`、`editVersionCounter`）（原 52，另加的） | 同上；**做完** | 有 |
| 51 补 | **说一句的代号按情况起名**（user 1.778、1.779）：① 命令自己查出来的情况换成各自的代号（表在总账 2.647）；② 补面的原因改成代号加字段，`cannotFill` 拿掉；③ 倒角把老内核交回的「跳过了几条」说出来，常驻检查名单里那一行拿掉 | 30 分钟（补面的 10 分钟 + 第 50、51 刀没用完的 20 分钟）；**做完**（22:33–22:44，约 11 分钟；ec2d2686、67a0ea0c、1a708008、59e35314） | 这一行 + 统筹发的消息 |
| 52 | **instanced object 的表·上**（user 1.763「物体表用工业界的方法做」；1.765–1.770）：元婴里一个根一张表，一行一个 instanced object；照账补、`rebuild`、进名单对照、乱走里随时换编号；接吸附（原 53） | user 1.772：52、53 合并，批 60 分钟；**做完**（11-26 22:45–23:39，约 54 分钟；总账第四节 138） | 有（「第五十二、五十三刀」） |
| 53 | **instanced object 的表·下**：显示那一层和引擎读表，「这份形状的第几个」换成 instance id；拾取交 instance id 当场换成路；`lib/expansion` 外面没人叫 `walk`（原 53½） | 同上（和 52 合并） | 同上 |
| 53 之后 | **统筹的活（user 1.773）**：照第 53 刀收尾的事实清单，整理有多少东西可以收进实例图（instanced object 的表）、别的算出来的图还能收哪些现在游离在名单外的东西；用人话列给 user | 不占小弟的时间；**做完**（11-26 23:35 列给 user，他 1.783 回了：都做） | — |
| 54 | **实例图收尾**（user 1.783）：删「摆放变了」的老账；表加「摆着这样东西的那些行」的读法、显示改用它；每样东西的显示几何收进「照戳留一份」那一族；选中的标记进名单 | user 1.784 批 30 分钟（统筹估的是 45）；11-27 00:24 发给小弟；**做完**（00:24–00:48，约 24 分钟；总账第四节 139；第 3 条取消） | 有（「第五十四刀」）|
| 55 | **吸附直接读表**（user 1.783）：吸附的世界不留表的拷贝；「相对当前这一层是什么」只算一处；名单上「世界」那一行拿掉 | user 1.784 批 30 分钟；**做完**（00:53–01:00，约 7 分钟；总账第四节 140） | 有（「第五十五刀」）|
| 55 补 | **乱走开头的场景补厚**（一份有几何的形状摆两处、选区落到画得出来的摆放上；补丁小弟写了没提交）**＋ 查它带出来的那条红**（被拒的「改上一条命令」抛了之后东西变了；怀疑在 `adjustLastGesture`，总账 2.649） | **取消**（user 1.791「替换补厚场景这个任务」：由第 56 刀顶替；补丁不落；那条红并进第 56 刀攻击清单第 8 条） | — |
| 56 | **对抗性的场景**（user 1.789–1.790）：一份写死的、情况带齐的场景 + 一份手写的攻击清单（先十二条），不随机；收尾查名单上每一行都变过、不是空对空 | user 批 20 分钟；**做完一大半**（01:13–01:33；总账第四节 141）：场景、跑法、攻击第 1–6、8、10 条；**没做第 7、9、11、12 条；第 8 条两种出口红着挪成待办（没碰的东西被盖新戳，没查清）** | 有（「第五十六刀」）|
| 57 | **两段**（user 1.795）：① 查清盖新戳那一处 + 补攻击清单第 7、9、11、12 条；② **行号只增、中心化的填洞**（填洞是历史里明着的一步；三种触发：离开物体编辑、内存警戒线、空闲百分比；定义 = `ai-docs/20261127-rows-only-grow-central-compaction-definition.md`） | user 批 10 + 30 分钟；**① 做完；② 只做了行号只增（表、内存那份几何），做完**；填洞的命令和规则挪进 58、59 | 有（「第五十七刀」）|
| 58 | **竖着的一刀**（user 1.804–1.812）：一行的数据只有一个住处（落定和对调时搬，不抄）；填洞是图元的表这一层的原子，记录只记让出来的号，不换戳；一条历史可以串几笔，规则下的那一笔接在最上面那一条后面，站在中间不接；先清点 | user 批 45 分钟，1.818 加 15 分钟；**做完**（本机钟 03:47–04:28；2dc64691、ae30fe55、cc58d6cc、de826bd3，统筹逐行审过） | 有（「第五十八刀」；定义稿第八节）|
| 59 | **财政部**（自适应的规则；独立的深模块，和元婴没关系）：一个深模块只交回该叫的命令；壳在落定之后、离开物体编辑时问 | user 批 10 到 15 分钟，中间插了 5 分钟缩容量（1.822）；**做完**（本机钟 04:29–04:45；元婴：421679c6、269cfac5、e8d57620；模块和接线：de969c72） | 有（「第五十九刀」；定义稿第八节丁）|
| 59 补 | **修「照戳留着的数据填洞之后会旧」＋ 锁归元婴、多几层把关**（user 1.829「元婴要锁，这个是正确性，而且需要多几层瑞士奶酪，然后问题顺便修，15分钟」）：读的面上「这一步里写过没有」把号变过算进去；document 通用的 perAsset 听到填洞的记号就扔掉留着的；文档上加问「锁没锁」的口；往前写的路上三层各自拦（照办的那一段先问、写入的门、落定那一下）；逐层弄坏的测试 | user 批 15 分钟；**做完**（c0efb6b9 照戳留着的数据不因为填洞变旧；b0fcafa2 文档上问锁没锁的口 `writeLocked`；de72c903 照办的那一段锁着时先问、过渡删掉、逐层弄坏的测试；统筹逐行读了元婴的两个） | 这一行就是 |
| 60 | **收紧一轮**（user 1.783；收什么是统筹的读法）：现有的几份随机乱走改成抽奖（每次几秒、种子新抽并打印、不设门槛、找到红的进攻击清单）；「号只在两次写之间有效」的两样守卫；没人用的删掉；新加的口能窄的窄；手写的取消代号名单换成结构上的信号；补截图；统筹补读 | 没批；user 1.795：统筹先系统地找收紧的机会、放在一起、从高处重新审视接口的设计，写完给 user | 有（「第五十八刀」；统筹先写审视，再定施工）|
| 61 | **自由建模的接口**（user 1.827：先清点、再接口、再操作）：统筹清点老内核、写底座和中层的设计；小弟做写的一侧（底座、中层的来历和列属性继承规则、五个现成动作）和读的一侧（留着的只剩一份索引、面的法向和三角形现算、显示改成流、切好的那一份删掉） | **做完**（11-27；user 批了三回各 45 分钟，实际约 17、14、27 分钟；ab3e4c60、e5b2c2a8、dff36f0b、7fd69d79；统筹逐行审过，内存里那一份底座没逐行读）。当时在这一刀里分的甲、乙、丙不再用（user 11-27「不要分子刀」） | 设计 = `20261127-freeform-base-provenance-and-inheritance.md`、`20261127-freeform-read-side-design.md` |
| 62 | **【11-27 夜（统筹 2 号，Claude Fable 5.2）：user 把自由建模的数据结构从头过了一遍（总账 1.855–1.919），结论和这一刀的结构是同一个；设计稿第一稿 = `ai-docs/20261127-freeform-modeling/20261127-freeform-mesh-design-draft1.md`，第十节六件等 user 定。user 11-27 夜定（总账 1.923）：**这一刀算中途叫停**，剩下的事从第 63 刀起重排。】** **【11-27 约 16:54 user 喊停：全部停止，「等我有条件处理的时候做」。没有他的话不接着做、不发单。回来时第一件 = 统筹用人话讲几何的数据结构（各种编辑算法各需要什么样的数据结构）。两条新规矩：一刀做完前不量性能；马上要改掉的东西严禁测它的性能】** **邻接放进表里**（user 11-27「做彻底」「走第三条路」「列的名字学blender」）：元婴加「运行时的列」（不换戳、不进文件、打开时从头建、跟着撤销、填洞时跟着改号）；自由建模登记 BMesh 的三圈，底座每一下写的时候顺手维护；两条新规矩（每张面的每条边都有边的行、一对点最多一行边），格式号 12 → 13；落定前的规矩只查碰过的；每条命令开头的整份检查、反过来查的现建、留着的那一份索引（MeshRead）退场。先清点和交方案，统筹回了再动手；元婴的提交单独、统筹逐行读；一刀，不分子刀，中间不停；碰到障碍当场报 | 清点和方案 15 分钟（user 11-27「往下推进」，统筹的读法）；实现 **user 批 45 分钟**（「62剩下的45分钟做完」；统筹估的是 90）；清点和方案做完；实现分六步，**第 1 步**（元婴的运行时的列，ce6d848c，约 9 分钟）、**第 2 步**（底座维护三圈、转接写回后重建、落定前的规矩初版，b2147450，约 27 分钟）做完，统筹逐行审过；45 分钟用了 36，剩下 9 分钟量了数（停在第 2 步比改前慢：十万面挪一个点 55 → 591 ms，见欠账页）；**后四步 user 11-27「继续做，按你估的时间」，统筹估 45 分钟，16:32 发**，先后调成：规矩收窄 → 两条新规矩的收尾和格式号 → 退场 → 顺手的两处。**user 11-27 又加四件（对照 Blender 找出来的设计上的错，「对照blender找出来的加」，做完第 62 刀停）**：加一 `corner.face` 做成运行时的列、加二 底座的原子把边明着收（拿掉等边的角那三样）、加三 三圈只给编辑到的东西建、加四 拖点只补碰到的面；单子 = 定义稿第十节起。原来写的是（两条新规矩和格式号、规矩收窄到只查碰过的行、留着的索引和每条命令开头的整份检查退场、顺手的两处；小弟估合计 75 分钟）。~~停在第 2 步的样子~~（这句是 16:05 时的样子，过期了）。**实际停在（统筹 2 号 11-27 照提交核的）**：原单子第 3–6 步都提交了（规矩收窄 2d16d548、格式号 12 → 13 3aa7364c、退场 92d63a64、顺手的两处 3e2c62c8）；加一只提交了元婴那一半（08e5dc49，角的面那一列元婴不再要，自由建模的代码还照旧在写它）；加二、加三、加四只有定义、没施工；工作区干净，只在本机。**user 喊停后回来（17:47）改了任务**：「让我弄明白自由建模的所有需要的计算几何学算法，然后我定下来数据结构」「不要做任何测试」「我们一个一个讲」——五件：① 全量自由建模一共多少工具、列名字（考古旧版 + 参考 Blender）② 舍弃全部代码、没有上下文从零写会用什么数据结构、优劣、要考虑非流形 ③ Blender 的数据结构 ④ Blender 后悔什么、提了什么、争议和取舍 ⑤ 元婴里现在的真相和派生数据。第 ① 件统筹 1 号 17:50 交过一版名单（旧版 35、user 点过名没做 10、Blender 另有约 40、新的一套重写了 5；当时手册打不开，Blender 一栏照源码的菜单定义）；18:00 这台机器换了登录账号，旧会话接不下去，user 18:02「能听见我说话吗，重新讲一遍第一步」没得到回答。统筹 2 号从重讲第 ① 件接着做 | 定义 = `20261127-mesh-adjacency-in-table-definition.md` |
| 63 | **真相五列做完那一半**（「角属于哪张面」搬进 derivedEditTime，自由建模这边三处一起改）；**这一类列改名 derivedEditTime**（原来叫运行时的列） | **做完**（11-27 夜，catsup小弟二号；甲 b1b26ec7、乙 6681d8c2 + 917f8fa0；统筹看过提交的范围） | `ai-docs/20261127-freeform-modeling/20261127-knife63-64-workorder.md` |
| 64 | **几何规矩从落定的门里拿出来**（只在开发时查，要管也归编辑引擎；user 1.920）；**编辑中途不排紧**（去掉「死行过半也排紧」；user 1.921 填洞严格照 Blender） | **做完，停了**（11-27 夜，catsup小弟二号；甲 57da6150、乙 51c6063d；统筹看过提交的范围；user 批的到这一刀为止） | 同上 |
| 65 | 底层动作严格照 Blender（user 1.920）：建面时把边一起交进去、点并点、边并边（第 62 刀定义稿「加二」）；补拆点、拆边；「直接给面换一圈」不给上层 | **做完**（11-27 夜，catsup小弟二号，约 16 分钟；① 61254a5e、② 50618f1a、③ 46c0ebcf；统筹看过提交的范围；和 Blender 不一样的五处、它自己定的五处在施工单页末，等 user 看） | `ai-docs/20261127-freeform-modeling/20261127-knife65-workorder.md` |
| 65 补 | **删边、删点照 Blender**（user 1.946「照着blender改」）：`deleteEdges` 先删走它的面再删边，`deletePoints` 先删它上面的边再删点；不再「有人用就拒」 | **做完**（5239fc56，11-28，Claude Opus 5.5；= 计划页第 7 件） | `ai-docs/20261127-freeform-modeling/20261128-delete-like-blender-design.md`（11-28：只改中层、底座不动；取代施工单页末「补」的改法） |
| 66 | **【11-28 user 叫停（总账 1.948）：统筹 2 号和小弟二号都停手，user 要试别的工作流；交接 = `ai-docs/20261127-freeform-modeling/20261128-handoff-coordinator2.md`】** **编辑态；派生列不进撤销记录**（定义第二稿的甲段）：工件记「在编辑态的东西」，进时建派生列、出时拿掉；打开文件不建；改拓扑要在编辑态；派生列一步之内是普通的格、封记录时不带、对调之后重建；名单加「什么时候扔」。顶替原来的「derivedEditTime 只在编辑时装」那一刀 | **做完（11-28 换工作方式后，照计划页 `20261128-plan-from-knife66.md` 的八件收掉：编辑态跟着当前这一层走 = 第 4 件、不进撤销记录 = 第 3 件、改拓扑要在编辑态 = 第 5 件、名单记「什么时候扔」= 第 8 件；`wip/knife66-step4` 没合，做法换了；总账 1.952–1.961）**。以下是旧的：**user 1.946 再批 30 分钟做完**（续做的要求在施工单页末）；前 30 分钟到点时：（11-28 凌晨；①②③ 做完：78b8d8db + b0f11bbf、fb331a3d、a16f344c；④ 做到一半挂在分支 wip/knife66-step4，⑤⑥ 没开始；等 user 再批时间） | `ai-docs/20261127-freeform-modeling/20261128-knife66-workorder.md`；定义 = `ai-docs/20261127-freeform-modeling/20261127-knife66-edit-state-reverse-lookup-compaction-definition.md` |
| 67 | **行号的反查；落定时排紧**（定义第二稿的乙、丙段）：容器给每个行号列挂「谁指着这一行」，只给在编辑态的东西装；每次落定前拿表末尾的活行填这一步删出来的洞；`packRows`、财政部、「行号只增」退场 | **做完**（11-28，计划页第 1、6 件：e3a28ea5、9a4f91bf） | `ai-docs/20261127-freeform-modeling/20261128-knife67-workorder.md`；定义同上 |
| 68 | **自由建模九列变一列**（定义第二稿的丁段；user 1.945「只留一列 行」）：只留 `corner.edge`，别的反查改问元婴，「属于哪张面」现查 | **做完**（11-28，计划页第 2 件：3079400c） | `ai-docs/20261127-freeform-modeling/20261128-knife68-workorder.md`；定义同上 |
| 69 | 样板：照底层动作写「插入」，和 Blender 的真实代码并排给 user 看（user 1.920「到时候给我看一下比如insert的时候真实的代码是什么样的」） | 没批 | 没写 |
| 70 | derivedTriMesh：每个三角形记三个角，显示 / 吸附 / 拾取共用一份，只挪点时只补碰到的面（设计稿第七节 +「加四」） | 没批 | 没写 |
| 71 | （原第 63 刀，11-27 夜插了七刀顺移）挤出、插入、倒角（转接里换掉三条）；开头：操纵手柄挤出那一家、键盘起手的三个键接上。**重写时每一种悄悄的都要说一句（第四十九到五十一刀清点出来的；老内核现在的行为）**：倒角宽度被夹到约 0 = 什么都不做不说（`bevel.ts:161`），实际用的宽度和「被夹过」两个返回值丢着；插入距离超过这张面的上限悄悄按上限；倒角跳过的边现在已经说了（`edgeNotBetweenTwoFaces`） | 没批；user 说到时候讨论怎么批量做 | 有，要照 46–49 改 |
| 72 | （原第 64 刀，11-27 夜插了七刀顺移）切割、环切（转接里再换掉两条）；「这条边上没有环」「老内核说不行」这类认得的做不成 = 说一句、带自己的代号，不抛（第四十九刀清点出来的）；刀在两点之间已经有边、没有拐点时什么都不切也不说，重写时要说一句 | 没批 | 没写 |
| 73 | （原第 65 刀，11-27 夜插了七刀顺移）合并点、溶解（转接里最后两条）——溶解现在悄悄跳过三种（不是恰好两张面的边、不是二度的点、内核里抛了被吞的），重写时每一种说一句；选成环、扩选、软选择。**做完这一刀 `kernel-bridge.ts` 删掉，守卫拦着新的线不许再引老内核**（user 说过很多遍） | 没批 | 没写 |
| 74 | （原第 66 刀，11-27 夜插了七刀顺移）收尾前的零碎（user 1.760「后面几条也都需要做」）：吸附的底不写死成鼠标；工具配置表搬全；页面上只给截图脚本用的口拿掉；数学库接全；移动点、删除变慢的原因查一次 | 没批 | 没写 |
| 75 | （原第 67 刀，11-27 夜插了七刀顺移）接持久化（专门一刀，统筹逐行审；先和写歌、画画对有库没库两种模式） | 没批 | 没写 |
| 76 | （原第 68 刀，11-27 夜插了七刀顺移）收尾：守卫并成一份；老的壳、老内核、没人用的库清掉；户口守卫的两张名单降到 0 | 没批 | 没写 |

> **刀表到这里停用（11-28，user 1.953「不要用刀和段了。就说有多少事情要做，没做」）**。第 66–68 刀和「65 补」11-28 照计划页八件做完；69–76 这几行的内容（插入样板、derivedTriMesh、操作重写、接存盘、收尾）都没批，现在记在 `ai-docs/20261128-todo-before-landing.md`，以那张表为准。edited by Claude Opus 5.5 2026-11-28

> **编号对照（11-26 21:3x 顺移）**：原 50（渲染器前面的转接移除）是空号——那个转接第三十三刀 ①（3a806f6f）就删了，统筹当晚照欠账页一条没划掉的旧账排错的；剩 `render3.ts` 里一句过时的注释，并进第 57 刀。原 51、52、53、53½ → 现在的 50、51、52、53。54 以后没变。
>
> **编号对照（11-26 23:5x 再顺移；user 1.783「放在做工具之前做」）**：新插第 54（实例图收尾）、55（吸附直接读表）、56（收紧一轮）三刀；原 54、55、56、57、58、59 → 现在的 57、58、59、60、61、62。上一条对照里说的「并进第 57 刀」现在是第 60 刀；这一页前面各节正文里写的「第五十四到五十六刀」（挤出、插入、倒角 / 切割、环切 / 合并点、溶解）现在是第五十七到五十九刀。
>
> **编号对照（11-27 01:2x 再顺移；user 1.790「专门一刀做这个场景」）**：新插第 56（对抗性的场景）；原 56（收紧一轮）、57、58、59、60、61、62 → 现在的 57、58、59、60、61、62、63。挤出、插入、倒角 / 切割、环切 / 合并点、溶解现在是第 58、59、60 刀；零碎 61；接持久化 62；收尾 63。
>
> **编号对照（11-27 02:3x 再顺移；user 1.795「原57变成58」）**：新插第 57（查戳 + 补攻击；行号只增、中心化的填洞）；原 57（收紧一轮）、58、59、60、61、62、63 → 现在的 58、59、60、61、62、63、64。挤出、插入、倒角 / 切割、环切 / 合并点、溶解现在是第 59、60、61 刀；零碎 62；接持久化 63；收尾 64。
>
> **编号对照（11-27 凌晨再顺移；user 1.807「加一刀」、1.812 批时间）**：新插第 58（竖着的一刀）、59（财政部）；原 58（收紧一轮）、59、60、61、62、63、64 → 现在的 60、61、62、63、64、65、66。第 57 刀后一段没做的（填洞的命令、规则的模块）挪进 58、59。
>
> **编号对照（11-27 再顺移；user 1.827「先开一刀接口，然后再搬操作」）**：新插第 61（自由建模的接口）；原 61（挤出、插入、倒角）、62、63、64、65、66 → 现在的 62、63、64、65、66、67。搬操作的三刀现在是 62、63、64，做完第 64 刀删转接。
>
> **编号对照（11-27 下午再顺移；user「不要分子刀，给我现在的刀表」）**：第 61 刀里当时分的甲、乙、丙不再用，合成一行；记成过「第 61 刀丁、戊、己」的邻接放进表里（第三条路）单立成第 62 刀，一刀、不分子刀；原 62（挤出、插入、倒角）、63、64、65、66、67 → 现在的 63、64、65、66、67、68。搬操作的三刀现在是 63、64、65，做完第 65 刀删转接。这一页前面各节正文、11-27 写的几页设计稿和清点里写的「第 62 到 64 刀」（搬操作）现在是第 63 到 65 刀，「第 67 刀」（清老代码、搬切三角形的算法）现在是第 68 刀。**以后一件事一刀、一个号，不在一刀里再分甲乙丙。**

**第六十三到六十五刀（11-27 下午顺移之前叫第六十二到六十四刀）怎么排：**定了，先铺接口再搬操作（user 1.827）**；下面是当时的经过（user 1.824，11-27）**：user 提出这里该不该改成瀑布——统筹先统一审一遍老代码里的这些操作、抽出它们共有的接口、先把接口铺完，再写操作；要的效果是「写这些具体的几何操作的时候，你只用想着几何……一个小模型不用看着代码直接盲写也不会把东西写错」「如果我们没有做到这一层的话，可能我们整个筑基都是相对比较失败的」。统筹核到的现状：新写的五个操作只 import `src/freeform/kernel/edit-mesh.ts`；接口上十六个原子九个做了，七个是 `(): never` 的空壳（copyPoints、splitEdge、splitFace、joinFaces、joinEdges、weldPoints、setRing）；来历做了三种。统筹的建议（没定）：先开一刀「接口」——清点七个老操作各要哪些原子、读法、来历 → 统筹写七个原子的签名和语义（提案 .h，名字 user 定）→ 小弟实现并各配对抗性的测试 → 再搬七个操作（盲写那一步 user 1.826 不要）。

**第六十三到六十五刀是筑基的实战验收（user 1.825，11-27）**：「这三刀它的目的实际上不是为了这三个功能，而真正的是对我们整个筑基有没有达到设计思路、设计标准做一个真正的实战的测试和验收。」判断标准（user 原话的意思）：不看能不能上屏、bug 多不多；看会不会改一处动一片、修一个弹一个、只改数学却牵到撤销和架构。三刀都是自由建模，硬表面以后再做。做法（统筹的读法）：小弟照平常的做法做，不故意加限制（user 1.826：盲写只是思想实验，「就用正常的小弟正常的做法」）；统筹看结果——每搬一个操作，改动落在哪些文件、有没有牵到撤销和文档、有没有修这个弹出那个；牵连了回到接口修，不在操作里绕；三刀做完给 user 一页事实。

**第六十三到六十五刀（最早的五十四到五十六；把还走转接的七条命令换成新写法）共同的一条（user 1.761）**：「那你写那些新命令的时候，尽量照着新的接口写，不要被脑内核的转接带弯。」（脑内核 = 老内核，语音。）统筹的读法：**做什么、判什么、常数是多少**照老的搬（user 1.705：手感和几何算法不重新调）；**怎么写**——数据怎么走、拆成哪些小函数、先后次序——照新的接口（`EditMesh`）来，先看 Blender 那一头同一个操作怎么分，不照老内核的数据结构和转接的样子一句一句翻。写单子时每条命令先写「照接口它该怎么拆」，再写「规矩从老的哪里搬」；老代码只当规矩的出处，不当结构的样板。转接里那些为了凑老内核而有的东西（号的对照、多拒的几样、读进来再写回去）一样不带过来。

**不占小弟、统筹自己欠的**：建表的设计；今晚只看了说明没逐行读的那几块补读（管手柄的那一段、删除和拉出两个工具、切好的网格那一刀、引擎进名单那一刀）；账分清发布过的那一处先核。

**user 定了不在收尾前做的**：吸附那处会红的检查（几何轮）；那句问法翻整本账、界面读大表、留着的数据占内存（大场景）；上开发版（收尾之后）；编辑模式引擎的基类（自由建模、合租的 parts、绘制都做好之后）。
