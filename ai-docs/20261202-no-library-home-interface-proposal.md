# 无地模式的接口：一份文档的家、崩溃影子，和文档的生命周期（提案）

> created 2026-12-02 by Claude Fable 5.2。as-of：三维仓本地 main，c4e916b8 之后；这一页没动程序。
> 上岸表第 129 件的产出。**第三版**（2026-12-02 深夜，讨论收了；第一、二版在 git 历史）。第九节列着哪些是 user 定的、哪些是照前辈做的。
> 带引号的是 user 的原话；别的是 AI 写的。
> user 2026-12-02：「先文件模式做好无地再接库，其实这样做更干净。因为之前我们都是先接库再做无地模式，所以一直扯不干净。我们现在是先做无地模式再接库，那这里面我们这个无地模式的接口要想好。」
> user 2026-12-02 晚：「无地的设计好好考古一下前辈，weebpaint和moonsinger，不过注意weebpaint的无敌语料阶段还是纸上谈兵，和真正开始做差了蛮久。moonsinger和weebpaint的itchio版本才是实战」（「无敌」AI 读作「无地」）。
> 第二版里 AI 自己起的三个词（「三个地方」「本机的工作副本」「寄出去的副本」）收回了，user 2026-12-02 深夜：「你又在用让人无法理解的指代了！」「我说的不是程序的灾难备份，就是崩溃影子」。这一版只说家、崩溃影子、下载。

## 一、一句话

app 壳里立一个模块管一份文档的家（照写歌的做法）；没存的东西靠崩溃影子兜着（照画画的做法）；拿不到句柄的设备上，存 = 下载（照写歌的做法）。

## 二、无地、无家、拿不到句柄：三个不同的概念

user 2026-12-02 夜：「无地和无家是一个概念吗，think very critically」「还是说这种情况家就是一个错误的抽象，可能得重新设计？」

| | 说的是谁 | 意思 |
|---|---|---|
| 无地 | 程序的这一次运行 | 没有库。无地 = 没有库也样样能用（user 2026-08-28：「无地=所有功能都不会被没有库卡住，库只有需要持久化才需要」） |
| 无家 | 一份文档的这一刻 | 这一份没有能写回去的地方 |
| 拿不到句柄 | 这台设备、这种部署方式 | 浏览器不给「写回硬盘上同一个文件」的能力：iPad、Safari（照两个前辈的代码）、被套在 itch 的页面里 |

- 没有库、拿得到句柄（桌面的 Chromium）：文档的家可以是硬盘上的文件。
- 没有库、又拿不到句柄（iPad、itch 的页面里）：每一份文档从头到尾都没有家。无地和无家只在这种设备上重合。接库之前，user 在 iPad 上就是这种情况。
- 家不是错的抽象，是不够：家只回答「按保存的时候字节写回哪里」。没有库又拿不到句柄的设备上，答案永远是没有地方；没存的东西在那里靠崩溃影子兜着，要带走靠下载。
- 第一版写的「无地阶段没有自动保存」不准确。准确的：程序不悄悄写家（硬盘上的文件是人的）；程序自己隔一会儿写的只有崩溃影子。

## 三、考古结果（截至 2026-12-02）

读了：会话记录里 user 的原话、画画和写歌两个仓的版本历史、现在的代码十来个文件、两份落地报告的几节、三维仓的词典和总账里包的结构那几处。画画的 `journal` 没读。

**时间线**

- 画画：无地的规格 2026-08-19，定稿讨论 08-25，家的模块和崩溃影子的库 08-26，itch 版 08-28 上线。
- 写歌：无地 2026-10-07，库 10-08，家收成一个模块 10-21，itch 和备用版 11-03 到 11-04，硬盘上单个文件的修改锁 11-10。
- 两个仓的部署方式的叶子文件和开关表都是 11-03 同一轮才有的。

**家：实战里站住的**（出处都是写歌 `src/app/home.ts`，另注的除外）

