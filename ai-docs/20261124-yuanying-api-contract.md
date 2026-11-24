# 契约：元婴的 API

> created 2026-11-24 by Claude Fable 5.2（Catsup统筹）。as-of 分支 foundation-1、第二十刀之后。**状态：草稿，等 user 逐块批。批之前不照它施工。**
> user 1.586：「我们现在专心干一件事，把api给定好，分写真相的，读真相的，和读derived data的，然后语法糖以后在管，这个不归元婴。」「但是语法糖也是需要我好好设计的而不是你随便乱加的，就是也要我approve，相当于以后我们的契约就是这个api」
> 每一行后面的记号：**现成** = 代码里已经是这样；**新** = 统筹新提的名字或者口，要你批；**拿掉** = 提议从契约里拿掉。
> 这一页以后是契约本身：加一个口、改一个名字，都先改这一页、你批了再做。

## 规矩【你定的】

1. 契约就是这一页的 API，分三块：写真相的、读真相的、读算出来的数据的。
2. 语法糖不归元婴，以后再管。
3. 语法糖也要你设计、你批，统筹和小弟不许随手加。

**什么算糖**【统筹的读法】：能用这一页的口拼出来的，都是糖。现在已有的十条上层命令（部件的七条、`asset.shallowCopy`、`part.makeUnique`、`asset.remapUsers`）照这个算法都是糖。它们已经在了，名字是你定过的，留着不动；以后新加的要你批。

## 第一块：写真相的

**只有一个口：名字加参数。** 糖在里面拿到的写法，和下面这些是同一组动作，一一对着。

### 怎么叫

| 口 | 意思 | |
|---|---|---|
| `do(name, args)` | 一条命令，一步落定 | 现成 |
| `begin(label)` | 开一个手势。里面：`preview(name, args)` 预演，`run(name, args)` 跑一条，`backTo(mark)` 回到记号，`commit()` 落定，`cancel()` 取消 | 现成 |
| `reopen()` | 把最上面那一步重新打开，换参数重跑 | 现成 |
| `history.undo`、`history.redo` | 撤销、重做。不在一步里跑、不进历史、不能预演 | 新（你批了：进元婴） |
| `gate` | 修改门：装一个函数，它说不让，算改过的写就写不了 | 现成 |

### 一样东西在不在

| 命令 | 意思 | |
|---|---|---|
| `asset.add(guid, type, properties?)` | 新建一样东西 | 现成 |
| `asset.remove(guids)` | 删。不连删；用着它的变成找不到 | 现成 |
| `asset.shallowCopy(pairs)` | 抄一份：property、geometry、说明都抄，**字节不抄** | 现成，现在标的是上层；提议改标底层（它就是写的面上的「抄」） |

### property（JSON）

| 命令 | 意思 | |
|---|---|---|
| `asset.setValues(guid, at, ids, values 或 value, by?, sub?)` | 照路放值。一批目标；一人一个值，或者一个值给全部 | 现成 |
| `asset.insertItems(guid, at, by, items, before?)` | 往带身份的清单里插几项 | 现成 |
| `asset.removeValues(guid, at, ids, by?, sub?)` | 照路删 | 现成 |

### geometry（一列一列 attribute）

现在这些只在写的面上，没有按名字叫的命令。**新提九条**：

| 命令 | 意思 | 对着现在的 |
|---|---|---|
| `geometry.addKind(guid, kind, count, attributes)` | 给一样东西加一种图元（点、角、面、边，或者自定义的），连同它的几列 | `addTable` |
| `geometry.removeKind(guid, kind)` | 拿掉一种图元 | `removeTable` |
| `geometry.addElements(guid, kind, count)` | 加几个图元。交回它们的行号 | `addRows` |
| `geometry.removeElements(guid, kind, rows)` | 删几个图元。别的图元的行号不变 | `removeRows` |
| `geometry.addAttribute(guid, kind, spec, values?)` | 加一列 | `addColumn` |
| `geometry.removeAttribute(guid, kind, name)` | 删一列 | `removeColumn` |
| `geometry.setValues(guid, kind, name, rows, values)` | 写一列里的几格 | `set` |
| `geometry.setHas(guid, kind, name, rows, has)` | 可以空着的列：把几格标成有 / 没有 | `setHas` |
| `geometry.setNote(guid, key, value)`、`geometry.removeNote(guid, key)` | 这样东西的几何的说明（比如单位） | `setTableNote` |

- 参数里有数的数组（行号、值）。登记册要加一种样子「一串数」。进门时抄一份，和 JSON 一样。
- **快的变体，只在命令里面用，没有按名字叫的形式**：`touch`。先说要碰哪几行，拿到整列直接写。现成。

### blob（字节）

| 命令 | 意思 | |
|---|---|---|
| `blob.set(guid, format, bytes)` | 放上或者整个换掉这样东西的字节 | 新。对着 `setBlob` |
| `blob.remove(guid)` | 拿掉 | 新 |

- **字节里面的改动不走这里。** 一张画里面怎么改，是画画内核自己的事；它在同一步里改，撤销带得回去，但这一步在历史里没有一条可以重放的命令。这是现在唯一不经命令的写。照实列在这里。

### 提议从契约里拿掉

