# CatsUp（家族总规则见上级 CLAUDE.md）

SketchUp 开源 PWA 平替。**MVP = SketchUp clone；proposal「我会加的东西」整节全是花，不可本末倒置**（`journals/20260627 CatsUp proposal.md` L80 用户原话）。

> 2026-11-29 整份重写（Claude Fable 5.2）。user：「sunset 过时的主体，然后修复剩下的修错的东西。需要强调我们的大局图 小库层（小库，文件库，PWA容器） 数据基座（元婴，派生数据，相关的规则），系统层，用户态层，以及无知原则，单一职责原则，深模块窄接口原则，人类易懂原则 以及对于测试的规矩」。
> 讲老程序的条目（各纪元的记录、身份地基、输入闸、还原出厂、图库和同步的接线、持久层清单、老的结构和测试分档）原样搬到 **`ai-docs/20261129-claude-md-old-program-archive.md`**，那一页是存档，不是规矩。
> 带引号的是 user 的原话；标【读法】的是 AI 的归纳，user 没逐字说，user 改口以 user 为准。

## 一、现在站在哪

- **产品 = 新程序**。构建入口 = `src/app/boot.ts`（2026-11-28 起；`scripts/build.sh` 开头写着）。直接在主仓 main 上做，不开 worktree、不走 `foundation-1` 分支（user 2026-11-28：「以后筑基版就是dev版了，不用再做worktree」）。版本号看 `src/version.ts`。
- 新程序现在只有自由建模，存不住：保存、菜单、面板、图库、同步都没接（上岸表里排着）。
- **老程序不进编译**：`src/app/main.ts`、`src/app/session.ts`、`src/editor/`、`src/kernel/`、`src/mesh/`、`src/scene/`、`src/format/`、`src/paint/`、`src/player/` 这一套还在仓里，新程序的包不打它。大局图上写着的规矩：老内核「不许改，不抄，不拿它的输出当标准」。哪些老目录新程序还借着用，以大局图为准。
- **开工前先读这五样**（替掉以前的「开工前必读」）：
  1. 大局图 `ai-docs/20261130-big-picture.svg`（四层：用户态、系统层、数据基座、基础设施层；只画现在的样子，不放待办；改图改同名的 `.gen.py` 脚本）。交互只在上面占一格，细节在交互的定义 `ai-docs/20261130-gesture-base.svg`。user 2026-11-30：「是不是还是画一整张大局图，然后交互专门拆一张图，更好。不分用户态和内核态，到时候灵活一点」。旧的大局图（11-21 到 11-30 的几张，含当天的内核态 / 用户态两张）收在 `ai-docs/old-big-pictures/`，是历史、不再改（user 11-30：「帮我把旧的大局图都收一个文件夹里面，不要误伤其他现在还在用的，比如交互的设计和命令表」）。
  2. 词典 `ai-docs/20261119-two-kinds-of-data-definition.md` 第〇节（官方术语只有这一份）。
  3. 三张待办表（没做的事只在这三张表里；2026-11-30 拆开，user：「上岸表和UX表分开来，然后其他的乱七八糟的远期wishlist记账也单独一个表。上岸表就是用户态以下的东西，比如系统 基座，不管基础设施是大家都会用，所以酌情」「然后每个表都用序号的规则」）：上岸表 `ai-docs/20261128-todo-before-landing.md`（系统层、数据基座；基础设施层逐件看）、UX 表 `ai-docs/20261130-ux-todo.md`（用户态：工具、手势、输入抽象层、面板、键位、界面）、愿望单 `ai-docs/20261130-wishlist.md`（远期的、不排期的）。三张表各用各的号，引用写表名（「上岸表第 N 件」「UX 表第 N 件」「愿望单第 N 件」）。
  4. 元婴的 API 契约 `ai-docs/20261124-yuanying-api-contract.md`。
  5. 不变量的登记处 `ai-docs/20261124-invariants.md`。
- user 的要求和原话的总账 = `ai-docs/20261116-foundation-requirements-ledger.md`；筑基的设计 = `ai-docs/20261123-derived-data-design.md`；欠着的 = `ai-docs/20261123-v2-debt-ledger.md`（每砍一样、每用一处省事的写法当场加一行）；大刀的施工单 = `ai-docs/20261121-big-knife-workorder.md`（开头写着哪几刀是走过又退回来的、不许照做）。11-27 以前的几张图（`ai-docs/old-big-pictures/20261127-code-and-design-map.svg`、`ai-docs/old-big-pictures/20261125-where-we-are-now.svg`、`ai-docs/old-big-pictures/20261123-where-we-are-now.svg`）旧了，以大局图为准。
- 改了层与层的接法（谁听谁、谁读谁、一样东西挂在哪）= 同一个提交更新大局图的脚本和相关的设计页。

## 二、大局图：四层（做任何事之前先对上自己在哪一层）

user 2026-11-29：「要理解元婴 派生数据 小库 系统 用户态 的关系」。2026-11-28：「derived data读元婴，然后和元婴是一个地基，然后不同的系统读他们，订阅。然后最上面一层是用户，手势，编辑器状态机之类的」。2026-11-29：「元婴和派生数据是数据基座」「元婴里面是有一个顺序的，下面不知道上面，然后文件库，壳都和元婴没关系，放在别的地方」。

从上到下（层名、每一层一句话照大局图）：