1. 家是三种互斥的状态：库里的一份、硬盘上的一个文件（拿得到句柄）、还没有家。拿不到句柄时的下载不是另一种家：文档仍然是还没有家，每次存 = 递出一次下载。
2. 换家只有一个出口。写歌收成一个模块之前，三种家的分支散在十几处；出过的毛病：从库里的一首直接开硬盘上的文件，库那一头还举着上一首的身份，之后的自动保存会把新文件的字节写进上一首。
3. 存 = 回家，一个动作。没有「另存为」；要另一份 = 导出一份副本，家不变，「改过没存」不清。← user 2026-10-07：「保存和另存为那两个按钮太搞笑了，我之前应该说过正确的心智模型」
4. 不偷偷写用户硬盘上的文件：自动保存、关页都不写回；关页 = 浏览器的挽留框。← 画画 `src/doc-home.ts`；写歌照做
5. 写回之前对一下文件的修改时间，在外面被改过先问。保存框取消 = 到此为止，不改成弹下载。
6. 「被套在别人页面里没有」只在部署方式的叶子文件里认。itch 里不建库。← 写歌 `src/app/doc-file.ts`、11-03 报告
7. 新建之后一笔没动 = 没什么可存。上次的文件打不开 = 进一份新文档。← user 2026-09-04、09-10
8. 修改锁挂在家上：锁着时存一个字节都不写；还没有家的不归锁管；自己存出来的新文件生来解着。

**拿不到句柄时的界面：写歌的做法**（`src/app/main.ts`）

- 保存钮只有一个。按下去出一张面板：「存成 .mxl」，一行「文件名 · 大小。下载或分享到『文件』里；以后从文件菜单『打开』」，钮 = 分享（设备能分享文件时才有）、下载、关。
- 点了下载说「已下载 文件名」，点了分享说「已分享」；点了才清「改过没存」。
- 保存钮上的话：家是硬盘上的文件 =「改过还没存回文件（点 = 存）」「存在本地文件里了」；还没有家 =「还没存（点 = 存）」「新的一首，还没存」。

**崩溃影子：两个前辈不一样**

- **画画有**（2026-08-26 起）。家在硬盘上的、还没有家的，两种都拍：30 秒空闲拍一次，和保存是同一份字节，只留最新的一帧；存成了、或者人明说丢掉，就删；没存就关了页面或者页面崩了，这一帧留着，下次开机顶上出一条不挡画布的横幅：恢复、丢弃、这次不管。恢复出来的算一份新的、改过没存的。库里的画不进这个库，同步库自己在本机的那一份就是影子。加密的只拍密文，锁着拍不了就跳过。← 画画 `src/crash-store.ts`、`src/crash-banner.ts`、`src/session-state.ts`
- **写歌没有**。无地的稿只有「改过没存」的标记和关页的挽留框。← 家族规则书 11-03 的检查表：「无图库时没有影子」
- 老三维有，照画画抄的（2026-09-20 user 批过这个库）。
- user 2026-10-07 记得的「关了之后可以复原」就是画画的这一条。
- 家族规则书：承重的是「改过没存」的标记、关页挽留、存 = 回家三样；崩溃影子是附加层。
- 另一个意思的灾难备份 = 备用版，是程序的（user 2026-11-03：「itch embed使用，可以下载做灾难备份」），不是这里说的。

**包里工作台的位置：user 定过**

- 三维词典里包的树：`workpiece/`（真相）、`workbench/`（工作台）、`derived/`（派生的缓存，丢了能重建），根上还有 `thumbnail.jpg`。← `ai-docs/20261119-two-kinds-of-data-definition.md`
- user 2026-11-18：「核心 口岸 派生区同意，文件契约里面也是分三个文件夹」。
- user 2026-11-20：「工作台（视角、工具、面板）归壳。存盘时壳递给装包的函数，写进 workbench/。不进工件，不能撤销，不标脏。 算了，先按这个做，不留地方，以后有需求再说」。
- 未核实：施工单 `ai-docs/20261117-episode2-base-workorder.md` 写的「文件里分三个文件夹 `workpiece/`、`workbench/`、`derived/`（user 11-17 定）」，这一句在会话记录里没找到原话。
- 现在的文件库（2026-11-22 重写的那一版）只认 `manifest.json` 和 `workpiece/`。

