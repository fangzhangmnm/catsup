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

### 第二十刀：命令分两级（12:44 开工；Claude Opus 5.5，Catsup小弟）

#### 第 1 段：清点十条上层命令里的检查（只写文档，不加规矩）

读的是 `lib/expansion/part-commands.ts`（部件七条 + `asset.shallowCopy`、`part.makeUnique`）和 `lib/dependency/commands.ts`（`asset.remapUsers`）里每条 `run` 的检查；参数的样子归登记册，不在这张表里。两类的分法照施工单：

- **报错用的**：不查也写不坏数据——要么底层自己就会抛（写的面、JSON 容器），要么写出来的样子是允许的（认不出、指着不在的东西，第十刀、第十二刀起各处照这样待）。
- **不变量**：不查的话用底层命令照样写得出来，而且那样是坏的。

**几条共用的小检查**（部件那几条都走它们）：

| 检查 | 类 | 不查会怎样 |
|---|---|---|
| owner 在 | 报错用的 | 写的面 `put` / `insert` / `delete` 自己抛「no asset」 |
| owner 的 `parts` 没有或者是一张清单 | 报错用的 | 不是清单时容器往里插、按身份找都抛；用底层命令把 `parts` 写成不是清单 = 认不出，各处照认不出待（允许的状态） |
| 点到的那一项认得出（`readableItem`） | 报错用的 | 命令不碰认不出的项，只为了说清楚；底层命令往认不出的项里写，结果照旧认不出或者变得认得出，都是允许的 |
| 点到的那一项在（`needPart`，取不到再走 `whyNot` 说清为什么） | 报错用的 | 容器按身份找不到 = 抛「no item with guid = …」；清单里有重号、有没有 guid 的项 = 容器按身份读不了、抛 |

**每条命令自己的检查**：

| 命令 | 检查 | 类 | 谁拦 / 不查会怎样 |
|---|---|---|---|
| `part.add` | 新的 guid 不在 owner 的 parts 里 | **不变量**（同一张 parts 里 guid 不重） | 有人拦：容器按身份插时身份已被占 = 拒；规矩 `part-guid-unique`（整张换、改某一项的 guid 时查） |
| | `before` 在 | 报错用的 | 容器插在一个不在的项前面 = 抛 |
| | 摆的 asset 在不在 | 不查 | 指着不在的东西是允许的（找不到） |
| `part.remove` | 每一项都在、认得出 | 报错用的 | 容器按身份删不在的 = 抛 |
| `part.setOwner` | `to` 不是原来的主人 | 报错用的 | 不查 = 删掉再插到最后，等于挪到最后，数据不坏；查是为了指人去 `part.reorder` |
| | `to` 在 | 报错用的 | 写的面抛 |
| | 这一项不在 `to` 的 parts 里 | **不变量**（guid 不重） | 有人拦：同 `part.add` |
| `part.reorder` | `before` 不是它自己 | 报错用的 | 先删后插：插在一个刚删掉的项前面 = 容器抛 |
| | `before` 在 | 报错用的 | 同上 |
| `part.setAsset` | 每一项都在、认得出 | 报错用的 | 容器抛 |
| | 新摆的 asset 在不在 | 不查 | 允许指着不在的；摆出圈归规矩 `no-place-loop` |
| `part.setProperty` | `values` 和 `parts` 一样长 | 报错用的 | 容器的放要求身份和值一样长，自己抛 |
| | 这一项有没有 `override`（决定写进 `override.<name>` 还是整个放一个 `override`） | 不是检查，是走哪条路 | 底层命令往没有 `override` 的项里写 `override.<name>` = 容器抛「key is not there」 |
| `part.revertProperty` | 本来没有这一格的跳过 | 不是检查，是不写 | 底层 `delete` 一个不在的键 = 容器抛 |
| `asset.shallowCopy` | 旧的在 | 报错用的 | 写的面 `copy` 抛 |
| | 新的不在 | 报错用的 | 写的面 `copy` 抛「already there」（一份文件里两样东西同一个 guid 写不出来：大字典的名字） |
| | 旧的点了两次 / 新的用了两次 | 报错用的 | 第二次 `copy` 抛；不查只是说得晚 |
| `part.makeUnique` | 每一项都在、认得出 | 报错用的 | 容器抛 |
| | 这几项摆的是同一样东西 | 报错用的 | 这条命令自己的意思（抄哪一样）；底层写不出「摆两样东西」之外的坏样子 |
| | 摆的那一样在；新的 guid 不在 | 报错用的 | 写的面 `copy` 抛 |
| `asset.remapUsers` | 旧的和新的不是同一个 | 报错用的 | 改指成自己 = 什么都没变 |
| | 新的在 | 报错用的 | 指着不在的东西是允许的（`asset.remove` 不连删，删完用它的就指着不在的）；这条命令要求新的在，是意思上的，不是数据上的 |
| | `within` 每样都在 | 报错用的 | `repoint` 自己抛 |

**不变量一共三条，都有人拦**：

1. 同一张 parts 里部件的 guid 不重：命令里有两处（`part.add`、`part.setOwner`）。容器（按身份插）+ 规矩 `part-guid-unique`（整张换、改某一项的 guid）。
2. 一样东西不许直接或者绕圈摆自己：**命令里没有检查**，只靠规矩 `no-place-loop`。
3. 头三个保留的键（`_type`、`_etag`、`_timestamp`）不许写：命令里没有检查（部件命令写的都在 `parts` 下面），写的面拦。

**没有人拦的不变量：没有找到。**

顺手看到的、不算不变量的，交统筹看要不要管（这一刀不动）：

- **guid 是空字符串的部件**：`readableItem` 只要 guid 是字符串，空的也认得出；可是所有命令的部件身份是「非空字符串」，底层命令的身份也是（string 的样子非空）。用底层命令整张换 `parts` 能写出这样一项，之后它显示正常、却没有一条命令点得到它（只能再整张换）。不坏数据，是点不到。
- **底层命令能把 parts 写成认不出**（不是清单、某一项缺 `asset` 或者 `asset` 里多键）：允许的状态，各处照认不出待；测试第 4 条测「不崩」。

（第 1 段 = f52a1cbc。统筹看过清点，回话：空字符串身份那一处这一刀就改——`readableItem` 的身份要求和命令点一个部件的要求对齐，非空字符串；空字符串、数都算认不出，和别的认不出的项同一个待遇；做进第 3 段。）

#### 第 2 段：登记册的级和两种样子（12217c50）

- `CommandSpec.tier: "low" | "high"` 必有，`define` 不给或者给别的 = 抛；`CommandInfo` 带着它。`asset.remove` 是 `"low"`，其余十条 `"high"`。
- 样子加第十种 `union`（几种里合上一种就算对；合不上时一句话列出每种为什么不对），`list` 加可省的 `allowEmpty`。
- **自己定的一处**：`union.of` 至少两种（一种的 union 就是那一种本身，写成 union 只会让报错多绕一层）。施工单没写，记在这里，统筹不同意就拿掉。
- 测试：级的对、错、漏；union / allowEmpty 的对的、错的、写错的样子（`test/command-registry.test.ts`）。全套 3932 过 0 红。

#### 第 3 段：底层命令 + `part.setProperty` 收 value + 身份非空（aacde144）

