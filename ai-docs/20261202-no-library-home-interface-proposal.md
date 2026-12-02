# 无地模式的接口：一份文档的家，和文档的生命周期（提案）

> created 2026-12-02 by Claude Fable 5.2。as-of：三维仓分支 `core`，653d7499 之后；程序没动。
> 上岸表第 129 件的产出。**提案，user 没拍。** user 看过之后才开第 131–134 件。
> 带引号的是 user 的原话；别的是 AI 写的。
> user 2026-12-02：「先文件模式做好无地再接库，其实这样做更干净。因为之前我们都是先接库再做无地模式，所以一直扯不干净。我们现在是先做无地模式再接库，那这里面我们这个无地模式的接口要想好。」
> user 2026-12-02 晚：「无地的设计好好考古一下前辈，weebpaint和moonsinger，不过注意weebpaint的无敌语料阶段还是纸上谈兵，和真正开始做差了蛮久。moonsinger和weebpaint的itchio版本才是实战」（「无敌」AI 读作「无地」）。

## 一、一句话

app 壳里立一个模块管「一份文档的家」：家是什么、存到哪、改名、离开，只有这一个模块知道；文档的生命周期和界面只叫它的几个动作。无地阶段的家两种：硬盘上的一个文件、还没有家。库以后是第三种，加在同一个模块里，叫它的人不改。

## 二、考古结果（截至 2026-12-02）

问的是：实战里（写歌的无地、itch、备用版；画画的 itch 版）一份文档的家和文档的生命周期实际长成什么样、踩过哪些坑、哪些纸上的设计没活下来。读了：会话记录里 user 的原话（按「无地」「itch」「备用版」「文件模式」筛）、两个仓的版本历史、现在的代码八个文件、两份落地报告的几节。画画的 `journal` 没读。

**时间线**

- 画画：无地的规格 2026-08-19，定稿讨论 08-25，家的模块 08-26，itch 版 08-28 上线。← 画画仓的版本历史
- 写歌：无地 2026-10-07（「把无地做完美」），家的模块 10-21，itch 和备用版 11-03 到 11-04，硬盘上单个文件的修改锁 11-10。← 写歌仓的版本历史
- 两个仓的部署方式的叶子文件和开关表都是 11-03 同一轮才有的。← 同上

**实战里站住的**

1. 家是三种互斥的状态：库里的一份、硬盘上的一个文件（拿得到句柄）、还没有家。拿不到句柄的设备上「下载」不是另一种家：文档仍然是还没有家，每次存 = 递出一次下载。← 写歌 `src/app/home.ts`
2. 换家只有一个出口。写歌在收成一个模块之前，三种家的分支散在十几处；出过的毛病：从库里的一首直接开硬盘上的文件，库那一头还举着上一首的身份，之后的自动保存会把新文件的字节写进上一首。← 写歌 `src/app/home.ts` 开头的说明、`ai-docs/20261021-home-interface.md` 第六节
3. 存 = 回家，一个动作。没有「另存为」；要另一份 = 导出一份副本，家不变，「改过没存」不清。← user 2026-10-07：「保存和另存为那两个按钮太搞笑了，我之前应该说过正确的心智模型」；写歌 v0.3.0
4. 不偷偷写用户硬盘上的文件：自动保存、关页都不写回；关页 = 浏览器的挽留框。← 画画 `src/doc-home.ts` 的保存路由；写歌照做
5. 写回之前对一下文件的修改时间，在外面被改过先问。← 两个仓都有
6. 保存框取消 = 到此为止，不改成弹下载。← 写歌 `src/app/home.ts`
7. 拿不到句柄的设备（iPad、Safari）、被套在别人页面里（itch）：存 = 下载，人点了才算存了；开 = 选文件。「被套着没有」只在部署方式的叶子文件里认。← 写歌 `src/app/doc-file.ts`；画画 11-03 报告
8. 新建之后一笔没动 = 没什么可存，照实说，不落空文件。← user 2026-09-04：「新文档不落笔就不保存」「没有store的时候也是一个legitimate的文本编辑器」
9. 上次的文件打不开、找不到 = 进一份新文档，不顺着开下一个。← user 2026-09-10
10. 无地 = 所有功能都不被「没有库」卡住。← user 2026-08-28：「无库的时候应该有设置，设置不应该被库锁。这个才是无地的精髓。无地=所有功能都不会被没有库卡住，库只有需要持久化才需要」
11. 代码不许随手拿一个默认存在的全局的库。← user 2026-08-28：「无库能不能架构层面上做护栏，我觉得现在问题是代码会随地大小便地引用一个take as granted的全局store。无地的思路就是把这里的依赖整理好」
12. itch 里不建库：写歌的 itch 夹具核「没有建同步库的浏览器存储」；歌库入口画灰加一句「去官网」。← 写歌 11-03 报告 A2.5
13. 修改锁挂在家上：锁着时存一个字节都不写；还没有家的不归锁管；自己存出来的新文件生来解着。← 写歌 `src/app/home.ts`
14. 存储那一层要收进一个知道部署方式的深模块，调的人只看健康状态。← user 2026-11-03：「崩溃恢复应该是一个深模块，然后用更后台的持久化深模块，持久化深模块应该知道是哪种部署情况」

