# 筑基刀一之二：工件收干净，连同 embedded workpieces

> created 2026-11-20 by Claude Fable 5.2（统筹）
> 给：Catsup小弟（施工）。user 11-20 凌晨：「1.2 1.3应该一起写，才能逼出抽象……一点二和一点三一起跑，40-60 min，开做」。
> **唯一的依据 = `ai-docs/20261119-two-kinds-of-data-definition.md`（定义第五稿；文件名没变，内容又重写过）。** 先读「大局」、第〇节、第三节、第四节、例子三、第九节。
> **签名** = `ai-docs/20261119-workpiece-interface.md` 第八节。那一页别的节已经并进定义，以定义为准。
> 这一页写范围、先后、限时、规矩、例子文件、怎么算做对。模块怎么分、里面怎么放，你定。

## 一、在哪干

- 工作目录：`/home/fangzhangmnm/jupyter/20260601 PWAProjects/20260627 CatsUp/.claude/worktrees/kernel-pool`，分支 `foundation-1`。只在本机，不推、不合。每条命令开头先 `cd` 到这里。
- 提交只提交自己的文件：`git commit -m … -- <路径>`。不用 `git add -A`。署自己的模型和日期。**每做完一段提交一次**，统筹边提交边读。
- 不碰：`src/paint/kernel/`（只许 import，不许改）、`journals/`、总账、定义、接口那一页（要改先跟统筹说）。
- 浏览器只用无头的。

## 二、做什么

**范围 = 定义第三节全部（含第 18 条 embedded workpieces）和第四节的第 1 到 15 条。**

**五个 WorkpieceComponent 一起立起来，不许先做完四个再回头加第五个。** user 的话：一起写才能逼出抽象。先后：

0. **开头十分钟，判断两件事，写进施工记录**：
   - 画画内核的 `PaintingWorkpiece` 在没有显卡的测试里立不立得起来。立得起来，embedded workpieces 的测试用它；立不起来，就在内核的 `Workpiece` 类上搭一个最小的（一个 WorkpieceComponent、能封步）当测试用的，并写明差在哪。
   - 三维仓里这份内核的拷贝，和画画仓（`~/jupyter/20260601 PWAProjects/20260524 WeebPaint`）现在那份是不是同一版。只看、只报，不改任何一边。
1. **骨架**：工件这一层和五个 WorkpieceComponent 的口；令牌；三处耦合（加删 asset、落定时换戳、查规矩）；十一个动作的入口；戳和时刻由工件铸（来源递进来）；undo history 里的命令带着戳和时刻；变动清单；修改锁。
2. **进门和存盘**：先看再开的两下；三种结局；从内存写、写法定死；先钉再编；删过行的写出去是压实的。
3. **embedded workpieces 的名单和收回**：上层报名单；解开在一步之外；收回的规则和上限；存盘时解开着的怎么编、什么时候不重编。

到点做到哪算哪。**段和段之间不停。**

**不做**：
- 第五节（管引用的模块、摆一份这些动作）和规矩表里认 `parts`、`scene` 的那三条。规矩的登记处要有，这一刀挂上：几何的那一条、replica 不许写、哪一类能带哪几样内容。
- 句柄、parts 的表、展开（刀三）。replica 的细节、只读的窄接口（刀五）。
- 同步库、自动保存、崩溃备份（第四节第 16 到 18 条）。界面、渲染、真的画板和显卡。选区。
- 转换工具和老文件。
- 攒着的那几件不修：落定时整栏查号；额度把删掉的整个 asset 算准；attributes 只认三种数。

**现成的代码**：
- `lib/workpiece` 改成第三、四节的样子。`JsonProps` 现在把元和 property 混在一起，要分开。块不再用包里的路径当名字。`DocContainer` 这个叫法退掉，叫 `WorkpieceComponent`。
- `lib/undo-tables` 可以加口、改接线。表里「第一次碰一格记旧值」那一块不重写。
- 令牌、落定、取消、把步交给宿主，用画画内核现成的类。
- `lib/asset-pack`、`lib/asset-graph` 和它们的测试：这一刀末尾没人用了就删；还有人用就留着，报上来。

## 三、限时

**从开工算起四十到六十分钟。到六十分钟必须停**，不管做到第几段。停下之前把手上的提交好，工作区留干净。做完了就停，照实报。停之前自己看一遍、做基础的自查可以；不许为了凑时间拖着。六十分钟是上限，不是要用满的数。

## 四、规矩