- **新库 `lib/asset-commands/index.ts`**，一个出口 `registerAssetCommands(reg)`。五条都是 `"low"`：`asset.add`（写的面 `add`）、`asset.setValues`（`put`）、`asset.insertItems`（`insert`）、`asset.removeValues`（`delete`）、`asset.remove`（`remove`，从 `lib/dependency` 搬来，`lib/dependency` 只剩上层的 `asset.remapUsers`）。参数原样往下交；只多两件写的面上没有的：`setValues` 的 `values` / `value` 正好给一个；`asset.remove` 先查每样都在（搬过来时原样带着，一样不在 = 什么都没删）。
- 路 = 可以空的清单，每一步 `string | { by: string, is: string | number }`；身份 = `string | number`。
- `part.setProperty`：`values`（一样长）或者 `value`（一个值给全部），正好给一个；`values` 的长短照旧查。
- `readableItem`：身份是空字符串 = 认不出（数本来就认不出）。
- 接线：用到 `asset.remove` 的地方都加 `registerAssetCommands`（`test/ref-walk-kit.ts`、`test/dependency.test.ts` 两处、`test/command-registry.test.ts`、`test/command-replay.test.ts`、`scripts/gen-commands.mts`）。
- **新测试 `test/asset-commands.test.ts`（13 条）**：
  1. 每条底层命令 = 直接叫写的面：14 对各在一份新的上跑，样子（含戳）一样、真改了东西；路指到 property 里的一格、路的一步按身份找、清单里按身份找的几项、身份是字符串的清单、一批、`value` 一个值给全部。7 种错参数两边同一句话、什么都没写。`values` / `value` 都给、都不给 = 拒；`value: null` 算给了。登记册先查样子（路的一步是数、少了 `is`、身份是 `true`、`ids` 空的或重了）。`part.setProperty` 的 `value` = 每项同一个值。
  2. 一串 12 下底层命令：撤到头、重做到底每一步都对；历史里一步一条，名字和参数就是调的那条。
  3. 规矩照拦：`asset.setValues` 改一项的 `asset.ref`、整张换 `parts`、`asset.insertItems` 插一项，摆出圈都在落定时被拒；整张换出重号被拒；什么都没变。
  4. 写成认不出（整张换成字符串、拿掉 P1 的 `asset`、P1 的 `asset` 多一个键、旁边一项身份是空字符串、旁边一项身份是数、对照：旁边一项 `asset` 多一个键）：不崩；读清单 = unreadable、走法只有根、部件图什么都不摆；命令点坏的那一项 = can't be read，点旁边好的那一项照改（第十刀定的「命令只查要改的那一项」——空字符串、数和原来就认不出的那种三种结果一样）；别的主人照常；撤销到头原样。命令点不着空字符串、数身份那一项（登记册先拒）。对照：非空字符串身份认得出。
  5. 保留的键：`setValues` / `removeValues` 点最上面的三个键、路从它们起、`add` 的 properties 里写它们 = 抛、什么都没写；深一层同名的照写。
  - 弄坏：把 `readableItem` 的收紧退回去 → 第 4 条红；放回去绿。
- 照着放一遍改成十五条都用到（十八下，中间撤销重做三回）；登记册测试十五条、底层五条。
- **户口守卫挪到这一段做**（施工单把它排在第 4 段）：`lib/asset-commands` 不进线，全套就红（守卫把它当成线外新的一处翻译层），所以这一段就把它放进 `LINE`（十六个文件夹），加一条「出去只许 `import type` 工件和登记册」（带对照）；给人看的户口 `ai-docs/20261121-translation-registry.md` 改成十六个、加一行。
- 全套 3946 过 0 红 10 待办（待办是原来那 10 条）。

#### 第 4 段：清单按级分两段（本段提交）

- `scripts/gen-commands.mts`：`## 底层命令（5 条）` 在前、`## 上层命令（10 条）` 在后，每段一句话照三条规矩说这一级是什么；一条命令一节降成 `###`；页首的样子说明改成十种。`api/commands.md` 重新生成。
- `test/command-replay.test.ts` 的「清单不过期」加：两段都在、底层在前、五条底层都在底层那一段、十条上层都在上层那一段。

#### 自己定的（施工单没写，统筹不同意就改）

1. `union.of` 至少两种（第 2 段）。
2. `lib/asset-commands` 要用 JSON 值的类型，从写的面 `put` 的签名上取（`Parameters<AssetWriter["put"]>[4][number]`），不另 import `lib/undo`——施工单写的是它只 import 工件和登记册两样。
3. `value: null` 算给了（`null` 是普通的值，第十八刀定的），所以 `values` / `value` 正好给一个按「有没有这个键」判。
4. `part.setProperty` 先查 `values` / `value`，再查主人和部件（原来先查主人）——两样都是报错用的，先后只影响报哪一句。
5. 清单里命令降成三级标题，测试和脚本的计数跟着改。
6. 户口守卫提前到第 3 段（为了每段全套绿）。

#### 以后要收拾的

- **部件身份的两档宽严**（统筹定这一刀不动）：新加的部件身份要 GUID 的样子（`part.add`），已有的只要非空字符串（指已有部件的参数、`readableItem`）。
- 顺手看到的、没动：`readableItem` 对 `asset.ref` 只要求是字符串，空字符串也算认得出（= 指着不在的东西，照「找不到」待）；部件命令给 `asset` 的都要 GUID 的样子。和身份那一处同类，要不要也对齐交统筹。
- 路的一步是 `string`（非空），所以底层命令点不着 JSON 里键是空字符串的那一格；写的面点得着。现在没有地方写空字符串的键，记一笔。
- 施工单「这一刀不做」那三件照旧：表的命令和二进制参数、字节、「传操作不传结果」的上层命令、抄东西时表先共用。

#### 钟

照 `date` 和提交时间读：开工 12:44:36，第 1 段提交 12:46、第 2 段 12:49、第 3 段 12:59、第 4 段全套跑完 13:00，在 50 分钟里。这台机器的墙上钟会被往回拨（家族备忘里记过），这里只是读数，没有别的钟可以对；中间会话压缩过一次。

### 第二十一刀：document——唯一的装配口；手势的口换成 user 定的名字；命令改名（21:10 开工；Claude Opus 5.5，Catsup小弟）

#### 第 1 段：命令改名（9104638b）

- 照施工单第 1 节的对照表改名字（名字是 user 定的，一个字没动），底层多一条 `asset.copy`；清单重新生成：底层六条、上层十条，旧名字没有残留（统筹看过）。
- 测试跟着改名；`test/asset-commands.test.ts` 多一对「抄一样」和它的两个错（`from` 不在、`to` 已经有了）。

#### 第 2 段：`lib/document` + 手势的八个口 + 测试第 1–7 条（24cfa26c）

- `lib/document/index.ts`：`createDocument` / `inspectDocument`（→ `DocumentDoor.open`）；装配的先后只在 `assemble`、`finish` 两处：登记命令 → 叫 `rules`（交一个取表的函数，表建好之前叫它就抛）→ 经文件库造工件 → 照先后叫 `tables`。
- `lib/document/standard.ts`：自带三张登记单（底层命令、管引用的、部件）。`partRules(() => tables().parts)` 只在这里。
- 手势的八个口建在 `lib/undo` 现成的手势上，**没改 `lib/undo`**：
  - 加一条 = `run` 再 `mark`，记号的个数永远等于清单的条数；记号被拒 = 退回去、原样抛。
  - 换最后一条 = 退到倒数第二个记号、跑新的；新的抛了，把原来那一条重跑回来。
  - 退到 m = `backTo(m)`；`commitGesture` 把「回到原样」报成 `"nothing"`。
  - `runGesture` 任何一条抛、落定被拒 = 取消、原样抛。
- 测试第 1–7 条 + 「file 只转手」那一条：随机 10 组 × 150 下，每一下之后和另开一份照 `gestureCommands` 重跑的样子对。
- 户口守卫的 `LINE` 这一段就加了 `lib/document`（施工单排在第 4 段；不加这一段就是红的）。全套 3958 过 0 红。

#### 第 3 段：历史作废的那一声 + `DerivedList.rebuildAll` + 测试第 8、9 条（031c80c9）

- `lib/derived`：名单加 `rebuildAll()`，照补第 1 件做；头上的注释改成「平时只被问、不调度平时的补账；只有坏了、全部整张重来时叫表做事」。
- `lib/document`：`finish` 里订上 `history.onVoided`，先后是：重算全部 → 规矩从头查 → 叫 `onBroken` 的人。一个人抛了不拖累别的；叫完有抛的 = 抛 `AggregateError`，核心把它收进 `FlipError.listenerErrors`。
- 测试第 8 条：
  - 存出去（`freeze({ full: true })`）→ `inspectDocument` → `open`：样子、命令清单、两张表的全部读法都和存之前一样，摆出圈照样被拒，历史从打开那一刻起。
  - 「包里有一处摆出圈」= 不带部件那张登记单写出来再存，没有手改包里的字节。带全三张进门 = 报 `no-place-loop`、不丢打不开；不带部件进门 = 不报（对照）。
