# 文档的生命周期立成系统层的一家：提案（.h）

> created 2026-12-09 by Claude Fable 5.2 · as-of v0.22.0 / 2026-12-09 · 没改程序
> 账 = 上岸表第 168 件；先后 = `20261209-persistence-remaining.md` 第五节甲。讨论 = `talks/20261203-kernel-api-and-api.md` 第四、五、十一轮。
> 带引号的是 user 的原话；标【提案】的是 Claude Fable 5.2 照现成的样子推的，user 没看过。

## 一、user 定了的

- 12-04：文档的生命周期这一家立成系统层的一家、`doc.*` 进 API（「同意」）；文件库和文件协议留在基础设施层（「对」）；库经「家」进来、不单立系统、API 不替人答冲突（「对」）。
- 12-09：目录 `src/systems/document-lifecycle/`、前缀 `doc.`（「可以」）；API 登记册加「在文档外面、要等、不进撤销」这一类条目（「可以」）；脚本和 MCP 能不能叫 `doc.unlock`：「等设计权限系统的时候再蛋疼，现在先开放？」——现在开放，权限系统设计时回头看。
- 12-09：加密不用设计包的样子：「这个store本来就提供了，app是对加密无知的」。核过：加密的文件 = 同步库和加密库在 app 的字节外面包的一层容器（老程序里 app 只叫 `isEncrypted` / `verifyPassword` / `encrypt` 和问口令）；三维的包里面不用为加密放任何东西。

## 二、现状 .h（搬之前）

四个不碰 DOM 的纯模块住 app 壳：`src/app/document-lifecycle.ts`（`openDocumentLifecycle(deps): DocumentLifecycle`）、`home.ts`（`createHome`）、`edit-lock.ts`（`createEditLock`）、`crash-shadow.ts`（`createCrashShadow`）；把元婴和文件库接起来的 `document-file.ts`。往外 import 的 app 壳的东西只有两个类型：`local-file.ts` 的 `FileHandle` / `Picked`、`crash-store.ts` 的 `CrashStore` / `LuggageTag`。交互内核经「文档的口」叫 `lifecycle.act("doc.save")` 这一类，名字的表 = `DOCUMENT_ACTIONS`。要人点头的地方已经全是递进来的口（`LifecycleDeps.ask`、`HomePorts.ask`）。

## 三、提案 .h

### 1. API 登记册多一类条目【提案】

```ts
// src/systems/api/outside-document.ts（文件名、类型名是工作叫法）
/** 在文档外面的一条：管的是文档本身的生死。要等；不在一步里跑、不进撤销；一份文档的 APIRegistry 里叫不到它。 */
export interface ApiOutsideSpec {
  readonly name: string;                                   // "doc.save"；名字的规矩同命令
  readonly doc: string;                                    // 一句说明，英文
  readonly params: { readonly [key: string]: Param };      // 参数的样子，同命令（./shape.ts）
  run(args: Args): Promise<unknown>;                       // 交回的是普通数据（结果的种类写在说明里）
}
export interface ApiOutsideModule { readonly prefix: string; readonly version: Version; readonly entries: readonly ApiOutsideSpec[] }
/** 整页（或者一个无头骑士）一个。 */
export class OutsideDocumentRegistry {
  constructor(modules: readonly ApiOutsideModule[]);       // 名字重了、参数的样子写错 = 当场抛
  call(name: string, args?: unknown): Promise<unknown>;    // 参数对不上 = 抛，什么都没做
  entries(): readonly { name; module; doc; params }[];     // 命令清单、API 表、升号时的对照都读它
  modules(): readonly { prefix; version }[];
}
```

- 它不知道什么是文档的生命周期；`doc` 这个模块由 `src/systems/document-lifecycle/` 自己声明。
- 「同一时间只做一件文档的事」归文档的生命周期（现在就是），不归登记处。
- API 总的号 1.2.0 → 1.3.0，和 `doc` 模块第一次登记同一个提交；命令清单、`scripts/api-out-the-door.mts`、API 表的图同一个提交认这一类。

### 2. `doc` 模块（1.0.0）【提案】

