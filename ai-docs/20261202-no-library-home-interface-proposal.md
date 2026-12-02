# 无地模式的接口：一份文档的家、本机的工作副本，和文档的生命周期（提案）

> created 2026-12-02 by Claude Fable 5.2。as-of：三维仓分支 `core`，88b2b0fa 之后；程序没动。
> 上岸表第 129 件的产出。**第二版**（2026-12-02 夜，照 user 回的九件改的；第一版在 git 历史）。标「定了」的是 user 说过的；别的是 AI 的提案，user 没拍。
> 带引号的是 user 的原话；别的是 AI 写的。
> user 2026-12-02：「先文件模式做好无地再接库，其实这样做更干净。因为之前我们都是先接库再做无地模式，所以一直扯不干净。我们现在是先做无地模式再接库，那这里面我们这个无地模式的接口要想好。」
> user 2026-12-02 晚：「无地的设计好好考古一下前辈，weebpaint和moonsinger，不过注意weebpaint的无敌语料阶段还是纸上谈兵，和真正开始做差了蛮久。moonsinger和weebpaint的itchio版本才是实战」（「无敌」AI 读作「无地」）。

## 一、一句话

文档的生命周期旁边有三个地方，不是一个：**家**（能写回去、能再读出来的地方，可能没有）、**本机的工作副本**（浏览器存储里的一格，程序隔一会儿自己写，不是正本）、**寄出去的副本**（下载、导出，寄出去就够不着了）。第一版只设计了家，把后两样当成了以后的事。

## 二、无地、无家、拿不到句柄：三个不同的概念

user 2026-12-02 夜：「无地和无家是一个概念吗，think very critically」「还是说这种情况家就是一个错误的抽象，可能得重新设计？」

不是一个概念。第一版把三样东西混着说了：

| | 说的是谁 | 意思 |
|---|---|---|
| 无地 | 程序的这一次运行 | 没有库。无地 = 没有库也样样能用（user 2026-08-28：「无地=所有功能都不会被没有库卡住，库只有需要持久化才需要」） |
| 无家 | 一份文档的这一刻 | 这一份没有能写回去的地方 |
| 拿不到句柄 | 这台设备、这种部署方式 | 浏览器不给「写回硬盘上同一个文件」的能力：iPad、Safari（照两个前辈的代码）、被套在 itch 的页面里 |

三样的组合：

| | 有库 | 没有库（无地） |
|---|---|---|
| 拿得到句柄（桌面的 Chromium，没被套着） | 家可以是库里的一份、硬盘上的文件；新建的那一下还没有家 | 家可以是硬盘上的文件；新建的还没有家 |
| 拿不到句柄 | 家只能是库里的一份 | **每一份文档从头到尾都没有家** |

右下那一格里无地和无家才重合。user 自己日常的设备是 iPad，接库（第 137 件）之前，user 在 iPad 上用到的就是右下那一格。

**家是不是错的抽象**：不是错，是不够。家只回答一个问题：按保存的时候，字节写回哪里。右下那一格里这个问题的答案永远是「没有地方」，家在那一格是空的，人要的「接着上次做」它给不了。给得了的是另外两样：本机的工作副本、寄出去的副本。

**「无地阶段没有自动保存」这句话错在哪**：自动保存不是哪个阶段有没有的事。准确的说法是：程序能自己悄悄写的地方只有本机的工作副本；家不是程序能悄悄写的（硬盘上的文件是人的，不偷偷写；没有家就没有地方写）。所以自动保存一直都有，写的一直是本机的工作副本；「存」是人把这一份送回家，或者寄出去一份。下载的问题和自动保存的问题是同一个：右下那一格里，没有一个能反复写回去的地方。

## 三、考古结果（截至 2026-12-02）

读了：会话记录里 user 的原话（按「无地」「itch」「备用版」「文件模式」「灾难备份」筛）、画画和写歌两个仓的版本历史、现在的代码十来个文件、两份落地报告的几节、三维仓的词典和总账里包的结构那几处。画画的 `journal` 没读。

**时间线**

- 画画：无地的规格 2026-08-19，定稿讨论 08-25，家的模块和灾难备份的库 08-26，itch 版 08-28 上线。← 画画仓的版本历史
- 写歌：无地 2026-10-07，库 10-08，家收成一个模块 10-21，itch 和备用版 11-03 到 11-04，硬盘上单个文件的修改锁 11-10。← 写歌仓的版本历史
- 两个仓的部署方式的叶子文件和开关表都是 11-03 同一轮才有的。