- 测试第 9 条：测试里的小 blob（套 `test/undo-blobs-kit.ts` 的 `TinyBlob`），在撤销对调它时叫作废；再登记两张测试的表，一张数自己被重算几次，一张重算就抛。验的是：
  - 叫一次，名单上四张照名字排全在，没交回给 document 的那两张也在；
  - 抛的那张记下了，别的照做；
  - 退订的不叫，听的人抛的没吞；
  - 之后照常写、照常撤。
- 弄坏 7 处 7 处红：不重算、听的人互相拖累、吞错、不订作废、抛了就停、不照名字排、打开时不递规矩。全套 3961 过 0 红。

#### 第 4 段：守卫、清单第三段、统筹补的一处（本段提交）

- **统筹 11-25 补的一处**：规矩从头查（`aw.problems()`）自己抛了，原来 `onBroken` 一个都叫不到。现在照样叫，**放法是我定的**：
  - `Broken.problems` 变成 `readonly RuleProblem[] | null`，查抛了 = `null`，不拿空的冒充「没有问题」；
  - 多一格 `problemsError: unknown | null`（查成了 = `null`）；
  - 这个错也排在最后抛的 `AggregateError` 的第一个，没人听 `onBroken` 也看得见。
  - 测试一条：照样叫到、`problems` 是 `null`、错带上了、表照样重算、核心手上有这个错。弄坏两处（不接住、不交给核心）各红。
- `HISTORY_ACTIONS`（`lib/document` 的出口）：`history.undo`、`history.redo`，每行 `{ name, doc }`，说明是英文的（和命令的 `doc` 一样），写明不在手势里跑、不进历史、不能预演。
- `scripts/gen-commands.mts`：
  - 第三段「历史（2 条）」排在上层后面，页首那句多半句「第三段是历史的 2 个动作，不是命令」。
  - **顺手改的一处**：登记哪几家照 `STANDARD_REGISTRATIONS` 走，不再另抄三行 `register…`（同一份名单只留一处）。`api/commands.md` 重新生成，只多了第三段和页首那半句。
- 「清单不过期」（`test/command-replay.test.ts`）多查五样：
  - 第三段在上层后面；
  - 两个动作的名字；
  - 每个带着它那一句、写明不是编辑命令；
  - 名字的后一半是 document 上的一个口（`undo` / `redo`）；
  - 命令里没有 `history.*`。
- 守卫两条，在 `test/workpiece-view-imports-guard.test.ts` 末尾：
  1. 新的线里别的库不许 import `lib/document`，`import type` 也不许。
  2. `lib/`（除了 `lib/document`、`lib/catsup-file`）、`src/`、`scripts/` 里不许出现 `new PartGraph(`、`new DependencyGraph(`、`partRules(`：
     - `function partRules(` 是定义，不算；注释也算。
     - 三个量的脚本点名放过，守卫同时查它们还在、头上写着那句话。
  - 各带对照；弄坏三处（线里的库 import 它、`src` 里 new 部件图、脚本拿掉头注）各红。
- 三个量的脚本头上加了「没有经 document 装配，规矩是手递的」：
  - `scene-drag-measure.mts` 真的手递了 `partRules`。
  - `json-batch-profile.mts`、`json-in-place-measure.mts` 一条规矩也没递（直接 `new AssetWorkpiece`，没有 `rules`），这两个在那句后面写明了「这个脚本一条规矩也没递」，免得那句话读成它们递了。
  - 施工单说「那三个量的脚本」，没点名；我照「这一刀不经 document、直接造工件的量的脚本」认的这三个（`scripts/` 里另外只有 `gen-commands.mts` 碰工件，它现在经 document 的登记单）。
- 户口页 `ai-docs/20261121-translation-registry.md`：十七个文件夹，加一行 `lib/document`。
- 全套 3964 过 0 红 10 待办（待办是原来那 10 条）。

#### 自己定的（施工单没写，统筹不同意就改）

1. `Broken` 的 `problems` 查抛了给 `null` + 多一格 `problemsError`；这个错也进最后抛的 `AggregateError`（第 4 段，统筹让我定）。
2. 生成清单的脚本照 `STANDARD_REGISTRATIONS` 登记命令（第 4 段）。
3. 守卫也扫 `scripts/`（施工单的禁止范围写的是 `lib/`、`src/`，又说脚本「在守卫里点名放过」，所以照「扫进来、点名放过」做）；两个没递规矩的脚本头注多半句。
4. 第 9 条造「倒不回去」用的是「对调时叫作废」（小 blob 在 `swap` 里叫 `voidHistory` 再抛），是施工单举的那一类；没有用两个组件对调回去也失败那条路。
5. 统筹 11-25 已经同意的三件照做：换回原来那一条也抛 = 取消整个手势、抛 `CommandMisuseError`；没有登记单交 `parts` / `dependency` 时读它们抛、两张交同一样建的时候抛；`file` 是只转手的对象（测试：转手的成员 = 文件库对外的成员去掉 `workpiece`）。

#### 以后要收拾的

- 三个量的脚本没经 document 装配（这一刀不搬，守卫点名放过）。
- `onBroken` 里 `problems` 是 `null` 的时候，界面要怎么说，是上面的事，这一刀没有界面。
- 施工单「补」里排到第二十二刀的那几件照旧：表的登记带承重和拍照、规矩申报问哪张表、公共的对拍、把显示那一段从部件图里搬出来；账扩到表和字节；attribute 这一层；网格的记法。

#### 钟

照 `date` 和提交时间读：开工 21:10:58，第 1 段提交 21:15，第 2 段 21:24，第 3 段 21:30，第 4 段全套跑完 21:36，在 50 分钟里。这台机器的墙上钟会被往回拨（家族备忘里记过），这里只是读数。

### 第二十二刀：算出来的表怎么登记——承重、拍照、公共的对拍；把显示那一段从部件图里搬出来（21:44 开工；Claude Opus 5.5，Catsup小弟）

照施工单 `ai-docs/20261121-big-knife-workorder.md`「第二十二刀」和「补」第 1–6 件，五段五个提交，都在分支 foundation-1 上，没合没推。

#### 做了什么

- **第 1 段 290e9e98：名单的合同。**
  - `lib/derived` 名单上的表要交五样：rebuild、fault、loadBearing、snapshot、scratch。缺一样或类型不对就抛，错里写是哪一样。
  - `list()` 每行带 loadBearing。新口 `photos()` 照名字的先后给每张表拍两张（照账的、从头数的）；哪张抛了就记下错，接着拍。
  - 依赖图不承重，部件图承重，文件库的「改过的名单」登记成 UnsavedAssets、承重。
  - 测试第 1 条、第 7 条前一半。弄坏 6 处 6 处红。
- **第 2 段 68015fcb：规矩写明自己问哪几张表。**
  - `Rule.asks` 可以不写；no-place-loop 写 `["PartGraph"]`。
  - document 在 finish 里查（新建、打开走同一处）：不是清单、名字不在名单上、问的表不承重，都抛。
  - 测试第 2 条。弄坏 4 处 4 处红。
- **第 3 段 fcdfbcbd：公共的对拍底座。**
  - document 新加两个口：`checkRules()`（规矩从头查一遍）和 `tables.photos()`。
  - devChecks 开着时，每次发布之后把照片比一遍。
  - `test/document-walk-kit.ts` 是以后每一刀都用的底座：随机做手势、命令（对的和乱写的）、撤销、重做、存档。
    - 每一下都比照片；没有手势开着时查规矩；每 10 下撤到头、再重做回来对一遍。
  - 测试第 3、4、5 条。弄坏 8 处 7 处红：「不查撤到头」单独弄坏时不红，要靠两处撤销的弄坏来证明它查得出来。