**纸上有、实战里没留下或者变了样的**

- 画画的「只有持权的人能换家」的令牌：写歌没用，改成换家的函数是模块私有的。← 两份代码对照
- 画画的保存路由是一张纯函数的表，谁去做在别处；写歌把「去做」也收进家的模块。← 同上
- 无库时的替身库（null-store）：做出来当晚 user 就要求退役。← user 2026-08-28：「建议null store退役这个session才能算完」
- 「首笔安家」（空白的新文档等第一笔才落进库）是库才有的事，无地阶段没有。← 写歌 `src/app/home.ts` 的 `pendingFolder`
- 器官学、一画一家这些 08-25 的说法 user 2026-11-30 说过很多过时了，这一页没拿它们当依据。

**更正**：上一轮（上岸表第 129 件那一行、讨论日记）写过「写歌的账上记着『三种家的 if 链收成 Home 接口』没做」，是照写歌仓说明里过时的一句写的。实际 2026-10-21 就做了（`src/app/home.ts`）。

**仍未知**

- 真的 itch 页面里：键盘快捷键进不进框、改过没存关页弹不弹挽留框。画画 11-03 的报告列成了真机项，没有结果的记录。所以保存不能只靠快捷键，屏幕上要有保存钮。
- Safari 双击打开备用版：两个仓都没实测。
- 三维的文件比歌大得多，iPad 上每次存 = 下载一整份，人受不受得了，没有先例。

## 三、和前辈的对照

| | 画画 | 写歌 | 老三维 | 新三维（这份提案） |
|---|---|---|---|---|
| 家的模块 | 有（08-26）：状态和保存路由；去做在别处 | 有（10-21）：状态和动作全在一个模块 | 没有单独的模块，在一千二百行的文档生命周期文件里 | 照写歌：一个模块，纯的，node 能测 |
| 做的顺序 | 先库，后无地 | 无地（10-07）→ 库（10-08）→ 收成一个模块（10-21） | 库和无地同一轮接的（09-20） | 先无地，后库 |
| 浏览器的文件接口 | 单独一个文件 | 单独一个文件 | 混在文档生命周期里 | 单独一个文件 |
| 部署方式 | 叶子文件 + 开关表（11-03） | 同左 | 没有 | 同左，无地阶段就立 |
| 字节怎么交 | 同步拿一份 | 同步拿一份，写成了另叫一声 | 同步 | 钉一份 → 排字节 → 写 → 回话（三维已有的三步） |

## 四、提案 .h

### 4.1 家：`src/app/home.ts`（新；纯模块，不碰页面、不碰浏览器的存储、不 import 文件库和元婴）