**家：实战里站住的**

1. 家是三种互斥的状态：库里的一份、硬盘上的一个文件（拿得到句柄）、还没有家。拿不到句柄时的「下载」不是另一种家：文档仍然是还没有家，每次存 = 递出一次下载。← 写歌 `src/app/home.ts`
2. 换家只有一个出口。写歌收成一个模块之前，三种家的分支散在十几处；出过的毛病：从库里的一首直接开硬盘上的文件，库那一头还举着上一首的身份，之后的自动保存会把新文件的字节写进上一首。← 写歌 `src/app/home.ts`、`ai-docs/20261021-home-interface.md` 第六节
3. 存 = 回家，一个动作。没有「另存为」；要另一份 = 导出一份副本，家不变，「改过没存」不清。← user 2026-10-07：「保存和另存为那两个按钮太搞笑了，我之前应该说过正确的心智模型」
4. 不偷偷写用户硬盘上的文件：自动保存、关页都不写回。← 画画 `src/doc-home.ts`；写歌照做
5. 写回之前对一下文件的修改时间，在外面被改过先问。保存框取消 = 到此为止，不改成弹下载。← 两个仓
6. 「被套在别人页面里没有」只在部署方式的叶子文件里认。itch 里不建库。← 写歌 `src/app/doc-file.ts`、11-03 报告
7. 新建之后一笔没动 = 没什么可存。上次的文件打不开 = 进一份新文档，不顺着开下一个。← user 2026-09-04、09-10
8. 修改锁挂在家上：锁着时存一个字节都不写；还没有家的不归锁管；自己存出来的新文件生来解着。← 写歌 `src/app/home.ts`

**灾难备份：两个意思**

- 程序的灾难备份 = 备用版（下载下来双击就能开的那一份）。← user 2026-11-03：「itch embed使用，可以下载做灾难备份」
- 作品的灾难备份 = 崩溃影子，就是这一页说的本机的工作副本。下面说的是这一种。

**作品的灾难备份：两个前辈不一样**

- **画画有**（2026-08-26 起）。家在硬盘上的、还没有家的，两种都拍：30 秒空闲拍一次，和保存是同一份字节，只留最新的一帧；存成了、或者人明说丢掉，就删；没存就关了页面或者页面崩了，这一帧留着，下次开机顶上出一条不挡画布的横幅：恢复、丢弃、这次不管。恢复出来的算一份新的、改过没存的。库里的画不进这个库，同步库自己在本机的那一份就是影子。加密的只拍密文，锁着拍不了就跳过。← 画画 `src/crash-store.ts`、`src/crash-banner.ts`、`src/session-state.ts`
- **写歌没有**。无地的稿只有「改过没存」的标记和关页的挽留框；页面崩了、被系统收走了，没存的就没了。库里的歌靠同步库在本机的那一份。← 写歌仓里没有这样的库；家族规则书 11-03 的检查表写着「无图库时没有影子」
- 老三维有，照画画抄的（2026-09-20 user 批过这个库）。
- user 2026-10-07 记得的「关了之后可以复原」就是画画的这一条：没存就关了，下次开机能恢复。
- 2026-08-25 调研过的同行：Blockbench 的网页版是纯下载式，浏览器的存储只做灾难备份。
- 家族规则书的定位：承重的是「改过没存」的标记、关页挽留、存 = 回家三样；崩溃影子是附加层，设计时假设它不存在。
- user 2026-08-26 问过一个方向：「或者其实本地模式不应该有idb缓存！这样就不存在divergent了！」后来做成的是只留一帧、恢复出来算新的一份，所以不会和硬盘上的文件分叉。

**包里工作台的位置：user 定过**