- **第 4 段 ca25f4a4：显示那一段搬出部件图，叫 PlaceChanges。**
  - `lib/expansion/place-book.ts`（新，只在 lib/expansion 里用）：「一个主人的清单怎么读成每一项摆着谁」从部件图原样搬到这里，只写这一份。
    - 部件图和 PlaceChanges 各建一本，各拿各的数据。边交给建它的人给的回调。
  - 部件图删掉了听发布、攒边、`onSettled`、从头重算后叫人这几样，建的时候也不再要 `onChanges`，只在被问到时补账。
    - 守卫：`part-graph.ts` 里不许出现 onChanges / onSettled，注释也算；带对照。
  - PlaceChanges 自己开一本账，名单上叫 PlaceChanges，不承重。
    - 每次发布：补账、比出边、叫 `onSettled(c, edges)`。从头重算过就交两个 null。
    - 拍照先补账；攒下的边留到下一次发布再交。
  - document 去掉了 `partGraph`，加了 `placeChanges: { onSettled }`。部件那张登记单把两张表都建出来。
  - `AssetSceneSource` 改成吃 `PartReads` 加一个能 `onSettled` 的东西。
  - 测试第 6 条：
    - 底座 10 组 × 150 下：368 次发布、交了 496 条边，每次发布前后两次从头数出来的差都在交的边里，漏 0 处。
    - 对照：每次扔掉一条边，就点得出漏的。
    - 显示原来的测试换成新接法后，原来的断言照样过。
  - 弄坏 7 处 7 处红：
    - 只重来几项时不交新摆的边；
    - 整张重来时不交新摆的边；
    - 认得出 / 认不出翻了的时候不交边；
    - 发布时少交一条；
    - 部件图注释里写 onSettled；
    - 重算之后不叫两个 null；
    - 交完不清掉（这是故意多报。红的是两条钉着「交的边正好是哪一对」的老断言，多报本身不违合同）。
  - 全套 3979 过 0 红 10 待办。
- **第 5 段（这一节和量的脚本一起提交）：量。**
  - `scripts/scene-drag-measure.mts` 换成新接法：部件图不听发布；⑥ 那一栏从「部件图补账」换成「PlaceChanges 补账」。
    - 部件图问到才补账：显示按边问它那一下算进 ②，规矩落定时问它那一下算进 ①。
    - 内存那一段加一格 PlaceChanges。

#### 量（node v24.21.0，同一台机器连着跑；每帧一次落定发布，前 5 帧热身不算；墙上时间，代价是指导意见）

第十六刀、第二十一刀末（9d3eb586）的数是用各自那个提交里的脚本，在 `git archive` 出来的树上跑的。

| 一帧合计（平均 / 中位，ms） | 第十六刀 28532dda | 第二十一刀末 9d3eb586 | 这一刀，第一次 | 这一刀，第二次 |
|---|---|---|---|---|
| 甲：5000 个部件，每帧挪全部 | 27.20 / 25.47 | 28.06 / 27.80 | 28.39 / 28.16 | 28.78 / 28.22 |
| 乙：十万个部件，每帧挪一个 | 12.20 / 12.06 | 12.90 / 12.82 | 12.01 / 12.02 | 11.85 / 11.72 |
| 甲，真的预演（preview + flush） | 25.65 / 22.12 | 24.32 / 20.55 | 26.51 / 22.68 | 24.77 / 21.64 |
| 乙，真的预演 | 20.42 / 11.90 | 18.78 / 9.64 | 8.88 / 8.68 | 20.42 / 9.10 |

- 乙的真的预演平均数被一两帧几百毫秒拉高（最慢 400–585 ms，四次里三次都有），看中位。
- 甲：这一刀和第二十一刀末差不到 1 ms，比第十六刀中位多 2–3 ms。第二十一刀末本身就比第十六刀多这些，不是这一刀加的；这一刀加的那一份在下一条。
- 多一本账的代价：
  - **时间**：⑥ PlaceChanges 每次发布补账。甲平均 0.09 ms（最慢 0.36），乙平均 0.02 ms。这就是多出来的那一份。
    - 部件图自己的补账原来在 ⑥，现在挪到问它的人那里（① 规矩、② 显示）。两本账各补一次，同样的改动读两遍。
  - **内存**：十万个部件时，部件图 3.5 MB（37 字节 / 部件），PlaceChanges 也是 3.5 MB（37 字节 / 部件）。「每个主人每一项摆着谁」现在存两份，内存翻倍。依赖图 2.2 MB 没变。

#### 自己定的（施工单没写，统筹不同意就改）

1. `needPartSource` 从 `part-graph.ts` 交出来给 `place-changes.ts` 用，只在 lib/expansion 里，不进 index。
2. PlaceChanges 的 `snapshot()` 先 `fresh()` 再拍；补账时攒下的边留到下一次发布交（拍照不吃掉边）。
3. PlaceChanges 的 `rebuild()` 当场叫一遍两个 null（和原来部件图的 `rebuild()` 一样）；重数抛了就原样往外抛，不叫听的人。
4. `PairCounts` 照片那段函数现在在 place-book 里只写一份；依赖图那边原来另有一份，这一刀没动。
5. 底座的「补」第 6 件照统筹的话做：规矩只在没有手势开着时从头查；照片每一下都比。
6. 测试第 6 条走的是公共底座加 `d.placeChanges.onSettled`，「从头数」用的是 `tables.photos()` 里 PlaceChanges 那张的 scratch，只经 document 的口。

#### 以后要收拾的

- UnsavedAssets 的 fault 恒为 null；文件库里的容器身份表没上名单；UnsavedAssets 看不到 `load`。这三件第 1 段时已看到，这一刀没动。
- 两本账各读一遍同样的改动，这是这一刀有意付的价，量在上面。要省的话是「一本账、两张读口」，那是改定义的事，交统筹。
- 依赖图那边的照片函数还是另一份。

#### 钟

照 `date` 和提交时间读：开工 21:44:28；第 1 段提交 21:59，第 2 段 22:02，第 3 段 22:10，第 4 段 22:22，量完 22:24。没到 50 分钟那个点（22:34）。这台机器的墙上钟会被往回拨，这几个数只供参考。

### 第二十三刀：账扩到表和字节；字节会「抄一份」，抄一样东西连字节一起抄（22:50 开工；Claude Opus 5.5，Catsup小弟）

照施工单 `ai-docs/20261121-big-knife-workorder.md`「第二十三刀」（284b6107），五段五个提交，都在分支 foundation-1 上，没合没推。

#### 做了什么

- **第 1 段 e27323b5：表和字节各开一本账；照片按结构比。**
  - 第 0 节：document 的 `comparePhotos` 换成按结构比（字典不看键的先后）。
    - lib、src 里别处拿 `JSON.stringify` 当相等用的还有 4 处，只报不改：`lib/commands/index.ts` 的 `sameCalls`、检查用的 `canon`；`lib/workpiece/keyed.ts` 自己的 `sameJson`；`src/paint/kernel/…/persp-component.ts`（那里不许改）。
  - `Arrays.openCursor()`：`take()` 交「哪张表变了什么」，`close()` 关掉。
  - `Blobs.openCursor()`：`take()` 交「哪几个名字的字节变了」。
  - 两本账都记：一下写、回到记号和取消倒回去的、对调记录里的、打开文件放进来的。按操作记，不按行、不按块记。
  - 没有账开着 = 一点不多花；close 之后 take 一律交 null。
  - 测试 `test/undo-cursors.test.ts` 12 条（第 5 节第 1、2 条）。弄坏 10 处 10 处红。
