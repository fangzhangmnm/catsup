# 第二刀的定义（草稿）：部件，和管引用的模块

> created 2026-11-20 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1 提交 3dc152f5
> 这是给 user 看的草稿。user 说开之前不发施工的会话。看过之后：定了的并进定义（`20261119-two-kinds-of-data-definition.md`），再写施工单（带例子文件）。
> 先读的两页：纸条 `20261120-knife1b-copy-note.md`；总账 1.280 到 1.290、2.297 到 2.305。
> 标着【你定的】的是 user 的话；标着【提议】的是统筹写的，没点头不算数。

## 大局

第一刀做的是仓库：能放、能改、能撤销、能进门、能存。它不知道一样东西指着另一样东西。

第二刀做两样，一起做：

1. **部件**（`parts`）成为工件里和 property 同级的一样东西【你定的 1.282、1.289】。一张表，放着所有定义的孩子。
2. **管引用的模块**：谁指着谁；照对照表整批改指；复制一组并改指。

做完之后，测试里可以：往房子里摆一把椅子；复制椅子；把三把椅子做成唯一的；删掉木头之后问谁还指着它；自己摆自己会被拒。都能撤销。**还看不到画面**，那是第三刀。

不在这一刀的：展开和算位置（第三刀）；预演的底座（专门一刀）；带进来、把 replica 变成自己的、对 replica 做成唯一（口岸）；打散和重组；指着部件的引用。

## 要你定的（都按提议写在下面了）

**文件上的**

1. 【你定的 1.296】**GUID 的写法 = 小写的标准 UUID**（`8-4-4-4-12` 那种）。撤销库的表本来就只收这种；它当文件夹名是安全的（没有 `..`、斜杠、只差大小写的）。上一刀的例子里用的 `HOUSE`、`CHAIR` 这种短名字要换掉。
2. 【你定的 1.296】**什么算引用**：一个对象，恰好一个键 `ref`，值是一段文字。多一个键、值不是文字的，不算，是普通数据。文字不是标准写法的 GUID 也算引用，只是永远找不到，而且看得见（攻击之后改的：手写错一个 GUID，不该悄悄变成「不是引用」）。
3. （到时候看）**`parts` 认不出时**：照第一节第 15 条（认识的 property 值的形状不对：原样带着、不解释）。整个 `parts` 要么全认出来，要么整个原样带着；不认一半。原样带着的那个定义，部件的动作被拒，说明原因。

**内存里的**

4. **先进数组的只有五样**：部件自己的 GUID、它在哪个定义的孩子列表里、摆的是谁、在列表里的先后、摆在哪。层、藏、锁、名字、材质槽、自定义的，先留在每个部件自己的一小段 JSON 里。以后哪一样有了热的循环再搬进数组，搬不改文件。
5. 【你定的 1.296】**转动在内存里照文件原样放**（一根轴加一个角度），不换成别的表示。换了再换回来，数会差最后一位，读进来再写出去就不是一个字节不变了。

**动作**

6. **部件有自己的五个原子动作**：加部件、删部件、挪部件、改摆的是谁和摆在哪、设部件盖的一个 property。加上原来的十一个，一共十六个。「设一个 property」不能再设 `parts`。
7. **整块放进来，由管那一样的自己收**，不做成「加一个 asset 时带一包内容」（你 1.291 让再想之后改的）。这一刀只新加一个：几何整块放进一种图元，连同它的行和数据。
8. **新的 GUID 由调用的人递进来，写在命令的参数里**，动作自己不铸。这样预演每一帧重跑得到的是同一个 GUID，命令也能照原样重放。
9. **复制一份、做成唯一时，里面部件的身份不动**。这一条不是新提议，早定过（你 1.296 提醒的；原话在总账 1.126、1.197、1.227、1.252，结论在 2.223）：
   - 重铸的是这一样东西自己的 GUID。它里面的部件，身份一直是原来的那个。
   - 为什么：一个物体的身份是一条部件路径（从外到里的几个部件）。里面的部件一换身份，按路径认的东西就认不回来。以前的实现在这里错过两次（第四节第 47 条的 T17、T31）。
   - 只抄一层：这一样归你了，它用到的东西还指原来的。没有深的，要深就人一层一层做。
   - 不留痕迹：不记是从谁抄来的。
   - 做成唯一分两处：场景里只断选中的那几个部件；海关窗口里的叫 unlink，影响全部。后一种在口岸那一刀。

**上一刀留下的**