1. 定义没写到的：照最贴近的读法先做，记进报告。不为它停下，不为它返工。
2. **和定义不一样的地方**：专门一栏，一条一行，写明定义怎么写、你怎么做、为什么。不许报在「定义没写到」里。
3. 想加特殊处理的：不许自己加，全量记进报告，由 user 定。
4. 不补洞。看见的洞一条一行记下来，不修。
5. 中途只有两种情况来找统筹：定义里两句话互相打架，没法往下做；开头判断出 embedded workpieces 在测试里连最小的也立不起来。
6. **测试只用签名里的面**。不许伸手进工件里面的东西（刀一的测试读了 `wp.json`、`wp.doc`，后门就是这么漏过去的）。
7. 工件上不许有能绕过一步去写的公开的东西。
8. 不写新旧对比的测试。全套只在最后跑一次。不量数，不做性能测量。

## 五、例子文件（统筹写的；照抄，不许换成自己生成的）

GUID 用短名字方便读。**椅子那个 JSON 的写法是故意怪的**（没有缩进、键的先后乱、数写成 `1.990e2`、里面有制表符），不许整理。

```
manifest.json
{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}

workpiece/definitions/HOUSE/properties.json
{
  "_etag": "h1",
  "_timestamp": "2026-11-19T21:30:05Z",
  "name": "房子",
  "scene": {},
  "parts": [
    { "guid": "LEFT", "of": { "ref": "CHAIR" }, "override": { "transform": { "position": [1.2, 0, 0] } } },
    { "guid": "RIGHT", "of": { "ref": "CHAIR" }, "override": { "transform": { "position": [-1.2, 0, 0] } } },
    { "guid": "GONE", "of": { "ref": "NOWHERE" } }
  ]
}

workpiece/definitions/CHAIR/properties.json
{"_etag":"c1","_timestamp":"2026-11-12T08:00:00Z",
	"价格":{"元":1.990e2},   "name":"椅子",
	"material_slots":[{"code":0,"material":{"ref":"WOOD"}}]}

workpiece/materials/WOOD/material.json
{ "_etag": "w1", "_timestamp": "2026-11-12T08:00:00Z", "name": "木头", "color": [0.6, 0.4, 0.2], "color_texture": { "ref": "GRAIN" } }

workpiece/textures/GRAIN/texture.json
{ "_etag": "g1", "_timestamp": "2026-11-12T08:00:00Z", "name": "木纹", "uv": "corner.uv" }

workpiece/textures/PAINT_A/texture.json
{ "_etag": "pa1", "_timestamp": "2026-11-12T08:00:00Z", "name": "椅面的画" }

workpiece/textures/PAINT_B/texture.json
{ "_etag": "pb1", "_timestamp": "2026-11-12T08:00:00Z", "name": "椅背的画" }
```

二进制的三样照下面的值造：

- `workpiece/definitions/CHAIR/geometry.safetensors`：`point.position` F64 4 × 3 = (0,0,0) (1,0,0) (1,1,0) (0,1,0)；`corner.point` I32 4 = 0,1,2,3，说明 `{"index_of":"point"}`；`corner.uv` F64 4 × 2 = (0,0) (1,0) (1,1) (0,1)；`face.corner_end` I32 1 = 4；`face.material_slot` I32 1 = 0，带 `.has` = 1。整块的说明 `{"kind":"freeform"}`。
- `workpiece/textures/GRAIN/image.png`：九个字节 `89 50 4E 47 01 02 03 04 05`。它是 blob，不解。
- `workpiece/textures/PAINT_A/image.ora`、`PAINT_B/image.ora`：用测试里那一种 embedded workpiece 的「编回去」，把一张刚建的空画编出来的字节。

**进门的九份坏文件**，各在上面那一份上只动一处：

| 名字 | 动哪一处 | 该是哪种结局 |
|---|---|---|
| 坏一 | `materials/WOOD/material.json` 的字节换成 `{ not json` | 多出来的：能丢 `materials/WOOD/` |
| 坏二 | 把 `materials/WOOD/` 整个挪到 `definitions/WOOD/`（里面还是 `material.json`） | 多出来的：能丢 `definitions/WOOD/` |
| 坏三 | `corner.point` 改成 0,1,2,9 | 多出来的：能丢 `definitions/CHAIR/` |
| 坏四 | 加一个文件 `workpiece/definitions/CHAIR/notes.txt` | 多出来的：能丢那一个文件 |
| 坏五 | 加一个文件 `workpiece/gizmos/X/thing.bin` | 多出来的：能丢那一个文件 |
| 坏六 | 加一个文件夹 `workpiece/textures/WOOD/texture.json`（和材质 WOOD 同一个 GUID） | 有歧义：不开 |
| 坏七 | `manifest.json` 里 `"contract":8` | 不开 |
| 坏八 | 没有 `manifest.json` | 不开 |
| 坏九 | 坏一和坏四同时 | 多出来的：单子上是两条，一次列全 |

## 六、怎么算做对

写成测试。每一条都是专门去攻的。