- **第 2 段 584bb57d：工件的账带 want，四个容器并成一本。**
  - `AssetWorkpiece.cursor(want)`：want 必须给，只认 json / tables / blob，至少一样是 true；只开要的那几个容器的账（要 tables 连带表的说明）。
  - take 按 GUID 并、照 GUID 排；表名 `<GUID>/<种类>` 翻成「哪样东西的哪个种类」；只动了保留的键（戳）的东西不出现。
  - 依赖图、部件图、PlaceChanges 改成 `cursor({ json: true })`。
    - 依赖图只看键，不用转。
    - 部件图和 PlaceChanges 共用 `PlaceBook.apply`，在那一处取出 `.json` 交给 `partChangesIn`，改动最少。
  - `TableSource.cursor` / `Document.cursor` 带 want 原样转手。
  - 新测试 `test/asset-cursor.test.ts` 6 条（第 5 节第 3 条）；老测试换接法，原断言照旧。弄坏 7 处 7 处红。
- **第 3 段 0b95743d：假表 TestColumnSums 进公共随机走。**
  - `test/column-sums-kit.ts`：一张登记单，假表记每样东西每张表活着几行、每列在活着的行上的和与有值的行数，还有字节的格式、长度、和。
    - 照账补：整张、行、列变了 = 那张重算；只报到几列 = 只重算那几列。scratch 从读的面从头算。
    - 十四条只在测试里用的底层命令 `testCols.*`，登记在测试的登记单里，不是正式命令（名字等 user）。
    - 掺进随机走的动作三十份，命令生成器 `lowCall`：多半挑真有的表和字节，一成故意乱写。
  - `test/document-walk-kit.ts` 多一个可选的口 `calls`：一半命令从这里取，这样测试命令和记号、倒回去、取消交错。
  - `test/column-sums-walk.test.ts`（第 5 节第 4 条）：10 组 × 150 下全绿；对照（假表自己写错两种）= 底座红，错里点得出 TestColumnSums。
  - 容器的账故意漏一种，要改 lib/undo，只做了弄坏、没进常驻。9 处里 7 处随机走红，错里都点得出 TestColumnSums：
    - 表：回到记号不记格、视图失效后不报、swap 不记格、swap 不记行、撤加行不记行、touch 当下不记；
    - 字节：swap 不记。
  - 另外两处随机走是绿的：
    - 字节落定那一下不补记：分段字节每写一下都记账，走不到。第 1 段的 undo-cursors 红 1 条。
    - 字节回到记号不记：多报的一处。一步开着时，这一步写过的字节每次 take 都会再报一次，所以那一笔本来就多余。
- **第 4 段 c268b544：字节会抄一份；抄一样东西连字节一起抄。**
  - `WorkpieceBlob.clone()`：照第 4 节的合同写。
    - `RawBytes`：同一份字节（它永远不变）。
    - `RangedBytes`：块的单子抄一份、块两边共用，原来那份的 mine 清掉（和 toBytes 一样，再写要先抄）；同一个 maxLength。
    - 画（`src/paint-blob/painting.ts`；画画内核那份拷贝没动）：
      - 摊开着 = `exportData()` 当场拷出像素，新的那一份摊开着、没有历史；
      - 收着、正在摊开 = 共用收着的 ora 字节，或那份只读的数据（内核 load 用 putRegion 抄进自己的图块）。
      - **抄不了 = 抛**：笔没抬（一笔的令牌开着，看法的令牌也算）；放掉之后；什么都没收着（照理到不了）。
    - 测试里的 TinyBlob、TrackedRaw、Tagged 也会抄。
  - 写的面 `copy`：写之前先抄字节，抄不了 = 抛、什么都没动；JSON、说明、表写完，最后才放字节；中间抛了、抄的那份还没交给 Blobs = 自己 release。
  - `asset.copy`、`asset.shallowCopy` 的说明改成带 blob，重生成 `api/commands.md`。`part.makeUnique` 代码不改（经 copy 就带上了），加一条钉住的测试。
  - 新测试 `test/blob-clone.test.ts` 12 条（第 5 节第 5、6 条）。`test/asset-workpiece.test.ts` 定点 5 原来钉着「blob 不抄」，照新定义改了。
  - 弄坏 7 处 7 处红：抄完不清 mine、块的单子不抄、copy 不放字节、不抄共用同一个、抛了不还、笔没抬照抄、画共用内核。
- **第 5 段（这一节和量的脚本一起提交）：量；`npm test` 全套 4013 过 0 红 10 待办（红线守卫过，画画内核那一套 637 过）。** 新脚本 `scripts/table-touch-measure.mts`（只用 lib/undo，不经 document；`scene-drag-measure.mts` 没动，好和第二十二刀并排比）。

#### 量（node v24.21.0，同一台机器连着跑；前 5 帧热身不算；墙上时间，代价是指导意见）

改前 = 第二十二刀末 a10efe84，脚本和代码都用 `git archive` 出来的那一份。改前、改后交替各跑两遍。

| 一帧合计（平均 / 中位，ms） | 改前第一次 | 改后第一次 | 改前第二次 | 改后第二次 |
|---|---|---|---|---|
| 甲：5000 个部件，每帧挪全部 | 28.96 / 26.59 | 28.40 / 27.48 | 28.22 / 27.18 | 28.12 / 27.61 |
| 乙：十万个部件，每帧挪一个 | 12.79 / 12.61 | 13.28 / 13.04 | 11.80 / 11.64 | 12.34 / 12.08 |
| 甲，真的预演（preview + flush） | 26.92 / 23.59 | 26.54 / 22.69 | 26.17 / 22.45 | 27.25 / 24.28 |
| 乙，真的预演 | 23.81 / 12.66 | 13.46 / 13.26 | 8.93 / 8.70 | 22.22 / 13.44 |

- 甲乙看不出变化，在噪声里。依赖图、部件图、PlaceChanges 这一刀只是换成 `cursor({ json: true })`，没要表和字节，所以表和字节的账没开。
- 乙的真的预演平均数照旧被一两帧几百毫秒拉高（改前第一次最慢 469 ms、改后第二次 403 ms），看中位。
- 十万部件时三本账的内存和第二十二刀一样：依赖图 2.2 MB、部件图 3.5 MB、PlaceChanges 3.5 MB。

**加的一格：一百万行的表，一列 f64 宽 3。** 一次拖动 = 一步；每帧 touch 全部行 → 直接写 → flush；开账的那一种 flush 之后 take 一次；拖完取消。改前的代码没有 openCursor，只量没开账的那一种。

| 一帧（平均 / 中位，ms） | 改前，没开账 | 改后，没开账 | 改后，开一本要表的账 |
|---|---|---|---|
| 第一次 | 307.56 / 315.57 | 297.54 / 297.61 | 276.95 / 279.07（take 0.01） |
| 第二次 | 294.62 / 291.93 | 300.82 / 307.04 | 282.23 / 285.12（take 0.01） |

- 没开账：改前改后一样。开着账：只多 take 那一下，0.01 ms；它比没开账的还快一点，是因为每次都排在第二个跑（热身顺序），不是账让它变快。
- **这一刀之外看到的（只报不改）**：一百万行每帧 touch 一次要 230–260 ms，flush 约 43 ms，写本身 1.3 ms。CPU 剖析：
  - touch 里逐行去重（`Set` + `number[]` + `Int32Array.from`）约 22%，另有一部分被内联进了调用的那一层；
  - 每行往三本底账各记一笔（`_noteCell` / `noteCell` / `note`）约 25%；
  - flush 的 diff 和排序去重约 13%。
  - 一百万行的成批直接改，眼下是一帧三百毫秒的量级。要不要动、动哪一截，交统筹。

#### 自己定的（施工单没写，统筹不同意就改）

1. 第 2 段：部件图和 PlaceChanges 在 `PlaceBook.apply` 这一处把新的账转成 `partChangesIn` 认的样子；依赖图不用转。
2. 第 3 段：底座加 `calls` 口，一半命令从这里取。
3. 第 4 段：
   - 画摊开着时 clone 交回摊开着的一份（不先收成 ora）。
   - 收着时共用那份收着的字节或只读的数据，不拷。
   - 看法的令牌开着也当笔没抬，抛。