10. 读不复制（你定了）。名字和值的检查。变动清单细到哪个 property、哪几行、哪些引用换了指着谁。

## 一、部件

### 是什么

1. `parts` 是和 properties、attributes、blobs、embedded workpieces 同级的一样东西，工件的第六个 WorkpieceComponent。【你定的 1.282】
2. 它是一张表，所有定义的孩子都在里面，一行一个部件。
3. 在文件里它不动：仍是定义自己那个 JSON 里的 `parts` 键，一个列表，每一项 `{ "guid", "of", "override" }`。【你 1.259 倾向不动】
4. 一行里定死的五样在数组里：

   | 哪一样 | 文件里 | 内存里 |
   |---|---|---|
   | 部件自己的 GUID | `guid` | 原样 |
   | 在哪个定义的孩子列表里 | 这一项写在谁的 `parts` 里 | 句柄 |
   | 摆的是谁 | `of: { "ref": … }` | 句柄 |
   | 先后 | 列表里的先后 | 表里记着，怎么记不规定 |
   | 摆在哪 | `override.transform` | 位置三个数、转动（轴三个数加角度一个数）、缩放三个数，文件里的原样；每一样各带「写没写」 |

5. 一行里别的东西，放在这个部件自己的一小段 JSON 里，原样、有先后：`override` 里除了 `transform` 的每一个键；这一项里程序不认识的键。
6. `override.transform` 的形状认不出时（多了不认识的键、数的个数不对、不是数）：整个 `transform` 原样留在那一小段 JSON 里，数组里记「没写」。不解释，不改，写回去照原样。
7. **句柄**：一张表，一行一个 GUID。数组里的引用存的是这张表里的行号。被指着的 GUID 在文件里没有（找不到）也照样有句柄，GUID 原样留着、原样写回。【你定的 1.254】
8. 读进来再写出去，我们自己写的文件一个字节不变。

### 规矩

| 规矩 | 落定时 | 进门时 |
|---|---|---|
| 一张孩子列表里部件的 GUID 不重 | 加的那一下当场拒 | 有歧义：不开 |
| 一个定义不许直接或者绕着圈摆自己 | 拒这一步 | 有歧义：不开【你定的 1.286】 |
| 带 `scene` 的定义没有几何 | 拒这一步 | 有歧义：不开 |

- 圈只看「摆」这一种指向（部件的 `of`），不看别的引用。两个材质的自定义 property 互相指着不算圈。
- 经过一个找不到的东西的不算圈。
- 部件摆的是一个材质：不拒。种类不对，以后显示成摆不出来。【例子三】

### 读

```ts
interface PartsView {                                   // wp.parts
  rows(): number; alive(row: number): boolean;
  guid(row: number): Guid;                              // 部件自己的
  owner(row: number): Guid;                             // 在谁的孩子列表里
  of(row: number): Guid;                                // 摆的是谁（可以找不到）
  rowOf(owner: Guid, part: Guid): number | undefined;
  rowsOf(owner: Guid): ReadonlyNumbers;                 // 这个定义的孩子，按先后
  placedBy(of: Guid): ReadonlyNumbers;                  // 摆着它的那些行
  column(name: "owner" | "of" | "position" | "rotation_axis" | "rotation_angle" | "scale"): ReadonlyNumbers;   // 整栏，真的那一条
  has(name: "position" | "rotation" | "scale"): ReadonlyNumbers;
  override(row: number, name: string): Json | undefined; overrideNames(row: number): readonly string[];
  handle(guid: Guid): number | undefined; guidOf(handle: number): Guid;
}
```

- 读出来的数组是真的那一条，类型上只读，只用到下一次变动为止。【你定的 1.280；纸条第三节】
- `Asset` 多一样 `parts`：这个定义的孩子的行号，按先后；`parts` 认不出时是 `"unreadable"`，没有 `parts` 时是空的。

### 写（部件自己的五个原子动作，都在一步上）【提议】

```ts
interface Step {
  addPart(owner: Guid, part: { guid: Guid; of: Guid; transform?: Transform; override?: Readonly<Record<string, Json>> }, before?: Guid): number;
  removePart(owner: Guid, part: Guid): void;
  movePart(owner: Guid, part: Guid, to: Guid, before?: Guid): void;      // 换一张孩子列表，或者同一张里换先后；GUID 不换
  setPartOf(owner: Guid, part: Guid, of: Guid): void;                    // 改摆的是谁；给 GUID，句柄是里面的事
  setPartCells(column: "position" | "rotation_axis" | "rotation_angle" | "scale", rows: ArrayLike<number>, values: ArrayLike<number> | null): void;   // 改摆在哪；null = 改成没写；成批
  setPartOverride(owner: Guid, part: Guid, name: string, value: Json | undefined): void;   // 不给值 = 拿掉；name 不许是 transform
}
type Transform = { position?: [number, number, number]; rotation?: { axis: [number, number, number]; angle: number }; scale?: [number, number, number] };
```