```ts
/** 一份文档任一时刻恰好有一个家。无地阶段两种；接库（上岸表第 137 件）时加第三种。 */
export type Home =
  | { kind: "file"; handle: FileHandle; mtime: number | null }  // 硬盘上的一个文件：存 = 写回去
  | { kind: "none" };                                            // 还没有家：存 = 问存到哪；拿不到句柄 = 下载

export type SaveOutcome =
  | { k: "nothing" }                 // 新建之后一笔没动：没什么可存
  | { k: "written"; name: string }   // 写回了原文件，或者存成了一个新文件
  | { k: "offered"; name: string }   // 递出了下载；人点了才算存了
  | { k: "locked" }                  // 修改锁锁着：一个字节都没写（第 134 件）
  | { k: "declined" }                // 文件在外面被改过，人没让覆盖
  | { k: "cancelled" };              // 保存框取消了（不改成弹下载）
// 排字节、写文件出错 = 抛出去（抛之前把钉的那一份放掉）；叫的那一处报给人，「改过没存」留着。

export type RenameOutcome =
  | { k: "renamed"; name: string }
  | { k: "same" }
  | { k: "fileHome"; name: string }; // 硬盘上的文件改不了名：在文件管理器里改

export interface HomeKeeper {
  readonly home: Home;
  /** 给人看的文件名（带扩展名）。 */
  fileName(): string;
  /** 换一份文档：整个家换掉。换家只有这一个口。 */
  load(home: Home, name: string): void;
  /** 存 = 回家，一个动作。要在人的手势里叫（保存框要手势）。 */
  save(): Promise<SaveOutcome>;
  rename(raw: string): RenameOutcome;
  /** 离开这一份（新建、打开别的）：改过没存先问。true = 可以走。 */
  leave(what: string): Promise<boolean>;
}

/** 要写的一份，从钉住到回话（照 app 壳里接文件库和文档的模块的三步）。 */
export interface PinnedBytes {
  bytes(): Promise<Uint8Array>;  // 整份，排成 zip
  confirm(): void;               // 写成了：「改过没存」的基线挪到钉的那一刻
  discard(): void;               // 没写成：什么都不动
}

/** 叫的人递进来的口。家的模块自己不认识页面、文件库、元婴。 */
export interface HomePorts {
  file: {
    canPickSave(): boolean;
    pickSave(suggestedName: string): Promise<FileHandle | null>;
    writeTo(h: FileHandle, bytes: Uint8Array): Promise<void>;
    mtime(h: FileHandle): Promise<number | null>;
  };
  pin(): PinnedBytes;
  dirty(): boolean;
  /** 新建之后一笔没动。 */
  blank(): boolean;
  /** 第 134 件接：这一份此刻锁着吗。不给 = 不锁。 */
  locked?(): boolean;
  /** 第 134 件接：人自己存出来的新文件，生来解着。 */
  onFileBorn?(h: FileHandle): void;
  defaultName(): string;   // 没存过时的名字
  suffix: string;          // ".catsup"
  ask: {
    discard(what: string): Promise<boolean>;
    overwriteStale(fileName: string): Promise<boolean>;
  };
  offerDownload(bytes: Uint8Array, name: string, onSaved: () => void): void;
  onHome(prev: Home, next: Home): void;
  onName(): void;
}

export function createHome(init: { home: Home; name: string }, ports: HomePorts): HomeKeeper;
```

### 4.2 浏览器的文件接口：`src/app/local-file.ts`（新；只有浏览器的 API，不认识文档）

```ts
export interface FileHandle { name: string; getFile(): Promise<File>; createWritable(): Promise<Writable> }
export interface Picked { name: string; bytes: Uint8Array; handle: FileHandle | null; mtime: number | null }
export function accepts(name: string): boolean;            // 认不认这个文件名
export function canPickOpen(): boolean;                    // 被套在别人页面里 = false（问部署方式的叶子文件）
export function canPickSave(): boolean;
export function pickOpen(): Promise<Picked | null>;        // null = 取消
export function readHandle(h: FileHandle): Promise<Picked>;
export function pickSave(suggestedName: string): Promise<FileHandle | null>;
export function writeTo(h: FileHandle, bytes: Uint8Array): Promise<void>;
export function mtime(h: FileHandle): Promise<number | null>;
export function isStale(seen: number | null, now: number | null): boolean;
export function grabDrop(dt: DataTransfer): Grab | null;   // 拖进来
export function fromGrab(g: Grab): Promise<Picked>;
export function consumeLaunchFiles(cb: (h: FileHandle) => void): void;  // 装成 PWA 之后双击打开
```