- **直接写的手势**（开手势的时候要一张通行证，绕过命令直接叫写的面）。现成，但新的线里没有人用。它是第二个写的口。

## 第二块：读真相的

**三句保证，别的都不保证**：读到的是这一刻的样子；只读；下一次写之后作废，拿到的是不是底下那块内存本身不保证。

### 底层的读（和写一一对着）

| 口 | 意思 | |
|---|---|---|
| `has(guid)`、`guids()` | 在不在；有哪些 | 现成 |
| `find(guid, path)` | 照路读一个值。路和写用的是同一种；类型、戳、时刻也这样读 | 现成 |
| `kinds(guid)` | 它有哪几种图元 | 现成 |
| `table(guid, kind)` | 一种图元的表，只有读法：`count` 活着几个、`end` 行号到哪为止、`alive(row)`、`columns()`、`column(name)` 一整列、`has(name)` | 现成，但现在交出去的是读写共用的那个对象；要换成只有读法的 |
| `tableNotes(guid)` | 几何的说明 | 现成 |
| `blob(guid)` | 字节：`format`、`toBytes()` | 现成 |
| `doc(guid)` | 整份 JSON。等于 `find(guid, 空的路)` | 提议拿掉（它是糖） |

### 各层的解释

读的还是真相，但带着「这一格是什么意思」。每一种意思只有一处说。**哪些算契约、哪些算糖，要你定**；下面是统筹的分法。

| 口 | 它说的是什么 | 统筹的分法 |
|---|---|---|
| `eachRefIn(doc, f)` | 什么算一个引用 | 契约 |
| `partsOf(reader, owner)` | 什么算一个认得出的部件；认不出交回「认不出」 | 契约 |
| `effectiveProperty(reader, owner, part, asset, name)` | 覆盖怎么生效：部件盖了就用部件的，没盖用定义的 | 契约 |
| `walk(reader, root, onObject)` | 物体怎么展开出来 | 契约 |
| `walkAll`、`usesAt`、`inventory`、`orphans` | 上面几样拼出来的 | 糖 |

## 第三块：读算出来的数据的

### 建表的人用的

| 口 | 意思 | |
|---|---|---|
| `cursor(what)` → `take()`、`close()` | 开一本账。`what` 说要哪几样：JSON、表、字节。问到的时候自己取 | 现成的只记 JSON；表和字节是新的 |
| `onChanges(fn)` | 发布之后的通知。给没人来问、但必须自己动的 | 现成 |
| `tables.add({ name, loadBearing, rebuild, snapshot })` | 登记一张表：名字、承不承重、从头算、拍照 | 现成的只有名字和从头算；承重和拍照是新的 |
| `Derived` | 看护一张表的公共零件：问之前补账，坏了从头算 | 现成 |

### 读表的人用的

| 表 | 读法 | 承重 | |
|---|---|---|---|
| 谁摆着谁 | `places(owner)`、`placedBy(asset)`、`placeCount(owner, asset)`、`reaches(from, to)` | 是 | 现成 |
| 谁指着谁 | `uses(guid)`、`usedBy(guid)`、`userCount(guid)`、`closure(guid)` | 否 | 现成 |
| 改过的名单 | `dirty` | 是 | 现成 |
| 身份 → 那一项 | 没有自己的读法：它藏在「照路读」里，路上按身份找的那一步 | 是 | 现成 |
| 名单 | `tables.list()`：每张表叫什么、承不承重、坏没坏 | | 承重那一栏是新的 |
| 历史 | `canUndo()`、`canRedo()`、条目 | | 现成 |

## 开和存

不在三块里，但文档是从这里出生和落盘的。都是现成的，这一页不动它：进门检查（不开的、丢掉就能开的）→ 打开（要丢的逐条点名）→ 改没改过 → 钉一份要写的 → 写成之后回话。

## 要你定的（一次列齐）

1. **写的命令按什么分组。** 现在五条底层的都叫 `asset.*`。上面新提的用了 `geometry.*`、`blob.*`。要不要把三条 JSON 的也改成 `property.*`，变成四组（asset、property、geometry、blob），和词典里内容的分法对齐。改了，名字看得出写的是哪一种内容；不改，`asset.setValues` 和 `geometry.setValues` 并排，前一个看不出是写 property。
2. **几何的写要不要有按名字叫的命令**（上面那九条）。有了，底层的写就全了，乱写的测试也测得到几何；代价是参数里要带数的数组，预演时每帧抄一份。没有的话，几何只能由糖在里面写，外面和测试够不着。
3. **`kind` 这个词。** 一种图元，代码里一直叫 kind，Blender 叫 domain。`geometry.addKind` 还是 `geometry.addDomain`。
4. **`touch` 留不留在契约里。** 它是给热循环用的快路（比如雕刻）。留着，糖里面可以整列直接写；它交出去的是能写的整列，是存法露得最多的一处。
5. **直接写的手势拿掉。** 现在没人用。拿掉之后写真的只有一个口；画以后要接进来时，走字节里面那条路。
6. **`doc(guid)` 拿掉。** 它等于照空的路读。
7. **「各层的解释」那张表的分法**认不认。
8. **`asset.shallowCopy` 不抄字节。** 抄一张贴图，新的那一份没有图。这是以前定的做法，你确认一下是不是你要的。