- `setProperty(定义, "parts", …)` 被拒。
- **删一个 asset，拿掉的只是它自己那一行的东西**：它的 property、它的几何、它的 blob 或者画、它自己那张孩子列表里的那几条「这里摆着谁」。
  - **不删它摆着的那些定义。** 删房子，椅子这个定义还在。没有连坐。
  - 别的定义里摆着它的部件也不动，变成找不到。
  - 所以删不用知道引用。【你 1.292 问的】
- **改一个部件，换戳的是它所在的那个定义**（部件是那个定义的内容）。把部件挪到另一张孩子列表，两个定义都换。
- 认不出的 `parts` 可以整个拿掉：`setProperty(定义, "parts", undefined)` 只在它认不出的时候许。这是逃生口。

## 二、管引用的模块

1. **引用只活在两处**：property 的 JSON 里（任何深度），和部件里（摆的是谁；部件那一小段 JSON 里）。attributes 里没有【你定的 1.281】；blob 和 embedded workpiece 里面也没有【提议】。
2. **什么算引用**：一个对象，恰好一个键 `ref`，值是一段文字。文字不是标准写法的 GUID 也算，永远找不到、看得见。【提议】
3. **找不到的引用原样留着。** 任何动作碰到它都不清、不改、不补。之后那个 GUID 进来了，指着它的地方自己就接上。【一处断，一处修】
4. 四个本事，加一个给口岸用的：

```ts
interface RefSite { readonly asset: Guid; readonly part: Guid | null; readonly property: string; readonly target: Guid }
// part = null：写在这个 asset 自己的 property 里。part 有：写在它的这个部件上；property = "of" 是摆的是谁，别的是部件盖的那个 property。

interface RefsView {                                    // wp.refs
  of(guid: Guid): readonly RefSite[];                   // 它身上所有的引用
  to(guid: Guid): readonly RefSite[];                   // 谁指着它
  uses(guid: Guid): ReadonlySet<Guid>;                  // 它用到的全部，一层一层走到底；找不到的也列着
}
function repoint(step: Step, map: ReadonlyMap<Guid, Guid>, within?: Iterable<Guid>): void;   // 照旧对新的表整批改指；within = 只改这几个 asset 身上的
function duplicate(step: Step, pairs: ReadonlyMap<Guid, Guid>): void;                        // 复制一组（旧 → 新 GUID），它们之间的引用改指新的，指着外面的不动
```

5. 裸的字符串里写着同一个 GUID 的，不算引用，改指时不管。【你定的 1.253】
5½. **这个模块只认 GUID**【你 1.298 的想法；细节在 `20261120-change-report-and-listen-design.md` 第三½节】：
   - 它不翻 JSON，不读部件的表。「这个 GUID 指着谁」「照表改指」由懂的那一样数据来答（properties 答 JSON 里的，parts 答摆的是谁和部件盖的 property 里的，别的几样答没有）。
   - 每条指向带一个记号：部件摆的是「摆」，别的是「提到」。查圈只筛「摆」。
   - 它是一个听的：听上报里的「谁多指了谁、少指了谁」。规矩要用它之前先补齐，一步开着时也是准的。
   - 要知道具体是哪个 property、哪个部件指着它，回头问懂的那一样；图里只存「谁指着谁、哪一种、几次」。
   - 工件和原子动作都不知道有这个模块。
5¾. **复制一份碰上画**：贴图的画解开着而且改过，手上的字节是旧的，一步里又等不了编码。这一刀里这种复制被拒并说明原因（先让它收回）。怎么放开留给接真画板的那一刀。【会诊查出来的】
6. **以后会给部件换 GUID 的动作**（打散、复制一组部件），要把「旧部件 GUID 对新部件 GUID」的表一起交给这个模块，哪怕今天没有引用用得上。这一刀里没有这种动作，这一条写在这儿留着。【你定的 1.292：可以】

### 拼出来的动作

