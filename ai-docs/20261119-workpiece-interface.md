# 工件的接口，和「把刀一收干净」这一刀（提议，等 user 点头）

> created 2026-11-19 by Claude Fable 5.2（统筹）
> 这一页补的是定义第四稿缺的那一页：工件在内存里长什么样、能对它做哪几个动作、进门和存盘各交出什么、嵌着的工件怎么接。
> 标了【你定的】的是 user 11-19 夜逐条说过的（总账 1.263 到 1.268）；标了【提议】的是统筹的，没点头不算数。
> user 点头之后：这一页并进定义，再写施工单发给小弟。

## 一、威胁模型：包里的坏东西和不认识的东西从哪来

| 来源 | 会出什么 | 人在不在场 |
|---|---|---|
| 我们自己的程序写错了 | 坏的块 | 这是程序的毛病，该停下来查，不该给一个按钮把证据丢掉 |
| 存储和同步出错 | 多半是整个包读不出 | 存盘是先写好新的再整个换；包里每个文件有校验 |
| 人或者 AI 手改文件夹 | 括号写坏、抄了文件夹没换 GUID、放错地方、留下杂物 | 在场，而且会修。最好的反馈是像编译器：一次列全，改完再开 |
| 新版本的程序写了旧版本不认识的东西 | 不认识的文件 | 文件头里契约的号比程序新 = 整份不开，轮不到逐个文件判断 |
| 别的软件写的、恶意的 | 没有这样的来源 | |

结论【提议】：
- 「不认识但有价值的东西」这一类，被契约的号挡在门外了，实际上是空的。剩下的不认识的东西是手改时留下的杂物。
- 坏的块要么是程序的毛病，要么是手改的失误。两种情况下，人都该看到一张准的清单。
- user 11-16 说过：不做损管，文件坏了 AI 手动帮修。

## 二、进门：只有三种结局【你定的 1.269：「好，如果真的需要抢救发给ai就行」】

1. **全对** → 开。
2. **有多出来的东西** → 列出来，问一次：「丢掉并打开」还是「不打开」。默认不打开。
   - 多出来的东西 = 自己一个就看得出坏的 asset 文件夹（主 JSON 写坏、主文件缺、放错类型文件夹、几何读不出或者自己对不上），和包里不认识的文件。
   - 丢的单位永远是一整个 asset 文件夹，或者那一个不认识的文件。真丢，不挪、不隔离。
   - 指着被丢的东西的地方变成找不到（洋红）。文件要到存盘才真的变；想救就选不打开，去修文件。
3. **有歧义** → 不开，一次列全。
   - 两个文件夹抢一个 GUID；规矩不守而且要看两样以上的东西才知道（绕圈、一张孩子列表里 GUID 重）；契约的号比程序新；包本身读不出。

不做：
- 不反过来推。「放错类型文件夹」看主文件的名字推得出该在哪，但清单里写明就够了，人挪一下比程序替人挪稳；另外两种推不出来。
- 不隔离、不带着坏的块。统筹上一条提的「挪进不认识的东西里」收回：它是给「丢了回不来」打的补丁，「不打开」这个按钮已经是保险。
- 不设「不认识的东西」的容器。【和你 1.267 说的不一样；统筹把 1.269 的「好」读成连这一条一起同意了，等你回一句】理由见第一节：它没有正经的住户。

进了门之后：内存里只有 asset，全都守规矩。后面每一层不用再防。

不算坏、照旧的三样【你定的】：指着的 GUID 文件里没有（洋红，一处修）；属性的名字程序不认识（带着，列出来）；认识的属性值的形状不对（带着，不解释）。

## 三、内存里的工件

