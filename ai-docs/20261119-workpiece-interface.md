# 工件的接口，和「把刀一收干净」这一刀（提议，等 user 点头）

> created 2026-11-19 by Claude Fable 5.2（统筹）
> 这一页补的是定义第四稿缺的那一页：工件在内存里长什么样、能对它做哪几个动作、进门和存盘各交出什么、嵌着的工件怎么接。
> 标了【你定的】的是 user 11-19 夜逐条说过的（总账 1.263 到 1.268）；标了【提议】的是统筹的，没点头不算数。
> **2026-11-20：第一到六节、第九节已并进定义第五稿（`ai-docs/20261119-two-kinds-of-data-definition.md`），以定义为准。** 这一页留着第八节（给小弟的签名）。刀的安排以定义第十三节为准。戳和时刻的键是 `_etag`、`_timestamp`（user 1.276）。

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
   - 多出来的东西 = 自己一个就看得出坏的 asset 文件夹（它自己那个 JSON 写坏、那个 JSON 缺、放错类型文件夹、几何读不出或者自己对不上），和包里不认识的文件。
   - 丢的单位永远是一整个 asset 文件夹，或者那一个不认识的文件。真丢，不挪、不隔离。
   - 指着被丢的东西的地方变成找不到（洋红）。文件要到存盘才真的变；想救就选不打开，去修文件。
3. **有歧义** → 不开，一次列全。
   - 两个文件夹抢一个 GUID；规矩不守而且要看两样以上的东西才知道（绕圈、一张孩子列表里 GUID 重）；契约的号比程序新；包本身读不出。

不做：
- 不反过来推。「放错类型文件夹」看主文件的名字推得出该在哪，但清单里写明就够了，人挪一下比程序替人挪稳；另外两种推不出来。
- 不隔离、不带着坏的块。统筹上一条提的「挪进不认识的东西里」收回：它是给「丢了回不来」打的补丁，「不打开」这个按钮已经是保险。
- 不设「不认识的东西」的容器。【你定的 1.271：「对」】理由见第一节：它没有正经的住户。

进了门之后：内存里只有 asset，全都守规矩。后面每一层不用再防。

不算坏、照旧的三样【你定的】：指着的 GUID 文件里没有（洋红，一处修）；属性的名字程序不认识（带着，列出来）；认识的属性值的形状不对（带着，不解释）。

## 三、内存里的工件：一张表格，行是 asset，列是 WorkpieceComponent

**词**【你定的 1.273、1.274】：元；property、attributes、blob、embedded workpiece（这四样是内容）。`WorkpieceComponent` 不翻译；「部件」只指 part。统筹之前用的「主 JSON」「内容」「部件」都退掉。

```
              五个 WorkpieceComponent：一个管元，四个管内容。全都按 GUID 管
              ┌──────┬────────────┬────────────┬────────┬────────────────────┐
              │  元  │ properties │ attributes │ blobs  │ embedded workpieces │
   GUID 甲 ──→│  ●   │     ●      │     ●      │        │                    │   定义「椅子」
   GUID 乙 ──→│  ●   │     ●      │            │   ●    │                    │   贴图，图是一张 PNG
   GUID 丙 ──→│  ●   │     ●      │            │        │         ●          │   贴图，图是一个 .ora
              └──────┴────────────┴────────────┴────────┴────────────────────┘
   一行 = 一个 asset
```

| WorkpieceComponent | 管什么 | 在包里是哪个文件 |
|---|---|---|
| 元 | 这个 asset 在不在、是哪一类、戳、时刻 | 戳和时刻是 asset 自己那个 JSON 的头两个键；在不在、哪一类看文件夹 |
| properties | 每个 asset 的 property：名字、`transform`、`parts`、`material_slots`、自定义的 | asset 文件夹里的 `properties.json`、`material.json`、`texture.json` 这一个 |
| attributes | 定义的几何：一种图元一张表，一列一个 attribute | `geometry.safetensors` |
| blobs | 里面没有工件内核的整块字节：PNG 贴图的图、音频的声音、文本的文字 | `image.png` 这类 |
| embedded workpieces | 里面有一个小工件内核的：.ora。收着时是字节，解开时是一个画画内核的工件 | `image.ora` |