- 三维词典里包的树：`workpiece/`（真相）、`workbench/`（工作台）、`derived/`（派生的缓存，丢了能重建），根上还有 `thumbnail.jpg`。← `ai-docs/20261119-two-kinds-of-data-definition.md`
- user 2026-11-18：「核心 口岸 派生区同意，文件契约里面也是分三个文件夹」。← 会话记录
- user 2026-11-20：「工作台（视角、工具、面板）归壳。存盘时壳递给装包的函数，写进 workbench/。不进工件，不能撤销，不标脏。 算了，先按这个做，不留地方，以后有需求再说」。← 会话记录（总账 1.273）
- 未核实：施工单 `ai-docs/20261117-episode2-base-workorder.md` 写的「文件里分三个文件夹 `workpiece/`、`workbench/`、`derived/`（user 11-17 定）」，这一句在会话记录里没找到原话；找到的是上面 11-18、11-20 两句。
- 词典第 1 条（user 定的，总账 1.251）：别的全丢了，只要 `workpiece` 这个文件夹在，作品就在。
- 每个模块自己的版本拍子：家族的格式版本纪律（user 2026-10-21：「不同 component 有自己的拍子」）；配置里每个配置组自己的版本拍子（user 2026-12-01）。
- 现在的文件库（2026-11-22 重写的那一版）只认 `manifest.json` 和 `workpiece/`，别的路径算「丢掉就能开的」。`workbench/` 这个位置在词典里有，文件库里还没有。

**纸上有、实战里没留下或者变了样的**：画画的「只有持权的人能换家」的令牌（写歌改成换家的函数是模块私有的）；画画的保存路由那张纯函数的表（写歌把「去做」也收进家的模块）；无库时的替身库（user 2026-08-28 当晚要求退役）。器官学、一画一家这些 08-25 的说法 user 2026-11-30 说过很多过时了，这一页没拿它们当依据。

**更正**：第一版和上一轮的账上写过「写歌没把三种家收成 Home 接口」，是照写歌仓说明里过时的一句写的；实际 2026-10-21 就做了。

**仍未知**

- 真的 itch 页面里键盘快捷键进不进框、改过没存关页弹不弹挽留框：画画 11-03 的报告列成了真机项，没有结果的记录。
- iPad 上关页、切走之后页面被系统收走时，挽留框出不出：两个仓里都没核到。
- Safari 双击打开备用版：两个仓都没实测。
- 三维的文件比歌大得多，iPad 上每次存 = 下载一整份，没有先例。

## 四、三个地方

| | 家 | 本机的工作副本 | 寄出去的副本 |
|---|---|---|---|
| 是什么 | 能写回去、能再读出来的地方：硬盘上的文件；以后库里的一份 | 浏览器存储里的一格，跟着这一次开着的文档 | 下载、导出 |
| 谁写 | 人按保存 | 程序，隔一段空闲、而且上次拍过之后又改了 | 人 |
| 能不能没有 | 能（还没有家） | 存储用不了的浏览器里只在内存 | — |
| 是不是正本 | 是 | 不是 | 寄出去的那一刻是一份完整的 |
| 什么时候清 | — | 回了家、寄出去了、人明说丢掉 | — |
| 没清会怎样 | — | 下次开机问：接着做、丢弃、这次不管 | — |

「存」这一个动作在三种情况下做的事：

| 这一份的家 | 这台设备 | 按「存」 | 存完之后界面说 |
|---|---|---|---|
| 硬盘上的文件 | 拿得到句柄 | 对修改时间 → 写回原文件 → 清本机的工作副本 | 存好了 |
| 还没有家 | 拿得到句柄 | 开保存框 → 写 → 家变成那个文件 → 清本机的工作副本 | 存好了 |
| 还没有家 | 拿不到句柄 | 递出下载；人点了 → 记「寄出去了一份」→ 清本机的工作副本；家还是没有 | 下载了一份（几点），不说存好了 |

另外的几个动作，三种情况一样：改名（硬盘上的文件改不了，说去文件管理器里改；还没有家 = 改下次的名字）；离开这一份（改过没存先问）；关页（浏览器的挽留框，不写家）；导出一份副本（名字带时刻，不清「改过没存」）。

**本机的工作副本每拍一次是整份**：整个包排成字节、写进浏览器的存储，花的时间和内存跟文件的总量走。只在空闲、而且拍过之后又改了的时候拍。

## 五、提案 .h

### 5.1 家：`src/app/home.ts`（新；纯模块）—— user 2026-12-02 夜定了照写歌的做法：「可以」