```
工件（发令牌的，加一张部件的登记表；和画画内核是同一个类）
├─ 部件：GUID → asset 的那张字典
│    asset 也是部件【你定的 1.269：GUID → WorkpieceComponent】
│    ├─ 类型、戳、时刻
│    ├─ 属性：名字 → JSON 值（按文件里的先后）
│    ├─ 几何：图元的种类 → 表（一样长的几列）
│    ├─ 内容：贴图的图、音频的声音、文本的文字
│    │        没解开 = 一段字节；解开了 = 一个嵌着的工件，它也是部件【你定的】
│    └─ 入关记录（只有 replica 有；有它就只读）【提议，口岸那一刀细看】
├─ 部件：别的要跟着一步走的用户数据（比如选区）【你定的方向 1.269；选区照这个办是提议】
└─ 只在这次打开期间有的：undo history；上层报的「要开着的」名单
```

1. 身份是 GUID。句柄只在进了数组的引用里用，这一刀用不到。【你定的】
2. **名字**：部件就叫 `WorkpieceComponent`，和画画内核里现成的名字一样（内核里带「封记录」的那种叫 `CollectorComponent`）。小弟刀一新加的口叫 `DocContainer`，定义第四稿里叫「容器」，这两个叫法退掉。三维词表里 11-18 退役的 component 是数据意义上的（旧的组件），这个带着 Workpiece 前缀，不混。【你定的 1.269】
3. 部件答应五件事：有名字；把这一段的改动封成一条记录；把一条记录和现在的对调、交出反方向的；估一条记录多大；放掉一条记录。部件不自己管令牌，写之前问工件。
4. **登记表的提醒**：内核的登记表是给几个部件用的（一张小名单，每次写都从头找，名字不许重）。十万个 asset 不能一个个登记进去。登记的是那张字典，asset 是它里面的部件。工件套部件、部件里再套部件，和嵌着的画是同一个道理。【提议】
5. 路径只出现在进门和存盘两个函数里。内存里没有路径。【提议】
6. 撤销按行：每条记录写着是哪个 asset 的。「这一步碰了谁」就是这一步碰过哪些部件，不另记。【提议】
7. 行号是下标，这次打开期间不变：删了留空位，新加的先填空位。存盘只写活着的行，号照新位置重写。【统筹读成你同意了】
8. 选区【提议】：它是工件上的一个部件，所以跟着一步走、能撤销。它不在那张字典里，所以不进 `workpiece` 文件夹、不算文件脏。

## 四、动作：十一个，都要拿着一步

| 对谁 | 动作 |
|---|---|
| asset | 加一个；删一个 |
| 属性 | 设一个属性（不给值就是拿掉） |
| 几何 | 加一列；删一列；改说明；加行；删行；改格子 |
| 内容 | 换内容（整个换）；在内容里面改（嵌着的工件自己的动作，在同一步里） |

每个动作：
- 不拿一步做不了。门在每种记法自己身上，照画画内核。【提议】
- 落定时这个 asset 换成命令带来的戳和时刻；撤销时戳回去。【你定的】
- 命令记进 undo history 时带着它的戳和时刻。【你定的：要修】
- 落定前查规矩；进门时查的是同一张登记表。【提议】
- 以后建模内核坐到这些动作上，碰到哪个动作低效，立刻反馈，不许绕，也不许自己搭第二套优化。【你定的 1.269】

## 五、存盘：从内存写【你 1.269 问「为什么不是从内存写」；统筹改回来，等你确认】

1. **一个函数：工件变成整份文件的字节。** 打开、存盘、另存、崩溃备份都是它。不看上次存的样子，不要文件现在那一份。
2. **写法定死。** 同一份内存写出来的字节永远一样（键的先后、缩进、数的写法、包里文件的先后都定死，不碰时钟）。所以我们自己写的文件，读进来不改再写，一个字节不变。
3. 别人手改过写法的文件，第一次存会变成我们的写法；值不变。
4. JSON 里的数是双精度。
5. **统筹收回的**：「没碰过的 asset 一个字节不变」「只交出改了的和删了的文件夹」。这两句是统筹加的，这一轮的原文留不留、文件现在那一份、两个版本会不会混，都是它带出来的。
6. 它本来图的好处只有一样：存盘时不重编没碰过的东西。但同步库每次还是整份存、整份传，省不到大头。以后真慢了，在这个函数里面按戳记住编好的字节（戳一样字节一样），不改模型。
7. **戳和时刻一起回去**【提议；这改了你 1.258 同意过的一句】：撤销时戳回到那时候的那个，时刻也回到那时候的那个。原来写的是「时刻写成这次撤销的时刻」，那样戳一样、字节却不一样，从内存写就露出来了。改了之后：撤销回到存过的样子再存，和那次存的一个字节不差；撤销和重做也不用再带时刻。
8. 内容解开着：存盘时把它编成字节；这张的戳没变就用上次编好的，不重编。
9. .ora 在包里仍是一个文件，不摊开。【你定的 1.269】