1. **用户态**——人从这里进来。改数据只经命令这一个入口；做不成就说一句，什么都不变。
   - app 壳 `src/app/`（新页面那部分）、工作台 `src/interface/workbench/`（三个顶层对象：配置 `config`、视图 `view`、AppState `appState`，user 2026-12-01 定；「现在在哪一层」住视图，进一层 / 退一层是写视图、不是命令、不占撤销步；物体的眼睛、选区在工件里。上岸表第 125 件）、工具的底座 `src/interface/tools/`、手感和键位 `src/controller/`、相机 `src/view/`、画风 `src/look/`（user 2026-11-30：「画风 用户态同意」）。
   - **交互内核和界面之间的抽象接口 `src/interface/interaction/`**（UX 表第 33 件，2026-12-01；名字和形状 user 12-01 定）：界面零件只拿到 `ui-interface.ts` 里那五个成员——`display`（界面要显示的状态）、`cursor()`、`set(配置组, 键, 值)`（改一个用户配置字段）、`act(id)`（点一个交互操作项）、`drag(id, 挪了多少)`（拖了一个可以拖动的控件，每挪一下交一次，只交挪动量；2026-12-02 user 定加的：「那是一个单独的控件类型，不是按钮」「它不是一个命令，而是类似cube一样一个可以拖动的东西」；同日 user：「给挪动量更好，更舒服」「球之类的也一样」，开始拖 / 拖完不交；现在有视图方块、平移拖柄、缩放拖柄三个；「可以拖动的控件」是描述性的叫法，名字 user 没定）。接口上只过数据，不过函数。界面零件不读文档、不读工作台、不跑命令、不往提示行说话；点了做什么、做完说什么在 `kernel.ts`、`actions.ts`、`command-say.ts`。键表认出的动作经 `kernel.keyAction` 进同一个门。五个成员和四种东西的形状要改先报 user；`display` 多一栏、多一项、多一个配置组做完披露。守卫 `test/interaction-ui-interface.test.ts`。added by Claude Fable 5.2 2026-12-01
   - **适配器 `src/interface/ui-adapter/`**（UX 表第 34 件，2026-12-02）：界面那一侧唯一认识交互内核和界面之间的抽象接口的地方。左栏、撤销钮、提示行、藏窗、右键弹出、右上角那一列、没接的灰钮都在里面；app 壳只叫 `mountUiAdapter`，把接口和页面上的位置递进去。适配器只做两样：`display` 的一栏变了 → 换零件的样子；人点了、改了、拖了 → `act` / `set` / `drag`。可以有排版的记忆和「是点还是拖」的判断；不许读文档、跑命令、写工作台、判断能不能做、拼提示行的话。界面小部件（`src/app/ui/`，目录没搬）只吃自己的输入和回调。守卫在 `test/interaction-ui-interface.test.ts`：适配器和它用到的界面小部件的 import 只许指向接口的类型文件、界面小部件、`src/controller/`、`src/utilities/`；交互内核不 import 适配器和 app 壳；只有 `src/app/boot.ts` import 适配器。右上角那一列是一个导航控件（`view-column.ts`：导航球加下面一排是一个东西）；它的元件用界面小部件「拖动手柄」`src/app/ui/drag-handle.ts`（看上去像按钮，实际上是按住拖的东西；user 12-02），拖动经接口的 `drag` 交回，拖了做什么由交互内核定。added by Claude Fable 5.2 2026-12-02
   - **输入抽象层 `src/interface/input-abstraction/`**（UX 表第 2 件，2026-11-30）：设备事件进来，悬停 / 按下 / 点 / 开始拖 / 拖 / 松手 / 右键出去。点和拖只在这里分，工具读 `PointerSample.motion`，不自己量容差；笔在哪把工具里要重按只看立场表 `PEN_PRESS`；工具不读压力。
2. **系统层**——各家系统：编辑引擎（自由建模 `src/freeform/`；自由建模的吸附 `src/systems/snap/freeform.ts` 归它）、3d 的拾取基座（拾取 `src/systems/pick/`、光标 `src/systems/pointer-frame/`（英文 pointer；user 2026-11-30 定的名字，以前叫「指针这一帧的形状」）、吸附里两家共用的口 `src/systems/snap/` 的 cache / increments / intent、选 `src/systems/select/`；这一块没整理好，上岸表第 132 件）、显示 `src/workpiece-view/`（读数据基座又认识渲染引擎的只有它；user 2026-11-30「同意」）。硬表面的对齐 `src/systems/snap/align/` 归硬表面（新程序没接）。
   - 有的系统被别的系统当中间层用：3d 的拾取基座被自由建模的吸附、硬表面的对齐用（user 2026-11-30：「两个系统各自招安，然后共用的这一块叫做3d的拾取基座」「我说的系统之间是有些系统被其他系统当中间层用的，没关系」）。目录没搬。
   - 每一家只读数据基座、订阅数据基座，**互相不依赖**（user 2026-11-28：「编辑和显示尽量不相互依赖，只读元婴和derived data，这样的架构更好」；编辑引擎的界限：「ux那些不算，编辑引擎的界限就是读指令，我们的api」）。
   - 读的系统（显示、吸附、拾取）和自由建模的界线：自由建模（命令、操作、底座）只读元婴和小库，不 import 读的系统和派生数据目录；读的系统不 import 自由建模、彼此不 import；自由建模的工具（`src/freeform/tools/`）属于用户态，不在这条界线里。守卫 = `test/workpiece-view-imports-guard.test.ts` 最后一组「各家系统互相不 import，数据基座不 import 任何一家」（上岸表第 104 件，2026-11-29，Claude Opus 5.5）。
   - user 2026-11-29：「系统层可以有中间件。但是generic的算法可以多往小库搬」「两个系统共用的下层件还是在系统这个大框里面」。「是数据就放基座，是算法就放小库」不是 user 的话，不许这么写。
3. **数据基座**——元婴和派生数据。不认识上面任何一家。
   - **元婴** `src/document-model/`：免疫系统的边界，维护不变量；里面有顺序，下面不知道上面。加一个口、改一个名字都要 user 批（第五节）。真相只有 property 和 attribute 两处（第五节）。
     - **检查点（checkpoint）** `src/document-model/checkpoint/`（上岸表第 116 件；名字 user 2026-11-30 定）：紧挨着工件的一层，记下某一刻每样东西的戳，回答「改过没有、哪些东西不一样」，四个口 = `dirty`、`differences()`、`pin()`、`confirm(pin)` / `discard(pin)`，经 `document.checkpoint` 转手。改没改过归元婴（user 11-30：「改没改过 我希望是元婴啊，这个是正确性相关的东西，而且应该是元婴的很底层」）；它不认识文件和保存。
     - **算不算改过和只读时能不能写是两件事**（user 2026-11-30：「对，算成两件」）：工件的「不算改过的地方」（`unstamped`）只管换不换戳；写入的门不让时放行哪些地方，由装门的那一层随门交另一张清单（`setWriteLock(fn, passes?)`），元婴不知道只读。
     - 有哪些 asset 类型的名单归元婴（`STANDARD_TYPES`；user 2026-11-30）；每种类型在包里怎么放是文件库的另一张表，app 壳建文档时对一遍。
     - **名单里每种类型写明能不能带表（`tables`）、能不能带内容（`blob`）**（上岸表第 117 件，user 2026-11-30 批）：九种里只有 definitions 能带表，textures / audio / texts 能带内容。往不能带的类型上加列、写表的说明、放内容，工件写的面当场拒。app 壳对两张表时连这两栏一起对。测试里要放内容就建一张贴图，不放在定义上。
     - **做得出来的状态都存得出去**（第 117 件的意图）：文件库存不了的状态在做的时候就被元婴拒；新加一条「存盘时才拒」的检查之前，先把它落到元婴。工件自带两条关不掉的规矩：`index`（行号指着活着的行）、`table-columns`（一张表至少有一列）。
   - **派生数据** `src/derived-data/`：从真相算出来，不进文件、不进撤销记录；扔了只会慢，不会错。里面没有层，是普通的有向无环图（user 2026-11-29：「派生数据没有地层关系，只是普通的DAG」）。输入只有三类：元婴、别的派生数据、app 壳更新的参数。新立一样、为性能加一样的规矩在第五节。