**不是 WorkpieceComponent 的**：包最上面的 `manifest.json`（文件头：约定、契约的号、哪一版程序存的）；工作台；缓存；缩略图。这四样由外层装包的函数写。

1. **`WorkpieceComponent` = 管一类数据的 system。**【你定的 1.270】工件上登记的只有这五个，和画画内核一样的做法。几万个 asset 不各自是 WorkpieceComponent。以后加：parts 的表（刀三）。每个解开的 embedded workpiece 里面另有画画内核自己的六个。
2. **元和内容分开。**【你 1.274 指出来的：上一版把戳和时刻塞进了 properties】元 = 在不在、类型、戳、时刻，单独一个 WorkpieceComponent 管。四个管内容的里面没有戳，也不知道有戳。
3. **四个管内容的互相独立**：谁也不调谁，谁也不知道别的三个存在。每个只做三件事：按 GUID 放自己那一类数据；记自己的旧值；读写自己那一个文件。写之前问工件有没有令牌。
4. **耦合只有三处，都在工件这一层，都是单向的**：
   - 加一个、删一个 asset：工件先改元，再叫四个管内容的把这一行交出来或者放回去。
   - 落定：工件问每个管内容的「这一步你碰了哪些 GUID」（从它们封的记录里出），再给这些 GUID 在元里换戳和时刻。
   - 落定前查规矩。
   这三处各配一条会红的测试（第七节）。除此之外没有纪律要守。
5. **元在文件里：和 property 写在同一个 JSON 里，最前面两个键 `_etag`、`_timestamp`。**【你定的 1.275：倾向这一种，不应该太碎；Unity 的 .meta 看着就烦】
   - 存进文件的元只有这两样。在不在、是哪一类不用存：看文件夹在不在、在哪个类型的文件夹下。replica 另有入关记录，已经定了单放。以后要往元里加东西，要你拍。
   - 下划线开头的键归元；property 的名字不以下划线开头。
   - 内存里照旧分开：元一个 WorkpieceComponent，properties 一个。进门的函数把头两个键交给元、其余交给 properties；存盘的函数合回去。拆和合只在这两个函数里。
6. **工件知道类型到什么程度**【提议】：工件只知道每个 asset 有一个类型的名字（就是它在哪个文件夹下），不知道这个名字是什么意思。「哪一类能带哪几样」（比如只有定义能带 attributes）不写在工件里，是登记的规矩里的一条。文件叫什么名字只有进门和存盘两个函数知道。
7. **戳和时刻由工件在落定时铸。**【你定的 1.274：行】随机数和时钟的来源在建工件时递进来，库自己不碰。撤销不铸（时光机）。记进 undo history 的命令里写着铸出来的戳和时刻。
8. **行管什么**：身份（GUID）；动作的入口；「这一步碰了谁」；变动清单。
9. **对上层的面是按行的**：`asset(GUID)` 给出这一行的只读的样子。上层看不到列。
10. 身份是 GUID。句柄只在进了数组的引用里用（parts 的表，刀三）。【你定的】
11. 令牌、落定、取消、把步交给宿主，用画画内核现成的那个工件类；attributes 用撤销库现成的表。不重写。【提议】
12. 路径只出现在进门和存盘两个函数里。内存里没有路径。【提议】
13. 行号是下标，这次打开期间不变：删了留空位，新加的先填空位。存盘只写活着的行，号照新位置重写。行号不许留到重开之后。【提议】
14. **工作台归壳**【你定的 1.273：「先按这个做，不留地方，以后有需求再说」】：视角、工具、面板。存盘时壳递给装包的函数，写进 `workbench/`。不进工件，不能撤销，不标脏。以后要不要让工作台进撤销是重大的界面问题，到时候不许无脑接。选区这一刀不做，接界面那一刀再定。