**纸上有、实战里没留下或者变了样的**：画画的「只有持权的人能换家」的令牌；画画的保存路由那张纯函数的表；无库时的替身库（user 2026-08-28 当晚要求退役）。

**更正**：第一版和当晚的账上写过「写歌没把三种家收成 Home 接口」，是照写歌仓说明里过时的一句写的；实际 2026-10-21 就做了。

**没实测的**（两个前辈都列成了真机项，没有结果的记录）：真的 itch 页面里键盘快捷键进不进框；Safari 双击打开备用版。

## 四、存、崩溃影子、下载各管什么

| 这一份的家 | 这台设备 | 按「存」 |
|---|---|---|
| 硬盘上的文件 | 拿得到句柄 | 对修改时间 → 写回原文件 |
| 还没有家 | 拿得到句柄 | 开保存框 → 写 → 家变成那个文件 |
| 还没有家 | 拿不到句柄 | 出下载的面板（分享、下载、关）；人点了才算存了；家还是没有 |

- 改名：硬盘上的文件改不了，说去文件管理器里改；还没有家 = 改下次存的名字。
- 离开这一份（新建、打开别的）：改过没存先问。
- 关页：浏览器的挽留框，不写家（前辈做了，照做）。
- 导出一份副本：名字带时刻，不清「改过没存」。
- 崩溃影子：隔一段空闲、而且上次拍过之后又改了，拍一帧；存成了、人明说丢掉，就删；开机发现留着的，不挡画面地问恢复、丢弃、这次不管。恢复出来的算一份新的、还没有家的、改过没存的文档。

## 五、提案 .h

### 5.1 家：`src/app/home.ts`（新；纯模块）—— user 2026-12-02 夜定了照写歌的做法：「可以」

```ts
/** 无地阶段两种；接库（上岸表第 137 件）时加第三种。 */
export type Home =
  | { kind: "file"; handle: FileHandle; mtime: number | null }  // 硬盘上的一个文件
  | { kind: "none" };                                            // 还没有家

export type SaveOutcome =
  | { k: "blank" }                   // 新建之后一笔没动：没什么可存
  | { k: "written"; name: string }   // 写回了原文件，或者存成了一个新文件
  | { k: "offered"; name: string }   // 没有家、拿不到句柄：出了下载的面板，人点了才算存了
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
export type RenameOutcome = { k: "renamed"; name: string } | { k: "same" } | { k: "fileHome"; name: string };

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
  suffix: string;                          // ".catsup"（user 2026-12-02 晚：「扩展名保留」）
  ask: { discard(what: string): Promise<boolean>; overwriteStale(fileName: string): Promise<boolean> };
  offerDownload(bytes: Uint8Array, name: string, onSaved: () => void): void;
  onSaved(): void;                         // 存成了：崩溃影子可以删了
  onHome(prev: Home, next: Home): void;
  onName(): void;
}
export function createHome(init: { home: Home; name: string }, ports: HomePorts): HomeKeeper;
```

### 5.2 崩溃影子：照画画的做法，库用老程序里现成的 `src/app/crash-store.ts`（第 130 件转正）

```ts
export interface CrashShadow {
  /** 拍一帧（和保存同一份字节）。只留最新的一帧。 */
  snapshot(bytes: Uint8Array, meta: { name: string; home: "file" | "none" }): Promise<void>;
  /** 存成了、人明说丢掉。 */
  drop(): Promise<void>;
  /** 开机时：上次留着没删的那一帧。 */
  leftover(): Promise<{ name: string; at: number; take(): Promise<Uint8Array> } | null>;
}
```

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
  readonly state: { name: string; home: "file" | "none"; dirty: boolean; locked: boolean };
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

