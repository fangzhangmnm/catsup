# CatsUp 现行规矩

> Claude Code · 2026-12-21。从旧入口 `CLAUDE.md` 摘的：只写在那里、现在还管用、别的入口页没写的规矩。user 同日：「搬之前要先核一遍，把只写在 CLAUDE.md 里、现在还管用的规矩挑出来，免得搬走之后没人读到。」
> 原文整份 = [存档](20261221-claude-md-archive.md)，每条末尾的「原 N」是存档的行号，原话、日期、来龙去脉都在那里。标〔读法〕的是 AI 的归纳，user 改口以 user 为准。逐条对的是字句，没有逐条对代码；和代码矛盾时信代码。
> 四层、无知原则在[项目地图](20261221-project-map.md)，测试、提交、推送、文件格式在[本仓流程](20261221-workflow.md)，这里不重写。

**怎么用**：第一节每次开工读。第二节只读要动的那几行，动手之前照行号去存档读原文。

## 一、每次都要守的

### 停下来先问 user 的

- 元婴的 API 加一个口、改一个名字、加一条语法糖。接不上就停下来说要开什么口、为什么，不绕着接。契约 = `20261124-yuanying-api-contract.md`。〔[原 453](20261221-claude-md-archive.md#L453)〕
- 为了性能加派生数据（承重的，或者跨步留着的）。有需要就提，别憋着；一次调用里用完就扔的不算。〔[原 510](20261221-claude-md-archive.md#L510)〕
- 编辑相关的新界面元素（新的一种浮窗、条、面板、横幅、弹出）。往现有容器里加一格不算。目的是 VR 移植时好整理。文件报错相关的除外。〔[原 536](20261221-claude-md-archive.md#L536)〕
- 升任何一个 major；内核的列和 property 加一样、少一样。升 major 要配「读旧 major」的代码，打开时弹一次框。〔[原 450](20261221-claude-md-archive.md#L450)、[原 425](20261221-claude-md-archive.md#L425)〕
- 新开一种浏览器存储；往键盘白名单里加一个键；加一种新颜色；改输入接口 `InputReceiver`、界面接口的成员。〔[原 202](20261221-claude-md-archive.md#L202)、[原 300](20261221-claude-md-archive.md#L300)、[原 308](20261221-claude-md-archive.md#L308)〕
- 几何的数据结构要动：先用人话讲，user 看过再动。〔[原 350](20261221-claude-md-archive.md#L350)〕

### 设计和性能

- 不量速度。只有 user 说卡了、或者专门开一件查性能的活才量。快不快先看结构；读代码看出来的直接说判断，标「没量」。施工单里不写量速度的要求。〔[原 511](20261221-claude-md-archive.md#L511)〕
- 单个物体照最坏情况设计：整个物体一批做完的那一下（全选、整份挪、整份存）先写出来。场景这一级没定。planar-brep 不照这一条，它有自己的六句，头一位是局域性。〔[原 512](20261221-claude-md-archive.md#L512)、[原 225](20261221-claude-md-archive.md#L225)〕
- 慢的事先问做不做，不为性能静默不做；算法放弃了也照实报。〔[原 546](20261221-claude-md-archive.md#L546)〕
- 做之前问一句 = 弹窗模块的 `ask`，只问 yes / no。〔[原 117](20261221-claude-md-archive.md#L117)〕
- 不是到处通用的算法先放在用它的那个引擎里，有两家用了才进小库。〔[原 515](20261221-claude-md-archive.md#L515)〕
- 每个有物理意义的参数照自己的量纲独立定义，不从共享的参数推。〔[原 541](20261221-claude-md-archive.md#L541)〕
- 微调手感之前先保证仪表是对的；发现仪表错了先修仪表，不将错就错。〔[原 542](20261221-claude-md-archive.md#L542)〕
- 容差能是零就是零；不是零的登记进 `20261216-render-correctness-and-precision.md` 第五节。画和显示不一样 = 当场说出来、记进那一页。〔[原 60](20261221-claude-md-archive.md#L60)〕
- 真相只有 property 和 attribute 两处。派生数据不带真相里没有的信息，扔了只会慢、不会错。〔[原 452](20261221-claude-md-archive.md#L452)、[原 508](20261221-claude-md-archive.md#L508)〕
- 文件里挂的不认识的列、property、键，要过得去。列没有角色，角色由 property 里的条目指派；程序只查合不合法。〔[原 417](20261221-claude-md-archive.md#L417)、[原 418](20261221-claude-md-archive.md#L418)〕
- 不拿旧文件、老内核的输出当标准去要求新代码。〔[原 380](20261221-claude-md-archive.md#L380)〕

### 屏幕和约定

- 窗口大小不进任何 3D。屏是唯一的视口，长度只用手感像素或者渲染像素；想读画布、窗口的尺寸 = 先停下来。〔[原 54](20261221-claude-md-archive.md#L54)〕
- 右手系，+Z 朝上；X 红、Y 绿、Z 蓝。渲染那一侧不许引入 Y 朝上；OBJ 在文件边界换。〔[原 543](20261221-claude-md-archive.md#L543)〕
- app 界面里不出现「SketchUp」和「SU」。工作台叫硬表面建模。〔[原 540](20261221-claude-md-archive.md#L540)〕
- 出门的名字（存进文件的、命令、参数、配置）一律 snake_case；起名先看用语规范。改出过门的名字 = 改名表加一行。〔[原 17](20261221-claude-md-archive.md#L17)、[原 437](20261221-claude-md-archive.md#L437)〕
- 说「底座」写明是系统的底座还是工具的底座。〔[原 232](20261221-claude-md-archive.md#L232)〕
- 界面上固定的说明不常驻，放进「?」；字号、行高、间距只用 `styles.css` 开头那张表里的变量。〔[原 188](20261221-claude-md-archive.md#L188)、[原 199](20261221-claude-md-archive.md#L199)〕
- 界面上写的快捷键从键表查，不手抄。〔[原 302](20261221-claude-md-archive.md#L302)〕

### 做活的习惯

- 截图是看新做出来的东西的；「别的没变」先比边界上过的数据；同一个问题上拍第二遍就停一下想值不值。〔[原 373](20261221-claude-md-archive.md#L373)〕
- 源码放哪：`src/derived-data/<一样>/`、`src/systems/<系统>/`、`src/document-model/`、`src/user-space/`、`src/utilities/`、`src/catsup-file/`。〔[原 513](20261221-claude-md-archive.md#L513)〕
- 找引用、改符号的名字 = `node scripts/ts-lang.mts refs|def|type|rename`，不用 grep 换字。〔[原 532](20261221-claude-md-archive.md#L532)〕
- 查 Blender 的做法先翻本机的官方手册 `~/jupyter/third-party/blender-manual/`。〔[原 517](20261221-claude-md-archive.md#L517)〕
- 设计讨论当轮记进 `ai-docs/talks/`，原话照抄，写明拍没拍。开工扫一眼 `ai-docs/inbox/`，看完签「已阅」。`journals/` AI 不写不删。〔[原 538](20261221-claude-md-archive.md#L538)、[原 539](20261221-claude-md-archive.md#L539)、[原 547](20261221-claude-md-archive.md#L547)〕
- 省事的写法、砍掉的东西当场记进欠账表 `20261123-v2-debt-ledger.md`；没做的事进三张待办表。给待办表重新排号照 `20261129-reordering-work-items-rules.md`。〔[原 229](20261221-claude-md-archive.md#L229)、[原 530](20261221-claude-md-archive.md#L530)〕
- 改了流程（新动词、新共用流程、改某一步）= 同一个提交更新 `20261026-pipelines.md`。〔[原 518](20261221-claude-md-archive.md#L518)〕

## 二、动哪一摊，先知道什么

左边对上要动的东西，中间是最容易做错的一两句，右边是存档的行号（要读原文）和专门的页。

### 界面和交互

| 动什么 | 先知道 | 原文 |
|---|---|---|
| 工具选项 | 一格 = 声明里一行。`stored` 是存进文件的键，`pinned` 是摆在哪，`when` 是什么时候露 | [原 20](20261221-claude-md-archive.md#L20)、[原 21](20261221-claude-md-archive.md#L21) |
| 加一把工具 | 变体明写自己是哪一种；工具里不写选的代码；带量的写 `lastStepEdit()`；整把用不了写 `premise`。先读 `20261202-mode-tool-conventions.md` | [原 276](20261221-claude-md-archive.md#L276)、[原 278](20261221-claude-md-archive.md#L278)、[原 287](20261221-claude-md-archive.md#L287)、[原 146](20261221-claude-md-archive.md#L146) |
| 界面接口 `src/user-space/interaction/` | 界面零件只画 `display`、交动作，不读文档、不跑命令；带规则的东西住交互，适配器只翻译 | [原 245](20261221-claude-md-archive.md#L245)、[原 283](20261221-claude-md-archive.md#L283)、[原 275](20261221-claude-md-archive.md#L275) |
| 现在在哪一层、选区 | 问 `activePath`，不读视图里那一格；换层不写选区 | [原 246](20261221-claude-md-archive.md#L246)、[原 247](20261221-claude-md-archive.md#L247) |
| 输入：指针、键盘、滚轮、右键 | 只从 `input-abstraction/index.ts` 取；别处不在 window、document、画布上听；「确定」「取消」「右键」是音位；每一帧用这一帧的 `pf`、`vp` | [原 297](20261221-claude-md-archive.md#L297)、[原 309](20261221-claude-md-archive.md#L309)、[原 303](20261221-claude-md-archive.md#L303)、[原 304](20261221-claude-md-archive.md#L304) |
| 浮窗、弹窗、菜单 | 浮窗走 `float-host.ts`，开关只有窗口系统拨；弹窗写 `dialog()`；弹出的菜单走 `openMenuLayer` | [原 137](20261221-claude-md-archive.md#L137)、[原 145](20261221-claude-md-archive.md#L145)、[原 306](20261221-claude-md-archive.md#L306)、[原 131](20261221-claude-md-archive.md#L131) |
| 窗里的字段 | 声明 + 预制块 + `section-pane.ts`，不自己拼行。先读 `20261215-ui-panel-conventions.md` | [原 195](20261221-claude-md-archive.md#L195)、[原 198](20261221-claude-md-archive.md#L198)、[原 147](20261221-claude-md-archive.md#L147) |
| 大纲窗、层级、图层页、资源页 | 加一页 = 写一个 `HierarchyControlPage`；一行的开关走 `status`，动作走 `menu` | [原 219](20261221-claude-md-archive.md#L219)、[原 253](20261221-claude-md-archive.md#L253) |
| 物件设置窗口 | 加一摊 = 写一家节的来源；指针不跟着选区变 | [原 266](20261221-claude-md-archive.md#L266)、[原 194](20261221-claude-md-archive.md#L194) |
| 右键菜单 | 只放即时命令；排在哪只在中心表 `CONTEXT_TABLE` 写一行 | [原 301](20261221-claude-md-archive.md#L301)、[原 489](20261221-claude-md-archive.md#L489) |
| 左栏 | 只在放置表 `placement.ts` 里写 | [原 284](20261221-claude-md-archive.md#L284)、[原 286](20261221-claude-md-archive.md#L286) |
| ☰ 菜单、离线壳 | 页面这一级的项加在 `boot.ts` 的 `pageMenu.items`，写 `tab` | [原 168](20261221-claude-md-archive.md#L168)、[原 184](20261221-claude-md-archive.md#L184) |
| 鼠标光标、图标 | 光标全部自己画，表在共享图标库；图标 extract 之后跑 `inline-sprites.py` | [原 177](20261221-claude-md-archive.md#L177)、[原 544](20261221-claude-md-archive.md#L544) |
| 相机 | 只有摄像机模块转相机，输入模块只交「视角」 | [原 299](20261221-claude-md-archive.md#L299) |

### 画风和渲染

| 动什么 | 先知道 | 原文 |
|---|---|---|
| 画风的轴、预设、屏幕 | 引擎只认轴的值，不认画风和机器的名字；每一格只有一个预设能填它；文件里存轴的值加名字 | [原 63](20261221-claude-md-archive.md#L63)、[原 58](20261221-claude-md-archive.md#L58)、[原 59](20261221-claude-md-archive.md#L59)、[原 47](20261221-claude-md-archive.md#L47) |
| 屏幕表里的一块屏 | 先考古物理规格和 user 明说过的话；AI 填的、user 只回「可以」的不是真相 | [原 57](20261221-claude-md-archive.md#L57) |
| 把手、高亮、吸附点、编辑线 | UX 只交「词 + 几何」，颜色和粗细只在 `src/look/ux/answer.ts` 答；加一种 = 加一个词 | [原 48](20261221-claude-md-archive.md#L48)、[原 55](20261221-claude-md-archive.md#L55)、[原 52](20261221-claude-md-archive.md#L52) |
| 渲染引擎 | 面的深度是真的，不为线让路；先理清一帧有哪几张图再动手；加效果记进渲染纪元的账 | [原 60](20261221-claude-md-archive.md#L60)、[原 56](20261221-claude-md-archive.md#L56)、[原 118](20261221-claude-md-archive.md#L118) |
| 天空盒 | 改之前先另存原版 | [原 61](20261221-claude-md-archive.md#L61) |

### 几何、部件、命令

| 动什么 | 先知道 | 原文 |
|---|---|---|
| 加一条命令 | `defineCommand`，登记进表；用户态只经 `APIRegistry` 叫；系统层写表用 `ctx.openCommand`；没有不查类型的入口 | [原 455](20261221-claude-md-archive.md#L455)、[原 459](20261221-claude-md-archive.md#L459)、[原 224](20261221-claude-md-archive.md#L224) |
| 元婴、规矩、撤销、手势 | 两条命令之间不许留着不成立的样子；只有开这一步的人能加命令。机制图 = `golden/元婴的机制.svg` | [原 504](20261221-claude-md-archive.md#L504)、[原 235](20261221-claude-md-archive.md#L235)、[原 234](20261221-claude-md-archive.md#L234)、[原 226](20261221-claude-md-archive.md#L226)、[原 506](20261221-claude-md-archive.md#L506) |
| 列 | 每一格永远有值；建一列明写 `default_value` 和继承规则 | [原 505](20261221-claude-md-archive.md#L505)、[原 429](20261221-claude-md-archive.md#L429) |
| 派生数据 | 继承 `DerivedData`；只保新鲜，释放归财政部；几何类型用哪份读法由总接线递。要知道哪几行变了 = 订阅时要 `rows`，拿到一行就照现在的表整行重看，`null` = 整列重看（[约定](20261124-yuanying-api-contract.md)里 2026-12-22 那一段，Claude Code） | [原 509](20261221-claude-md-archive.md#L509) |
| 几何类型 | 加一种 = 登记册一条 + 读法表一行；`geometry_type` 不能直接改写 | [原 514](20261221-claude-md-archive.md#L514) |
| 部件、组件、原点、对 Selection 下指令 | 几何引擎在自己的 API 模块上声明，统筹的系统里不写几何类型的名字 | [原 471](20261221-claude-md-archive.md#L471)、[原 472](20261221-claude-md-archive.md#L472)、[原 473](20261221-claude-md-archive.md#L473)、[原 482](20261221-claude-md-archive.md#L482)、[原 494](20261221-claude-md-archive.md#L494)、[原 499](20261221-claude-md-archive.md#L499) |
| 根定义 | 根可以带几何，没有摆放；别处现读、不留着根 | [原 203](20261221-claude-md-archive.md#L203)、[原 208](20261221-claude-md-archive.md#L208) |
| 修改器 | 写一个 `Modifier` 的子类；命令里不出现「如果开着对称」；只写存着的表 | [原 223](20261221-claude-md-archive.md#L223) |
| 平滑、棱、auxiliary | 棱只认算过之后的 `sharp_edge`；从一张面往外走的功能越过 auxiliary | [原 62](20261221-claude-md-archive.md#L62)、[原 156](20261221-claude-md-archive.md#L156) |
| 拾取、吸附、对称、硬表面、导入导出 | 各有一页「向几何要什么数据」，动之前先读 | [原 516](20261221-claude-md-archive.md#L516) |

### 绘制和 UV

| 动什么 | 先知道 | 原文 |
|---|---|---|
| 往画上加一种改法 | 先问要交的信息是什么；交一张图或者每个区一行，不交一格一行的表；画画的规矩写在画画仓 `catsup-version` | [原 75](20261221-claude-md-archive.md#L75)、[原 92](20261221-claude-md-archive.md#L92)、[原 105](20261221-claude-md-archive.md#L105) |
| 一笔 | 加一种新的画 = 「一笔」里加一种源头；命令不带状态；显卡和 CPU 两份笔迹缓冲都要改 | [原 93](20261221-claude-md-archive.md#L93) |
| 图层 | 走图层问 `paintLayers` / `paintLayerTree`；能不能做、怎么做归画画 | [原 110](20261221-claude-md-archive.md#L110)、[原 111](20261221-claude-md-archive.md#L111)、[原 113](20261221-claude-md-archive.md#L113) |
| UV | 绘制 → auto uv → UV 系统，上面叫下面，互相不 import；UV 的原子不读 property | [原 83](20261221-claude-md-archive.md#L83)、[原 82](20261221-claude-md-archive.md#L82)、[原 116](20261221-claude-md-archive.md#L116) |
| 搬 texel、面换了定义 | 只有 `remap.ts` 一处搬；face 跨定义时叫 `announceFacesArrived` | [原 91](20261221-claude-md-archive.md#L91)、[原 86](20261221-claude-md-archive.md#L86) |
| 油漆桶、跨接缝走 | 用 `floodPieces`，不另写接缝对面是哪几格 | [原 155](20261221-claude-md-archive.md#L155) |
| 每一格归谁、够不够得着 | 定义在三处，动了要跑一次对照实验 | [原 107](20261221-claude-md-archive.md#L107) |
| 显卡画面 | 和渲染引擎共用一块；每一家碰之前自己把状态设好 | [原 79](20261221-claude-md-archive.md#L79)、[原 78](20261221-claude-md-archive.md#L78) |
| 材质、map | 还在讨论，先读那一页 | [原 537](20261221-claude-md-archive.md#L537) |

### 文件、存开、部署

| 动什么 | 先知道 | 原文 |
|---|---|---|
| 新建、打开、保存、图库 | 规矩在文档的生命周期和家；冲突只在同步库的面里三选一；先读模式库 `MASTER.md` 第 A 节 | [原 24](20261221-claude-md-archive.md#L24)、[原 25](20261221-claude-md-archive.md#L25)、[原 212](20261221-claude-md-archive.md#L212) |
| 修改锁 | 锁只管文件，不在内存里拦东西 | [原 157](20261221-claude-md-archive.md#L157)、[原 158](20261221-claude-md-archive.md#L158) |
| 崩溃影子 | 附加层，别的模块不许靠它；加密的只拍密文 | [原 201](20261221-claude-md-archive.md#L201) |
| 工作台存进文件的键 | 加进一个子模块、升它的 minor | [原 45](20261221-claude-md-archive.md#L45)、[原 400](20261221-claude-md-archive.md#L400) |
| 一个 property 的值 | 是字典；有定义的在主人的文件里写号 | [原 409](20261221-claude-md-archive.md#L409)、[原 395](20261221-claude-md-archive.md#L395) |
| 跟着文件走的别的东西（参考窗） | 注册一个目录，文件库不用改 | [原 123](20261221-claude-md-archive.md#L123) |
| 部署方式 | 只问开关表 `deployment-policy.ts`；浏览器存储只许三个文件碰 | [原 202](20261221-claude-md-archive.md#L202) |
| 一份文档能关能换 | 加进「绑在文档上的整套」= 同时写怎么收 | [原 210](20261221-claude-md-archive.md#L210) |
| 导入图片、清孤儿 | 导入是开着的手势，原图不进历史；清孤儿只在 `src/systems/assets/` | [原 215](20261221-claude-md-archive.md#L215)、[原 216](20261221-claude-md-archive.md#L216) |
| 推正式版 | 推完那次部署一定失败，要再从 main 起一次 | [原 526](20261221-claude-md-archive.md#L526) |
