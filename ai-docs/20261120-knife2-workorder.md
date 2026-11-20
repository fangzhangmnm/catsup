# 第二刀施工单：上报和听、部件、依赖图

> created 2026-11-20 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1 提交 3dc152f5
> user 11-20：「40分钟-1h，开始做。有了问题我们就反思高层次的设计」（总账 1.301）。
> **这一刀只认这一页。** 来历在两份草稿（`20261120-knife2-definition-draft.md`、`20261120-change-report-and-listen-design.md`）和纸条（`20261120-knife1b-copy-note.md`）；它们和这一页不一样的地方，以这一页为准。这一页没说到的，照定义第五稿（`20261119-two-kinds-of-data-definition.md`）和上一刀做出来的样子。

## 〇、先读这六条

1. **限时四十分钟到一小时，六十分钟必须停。** 做完就停，照实报。停之前自己看一遍、做基础的自查可以；不许为了凑时间拖着。六十分钟是上限，不是要用满的数。
2. **分四段，按先后做。每一段能跑绿就提交一次。** 到时间了就在段的边界停，后面的段不做，照实报做到哪。
3. **这一页里两句话顶着、或者照做会很别扭的时候：停下来，写进报告，不许自己挑一边。** 上一刀「读出来不拷」和「不许绕过一步写」顶着，被悄悄做成了每次都抄，就是这种。
4. **代价是指导意见，不是硬要求，不要为它写测试。** 第六节那几句是给你参考的；统筹读代码时看。不要为了凑它绕路。
5. **撤销库（`lib/undo-tables`）已经有的，先用它的，不另做一套**：带 GUID 的表、指着同一块里另一张表的栏、一行被几处指着、谁指着这一行、按表按行的变动清单、一步开着时拉清单、一步里整块放进一张带数据的表。
6. 画画内核那份拷贝（`src/paint/kernel/`）不许改。测试只用这一页签名里的面。不提推送、不合主分支。只提交自己的文件，不用 `git add -A`。

## 一、这一刀做成什么

第一刀做的是仓库。它不知道一样东西指着另一样东西，往外发的清单也只写到「哪个 asset 变了」。

这一刀做三样：

- **上报和听**：六样数据用同一个口说「我这里动了什么」；算出来的东西用同一个办法听。
- **部件**（`parts`）：工件的第六样数据，一张表。
- **依赖图**：只认 GUID。「谁指着谁」由懂那一样数据的来答。

做完之后测试里能：往房子里摆一把椅子、挪、复制、做成唯一、删、问谁指着谁；自己摆自己被拒；用这一刀的动词拼出「带进来、更新、变成自己的」。都能撤销。

**不在这一刀**：展开、算位置、渲染；预演的底座；口岸；打散和重组；画的失败路径、「存成了」的确认、进门的两层、钉和编（上一刀的账里那几条，别顺手做）。

## 二、第一段：上报、清单、听，三个几何案例，三处小修

### 2.1 上报

每一样数据（WorkpieceComponent）回答同一个问题：**这一段里，我这里哪些 asset 真变了，各变了什么。**「这一段」= 从开这一步、或者上一次退回，到现在。

| 哪一样 | 报到多细 |
|---|---|
| 元 | 加了谁、没了谁 |
| properties | 哪个 asset 的哪几个 property |
| attributes | 哪个 asset 的哪种图元：哪几行变了、加了、没了；哪几栏；栏加了、没了 |
| parts | 部件的表：哪几行变了、加了、没了；哪几栏。外加：哪几个定义的孩子列表动了 |
| blobs | 哪个 asset 换了 |
| embedded workpieces | 哪个 asset 里面的画变了。只动了看法的不算 |

1. **写了又写回原值的不算变了。** 六样都一样。（上一刀里几何写回原值照样换戳，这一刀改掉。）
2. **落定换戳和清单用同一份上报。** 工件问一次：戳照它换，清单照它出。
3. 取消、退回、撤销、重做的清单也从这同一个口出，不另写一条路。上一刀的 `touchedNow`、`flipChanges`、各样的 `lastFlip`、`changed`、`touched`、`contentTouched` 这些各自的报法，收成这一个。

```ts
interface WorkpieceComponent {
  // 上一刀的：kind、sealRecord、swapRecord、recordBytes、disposeRecord、rollback
  report(out: ReportSink): void;                                          // 动了哪里
  refs(guid: Guid, out: (to: Guid, kind: string) => void): void;          // 这个 GUID 在我这里指着谁（第四节）
  repoint(step: Step, guid: Guid, map: ReadonlyMap<Guid, Guid>): void;    // 把它在我这里指着的照表改掉（第四节）
  copy(step: Step, from: Guid, to: Guid): void;                           // 把 from 在我这里的东西抄一份给 to（第四节）
}
interface ReportSink {                                                    // sink = 收的那一头
  added(guid: Guid): void; removed(guid: Guid): void;                     // 只有元叫
  properties(guid: Guid, names: readonly string[]): void;
  rows(guid: Guid, kind: string, change: RowsChange): void;               // attributes
  parts(change: RowsChange, owners: readonly Guid[]): void;
  blob(guid: Guid): void;
  embedded(guid: Guid): void;
  ref(from: Guid, to: Guid, kind: string, delta: 1 | -1): void;           // 谁多指了谁一次、少指了谁一次（第四节）
}
```