**谁用它、要什么**（动作和读的面是照这张表定的）：

| 谁 | 要什么 |
|---|---|
| 进门、存盘 | 一行的全部东西；写法定死 |
| 管引用的模块（刀二） | 按 GUID 找；走遍一行的 property；整批改 |
| 展开和渲染（刀三） | 整列数组，不拷 |
| 建模内核 | 加删行、加删列、成批改格子，不拷 |
| 画画那一层 | embedded workpiece；在外层的一步里改 |
| 界面 | 按类型列；一行的 property；变动清单 |
| 口岸（刀五） | 一整行进、一整行换、一整行出 |

## 四、动作：十一个，都要拿着一步

| 对谁 | 动作 |
|---|---|
| asset | 加一个；删一个 |
| property | 设一个 property（不给值就是拿掉） |
| attributes | 加一列；删一列；改说明；加行；删行；改格子 |
| blob | 换 blob（整块换） |
| embedded workpiece | 在它里面改（它自己的动作，在同一步里）；整个换掉也算换 blob 那一类 |

每个动作：
- 不拿一步做不了。门在每个 WorkpieceComponent 自己身上，照画画内核。【提议】
- 落定时这个 asset 换戳和时刻；撤销时一起回去。【你定的】
- 记进 undo history 的命令带着戳和时刻。【你定的：要修】
- 落定前查规矩；进门时查的是同一张登记表。【提议】
- 以后建模内核坐到这些动作上，碰到哪个动作低效，立刻反馈，不许绕，也不许自己搭第二套优化。【你定的 1.269】

## 五、存盘：从内存写【你定的 1.271：「对，只有一个真相」】

1. **一个函数：工件变成整份文件的字节。** 打开、存盘、另存、崩溃备份都是它。不看上次存的样子，不要文件现在那一份。
2. **写法定死。** 同一份内存写出来的字节永远一样（键的先后、缩进、数的写法、包里文件的先后都定死，不碰时钟）。所以我们自己写的文件，读进来不改再写，一个字节不变。
3. 别人手改过写法的文件，第一次存会变成我们的写法；值不变。
4. JSON 里的数是双精度。
5. **统筹收回的**：「没碰过的 asset 一个字节不变」「只交出改了的和删了的文件夹」。这两句是统筹加的，这一轮的原文留不留、文件现在那一份、两个版本会不会混，都是它带出来的。
6. 它本来图的好处只有一样：存盘时不重编没碰过的东西。但同步库每次还是整份存、整份传，省不到大头。以后真慢了，在这个函数里面按戳记住编好的字节（戳一样字节一样），不改模型。
7. **戳和时刻是一对，撤销时一起回到那时候的。**【你定的 1.271：「undo就是时光机」】戳一样字节就一样；撤销回到存过的样子再存，一个字节不差；撤销不铸任何东西，也不用带时刻。代价：时刻会倒退，程序里不许拿时刻比新旧、判旧没旧，只许比戳一样不一样；时刻只给人看。
8. embedded workpiece 解开着：存盘时把它编成字节；这个 asset 的戳没变就用上次编好的，不重编。
9. .ora 在包里仍是一个文件，不摊开。【你定的 1.269】
10. **存盘分两下：先钉，再编。**【你定的 1.272：做】钉 = 同步地把这一刻定死（property 是冻住的值，拿着就行；attributes 抄一份；blob 拿着就行；解开着的 embedded workpiece 叫内核交一份冻结的拷贝）。编 = 把钉下来的东西编成字节、打成包，可以慢、可以等。编的时候人接着改，存出去的仍然是钉的那一刻。
11. **包分两层写**【提议】：里层只管 `workpiece` 文件夹（工件变成那些文件）；外层装包（文件头，里层的结果，壳交来的工作台、缓存、缩略图）。进门也分两层：外层认包里最上面那几样，里层查 `workpiece` 文件夹。
12. **工作台照画画软件**【你定的 1.273】：画画软件的桌面状态不是 WorkpieceComponent，是壳自己的一份东西，内核不解释它；存盘时壳把它序列化好递给编码函数写进包里，打开时原样交回给壳。它不能撤销，不标脏。画画软件里选区是工件上的一个 WorkpieceComponent（能撤销）。我们一样：工作台归壳，选区是 WorkpieceComponent。

