# 大刀施工记录（第十九刀起）

> created 2026-11-24 by Claude Opus 5.5（Catsup小弟）。as-of 2026-11-24 第十九刀。
> 施工单（定义）在 `ai-docs/20261121-big-knife-workorder.md`，那一页归统筹；施工记录从第十九刀起只写在这一页，一刀一节，往后追加。第十八刀和以前的施工记录还在施工单那一页的末尾。
> 原因（统筹 11-24）：施工单那一页两个会话都在改，统筹按路径提交时把小弟没提交的草稿带进去过（第十八刀）。

### 第十九刀：部件里那一格 `of` 改叫 `asset`（11:57 开工，12:06 提交，12:08 写完这一节；没到 50 分钟那个点；Claude Opus 5.5，Catsup小弟）

| 段 | 提交 | 时间 | 全套 |
|---|---|---|---|
| 源码 + 契约号 + 测试样本 + 新测试 + 清单（一个提交） | 8bf4ac42 | 12:06 | 3928 过、0 红、10 待办 |
| 这一节 | 72962e08 | 12:08 | 只改文档；全套沿用上一行那一遍 |

**做了什么**（照定义五条，user 1.568「of改成asset可以」）

1. **存的字段**：部件的一项 `{ guid, asset: { ref }, override? }`。读的地方只有 `lib/expansion/parts-read.ts readableItem`：认 `asset`，不认 `of`。
2. **命令**：`part.add` 的 `part` = `record { guid, asset, override? }`；`part.setAsset` 的参数 `{ owner, parts, asset }`。`part.setAsset`、`part.makeUnique` 写的路 `sub: ["asset"]`。清单 `api/commands.md` 重新生成，只变了这三行。
3. **代码里意思相同的 `of`**：
   - 类型字段：`PartItem.asset`、`PlaceEdge.asset`（`lib/expansion/part-graph.ts`）、`ExpandedObject.asset`、`walkAll` 交回的 `asset`。
   - 参数名：`placedBy(asset)`、`placeCount(owner, asset)`、`effectiveProperty(…, asset, name)`、`walk` 的 `into: (asset) => …`。
   - 路里的那一步：`lib/expansion/parts-read.ts` 认「哪些主人变了」时的 `P[2] === "asset"`；`src/workpiece-view/scene-source.ts` 的 `key === "asset"`、`it.asset.ref`。
   - 注释、局部变量名跟着改。
   - 没动：登记册里样子的字段 `of`（`list` / `map` / `tuple`）、英文介词 of、`override`（统筹定的）。
4. **契约号**：`lib/catsup-file/types.ts` 的 `CONTRACT` 7 → 8。没写任何转换：`contract: 7` 的文件照现有的规矩拒开，报「contract 7 is older than 8」。
5. **样本**：测试里写着部件的样本、命令调用全部照新写法重编，断言没改。

**测试**

- 新文件 `test/part-asset-word.test.ts`（7 条，登记进 `test/run.mjs`）。
- **认不出旧字**，比的是旧字 `of` 那一项和「`asset` 里多一个键」那一项（第十刀起就有的一种认不出）：
  - 读清单：两样都是 `unreadable`。
  - 走法：整张清单都不往下走，连同前面那一项新写法。
  - 部件图：那个主人什么都不摆。
  - 命令：改那一项本身 = 抛「can't be read」、什么都没写；改旁边那一项照成（命令只查要改的那一项，第十刀定的，两种认不出一样）；旧字那一项原样留着，没被改写、没被丢。
  - 同时写着 `asset` 和 `of` 的一项：照 `asset` 读，`of` 只是一个别的键，不摆它指的东西。
  - 命令参数里写 `of`：登记册拒（多出来的键 / 少了 `asset`），什么都没写。
  - 每条都带新写法的对照。
- **守卫**：`lib/expansion`、`lib/dependency`、`lib/command-registry`、`src/workpiece-view` 的源码里（注释也算）没有 `.of.ref`、`of: { ref`、`sub: ["of"`、`…, "of"]`。对照五条：读、注释、写的路、路的最后一步各一条会红；样子的 `of`、`Uint8Array.of`、英文、新写法不算。
- **弄坏过**：
  - `readableItem` 改成 `asset` 没有就拿 `of` → 新测试红 6 条。
  - 往 `lib/dependency/commands.ts` 末尾加一行注释 `// [{ guid, of: { ref } }]` → 守卫红。
  - 两处都已还原。