## 六、嵌着的工件

工件当部件用，只差令牌这一样，用一层适配补上。不改画画内核。【你定的：做】

1. 外层的一步过了门，才替内层开令牌。外层落定，内层封步，那一步就是它在外层这一步里的记录。外层取消，内层取消。
2. 一步能碰好几张画。记录里是一串「哪张画、内核的哪一步」。【你定的：要能多开】
3. 内层变了，这个 asset 换戳。外层锁着，内层的门也关着。
4. **解开和收回**【方向是你定的：上层汇报要开哪几张，不靠手动开关；下面的规则是提议】
   - 要开着的 = 上层报的名单，加上撤销历史还用得着的。两边都不要了才收。
   - 收 = 改过就编成字节放回这个 asset 的内容里，再放掉内核对象。
   - 解开和收回不算改动：不开一步，不换戳，不进撤销。
   - 名单外还留着的画，占的内存算进撤销的额度。额度满了照旧挤掉最老的步，它的记录挤光了就收。
5. 显卡上的事（哪几张的图块在显卡上）是画画那一层自己的，工件这一层不知道。

## 七、这一刀做什么

名字：把刀一收干净，加上画的适配。给小弟，一刀三段，段和段之间不停，到点就停。

| 段 | 做什么 |
|---|---|
| 一、模型和动作 | 第三、四节。一张 GUID → asset；十一个动作里前十个；门在每种记法自己身上；记录写着主人；命令带戳和时刻 |
| 二、进门和存盘 | 第二、五节。检查并一次列全；能丢的和不开的分开交出来；存盘从内存写、写法定死；删过行的写出去是压实的 |
| 三、画的适配 | 第六节。一步管着内层的令牌；一步碰多张；换戳；锁；名单和收回 |

**怎么算做对**（都是攻击；例子文件由统筹写在施工单里，不由小弟造）：

1. 不拿一步，十个动作每个都报错。读出来的属性值和属性表，直接改不动。
2. 每个动作落定，这个 asset 换戳；撤销，戳回去；历史里那条命令带着戳和时刻。
3. 同一份内存写两次，字节一样。我们写的文件读进来不改再写，一个字节不变。一份写法和我们不一样的文件（缩进、数的写法不同）读进来再写，值和属性的先后都一样。改一样、存、撤销、再存：和第一次存之前的文件一个字节不差。
4. 随机一百步，十个动作都要抽到。每一步之后撤销、重做、存、重开，都对得上。删过行的重开之后是压实的，号对得上。
5. 进门：每种坏法各一份文件，结局对得上第二节；清单一次列全，写着位置和原因。一份好文件里塞一个坏块：丢掉之后能开，指着它的地方是找不到。
6. 守卫：路径的字只出现在进门和存盘两个函数里。加一个、删一个 asset 的代价不跟着包里有多少东西涨。
7. 画：一步里画两张，一次撤销两张都回去，两个戳都换；锁着画不了；从名单里拿掉、撤销历史也挤光了 → 收回，再解开和收之前一样；从名单里拿掉但历史还用得着 → 不收。

**不做**：引用的模块，认 `parts` 和 `scene` 的那三条规矩（刀二，它们一登记进门时也跟着查）；句柄（刀三）；replica 的细节（口岸那一刀）；把适配接到真的画板和显卡上（接界面那一刀）；转换工具；攒着的那几件（落定时整栏查号、额度少算、只认三种数）。