## 六、embedded workpieces 这个 WorkpieceComponent

不是每个 .ora 一个常驻的 WorkpieceComponent。是一个管理器，里面按需解开。【你定的 1.270】工件当 WorkpieceComponent 用只差令牌，这个管理器替它补上，不改画画内核。和外层合用同一步、同一条 undo history。【你定的 1.273：合租同意】

**传进去的只有两样：**

| 传什么 | 谁传 | 什么时候 |
|---|---|---|
| 一对函数：怎么解开、怎么编回去 | app 里画画那一层。这一对里面攥着显卡接口和共用的图块池，工件的库看不见它们 | 建工件时，一次 |
| 「要开着这几个」的名单 | 上层 | 进画画的模式、切层级时【你定的 1.273】 |

**不经过工件的两样**（照现状）：图块在内存里压不压，是共用的图块池自己按额度和空闲做的；哪几个在显卡上，是画画那一层每帧报给画板的。

1. 外层的一步过了门，才替里面开令牌。外层落定，里面封步，那一步就是它在外层这一步里的记录。外层取消或者退回这一步的起点，里面取消。
2. 一步能碰好几个 embedded workpiece。记录里是一串「哪一个、内核的哪一步」。【你定的：要能多开】
3. 里面变了画，这个 asset 换戳。里面的一步只动了看法（比如它自己的选区），不换戳。哪些算看法，由传进来那一对函数的同一家说。【提议】
4. 外层锁着，里面的门也关着。replica 的不许改。
5. **解开要在一步之外做完**（量过：一张 1024 × 1280 两层的画 19 到 113 毫秒）。解开的时候 app 可以等一下。没解开的，这一步里改不了。同步的解开不做（代价在画画内核那边）。没解开就落了笔怎么办，碰到了再由 user 拍。【你定的 1.273】
6. **解开和收回**【方向是你定的；规则是提议】
   - 要开着的 = 上层报的名单，加上撤销历史还用得着的。两边都不要了才收。
   - 收 = 改过就编成字节，没改过用原来的字节；再放掉内核对象。
   - 解开和收回不算改动：不开一步，不换戳，不进撤销。
   - 名单外还开着的有总量的上限。超了，从最老的步挤起，挤到最久没用的那个不再被用得着，收回它。
7. 画的一笔现在记不成能重放的命令（只有名字，没有参数）。这是任务单里没排期的那件，不在这一刀；这里明着记一笔，不算漏。

## 七、这一刀做什么

名字：把刀一收干净，加上 embedded workpieces。给小弟，一刀三段，段和段之间不停，到点就停。

| 段 | 做什么 |
|---|---|
| 一、模型和动作 | 第三、四节。五个 WorkpieceComponent（一个管元、四个管内容，四个互相独立）都按 GUID 管，对上层按行；动作补全；门在每个 WorkpieceComponent 自己身上；记录写着 GUID；戳和时刻、命令 |
| 二、进门和存盘 | 第二、五节。检查并一次列全；能丢的和不开的分开交出来；存盘从内存写、写法定死；删过行的写出去是压实的 |
| 三、embedded workpieces | 第六节。外层的一步管着里面的令牌；一步碰多个；换戳；锁；名单和收回 |

**怎么算做对**（都是攻击；例子文件由统筹写在施工单里，不由小弟造）：