1. **证件**：不拿一步，十一个动作每个都报错，什么都没动。读出来的 property 值改不动。
2. **戳**：十一个动作各做一次：被碰的那个 asset 的戳和时刻都换，别的 asset 不变。撤销：两样一起回到原来的。重做：回到落定时铸的那一对。undo history 里那一条带着铸出来的戳和时刻。钟和随机数是测试递进去的假的。
3. **三处耦合**：只改 CHAIR 的一个 attribute，不碰它的 property：它的戳照样换。删掉 CHAIR：四个管内容的里都没有它了；撤销：都回来。四个管内容的 WorkpieceComponent 的源文件互相不 import，也不 import 管元的那个（守卫）。
4. **存盘**：
   - 同一份内存写两次，字节一样。`lib/workpiece` 里不出现 `Date`、`performance`、`Math.random`（守卫）。
   - 例子文件读进来，不改，写出去：除了椅子那个 JSON，别的文件一个字节不变；椅子那个 JSON 写法变了，读回来的值和 property 的先后一样（价格在名字前面，元是 199）。再读再写：这一回全部一个字节不变。
   - 改一样、存、撤销、再存：和第一次存出来的一个字节不差。删 GRAIN、存、撤销、再存：同样。
   - 先钉再编：钉完之后再改一步，编出来的是钉的那一刻。
5. **进门**：九份坏文件各自的结局对得上第五节的表。清单写着位置和原因。坏一选了丢掉：能开，`materials/WOOD` 没有了，CHAIR 的 `material_slots` 里那个引用还是 `{"ref":"WOOD"}`。好的那一份里 HOUSE 指着的 `NOWHERE` 不算坏，照常开。
6. **随机一百步**：十个动作加「在 embedded workpiece 里面改」，都要抽到（数一下每种抽到几次，有零次的就是没过）。每一步之后撤销、重做、存、重开，都对得上。删过行的重开之后是压实的，`corner.point` 的号对得上。
7. **embedded workpieces**：
   - 一步里改 PAINT_A 和 PAINT_B：一次撤销两个都回去，两个 asset 的戳和时刻都回去。
   - 外层取消：里面没有痕迹。外层退回这一步的起点：里面回到这一步开始时的样子。
   - 锁着改不了。没解开的，这一步里改它：报错。里面的一步只动了看法：这个 asset 不换戳。
   - 名单里拿掉 PAINT_A，撤销历史里还有它的步：不收。历史挤光之后：收回。没改过的收回来还是原来那段字节；改过的是新编的，再解开和收之前一样。
   - 存盘：解开着的被编进去。戳没变再存一次：不重编（数「编回去」被调了几次）。

## 七、停下时报什么

写在这一页最后的「施工记录」里，再给统筹（会话名 Catsup统筹）发一句「刀一之二停了」。写短。

- 开头两件事的判断。
- 第二节的三段各做到哪：做完、做了一半、没开始。第六节的七条各过没过。
- 提交的号。全套测试的数（跑了的话）。
- **和定义不一样的地方**：一条一行。
- 定义没写到、你照什么读法做了的：一条一行。
- 看见没修的洞：一条一行。
- 想加特殊处理的地方：一条一行；没有就写没有。

## 施工记录

（小弟写在下面。）

### 刀一之二（2026-11-20 00:58–01:25，Claude Opus 5.5 / Catsup小弟）

**开头两件事**
- 画画内核的 PaintingWorkpiece 在没有显卡的测试里立得起来：内核自己的 node 测试就是拿 UndoStack / HostedSteps 构造它的；这一刀的测试用的就是真的 PaintingWorkpiece（摊开 = `new` + `load`，加层、选区、`exportData` 都在 node 里跑）。
- 三维仓里的内核拷贝和画画仓现在那份是同一版：画画仓 HEAD 2300f59（v0.14.89）= `KERNEL-MANIFEST.json` 记的来源，184 个文件的哈希全对，没有缺的。只看只报，没动。

**三段**：骨架做完、进门和存盘做完、嵌着的做完。**没有每段提交一次**：三段在同一个提交 3dc152f5 里（五个容器要一起立，工件这一层是一份，中间没有能单独跑绿的点）——照实报，这一条没照施工单做。

**第六节七条**（`test/workpiece.test.ts`，第 7 条拆成两个，8 个全过）：1 凭证 过 · 2 戳 过 · 3 三处耦合 过 · 4 存盘 过 · 5 打开 过 · 6 随机 100 步 过（十一样每样至少一次，前 11 步每样各来一次再随机；改了又改回原样、没留 history 的那几步核对过存出来不变）· 7 嵌着的工件 过。

**提交**：3dc152f5（代码 + 测试）、本段施工记录另一个提交。**全套**跑了一次：3248 过、1 红——红的是旧守卫「lib 里不出现 component」（下面第 3 条）；改了守卫之后只重跑了这两个文件（23 过），全套没再跑。