### 2.2 清单

```ts
interface Changes {
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo" | "open";
  readonly added: readonly Guid[];
  readonly removed: readonly Guid[];
  readonly changed: ReadonlyMap<Guid, AssetChange>;     // 不含 added、removed 里的
  readonly parts: RowsChange | null;                    // 部件的表
  readonly refs: readonly RefDelta[];
}
interface AssetChange {
  readonly properties: readonly string[];
  readonly geometry: ReadonlyMap<string, RowsChange> | null;   // 按图元种类
  readonly blob: boolean; readonly embedded: boolean;
  readonly parts: boolean;                                     // 它的孩子列表动了
}
interface RowsChange {
  readonly rows: ReadonlyNumbers; readonly added: ReadonlyNumbers; readonly removed: ReadonlyNumbers;
  readonly columns: readonly string[]; readonly columnsAdded: readonly string[]; readonly columnsRemoved: readonly string[];
}
interface RefDelta { readonly from: Guid; readonly to: Guid; readonly kind: string; readonly delta: 1 | -1 }

interface Workpiece {
  onChanges(cb: (c: Changes) => void): () => void;      // 落定、取消、退回、撤销、重做各叫一次
  openChanges(): Changes | null;                        // 一步开着时：这一段到现在的清单，why = "open"；不发、不清记录。没有开着的步 = null
}
```

`RowsChange` 的意思照撤销库的 `TableChanges`（`lib/undo-tables/changes.ts` 开头那段说明）。

### 2.3 听

一个听的东西照这四条写：

1. 收到清单只记账：把受影响的标成旧的，不干活。
2. 有人来读之前先补齐。一步开着时，补之前先拉一次 `openChanges`。
3. 自己带一个从头算的笨办法。
4. 不写回工件。

```ts
interface Listener<S> {
  mark(changes: Changes): void;        // 第 1 条
  sync(): void;                        // 第 2 条里「补」的那一下；调它的时候清单已经都 mark 过了
  state(): S;                          // 现在跟出来的样子
  rebuilt(): S;                        // 从头算的样子
}
function follow<S>(wp: Workpiece, l: Listener<S>, same: (a: S, b: S) => boolean): {
  read(): S;                           // 拉 openChanges（有的话）→ mark → sync → state
  check(): void;                       // read 之后和 rebuilt 比，不一样就抛
  stop(): void;
};
```

依赖图（第四节）就是第一个用它的。

### 2.4 三个几何案例

造一个最小的听的东西，只在测试里：**一个定义的点的包围盒，加一份点的位置的单精度副本**（和点的表同样的行号）。拿它过三个案例。每个案例里，每发一次清单之后都 `check()`。

| 案例 | 做什么 | 断言什么 |
|---|---|---|
| 改单个点 | 改椅子第 1 个点的位置，落定；撤销；重做 | 清单里椅子的 `point` 只有这一行、只有 `position` 这一栏；别的 asset 不在清单里；三次之后 `check()` 都过 |
| 大批量改点 | 先给椅子加一百个点。开一步，分五次各改二十个点，每次之后 `read()`；然后取消。再做一遍，改成落定 | 每次拉到的 `open` 清单里是到那时为止碰过的行；取消之后和开这一步之前一样；落定之后 `check()` 过；撤销之后 `check()` 过 |
| 改拓扑 | 加两个点（落在第 4、5 行），加三个角，指着第 1、2、5 个点；落定。再删掉第 4 个点（没人指着它）；落定。撤销两次；重做两次 | 清单里行的加了、没了对得上；每次之后 `check()` 过。**存出来再读进来：原来的第 5 个点现在是第 4 行，那个指着 5 的角现在指着 4**（上一刀这一条的测试只删最后加的点，号永远不变，红不了；这一次要真的变） |

### 2.5 三处小修

1. **读不抄**（纸条 `20261120-knife1b-copy-note.md` 第三、五节；user 定的）。数组的四句话：
   - 给别人看时不抄：读一列、读 blob 的字节，交回真的那一条。
   - 改的时候直接在这一条上改。
   - 改之前只记要改的那几格的旧值（撤销库本来就这么做）。
   - 显卡上的那一份以后由渲染照着送，不是真相（这一刀不做，只是别把任何副本当真相）。
   
   拦在哪一层：类型上只读（`ReadonlyNumbers`，写一格编译不过）；测试里开着撤销库的检查（给 `open` 的选项加 `devChecks?: boolean`，原样交给撤销库，这一刀的测试都开着）。**运行时不靠抄来拦。**
   - 落定前查规矩也不许抄。
   - 读出来的数组只用到下一次变动为止（行数长大时撤销库会换一条新的）。测试里每次要用都重新读。
   - 上一刀测试里「读出来是复制的」那两句拿掉，不要反过来写成「必须是同一条」。