### 4.3 部署方式：`src/deployment.ts`、`src/deployment-policy.ts`（新；同家族别的仓同名同形）

```ts
export type Deployment = "site" | "itch" | "local";   // 官网、itch、备用版
export function deployment(): Deployment;             // 只有这里看协议、页面上的标记
export function embedded(): boolean;                  // 被套在别人页面里

export interface DeploymentPolicy { readonly serviceWorker: boolean }   // 无地阶段只有这一个开关有消费者
export function policy(d: Deployment): DeploymentPolicy;
```

开关只在有了真的消费者时才加：接库（第 137 件）时加网盘、文件夹图库、图库、「去官网」那一句；加密（第 139 件）时加记住口令。

### 4.4 文档的生命周期：住在「一份开着的文档」的会话里（第 131 件立的那一处）

```ts
export interface DocumentLifecycle {
  /** 给界面的：交互内核把这一栏放进 display。 */
  readonly state: { name: string; home: "file" | "none"; dirty: boolean; locked: boolean };
  newDocument(): Promise<void>;                  // 先问能不能离开，再开一份新的
  open(): Promise<OpenOutcome>;                  // 选文件
  openPicked(p: Picked): Promise<OpenOutcome>;   // 拖进来的、双击来的
  save(): Promise<SaveOutcome>;
  exportCopy(): Promise<void>;                   // 导出一份副本：名字带时刻，家不变，不清「改过没存」
}
export type OpenOutcome =
  | { k: "opened"; name: string; dropped: readonly string[] }      // dropped = 人同意丢掉的
  | { k: "refused"; name: string; problems: readonly Problem[] }   // 契约号不对、老程序的文件、读不懂
  | { k: "cancelled" };
```

界面那一侧：交互内核和界面之间的抽象接口上多四个交互操作项（新建、打开、保存、导出一份副本），`display` 多一栏「文档」。照规矩，多一栏、多一项是做完披露，不用等批。

## 五、家 × 动作

| 动作 | 硬盘上的文件 | 还没有家，有保存框 | 还没有家，没有保存框（iPad、itch 的框里） |
|---|---|---|---|
| 存 | 对修改时间 → 写回原文件 | 开保存框 → 写 → 家变成硬盘上的文件 | 递出下载；人点了才算存了；家不变 |
| 再存 | 写回同一个文件 | 同上一格（已经有家了） | 每次都是一份新的下载 |
| 改名 | 改不了，说去文件管理器里改 | 改下次存的名字 | 同左 |
| 离开（新建、打开别的） | 改过没存先问 | 同左 | 同左 |
| 关页 | 浏览器的挽留框；不写文件 | 同左 | 同左 |
| 自动保存 | 没有（不偷偷写用户的文件） | 没有 | 没有 |
| 导出一份副本 | 下载，名字带时刻；「改过没存」不清 | 同左 | 同左 |

没存的东西万一页面崩了怎么办 = 崩溃影子（第 136 件），是附加层；这张表不靠它。

## 六、字节怎么来回

1. 人按保存。有保存框的话先开保存框（必须在手势里），拿到句柄。
2. `pin()`：app 壳里接文件库和文档的模块钉一份（整份）。钉和读之间没有等待，钉的就是那一刻。
3. `bytes()`：文件库把钉的那一份排成一批文件，再排成一个 zip。
4. 写进句柄，或者递出下载。
5. 写成了 `confirm()`，没写成 `discard()`。写的当中换了家，就不记到新的家头上。

**每存一次是整份**（改动量和存量一样大的那种情况）：整个包重新排成字节、压缩、写出去，花的时间和内存跟文件的总量走。无地阶段只在人按保存的时候发生，没有每隔一会儿自动来一次。