4. 写的面 `copy` 的先后：先抄字节，再写 JSON、说明、表，最后放字节。抄不了的时候什么都还没写。
5. 测试第 5 条里「共用的块看得见」那一句没写成断言：从公开的面看不出两份共用块，只能看 memoryBytes，那个数本来就各算各的。
6. 量的新场景单独写一个脚本，不加进甲乙那个，好让甲乙和第二十二刀的数并排比。

#### 以后要收拾的

- `RangedBytes.memoryBytes()` 抄出来的几份共用块时各算各的，会多算。这一刀没改，写在注释里。
- 画「收着的数据」那条路（`_foldData`，正在摊开的时候）的 clone 没有测试：从公开的面很难停在那一刻。
- 画摊开着时 clone 是整张拷（内核对外只有整份导出和装入）。统筹已记总账 1.614、1.615 / 2.612、2.613。
- 第 1 段看到的 4 处 `JSON.stringify` 当相等用的，没动。
- 字节的账有两笔是多余的：回到记号那一笔；落定那一笔对随机走来说也多余，undo-cursors 抓得到它。这是多报，合同允许，没删。
- 一百万行的 touch / flush 那三截，见上面量的那一节。

#### 钟

照 `date` 和提交时间读：开工 22:50:41；第 1 段提交 22:57，第 2 段 23:04，第 3 段 23:14，第 4 段 23:22，量完 23:27。没到 50 分钟那个点（23:40）。这台机器的墙上钟会被往回拨，这几个数只供参考。

### 第二十四刀：行号列成了列的类型，规矩 index 搬进工件、自带关不掉（23:38 开工；Claude Opus 5.5，Catsup小弟）

施工单 `ai-docs/20261121-big-knife-workorder.md`「第二十四刀」（ce3f166c）+ 设计稿 `ai-docs/20261125-attribute-spec.md`。五段五个提交：71b96668 / a5527c4b / a189b019 / ff61ccd2 / 本段。

#### 做了什么

- **第 1 段（71b96668）**：上一刀留的三件小事（画摊开着时 clone 交回收着的一份；三本账 close 之后 take 一律交 null；报错里的 JSON.stringify 换成 `show`）+ `document.reopenGesture()`（转手 lib/undo 的 reopen）。
- **第 2 段（a5527c4b）**：lib/undo 的 ColumnSpec 加 `type: "index"` + `of`（存 Int32Array，一格 0..2147483647，宽上限同 i32；of 只给 index 列、不解释）；「这一步里死掉的行号不发给新行」（`Tab._killed`，落定 / 取消时清；flush 不算一步结束；回到记号撤回的删行又活了）。
- **第 3 段（a189b019）**：规矩 index 搬进 lib/asset-workpiece、排在最前、关不掉、名字留着（递进来的规矩叫 index = 构造时抛）；照这一步的差查（只看写过 / 加过的行，目标那种的活不活变了或这一列是新的就整列查）；整张目标表被顶替而行号列没跟着换 = 毛病（只在照差查时查）；lib/catsup-file 的 rule.ts 删了；文件头保留的键 `index_of` 记哪些列是行号列、指着哪种；存盘照 of 重编号；显示要求 corner.point / edge.point 是指着 point 的行号列；样本跟上；契约号 8 → 9，零兼容。
- **第 4 段（ff61ccd2）**：统筹审第 3 段补的一处（setTableNote 键是 index_of = 写的面当场抛，存盘那一道留着当第二层）；行号进公共随机走（`test/index-walk.test.ts` 12 组 × 150 下 + 一条同一步删了又加的定点）；存了再开每格指着的还是同一个（`test/catsup-file-save.test.ts`，每种图元一列独一无二的标签，8 个种子，带死行）。
- **第 5 段**：量（下面）、`scripts/index-rule-measure.mts`（新）、`npm test`、这一节。

#### 量（node v24.21.0，同一台机器连着跑；前 5 帧 / 步热身不算；墙上时间，代价是指导意见）

规矩 index 在大表上（`node scripts/index-rule-measure.mts`；一样东西，点 N/4 行、角 N 行，角的 point 列指着点；对照 = 同样的表、角那一列当普通 i32，规矩没行号列可查；每种 40 步，交替各跑两遍，下面是落定那一段的平均）：

| 每一步做什么 | 一千个角：行号列 / 对照 | 一百万个角：行号列 / 对照 |
|---|---|---|
| ① 写 100 个点的位置 | 0.09–0.14 / 0.06–0.16 ms | 0.04–0.05 / 0.04–0.05 ms |
| ② 写全部点的位置（touch，25 万点） | 0.09–0.13 / 0.11 ms | 60.1–61.8 / 61.6–62.2 ms |
| ③ 改一个角的行号 | 0.04–0.08 / 0.03 ms | 0.02–0.03 / 0.02 ms |
| 从头查 `problems()`（一次） | 0.03–0.20 / 0.01 ms | 4.4–4.9 / 0.06–0.07 ms |

读法：落定时的规矩不随角数涨，行号列和对照分不出来；② 的 60 ms 是落定 25 万行 touch 本来的代价（对照一样），归第二十五刀。从头查是整列扫，一百万个角 4–5 ms，只在 `problems()` / 打开文件时走，落定不走。

场景拖动（`node --expose-gc scripts/scene-drag-measure.mts`，和第二十三刀末 81ea5a7c 的树 `$T/k23m` 交替跑）：

- 甲（5000 个部件每帧挪全部）一帧合计：新 30.2 / 中位 29.3 ms，旧 28.4 / 27.1 ms（一次各一遍；之前两遍的尾巴两边也在这一档）。
- 乙（十万部件每帧挪一个）一帧合计：新 12.8、旧 11.9 ms（带 GC 日志那一遍）。
- 乙（真的预演，每帧 preview + flush 挪同一个）：三遍新的里有两遍各有一帧 470–486 ms（平均因此 18.4 / 19.5，中位 8.8 / 9.6）；三遍旧的一帧都没有（平均 9.8 / 9.9 / 8.5）；第三遍新的（带 `--trace-gc`）没有尖刺，9.95 / 中位 9.77。**原因没钉住**：两边那一段都有一次 120–135 ms 的 Mark-Compact，猜是大的回收落在那一帧里，没证据，不当结论。

#### 自己定的（施工单没写，统筹不同意就改）

- **老的 lib/workpiece 没有行号类型**：`test/workpiece-display.test.ts` 里加了一个只在测试里用的转接（`asDisplay`），老库一字没动。
- **目标那种不在 = 一律是毛病**，哪怕这一列一个有值的格都没有。和文件读法一致（读到 of 不是这样东西有的种类 = 打不开）。
- **新行的行号格是 0**（不是空着）。0 那一行死了，新行不写就落定 = 被拒（第 4 段写存盘随机测试时自己撞上的）。optional 的列新行照旧是空着。统筹看这样对不对。
- **说明的键叫 index_of**：写的面当场抛（统筹审后），存盘那一道留着；公开的面上只有 `load.tableNotes`（不查）摆得出这种样子，存盘那条测试改成从这条路进。
- **第 3 段弄坏时一处没红**：把「顶替」只认成「这一步加的表」（不认换掉的）还是全绿。我判它在走得到的状态里等价：指着一张这一步之前不存在的表的老列，落定不了、也读不进来。没加测试。

#### 弄坏（每处只改一行，跑相关的测试文件）

第 3 段：规矩关掉 2 红、存盘不重编号 6 红、显示不查 of 2 红、文件头不写 6 红；规矩里：不查顶替 3 红、「有没有活的有值格」不看 1 红、目标表拿掉不整列查 2 红、新列只看种类 2 红、optional 不看 has 1 红、顶替只认新加的表 0 红（上面那条）。第 4 段：不回收死号关掉 2 红、自带规矩拿掉 3 红、存盘不重编号 2 红、说明键不拦 1 红。

#### 钟

照 `date` 和提交时间读：开工 23:38:05；第 1 段提交 23:43，第 2 段 23:51，第 3 段 00:07，第 4 段 00:18，第 5 段量完 00:20、`npm test` 00:21（4053 过 0 红 10 待办）。没到 50 分钟那个点（00:28）。这台机器的墙上钟会被往回拨，这几个数只供参考。