1. 不拿一步，十个动作每个都报错。读出来的属性值和属性表，直接改不动。
2. 每个动作落定，这个 asset 换戳；撤销，戳回去；历史里那条命令带着戳和时刻。
3. 同一份内存写两次，字节一样。我们写的文件读进来不改再写，一个字节不变。一份写法和我们不一样的文件（缩进、数的写法不同）读进来再写，值和属性的先后都一样。改一样、存、撤销、再存：和第一次存之前的文件一个字节不差。
4. 随机一百步，十个动作都要抽到。每一步之后撤销、重做、存、重开，都对得上。删过行的重开之后是压实的，号对得上。
5. 进门：每种坏法各一份文件，结局对得上第二节；清单一次列全，写着位置和原因。一份好文件里塞一个坏块：丢掉之后能开，指着它的地方是找不到。
6. 守卫：路径的字只出现在进门和存盘两个函数里。加一个、删一个 asset 的代价不跟着包里有多少东西涨。
7. 画：一步里画两张，一次撤销两张都回去，两个戳都换；锁着画不了；从名单里拿掉、撤销历史也挤光了 → 收回，再解开和收之前一样；从名单里拿掉但历史还用得着 → 不收。

**不做**：引用的模块，认 `parts` 和 `scene` 的那三条规矩（刀二，它们一登记进门时也跟着查）；句柄（刀三）；replica 的细节（口岸那一刀）；把适配接到真的画板和显卡上（接界面那一刀）；转换工具；攒着的那几件（落定时整栏查号、额度少算、只认三种数）。

**限时**【提议】：六十分钟。比刀一多一段 embedded workpieces。

**报告多一栏**：「和这一页不一样的地方」，写明这一页怎么写、他怎么做、为什么。

## 八、给小弟的签名（提案；照家规的「提案 .h」）

```ts
type Guid = string;
type Json = null | boolean | number | string | readonly Json[] | { readonly [k: string]: Json };
interface Command { readonly name: string; readonly args?: Json }          // 戳和时刻由工件在落定时铸；记进历史时写上
/** 建工件时递进来的两个来源；库自己不碰随机数和时钟。 */
interface Sources { mintEtag(): string; now(): string }

interface Workpiece {
  asset(guid: Guid): Asset | undefined;
  assets(): Iterable<Asset>;
  begin(command: Command): Step;                      // 改的唯一入口
  undo(): Changes | null;                             // 时光机：戳和时刻一起回去，不铸东西
  redo(): Changes | null;
  readonly history: readonly { readonly commands: readonly Command[]; readonly etag: string; readonly at: string }[];
  need(embedded: Iterable<Guid>): void;               // 上层汇报：这几个 embedded workpiece 要解开着
  embeddedState(guid: Guid): "folded" | "unfolding" | "unfolded" | undefined;
  readonly locked: boolean; setLocked(v: boolean): void;
  isDirty(): boolean;
  onChanges(cb: (c: Changes) => void): () => void;
}
/** WorkpieceComponent = 管一类数据的 system（和画画内核的 CollectorComponent 同形；记录里每一条写着是哪个 GUID 的）。app 不碰。 */
interface WorkpieceComponent {
  readonly kind: string;
  sealRecord(): unknown | null;
  swapRecord(record: unknown): unknown;
  recordBytes(record: unknown): number;
  disposeRecord(record: unknown): void;
}
interface Asset {                                     // 一行的只读的样子
  readonly guid: Guid; readonly type: string;
  readonly etag: string | null; readonly timestamp: string | null;
  readonly imported: Json | null;
  property(name: string): Json | undefined; propertyNames(): readonly string[];
  readonly geometry: Geometry | null;
  readonly blob: { readonly format: string; readonly bytes: ReadonlyNumbers } | null;   // 真的那一块，不拷；类型上只读
  readonly embedded: { readonly format: string; readonly state: "folded" | "unfolding" | "unfolded" } | null;
}
/** 读出来的数组：真的那一条，不复制。类型上只读（写一格编译不过）；运行时拦不住，靠开发时的检查（落定时查有没有人没拿证件就写了，开发时开着）。
 *  现在用撤销库的 Numbers（下标和长度）；刀三接渲染之前换成「定宽数组去掉会写的方法」，好直接交给显卡。 */
type ReadonlyNumbers = { readonly length: number; readonly [i: number]: number };
interface Geometry {
  readonly note: Json;
  kinds(): readonly string[];
  rows(kind: string): number; alive(kind: string, row: number): boolean;
  columns(kind: string): readonly ColumnInfo[];
  column(kind: string, name: string): ReadonlyNumbers;   // 整列，真的那一条，不拷（user 1.280 定）；类型上只读（提议，user 问的方向）
}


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
  setBlob(guid: Guid, blob: { format: string; bytes: Uint8Array } | null): void;     // embedded workpiece 整个换也走它
  inner(guid: Guid): unknown;                         // 这个 asset 的 embedded workpiece；这一步里才能改它
  rewind(): Changes; commit(): Changes; cancel(): Changes;
}

// 进门：两下。先看，再（带着人的回答）开。
function inspect(files: ReadonlyMap<string, Uint8Array>): { readonly ambiguous: Problem[]; readonly droppable: Problem[] };
function open(files: ReadonlyMap<string, Uint8Array>, drop: readonly string[]): Workpiece;   // 还有毛病 = 抛
// 存盘：从内存写整份 workpiece 文件夹，写法定死。先钉（同步），再编（可以等）
function freeze(wp: Workpiece): Frozen;
function encode(frozen: Frozen): Promise<ReadonlyMap<string, Uint8Array>>;

// 嵌着的工件的一种（现在只有画）：怎么解开、怎么编回去
interface EmbeddedKind {
  readonly format: string;
  unfold(bytes: Uint8Array): Promise<unknown>;         // 要等，所以在一步之外
  fold(inner: unknown): Promise<Uint8Array>;
  close(inner: unknown): void;
}
```