4. **基础设施层**——小库、文件库、PWA 容器、渲染引擎、财政部。除了财政部，和元婴没有上下关系。（层名 user 2026-11-30 定：「基础设施层 同意」；这一页里 11-29 的引语和别的文档里写的「小库层」指的是同一层。）
   - 小库 `src/utilities/`（数学 `exact-math`、几何算法 `geometry`、度量衡 `units`、二进制的排法 `binary-layout`），加上还没搬的 `lib/mesh`、`lib/editor-scene`：谁都能用。
   - **小库的定义 = 不依赖格式契约**（user 2026-11-30：「文件库不放小库，和小裤平行，小库的定义是不依赖格式契约。比如计算超引力就是归小库。」）。文件库依赖文件格式的契约，所以不是小库、不放 `src/utilities/`，和小库并排。added by Claude Fable 5.2 2026-11-30
   - 文件库 `src/catsup-file/`：包和一批普通数据之间来回（读 `readPackage`、写 `snapshot`），不带状态。几何文件的头里每一列一条声明（图元种类一栏、列名一栏、种类和单位、数在哪个数组、「写了没有」在哪个数组）；**读的时候只照声明认，不从数组的名字里拆任何东西**，所以列名可以是任何不空的字符串（user 2026-11-30：「我们需要能支持点，支持全量blender的命名规则」；契约 17，上岸表第 117 件）。**文件库不 import 元婴，元婴不 import 文件库**（上岸表第 116 件，2026-11-30；user 11-29：「文件库在代码里和元婴有关系 这个需要修，应该由壳来协调」）：两边由 app 壳的 `src/app/document-file.ts` 接起来（开包、存、拿着「约定」「谁写的」「打开时丢过东西」）；守卫在 `test/workpiece-view-imports-guard.test.ts`。
   - PWA 容器 `service-worker.js`、`src/app/pwa-shell.ts`：离线缓存、更新、装到主屏。
   - 财政部（resource management）`src/systems/resource-management/`（目录没搬）：管内存回收的节律（第五节）。user 2026-11-30 放进基础设施层：「我觉得应该是基础设施吧。比较它们更接近，以后基础设施层我在想办法设计」。它 import 派生数据，认识数据基座，和这一层别的几家不同。
   - 渲染引擎（Minccino）`src/minccino/`：除了随仓带的 three 什么都不 import，不认识元婴、派生数据和任何系统（user 2026-11-30：「小老鼠 基础设施同意，以后专门可以配一张图如果我想优化他」）。
- 目录怎么放 = 第五节「源码目录的规矩」。老目录没搬完，账在上岸表。

## 三、四条原则（定接口、审方案、排施工顺序、写文档都照这四条）

user 2026-11-29：「要遵守 无知原则 单一职责原则 深模块窄接口 人类易懂」；同日审施工时：「以及看一下你做的对不对。无知，单一职责，深模块窄接口， {元婴，derived data ，system}的划分。」

1. **无知原则**：下面的不知道上面的；每一层只认识自己该认识的。
   - user 2026-11-24：「每一个应该是这一层保证的」「对元婴的unittest可以测这些，但是代码里面元婴原则上不应该做测试，因为是下面保证的。这些是元婴的保证，但是不应该让元婴自己承重。但是我们也要瑞士奶酪，但是不应该每一层都检查。无知原则要保证」。2026-11-27：「仔细想了下元婴只需要知道type不需要知道几何。」
   - 落在代码里：数据基座不 import 系统层和用户态；派生数据不认识读它的人；系统之间不互相 import；元婴不认识什么是面。import 的守卫在 `test/workpiece-view-imports-guard.test.ts` 一带。
2. **单一职责原则**：user 2026-11-21：「不是为了抽象而抽象，而是单一职责，你觉得谁应该知道谁不知道谁」「以及每个东西必须有一个知道它的，应该是谁。（不能一直抽象逃避）」。
   - 【读法】每样知识（一条规矩、一样数据的意思、文件怎么写、一个键位）指得出唯一的主人；说「由上层定」之前先确认上层有这个住处。
3. **深模块窄接口原则**：规矩和做法集中在一个模块里面，对外的口窄。user 2026-11-20：「这个必须改，我们要生成一个深模块窄接口」（进门和落定的规矩只有一个入口）。
   - 接不上的时候停下来报，不绕着接：user 2026-11-29：「以及以后遇到要开口子的都需要和我汇报，而不是歪歪扭扭地接」。
4. **人类易懂原则**：user 说了这个名字，没有逐字给定义。【读法】user 要读得懂这个仓——
   - 只用词典里的官方术语和 user 定的昵称，不自己起名字、不用比喻（家族根 `CLAUDE.md`）；派生数据和 derived data 是同一个词，不写「算出来的数据」。
   - 不用「这」「那」「它」去指没有写出名字的东西；写意图，不写很碎的实现细节（user 2026-11-29：「汇报项目的时候说意图而不是具体的很碎的细节」「禁止用“这”“那”或者任何含糊的不精确的描述」）。
   - 几何的数据结构要动，先用人话讲给 user、等 user 看过。
   - 大局图要让人一眼看懂现在的样子。

- user 2026-11-24 列过全局的规矩是五条：「单一职责，无知，深模块窄接口， 大数据负债的定位，瑞士奶酪」（「大数据负债」AI 读作大数据负载，没和 user 对过）。某一层某一期的做法不要写成全局的规矩。