### 第二十五刀：成批直接改（touch）写紧，交出去的一个字不变（00:22 开工；Claude Opus 5.5，Catsup小弟）

#### 做了什么

只动了 `lib/undo/arrays.ts`、新测试一份、`test/run.mjs` 一行、`scripts/table-touch-measure.mts`。对外的口和类型、TouchView 的 rows、账里存的东西和先后、`changes()` / `take()` 交出来的、存法，都没动；每帧发布时逐格比「真变没变」照旧。原有的测试一条没改。

- **第 1 段（1c963e13）**：
  - touch 声明的行严格递增，就原样用，不建集合去重；不是严格递增才走原来的去重。
  - 留旧值改成每本账一趟（`CellBook.noteMany`）：
    - 号的数组按最大的那一行只取一次；
    - 先数出要记几行，账里的数组一次长够（长成和一行一行记一样大）；
    - 连着的一段没记过的行，数和「有没有」整段抄。
  - 没有行就不开这一列的账，和原来一样，所以表的先后不变。
  - 新测试 `test/undo-touch-reference.test.ts`：拿一份纯 JS 的影子当最笨的参照（整份拍照、逐格比）。
    - 24 组 × 300 下。
    - touch 的行号有六种：升序、乱序、带重复、稀疏、整张活行、空。中间夹着 set、setHas、加行、删行、记号、回到记号、发布、落定、取消、撤销、重做，还有拿着视图接着写。
    - 每次都比视图的 rows、每次 `changes()`，每一下之后比表的样子。
    - 同一份测试在第二十三刀末的树上也绿，说明参照和原来的做法一致。
- **第 2 段（a0e792fb）**：
  - diff 把真变了的行、加了 / 删了的行攒在定长的 Int32Array 里，不往普通数组里一个个推。
  - `sortedUnique(buf, n)`：本来就严格递增，就不排序、不去重。
- **第 3 段（3e8324d9）**：
  - buildRec（落定时攒这一步的记录）同样改成定长数组，最后交刚好这么长的一份。
  - bookDiffers：两边「有没有」一样、都是「有」，就直接逐个数比，不再进 rawDiffers 把「有没有」比第二遍。
  - 这两处在统筹点的三处之外，是施工单允许的「别处同样的啰嗦」。
  - seal 的有限数检查看过了：只看这一步记过旧值的格、每格一次，已经够紧，没动。

#### 量

`node scripts/table-touch-measure.mts`：一百万行 × 宽 3，每帧整列 touch → 写 → flush，60 帧、前 5 帧热身不算。和第二十四刀末 8830509d 的树（`$T/k24`）交替各跑两遍，表里是两遍的平均。

| 每帧 | 改前（两遍） | 改后（两遍） |
|---|---|---|
| touch（没开账 / 开着账） | 260.0 / 257.9；253.8 / 254.7 ms | 17.2 / 17.2；15.9 / 24.4 ms |
| flush | 44.9 / 45.0；44.7 / 44.1 ms | 11.0 / 10.1；9.2 / 11.2 ms |
| 写本身 | 1.3–3.3 ms | 1.2–1.4 ms |
| take | 0.01 ms | 0.01 ms |
| 一帧合计 | 301.8–306.2 ms | 26.2–36.8 ms |

脚本在第 3 段改了收尾：拖完原来是取消，现在落定一次，再撤销、重做各一次，各量一次（每帧那几项照旧）。

| 只量一次（两遍 × 两种） | 改前 | 改后 |
|---|---|---|
| 拖完落定 | 199.8–243.8 ms | 34.2–45.2 ms |
| 撤销 | 108.8–127.1 ms | 80.1–119.9 ms |
| 重做 | 105.3–122.7 ms | 68.2–97.3 ms |

撤销、重做走的 swap 没动，那一行看成没变。

统筹点的三处，现在各占多少。算法：CPU 剖析两次，取自身时间，按 90 帧摊开。这是估数，剖析里也带着热身和收尾那一步。

- **touch 里的去重**：现在只剩严格递增那一趟检查，加上原来就有的行号检查（`_rowsOk`），合计每帧约 4–7 ms。
- **每行往三本账各记一笔**：`noteMany` 每帧约 11.5–12 ms。
  - 这一步开着的账和记号那一段的账，第一帧之后就全记过了，只剩数一遍印记；
  - 「上次发布以来」那本账每帧发布后重开，所以每帧整列抄一次。
- **flush 的比对和排序去重**：diff 每帧约 9.5 ms，排序去重不到 0.5 ms，逐格比约 0.6–1 ms。

场景拖动（`node --expose-gc scripts/scene-drag-measure.mts`）和 8830509d 交替各跑两遍。下表是一帧合计的中位数：

| | 改后 | 改前 |
|---|---|---|
| 甲（5000 部件每帧挪全部） | 27.95 / 28.24 ms | 28.40 / 29.46 ms |
| 乙（十万部件每帧挪一个） | 13.26 / 11.88 ms | 11.66 / 13.08 ms |
| 乙（真的预演） | 13.53 / 9.40 ms | 8.32 / 10.08 ms |

前面那一遍抓漏了甲，没有算进表里。那一遍里乙的预演中位数，改后 13.32 / 13.23，改前 12.86 / 13.94。

乙的预演偶尔有一帧 420–540 ms，两棵树都有：四次在改后（507 / 449 / 536 / 419），两次在改前（474 / 454）。第二十四刀记的那一帧是同一个东西，不是这一刀带来的，原因还没查（看着像「假引擎拉」那一项偶尔 140–200 ms）。

#### 自己定的（施工单没写，统筹不同意就改）

- 量的脚本从「拖完取消」改成「拖完落定 + 撤销 + 重做」，好量出落定那一截。每帧那几项的量法没变。
- buildRec 和 bookDiffers 两处在统筹点的三处之外，交出去的一样。
- 新加的对拍测试 1.1 秒左右。它在第二十三刀末的树上也绿，所以它验的是「和原来的做法一样」，不只是「和我写的一样」。

#### 弄坏（每处只改一行，跑对拍、undo-touch、undo 三个文件）

- 第 1 段：
  - 不抄「有没有」：3 红；
  - 连着的段只看相邻不看记没记过：4 红；
  - 连着的段跨过记过的行：1 红；
  - 相等当严格递增：1 红；
  - 不数要记几行：15 红；
  - 不记记号那一段：12 红；
  - 不盖印记：13 红；
  - 对拍单独跑，「跨过记过的行」「相等当严格递增」「不抄有没有」各 1 红。
- 第 2、3 段：
  - 排序时把不减当严格递增：9 红；
  - 有序时不截长度：20 红；
  - 两边都空当变了：14 红；
  - 记录不截长度：19 红；
  - 记录不抄「有没有」：15 红；
  - 比对的数组开小一半：23 红。

#### 钟

照提交时间读：

- 开工约 00:22；
- 第 1 段提交 00:29；
- 第 2 段 00:32；
- 第 3 段 00:35；
- 量完 00:38；
- `npm test` 00:39（4054 过 0 红 10 待办）。

没到 40 分钟那个点（01:02）。

### 第二十六刀：表里没有默认数（00:41 开工；Claude Opus 5.5，Catsup小弟）

#### 做了什么

- `lib/undo/arrays.ts`：
  - 行号列不是 `optional: true`：放进来、加表、加列都当场抛。
  - `addRows(pass, count, values?)`：不可空的列每一列都要给值。缺、不认识的列、长度不对，都抛，表和账都不动。可空的不给 = 空着，给了 = 有（给 0 也算有）。填空号时旧数不漏出来。
  - `addColumn`：不可空的列，表里有行又不带数据，就抛；空表可以。
  - `setHas` 只收 `false`。从空着变成有，只有 `set` 一条路。