```ts
/** 无地阶段两种；接库（上岸表第 137 件）时加第三种。 */
export type Home =
  | { kind: "file"; handle: FileHandle; mtime: number | null }  // 硬盘上的一个文件
  | { kind: "none" };                                            // 还没有家

export type SaveOutcome =
  | { k: "nothing" }                 // 新建之后一笔没动
  | { k: "written"; name: string }   // 写回了原文件，或者存成了一个新文件
  | { k: "sent"; name: string }      // 没有家、拿不到句柄：递出了下载，人点了才算寄出去
  | { k: "locked" }                  // 修改锁锁着：一个字节都没写（第 134 件）
  | { k: "declined" }                // 文件在外面被改过，人没让覆盖
  | { k: "cancelled" };              // 保存框取消了
// 排字节、写文件出错 = 抛出去（抛之前把钉的那一份放掉）；叫的那一处报给人。

export interface HomeKeeper {
  readonly home: Home;
  fileName(): string;
  load(home: Home, name: string): void;   // 换一份文档；换家只有这一个口
  save(): Promise<SaveOutcome>;           // 要在人的手势里叫
  rename(raw: string): RenameOutcome;
  leave(what: string): Promise<boolean>;  // 改过没存先问
}

/** 要写的一份，从钉住到回话（app 壳里接文件库和文档的模块现成的三步）。 */
export interface PinnedBytes { bytes(): Promise<Uint8Array>; confirm(): void; discard(): void }

export interface HomePorts {
  file: { canPickSave(): boolean; pickSave(name: string): Promise<FileHandle | null>;
          writeTo(h: FileHandle, b: Uint8Array): Promise<void>; mtime(h: FileHandle): Promise<number | null> };
  pin(): PinnedBytes;
  dirty(): boolean;
  blank(): boolean;                        // 新建之后一笔没动
  locked?(): boolean;                      // 第 134 件
  onFileBorn?(h: FileHandle): void;        // 第 134 件：自己存出来的新文件生来解着
  defaultName(): string;
  suffix: string;                          // ".catsup"（user 2026-12-02 晚定：「扩展名保留」）
  ask: { discard(what: string): Promise<boolean>; overwriteStale(fileName: string): Promise<boolean> };
  offerDownload(bytes: Uint8Array, name: string, onSent: () => void): void;
  /** 回了家、寄出去了：告诉本机的工作副本可以清了。 */
  settled(): void;
  onHome(prev: Home, next: Home): void;
  onName(): void;
}
export function createHome(init: { home: Home; name: string }, ports: HomePorts): HomeKeeper;
```

### 5.2 本机的工作副本：`src/app/working-copy.ts`（新；建在崩溃影子的库上）

```ts
export interface WorkingCopy {
  /** 拍一份（和保存同一份字节）。只留最新的一份。 */
  snapshot(bytes: Uint8Array, meta: { name: string; home: "file" | "none" }): Promise<void>;
  /** 回了家、寄出去了、人明说丢掉。 */
  clear(): Promise<void>;
  /** 开机时：上次留着没清的那一份。 */
  leftover(): Promise<{ name: string; at: number; take(): Promise<Uint8Array> } | null>;
  /** 存储靠不靠得住：好的 / 和别的网页共用一个桶（itch、备用版）/ 只在内存。 */
  health(): "ok" | "shared" | "memory-only";
}
```

开机发现留着的：不挡画面，问接着做、丢弃、这次不管。接着做 = 读进来当一份新的、还没有家的、改过没存的文档（照画画）。

### 5.3 浏览器的文件接口：`src/app/local-file.ts`（新；只有浏览器的 API）

```ts
export interface FileHandle { name: string; getFile(): Promise<File>; createWritable(): Promise<Writable> }
export interface Picked { name: string; bytes: Uint8Array; handle: FileHandle | null; mtime: number | null }
export function accepts(name: string): boolean;
export function canPickOpen(): boolean;                    // 被套在别人页面里 = false
export function canPickSave(): boolean;
export function pickOpen(): Promise<Picked | null>;
export function readHandle(h: FileHandle): Promise<Picked>;
export function pickSave(suggestedName: string): Promise<FileHandle | null>;
export function writeTo(h: FileHandle, bytes: Uint8Array): Promise<void>;
export function mtime(h: FileHandle): Promise<number | null>;
export function isStale(seen: number | null, now: number | null): boolean;
export function grabDrop(dt: DataTransfer): Grab | null;   // 拖进来
export function fromGrab(g: Grab): Promise<Picked>;
export function consumeLaunchFiles(cb: (h: FileHandle) => void): void;  // 装成 PWA 之后双击打开
```

### 5.4 部署方式：`src/deployment.ts`、`src/deployment-policy.ts`（新；同家族别的仓同名同形）