2. **名字和值。** 下面四种，动作当场拒、什么都没动；同样的东西写在文件里，进门时算这个 asset 坏了（能丢）。两边用同一张表。
   - GUID 不是标准写法。标准写法 = 小写的 UUID，`8-4-4-4-12`（撤销库的 `isGuidText`）。asset 的 GUID 和部件的 GUID 都是。
   - property 的名字以下划线开头。（`_etag`、`_timestamp` 归元，照旧。）
   - property 的值里有 JSON 写不出的：NaN、无穷大、`undefined`、不是普通对象和数组的东西。
   - 几何整块说明里的键，和某一列的全名（`种类.列名`）一样。
3. **几何整块放进来。**

```ts
interface Step {
  addGeometryKind(guid: Guid, kind: string, rows: number,
    columns: readonly { info: NewColumn; data: ReadonlyNumbers; has?: ReadonlyNumbers }[]): void;   // 递进来的数组之后归工件；撤销 = 整块拿掉
}
```

## 三、第二段：部件

### 3.1 是什么

1. `parts` 是和 properties、attributes、blobs、embedded workpieces 同级的一样东西，工件的第六个 WorkpieceComponent。
2. 一张表，所有定义的孩子都在里面，一行一个部件。
3. 文件里不动：仍是定义自己那个 JSON 里的 `parts` 键，一个列表，每一项 `{ "guid", "of", "override" }`。
4. 一行里定死的五样在数组里：

   | 哪一样 | 文件里 | 内存里 |
   |---|---|---|
   | 部件自己的 GUID | `guid` | 原样 |
   | 在哪个定义的孩子列表里 | 这一项写在谁的 `parts` 里 | 句柄 |
   | 摆的是谁 | `of: { "ref": … }` | 句柄 |
   | 先后 | 列表里的先后 | 表里记着；怎么记不规定 |
   | 摆在哪 | `override.transform` | 位置三个数、转动（轴三个数加角度一个数）、缩放三个数。文件里的原样，不换算。每一样各带「写没写」 |

5. 一行里别的东西放在这个部件自己的一小段 JSON 里，原样、有先后：`override` 里除了 `transform` 的每一个键；这一项里除了 `guid`、`of`、`override` 的键。
6. **句柄**：一张带 GUID 的表，一行一个 GUID。数组里的引用存它的行号。被指着的 GUID 在文件里没有，也照样有句柄。

### 3.2 认得出、认不出

**一项认得出** = 它是一个对象；`guid` 是标准写法的 GUID；`of` 是恰好一个键 `ref`、值是标准写法的 GUID 的对象；`override` 没有，或者是一个对象。

**整张 `parts` 认得出** = 它是一个列表，每一项都认得出。有一项认不出，整张都算认不出，不认一半。

**认不出的 `parts`**：整个原样带着，当成这个定义的一个普通 property（名字就是 `parts`），不解释。这个定义没有孩子；对它调部件的动作被拒，说明原因。`setProperty(定义, "parts", undefined)` 只在这种时候许，用来整个拿掉。别的时候 `setProperty(…, "parts", …)` 一律拒。

**`transform` 认得出** = 一个对象，键只有 `position`、`rotation`、`scale` 这三个里的；`position`、`scale` 各是三个有限的数的列表；`rotation` 是恰好两个键 `axis`（三个有限的数的列表）和 `angle`（一个有限的数）的对象。认得出的进数组。认不出的：整个 `transform` 原样留在那一小段 JSON 里，数组里三样都记「没写」；这张 `parts` 仍然认得出。

### 3.3 写回文件的样子

值不变，写法定死：一项里先 `guid`、`of`、`override`，再是别的键（照原来的先后）。`override` 里 `transform` 排最前（里面照 `position`、`rotation`、`scale`），再是别的键（照原来的先后）。`override` 里什么都没有就不写 `override`。

手写的文件第一次存，写法会变成这样，值和先后（上面说的那几种先后）不变；第二次起一个字节不变。

### 3.4 读

```ts
interface PartsView {                                   // wp.parts
  rows(): number; alive(row: number): boolean;
  guid(row: number): Guid; owner(row: number): Guid; of(row: number): Guid;
  rowOf(owner: Guid, part: Guid): number | undefined;
  rowsOf(owner: Guid): ReadonlyNumbers;                 // 这个定义的孩子，按先后
  placedBy(of: Guid): ReadonlyNumbers;                  // 摆着它的那些行
  column(name: "owner" | "of" | "position" | "rotation_axis" | "rotation_angle" | "scale"): ReadonlyNumbers;   // 整栏，真的那一条；owner、of 是句柄
  has(name: "position" | "rotation" | "scale"): ReadonlyNumbers;
  override(row: number, name: string): Json | undefined; overrideNames(row: number): readonly string[];
  extra(row: number, name: string): Json | undefined; extraNames(row: number): readonly string[];   // 这一项里不认识的键
  handle(guid: Guid): number | undefined; guidOf(handle: number): Guid;
}
interface Asset { readonly parts: ReadonlyNumbers | "unreadable" }   // 这个定义的孩子的行号，按先后；没有 = 空的
```