## 四、测试的规矩

user 2026-11-26：「我们系统的思考一下，你这些测试是不是严重的拖垮了我们的开发进度？」「甚至是很多 bug 本身都是测试导致的，很多的返工是测试里面的 bug，而不是代码里的 bug。」「好，常驻的只留三样，其他的是用来开发，而不是常驻。」

- **常驻的三样**：① 公共的随机乱走（经 document 的口；新命令登记进去就被走到）；② 存了再开；③ 红线（会写坏文件、会丢东西的那几条）。
- **别的测试只在开发时用**：施工的人想怎么写怎么写，跑过、报数，做完不留进常驻的那一套。
- 下面几条是统筹（Claude Fable 5.2）提的做法，user 回的是上面那句「好」，没逐条说：常驻的测试只许是算出来的对照（和从头算比、和笨办法比、撤到头和开头比、存开前后比），不写手抄期望值的；不把测试钉在内部的口上，改内部的口撞红了内部的老测试、公共乱走盖得住的就删；测试红了先怀疑测试；靠搜字眼的守卫撞到正经代码，先问守卫是不是圈大了；不做「每段故意弄坏几处」。added by Claude Fable 5.2 2026-11-26
- **什么时候跑**：
  - 改了程序：提交之前类型检查 + 全套跑一次（`npm test`；只跑被改动牵到的 = `npm run test:changed`；点名 = `node test/par.mjs --files=a.test.ts,b.test.ts`）。
  - 只动账和文档（上岸表、大局图、词典、`CLAUDE.md`、ai-docs）= 不跑任何测试；只改注释、重新生成接口头文件 = 最多一次类型检查；全套绿了之后只做了这两类的，不再跑（家族根 `CLAUDE.md`「记账不跑全套测试」，user 2026-11-29：「为什么记账也要跑全套」）。
  - **筑基、数据结构、架构的改动不跑无头浏览器的探针，也不用每件推开发版**；和手感、算法有关的才推（user 2026-11-29：「你这些无头测试是不是有点浪费时间，然后也不应该每次都开开发版，我的建议是和ux算法有关的推，筑基，数据结构架构的没必要每次推」）。
  - 浏览器自动化一律无头；有头要先问 user（家族根 `CLAUDE.md`）。
- **不量速度**：见第五节「只有在专门查找性能问题的时候才量速度」。测试、施工单、上岸表的行里不写量速度。
- **不拿旧的当标准**：不拿旧文件、冻住的转换结果、老程序的输出去要求新代码（大局图：老内核「不拿它的输出当标准」）。
- 元婴的保证（不变量清单）在元婴的测试里测，元婴的代码里原则上不查（第三节无知原则那段原话）。
- `test/` 里还有大量老程序的测试和 `test/probes/` 的探针，老的测试分档和自测入口两条在存档里，不当现行的规矩。

## 五、数据基座和系统的细则（2026-11-16 起陆续定的，现行）