**和定义不一样的地方**（定义 / 签名说 → 我做的 → 为什么）
1. 签名 `EmbeddedKind.unfold(bytes)` → 多一个参数 `undo`（StepSink）→ 内核工件的步要交给外层，构造时就得给它去处（内核的 HostedSteps）。
2. 签名的 `EmbeddedKind` 没有判「只改看法」的口 → 多一个可选的 `viewOnly(inner, step)` → 内核的组件登记只有 `{undo:"recorded"}`，不带「内容 / 看法」的标记，工件这层判不出选区那一步，只能问这一种工件。
3. 旧守卫（总账 1.167）「lib 里不出现 component」 → 守卫只多放行定义第五稿第〇节定下、不翻译的 `WorkpieceComponent` 这一个词；五个类名不带 Component（Meta / Properties / Attributes / Blobs / Embedded）→ 定义和守卫冲突，照定义；**改的是守卫，请统筹看**。
4. 签名 `touchCells` 交回数组 → 交回令牌库的 TouchView（`rows` / `width` / `data`）→ 令牌库的面就是这个，直接给数组会丢掉「只许写声明的行、过期就失效」那道检查。
5. 签名的 Geometry → 多一个 `has(kind, column)`（可选列的有没有）→ 不给就读不到 `.has`，存盘和压紧没法测。
6. 签名 `freeze(wp)` → 多一个可选的 `{ writtenBy }` → manifest 的 `written_by` 要有人填；不给 = 照读进来的带着。
7. `imported` 一律是 null → 副本的细节归第五刀，这一刀不碰。

**定义没写到、照什么读法做的**
- 一步只铸一对戳和时刻，这一步碰到的 asset 都用同一对；改了又改回原样 = 没碰，不换戳、不进 history。
- 只改看法的里面那一步（选区）：不换戳；照样进 history，条目的 etag / at 是空串。
- 戳和时刻住在元里；JSON 里写在最前面（`_etag`、`_timestamp`）；文件里没写的，内存里是 null，存出去也不写。
- JSON 写法：两格缩进，一个值连着缩进、键、逗号放得进 160 个 UTF-16 码元就写一行，否则一项一行；数用 JS 最短写法；没有结尾换行。manifest 紧凑写一行。
- blob 还是 embedded：看这个格式有没有登记 EmbeddedKind。内容文件名：textures = `image.<格式>`，audio = `audio.<格式>`，texts = `text.<格式>`；imports 的主文件叫 `import.json`。
- 进门：同一个 GUID 两个文件夹 = 不开；文件夹里主文件缺 / 不是 JSON / `_etag`、`_timestamp` 不是字符串 / 几何读不懂 / 几何指着不在的行 = 整个文件夹能丢；不认识的文件、不认识的类型文件夹、不在 `workpiece/<类型>/<GUID>/<文件>` 形状里的 = 那个文件能丢。指着不在的 asset 的 ref 不查（HOUSE → NOWHERE 照常开）。
- 规矩拒了 = 抛 RuleRefusedError，这一步还开着。有一步开着时 `freeze` = 抛。
- 摊开时内核 `load` 自己那一步扔掉（等于内核装载完清栈）。
- need list 以外最多留 cap 份摊开着（默认 8）；超了挑最久没用的：从最老的步挤起，挤到它不再被 history 用着再折回。折回时编不编看戳：手上那份字节对应的戳 = 现在的戳就不编。
- 一份嵌着的工件在这一步里开着令牌时，同一步里删它 = 抛（另开一步删）。
- `isDirty` = 有 asset 的戳和上次存盘时不一样，或者加了、删了；`encode` 成功才算存过。

**看见没修的洞**
- 上限挤 history 的时候，被挤掉的步里别的 asset 的改动也一起撤不回了；要不要先问，定义没说。
- 记录的字节数按 JSON 长度估（Keyed），不准；配额挤步按这个数。
- 读进来的数不查 NaN、不查行数大得离谱；几何只读 F64 / I32 / U8 三种，别的当这个文件夹坏了。
- 「fold 调的那一下就定样子」靠 EmbeddedKind 自己守，工件这一层查不了。
- 测试里的 ora 编码是确定的 JSON，不是真的 ora；接真的 ora 读写归以后。
- 摊开到一半（unfolding）时用户的各种动作只测了「没摊开 = 报错」这一条。

**想加特殊处理的地方**：没有。

**另外**：`lib/asset-pack`、`lib/asset-graph` 除了它们自己的测试没人用，照施工单删了（连同 `test/asset-pack.test.ts`）；刀一的 `lib/workpiece/props.ts` 拆进 meta 和 properties。`lib/undo-tables` 只加了 `Timeline.steps()` / `dropOldest()` 两个接口和改名，没动第一次碰的那套逻辑。