| 动作 | 怎么拼 | 新 GUID |
|---|---|---|
| 摆一份 | 加部件 | 部件的，递进来 |
| 挪部件 | 挪部件 | 不换 |
| 复制一份 | `duplicate` 一个；只抄一层，它用到的东西还指原来的；里面部件的 GUID 照抄 | asset 的，递进来 |
| 做成唯一 | 复制一份，再让选中的那几个部件改指新的 | asset 的，递进来 |
| 删 | 删一个 asset；指着它的地方变成找不到 | |

对 replica 做成唯一、把 replica 变成自己的、带进来：口岸那一刀。【你 1.285 的方向】

## 三、整块放进来：每一样自己管【提议；你 1.291 让再想之后改的】

1. **「加一个 asset」不变**：只加这一行，可以带 property。它不知道别的几样内容长什么样。
2. 整块的内容，由管那一样的自己收：

   | 哪一样 | 整块放进来靠什么 |
   |---|---|
   | 几何 | **新加一个动作**：加一种图元，连同它的行和各列的数据。撤销 = 整块拿掉。撤销库现成有这个口 |
   | 部件 | 加部件（第一节） |
   | blob、画 | 换 blob（已有） |

```ts
interface Step {
  addGeometryKind(guid: Guid, kind: string, rows: number,
    columns: readonly { info: NewColumn; data: ReadonlyNumbers; has?: ReadonlyNumbers }[]): void;   // 递进来的数组之后归工件
}
```

3. **为什么不做成「加一个 asset 时带一包内容」**：那一包得把每一样内容的形状都列进「加一个」的签名里。以后每多一样东西（部件就是刚多出来的一样），都要回来改它；它会长成一个什么都认识的口。
4. **工件和这些动作都不用懂引用。** 管引用的模块只做一件事：听变动清单，更新自己的反查表。工件不调它，动作也不调它。
   - 加进来的 property 里有引用、加进来的部件摆着谁：对工件来说只是数据。清单里写着加了什么，模块自己去认。
   - **删一个 asset 也一样**，引用做出来之后不用改：工件只对每一样说「把这一行交出来」；指着它的地方不用动，因为找不到是正常的样子，GUID 原样留着。模块从清单里看到它没了，把它身上往外指的那些记录拿掉。
5. 复制一份 = 加一个空的，再把每一样内容读出来、整块放进去。这是管引用的模块的 `duplicate` 拼的，不是原子。

## 四、上一刀留下的，这一刀开头做

1. **读不复制**（纸条第五节）。读一列、读 blob 的字节，交回真的那一条，类型上只读。开发时的检查在测试里打开。
2. **名字和值**：下面这些，动作当场拒；进门时算这个 asset 坏了（能丢）。两边用同一张表。
   - GUID 不是标准写法。
   - property 的名字以下划线开头。
   - property 的值里有 JSON 写不出的（NaN、无穷大、不是普通对象）。
   - 几何整块说明里的键，和某一列的名字一样。
   - （列名、图元种类的名字带点或者控制字符，撤销库已经在拒，不用再做。）
3. **变动清单长这样**：

```ts
interface Changes {
  readonly why: "commit" | "cancel" | "rewind" | "undo" | "redo";
  readonly added: readonly Guid[]; readonly removed: readonly Guid[];
  readonly changed: ReadonlyMap<Guid, {
    readonly properties: readonly string[];                         // 哪几个 property 变了
    readonly geometry: ReadonlyMap<string, RowsChange> | null;      // 按图元种类
    readonly blob: boolean; readonly embedded: boolean;
  }>;
  readonly parts: RowsChange | null;                                // 部件的表：哪几行变了、加了、没了、哪几栏
  readonly refs: readonly { readonly site: RefSite; readonly was: Guid | null }[];   // JSON 里的引用换了指着谁（加出来的 was = null）。部件摆的是谁变了不列在这儿，看 parts 那一栏
  readonly removedRefs: readonly RefSite[];
}
interface RowsChange { readonly rows: ReadonlyNumbers; readonly added: ReadonlyNumbers; readonly removed: ReadonlyNumbers; readonly columns: readonly string[]; readonly columnsAdded: readonly string[]; readonly columnsRemoved: readonly string[] }
```

   退回也发一份。撤销库本来就交按表按行的清单，这一层不许再丢掉。

4. `Sources` 不加铸 GUID 的口（GUID 由调用的人递进来）。`open` 的第三个参数照上一刀做出来的样子写进签名。

## 五、怎么算做对（都是去攻的；写成测试）