```ts
export type Deployment = "site" | "itch" | "local";   // 官网、itch、备用版
export function deployment(): Deployment;
export function embedded(): boolean;
export interface DeploymentPolicy { readonly serviceWorker: boolean }   // 无地阶段只有这一个开关有消费者
export function policy(d: Deployment): DeploymentPolicy;
```

开关只在有了真的消费者时才加：接库时加网盘、文件夹图库、图库、「去官网」那一句；加密时加记住口令。

### 5.5 文档的生命周期：住在「一份开着的文档」的会话里（第 131 件立的那一处）

```ts
export interface DocumentLifecycle {
  /** 给界面的：交互内核把这一栏放进 display。 */
  readonly state: {
    name: string;
    home: "file" | "none";
    dirty: boolean;                 // 相对家：改过没存；没有家时相对上一次寄出去
    sentAt: number | null;          // 没有家时：上一次寄出去是什么时候
    locked: boolean;
    workingCopy: "ok" | "shared" | "memory-only";
  };
  newDocument(): Promise<void>;
  open(): Promise<OpenOutcome>;
  openPicked(p: Picked): Promise<OpenOutcome>;
  save(): Promise<SaveOutcome>;
  exportCopy(): Promise<void>;      // 名字带时刻，家不变，不清「改过没存」
}
export type OpenOutcome =
  | { k: "opened"; name: string; dropped: readonly string[]; said: readonly string[] }  // said = 没读的附带文件，各说一句
  | { k: "refused"; name: string; problems: readonly Problem[] }   // 契约号不对、老程序的文件、读不懂
  | { k: "cancelled" };
```

界面那一侧：交互内核和界面之间的抽象接口上多四个交互操作项（新建、打开、保存、导出一份副本），`display` 多一栏「文档」。

## 六、包里放什么（契约号 18 → 19，user 2026-12-02 夜：「可以」）

```
manifest.json
workpiece/            真相。严格：里面读不懂的 = 对话框（不开的、丢掉就能开的）。只要这个文件夹在，作品就在。
workbench/            工作台。每个模块一个文件，各带自己的版本拍子。
  config.json           配置里住文件的那一家（里面每个配置组还有自己的拍子，配置现成的样子）
  view.json             视图：相机、现在在哪一层
  app-state.json        AppState：手上的工具、模式
derived/              派生的缓存：丢了能重建。现在不写，位置留着（词典里有）。
thumbnail.jpg         封面。第 140 件做，位置留着（词典里有）。
carried/              跟着文件带走的自定义文件、mod 的文件（第 6.3 节；文件夹的名字是 AI 暂写的，等 user 定）
```

### 6.1 工作台的文件夹（user 2026-12-02 夜：「工作台不建议一个uber json，也许是一个专门的文件夹，然后不同模块有自己的版本拍子。也许我之前有设计」——有，见第三节）

- 一个模块一个文件，开头一个 `beat`（这个模块自己的版本拍子）。加一个模块 = 加一个文件，不动别的文件。
- 读：文件不在 = 这个模块照现在的默认；`beat` 比程序认识的新 = 这个模块的文件整个不读、说一句、别的模块照读；里面不认识的键丢掉、可以说一句（user 2026-12-01 对配置定的规矩，这里三个模块都照它）。没有转换。
- 写：存的时候 app 壳向工作台要三样，交给文件库各写一个文件。不经检查点，不进撤销，改了不算改过文档（user 2026-11-20 定的）。
- 文件库不解释里面的内容，只管放在哪、带不带。

### 6.2 `workpiece/` 外面不认识的东西（user 2026-12-02 夜：「对」）

不读、不弹对话框、存的时候不写回、说一句。包括：根上不认识的文件、`workbench/` 里不认识的模块文件、不认识的文件夹。`workpiece/` 里面照旧严格。

### 6.3 跟着文件带走的自定义文件（user 2026-12-02 夜：「然后可以专门加一个文件夹放需要带的自定义文件。或者mod的文件。这个你设计一下」）

和第 6.2 节正好相反：放进这个文件夹的，程序不认识也**一定带着走**。