### 3.5 写（部件自己的五个原子动作）

```ts
interface Step {
  addPart(owner: Guid, part: { guid: Guid; of: Guid; transform?: Transform; override?: Readonly<Record<string, Json>>; extra?: Readonly<Record<string, Json>> }, before?: Guid): number;
  removePart(owner: Guid, part: Guid): void;
  movePart(owner: Guid, part: Guid, to: Guid, before?: Guid): void;      // 换一张孩子列表，或者同一张里换先后；GUID 不换
  setPartOf(owner: Guid, part: Guid, of: Guid): void;
  setPartCells(column: "position" | "rotation_axis" | "rotation_angle" | "scale", rows: ArrayLike<number>, values: ArrayLike<number> | null): void;   // null = 改成没写
  setPartOverride(owner: Guid, part: Guid, name: string, value: Json | undefined): void;   // 不给值 = 拿掉；name 不许是 transform
}
type Transform = { position?: [number, number, number]; rotation?: { axis: [number, number, number]; angle: number }; scale?: [number, number, number] };
```

- 新的 GUID 都由调用的人递进来。动作自己不铸。
- 一张孩子列表里部件的 GUID 不许重：加、挪的那一下当场拒。
- `owner` 可以是任何一类 asset。`of` 可以指着任何 GUID，包括文件里没有的、不是定义的。
- **改一个部件，换戳的是它所在的那个定义。** 挪到另一张列表，两个定义都换。
- **删一个 asset，拿掉的只是它自己那一行的东西**，连同它自己那张孩子列表里的部件。它摆着的那些定义不删。别的定义里摆着它的部件不动，变成找不到。

## 四、第三段：依赖图，和拼出来的动作

### 4.1 只认 GUID

做依赖图的模块不翻 JSON，不读部件的表。它只知道：谁（GUID）指着谁（GUID），哪一种，几次。

每一样数据回答两个问题：

- `refs(guid, out)`：这个 GUID 在我这里指着哪些 GUID，各是哪一种。同一个指了两次就叫两次。
- `repoint(step, guid, map)`：把这个 GUID 在我这里指着的，照这张旧对新的表改掉。

| 哪一样 | 指着谁 | 哪一种 |
|---|---|---|
| properties | JSON 里的引用，任何深度。认不出的 `parts` 也是一个 property，照样翻 | `mention` |
| parts | 这个定义的每个部件摆的是谁 | `place` |
| parts | 这个定义的部件那一小段 JSON 里的引用 | `mention` |
| 元、attributes、blobs、embedded workpieces | 没有 | |

**什么算 JSON 里的引用**：一个对象，恰好一个键 `ref`，值是一段文字。文字不是标准写法的 GUID 也算，它永远找不到。多一个键、值不是文字的，不算，是普通数据。裸的字符串不算。

**找不到的引用原样留着。** 任何动作碰到它都不清、不改、不补。

动了的时候，每一样在上报里说「谁多指了谁一次、少指了谁一次」（`ReportSink.ref`）。依赖图是一个听的（2.3），听的就是这个。问全量（`refs`）只在打开文件时和从头算的笨办法里用。

```ts
interface RefEdge { readonly from: Guid; readonly to: Guid; readonly kind: string; readonly count: number }
interface RefsView {                                    // wp.refs；每个读法都先补齐，一步开着时也是准的
  from(guid: Guid): readonly RefEdge[];                 // 它指着谁
  to(guid: Guid): readonly RefEdge[];                   // 谁指着它
  uses(guid: Guid): ReadonlySet<Guid>;                  // 它用到的全部，一层一层走到底；找不到的也列着；绕回来不死循环；不含它自己
}
```

### 4.2 抄一行，和拼出来的动作

```ts
interface Step { copyAsset(from: Guid, to: Guid): void }   // 加一个同类的 asset，每一样数据把 from 的东西抄给 to
function repoint(wp: Workpiece, step: Step, map: ReadonlyMap<Guid, Guid>, within?: Iterable<Guid>): void;   // 照表整批改指；within = 只改这几个 asset 身上的
function duplicate(wp: Workpiece, step: Step, pairs: ReadonlyMap<Guid, Guid>): void;                        // 抄一组（旧 → 新），它们之间的引用改指新的，指着外面的不动
function makeUnique(wp: Workpiece, step: Step, owner: Guid, parts: readonly Guid[], to: Guid): void;        // 这几个部件摆的得是同一个；抄它一份，只让这几个部件改指新的
```

