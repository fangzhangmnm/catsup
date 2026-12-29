# CatsUp 项目地图

> Codex（GPT-6）· 2026-12-21 · 据本仓 fcf699dc9 整理。下文涉及用户早期意见均为项目记录转述。代码路径从仓根算。专题索引用于定位，进度查各工单。

## 产品方向

- **用它做什么**　[README 的产品简介](../README.md)（Claude Fable 5.1，2026-09-06）和 [旧入口开头](20261221-claude-md-archive.md#L3)把首要目标写成在网页和 iPad 上复现 SketchUp 的建模体验。衡量硬表面这轮工作的例子是能再次画出小房子，画线之外还需要对齐和推断。组与轴可以晚做。见 [BRep 工单](20261218-brep-workorder.md)第一节 12-18 至 12-20 的补充。小房子是目标，施工顺序另看第五节。
- **人如何操作**　12-17 的[视口约定](20261221-claude-md-archive.md#L5)采用单一主视口，工具栏、层级窗口等作为 HUD 覆盖其上，图库、登录和错误等由世界外的界面承担。屏在画布内的位置和整数倍率由 [screen-layout](../src/minccino/screen-layout.ts) 管，三维拾取和手感跟屏走。窗口大小不能直接充当三维视口。参见[屏幕工单](20261216-screen-workorder.md)。
- **两种建模共存**　自由建模用 mesh，硬表面引入 planar-brep。共用读法可以让拾取、显示、吸附少做两套，几何的合法条件仍有差异。旧程序能做到的操作值得对照，存法和性能另验。README 的 9 月功能清单是旧快照，当前构建看 [build.sh](../scripts/build.sh)。
- **作品和视图**　进入或退出部件仅改变查看路径，回到该层还能看到原选区。曾尝试切层清选区，但路径不进撤销、选区进撤销，联动会干扰重做。见 [12-07 讨论](talks/20261207-cross-layer-selection.md)及 [12-14 路径读法](talks/20261214-active-path-one-reader.md)。涉及持久化先分清作品、工作台和运行期缓存，再查[文件契约](golden/文件契约.svg)。

## 总体架构

[整体图](golden/整体的代码架构.svg)和[系统与基座 API 表](golden/系统和基座的API表.svg)给全貌。下表综合 [11-29 至 12-03 的分层讨论记录](20261221-claude-md-archive.md#L235)和当前源码。按职责找归属，旧目录未全部迁移。

| 层 | 拥有什么 | 接口与边界 |
| --- | --- | --- |
| 用户态 | `src/app` 装配，`src/user-space` 下的工作台、输入、工具和交互状态 | 界面从 [UI 接口](../src/user-space/interaction/ui-interface.ts) 读显示、递动作。工具把手势翻成命令。工作台区分配置、视图和 AppState。 |
| 系统 | 自由建模、部件、选择、拾取、吸附、绘制等 | 读基座或订阅变化，编辑走命令。系统及以下能离开 DOM 工作。对外 API 见 `src/systems/api`，元婴提供的原子操作称文件模型 API。 |
| 数据基座 | 工件、命令、撤销和检查点见 `src/document-model`。元婴按[正确性边界](20261221-glossary.md)界定，范围不能只看目录。派生数据 `src/derived-data` 从元婴、其他派生数据及壳提供的参数计算 | 元婴不理解面和工具。派生依赖构成有向无环图，丢弃后可重算，不写进作品和撤销记录。新增长期缓存先讨论内存、失效和更新成本，见[派生数据约定](20261221-claude-md-archive.md#L507)。 |
| 基础设施 | `src/utilities` 通用算法、`src/catsup-file` 包读写、Minccino 渲染、PWA 容器、资源管理 | 小库不依赖文件契约。渲染引擎吃显示数据。资源管理虽在 `src/systems/resource-management`，按 11-30 记录归基础设施，例外地认识派生数据。 |

**改接口时先问谁需要知道这件事。** 11-29 的[设计原则](20261221-claude-md-archive.md#L337)强调无知、单一职责、深模块窄接口和人能读懂。几个容易误套的边界如下。

1. 11-28 希望编辑引擎和显示、吸附、拾取各自读基座。12-03 又允许系统组合。Claude Fable 5.2 在[旧入口第二节](20261221-claude-md-archive.md#L315)把前者限于这几家。具体看 [import 守卫](../test/workpiece-view-imports-guard.test.ts)和 [selection-broadcasting](../src/systems/selection-broadcasting/commands.ts)。自由建模的 tools 属用户态。
2. 文件库与元婴各自独立，[document-file](../src/systems/document-lifecycle/document-file.ts) 连接包、类型约定与工件。加几何类型时分别检查元婴登记和包的表示。
3. 编辑引擎写入能否绕过元婴，查 [BRep 工单](20261218-brep-workorder.md)第四节和[元婴返工](20261218-yuanying-rework-workorder.md)。放宽写入口的第一轮理由已撤回。画画独立管理内部数据，三维只看到 blob 被写，不能据此推导出几何也能直写。

## BRep

〔GPT-6（小版本、变体未知）· Codex · 2026-12-25〕第 35、36 刀的 [settle](../src/systems/planar-brep/settle.ts) 已经同时用到点边索引和面包围盒。点边收敛后[按区域定面](../src/systems/planar-brep/region-settle.ts)。下文“两份都还没有命令用”仍指产品动词。测试从文档里直接叫，边界和验证见[工单第二十七、二十八节](20261218-brep-workorder.md#二十七第-35-刀做出来的样子)。

先看[数学定义](golden/brep/brep的数学.md)，再按问题查证。以下指路依据 [12-20 工单](20261218-brep-workorder.md)第一、三、五节及第十二至十四节（Claude Fable 5.2）。顺序只维护在工单中。

- **一张面有几圈**　[平面数据契约](20261220-planar-brep-data-contract.md)第二、五、六节。用墙开窗再装玻璃区分外圈、洞与另一张面。mesh 可以不平，planar-brep 一圈可重复经过一点。比较同一读法能覆盖什么，再查工单第三节的三角形缓存和消费者。
- **硬边**　第一节第 17 刀修订撤回了“未标 smooth 就是硬边”的说法。沿 mesh 查[平滑工单](20261214-smoothing-workorder.md)、[手标](../src/mesh/edge-mark-rules.ts)、[按角度平滑](../src/systems/modifiers/smooth-by-angle.ts)和[最终边标记](../src/derived-data/evaluated-edge-mark/index.ts)。方向仍可调整。当前纪元不让修改器处理这种新几何，谁算自动硬边留给第 4 刀。〔2026-12-21，Claude Fable 5.2 照 user 同日定的改〕12-21 定了：planar-brep 只存 `smooth` 一列，没标就是硬，没有自动，见[数据契约](20261220-planar-brep-data-contract.md)第二节。“只重算动过的面”和“把对齐与推断当一个读者”仅为观察。
- **代价和范围**　[旧内核评估](20261218-brep-old-kernel-evaluation.md)及其[测量脚本](../experiments/20261218-brep-old-kernel-measure/)可复查。工单第一节后来的修订优先考虑小改动的局域性。精度、坐标范围和试行数值看第十三节。空间索引看数据契约第九节，算法尚可选。
- **引擎如何写、交线何时成为边**　[第七刀交审稿](20261222-planar-brep-engine-proposal.md)与[接口](20261222-planar-brep-engine-proposal.d.ts)。系统的底座和并点已经在 [`src/systems/planar-brep/`](../src/systems/planar-brep/base.ts)，还没有命令叫它（第 31 刀，Claude Code · 2026-12-25）。[吸附设计与 SketchUp 对照](20261222-brep-snap-sketchup.md)区分临时可描的交线和作品里的真边。〔GPT-6（小版本、变体未知）· Codex · 2026-12-22〕
- **组、坐标架和顶点存法**　[第 18 刀](20261222-planar-brep-groups-axes.md)有换轴丢一格的反例、[用户原话与旧迁移的分歧](talks/20261222-brep-groups-axes.md)、跨组充能和 SketchUp 对照。〔GPT-6（小版本、变体未知）· Codex · 2026-12-22〕
- **吸附与推断**　[对齐盘点](20261220-brep-alignment-inventory.md)第二至六节区分老求解器、新代码实际读入、尚未接线处及候选范围。结合数据契约第十节和工单第五节核对平面来源。附近有哪些几何和哪些对象应该参与推断是两个问题。 [第 24 刀](20261222-brep-inference.md)含斜边充能、垂足和垂线、同位来源、拥挤时的两种做法、[SketchUp 和老程序对照](20261222-brep-inference.md#L9)。[用户原话](talks/20261222-brep-charge.md#L63)。〔GPT-6 · Codex 2026-12-22〕
- **派生数据怎么知道哪几行变了**　[行级订阅的设计](20261221-yuanying-row-level-subscription-design.md)（Claude Fable 5.2，2026-12-21，BRep 工单第 21 刀）。口经用户同日批准，2026-12-22 施工完（第 23 刀，Claude Code），用法看[元婴的 API 契约页](20261124-yuanying-api-contract.md)里 2026-12-22 那一段；死活细到行和整本账一个开关为试行。动订阅变动的口、给派生数据加按行的补法之前先读。
- **改几何时找附近的点和边**　[结算机用的空间索引的设计](20261221-planar-brep-spatial-index-design.md)（Claude Fable 5.2，2026-12-21，BRep 工单第 16 刀）。范围、口、面不进经用户同日同意；选型是试行；2026-12-23 施工完（第 33 刀，Claude Code，代码 = `src/derived-data/spatial-index/`），和普通包围盒树比过候选数，留着。和视线有关的查询不在这一页，见工单第 22、24 刀。**找可能碰到的面**（大墙中央画一扇窗，离墙的点和边都远）是另一份：面包围盒 [`src/derived-data/face-boxes/`](../src/derived-data/face-boxes/index.ts)，道理和内存见[提案](20261222-planar-brep-engine-proposal.md)第四节（第 34 刀，Claude Code · 2026-12-25）。两份都还没有命令用。
- **怎么知道做对了**　提案[第十节](20261222-planar-brep-engine-proposal.md)。整份自检、照定义比两份几何、和老内核对标、公共随机乱走都在 `test/planar-brep-*.ts`，各文件管什么、怎么接看 [BRep 工单](20261218-brep-workorder.md)第二十五节（第 32 刀，Claude Code · 2026-12-25）。

## 其他专题

查[现有工单索引](20261216-workorder-index.md)和 [golden 图目录](golden/README.md)。下表补充代码入口与后来的工单，尚未逐项重验历史结论。

| 想改什么 | 先从哪里查 |
| --- | --- |
| 系统和基座待办、交互、远期设想 | [上岸表](20261128-todo-before-landing.md)、[UX 表](20261130-ux-todo.md)、[愿望单](20261130-wishlist.md) |
| 手势、键盘、焦点、窗口 | [输入](20261211-input-module-workorder.md)、[撤销和手势](golden/撤销和手势.svg)、[层级](20261217-hierarchy-control-workorder.md)，`src/user-space/input-abstraction` |
| 部件、实例、锁、修改器 | [部件引擎](20261204-part-engine-workorder.md)、[锁](20261218-part-lock-workorder.md)、[修改器](20261207-modifier-workorder.md)，`src/systems/parts` 和 `modifiers` |
| 画风、画面精度、颜色 | [画风定义](golden/画风的定义.svg)、[渲染](20261216-render-epoch-ledger.md)、[各级颜色](20261217-object-face-vertex-color-workorder.md)，`src/look` 和 `src/minccino` |
| 绘制、贴图、UV | [数据契约](20261209-paint-data-contract.md)、[绘制返工](20261216-paint-rework-workorder.md)、[图像和 UV](20261216-image-and-uv-editing-workorder.md)，`src/systems/paint` 和 `uv` |
| 图库、导入、存储、身份与同步 | [图库](20261217-gallery-outside-editor-workorder.md)、[导入](20261217-import-workorder.md)、[模型进出](workorders/model-exchange.md)、[持久化](20261209-persistence-remaining.md)、[身份](20261104-identity-layer-design.md)、[同步](20261112-sync-session-facts-and-borrowed-safety.md)。11 月资料需对照新程序的启动和存开路径。 |

找不到理由时，按功能名查 `ai-docs/talks`、对应工单后续修订和相关路径的 Git 历史。只补影响眼前判断的缺口。新增工单在工单索引登记，模块入口改变时同步更新此页。