界面那一侧：交互内核和界面之间的抽象接口上多四个交互操作项（新建、打开、保存、导出一份副本），`display` 多一栏「文档」。保存钮上的话照写歌：家是硬盘上的文件 =「改过还没存回文件」「存在本地文件里了」；还没有家 =「还没存」。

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
```

- **工作台的文件夹**（user 2026-12-02 夜：「工作台不建议一个uber json，也许是一个专门的文件夹，然后不同模块有自己的版本拍子」；分成配置、视图、AppState 三个文件，user 2026-12-02 深夜：「先这样分」）。一个模块一个文件，开头一个 `beat`。读：文件不在 = 这个模块照现在的默认；`beat` 比程序认识的新 = 这个模块的文件整个不读、说一句、别的模块照读；里面不认识的键丢掉、可以说一句；没有转换。写：存的时候 app 壳向工作台要三样，交给文件库各写一个文件；不经检查点，不进撤销，改了不算改过文档。文件库不解释里面的内容。
- **`workpiece/` 外面不认识的东西**（user 2026-12-02 夜：「对」）：不读、不弹对话框、存的时候不写回、说一句。`workpiece/` 里面照旧严格。
- **跟着文件带走的自定义文件、mod 的文件的文件夹：先不做**。user 2026-12-02 夜让 AI 设计，AI 第二版提了八条规矩；user 2026-12-02 深夜：「或者先不要，因为如果你说真相不指着，那就没有意义了。先不要这个设计吧。」以后要做时 user 提过名字的方向：「你看一下gltf之类的格式，extra或者payload或者就是，反正就是其它的意思」。

**做出来的样子（上岸表第 133 件，2026-12-03，Claude Fable 5.2 回写）**：

- 三个文件的样子：`config.json` = `{ beat, groups: { 配置组: { beat, values } } }`；`view.json`、`app-state.json` = `{ beat, keys: { 键: { 编辑器场景的 GUID: 值 } } }`。三个都是第 1 拍。主人 = `src/user-space/workbench/files.ts`。
- 接口上和第五节的 .h 不一样的：`OpenOutcome` 的 `opened` 里那一格叫 `unread`（没读的每一条：包里 `workpiece/` 外面的、工作台里的），不叫 `said`；`LifecycleDeps` 多 `workbench()`（存、导出时要三个文件），`show` 的第二个参数多 `workbench`（打开时读到的）、交回读工作台时没读的。
- 「说一句」= 提示行一句「有 N 处没读（前两条）」，每一条进控制台。
- `derived/`、`thumbnail.jpg` 两个位置这一版和别的不认识的东西一样算没读的、不写回（现在没有程序写这两样）。

## 七、打开

- 读包 → 进门检查 → 有「不开的」= 整份拒开，说每一条为什么；只有「丢掉就能开的」= 弹对话框列出来，人选了才开；`workpiece/` 外面没读的附带文件各说一句，不弹框。
- 老程序存的文件、契约号不对的文件 = 整份拒开，说明为什么，不转换（user 2026-12-02 晚：「扩展名保留，老文件不恋旧」）。〔2026-12-03 更正，Claude Fable 5.2：user 那句话里没有「契约号不对就整份拒开」，这一半是 11-22 统筹自己定的做法；user 12-03：「不应该是拒开范式」。见 `ai-docs/talks/20261203-file-format-contract-archaeology.md`。〕
- 开机时上次的文件打不开 = 进一份新文档。
- 新建出来的文档里放一个方块（user 2026-12-02 夜：「放，以后会弹类似moonsinger的引导面板问你是哪种开局，比如硬表面建模就不放，自由建模就放甚至可以帮你开好对称」；引导面板 = 愿望单第 13 件）。
- 一份文档里现在只有一个编辑器场景，打开就进那一个。

## 八、修改锁和库怎么接上来

- **修改锁无地的一半（第 134 件）**：`HomePorts` 上留了 `locked?()` 和 `onFileBorn?()`，`SaveOutcome` 里有 `locked`。
- **库（第 137 件）**：`Home` 加一种，`HomePorts` 加一组库的口，家的模块里每个动作多一个分支。库里的文档不进崩溃影子的库：同步库在本机的那一份就是影子（照画画）。文档的生命周期、交互内核、界面不改。

## 九、哪些是 user 定的，哪些是照前辈做的

**user 定的**（2026-12-02）：先无地、后接库；家照写歌的做法；契约号 18 → 19；`workpiece/` 外面不认识的不读、不弹框、不写回、说一句；工作台是一个文件夹、每个模块自己的版本拍子，先分配置、视图、AppState 三个文件；新建放一个方块；扩展名沿用、老程序的文件整份拒开；带着走的文件夹先不做；关页的挽留框「他们做了你就做」。

**照前辈做、user 没逐条看的**：拿不到句柄时的下载面板和保存钮上的话（照写歌，user：「看隔壁的项目」）；崩溃影子的做法（照画画）；家的模块、浏览器的文件接口、部署方式三份 .h 的具体形状。

**排的人定的、user 没点头的**：崩溃影子（上岸表第 135 件）排在 itch 和备用版（第 136 件）前面。原因：没有库又拿不到句柄的设备上，没存的东西只有崩溃影子兜着；itch 的页面里正是这种情况，itch 和备用版那一件连崩溃影子一起验。

**不归这一件的**：崩溃影子每拍一帧是整份，文件大了花多久——user 2026-12-02 深夜：「这个以后会做后台上传，不归你管」。

## 十、做出来之后和第五节不一样的地方（上岸表第 132 件，2026-12-02，Claude Fable 5.2 回写）

做出来的口以代码为准：`src/app/home.ts`、`src/app/local-file.ts`、`src/app/document-lifecycle.ts`、`src/deployment.ts`。和第五节的提案不一样的：

- **5.1 家**：`SaveOutcome` 里的 `offered` 换成 `downloaded`，`cancelled` 也包括「下载的面板关了」。`HomePorts.offerDownload(bytes, name, onSaved)` 换成 `ask.download(bytes, fileName): Promise<boolean>`：存要等人在面板上点完才回话。原因：钉的那一份在人点之前不能悬着没回话（悬着的时候再存一次会抛）。`HomePorts.defaultName` 拿掉了，名字由 `load(home, name)` 递进来；`file` 多一个 `isStale`。
- **5.2 崩溃影子**：做了（上岸表第 135 件，2026-12-02）。口以 `src/app/crash-shadow.ts` 为准，和提案的三个成员不一样：崩溃影子自己定什么时候拍（`follow` / `tick` / `flush` / `saved`），字节由它向开着的那一份要，不是别人递给它；开机那一头是 `leftovers` / `take` / `putBack` / `discard`（上次留下来的可能不止一帧；取走了没恢复成要放回去）。文档的生命周期多 `shadowTick`、`shadowFlush`、`leftovers`、`recover`、`forget`；`LifecycleDocument` 多 `subscribeChanges`（文档写过没有的账）。
- **5.4 部署方式**：只立了 `src/deployment.ts`（`deployment()`、`embedded()`）；开关表 `deployment-policy.ts` 没立，等有消费者（第 136 件搁置）。
- **5.5 文档的生命周期**：`state` 是一个函数，多两格 `blank`（新建之后一笔没动）和 `note`（刚才那件事说的一句），没有 `locked`（第 134 件加）；多 `cursor()`、`act(id)`、`start()`、`rename()`。`OpenOutcome.opened` 没有 `said`（`workpiece/` 外面的附带文件「说一句」跟着契约 19 在第 133 件做）。文档的生命周期不 import document：只认一个窄的样子（文件那一侧的三样 + 一步开着没有），怎么建文档由总接线递。选文件的那一段不占着「同一时间只做一件」。
- **界面那一侧**：交互操作项是五个（多一个改名）；`display` 多的一栏叫 `document`（名字、blank / dirty / saved、保存钮、☰ 里的几项）。交互内核经「文档的口」（`InteractionKernelDeps.document`）和文档的生命周期说话。