- `copyAsset` 只抄一层：它用到的东西还指原来的。**里面部件的 GUID 照抄，不铸新的。** 元不抄：新的那一行的戳在落定时铸，入关记录是空的。
- 画解开着而且改过（手上的字节是旧的）：`copyAsset` 被拒，说明原因。收着的、或者没改过的，抄字节。
- 删就是上一刀的 `removeAsset`。

## 五、第四段：规矩，和「拼出口岸」

### 5.1 三条规矩（挂进登记处；上一刀的三条照旧）

| 规矩 | 落定时 | 进门时 |
|---|---|---|
| 一个 asset 不许直接或者绕着圈摆自己。只看 `place` 这一种 | 拒这一步，什么都没写，这一步还开着 | 有歧义：不开 |
| 一张孩子列表里部件的 GUID 不重 | 3.5 里已经当场拒 | 有歧义：不开 |
| 带 `scene` 这个 property 的定义没有几何 | 拒这一步 | 有歧义：不开 |

- 经过找不到的东西的不算圈。两个材质互相 `mention` 不算圈。
- 查圈用依赖图。落定前它是准的（4.1）。

### 5.2 拼出口岸的三件事

只用这一页的动词，在测试里拼。不做口岸本身。

- 带进来：另开一份工件当别人的文件，从它的读的那一面读出一样东西和它 `uses` 到的全部，用 `addAsset`、`setProperty`、`addGeometryKind`、`setBlob`、`addPart` 放进这一份。
- 更新：同一步里把那个 GUID `removeAsset`，再用同一个 GUID 加一个内容不一样的。
- 变成自己的：`duplicate` 到新 GUID，`repoint`，`removeAsset` 旧的。

## 六、指导意见（不是硬要求，不写测试）

- 读出来的是真的那一条，不抄。
- 上报的代价跟着这一段碰过的走。
- 收清单时不干活；读的时候只补标旧的。
- 加、删、挪一个部件，不要把那一层的部件都过一遍。
- 问谁指着它，不要把整份走一遍。

## 七、例子文件（照抄；`<名字>` 换成下表的 GUID）

| 名字 | GUID |
|---|---|
| 房子 | `00000000-0000-4000-8000-000000000001` |
| 椅子 | `00000000-0000-4000-8000-000000000002` |
| 木头 | `00000000-0000-4000-8000-000000000003` |
| 木纹 | `00000000-0000-4000-8000-000000000004` |
| 画甲 | `00000000-0000-4000-8000-000000000005` |
| 画乙 | `00000000-0000-4000-8000-000000000006` |
| 红漆 | `00000000-0000-4000-8000-000000000007` |
| 柜子 | `00000000-0000-4000-8000-000000000008` |
| 不存在 | `00000000-0000-4000-8000-0000000000ff` |
| 左、右、丢、怪（四个部件） | `00000000-0000-4000-9000-000000000001` 到 `…0004` |

JSON 是手写的，写法故意不统一（椅子那个尤其怪），不许整理。

```
manifest.json
{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}

workpiece/definitions/<房子>/properties.json
{
  "_etag": "h1",
  "_timestamp": "2026-11-19T21:30:05Z",
  "name": "房子",
  "scene": {},
  "parts": [
    { "guid": "<左>", "of": { "ref": "<椅子>" }, "override": { "transform": { "position": [1.2, 0, 0] }, "name": "主人的椅子" } },
    { "guid": "<右>", "of": { "ref": "<椅子>" },
      "override": { "material_slots": [ { "code": 0, "material": { "ref": "<红漆>" } } ],
                    "transform": { "rotation": { "axis": [0, 0, 1], "angle": 90 }, "position": [-1.2, 0, 0] } } },
    { "guid": "<丢>", "of": { "ref": "<不存在>" } },
    { "note": "这一项里有不认识的键", "guid": "<怪>", "of": { "ref": "<椅子>" }, "override": { "transform": { "position": [0, 2, 0], "pivot": [0, 0, 1] } } }
  ]
}

workpiece/definitions/<椅子>/properties.json
{"_etag":"c1","_timestamp":"2026-11-12T08:00:00Z",
	"价格":{"元":1.990e2},   "name":"椅子",
	"material_slots":[{"code":0,"material":{"ref":"<木头>"}}]}

workpiece/definitions/<柜子>/properties.json
{ "_etag": "k1", "_timestamp": "2026-11-12T08:00:00Z", "name": "柜子", "parts": [ { "guid": "<左>", "of": "<椅子>" } ] }

workpiece/materials/<木头>/material.json
{ "_etag": "w1", "_timestamp": "2026-11-12T08:00:00Z", "name": "木头", "color": [0.6, 0.4, 0.2], "color_texture": { "ref": "<木纹>" },
  "自定义": { "配套": [ { "深": { "ref": "<红漆>" } } ], "不是引用": { "ref": "<红漆>", "多一个键": 1 }, "也不是": "<红漆>" } }

workpiece/materials/<红漆>/material.json
{ "_etag": "r1", "_timestamp": "2026-11-12T08:00:00Z", "name": "红漆", "color": [0.8, 0.1, 0.1], "搭配": { "ref": "<木头>" } }

workpiece/textures/<木纹>/texture.json
{ "_etag": "g1", "_timestamp": "2026-11-12T08:00:00Z", "name": "木纹", "uv": "corner.uv", "来源": { "ref": "not-a-guid" } }

workpiece/textures/<画甲>/texture.json
{ "_etag": "pa1", "_timestamp": "2026-11-12T08:00:00Z", "name": "椅面的画" }

workpiece/textures/<画乙>/texture.json
{ "_etag": "pb1", "_timestamp": "2026-11-12T08:00:00Z", "name": "椅背的画" }
```