## 九、会诊（统筹一个人分科做的，没有开子代理）

| 科 | 查出来的 | 怎么办 |
|---|---|---|
| 过程 | 行和列之间来回了三次：第四稿写「四种容器」是列；小弟照列做成两张顶层的表、没人管行；复盘改成「asset 是WorkpieceComponent」是行，撞上登记表；现在回到列 | 第三节两头都写明：列管存和撤销，行管身份、戳、入口 |
| 过程 | 统筹自己加的规矩没跟别的对过，这是第四次（版本号只增、戳在存盘时铸、没碰过的一个字节不变、时刻写成撤销的那一刻） | 这一页里统筹加的每一条都标着【提议】；时刻那一条摆出两种等你定 |
| 存储 | 包里工件之外的四样（文件头、工作台、缓存、缩略图）谁写、进门管不管，这一页原来没写 | 进门管整个包；那四样由 app 那一层交给写的函数。写进施工单 |
| 存储 | 一样东西不在的样子从四种变成两种（找不到、还在装）；定义第九节「人直接动文件夹」整节换成进门的清单 | 并进定义时改这几处 |
| 撤销 | 外层「退回这一步的起点」对画意味着什么没写 | 第六节第 1 条：内层取消 |
| 撤销 | 画的一笔记不成能重放的命令 | 第六节第 7 条明着记，不在这一刀 |
| 画画 | 解开要等，一步里不能等 | 第六节第 5 条 |
| 画画 | 内层自己的选区这类看法，动了不该换贴图的戳 | 第六节第 3 条 |
| 画画 | 三维仓里内核的拷贝和画画仓现在那份是不是同一版，没核 | 施工单里让小弟先看一眼报上来 |
| 资源 | 存盘压实之后，内存里的行号和文件里的不一样 | 第三节第 10 条 |
| 资源 | 从内存写的代价跟着整份文件走 | 现在不管；慢了在函数里按戳记住编好的字节 |
| 身份 | replica 和自己的 asset 坐在同样的几列里，多一份入关记录，所以「只许一套」自动成立 | 口岸那一刀照这个做 |