1. **证件**：部件的五个动作，不拿一步都报错，什么都没动。`setProperty(…, "parts", …)` 被拒。
2. **来回**：例子文件读进来不改、写出去，一个字节不变。例子里要有：只写了位置的部件；带转动的；`override` 里有不认识的键的；`transform` 形状认不出的；一项里有不认识的键的；整个 `parts` 认不出的定义。
3. **谁指着它**：随机做几百步（摆、删、挪、改指、设 property、设部件盖的 property、复制一份、做成唯一、删 asset；property 里的引用有的埋得很深），中间夹着撤销、重做、退回。每一步之后，`of`、`to`、`uses` 和笨办法对得上。笨办法 = 把整份存出来，解开 JSON，从头数一遍。
4. **断引用**：带着指着不存在的 GUID 的东西，过每一个动作，那一处一个字不变。之后把那个 GUID 加进来，`to` 立刻有它。
5. **圈**：直接摆自己、隔一层、隔三层，落定被拒，什么都没写，这一步还开着。经过找不到的东西的不算。两个材质互相指着不算。撤销、重做造不出圈。进门：甲摆乙、乙摆甲，不开。
6. **复制一份**：新的那一份每一样内容都和旧的一样（property、几何、blob、画、部件）；它用到的东西还指原来的；改新的不动旧的（改几何的一格、在画里加一层、挪一个部件，各试一次）。
7. **做成唯一**：只有选中的部件改指；没选的还指旧的；一次撤销全回去。
8. **整批改指**：自定义 property 深处的、部件摆的是谁、部件盖的 property 里的，都改；裸字符串里的不改；`within` 之外的不改。
9. **名字和值**：第四节第 2 条那四种，动作拒、什么都没动；同样的东西写在文件里，进门时列进能丢的单子。
10. **变动清单**：每一步交出来的清单，和「这一步前后各存一份、逐样比」对得上。
11. 上一刀的七条照旧过（例子换成标准写法的 GUID）。
12. **用这一刀的动词拼出口岸的三件事**【你 1.295 想要的】，各自撤销、重做对得上：
    - 带进来：另开一份工件当「别人的文件」，从它读出一样东西和它用到的全部，用加 asset、整块放几何、换 blob、加部件放进这一份。
    - 更新：同一步里把那个 GUID 删掉，再用同一个 GUID 加一个内容不一样的。指着它的地方不用动，照样接着。
    - 变成自己的：复制一份到新 GUID，整批改指，删掉旧的。
13. 两个材质的自定义 property 互相指着：`uses` 不死循环，两个都列出来。
14. 删掉孩子列表中间的一个部件，再撤销：先后和原来一样。
15. 改一个部件：换戳的是它所在的定义，别的定义不换。挪到另一张列表：两个定义都换。

## 六、给施工的会话的指导意见（不是硬要求，不写成测试；统筹读代码时查）【你定的 1.290】

- 少拷贝。读出来的是真的那一条。
- 代价跟着碰到的走，不跟着整份数据走。特别是：
  - 问谁指着它，不要每次把整份走一遍。
  - 加、删、挪一个部件，不要把那一层的部件都过一遍（平铺几万个部件的场景里加一个，是最常做的一步）。
  - 落定前查规矩，只看这一步碰过的。
- 撤销库已经有的（带 GUID 的表、指着同一块里另一张表的栏、被几处指着、谁指着这一行、按行的变动清单），先用它的，不另做一套。

**两条话顶着的时候，停下来报，不许自己挑一边。**【纸条第四节第 3 条】

## 七、这一刀没定、明着留着的

- 部件的层、藏、锁：键叫什么、什么时候进数组。
- 手势中间要存盘怎么办（预演那一刀）。
- 没人指着的东西怎么算（要先定哪些东西算「根」）。
- 合并几何时号怎么重新对、归谁。【你 1.283：遇到了再说】
- 指着部件的引用。【总账 2.302】
- replica 的两个戳：我这一行的戳照常由落定来铸；主人那边的戳是入关记录里的东西。这样不顶着，口岸那一刀定。【总账 2.310】
- 悬停时的预览、一直开着的预览：用叠在上面的，不占着一步。【总账 2.310，预演那一刀】

## 八、会诊和攻击（11-20，统筹一个人分科做的，只攻了一遍）

记录在总账 2.310。查出来、已经改进上面的：查圈要用的反查住在部件那一层；什么算引用放宽成「值是文字」；改摆的是谁给 GUID 不给句柄；改部件换的是哪个定义的戳；认不出的 `parts` 的逃生口；清单里的 `refs` 只列 JSON 里的；复制碰上解开着的画；多出四条去攻的（第 12 到 15 条）。