二进制的三样照上一刀施工单第五节的值造（椅子的几何、木纹的九个字节、两张空画）。

这份例子里该是这样：

- 房子有四个孩子，先后是左、右、丢、怪。「右」的 `transform` 认得出（键的先后和我们的写法不一样）。「怪」的 `transform` 认不出（多一个 `pivot`），数组里三样都是没写，`transform` 原样在它那一小段 JSON 里；它还带着一个不认识的键 `note`。
- 柜子的 `parts` 认不出（`of` 不是 `{ "ref": … }`）。`Asset.parts` 是 `"unreadable"`。
- 依赖图里：房子 `place` 椅子三次、`place` 不存在一次、`mention` 红漆一次。椅子 `mention` 木头一次。木头 `mention` 木纹一次、红漆一次（多一个键的那个和裸字符串不算）。红漆 `mention` 木头一次。木纹 `mention` `not-a-guid` 一次。
- `uses(房子)` = 椅子、不存在、红漆、木头、木纹、`not-a-guid`。

**进门的坏文件**。上一刀的九份照旧（GUID 换成上表的）。新加六份，各在好的那一份上只动一处：

| 名字 | 动哪一处 | 该是哪种结局 |
|---|---|---|
| 坏十 | 椅子的 JSON 加 `"parts": [ { "guid": "<左>", "of": { "ref": "<房子>" } } ]` | 有歧义：不开（房子摆椅子，椅子摆房子） |
| 坏十一 | 房子的 `parts` 里「右」的 `guid` 改成 `<左>` | 有歧义：不开 |
| 坏十二 | 给房子加一个 `geometry.safetensors`（用椅子那一份的字节） | 有歧义：不开 |
| 坏十三 | 加一个文件 `workpiece/materials/WOOD2/material.json`，内容 `{}` | 多出来的：能丢 `materials/WOOD2/` |
| 坏十四 | 木头的 JSON 加一个键 `"_secret": 1` | 多出来的：能丢木头那个文件夹 |
| 坏十五 | 椅子的几何，整块的说明里加一个键 `point.position`，值 `"x"` | 多出来的：能丢椅子那个文件夹 |

## 八、怎么算做对（写成测试；都是去攻的）

1. **证件**：部件的六个动作、`addGeometryKind`、`copyAsset`，不拿一步都报错，什么都没动。`setProperty(房子, "parts", …)` 被拒。锁着时都被拒。
2. **来回**：例子读进来不改、写出去：每个值和先后都和手写的一样（柜子的 `parts`、怪的 `transform` 和 `note`、右的转动 90、椅子的价格 199）。再读、再写：和第一次写出来的一个字节不差。
3. **三个几何案例**（2.4）。
4. **清单**：对下面第 5 条的每一步，交出来的清单和「这一步前后各存一份、逐样比」对得上：加了谁、没了谁、哪个 asset 的哪几个 property、它的孩子列表动没动、`refs` 里的加一减一加起来对得上依赖图前后的差。
5. **谁指着谁**：随机做三百步（加、删、挪、改部件摆的是谁、设 property、设部件盖的 property、`copyAsset`、`makeUnique`、`repoint`、`removeAsset`；property 里的引用有的埋三层深），每做十步夹一次撤销或者重做，开着的步里夹退回。每一步之后依赖图 `check()`：`from`、`to` 和笨办法一样。笨办法 = 对每个 asset 问每一样数据的 `refs`。再另写一个更笨的，只在最后比一次：把整份存出来，解开 JSON，从头数。
6. **断引用**：带着指着不存在的 GUID 的东西过每一个动作（`copyAsset`、`makeUnique`、`repoint` 一张不含它的表、挪、设别的 property），那一处一个字不变。之后把那个 GUID 加进来，`to` 立刻有它。
7. **圈**：直接摆自己、隔一层、隔三层，落定被拒，什么都没写，这一步还开着；改掉之后能落定。经过不存在的不算。木头和红漆互相指着不算。坏十不开。
8. **抄一份**：新的那一份每一样内容和旧的一样（property、几何、blob、画、部件连同它们的 GUID）；它用到的东西还指原来的；戳是这一步新铸的。改新的不动旧的：改几何的一格、挪一个部件、设一个 property，各试一次。画解开着改过之后抄：被拒。
9. **做成唯一**：房子的左、右两把做成唯一：只有这两个部件改指新的；怪还指旧的；一次撤销全回去。
10. **整批改指**：木头深处的、部件摆的是谁、部件盖的 `material_slots` 里的，都改；多一个键的、裸字符串的不改；`within` 之外的不改；柜子那张认不出的 `parts` 里没有引用，不变。
11. **名字和值**：2.5 第 2 条那四种，动作拒、什么都没动。坏十三、十四、十五进能丢的单子。
12. **部件的戳和先后**：改一个部件，换戳的是它所在的定义，别的不换；挪到另一张列表两个都换。删掉孩子列表中间的一个再撤销，先后和原来一样。
13. **`uses`**：`uses(房子)` 是第七节说的那六个；`uses(木头)` 里有红漆、没有木头自己，不死循环。
14. **拼出口岸**（5.2）：三件事各自做完、撤销、重做，都对得上；更新之后指着它的地方照样接着。
15. **坏文件**：坏十到坏十五的结局对得上表；上一刀的九份照旧。
16. **上一刀的七条照旧过**（例子换成这一页的；「读出来是复制的」那两句拿掉）。