- **2026-11-16 user 定（筑基期间；Claude Fable 5.2 记）：「持久化立宪」（user 2026-09-20）「三级拍子」（2026-10-25）两条作废（原文在存档 `ai-docs/20261129-claude-md-old-program-archive.md`），从新的文件格式定下来那天重新起算，新格式定的时候重写。** 原话：「原则是不破不立。大不了攒着不发版，做内部测试。」「如果你要进化的每一步都后向兼容的话那进化浪费的时间太长了」「实在不行文件格式跳一个大版本之前的所有文件都作废我都是可以接受的」；统筹提「9 月那条『永远能开』正式作废，从新格式定下来那天重新起算」，user：「可以」。同一轮定的：① **硬规矩：「以后除了property attribute之外没有任何truth」**——物体上的真相只有物体属性和图元属性两处；引擎外面靠着点线面的东西收进表（曲线变成一列、对称只存一半）。② 工程文件不再用 glTF 当壳，不再存烤出来的那一份；glTF 只做导入和导出（user：「当时发现gltf只有三角形，mesh接不住，brep更接不住的时候，gltf就没有意义了」「需要额外存一份烤出来的gltf我已经很烦了」）。③ 筑基期间只留一个不做任何承诺的内部存法（内存里是什么就原样写出去，下一版打不开就打不开）；新格式在筑基做完之后一口气设计。④ 不给老版本出补丁、不做损管；中间小版本的文件不值得花时间；文件坏了由 AI 手动修。经过和统筹的回答 = `ai-docs/talks/20261116-why-edge-cases-file-format-and-sealed-kernel.md`。
- **契约 = `ai-docs/20261124-yuanying-api-contract.md`（元婴的 API：写真相的、读真相的、读派生数据的）。加一个口、改一个名字、加一条语法糖（上层命令、拼出来的读法），都要 user 批，不许随手加**（user 2026-11-24：「语法糖也是需要我好好设计的而不是你随便乱加的，就是也要我approve，相当于以后我们的契约就是这个api」「语法糖以后在管，这个不归元婴」）。那一页现在是草稿，user 批之前不照它施工。added by Claude Fable 5.2 2026-11-24 · user 2026-11-29 重申（做派生数据基类时）：「以及以后遇到要开口子的都需要和我汇报，而不是歪歪扭扭地接」——接不上的时候停下来报要开什么口、为什么，不绕着接。edited by Claude Fable 5.2 2026-11-29
- **规矩挂在每条指令之后（user 2026-11-30 定，上岸表第 112 件；Claude Fable 5.2 记）**：每条命令跑完，元婴照这条命令碰过的查全部规矩，不过 = 拒这一条、回到这一条之前、手势照旧开着。元婴的承诺：除了一条命令正在跑的当中，任何时候读到的都满足不变量；发布出去的每一帧都查过，下游（显示、吸附、派生数据）信元婴，不再自己防。落定前只有不是命令跑出来的一步才查（user：「如果严格查过一样的东西就不查。不然查」）。写命令时记住两件：① 两条命令之间不许留着不成立的样子（行号指不准、摆出圈、角不在面的圈上）——要一起成立的写进同一条命令；网格的角和面要在同一条命令里加。② 规矩可以读一列里被动过的格原来的值（`RuleBefore`），不用为了找旧值整份查。讨论和做出来的样子 = `ai-docs/talks/20261130-rules-checked-after-each-command.md`。
- **不变量的登记处 = `ai-docs/20261124-invariants.md`**（2026-11-24，Claude Fable 5.2；user：「底层要保证不变量。上面就可以开心的vibe coding了」）：每多一条在乎的不变量写进那一页，并且落在底层（落定前的规矩、容器、工件写的面），不放在上层命令的检查里。命令分两级的设计 = `ai-docs/20261124-command-tiers-design.md`；命令清单（生成的）= `api/commands.md`。**上架清单**（每条命令从哪个不靠键盘的入口叫得到，生成的，缺入口不拦）= `api/command-shelf.md`，重跑 `node scripts/gen-command-shelf.mts`；给命令加界面入口 = 同时在 `src/interface/command-shelf.ts` 登记一行（自由建模右键菜单照 `src/freeform/tools/context-menu.ts` 的表生成，不用另登）（UX 表第 5 件，2026-11-30，Claude Opus 5.5）。
- **document、元婴的边界、派生的表怎么登记 = `ai-docs/20261124-document-and-yuanying-design.md`**（2026-11-24，Claude Fable 5.2；设计稿，user 点头之前不照它施工）。user 同日定：合租只许读，房客不往承重的表里加代码。
- **派生数据的两个前提（user 2026-11-29 定；Claude Fable 5.2 记）**：① 不带真相里没有的信息（任何时候都能只凭输入从头算出一模一样的）；② 扔了只会慢，不会错。不满足的不是派生数据，是真相，放进文档模型。生命周期 = 在多大范围里存在：一个函数里做完就丢的用局部变量，不立派生数据；只要一段时间的，谁要谁建、用完 close。写在 `src/derived-data/base.ts` 头注释和 `ai-docs/20261129-derived-data-base-class-proposal.md` 第十二节。
- **新立一样派生数据 = 继承 `src/derived-data/base.ts` 的 `DerivedData`**（2026-11-29，上岸表第 76 件，user 批；Claude Fable 5.2）：子类只说两件事——听谁（`listen`）、怎么派生（`compute` / 可选 `patch` / `photo`）；订阅、记脏、登名单、对账归基类，不再手写。接法只有「订阅变动」一种，每样派生数据自己订阅，没有总调度。输入三类同一个形状：文档模型（`subscribeChanges`，原来叫 `cursor`）、别的派生数据、壳更新的参数（`DerivedDataInputParameter`）。讨论和原话 = `ai-docs/20261129-derived-data-base-class-proposal.md`（做出来的样子看第十一节）。已经接上的：三角形的缓存（第 76 件）、元婴里面原来手写的四样（第 93 件，2026-11-29：部件图 `src/derived-data/part-graph/`、依赖图 `dependency-graph/`、实例化物体的表 `instanced-objects/`、没存的 asset 的清单 `unsaved-assets/`；整份只有一份、照账补的继承 `src/derived-data/unkeyed.ts` 的 `UnkeyedDerivedData`，照部件图抄；每样东西一份的不许用它，照实例化物体的表：每一份自己开一本账、补的时候取）。规矩上 `asks` 那一格删了，别再找、吸附对象（第 78 件，v 号没升、没推开发版；它是第一样「上游是另一样派生数据」的，照它抄：`listen(上游那样派生数据, …)` + `compute` 里用 `read(上游, key)`）。**名单 = `src/derived-data/subscribers.ts` 的 `DerivedDataSubscribers`（第 93 件；user 定的名字）：登记的是派生数据对象本身，不是 `DerivedData` 的不收；「承重」「什么时候扔」两栏删了；老的 `DerivedList`、辅助类 `Derived`、`src/document-model/derived/` 都没了，别再找。行号反查、编辑态的列不上名单，由 document 另外拿着；交给显示的三角形和线（`src/derived-data/display-geometry/`，名单上 `DisplayGeometry`）第 96 件接上了（2026-11-29）；引擎手里显卡上的那一份不是派生数据、不上名单；选中的标记（`src/derived-data/selection-marks/`，名单上 `SelectionMarks:<根>`，选区是壳 set 进去的参数）和它读的几何的外框（`src/derived-data/geometry-bounds/`，名单上 `GeometryBounds`）第 103 件接上了（2026-11-29，edited by Claude Opus 5.5）；选中的部件画外框，不涂选中色。**三角形的缓存、吸附对象、交给显示的三角形和线不经任何注册单：谁要谁问文档拿，第一次问才开 = `src/derived-data/of-document.ts`（`snapTargetsOf` / `displayGeometriesOf`；有哪几种几何、各用哪份做法只写在这一个文件）。`document.derived.get("ShapeDisplay")`、`get("SnapTargets")` 没了，别再找。**基类不给细节的口（user：「细节可以先丢给子类，以后有第二个用户了再做」）。**派生数据只保新鲜，不判断留不留；释放归财政部（上岸表第 111 件，2026-11-30，Claude Fable 5.2；user 11-29：「派生数据负责的是新鲜度的正确性，订阅制度是为了这个。别的机制不要走订阅制度」「财政部管内存回收的节律」）**：① 订阅只用来保新鲜，不许为了释放去订阅；一样东西被删了，派生数据照旧自己当场放（「那样东西不在了 → gone」）。② 基类有一个被叫才做的动作 `releaseUnless`（照问法放）：叫的人递一个问法「这一份还要不要留」，留着哪几份不出派生数据。③ **derived query（派生查询；名字 user 定的）**：派生数据这一家的，住 `src/derived-data/`，输入同样只有三类、同样不认识上面；不存任何东西，所以不订阅、不上名单、不继承 `DerivedData`。第一条 = 「一样东西在不在部件树里」`src/derived-data/in-part-tree/`（读实例化物体的表的 `instancesOf`；根是配置进来的，现在只配壳开着的那一个场景）。④ **财政部 = `src/systems/resource-management/`**（名字 user 11-30 定；11-30 晚 user 把它放进基础设施层，目录没搬）：壳说「一步落定了」就过一遍，现在只有一条规矩——不在部件树里的几何，键是几何的四样派生数据（三角形的缓存、吸附对象、交给显示的三角形和线、几何的外框）放掉留着的那一份；不带时限。经 `of-document.ts` 的 `releaseGeometryDerivedData` 转问法，元婴的 API 没加口。⑤ 第 106 件的做法（`UnkeyedDerivedData` 交细账的口 `details` / `tell`、部件图报翻转、`src/derived-data/orphans.ts`、四样各自听部件图）拿掉了，别再找。** 「每样东西照戳留一份」这一套 11-29 整套拿掉了，别再找：文档注册单上的 `addPerAsset`、名单库里的 `KeepByStamp`、元婴读的面上的 `modifiedInStep`、工件上的窄的读法 `narrowReader`（后两样 user 11-29：「拿掉，以后统一走新的机制」）。想知道哪里动过只有订阅变动这一种，不再加「比戳」「问这一步写过没有」这类口。 吸附对象里有两张「自己的面」的表（点、线段各一张；上岸表第 81 件，2026-11-29）：只给拾取和对齐吸附判遮挡当免检名单用，不是通用的拓扑邻接（那个问元婴的反查）；原来计划单立的「挨着的关系」adjacent-relationship 没立，别再找。
- **为了性能要加派生数据（derived data：表、索引、跨步留着的缓存）：先上报统筹和 user，不自己加；有需要就说，别因为要上报就憋着**（user 2026-11-24：「如果为了性能需要需要加derived data的时候就相当于是修仙小说里面涉及元婴/神魂的功法，高风险高reward。需要escalate fable & human. 但是有需要鼓励说。」）。范围（user 同日批）：承重的（规矩或者写之前要问它的），或者跨步留着、照账补的，要报；一次调用里从头算、用完就扔的不算。拿不准就问。词（元婴、document、承重的表）在 `ai-docs/20261119-two-kinds-of-data-definition.md` 第〇节。added by Claude Fable 5.2 2026-11-24
- **只有在专门查找性能问题的时候才量速度；高效由上层架构设计来保证，不靠量速度**（user 2026-11-28 深夜拍的，原话：「只有在专门查找性能问题的时候才量。我们的高效由上层架构设计来保证。而不是量速度」；同一条消息里把记忆和家规里别的「先量后优」「先量当前尺度」「写实测数字」的说法全部作废：「这些都是你擅自加的」。起因 = 上岸表第 63、65 件的施工单里被写进了「量一下搬前搬后多少毫秒、慢了停下来报」，做的会话真去量了，user：「数据结构整理都没完成就量速度。有意义吗？半辆赛车的速度有意义吗？」；前一天 11-27 user 已经说过「一刀做完前不要量性能」「如果一个东西马上要改掉，严禁测试它的性能」）。下面是读法（Claude Fable 5.2 归纳，user 没逐字说；user 改口以 user 为准）：① 施工单、待办行、交接里不写量速度的要求，不设「慢了就停下来报」的门；整理结构、搬模块、清耦合的活，验法只有行为不变和守卫。② 快不快先看结构：每帧的事只跟改动量走、人按一下的事可以过一遍整份（全局规矩里已有），这是设计时就定下的，不是量出来的。③ 读代码看得出快慢的，直接说判断，标「没量」。④ 要量的只有一种时候：user 说卡了、或者 user 专门开一件查性能的活。added by Claude Fable 5.2 2026-11-28
- **源码目录的规矩（user 2026-11-28 深夜定，做上岸表第 63 件时；Claude Fable 5.2 记）**：`src/derived-data/<一样派生数据>/`（派生数据：按产出的东西分，缓存本身和「从某种来源怎么算它」的做法住同一个目录，如 `src/derived-data/tri-mesh/`）；`src/systems/<系统名>/`（各家系统）；`src/document-model/`（元婴那一层的）；`src/interface/`（最上面那一层）；`src/utilities/`（各种小库）；五类之外 2026-11-30 加一个 `src/catsup-file/`（文件库，基础设施层里和小库并排；user：「然后源码目录下面单开」）。原话：「src/derived-data/mesh, 然后之后的东西都这么搬 src/systems/system-name/ src/document-model/ 这里放元婴层的 src/interface/ 这里放上面的 src/utilities/ 这里放各种小库 这个规矩记好，以后慢慢往里面搬迁，然后搬迁的任务也记账」（`mesh` 随后改成 `tri-mesh`：「应该是tri-mesh吧，如果是那个故意三角化的网格」）。新写的东西直接照这个放；老的慢慢搬，账 = `ai-docs/20261128-todo-before-landing.md` 第 70 件。已经搬的（11-28）：`src/derived-data/tri-mesh/`（三角形的缓存）、`src/derived-data/snap-target/`（吸附对象；11-29 上岸表第 78 件之前叫「能吸的样子」`snap-shape`）、`src/systems/snap/`（吸附）、`src/systems/pick/`（拾取）。11-29（上岸表第 77 件，v0.19.120，Claude Fable 5.2）又搬了十六个：`lib/` 下的四个小库 → `src/utilities/`（`exact-math`、`geometry`、`units`、`binary-layout`）；`lib/` 下元婴的九个库 → `src/document-model/`（`undo`、`asset-workpiece`、`asset-commands`、`command-registry`、`dependency`、`derived`、`document`、`expansion`、`catsup-file`）；`src/select` → `src/systems/select/`；`src/tools` → `src/interface/tools/`、`src/workbench` → `src/interface/workbench/`。没搬的和为什么 = 上岸表第 86 件那一行的名单。11-29 之前写的文档里的 `lib/undo` 这一类老路径照这张对照读，没有逐篇改。`src/derived-data/` 的上游只能是元婴、别的派生数据、和外面递进来带戳的输入（相机，壳放进参数）；仍然不认识上面任何一家系统：不 import 编辑引擎、读的系统、最上面那一层，相机的形状它自己定（守卫在 `test/workpiece-view-imports-guard.test.ts`；上岸表第 80 件改写，user 11-29「同意」，edited by Claude Opus 5.5）。
- **几何类型（geometry type）= `src/document-model/geometry-type/`**（上岸表第 99 件，2026-11-29，Claude Fable 5.2；设计稿 `ai-docs/20261129-geometry-type-layer-proposal.md`，做出来的样子在第九节）：元婴里知道「有哪几种几何类型、每种的真相列、表和表之间怎么连」的那一层，不知道怎么改几何。注册制，登记着 mesh、brep（只有名字）、empty；规矩 `geometry-type` 每条命令之后只查这条命令碰过的行（上岸表第 112 件）、打开文件时整份查。**加一种几何类型 = 往登记册登记一条（名字、真相列、规矩），再在 `src/derived-data/of-document.ts` 给它登记派生数据的做法。** 记住三件：① 定义没写 `geometry_type` 或者写的不是登记过的名字 = unknown-type，它的表写不了——要挂自己的表的定义写 `empty`；② mesh 的定义从建出来那一条命令起真相六列就在：标准的登记单里 `asset.add` 在同一条命令里照几何类型的登记建好（上岸表第 112 件，2026-11-30）；自己写的命令里新建定义（不是抄一份）要自己叫 `GeometryTypes.addTruthColumns`；③ `geometry_type` 不能直接改写。要知道一样东西写着哪一种，问 `geometryTypeName`，不自己按键读。
- **不是到处通用的算法，先放在用它的那个引擎里；有两个引擎共用了才进小库**（user 2026-11-29，谈屏幕索引的算法放哪时：「这个都不是universal的，可以先放引擎里面，只有当有两个引擎共用的时候才进小库。然后这个规则记账一下」；Claude Fable 5.2 记）。「引擎」指哪一层 user 没逐字说，做的人读作「用它的那一家」；拿不准时问。
- **做拾取、吸附、工具、硬表面、对称（修改器）之前先读 `ai-docs/20261123-snap-engine-data-needs.md`**（2026-11-23，Claude Fable 5.2；user 让留档并指路）：对齐、推理、吸附引擎向几何要什么数据，只看数据结构——核心只吃一张平的「吸附目标」清单；向几何要的只有点、线段、平面上的多边形、三角形四样；第七节是「每个部门交一份能吸的样子」的提案（没点头）。**做复制粘贴、口岸、素材架、导入之前先读 `ai-docs/20261123-copy-paste-data-needs.md`**；**设计修改器、把对称装回来之前先读 `ai-docs/20261123-mirror-data-needs.md`**；**开第二个实验室（贴图和画）之前先读 `ai-docs/20261123-texture-paint-data-needs.md`**；**谈硬表面归一、把硬表面接回来之前先读 `ai-docs/20261123-hard-surface-data-needs.md`**；**做导入导出之前先读 `ai-docs/20261123-import-export-data-needs.md`**（同一套做法的第二份：老程序里是两种贴，各要什么数据，哪些新地基上还没有位置）。同一夜的另两页：V2.0 欠的账 `ai-docs/20261123-v2-debt-ledger.md`（每砍一样、每用一处省事的写法当场加一行）；长计划单 `ai-docs/old-big-pictures/20261123-situation-map-v6.svg`；修改器的思路 `ai-docs/talks/20261123-modifier-two-layers.md`。
- **查 Blender 的做法，先翻本机这份官方手册（5.3，英文，离线）= `~/jupyter/third-party/blender-manual/blender_manual_v530_en.html/`**（2026-11-27，Claude Fable 5.2；user 给的压缩包，原话：「解压放到wsl里面方便你查找，然后catsup的claude.md说一下指路」）。是一棵网页，直接搜：`grep -rli "<词>" <那个目录>/modeling/meshes --include=*.html`。编辑模式的工具栏 = `modeling/meshes/tools/`；点、边、面、网格四个菜单 = `modeling/meshes/editing/{vertex,edge,face,mesh}/`（一个操作一页）；选择 = `modeling/meshes/selecting/`；网格由什么组成 = `modeling/meshes/structure.html`。手册讲的是用法：数据结构和算法手册里没有，那要看源码（GitHub 上的 `blender/blender`，从这台机器 raw.githubusercontent.com 打得开；官网的手册站和开发者站是 403）。这是第三方的东西：不进仓、不改；换了新版本就另放一个带版本号的文件夹，把这一行改过去。
- **代码流程图 = `ai-docs/20261026-pipelines.md`**（家族规矩「代码流程图 ritual」；created 2026-10-26 by Claude Opus 5.5）：哪个操作走哪条共用流程（结算机 / 擦边裁决 / 装载 / 每步之后 / 预演 / 马后炮 / 渲染 / 修复 / 文件）+ 工作流亚种参数 + 每一步干什么、随模型还是随改动涨。**改流程（新动词 / 新共用流程 / 改某一步 / 新亚种）同一个 commit 更新它。**（不要求写实测的数：user 2026-11-28 作废，见下面「只有在专门查找性能问题的时候才量」。）