- 文件：`lib/catsup-file/format.ts` 规定 `index_of` 点到的列必须带 `.has`，不带就读不懂。`CONTRACT` 9 → 10（`types.ts`）。
- 显示：`src/workpiece-view/display-geometry.ts` 里，活着的角或边，point 那一格空着 = 读不懂（`corner N has no point` / `edge N has no endpoints`），不当成指着第 0 个点。
- 新测试 `test/no-default-cells.test.ts`：施工单第 3 节第 1–4 条加补，共 5 个。第 5 条是 `catsup-file-format.test.ts` 读不懂表里新加的一行「行号列不带 .has」。「存了再开有没有不变」由同一文件第 95–107 行盒子样本的 `ed.o.has` 读进 1,0,1、写回逐字节一样来管。
- 加行、加列、setHas 的调用点都换成了新口：测试、kit、`scripts/index-rule-measure.mts`、`scripts/scene-drag-measure.mts`。随机走（`undo-arrays-kit.ts`）加了四件：
  - 8% 的加行故意缺值，必须抛；
  - 有行时加不可空列不带数据，必须抛；
  - 20% 的 setHas(true)，必须抛；
  - 「打开」改成走 `set`。
- `lib/workpiece` 没碰。`src/mesh` 里的 `addColumn` 是网格内核自己的口，跟这一刀无关。

#### 改了的原有断言（施工单说「新行是 0」那一类之外的要报）

- 「新行是 0」那一类：
  - `undo.test.ts` ④ 原来测「setHas(true) 打开之后是 0」，改成「抛、什么都没变」；
  - addRows 契约那条原来是「新行是 0」，改成「新行是给的值（7,8,9）」。
- 另外三处，是第 2 节「样本的行号列一律可以空着」带出来的：
  - `catsup-file-door.test.ts` 读真样本那三处列的样子字符串，多了可空的 `?` 和 `|has`（`v:index>ptx4?=…|1,…`、`lp`、`rg`），数一个没变；
  - 同一文件 manifest 那组的 contract 数跟着 9 → 10；
  - 「规矩报的有 guid」那行样本补了 `fc.v.has`。
- 其余改动都只是递值，断言的意思没变：调用 `addRows` 补上值，`addColumn` 补上数据，`setHas(true)` 换成 `set`，规格补上 `optional: true`。

#### 量

- 整体挪（`node scripts/table-touch-measure.mts`，一百万行 × 宽 3，60 帧去掉前 5 帧，只跑一遍、没和改前交替）：

  | | touch | flush | 一帧合计 | 落定 | 撤销 | 重做 |
  |---|---|---|---|---|---|---|
  | 没开账 | 18.8 ms | 9.5 ms | 29.5 ms | 34.3 ms | 107.2 ms | 98.7 ms |
  | 开着账 | 16.0 ms | 9.2 ms | 26.4 ms | 44.9 ms | 84.5 ms | 72.6 ms |

  和第二十五刀末的一帧 26–37 ms 同一个量级。这条路这一刀没动。
- 一百万个角的行号列，内存（只经 lib/undo，arrayBuffers，两遍一样）：
  - 行号列 6.000 字节 / 行；
  - 可以空着的 i32 6.000 字节 / 行；
  - 普通 i32 5.000 字节 / 行；
  - 行号列比普通列多 1.000 字节 / 行，就是 `has` 那一个字节，和预计一样。

#### 弄坏

每道新拦弄坏一次，都有红：

- 行号列不可空不拦；
- 加行缺值不拦；
- setHas(true) 不拦；
- 加列不带数据不拦；
- 文件行号列没 `.has` 不拦；
- 显示角空着不拦；
- 显示边空着不拦。

7 处各 1 红，源码已经还原。

#### 钟

- 开工 00:41；
- 测试和调用点改完约 01:00；
- 弄坏、量完 01:02；
- `npm test` 01:02（4059 过 0 红 10 待办），`tsc --noEmit` 干净。

没到 50 分钟那个点。和定义的差别：没有。

### 第二十七刀甲：网格的记法（01:05 开工；Claude Opus 5.5，Catsup小弟）

#### 做了什么

- 新的 `lib/mesh/index.ts`：`readMesh` 是唯一判「这几张表认不认得出是一份网格」的地方，交回每张面照环先后的角（`FaceRings`），或者认不出和原因；不抛。六列的名字只在这里写（`MESH_COLUMNS`）。`meshTablesOf` 从显示那边搬过来。
- 面和角之间只用行号列：`corner.face`、`corner.next`、`face.corner`；`face.corner_end` 退役。位置 f64、单位 `1e-6 m`。契约号 10 → 11，不写转换。
- 显示改成问 `readMesh`，自己不再判这几列；边那一列空着照旧由显示判。
- 守卫（`workpiece-view-imports-guard.test.ts` 新一节）：这几列的名字除了 lib/mesh 不出现；没有 `corner_end`；lib/mesh 只引 asset-workpiece 的类型；底下几层不引 lib/mesh。lib/mesh 进了 `LINE` 和显示的出口单（出口钉 7 → 8）。

#### 和定义不一样、要报的

- 老内核的显示测试没改样本，测试里写了一个转接，从 `corner_end` 现拼出三列（lib/workpiece 是老内核，不动）。
- 翻译名单的守卫一开始把 lib/mesh 当成没登记的新地方，照第十二刀的先例把它加进 `LINE`；翻译名单本身没动。

#### 测试（`test/mesh-read.test.ts`，6 条）

- 正常的五种；认不出的 34 种各一条（含 ρ 形的 next 圈能停）；不算认不出的六种。
- 加角、删角不动别的面。
- 删过面和角，存了再开，每张面那一圈点照标签比一样。
- 公共的随机走加三条测试命令，6 个种子 × 150 步，readMesh 0 次抛。

#### 弄坏

readMesh 的 22 道把关各弄坏一次，22 处都有红，源码已还原。

#### 量（10 万张四边面、10.1 万点、20.1 万边，假表，一个进程跑 9 次取中位）

- readMesh 一趟：6.8–8.6 ms。
- 显示一趟：改前（c5671567）中位 401–430 ms、最快 360–385；改后中位 424–455、最快 380–391。先跑哪个对中位影响 20–30 ms，调过次序后两边差不多；看不出改后变慢多少。

#### 钟

- 01:24 测试写完，`npm test` 4069 过 0 红 10 待办，`tsc --noEmit` 干净；
- 01:27 弄坏、量完。

### 第二十七刀丁：kind 改叫 domain（01:28 开工；Claude Opus 5.5，Catsup小弟）

#### 做了什么

- 照统筹的先后，甲做完再改名。纯改名：tsc 照出所有用到的地方，`npm test` 4069 过 0 红 10 待办，和改名之前一样。
- 改了的：
  - lib/asset-workpiece：读的面和写的面 `kinds(guid)` → `domains(guid)`，参数、局部名、出错的话、注释里的「种类」；
  - lib/mesh：`MeshTables.kinds()` → `domains()`，参数；
  - 显示里读表的那几处；
  - lib/catsup-file：format、file、door、options 四个文件，读进来的几何那一栏 `kinds` → `domains`，出错的话（`<kind>.<column>` → `<domain>.<column>` 等）。
- 没动的：
  - 交回结果里分种类的 `kind`（`"mesh"` / `"unreadable"` / `"drawn"`）；
  - shape 的 `kind`；
  - lib/undo 撤销账本的 `kind`（数字，不是图元的种类）；
  - 老的 lib/workpiece 和对着它的测试（`geometry.kinds()`）；
  - 画画内核；
  - 注释里「哪种类型」「一种类型」（是类型的意思）。

#### 要报的

- 出错的话里的 kind 也改了。比这些话的测试跟着改了 11 处，见 asset-workpiece、asset-workpiece-index-rule、catsup-file-format、catsup-file-door、catsup-file-save。
- 测试工具箱里的测试命令（asset-workpiece-kit 的 `addGeo` / `removeGeo` 等）参数还叫 `kind`。调它的地方几十处，和 shape 的 `kind: "guid"` 混在一起，这次没动，要不要改等统筹定。
- 文件里没有 kind 这个词，字节不变。

#### 钟

- 01:28 开工；
- 01:32 全套绿。