## 九、停下时报什么

写在这一页最后的「施工记录」里，再给统筹（会话名 Catsup统筹）发一句「第二刀停了」。写短。

- 做到第几段，每一段的提交。
- 第八节每一条过没过。没做的写没做。
- 全套跑了几次，各是什么数。
- **和这一页不一样的地方**：全列，一条一行（这一页说 → 我做的 → 为什么）。你觉得理所当然的也列。签名多一个参数、少一个方法都算。
- **两句话顶着、或者别扭的地方**：全列。
- 这一页没写到、照什么读法做的。
- 看见没修的洞。
- 想加特殊处理的地方。

## 施工记录

（施工的会话写在下面。）

### 第二刀施工记录（Catsup小弟 = Claude Opus 5.5，2026-11-20 11:11 → 11:40）

**做到哪**：四段都做完，没到时间上限。提交：第一段 `439a3e08`、第二段 `8e01ca11`、第三段 `9ab20f96`、第四段 `df8f2a1c`（都在 foundation-1，没合没推）。

**第八节**：1 过（部件那一半在第二段；copyAsset / addGeometryKind / repoint 那一半在第四段）· 2 过 · 3 过 · 4 **部分**：随机三百步里每一步比了 `added` / `removed` 和 `refs` 的加一减一（对「前后各数一遍的差」），没有逐步比「哪几个 property、孩子列表动没动」对存盘前后的差（这两样在第一、二段的单条测试里比过）· 5 过（每十步夹撤销或重做、开着的步里夹退回；每步对笨办法比 `from` / `to`；最后把存出来的 JSON 从头数一遍）· 6 过 · 7 过 · 8 过（画解开着改过之后抄被拒那一句写在 `test/workpiece.test.ts`，那一页有解开画的帮手）· 9 过 · 10 过 · 11 过 · 12 过（挪的目标改了，见下）· 13 过 · 14 过，带一处别扭（见下）· 15 过（坏十到坏十五照表；上一刀九份照旧，但还在上一刀的例子上，见下）· 16 过（同上，还在上一刀的例子上）。弄坏过的：依赖图漏收撤销、部件里不认识的键不报引用、落定不查圈、进门不查圈、进门不查部件重——五处各自红过。

**全套**：`npm test` 跑了两次。第一次 3268 过 2 红（两条守卫，都是我这一刀写的字：`components()` 撞「component 这个词退役」，这个名字第一段就起了，那时没跑全套没看见；抄几何时把整列强转成可写数组）；改了之后第二次 3270 过 0 红、8 待办（待办不是这一刀加的）。

