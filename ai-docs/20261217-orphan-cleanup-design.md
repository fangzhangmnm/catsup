# 资源页的孤儿和清理：设计（一个会话做完，不开 mini 工单）

> created 2026-12-17 by Claude Fable 5.2（家族根开的设计会话；施工 = Opus）。as-of v0.23.285 / 2026-12-17。
> 账：UX 表第 53 件（资源和孤儿）、上岸表第 172 件（asset 这一家系统）。这一页是给施工会话接手用的。

## 一、user 定了的（2026-12-17）

- 「我觉得关键是画和贴图吧，就是现在这些东西，我想清，但是清不了。」
- 一键清理 = 列出全部名字、点一次确认：「列出全部名字之后，你是直接点确认，这个倒也可以。」
- 「对，先只管组件定义和图」。
- 要求：「深模块窄接口 单一职责 无知 中心化 唯一真相 简单问题不要过度复杂化」。
- AI 报了三样要批的，user：「都同意」：
  1. 新立一家系统，目录 `src/systems/assets/`，命令前缀 `asset`（12-04 说过「asset 也可以有自己的系统，比如一些孤儿管理」）。
  2. 新命令 `asset.delete_orphans`，API 总的号升一个 minor。
  3. 三条政策（第三节）。
- 以前定的、照旧：11-24「removeorphans不应该是原子命令」（元婴里不立；这一条是系统层的、收明写的名单，不自己找自己删）；家规「生死按引用」「不许哪个动词顺手删掉别的条目」；自动只许拦、不替人管。
- 不在这一件里：自动清（user 自己在设计）；材质那一组（新程序还没有材质）；素材架；强删还有人用的（愿望单）；定义还摆着、但某张画没有面在用（归绘制）。

## 二、三层各一样

| 层 | 是谁 | 知道什么 |
|---|---|---|
| 真相（元婴，不动） | `src/document-model/dependency/` 的 `orphans(reader, roots)`、`eachRefIn`；命令 `document.asset.delete` | 什么算引用；从根走不走得到；删一样东西 |
| 系统层（新） | asset 系统 `src/systems/assets/` | 政策：管哪几种、谁算根、什么时候不给清；清之前核对 |
| 用户态 | `src/user-space/interaction/lists/resources.ts`（照层次控件写一页） | 怎么排成行、确认框上写什么、做完说什么 |

不立垃圾回收系统；没有后台、没有自动；不新立派生数据（页开着、文档落定一步之后现数一次，手势里不数）。

## 三、asset 系统

文件：`index.ts`（`ASSET_API`，前缀 `asset`，1.0.0，`layer: "system"`）、`orphans.ts`（读法）、`commands.ts`（一条命令）。不 import 用户态、别的系统；不碰浏览器的全局。

**政策（只写在 `orphans.ts`）**

1. 管的类型 = `definitions`、`images`（一个常量）。
2. 根 = 文件里每一样不是这两种类型的东西（编辑器场景、材质、音频、文本、图层、口岸的两种、不认识的类型）。孤儿 = 从根顺着引用走不到的、这两种类型的东西（叫元婴的 `orphans()`，不另写走法）。
3. 文件里有整样拒读的东西（`isNotReadAsset`）、或者哪样东西上有拒读的 property（`notReadOf(...).properties`）= 不给清，交回原因的代号。它们里面可能有程序看不见的引用。

**读法**（不是命令，用户态和命令共用）

```ts
type Cleanable = { readonly blocked: null; readonly assets: readonly Guid[] } | { readonly blocked: "unreadableData"; readonly assets: readonly [] };
function cleanableOrphans(reader: AssetReader): Cleanable;
/** 这一样加上它沿归属的引用（own）一层一层走到的、在的东西：删一个定义时它自己的画跟着。 */
function withOwned(reader: AssetReader, asset: Guid): readonly Guid[];
```

**命令** `asset.delete_orphans { assets: Guid[] }`（非空、不许重）

- 先算 `cleanableOrphans`：blocked = 不做，说 `unreadableData`；名单里有一样此刻不在那一份里 = 整条不做，说 `notOrphan`（带 guid）。
- 查过了 = `ctx.call("document.asset.delete", { assets })`，交回删了几样。
- 所以确认框列的和删的是同一批；脚本、MCP 叫它和界面叫它一样。只删名单里的一部分是许可的（剩下的照旧是孤儿）。

**登记**：`src/app/boot.ts` 的 `API_MODULES`、`scripts/gen-commands.mts` 的 `PRODUCT_API_MODULES` 各一行；`API_VERSION` 2.2.0 → 2.3.0；`command-say.ts` 加两个代号给人看的话；公共随机乱走登记这条命令；守卫（`test/api-registry.test.ts` 里「不碰浏览器、不 import 用户态」的名单）加这一家。