## 六、提交、版本、上线

- **版本 SSoT = `src/version.ts`**（`./bump.sh vX.Y.Z-YYYY-MM-DD`）；package.json 只跟着记。minor = 新纪元需人类同意（0.3.0 = user 2026-09-02 定调）。
- **平时怎么提交和推**：直接在 main 上提交。改了随 app 发出去的东西而且要推开发版 = `bash scripts/build.sh`、升补丁号（`./bump.sh`）、`git push github main && git push origin main`（推 github 的 main 就上开发版）；筑基、数据结构、架构的改动攒在本地 main，不用每件推（第四节）。推正式版先问 user（家族硬规则 #5）。同一时间可能有别的会话也在这个仓的 main 上提交：提交时只点名自己改的文件，不用 `git add -A`、不动别人没提交的改动。
- **用了分支的时候，合进主分支并推到两个远端只走 `bash scripts/ship-main.sh <分支>`**（现在平时直接在 main 上做，用不上；见上一条）（任何一步不对就停；加 `--check` 只核对、不合不推；它不跑测试，红线那一小组照旧另跑）。起因 = v0.19.67、v0.19.68 两次手敲的命令串里合并失败没被截住、后面的推送照跑；统筹定成脚本，user 11-13「加，你来加」。added by Claude Fable 5.2 2026-11-13
- **上线道 = 公开工坊道（user 2026-09-06：「上线就是和 weebpaint 一样，源码和 ai docs 应该也有，就是别人可以接手的状态」；隐私分拣已跑：journals 从未入史、无密钥/绝对路径）**：源仓公开于 GitHub `fangzhangmnm/catsup`（远端 `github`；`origin` = OneDrive bare 备份，**两边都推**）。部署 = WeebPaint 同款 `.github/workflows/deploy.yml`（main→`/dev/`，prod→`/`；prod 分支未建时根为占位页；不重 build，各分支自己 commit 好 dist）。日常：`bash scripts/build.sh` → commit → `git push github main && git push origin main` → 约 1 分钟后 **https://catsup.weebpaint.com/dev/**（正式版 = `https://catsup.weebpaint.com/`；2026-11-04 搬家，旧址 `fangzhangmnm.github.io/catsup/` 整站 301 过来，清单 = 家族根 `ai-docs/20261103-catsup-domain-move.md`；这句按 user 11-04「改」改的，edited by Claude Fable 5.1）。push prod = `git push github main:prod`，硬规则 #5 必问；**推完 prod 那次 run 一定失败（Pages 环境保护只准 main 部署：「Branch prod is not allowed to deploy to github-pages」），站点靠 main 那次 run 把 prod 树拼进根 → 推完跑 `gh workflow run "Deploy Pages" -R fangzhangmnm/catsup --ref main`，再探根上的新包 `/catsup/dist/catsup-<hash>.mjs`（2026-10-30 v0.17.67 实测 20 s 切换；Claude Opus 5.5）**；有 prod 后再抄 WeebPaint `kick-pages.sh`（两 ref 同 sha 的 Pages 去重坑）。**Pages 部署出问题先读家族 SSoT `../20260524 WeebPaint/ai-docs/20260530-lessons-pages-deploy-race.md`（坑一 race / 坑二 同 sha 去重 / 坑三 `Multiple artifacts named "github-pages"` 硬失败——2026-09-07 ac0cacc 本仓撞过，处方 = `gh workflow run "Deploy Pages" --ref main` 起新 run，别 rerun 同 run）；验证一律探 content-hash bundle URL（`/dev/dist/catsup-<hash>.mjs?probe=$RANDOM`），不探 index.html（600 s CDN 缓存骗人）。edited by Claude Fable 5.1