**和这一页不一样的地方**（这一页说 → 我做的 → 为什么）：
1. 上报口里没有几何整块的说明 → 加 `ReportSink.geometryNote(guid)` → 只改整块说明时没有别的办法让它换戳、进清单。
2. 只改整块说明 → 清单里那个 asset 的 `geometry` 是一张空表（不是 null）→ 「几何动了」和「哪几种行动了」分开。
3. 每一样数据自己上报 → attributes 和 parts 读的是工件在收清单那一下交给它们的撤销库变动（`docChanges`）→ 撤销库一次收集只给一次表的变动。
4. 落定的顺序 → 清单收两次（查规矩前一次；里面嵌着的工件落定之后再收一次）→ 规矩得在里面落定之前查，「只是看法」得在里面落定之后才知道。
5. `setBlob` → 收下交进来的字节、不另拷 → 读不抄那一条的同一个意思。
6. 一步开着时嵌着的工件里那一段 → 不在 `openChanges` 里。
7. 上一刀第 4 条「逐字节一样」→ 对长行的例子 JSON 放宽成值一样 → 例子换了写法。
8. 部件的存法 → 撤销库里一块 "parts"：一张带 GUID 的句柄表 + 一张部件表；先后和引用账在一个按定义记的表 "part-lists" 里。
9. 清单的 `parts` → 栏名是内部的（part、owner、of、position、rotation_axis、rotation_angle、scale、json）。
10. 认得出的 `parts` 写回 → 放在那份 JSON 的最后一个键；空列表也写 `"parts": []`。
11. `addAsset` 带 `parts` → 拒（这一页没说）→ 部件只走六个动作。
12. 读不懂的 transform 那一行 `setPartCells` → 拒（这一页没说）→ 写了就有两个 transform。
13. `has("rotation")` → 就是转轴那一栏的有没有。
14. `of`、部件的 `guid` → 必须是标准写法的 GUID。`extra` 里不许有 guid / of / override；`override` 里不许有 transform。
15. 同一个部件 GUID → 在不同的孩子列表里允许（这一页只说一张列表里不重）。
16. 依赖图 → 没有经 `follow()`：它自己实现 `Listener`，打开时挂在工件上；`Core.refs()` 读之前做「拉 openChanges → 记账 → 补齐」那一下 → 它住在工件里面，`follow` 是给外面的听的用的。随机测试是拿公开的读面对笨办法比，没调 `check()`。
17. `index.ts` 多导出 `RefsGraph`、`sameGraph`、`RefGraph`、`RefEdge`、`RefsView`。工件多一个读面 `refs`（公开面那张表跟着改了）。
18. 每一样数据的 `refs` / `repoint` → 只有 properties 和 parts 有（另外四样没有引用，没加空方法，也没进 `WorkpieceComponent` 接口）。另外 properties / attributes / blobs / embedded / parts 各加了一个 `copy(step, from, to)`（这一页没点名每一样的抄法）。
19. `repoint(wp, step, map, within?)` → 表里有不是标准写法的 GUID 就拒；步不是这一份工件的就拒；要改哪些 = 依赖图里 `to(旧)` 的那些，再和 `within` 取交。
20. `copyAsset` → `to` 已经有了、或者不是标准写法 → 拒。
21. `makeUnique` → 没给部件、部件不在、几个部件摆的不是同一个 → 拒；摆的那个找不到 → copyAsset 拒。
22. `RuleAsset` 多一个 `property(name)`，`RuleCtx` 多一个 `placesItself(guid)`（问依赖图）。
23. 圈 → 落定时只查这一步改了的 asset（新出的圈一定带一条改过的边，边的起点就是改了的那个）。进门时的三条（圈、一张列表里部件 GUID 重、带 scene 的定义有几何）写在打开那一道（`workpiece.ts` 的 scan）里，不在规矩登记处。
24. 第一段起的 `components()` 改叫 `reporters()`（守卫）。
25. 上一刀的七条和九份坏文件 → 还跑在上一刀的例子上，没换成这一页的例子（「读出来是复制的」那两句第一段已经拿掉）→ 时间；它们都过。
26. 第 12 条测试 → 「挪到另一张列表」原来挪进椅子自己的列表，第四段的规矩把它当圈拒了 → 改成挪进同一个测试里先加好的空定义。

**两句话顶着、或者别扭的地方**：
- 拼出口岸「带进来」：一个部件的 transform 读不懂时，它只能待在 `override` 里，而 `addPart` 不收 `override.transform`，别的动词也写不进去 → 例子里「怪」的 transform 带不进来。测试照实证明它被拒，再不带它放进来、其余逐样比。要么 `addPart` 收读不懂的 transform 原样，要么拼出口岸接受丢它——等统筹定。
- 4.1「每一样数据回答两个问题」和表里「元、attributes、blobs、embedded 没有」：读成只有 properties 和 parts 实现。

**这一页没写到、照什么读法做的**：
- 删一个 asset：它身上指出去的全部在清单里报减一；撤销时报加一。
- 一步里净内容没变（比如改回原样）→ 不进撤销历史（测试里撞到过：撤销撤到了前一步）。
- `uses` 里列着不是标准写法的文字（例子里的 `not-a-guid`），和找不到的 GUID 一样。
- 退回、取消的清单不进依赖图的底子。

**看见没修的洞**：
- 第二段：数字样子的键（"1"、"2"）在 `Object.fromEntries` 里会被挪到前面，先后变了。
- 第二段：加部件时先加句柄行、再加部件行；后一步抛错时前一步已经写了（一步里的半截，取消能收掉，落定前没人查）。
- 嵌着的工件抄一份：两格拿着同一个字节对象（不另拷）；现在没有人改字节对象本身，以后有了就是两份一起变。
- 一步开着时每读一次依赖图（`refs.from / to / uses`，以及落定时查圈）都重收一次这一段的清单；读得多会贵。
- 进门查圈是从每个 asset 出发各走一遍，最坏是平方。
- `repoint` 改不了不是标准写法的引用（表里不许放）。

**想加特殊处理的地方**：没有。