**限时**【提议】：六十分钟。比刀一多一段画的适配。

**报告多一栏**：「和这一页不一样的地方」，写明这一页怎么写、他怎么做、为什么。

## 八、给小弟的签名（提案；照家规的「提案 .h」）

```ts
type Guid = string;
type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };
interface Command { readonly name: string; readonly args?: Json; readonly etag: string; readonly at: string }

interface Workpiece {
  asset(guid: Guid): Asset | undefined;
  assets(): Iterable<Asset>;
  begin(command: Command): Step;                      // 改的唯一入口
  undo(): Changes | null;
  redo(): Changes | null;
  readonly history: readonly { readonly commands: readonly Command[] }[];
  need(contents: Iterable<Guid>): void;               // 上层汇报：这几张内容要解开着
  readonly locked: boolean; setLocked(v: boolean): void;
  isDirty(): boolean;
  onChanges(cb: (c: Changes) => void): () => void;
}
/** 部件（和画画内核的 CollectorComponent 同形）。app 不碰这几个方法。 */
interface WorkpieceComponent {
  readonly kind: string;
  sealRecord(): unknown | null;
  swapRecord(record: unknown): unknown;
  recordBytes(record: unknown): number;
  disposeRecord(record: unknown): void;
}
interface Asset extends WorkpieceComponent {          // 对上层只读
  readonly guid: Guid; readonly type: string;
  readonly etag: string | null; readonly timestamp: string | null;
  readonly imported: Json | null;
  property(name: string): Json | undefined; propertyNames(): readonly string[];
  readonly geometry: Geometry | null;
  readonly content: Content | null;
}
interface Geometry {
  readonly note: Json;
  kinds(): readonly string[];
  rows(kind: string): number; alive(kind: string, row: number): boolean;
  columns(kind: string): readonly ColumnInfo[];
  column(kind: string, name: string): Float64Array | Int32Array | Uint8Array;   // 整列，不拷，只读
}
type Content =
  | { readonly state: "folded"; readonly format: string; readonly bytes: Uint8Array }
  | { readonly state: "unfolded"; readonly format: string; readonly inner: unknown };

interface Step {
  addAsset(type: string, guid: Guid, properties?: Readonly<Record<string, Json>>): void;
  removeAsset(guid: Guid): void;
  setProperty(guid: Guid, name: string, value: Json | undefined): void;
  addColumn(guid: Guid, kind: string, column: ColumnInfo): void;
  removeColumn(guid: Guid, kind: string, name: string): void;
  setNote(guid: Guid, where: "geometry" | { kind: string; column: string }, note: Json): void;
  addRows(guid: Guid, kind: string, count: number): readonly number[];
  removeRows(guid: Guid, kind: string, rows: ArrayLike<number>): void;
  setCells(guid: Guid, kind: string, column: string, rows: ArrayLike<number>, values: ArrayLike<number>): void;
  touchCells(guid: Guid, kind: string, column: string, rows: ArrayLike<number>): Float64Array;   // 先声明再直接写
  setContent(guid: Guid, content: { format: string; bytes: Uint8Array } | null): void;
  inner(guid: Guid): unknown;                         // 这张内容的嵌着的工件；这一步里才能改它
  rewind(): Changes; commit(): Changes; cancel(): Changes;
}

// 进门：两下。先看，再（带着人的回答）开。
function inspect(files: ReadonlyMap<string, Uint8Array>): { readonly ambiguous: Problem[]; readonly droppable: Problem[] };
function open(files: ReadonlyMap<string, Uint8Array>, drop: readonly string[]): Workpiece;   // 还有毛病 = 抛
// 存盘：从内存写整份，写法定死
function write(wp: Workpiece): ReadonlyMap<string, Uint8Array>;

// 嵌着的工件的一种（现在只有画）：怎么解开、怎么编回去
interface EmbeddedKind { readonly format: string; unfold(bytes: Uint8Array): unknown; fold(inner: unknown): Uint8Array }
```