## 四、资源页

`resources.ts` 改成一个 `HierarchyControlPage`（公共层不改；`everyRow()` 答 null：不闪新行，层次控件工单第 107 行记着的那一处）。

- 最上面一层 = 组：「组件定义 · N」「图 · N」「材质 · 还没做」（占位照旧）、「读不了的数据 · N」（现在的行为原样留着）。
- 组下面一行一样东西：名字和图标用 `asset-name.ts` 那一份（没起名照现在的规矩显示 GUID 前四位）；图的名字 = 归属它的那个定义的名字加它在 `image_mapping` 里的语义名，没有归属 = GUID 前四位。行上的短字（`tag`）三种：「N 处在用」（依赖图的 `userCount`）、「没人用」（在 `cleanableOrphans` 里、`userCount` = 0）、「只被没人用的用着」（在那一份里、`userCount` > 0）。孤儿的行画淡。
- 展开一行 = 谁在用它（依赖图的 `usedBy`），只一层，那几行不再展开。
- 没有拖、没有开关、没有上移下移；点一行不做事。定义的行能改名（现成的改名那一步）。
- 孤儿的行的「…」：「删除…」。要删的 = `withOwned(这一样)` 里是孤儿的那几样。
- 页头的命令钮「清理没人用的…（N）」：N = 0 = 灰着「没有没人用的」；blocked = 灰着、写原因（「文件里有这个程序读不了的数据，可能有看不见的引用」）。「全部打包进文件」那颗占位照旧。
- 两处都走同一个确认：弹窗模块的 `ask`——标题「清理没人用的」，正文列出要删的每一样的名字（全部列，不省略），钮「清理 N 样」。确定 = 一步 `asset.delete_orphans`，这一步叫「清理没人用的」；做完提示行说「清掉了 N 样」。`ask` 的正文放不下很长的名单 = 在弹窗模块里加（披露），不另做一扇面板。
- 依赖从交互内核递：`reader`、依赖图、`ask`、`step`、`say`、`refuse`，加现在的 `carried`、`toggle`。

## 五、施工时要核的

1. 删一张解开着的画（`images` 的内容）再撤销：画原样回来；图层页、显示不抛。
2. 物件设置窗口的指针、图层页的 paint target 指着被删的东西时照「不在了」的现成读法走，不抛。
3. 12-17 记的两份文件的样子（一个没人摆的空 mesh 定义带着一张画、一个没人摆的空物体定义）= 照这个结构在测试里造一份：一次清理三样都没了，撤销三样都回来。
4. 一样不认识类型的东西指着一个定义 = 这个定义不是孤儿。

## 六、测试和收工

- node 里的测试（开发用，不进常驻的三样；公共乱走那一条常驻）：第五节四条，加「名单里有一样不是孤儿 = 文档一个字节不变」「有拒读的东西 = 不做」。
- 提交之前类型检查 + `npm test` 一次；界面拍一张看一眼。
- 开 worktree 做、合回 main、升补丁号、推开发版（推远端 github）；合完后台跑一次完整的随机乱走。
- 文档同一个提交：`CLAUDE.md` 加一条（asset 系统的主人和「往里加一样」的写法）、大局图脚本加这一家系统、API 表和命令清单重新生成、`api/` 重打、UX 表第 53 件和上岸表第 172 件写做了什么和没做的（材质组、自动清、展开多层）。

## 七、做出来的样子（2026-12-17，Claude Opus 5.5）

照上面做的，几处不一样：

- `withOwned` 没写：依赖图现成的 `ownClosure` 就是它。
- 读不了的数据那一组跟着公共层走：行尾那一颗钮换成了「…」里的「清掉」「放回去」，是什么写在它下面一行（默认展开着）。清掉照旧不问。
- 确认框用现成的弹窗，正文放得下名单（长了在里面滚）；提示行只说第一句。
- 名单里没人用的排在每一组前面。展开着哪些只在这扇窗里记着，不进文件。
- 第五节四条都有测试（`test/orphan-cleanup.test.ts`）；公共随机乱走加了一段（`document-walk.test.ts`）：清过之后在用的每一样都没变。第 2 条只测了整个交互装着时清、撤销不抛，没有单独造「面板正指着被删的东西」（指针指的都是从场景走得到的，清不掉）。
- 截图脚本 = `node scripts/probe-resources-shot.mjs <输出文件夹>`。
- 没做的都收在 UX 表第 146 件，强删在愿望单第 58 件。Claude Code · 2026-12-22