## 七、打开

- 读包 → app 壳里接文件库和文档的模块做进门检查 → 有「不开的」= 整份拒开，说每一条为什么；只有「丢掉就能开的」= 弹对话框列出来，人选了才开；都没有 = 直接开。
- 老程序存的文件、契约号不对的文件 = 整份拒开，说明为什么，不转换（user 2026-12-02 晚：「扩展名保留，老文件不恋旧」）。
- 打开成功 = 家是那个文件（拿得到句柄时）或者还没有家（拿不到句柄时，只是把内容读进来）。
- 开机时上次的文件打不开 = 进一份新文档。

## 八、工作台在包里放哪（第 133 件要用；要 user 定）

- 提的放法：包的根上一个 `workbench.json`，里面三段——配置里住文件的那一家（配置现成的 `exportFile()` 交出来的）、视图、AppState。在 `workpiece/` 外面：不是真相、不进撤销、不经检查点，所以改了天然不算改过文档。
- 现状：文件库读到 `manifest.json` 和 `workpiece/` 之外的路径，算「丢掉就能开的」，会弹对话框。所以加这个文件要动读的规矩。
- 提的规矩：`workpiece/` 里面照旧严格；`workpiece/` 外面的附带文件（工作台，以后的封面），认识的读，不认识的不读、不弹对话框、存的时候不写回、提示行说一句。理由：user 2026-12-02 说封面「不是会拒读文件的大的契约版本改动」；附带文件丢了不丢作品。
- 契约号：读的规矩变了，建议 18 → 19。现在没有人存过文件，升号没有代价。

## 九、修改锁和库怎么接上来

- **修改锁（第 134 件）**：`HomePorts` 上已经留了 `locked?()` 和 `onFileBorn?()` 两个口，`SaveOutcome` 里有 `locked`。锁着 = 存一个字节都不写；还没有家的不归锁管；人自己存出来的新文件生来解着。照写歌现在的做法。
- **库（第 137 件）**：`Home` 加一种 `{ kind: "library"; ... }`，`HomePorts` 加一组库的口，家的模块里每个动作多一个分支（类型检查会逐处报漏的）。文档的生命周期、交互内核、界面不改。库特有的事（首笔才落进库、登录、同步状态、冲突的面、自动保存的节律）都在那一个分支和那一组口后面。

## 十、要 user 定的

1. **家照写歌的做法**：一个模块拿着「家是哪一种」，动作里按种类分支；不是每种家各写一个对象。接库时改的是这一个模块，叫它的人不改。选了：三种家的差别集中在一处，类型检查帮着查漏。不选（每种家一个对象）：加一种家不用动别的家的代码，但是跨两种家的事（把手里这份放进库、换家时放下库的身份）要另找一个地方住。
2. **拿不到句柄时「下载」不算一种家**（照写歌）。选了：iPad 和 itch 的框里每次存都是一份新的下载，文档一直算还没有家。不选：要给「上一次下载」造一个身份，实战里没有人这么做。
3. **工作台放在包的根上一个 `workbench.json`**，在 `workpiece/` 外面（第八节）。
4. **`workpiece/` 外面不认识的附带文件 = 不读、不弹对话框、不写回、说一句**（第八节）。不选的话照现在：每个不认识的路径都弹一次对话框让人选丢不丢。
5. **契约号 18 → 19**（第八节）。
6. **无地阶段没有自动保存**（第五节）。没存的靠关页挽留，崩了靠崩溃影子（第 136 件）。
7. **新建出来的文档里放不放一个方块**（第 131 件要用）。现在开机内容是一个方块；Blender 新建也带一个方块。放 = 开机就有东西能试工具；不放 = 新文件是空的。
8. **打开的文件里有好几个编辑器场景时进哪一个**（第 131 件要用）。提的做法：进上次存的时候开着的那一个，记在 `workbench.json` 的 AppState 里；记的那一个不在了，或者文件里一个都没有，就进第一个或者新建一个。