## 七、别的现行规矩

- **给上岸表、UX 表里的工作项目排序、重新给号的规则 = `ai-docs/20261129-reordering-work-items-rules.md`**（每张表各自照这份规则编号）（user 2026-11-29：「把排序任务的规则写一个md，catsup的claude.md引用」；user 说「整理排序」「重新排序」时先读它：排之前读懂大局图；顺序是最合理的施工顺序；没做的从最后一件做了的号后面接着数；每件写意图、用词典里的词、不用含糊的指代）。added by Claude Fable 5.2 2026-11-29
- **和显示有关的东西尽量归画风；渲染引擎的「标记」（`Mark`）只留给选中的东西**（user 2026-11-29，倒角后段与段之间的线看不见时：「首先，上一个问题，淡线归画风」「以后显示相关的都尽量归画风」「然后，点能不能不要用编辑标记」「只有selected才用编辑标记」；「编辑标记」是 AI 前一句临时起的词，user 照着用，指的是渲染引擎接口里的「标记」）。【读法】软边淡线、网格的点由画风画，不再经选中的标记交给渲染引擎；选中的面、边、点照旧是标记。落地 = 上岸表第 110 件（v0.19.126）：渲染引擎一帧的输入有「正在编辑的那一层」（`FrameInput.editing`，不含孩子），那一层的点和软边淡线的样子在 `src/look/points.ts`。讨论 = `ai-docs/talks/20261129-soft-edges-and-points-belong-to-look.md`。added by Claude Opus 5.5 2026-11-29
- **设计讨论日记 = `ai-docs/talks/`**（按主题一个文件；user 10-30「设计讨论记得实时帮我记录日记。我之前的几轮问题和对话也落盘。根据主题记录」）：讨论当轮就写——user 原话照抄 + 两边说法 + 状态（拍了 / 没拍 / 落地版本）；没拍的不是规矩。索引 `ai-docs/talks/README.md`。
- **收件箱 = `ai-docs/inbox/`**（user 10-30「你自己开一个inbox」；照 WeebPaint 便条箱的形状，created 2026-10-30 by Claude Opus 5.5）：别的会话 / 兄弟仓给 CatsUp 留的便条，一张一个文件 `yyyymmdd-from-<哪来>-<事>.md`。开工先扫一眼；看完在便条末尾签「已阅」，不删。
- **app 界面里不出现「SketchUp」（含缩写「SU」）这个词（user 2026-10-28「不要在app里面用sketchup这个词。就叫硬表面建模，或者之后我再想个概念」）**：工作台叫硬表面建模，brep 身体叫「硬表面体」；代码注释 / ai-docs 不在此列。edited by Claude Opus 5.5
- **调参纪律（user 2026-09-08 拍板，全仓）**：每个有物理意义的参数按自己的量纲独立定义（米/度/CSS px/秒），不从会影响一大堆东西的共享参数推导；想改 a 就改 a 的常量，没有就先立一个。反例 = 为改 Z 轴线容差去动 VR 虚拟屏视场（A17 记录）。
- **坐标约定（2026-09-01 立，edited by Claude Fable 5）**：**右手系，+Z 上（SU 蓝轴），+X 红，+Y 绿=北**；X×Y=+Z。渲染适配层不得引入 Y-up（three 只在 `src/minccino/providers/three/`，相机全由 `src/view/camera.ts` 纯数学喂）；SU 同款 RGB=XYZ 配色是家族契约。OBJ 出入口在文件边界做 Y-up 互换，仓内永远 Z-up。
- **图标**：`python3 "../20260708 SVG Icons/extract-icons.py" assets/icons.svg <ids> --catalog --overwrite` → `python3 scripts/inline-sprites.py`（build 门）。`push-pull` 是 fable 2026-09-06 自画的**待过目**图标（库 PENDING 层），user 过目前别当定稿。
- **命令做成可以扔的模块（user 2026-10-26「以及这些修复的东西即使可能代码量不大，但是也做成可以扔的模块化的，最好是各种命令都这样」；edited by Claude Opus 5.5）**。老程序里的做法（修复模块、指令注册表）在存档里；新程序的命令登记看元婴的契约和 `api/commands.md`。
- **慢的事先问、不为性能静默不做（user 2026-10-26「然后不要因为性能静默不做，宁愿弹警告问yes no。诚实性问题」；edited by Claude Opus 5.5）**：会让人等很久的（大物体上擦线等）弹应用内确认框（不用系统弹窗），说清做什么、估计多久、估计怎么来的，做 / 不做由 user 选，不做照实报；算法里因为试的次数上限放弃的也要报出来。
- 几何 spec 本体 = `journals/20260627 SketchUp drill.md`（五公理 / face-finding 管线 / 膜生命周期事件表）。`journals/` 是纯人类区：AI 永不写、不删、不整理（`journals/*discussion thread.md` = user 抄的聊天记录，不当 spec 读）。