1. **程序不解释、不执行**里面的任何字节。打开时只记下有哪些路径和各自多大；存的时候原样写回。mod 放了脚本进来，程序也不会因为打开文件去跑它。
2. **不是真相**。不进元婴、不进撤销。`workpiece/` 里的东西不许指着这个文件夹里的文件——这样「只要 `workpiece/` 在，作品就在」才不破。一个 mod 要让数据成为作品的一部分，走正经的 asset 类型。
3. **一个主人一个子文件夹**：`carried/<主人的名字>/…`。主人 = 一个 mod 的名字，或者人自己起的名字。两个主人的文件不混在一层。
4. **看得见**。文件的信息里列出带着哪些文件、各自多大、归哪个主人；人能删掉一个主人的整个子文件夹、能把它导出来、能加文件进去。没有界面看不见的东西跟着文件走。
5. **动了算改过文档**：加、删这里面的文件之后，「改过没存」亮，存了才落进家。
6. **路径的规矩**：只许相对路径，不许往上跳，名字里不许有系统不收的字符。不合规矩的那一个文件 = 打开时说一句、不带。
7. **大小**：这个文件夹让包变大多少，在信息里写出来；不设上限（家族的规矩：上限只警告，不硬拦）。
8. **现在只做「带着走」和「看得见」**。mod 怎么登记、怎么读写自己的子文件夹，等有 mod 的时候再设计；位置和规矩先定下。

## 七、打开

- 读包 → 进门检查 → 有「不开的」= 整份拒开，说每一条为什么；只有「丢掉就能开的」= 弹对话框列出来，人选了才开；`workpiece/` 外面没读的附带文件各说一句，不弹框。
- 老程序存的文件、契约号不对的文件 = 整份拒开，说明为什么，不转换（user 2026-12-02 晚：「扩展名保留，老文件不恋旧」）。
- 开机时上次的文件打不开 = 进一份新文档。
- 新建出来的文档里放一个方块（user 2026-12-02 夜：「放，以后会弹类似moonsinger的引导面板问你是哪种开局，比如硬表面建模就不放，自由建模就放甚至可以帮你开好对称」；引导面板记在愿望单第 13 件）。
- 一份文档里现在只有一个编辑器场景，打开就进那一个。（第一版问过「有好几个时进哪一个」，问早了，撤回：现在没有地方会建第二个，做多场景的时候再定。）

## 八、修改锁和库怎么接上来

- **修改锁无地的一半（第 134 件）**：`HomePorts` 上留了 `locked?()` 和 `onFileBorn?()`，`SaveOutcome` 里有 `locked`。锁着时本机的工作副本也不拍（锁着的文档没有改动可拍；只动了看法的不算）。
- **库（第 137 件）**：`Home` 加一种，`HomePorts` 加一组库的口，家的模块里每个动作多一个分支。库里的文档不用本机的工作副本这个库：同步库在本机的那一份就是它的影子（照画画）。文档的生命周期、交互内核、界面不改。

## 九、定了的和要 user 定的

**定了的**（user 2026-12-02 夜）：家照写歌的做法；契约号 18 → 19；`workpiece/` 外面不认识的不读、不弹框、不写回、说一句；工作台是一个文件夹、每个模块自己的版本拍子；新建放一个方块；扩展名沿用、老程序的文件整份拒开（同日晚）。

**要 user 定的**

1. **三个地方的分法**（第四节）：家、本机的工作副本、寄出去的副本。选了：自动保存一直有，写的是本机的工作副本；右下那一格（iPad、itch 里没有库）靠本机的工作副本接着上次做。不选（照第一版，只有家）：iPad 上没存就被系统收走的页面，改的东西就没了。
2. **本机的工作副本提不提前**。现在崩溃影子排在第 136 件（itch 和备用版之后），算附加层。照第四节，它是右下那一格里唯一接得上上次的东西。提的排法：紧跟无地的一半修改锁（第 134 件），在 itch 和备用版前面，itch 和备用版那一件连它一起验。家族规则书里「承重的三样、崩溃影子是附加层」不改：硬盘上有家的时候照旧不靠它。
3. **拿不到句柄时界面怎么说**。提的说法：按钮还是「存」一个，存完写「下载了一份（几点）」，不写「存好了」；之后又改了就写「下载之后又改过」。
4. **`workbench/` 里三个文件的分法**（配置、视图、AppState 各一个）行不行。
5. **跟着文件带走的那个文件夹叫什么**。`carried/` 是 AI 暂写的。
6. **那个文件夹的八条规矩**（第 6.3 节）有没有要改的。最要 user 看的两条：第 2 条（`workpiece/` 里不许指着它）、第 5 条（动了算改过文档）。