**和定义不一样的地方**

- **一个提交，没分两段**。定义说分不分我定。源码改了、测试样本没改的那一刻全套是红的；照前几刀「每段全套绿」的线，合成一个提交。
- **动了 `lib/catsup-file` 一行**：常驻的规矩里 `lib/catsup-file` 不动，这一刀的定义点名要改那里的 `CONTRACT`。只改了这一行。
  - 第一遍全套红过一次：我在那行注释里写了「部件」，文件库的户口守卫（`workpiece-view-imports-guard`「lib/catsup-file 里不出现 parts … 部件 …」）不许上层的词进文件库。
  - 注释改成「上层存的一个键改了名」，第二遍全套绿。
- **上一代 `lib/workpiece` 没动**：它有自己的 `CONTRACT = 7`（`lib/workpiece/workpiece.ts:26`），`lib/workpiece/parts.ts` 里有自己的部件 `of`（14 处）。用它的测试（`workpiece*.test.ts`、`commands-*.ts`）照旧写 `contract: 7` 和 `of`。现在两条线的契约号不一样：上一代 7、新的线 8。
- **`origins` 那份 JSON 里的 `"of"` 没改**：只出现在测试样本 `test/catsup-file-kit.ts` 的 `workpiece/origins/…/origin.json`（`"of": { "ref": … }`）。文件库只认这个文件名、不读内容，新的线上没有代码读它。它不是部件，不在定义里。要不要跟着改，交统筹。
- **命令和走法对认不出的一项待遇不一样，照原样测了**：
  - 走法、部件图：一项认不出 = 整张清单认不出。
  - 命令：只查要改的那一项。
  - 这是第十刀以来的规矩，不是这一刀新出的。旧字那一项和别的认不出的项在两处都一样。
- 测试里的小名字跟着改：`asset-scene-source` 的 `ofOf` → `assetOf`，`dep-part-graph` 的 `OF` → `ASSET_AT`，局部参数 `of` → `asset`。
- 改过的五个源码文件头上加了 edited 那一行；改过的测试文件头上没加（同第十八刀）。

**删掉 / 改了的测试**

- `test/catsup-file-door.test.ts`，manifest 那一组：
  - 「contract 比 7 新」（写 8）→「contract 比 8 新」（写 9）。
  - 「contract 比 7 老」（写 6）→「contract 比 8 老（第十九刀之前的 7）」（写 7）。
  - 「没有 contract 这个数」（写字符串 "7"）→ 写 "8"。
  - 「缺 written_by」「conventions 不是对象」「manifest 多一个键」里的 `contract` 7 → 8，让被测的只有那一处。
  - 期望的话照新号改，断言的意思没改。
- `test/catsup-file-save.test.ts`：存出来的 manifest 期望 `"contract":8`。
- `test/catsup-file-kit.ts`：样本的 `MANIFEST` 写 8。
- `test/part-commands.test.ts`：坏参数那一格「`part` 里 `of` 写成 `{ ref }`」的期望从「part.of」改成「part.asset」（登记册报的是 record 那个键的名字）。
- 别的（`asset-scene-source`、`command-replay`、`dep-part-graph`、`dep-refs-live`、`dependency`、`derived-list`、`expansion`、`part-changes-batch`、`part-commands`、`place-index`、夹具 `ref-walk-kit`）：样本、调用、读出来的字段换名，断言没改。
- 新加的：`test/part-asset-word.test.ts` 7 条。

**以后要收拾的（这一刀没做，只记）**

- `origins` 样本里的 `"of"`：见上。
- 上一代 `lib/workpiece` 还是 `of` + `contract 7`：照规矩不动，那条线退役时一起走。
- 代码里的函数名还带着 repoint（`repoint`、`rewriteRefs`、`AssetWriter.repoint`）：第十八刀记过，这一刀照旧没改。
- 改过的测试文件头上没加 edited 那一行。