| 名字 | 参数 | 交回 |
|---|---|---|
| `doc.new` | — | `"done"` / `"cancelled"`（改过没存、人没让离开） |
| `doc.open` | `source?`（不给 = 问人选；给 = 装它的那一方认得的一个来处） | 现在的 `OpenOutcome` |
| `doc.save` | — | 现在的 `SaveOutcome` |
| `doc.exportCopy` | — | 说的那一句，或者 `"cancelled"` |
| `doc.rename` | `name?`（不给 = 问人） | 现在的 `RenameOutcome` |
| `doc.lock` | — | `"locked"` / 存不成的原因 |
| `doc.unlock` | — | `"unlocked"`（脚本、MCP 也能叫；user 12-09） |
| `doc.state` | — | 现在的 `DocumentState` |

- 不进 API：崩溃影子的 `shadowTick` / `shadowFlush` / `leftovers` / `recover` / `forget`（附加层；钟和开机的提示归装它的那一方，留在 `DocumentLifecycle` 上）；带着的单子那张面板 `doc.carried`（界面；留成交互的动作，清理本身是元婴的命令）。
- 没轮到做（上一件没做完、一步开着）= 交回 `"busy"`，不排队。

### 3. 要人点头的【提案：口的形状不改】

`LifecycleDeps.ask`、`HomePorts.ask` 原样。网页那一方递对话框；MCP 的壳递「照这一次调用带的回答答」：调用可以带一个 `answers`（`{ discard?: boolean, overwriteStale?: boolean, droppable?: boolean }`），没带的一问 = 当不同意，什么都不变，结果照现在的种类交回（`cancelled` / `declined`）。API 自己不弹框、不替人答。`answers` 这一格等做 MCP 的壳（上岸表第 169 件）时加，这一期不加。

### 4. 搬家

| 现在 | 搬到 |
|---|---|
| `src/app/document-lifecycle.ts`、`home.ts`、`edit-lock.ts`、`crash-shadow.ts`、`document-file.ts` | `src/systems/document-lifecycle/`（`index.ts` 交出 `openDocumentLifecycle`、`DOC_MODULE`、口的类型） |
| `FileHandle`、`Picked`、`CrashStore`、`LuggageTag` 的类型 | 这一家自己声明（窄的样子），`src/app/local-file.ts`、`crash-store.ts` 照着实现 |
| 交互内核的「文档的口」叫 `lifecycle.act(id)` | 叫 `outside.call(id)`；`doc.carried` 照旧走交互的动作 |
| `src/app/document-page.ts`、`local-file.ts`、`crash-store.ts`、`zip-codec.ts` | 不动（app 壳：对话框、拖进来、挽留框、浏览器的文件接口、IndexedDB） |

- 守卫：这一家不 import `src/app/`、`src/user-space/`，不碰浏览器的全局；别的系统不 import 它（它在文档外面）。工作台的值照旧是过手的 `unknown`。
- 常驻测试 `test/document-lifecycle.test.ts` 改 import，条目不变；加一条：经 `outside.call` 新建、存、开，和直接叫一样。
- 同一个提交改大局图（系统层多一格、画在各家系统的外面）、流程图、三维仓 `CLAUDE.md` 第一节讲这几个文件住哪的几条。

## 四、什么时候做

等接库合回（接库正在往 `Home` 里加一种、往 `HomePorts` 里加一组库的口）。第三节第 1 条和第 4 条同一刀做：登记处没有 `doc` 这个模块就没有人用。

## 五、做出来之后回写（2026-12-09，Claude Fable 5.2）

做了，和上面不一样的几处：

- `doc` 模块是九条，不是八条：多 `doc.intoGallery`（存进图库；接库那一件加的动作）。只有界面才有的是两样：`doc.carried`、`doc.gallery`（图库页），留在文档的生命周期的 `act` 上。
- 交回的是文档的生命周期现成的口交回的，没有另编 `"done"` / `"cancelled"` / `"busy"`：`doc.new`、`doc.exportCopy`、`doc.rename` 交回 null（那三个口本来不交回东西）；没轮到做 = 文档的生命周期交回的 null。
- 带参数的两条（同一天稍后加的，`doc` 模块 1.1.0）：`doc.open` 的 `library` = 图库里的一份的身份（不给 = 问人选文件）；`doc.rename` 的 `name` = 新名字（不给 = 问人）。硬盘上的文件照路径打开没做：要等 Node.js 里的那一组文件的口（上岸表第 169 件）。
- 类型多一个 `ApiOutsideSurface`（一个模块对外的样子，不带做法）：命令清单的生成脚本读它，不用先有一个文档的生命周期。
- 崩溃影子的库的窄的样子里，一帧上写的几样叫 `CrashFrameMeta`（`ports.ts`）。

