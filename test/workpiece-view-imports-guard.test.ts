// test/workpiece-view-imports-guard.test.ts —— 翻译层的户口（机器看的那一份；给人看的 = ai-docs/20261121-translation-registry.md，两边对不上以这里为准）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀第五段：三个文件夹往外的名单）；
// edited 2026-11-21 by Claude Opus 5.5（Catsup小弟，第七刀之三第一段：扩到整条新的线的七个文件夹、往外往里两个方向，名单按「谁和谁之间」分组，
//   施工单 ai-docs/20261121-knife7c-registry-guard-workorder.md 1.1）。
// edited 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第一刀的账 ⑧：src/document-model/undo 进名单，八个文件夹）。
// edited 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第二刀：src/paint-blob 进名单，九个文件夹；第 5 处 = 施工单第二刀第 5 节定的）。
// edited 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第三刀：lib/gesture-policy 进名单，十个文件夹；它往外只许指向 src/document-model/undo/index.ts = 施工单第三刀第 7 节，统筹点过头）。
// edited 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀：src/document-model/asset-workpiece 进名单，十一个文件夹；它往外只许指向 src/document-model/undo/index.ts = 施工单第四刀第 6 节「户口守卫」）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十七刀第 1 段：src/document-model/asset-workpiece 往外多许一样 src/document-model/derived/index.ts——工件拿着 DerivedList；src/document-model/derived 只 import src/document-model/undo 的类型，不成圈）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 1 段：src/document-model/command-registry 进名单，十五个文件夹；它往外只许指向 src/document-model/undo/index.ts（值：CommandTable）和 src/document-model/asset-workpiece/index.ts（isGuid）= 施工单第十八刀「户口」）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 3 段：src/document-model/asset-commands 进名单，十六个文件夹；它往外只许 import type 工件和登记册 = 施工单第二十刀第 5 节第 6 条）。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 2 段：src/document-model/document 进名单，十七个文件夹——定义排在第 4 段，提前到第 2 段，不然这一段的提交就是红的；「别的库不许 import 它」那一条在第 4 段加）。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 4 段 = 施工单第 5 节：新的线里别的库不许 import src/document-model/document；lib/、src/、scripts/ 里不许自己 new 部件图 / 依赖图、叫 partRules，三个量的脚本点名放过；各带对照）。
// edited 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀第 6 段：src/document-model/asset-workpiece 的禁词守卫 + 对照）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第八刀第 4 节 / 测试第 13 条：asset 那一层加 geometry、几何、看法、修改锁、整词小写 view(s)、setView、viewKeys、ViewSpec；文件库加看法、修改锁；各带对照）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第九刀：文件库不从 asset 那一层拿 STORES、tableName、parseTableName，不从撤销库拿四种清单；各带对照）。
// edited 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀：src/catsup-file 进名单，十二个文件夹；施工单第五刀第 8 节「守卫和户口」）。
// edited 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 5 段：src/catsup-file 的出口、字节库只有谁用、禁词、测试不碰老样本 + 对照）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十一刀第 3 段：src/workpiece-view 出自己文件夹只许五个出口、asset 那一层只许类型、钉 7 行；只读只听的禁词；上一代名单钉 0；各带对照）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十二刀第 1 段：src/document-model/dependency 进名单，十三个文件夹；施工单这一刀漏写「进名单」，统筹 11-23 补定；它往外只许哪几个出口由 test/dependency.test.ts 管）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十六刀：src/systems/snap 进名单、往外十一条登记）
// edited 2026-11-27 by Claude Opus 5.5（Catsup小弟，第五十九刀：src/adaptive〔自适应的规则〕进名单，照第三十四、三十五刀的先例；报统筹）
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十五刀：lib/editor-scene、src/systems/select 进名单，照第三十四刀 src/view、src/systems/pick 的先例；文件库禁词守卫放过类型表 editor_scenes 那一行，统筹 11-26 定）
// 八个文件夹之间互相 import 的不登记（它们是一个世界）。往外的按「文件 → 目标」一行一条；往里的按文件一行一条。条数钉住，只许降；名单上有、代码里没有的也红。
// 往里有一个例外（统筹 11-26 定）：新的线原地接过来一个现成零件时，老程序里引它的文件进往里的名单，条数可以涨——组名里写明是哪个零件。
// 红了怎么办：新的跨世界 import = 新的一处翻译层。不许自己往名单上加——先去登记册加一行，并且先报统筹（统筹转给 user）。
import { describe, it, eq } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readdirSync(p: string, o: { withFileTypes: true }): { name: string; isDirectory(): boolean }[]; readFileSync(p: string, e: "utf8"): string; existsSync(p: string): boolean };
const path = (await import("node:path" as string)) as { join(...p: string[]): string; dirname(p: string): string; normalize(p: string): string };

/** 新的线。 */
const LINE = ["src/systems/document-lifecycle",   /* 文档的生命周期这一家（上岸表第 168 件，2026-12-09 Claude Fable 5.2）：从 src/app/ 搬进系统层的五个文件，加它自己声明的口、doc 模块、入口 */ "src/systems/api/outside-document.ts", "src/document-model/undo", "src/document-model/expansion", "src/utilities/exact-math", "src/utilities/geometry", "src/utilities/subdivision",   /* 细分的算法小库（修改器工单第 6 刀，2026-12-08 Claude Fable 5.2）：新的线里新写的小库，不是翻译层 */ "src/utilities/column-inheritance",   /* 照来历带列的取值规则（BRep 工单第 29 刀，2026-12-23 Claude Code）：从自由建模的中层和修改器提出来的小库，不是翻译层 */ "src/utilities/topology",   /* 拓扑算法小库（2026-12-06 Claude Fable 5.2；user「是否应该放拓扑小库？小库应该是对数据结构无知的」）：新的线里新写的小库，不是翻译层 */ "src/utilities/attribute-tables",   /* 只读的图元表的形状（修改器工单第 1 刀，2026-12-07 Claude Fable 5.2）：从 lib/mesh 搬出来的小库，新的线里新写的，不是翻译层 */ "src/app/geometry-readings.ts",   /* 总接线递给派生数据的「几何类型 → 读法」那张表（同一刀）：新的线里新写的文件，不是翻译层 */ "src/app/new-object-template.ts",   /* 人新建的物体生来带着什么（平滑工单第 4 刀，2026-12-15 Claude Opus 5.5）：总接线这一侧新写的一张表，只交 API 的调用，不是翻译层 */ "src/utilities/nurbs",   /* NURBS 小库（2026-12-03 Claude Opus 5.5，放样那一轮；user「nurbs可以做成小库」）：新的线里新写的小库，不是翻译层 */ "src/utilities/units", "src/utilities/binary-layout", "src/model-exchange",   /* 模型进出的枢纽（模型进出工单，2026-12-29 Claude Code）：新的线里新写的，不是翻译层；它自己的边界 = model-exchange-guard.test.ts */ "src/systems/model-exchange", "src/app/model-export-entry.ts", "src/app/model-exchange-words.ts", "src/app/model-import-entry.ts",   /* 同一张工单第 2 刀：文档 ⇄ 枢纽、☰ 的入口和给人看的话，新的线里新写的 */ "src/workpiece-view", "src/paint-blob", "src/document-model/asset-workpiece", "src/catsup-file", "src/document-model/dependency", "src/document-model/attribute-unit", "src/document-model/geometry-type", "src/document-model/derived", "src/document-model/command-registry", "src/document-model/asset-commands", "src/document-model/document", "src/document-model/checkpoint",   /* 检查点（上岸表第 116 件，2026-11-30 Claude Fable 5.2）：元婴里紧挨着工件的一层 */ "src/systems/document-lifecycle/document-file.ts",   /* app 壳里把文件库和文档的口接起来的模块（同一件）：新的线里新写的文件，不是翻译层 */ "lib/mesh", "src/freeform", "src/view", "src/systems/pick", "lib/editor-scene", "src/systems/select", "src/adaptive", "src/systems/snap", "src/systems/resource-management", "src/systems/pointer-frame", "src/systems/api",   /* APIRegistry（部件引擎工单第 2 刀，2026-12-05 Claude Fable 5.2）：系统层新写的一家，不是翻译层 */ "src/systems/parts",   /* 部件引擎（部件引擎工单第 3 刀，2026-12-05 Claude Opus 5.5）：系统层新写的一家，只叫 APIRegistry 登记的命令，不是翻译层 */ "src/systems/to-stored",   /* 「回到存着的」（修改器工单第 4 刀，2026-12-07 Claude Fable 5.2）：系统层新写的一家，只认识两个矩阵，不是翻译层 */ "src/systems/paint",   /* 绘制系统（绘制工单第 4 刀，2026-12-09 Claude Fable 5.2）：系统层新写的一家，这一刀只有两个 property 的定义和给显示的两份读法，不是翻译层 */ "src/systems/uv", "src/systems/auto-uv", "src/systems/assets", "src/image-import", "src/app/image-decode.ts",   /* 导入模块和浏览器里它的解码口（导入工单第一期第 2 刀，2026-12-18 Claude Opus 5.5）：新写的另一个星球，不是翻译层 */ "src/app/image-import-entry.ts",   /* 导入图片的三个入口（导入工单第一期第 3 刀，2026-12-18 Claude Opus 5.5）：总接线这一侧新写的，读字节、开一次导入、交给交互内核，不是翻译层 */   /* auto uv（绘制工单第 26 刀，2026-12-13 Claude Fable 5.2）：系统层新立的一家，uv_policy 和读政策的那一段从 UV 系统搬来，不是翻译层 */ "src/utilities/texel-range",   /* 一个三角形占着哪些 texel、里面一点取哪一格（texel 的映射第 1 刀，2026-12-16 Claude Opus 5.5）：新的线里新写的小库，不是翻译层 */ "src/utilities/place-on-canvas",   /* 一张面在画布上有没有位置的唯一一处读法（绘制工单第 8 刀，2026-12-10 Claude Fable 5.2）：新的线里新写的小库，不是翻译层 */ "src/utilities/tip-coverage",   /* 笔尖的标准答案（绘制工单第 7 刀写的小库，第 11 刀起绘制系统用它，2026-12-10 Claude Fable 5.2）：新的线里新写的小库，不是翻译层 */ "src/utilities/uv-packing",   /* UV 系统和铺法的小库（绘制工单第 5 刀，2026-12-09 Claude Fable 5.2）：新的线里新写的，不是翻译层 */ "src/systems/planar-brep",   /* planar-brep 引擎（BRep 工单第 31 刀起，2026-12-25 Claude Code）：系统层新写的一家，不是翻译层 */ "src/systems/modifiers",   /* 修改器系统（修改器工单第 2 刀，2026-12-07 Claude Fable 5.2）：系统层新写的一家，不是翻译层 */ "src/systems/selection-broadcasting",   /* selection-broadcasting（部件引擎工单第 5 刀，2026-12-05 Claude Fable 5.2）：系统层新写的一家，对别家只照名字叫命令，不是翻译层 */ "src/controller", "src/user-space/tools", "src/user-space/input-abstraction",   /* 输入抽象层（UX 表第 2 件，2026-11-30 Claude Opus 5.5；原 src/app/pointer-route.ts 搬进来） */ "src/user-space/input-devices",   /* 输入模块的硬件驱动层（输入模块施工单第 11 刀，2026-12-11 Claude Opus 5.5）：从 input-abstraction/hardware-driver/ 搬出来，不是翻译层 */ "src/user-space/camera",   /* 摄像机模块（输入模块施工单第 13 刀，2026-12-11 Claude Opus 5.5）：视角音位 → 转 / 平移 / 缩放，从设备层和交互内核搬出来，新的线里新写的，不是翻译层 */ "src/app/boot.ts", "src/app/ui-sync.ts", "src/user-space/interaction",   /* 交互内核对界面零件留的口和动作的门（UX 表第 33 件，2026-12-01 Claude Fable 5.2；原 src/app/key-actions.ts 搬进来）：新的线里新写的，不是翻译层 */ "src/user-space/ui-adapter",   /* 适配器（UX 表第 34 件，2026-12-02 Claude Fable 5.2）：原来名单上的 src/app/view-column.ts（右上角那一列）、src/app/context-popup.ts（右键弹出）搬进来，加上从 src/app/boot.ts 搬来的左栏、撤销钮、提示行；新的线里的文件换了住处，不是翻译层 */ "src/app/ui/drag-handle.ts",   /* 拖动手柄（UX 表第 34 件，2026-12-02 Claude Fable 5.2）：新的线里新写的界面小部件，不是翻译层 */ "src/app/ui/on-screen-key-row.ts",   /* ☰ 下面屏幕上的键（Shift、「…」；2026-12-11 Claude Opus 5.5，user「shift和右键不是在工具条里面，而是汉堡下面挂这两个钮」）：新的线里新写的界面小部件，不是翻译层；2026-12-12 起快捷按键面板和顶栏的右键钮都用它 */ "src/app/ui/fader-bank.ts", "src/app/ui/fader-scale.ts", "src/app/ui/vslider.ts", "src/app/ui/hslider.ts", "src/app/ui/curve-ramp-field.ts",   /* 曲线、色带的字段控件（绘制工单第 76 刀，2026-12-15 Claude Opus 5.5）：新的线里新写的界面小部件，不是翻译层；编辑器本身住界面零件库 */   /* 推子组（绘制工单第 19 刀，2026-12-12 Claude Opus 5.5）：推子组的卡片和刻度是新写的界面小部件；竖滑条 vslider 是接过来的现成零件（老程序 10-29 写的，不认识老内核），原地不动、算新的线的文件；老程序里引它的 left-dial.ts 已经在 #8，条数不涨 */ "src/app/ui/tool-rail.ts",   /* 工具栏（2026-12-02 Claude Fable 5.2）：左栏的一列工具钮，新的线里新写的界面小部件，不是翻译层 */ "src/app/ui/field-strip.ts", /* 断行（2026-12-03 Claude Opus 5.5；user「好好的做一个深模块窄接口管一下断行」）：工具仪表盘的条、提示行的键帽共用，新的线里新写的界面小部件，不是翻译层 */ "src/app/ui/line-break.ts",   /* 带「…」的字段条（UX 表第 43 件，2026-12-02 Claude Opus 5.5）：工具仪表盘和马后炮共用，新的线里新写的界面小部件，不是翻译层 */ "src/app/ui/icon-grid.ts",   /* 图标格子（2026-12-02 Claude Opus 5.5）：右键弹出的几栏格子，顶替退役的胶囊 src/app/ui/capsule.ts（UX 表第 4 件，11-30）那一行；新的线里新写的界面小部件，不是翻译层 */ "src/app/ui/pinned-page.ts", "src/app/ui/pinned-page-placement.ts", "src/app/ui/anchored-window.ts", "src/app/ui/anchored-placement.ts", "src/app/ui/nav-menu.ts", "src/app/ui/menu-window.ts", "src/app/ui/float-host.ts", "src/app/ui/color-wheel.ts", "src/app/ui/color-words", "src/app/ui/window-placement.ts",   /* 窗口系统整理（2026-12-10 Claude Fable 5.2）：一扇窗第一次打开摆在哪，纯函数，只有 float-host.ts 引 */   /* 层级窗口（2026-12-06 Claude Fable 5.2）：树形列表是新写的界面零件；树的拖拽、浮窗的壳（createFloatWin）、浮窗的布局知识是接过来的现成零件（都不认识老内核），原地不动、算新的线的文件 */   /* 钉在一个矩形上的窗、它的摆放规则、多级菜单（UX 表第 89 件，2026-12-03 Claude Fable 5.2）：新的线里新写的界面小部件，不是翻译层 */   /* 钉在三维位置上的页和它的摆放规则（UX 表第 74 件，2026-12-02 Claude Fable 5.2）：右键弹出和跟着选区的小页共用的基类，新的线里新写的界面小部件，不是翻译层 */ "src/app/ui/menu-layer.ts",   /* 开着的菜单的名册（输入模块施工单第 17 刀，2026-12-11 Claude Opus 5.5）：点外面关菜单归交互内核，菜单零件在这里登记地盘；新的线里新写的，什么都不 import，不是翻译层 */ "src/app/ui/press-pulse.ts",   /* 笔尖闪一圈（2026-12-11 Claude Opus 5.5；user「这个圆应该是一个ui的东西，不归3d」）：老程序 11-13 写的界面小部件，什么都不 import，新程序接上，不是翻译层 */ "src/app/ui/key-cast.ts",   /* 显示按键（UX 表第 6 件，2026-11-30 Claude Opus 5.5）：新的线里新写的文件，不是翻译层 */ "src/user-space/command-shelf.ts",   /* 命令的上架登记（UX 表第 5 件，2026-11-30 Claude Opus 5.5）：新的线里新写的文件，不是翻译层 */ "src/look", "src/user-space/workbench", "src/derived-data",   // 地基里的派生数据（上岸表第 64 件起整个目录进名单：三角形的缓存、吸附对象……）。三角形的缓存（上岸表第 10 件；第 63 件从 src/derived-tri-mesh 搬到这里，2026-11-28 Claude Fable 5.2）：新的线里新写的一项读的服务，照 lib/mesh、src/document-model/derived 的先例进名单，不是翻译层
  // 小刀「改工具选项的那一条界面」（统筹 11-26 定）：页面接过来的现成界面零件，原地不动、不拷，算新的线的文件（改工具选项的那一条用到的控件和它牵着的）
  "src/app/ui/field-control.ts", "src/app/ui/field-controls",   /* UI 预制件工单第 1 刀（2026-12-16 Claude Fable 5.2）：field-control.ts 的一长串分支拆成一块预制块一个文件，同一个零件、不是新的翻译层 */ "src/app/ui/keyed-block.ts",   /* 编辑器块登记进输入闸（输入模块施工单第 30 刀，2026-12-17 Claude Opus 5.5）：新的线里新写的，不是翻译层 */ "src/app/ui/tree-select.ts",   /* 第 7 刀（2026-12-16 Claude Opus 5.5）：分类下拉从 field-control.ts 里的一行转出变成一个文件（多了开着的菜单的登记），同一个零件 */ "src/app/ui/select-field.ts", "src/app/ui/notice.ts", "src/app/ui/popup-menu.ts", "src/app/ui/choice-layer.ts", "src/app/ui/icon.ts",
  // 上岸表第 130 件「外壳文件转正」（2026-12-02 Claude Fable 5.2；user 12-02「外壳文件分类思路同意。」「做」）：老程序里不认识老内核的外壳文件，原地不动、不拷，算新的线的文件。
  //   ① 叶子文件：本机键值、配置常量、文档名、崩溃影子的库、对话框和闸门的栈（两个文件）、网盘闸门的文案和状态、搬家、图库的家、离线的开关、口令的三个文件、PWA 容器的接线
  "src/app/device-kv.ts", "src/config.ts", "src/app/doc-names.ts", "src/app/crash-store.ts", "src/systems/document-lifecycle/crash-shadow.ts", "src/app/ui/sheets.ts", "src/app/ui/gate-stack.ts", "src/app/cloud-gate.ts", "src/app/home-move.ts", "src/app/gallery-home.ts", "src/app/user-offline.ts",
  "src/crypto-state.ts", "src/password-verifier.ts", "src/remember-password.ts", "src/app/pwa-shell.ts",
  //   ② 黑匣子和报错的入口：老编辑器记账的那一行切去 src/app/editor-trace-line.ts（留给老程序）之后，这三个文件和黑匣子用的版本号不再连着老编辑器
  "src/app/debug-log.ts", "src/app/error-funnel.ts", "src/app/debug-lines.ts", "src/version.ts",
  // 上岸表第 132 件「无地：新建、打开、保存」（2026-12-02 Claude Fable 5.2）：新的线里新写的六个文件（部署方式的叶子文件、压缩、浏览器的文件接口、家、文档的生命周期、它接到网页上的那一个），不是翻译层；
  //   加一个转正的外壳文件 src/app/share-or-download.ts（交文件给人：分享或者下载；只 import 界面语言）
  "src/deployment.ts", "src/deployment-policy.ts", "src/app/site-hint.ts", "src/app/reference-window-host.ts", "src/app/zip-codec.ts", "src/app/local-file.ts", "src/systems/document-lifecycle/home.ts", "src/systems/document-lifecycle/document-lifecycle.ts", "src/app/document-page.ts", "src/app/share-or-download.ts", "src/systems/document-lifecycle/edit-lock.ts",
  // 上岸表第 140 件「包里的缩略图」（2026-12-09 Claude Opus 5.5）：新的线里新写的，拍出来的像素 → 正方形的 JPEG，不是翻译层
  "src/app/package-thumbnail.ts",
  // 上岸表第 137 件「接库」（2026-12-09 Claude Fable 5.2）：新的线里新写的三个文件（同步库的接缝、同步库的界面包、图库接到网页上），不是翻译层；
  //   加四个转正的外壳文件（都不认识老内核）：加密的编码器 src/encryption.ts 和它用的 src/crypto/zip.ts、src/crypto/sevenzip.ts（同步库要认得出图库里已有的加密件）、回来时没传的怎么办 src/app/cloud-return.ts（纯函数）
  "src/app/library-store.ts", "src/app/library-store-ui.ts", "src/app/library.ts", "src/encryption.ts", "src/crypto/zip.ts", "src/crypto/sevenzip.ts", "src/app/cloud-return.ts",
  // 首发工单第 2 刀（2026-12-28 Claude Code）：新写的资源读口（只 import 部署方式的叶子文件），不是翻译层
  "src/resources.ts",
  // 接线的一摊（2026-12-09 Claude Opus 5.5；持久化整理页第五节乙）：新的线里新写的两个文件（口令接到网页上、还原出厂），不是翻译层
  "src/app/passwords.ts", "src/app/reset-to-factory.ts",
  // ☰ 照老程序补齐（2026-12-10 Claude Fable 5.2）：新写的使用手册面板；调试日志面板转正（复现包改成由老的总接线递进来，面板自己不再连着老内核）；md-lite（什么都不 import）
  "src/app/help-sheet.ts", "src/app/debug-log-sheet.ts", "src/app/ui/md-lite.ts",
  // 首发工单第 3 刀（2026-12-28 Claude Code）：使用手册面板的字（中文、英文的正文，快捷键表的英文），面板自己的两个数据文件，不是翻译层
  "src/app/handbook.ts", "src/app/handbook-keys-en.ts",
  // 绘制返工工单第 5 刀（2026-12-16 Claude Opus 5.5）：画的旧图块什么时候压（只 import 画的包装）
  "src/app/painting-tile-compaction.ts",
  // 上岸表第 164、165、171 件「文件协议落实」（2026-12-03 Claude Fable 5.2）：文件协议里所有和版本有关的判断（纯模块，什么都不 import）。新的线里新写的，不是翻译层
  "src/backward-compatibility"];   // lib/mesh = 大刀第二十七刀甲（新的线里认网格的那一处；照第十二刀的先例进名单，不是翻译层）。src/document-model/derived = 大刀第十六刀第 3 节新开的线里的公共零件（算出来的表），不是翻译层
/** 往里查的地方：仓里别的非测试代码（定义 1.1 第 3 条：src、tools、lib 其余的）。 */
const ELSEWHERE = ["src", "tools", "lib"];

/** 往外的：新的线里的文件 → 线外的目标。组名 = 登记册的那一行：是什么 · 两头 · 去向。 */
const OUT: Record<string, readonly string[]> = {
  "#3 喂引擎的那一头 · 工件 ↔ 引擎的接口（src/minccino/contract/scene-source.ts）· 去向：正经的接缝，留着": [
    // 上岸表第 96 件（2026-11-29 Claude Fable 5.2）：交给显示的三角形和线搬进派生数据、样子自己定，不再 import 引擎的接口，原来 src/freeform/display-geometry.ts 的那一条没了
    "src/workpiece-view/scene-source.ts → src/minccino/contract/scene-source.ts",
    // 大刀第三十九刀：产品的总接线 new 渲染器、递帧（标记、叠加层的类型），和开发页 scripts/engine-view/main.ts 同一个角色
    "src/app/boot.ts → src/minccino/overlay/index.ts",
    "src/app/boot.ts → src/minccino/providers/three/render3.ts",
    // 大刀第四十二刀：画风那一层（src/look）原地接进新的线——它对着引擎的叠加层类型说话（OverlayItem、调色板、画风预设），是正经的接缝（统筹 11-26 同意）
    "src/look/aux.ts → src/minccino/index.ts",
    "src/look/stroke-font.ts → src/minccino/index.ts",
    // 画风工单第 2 刀（2026-12-10 Claude Opus 5.5）：渲染引擎只收七条轴的值、画风的表搬到画风那一层——入口树的叶子（src/look/tree.ts）和文件里的检查（src/look/check.ts）对着引擎的 Look 类型说话，
    //   和 aux.ts、points.ts 同一个接缝（工作台的键经 check.ts 拿这个类型，不另开一条）
    "src/look/render-engine.ts → src/minccino/index.ts",   // 2026-12-15：转口从 check.ts 搬到 render-engine.ts（纯搬家，条数不变）
    "src/look/tree.ts → src/minccino/index.ts",
  ],
  // #4（老的切三角 src/format/triangulate.ts，它带进老内核的 geom.ts / cdt.ts / exact/*）2026-11-28 整组拿掉：新的线有了自己的一份 src/freeform/kernel/triangulate.ts（上岸表第 54 件）。
  "#10 第三方的耳切 · 几何算法小库的切三角（src/utilities/geometry/triangulate.ts；上岸表第 62 件从 src/freeform/kernel 搬来）→ vendored earcut · 去向：正经的接缝（第三方库），留着": [
    "src/utilities/geometry/triangulate.ts → src/vendor/earcut/earcut.js",   // 2026-11-28 上岸表第 54 件：以前经老的切三角间接用它，现在直接用；已告诉 user
  ],
  "#13 第三方的 JPEG 编码器 · 包里的缩略图（src/app/package-thumbnail.ts；上岸表第 140 件）→ vendored jpeg-js · 去向：正经的接缝（第三方库，照 #10 的先例），留着": [
    "src/app/package-thumbnail.ts → src/vendor/jpeg-js/encoder.js",   // 2026-12-09 Claude Opus 5.5：老程序的 src/format/jpeg.ts 不进编译，新的线直接用 vendored 的编码器
  ],
  "#5 画进撤销库 · 画（src/paint-blob/painting.ts）↔ 画画内核的拷贝（它的工件、封步、令牌、撤销步、ora 编解码）· 去向：施工单第二刀批的这一处，去向等统筹定": [
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/weebpaint-backend.ts",      // 画画的装配根，一张画只拿这一个：WeebPaintBackend（绘制返工工单第 19 刀，user 2026-12-17 批）；下面的零件由 18、20、21 刀一样一样拿掉
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/plugins/hosted-substeps.ts",
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/workpiece/painting-workpiece.ts",
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/workpiece/undo-stack.ts",
    // 绘制工单第 11 刀（2026-12-10 Claude Fable 5.2）：落层和合成换成画画内核的。口 = 接口提案第 6.3 节那张表（user 12-09「白名单可以」）加第 7 刀回来多的三个名字（user 12-10「可以」）
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/workpiece/painting-view.ts",       // 档口要的那一层：PaintingView
    "src/paint-blob/painting.ts → src/paint/kernel/src/common/gl2-port.ts",                       // 内核的显卡接口的类型：Gl2Port、ExternalTexture
    "src/paint-blob/painting.ts → src/paint/kernel/src/shell/browser-gl2-port.ts",                // 浏览器里的显卡接口：建在 app 壳递进来的画面上（browserPaintingPort）
    // 绘制返工工单第 16 刀（2026-12-17 Claude Opus 5.5）：照区号图搬 texel，替掉照表搬的 warp-by-table.ts
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/plugins/fill-by-regions.ts",       // fillByRegions
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/plugins/flood-across-pieces.ts",   // floodAcrossPieces（绘制工单第 72 刀，user 2026-12-17 批）
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/plugins/warp-by-regions.ts",       // warpByRegions
    "src/paint-blob/painting.ts → src/paint/kernel/src/common/region-map.ts",                     // 只有类型：区号图的一个矩形
    // 绘制工单第 23 刀（2026-12-12 Claude Fable 5.2）：一笔的手感经画的包装过手。三个名字 user 12-12 批了（工单第四节「第 23 刀」：「想拿就拿」）。
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/stroke-core.ts",                   // 一笔的手感（平滑、间距、压感、起笔收笔的渐细）：StrokeCore
    "src/paint-blob/painting.ts → src/paint/kernel/src/common/resolved-brush.ts",                 // 笔的预设 → 一笔用的设置：resolveBrush
    "src/paint-blob/painting.ts → src/paint/kernel/src/common/smooth-defaults.ts",                // 跟手、防抖 → 平滑器的参数：resolveSmooth
    // 绘制工单第 63 刀（2026-12-15 Claude Opus 5.5）：调色的算法；名字 user 12-15 批了（工单第 63 行）
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/filters/index.ts",                  // 色相 / 饱和度 / 亮度 / 对比、色彩平衡：getFilterKernel
    // 绘制工单第 64 刀（2026-12-15 Claude Opus 5.5）：按颜色拆图层；名字 user 12-15 批了（工单第 64 行）
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/gl/stamp-falloff.ts",      // STAMP_FALLOFF_GLSL（绘制返工工单第 4 刀，user 2026-12-17 批）
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/plugins/host-tile-pool.ts",   // 图块池的接线口（绘制返工工单第 24 刀）：替掉图块池和压缩编码器两条
    "src/paint-blob/painting.ts → src/paint/kernel/src/common/blend-modes.ts",      // BLEND_MODES（绘制工单第 88 刀，user 2026-12-16 听过之后照加）
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/algorithms/color-cluster.ts",      // clusterColors、partitionByNearest
    "src/paint-blob/painting.ts → src/paint/kernel/src/backend/algorithms/defringe.ts",           // defringeAlphaZero：导出模型时填 chart 外面（2026-12-30 Claude Code；user 同日批）
  ],
  // 上岸表第 130 件「外壳文件转正」（2026-12-02 Claude Fable 5.2）：转正的外壳文件里有三个文件 import 家族的内部库（包名，不是仓里的路径）。
  "#11 家族的内部库 · 转正的外壳文件（黑匣子 src/app/debug-log.ts、图库的家 src/app/gallery-home.ts、记住口令 src/remember-password.ts）→ @internal/gallery、@internal/encryption · 去向：正经的接缝（vendor 进仓的内部库），留着": [
    "src/app/debug-log.ts → @internal/gallery",          // 黑匣子的数据源 diagLog、本机键值的接口 configureDeviceKv（值的 import）
    "src/app/gallery-home.ts → @internal/gallery",       // 图库的登记册 galleryRegistry（值的 import）
    "src/remember-password.ts → @internal/encryption",   // 只有类型 PasswordKeeper
    "src/app/reference-window-host.ts → @internal/reference-window",        // 参考窗的元素和类型（2026-12-03：新程序里唯一认识参考窗库的文件；守卫 test/reference-window-guard.test.ts）
    "src/app/reference-window-host.ts → @internal/reference-window/deck",   // 牌组的编码、解码（库定的目录和清单）
    "src/user-space/ui-adapter/hierarchy.ts → @internal/workbench-elements",   // 树形列表搬进界面零件库（2026-12-07，UX 表第 102 件；user「搬」）：清单窗的适配器直接用库里的 mountTreeList
    "src/app/ui/float-host.ts → @internal/workbench-elements",   // 浮窗的一生住界面零件库（registerFloatingWindow），这个文件只配三维的布局知识（2026-12-06 层级窗口接过来）
    "src/app/ui/color-wheel.ts → @internal/workbench-elements",
    "src/app/ui/curve-ramp-field.ts → @internal/workbench-elements",   // 曲线、色带编辑器住界面零件库 0.9.6（绘制工单第 76 刀，2026-12-15；user「同意」）
    "src/app/ui/tree-select.ts → @internal/workbench-elements",   // 2026-12-16 从 src/app/ui/field-control.ts 搬到这个文件（UI 预制件工单第 7 刀，条数不变；分类列表也经它取）。原来写的：带分类、能展开收起的下拉住界面零件库 0.9.2（2026-12-14 模拟屏幕工单；user「收分类下拉要在导入守卫名单上多加一条 src/app/ui/field-control.ts 可以」）：这个文件只转出给视图设置的两格   // 色轮和色名住界面零件库 0.7.0（绘制工单第 24 刀，2026-12-12；user「取色面板进界面零件库」）：这个文件只配三维的字和色表，三维里唯一 import 库的色轮的文件
    // 上岸表第 137 件「接库」（2026-12-09 Claude Fable 5.2；user「catsup 接库纪元 1…开worktree做，做好合」）：新程序接同步库、图库包；加密的编码器转正
    "src/app/library-store.ts → @internal/store",              // 新程序里同步库的唯一接缝（值的 import；守卫 test/redline-guard.test.mjs）
    "src/app/library.ts → @internal/gallery",                  // 图库页（createGallery）、名册的库名、全库清单
    "src/app/library.ts → @internal/workbench-elements",       // 图库卡片上的图标（iconHtml）
    "src/app/library.ts → vendor/vue/vue.esm-browser.prod.js", // 图库包要宿主递 Vue 的运行时（随仓带的）
    "src/encryption.ts → @internal/encryption",                // 加密库的唯一接缝（转正；同步库要认得出图库里已有的加密件）
    "src/crypto/sevenzip.ts → vendor/7z-wasm/index.d.ts",      // 只有类型（7z 的模块工厂）
  ],
  // #6（老的自由建模内核：kernel-bridge.ts 和命令表引老内核的三条）2026-11-28 整组拿掉：合并点、溶解换到新的底层动作之后，新的线里没有文件再 import src/mesh/（上岸表第 14 件前一半）。
};
const PIN_OUT = 45;   // 2026-12-30 导出模型的 edge padding：画的底座多引内核的填色函数（user 同日批），#5 加 1 条，44 → 45。 2026-12-17 绘制工单第 72 刀：画的底座多引漫延的插件（user 12-17 批），#5 加 1 条，43 → 44。 2026-12-17 绘制返工工单第 30 刀：画的底座不开写令牌了，少引一个类型，44 → 43。 2026-12-17 绘制返工工单第 26 刀：画的底座多引照区号图填色的插件（user 12-17 批），#5 加 1 条，43 → 44。 2026-12-17 绘制返工工单第 16 刀：搬 texel 换成照区号图搬，#5 换 1 条、加 1 条（区号图的矩形，只有类型），42 → 43。 2026-12-17 绘制返工工单第 24 刀：存和开叫装配根，图块池只拿一个接线口，#5 减 3 条、加 1 条，44 → 42。 2026-12-17 绘制返工工单第 21 刀：合成、落层叫装配根的方法，画的底座不再引画板、档口、合成的输入，#5 减 3 条，47 → 44。 2026-12-17 绘制返工工单第 19 刀：画的底座多引画画的装配根 WeebPaintBackend（user 12-17 批），#5 加 1 条，46 → 47。 2026-12-17 绘制工单第 88 刀：画的底座多引混合模式的名单（user 12-16 听过之后照加），#5 加 1 条，45 → 46。 2026-12-16 绘制返工工单第 5 刀：画的底座多引两个（内核的图块池、压缩编码器；user 批），#5 加 2 条，43 → 45。 2026-12-16 绘制返工工单第 4 刀：画的底座多引一条笔尖边缘的曲线（user 批），#5 加 1 条，42 → 43。 2026-12-16 画风和 UX 之间的接口工单第 3 刀：src/look/points.ts 并进画风的函数（src/look/ux/，引擎的名字经 render-engine.ts 拿），#3 减 1 条，43 → 42。 2026-12-15 绘制工单第 76 刀：曲线、色带编辑器进界面零件库（user 12-15「同意」），#11 加 1 条（src/app/ui/curve-ramp-field.ts → 库），42 → 43。 2026-12-15 绘制工单第 64 刀：画的包装多一条（内核的 color-cluster，user 批），41 → 42。 2026-12-15 绘制工单第 63 刀：画的包装多一条（内核的滤镜，user 批），40 → 41。 2026-12-14 模拟屏幕工单：带分类的下拉进界面零件库 0.9.2（user 12-14 批），#11 加 1 条（src/app/ui/field-control.ts → 库），39 → 40。 2026-12-12 绘制工单第 24 刀：取色面板进界面零件库（user 12-12），#11 加 1 条（src/app/ui/color-wheel.ts → 库），38 → 39。 2026-12-12 绘制工单第 23 刀：一笔的手感经画的包装过手，#5 加 3 条（stroke-core、resolved-brush、smooth-defaults；user 12-12 批的三个名字），35 → 38。 2026-12-12 绘制工单第 16 刀：画的包装接上内核的 warpByTable（照表搬 texel），#5 加 1 条，34 → 35。 2026-12-10 绘制工单第 11 刀：画的包装接上画画内核的落层和合成，#5 加 6 条（档口、档口要的那一层、合成的输入、只合成的画板、显卡接口的类型、浏览器里的显卡接口；user 12-09、12-10 批的口），28 → 34。 2026-12-10 画风工单第 2 刀：画风那一层的入口树、文件里的检查引引擎的 Look 类型 = #3，26 → 28。 2026-12-09 上岸表第 140 件「包里的缩略图」：src/app/package-thumbnail.ts import vendored 的 JPEG 编码器 = #13（照 #10 耳切的先例，第三方库），25 → 26。 2026-12-09 接库（上岸表第 137 件）：#11 加 6 条（同步库的接缝、图库页的三条、加密的编码器转正带来的两条），19 → 25。 2026-12-07 树形列表搬进界面零件库：src/user-space/ui-adapter/hierarchy.ts import @internal/workbench-elements = #11，18 → 19。 2026-12-06 层级窗口：浮窗的布局知识 src/app/ui/float-host.ts 接进新的线，它 import 界面零件库 @internal/workbench-elements = #11，17 → 18。 2026-12-03 接参考窗（user「开始做」）：新程序的参考窗宿主 src/app/reference-window-host.ts import 家族的内部库 @internal/reference-window 两条 = #11，15 → 17。 上岸表第 130 件「外壳文件转正」：转正的外壳文件 import 家族的内部库三条 = #11，12 → 15。 上岸表第 102 件：画风那一层多一个文件 src/look/points.ts 引引擎的门牌（点的画法），11 → 12。 上岸表第 96 件：显示的几何不再 import 引擎的接口，12 → 11。 2026-11-28（上岸表第 54 件）：#4 老的切三角那一条没了、#10 第三方的耳切多一条，12 不变；新的线到老内核的 import 现在是 0。 2026-11-28（上岸表第 14 件前一半）：借老内核的转接删了，15 → 12。 大刀第五十四刀第 4 条：boot 不再引引擎的 Mark 类型（选中的标记搬进 src/workpiece-view），16 → 15。 大刀第四十二刀：画风那一层进新的线，它引引擎的叠加层类型两条（#3，14 → 16，统筹 11-26 同意）。 小刀「向量小函数接上数学小库」：借老内核向量小函数的 21 条改引 src/utilities/exact-math/vec3.ts（35 → 14）。 大刀第四十刀之二：拉出往外两条（#6，33 → 35；src/controller/protractor-geom.ts、src/user-space/tools/create.ts 各引 src/kernel/geom.ts，统筹 11-26 批）。 大刀第四十刀：mesh.set_edge_marks 换成新内核的写值，src/freeform/commands.ts → src/mesh/edge-smooth.ts 这一条没了（34 → 33）。 大刀第三十九刀之二：产品的总接线 src/app/boot.ts 往外三条（#3，31 → 34；都去引擎）。 大刀第三十九刀：src/controller、src/user-space/tools 往外四条（#6，27 → 31；全是 src/kernel/geom.ts）。 大刀第三十六刀：src/systems/snap 往外十一条（#6，16 → 27；全是 src/kernel/geom.ts）。 大刀第三十四刀：src/view 往外四条（#6，12 → 16）。 大刀第三十三刀：转接删了，#3 少三条（15 → 12）。大刀第三十二刀：转接三条（#3，12 → 15；过渡用，接口重写时删）。第三十一刀戊：mirror.ts 搬去 test/，#3 少一条（13 → 12）。第三十一刀丁之前：#1、#2 两组（lib/workpiece、lib/undo-tables 接画画内核的 7 条）跟着库删了。之前：20；   // 大刀第二十九刀：#6 两条（统筹的定义第 1 节点名照画的先例登记）；第三十刀 #6 再两条（命令跑老内核的操作）

/** 往里的：线外 import 新的线的文件。大刀第零刀（edited 2026-11-21 by Claude Opus 5.5）：原来两组——#5 转换工具（7 个文件）、
 *  没登记的 lib/file-format（9 个文件）——跟着那两个目录删了，现在一个都没有。 */
const IN: Record<string, readonly string[]> = {
  // 大刀第三十九刀（统筹 11-26 定）：src/controller 进了新的线，老程序里引它（键位、立场、手感、放置……）的 22 个文件。
  //   它们是老程序的文件、不在编译里（tsconfig 不收）；以后要么搬进新的线、要么删掉，这张名单降到 0。
  "#7 老程序引控制器的表 · 老的 src/app、src/editor → src/controller · 去向：老程序搬进新的线或删掉，降到 0": [
    "src/app/context-bar.ts",
    "src/app/gestures.ts",
    "src/app/main.ts",
    "src/app/mfd.ts",
    "src/app/paint-workbench.ts",
    "src/app/session.ts",
    "src/app/ui/command-board.ts",
    "src/app/view-gizmo.ts",
    "src/editor/axis-keys.ts",
    "src/editor/editor.ts",
    "src/editor/plane-gizmo.ts",
    "src/editor/solver.ts",
    "src/editor/tap-train.ts",
    "src/editor/tool-config.ts",
    "src/editor/tool-handler.ts",
    "src/editor/tools/mesh-handles.ts",
    "src/editor/tools/mesh-pull.ts",
    "src/editor/tools/mesh-transform.ts",
    "src/editor/tools/selecting.ts",
    "src/editor/transform-gizmo.ts",
    "src/editor/xr-pointer-frame.ts",
  ],
  // 小刀「改工具选项的那一条界面」（统筹 11-26 定）：页面接过来七个现成的界面零件，原地不动、算新的线的文件；老程序里引它们的 17 个文件进这一组（2026-12-02 上岸表第 130 件：error-funnel、sheets 自己转正了，剩 15 个）。
  "#8 老程序引接过来的界面零件 · 老的 src/app、src/store-ui.ts → 零件：field-control、select-field、notice、popup-menu、choice-layer、icon、input-dom、vslider · 去向：老程序搬进新的线或删掉，降到 0": [
    "src/app/canvas-window.ts",
    "src/app/context-menu.ts",
    "src/app/crash-recovery.ts",
    "src/app/hierarchy-window.ts",
    "src/app/left-dial.ts",
    "src/app/machine-window.ts",
    "src/app/object-window.ts",
    "src/app/reference-host.ts",
    "src/app/ui/bare-float-win.ts",
    "src/app/ui/vr-toast.ts",
    "src/app/vcb.ts",
    "src/app/vr.ts",
    "src/store-ui.ts",
  ],
  "#9 老编辑器引接过来的画风那一层 · 老的 src/editor → src/look/aux.ts（辅助几何的类型、translateAux）· 去向：老编辑器删掉时降到 0": [
    "src/editor/highlight.ts",
    "src/editor/overlay-lines.ts",
    "src/editor/overlay.ts",
    "src/editor/view-state.ts",
    "src/editor/world-labels.ts",
  ],
  // 上岸表第 130 件「外壳文件转正」（2026-12-02 Claude Fable 5.2）：转正了十八个外壳文件，老程序里引它们、别的组里又没有的 15 个文件进这一组
  //   （#7、#8 里的老文件也引它们，一个文件只记一次、留在原来的组）。src/app/error-funnel.ts、src/app/ui/sheets.ts 自己转正了，从 #8 拿掉。
  "#12 老程序引转正的外壳文件 · 老的 src/app、src/app-store.ts、src/encryption.ts、src/format/write.ts → 转正的：device-kv、config、doc-names、crash-store、sheets、gate-stack、cloud-gate、home-move、gallery-home、user-offline、口令的三个文件、pwa-shell、debug-log、error-funnel、debug-lines、version · 去向：接线新写之后（上岸表第 132 件起）老程序删掉，降到 0": [
    "src/app-store.ts",
    "src/app/canvas-size-picker.ts",
    "src/app/editor-trace-line.ts",   // 从 src/app/debug-lines.ts 切出来留给老程序的那一段（老编辑器记账的一行）
    "src/app/factory-reset.ts",
    "src/app/gallery-host.ts",
    "src/app/moved-notice.ts",
    "src/app/paste-actions.ts",
    "src/app/push-retry.ts",
    "src/app/put-back.ts",
    "src/app/repro-box.ts",
    "src/app/shelf-actions.ts",
    "src/app/thumbnail.ts",
    "src/app/unlock.ts",
    "src/format/write.ts",
  ],
  "#14 老内核引接过来的精确判定 · 老的 src/kernel → 数学小库的格点整数和精确判定（src/utilities/exact-math 的 lattice、predicates、predicates3d；BRep 工单第 28 刀从 src/kernel/exact 搬来，不留第二份）· 去向：老内核删的时候一起走": [
    "src/kernel/autofold.ts",
    "src/kernel/cdt.ts",
    "src/kernel/exact/lattice.ts",
    "src/kernel/exact/snap-round.ts",
    "src/kernel/facefind.ts",
    "src/kernel/from-triangles.ts",
    "src/kernel/geom.ts",
    "src/kernel/planarize.ts",
    "src/kernel/self-check.ts",
    "src/kernel/settle.ts",
    "src/kernel/subdivide.ts",
    "src/kernel/tau-flatten.ts",
  ],
};
const PIN_IN = 65;   // 2026-12-23 BRep 工单第 28 刀（工单点名「老内核改成从小库引，不留第二份」；Claude Code）：精确判定搬进数学小库，老内核引它的十二个文件 = #14，53 → 65。 2026-12-10 ☰ 补齐：调试日志面板 src/app/debug-log-sheet.ts 转正（自己不再算线外的），#8 少一个，54 → 53。 2026-12-09 接库：src/encryption.ts 转正（自己不再算线外的），#12 少一个，55 → 54。 2026-12-06 层级窗口：浮窗的壳 src/app/ui/menu-window.ts 接进新的线（自己不再算线外的），#8 少一个，56 → 55。 上岸表第 130 件「外壳文件转正」：#8 少两个（error-funnel、sheets 自己转正了，17 → 15），#12 多十五个，43 → 56。 大刀第四十二刀：画风那一层（src/look）原地接进新的线，老编辑器引它的五个文件 = #9（38 → 43，统筹 11-26 同意）。 大刀第三十九刀：0 → 22（#7）。小刀「改工具选项的那一条界面」：22 → 38——input-dom 进了新的线，#7 少它一个（21）；接过来界面零件七个，老程序引它们的 17 个文件 = #8。只许降，接过来零件时的例外见文件头

const onLine = (t: string) => LINE.some((x) => t === x || t.startsWith(x + "/"));
function* files(dir: string): Generator<string> {
  if (!fs.existsSync(dir)) return;
  if (/\.(ts|mts|js|mjs)$/.test(dir)) { yield dir; return; }   // 大刀第三十九刀：名单上可以写单个文件（src/app 里只有新写的那几个进新的线）
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "node_modules") yield* files(p); }
    else if (/\.(ts|mts|js|mjs)$/.test(e.name) && !/\.test\./.test(e.name)) yield p;
  }
}
/** 一个文件 import 的东西（相对路径解开成仓里的路径；包名照原样）。from 的、import() 的、只为副作用的 import "x"。 */
function targets(f: string): string[] {
  const re = /(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']|(?:^|[;\s])import\s*["']([^"']+)["']/g;
  const out: string[] = [];
  for (const m of fs.readFileSync(f, "utf8").matchAll(re)) {
    const spec = m[1] ?? m[2] ?? m[3];
    out.push(spec.startsWith(".") ? path.normalize(path.join(path.dirname(f), spec)) : spec);
  }
  return out;
}
function actualOut(): string[] {
  const out = new Set<string>();
  for (const d of LINE) for (const f of files(d)) for (const t of targets(f)) if (!onLine(t)) out.add(`${f} → ${t}`);
  return [...out].sort();
}
function actualIn(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const d of ELSEWHERE) for (const f of files(d)) {
    if (onLine(f)) continue;
    const hit = targets(f).filter(onLine);
    if (hit.length) out.set(f, [...new Set(hit)].sort());
  }
  return out;
}
const HOW = "这是新的一处翻译层：不许自己往名单上加，先去 ai-docs/20261121-translation-registry.md 加一行、先报统筹";

describe("第七刀之三第一段：翻译层的户口（施工单 1.1）", () => {
  it(`往外：新的线里往线外 import 的每一条都在名单上；名单上的每一条代码里都还有；一共 ${PIN_OUT} 条，只许降`, () => {
    const list = Object.values(OUT).flat().sort();
    eq(list.length <= PIN_OUT, true, `往外的名单 ${list.length} 条，钉的是 ${PIN_OUT}：只许降（降了把 PIN_OUT 一起改小）`);
    const got = actualOut();
    eq(got.filter((x) => !list.includes(x)).map((x) => `新的 import（往外）：${x}\n  ${HOW}`).join("\n"), "", "名单外的往外 import");
    eq(list.filter((x) => !got.includes(x)).join("\n"), "", "名单上有、代码里已经没有了：把这一条删掉、PIN_OUT 改小，登记册跟着改");
    eq(got.length, PIN_OUT);
  });
  it(`往里：线外 import 新的线的每个文件都在名单上；名单上的每个文件都还在 import；一共 ${PIN_IN} 个，只许降（接过来零件时例外）`, () => {
    const list = Object.values(IN).flat().sort();
    eq(list.length <= PIN_IN, true, `往里的名单 ${list.length} 个，钉的是 ${PIN_IN}：只许降（降了把 PIN_IN 一起改小）`);
    const got = actualIn();
    eq([...got].filter(([f]) => !list.includes(f)).map(([f, t]) => `新的 import（往里）：${f} → ${t.join("、")}\n  ${HOW}`).join("\n"), "", "名单外的往里 import");
    eq(list.filter((f) => !got.has(f)).join("\n"), "", "名单上有、已经不 import 新的线了：把这个文件删掉、PIN_IN 改小，登记册跟着改");
    eq(got.size, PIN_IN);
  });
  it("src/paint-blob 出去的 import 只许指向 src/document-model/undo/index.ts 和 src/paint/kernel/（施工单第二刀第 5 节）", () => {
    const bad: string[] = [];
    for (const f of files("src/paint-blob")) for (const t of targets(f)) {
      if (t.startsWith("src/paint-blob/") || t === "src/document-model/undo/index.ts" || t.startsWith("src/paint/kernel/")) continue;
      bad.push(`${f} → ${t}`);
    }
    eq(bad.join("\n"), "");
    eq([...files("src/paint-blob")].length > 0, true, "src/paint-blob 不在了：这一条和名单里的第 5 处一起删");
  });
  it("src/document-model/asset-workpiece 出去的 import 只许指向 src/document-model/undo/index.ts（施工单第四刀第 6 节）和 src/derived-data/subscribers.ts（第十七刀第 1 节：工件拿着派生数据的名单；上岸表第 93 件名单搬到这里）", () => {
    const bad: string[] = [];
    for (const f of files("src/document-model/asset-workpiece")) for (const t of targets(f)) {
      if (t.startsWith("src/document-model/asset-workpiece/") || t === "src/document-model/undo/index.ts" || t === "src/derived-data/subscribers.ts") continue;
      bad.push(`${f} → ${t}`);
    }
    eq(bad.join("\n"), "");
    eq([...files("src/document-model/asset-workpiece")].length > 0, true, "src/document-model/asset-workpiece 不在了：这一条一起删");
  });
  it("src/document-model/command-registry 出去的 import 只许指向 src/document-model/undo/index.ts 和 src/document-model/asset-workpiece/index.ts（施工单第十八刀「户口」：底下那张命令表、什么算 GUID 的样子）", () => {
    const ok = new Set(["src/document-model/undo/index.ts", "src/document-model/asset-workpiece/index.ts"]), bad: string[] = [];
    for (const f of files("src/document-model/command-registry")) for (const t of targets(f)) {
      if (t.startsWith("src/document-model/command-registry/") || ok.has(t)) continue;
      bad.push(`${f} → ${t}`);
    }
    eq(bad.join("\n"), "");
    eq([...files("src/document-model/command-registry")].length > 0, true, "src/document-model/command-registry 不在了：这一条一起删");
  });
  it("src/document-model/asset-commands 出去的 import 只许指向 src/document-model/asset-workpiece/index.ts 和 src/document-model/command-registry/index.ts，而且都是 import type（施工单第二十刀第 5 节第 6 条）", () => {
    const ok = new Set(["src/document-model/asset-workpiece/index.ts", "src/document-model/command-registry/index.ts"]), bad: string[] = [];
    for (const f of files("src/document-model/asset-commands")) {
      for (const t of targets(f)) if (!t.startsWith("src/document-model/asset-commands/") && !ok.has(t)) bad.push(`${f} → ${t}`);
      for (const m of fs.readFileSync(f, "utf8").matchAll(/^\s*(import|export)\s+(?!type\b)[^;]*?from\s*["']\.\.\/[^"']+["']/gm)) bad.push(`${f}：不是 import type —— ${m[0].trim()}`);
    }
    eq(bad.join("\n"), "");
    eq([...files("src/document-model/asset-commands")].length > 0, true, "src/document-model/asset-commands 不在了：这一条一起删");
    const probe = 'import { CommandRegistry } from "../command-registry/index.ts";';
    eq(/^\s*(import|export)\s+(?!type\b)[^;]*?from\s*["']\.\.\/[^"']+["']/m.test(probe), true, "对照：值的 import 认得出");
  });
  it("src/document-model/asset-workpiece 里不出现 parts、placement、transform、scene、paint、policy、save、folder、部件、摆放、存盘、按键（大小写都算，注释也算；施工单第四刀第 6 节）", () => {
    const bad = [...files("src/document-model/asset-workpiece")].flatMap((f) => assetWords(f, fs.readFileSync(f, "utf8")));
    eq(bad.join("\n"), "", "三维的工件不认识部件、摆放、画、小表、存盘、文件夹、按键：那些住上层");
    eq(assetWords("x.ts", "// Placement of parts\nconst ok = 1;\nfunction onSave() {}").join("；"), "x.ts:1: 出现了「Placement」；x.ts:3: 出现了「Save」", "对照：守卫点得出来");
  });
  it("第八刀第 4 节（测试第 13 条）：src/document-model/asset-workpiece 也不出现 geometry、几何、看法、修改锁（大小写都算，注释也算），整词小写的 view、views，和 setView、viewKeys、ViewSpec；RefsView 不算", () => {
    const src = ["// Geometry of it", "const 几何 = 1;", "// 看法", "// 修改锁", "const view = 1;", "for (const v of views) {}", "w.setView()", "r.viewKeys()", "type T = ViewSpec;",
      "const r: RefsView = x;", "// preview viewer overview", "const View = 1;", "// unstamped"].join("\n");
    eq(assetWords("x.ts", src).join("；"), ["Geometry", "几何", "看法", "修改锁", "view", "views", "setView", "viewKeys", "ViewSpec"].map((w, i) => `x.ts:${i + 1}: 出现了「${w}」`).join("；"), "对照：九样各点得出来，后四行不算");
  });
  it("上岸表第 116 件：src/catsup-file 出去的 import 只许指向 src/utilities/binary-layout 的 index.ts、和文件协议的判断 src/backward-compatibility 的 index.ts（上岸表第 165 件）——文件库不 import 元婴、派生数据、任何一家（user 11-29：由壳来协调）", () => {
    const ok = new Set(["src/utilities/binary-layout/index.ts", "src/backward-compatibility/index.ts"]), bad: string[] = [];
    for (const f of files("src/catsup-file")) for (const t of targets(f)) {
      if (t.startsWith("src/catsup-file/") || ok.has(t)) continue;
      bad.push(`${f} → ${t}`);
    }
    eq(bad.join("\n"), "");
    eq([...files("src/catsup-file")].length > 0, true, "src/catsup-file 不在了：这一条一起删");
  });
  it("上岸表第 116 件：元婴（src/document-model）和派生数据（src/derived-data）不 import 文件库；import 文件库的只有 app 壳的 src/systems/document-lifecycle/document-file.ts", () => {
    const bad: string[] = [];
    for (const d of ["src", "lib"]) for (const f of files(d)) {
      if (f.startsWith("src/catsup-file/") || f === "src/systems/document-lifecycle/document-file.ts") continue;
      for (const t of targets(f)) if (t.startsWith("src/catsup-file/")) bad.push(`${f} → ${t}`);
    }
    eq(bad.join("\n"), "", "文件库和文档的口由 app 壳接起来，别处不直接 import 文件库");
  });
  it("第九刀：src/catsup-file 不从 asset 那一层 import STORES、tableName、parseTableName；asset 那一层的出口上也没有这三个名字", () => {
    const bad = [...files("src/catsup-file")].flatMap((f) => namedImports(f, fs.readFileSync(f, "utf8"), "src/document-model/asset-workpiece/index.ts", ASSET_GONE));
    eq(bad.join("\n"), "", "表名怎么拼、四个组件叫什么，只在 asset 那一层里");
    const ex = fs.readFileSync("src/document-model/asset-workpiece/index.ts", "utf8").split("\n").flatMap((l, i) => (/^export\b.*\b(STORES|tableName|parseTableName)\b/.test(l) ? [`src/document-model/asset-workpiece/index.ts:${i + 1}`] : []));
    eq(ex.join("\n"), "", "asset 那一层的出口上不再有这三个名字");
    eq(namedImports("src/catsup-file/x.ts", 'import { AssetWorkpiece, STORES as S, type Guid } from "../document-model/asset-workpiece/index.ts";\nimport {\n  parseTableName,\n} from "../document-model/asset-workpiece/index.ts";\nimport { tableName } from "../document-model/undo/index.ts";', "src/document-model/asset-workpiece/index.ts", ASSET_GONE).join("；"),
      "src/catsup-file/x.ts: 从 src/document-model/asset-workpiece/index.ts import 了「STORES」；src/catsup-file/x.ts: 从 src/document-model/asset-workpiece/index.ts import 了「parseTableName」", "对照：带 as 的、跨行的都点得出来，从别处 import 的同名不算");
  });
  it("第九刀：src/catsup-file 不从撤销库 import Changes、JsonChanges、ArraysChanges、BlobsChanges（变了什么只从 asset 那一层的 AssetChanges 读）", () => {
    const bad = [...files("src/catsup-file")].flatMap((f) => namedImports(f, fs.readFileSync(f, "utf8"), "src/document-model/undo/index.ts", UNDO_CHANGES));
    eq(bad.join("\n"), "", "文件库不认识底盘按组件报的清单");
    eq(namedImports("src/catsup-file/x.ts", 'import type { Json, JsonChanges } from "../document-model/undo/index.ts";\nimport { type Changes, ArrayTable } from "../document-model/undo/index.ts";\nimport type { AssetChanges } from "../document-model/asset-workpiece/index.ts";', "src/document-model/undo/index.ts", UNDO_CHANGES).join("；"),
      "src/catsup-file/x.ts: 从 src/document-model/undo/index.ts import 了「JsonChanges」；src/catsup-file/x.ts: 从 src/document-model/undo/index.ts import 了「Changes」", "对照：两种写法都点得出来，AssetChanges 不算");
  });
  it("lib/ 和 src/ 里 import src/utilities/binary-layout 的只有 src/catsup-file 和 src/model-exchange（施工单第五刀第 8 节；老的 lib/workpiece 第三十一刀删了；模型进出 2026-12-29 Claude Code：别的软件的 3MF、OBJ 的 zip 用同一份写 zip 的，不碰工程文件）", () => {
    const bad: string[] = [];
    for (const d of ["lib", "src"]) for (const f of files(d)) {
      if (["src/utilities/binary-layout/", "src/catsup-file/", "src/model-exchange/"].some((x) => f.startsWith(x))) continue;
      for (const t of targets(f)) if (t.startsWith("src/utilities/binary-layout/")) bad.push(`${f} → ${t}`);
    }
    eq(bad.join("\n"), "", "字节库只有文件库用（老的那一份第六刀一起删）");
  });
  it("src/catsup-file 里不出现 parts、placement、transform、scene、paint、gesture、policy、部件、摆放、手势、按键、.history、.writer（大小写都算，注释也算；施工单第五刀第 8 节）", () => {
    const bad = [...files("src/catsup-file")].flatMap((f) => fileWords(f, fs.readFileSync(f, "utf8")));
    eq(bad.join("\n"), "", "文件库只认识类型、文件、字节：别的住上层；它不替人做步、也不写进工件");
    eq(fileWords("x.ts", "// Scene parts\nconst ok = 1;\naw.writer.x(); h = aw.history;").join("；"), "x.ts:1: 出现了「Scene」；x.ts:3: 出现了「.writer」", "对照：守卫点得出来");
    eq(FILE_WORDS_PASS.length, PIN_FILE_WORDS_PASS, "放过的行只许减");
    eq(fileWords("src/catsup-file/types.ts", '  editor_scenes: row("editor_scene.json"),   // 注释\n  scenes: row("scene.json"),').join("；"), "src/catsup-file/types.ts:2: 出现了「scene」", "对照：只放过那一行，别的类型名照红");
    eq(fileWords("src/catsup-file/types.ts", '  editor_scenes: row("editor_scene.json"),   // 场景 scene').join("；"), "src/catsup-file/types.ts:1: 出现了「scene」", "对照：那一行后面的注释里再写 scene 照红");
    eq(fileWords("src/catsup-file/file.ts", '  editor_scenes: row("editor_scene.json"),').join("；"), "src/catsup-file/file.ts:1: 出现了「scene」", "对照：别的文件里照红");
  });
  it("第八刀第 4 节（测试第 13 条）：src/catsup-file 也不出现看法、修改锁（注释也算）", () => {
    eq(fileWords("x.ts", "// 看法\nconst ok = 1;\n// 修改锁\n// 锁上、不算改过的地方").join("；"), "x.ts:1: 出现了「看法」；x.ts:3: 出现了「修改锁」", "对照：两样都点得出来，最后一行不算");
  });
  it("test/catsup-file*.ts 里不出现 workpiece-frozen、fixtures/format、lib/workpiece/；import 文件库只经 index.ts（施工单第五刀第 8 节 + user 1.406）", () => {
    const bad: string[] = [];
    for (const n of fs.readdirSync("test", { withFileTypes: true })) {
      if (!/^catsup-file.*\.ts$/.test(n.name)) continue;
      const f = `test/${n.name}`, src = fs.readFileSync(f, "utf8");
      src.split("\n").forEach((l, i) => { const w = /workpiece-frozen|fixtures\/format|lib\/workpiece\//.exec(l); if (w) bad.push(`${f}:${i + 1}: 出现了「${w[0]}」`); });
      if (CATSUP_FILE_INSIDE.includes(f)) continue;
      for (const t of targets(f)) if (t.startsWith("src/catsup-file/") && t !== "src/catsup-file/index.ts") bad.push(`${f} → ${t}`);
    }
    eq(bad.join("\n"), "", "文件库的测试不读老样本、不 import 老的；只经公开的面");
    for (const f of CATSUP_FILE_INSIDE) eq(fs.existsSync(f), true, `${f} 不在了：从名单上拿掉`);
  });
  it("组名都照登记册的格式（是什么 · 两头 · 去向），一组至少一条", () => {
    for (const [k, v] of [...Object.entries(OUT), ...Object.entries(IN)]) { eq(k.split("·").length >= 3, true, k); eq(v.length > 0, true, k); }
  });
  it("第五十三刀（统筹 11-26）：walk 只许在 src/document-model/expansion 里面和点名的「从头走」对照里用；别处问实例化物体的表", () => {
    const bad: string[] = [], seen = new Set<string>();
    for (const d of WALK_SCAN) for (const f of everyFile(d)) {
      if (f === "src/document-model/expansion" || f.startsWith("src/document-model/expansion/") || f === "test/workpiece-view-imports-guard.test.ts") continue;   // 自己：对照的样本是字符串
      const hit = namedImports(f, fs.readFileSync(f, "utf8"), WALK_FROM, WALK);
      if (!hit.length) continue;
      if (WALK_OK.includes(f)) seen.add(f); else bad.push(...hit);
    }
    eq(bad.join("\n"), "", "walk = 从头走一遍文件：别处要「这一行摆在哪、谁在下面」问 occurrence 的表（src/derived-data/occurrences）");
    eq(WALK_OK.filter((f) => !seen.has(f)).join("；"), "", "名单上的文件不再 import walk 了：从名单上拿掉（只许减）");
    eq(WALK_OK.length <= PIN_WALK_OK, true, `名单 ${WALK_OK.length} 个，钉的是 ${PIN_WALK_OK}：只许降`);
    eq(namedImports("src/x.ts", 'import { partsOf, walk as w } from "./document-model/expansion/index.ts";\nimport { walk } from "./walk.ts";', WALK_FROM, WALK).join("；"),
      "src/x.ts: 从 src/document-model/expansion/index.ts import 了「walk」", "对照：改名 import 的点得出来、别处同名的 walk 放得过");
  });
});
/** src/document-model/asset-workpiece 的禁词（施工单第四刀第 6 节；第八刀第 4 节加了一批：不分大小写的一段、分大小写的一段〔RefsView 不算〕）：一行出现第一个就记一条。 */
function assetWords(f: string, src: string): string[] {
  const out: string[] = [];
  src.split("\n").forEach((l, i) => { const w = /parts|placement|transform|scene|paint|policy|save|folder|部件|摆放|存盘|按键|geometry|几何|看法|修改锁/i.exec(l) ?? /\bviews?\b|setView|viewKeys|ViewSpec/.exec(l); if (w) out.push(`${f}:${i + 1}: 出现了「${w[0]}」`); });
  return out;
}
/** 第九刀：文件库不许从 asset 那一层拿的三个名字、不许从撤销库拿的四种清单。 */
const ASSET_GONE = new Set(["STORES", "tableName", "parseTableName"]);
const UNDO_CHANGES = new Set(["Changes", "JsonChanges", "ArraysChanges", "BlobsChanges"]);
/** f 里从 target（仓里的路，照 f 的位置解析相对路径）用花括号 import 的名字，在 banned 里的每个记一条（带 type、带 as、跨行都算）。 */
/** 第五十三刀：walk 的放行名单（统筹 11-26）。src/systems/snap/world.ts = snapWorldFromScratch（和表摆出来的世界对照）；test/naive-explanations.ts = 笨办法的解释（对照）；
 *  （src/freeform/tools/create.ts 的 layerMatrix 第五十三刀改成问表 ctx.activeMatrix，拿掉了。） */
const WALK_OK: readonly string[] = ["test/naive-explanations.ts", "src/derived-data/occurrences/index.ts"];   // 上岸表第 93 件：实例化物体的表搬出了 src/document-model/expansion（原来在里面、不用上名单），它从头走用 walk   // 上岸表第 79 件（2026-11-29 Claude Fable 5.2）：吸附的世界进了派生数据，从头走一遍的那一份（snapWorldFromScratch）没了，src/systems/snap/world.ts 从名单上拿掉
const PIN_WALK_OK = 2;
const WALK = new Set(["walk"]), WALK_FROM = "src/document-model/expansion/index.ts", WALK_SCAN = ["src", "lib", "tools", "scripts", "test"];
/** 和 files 一样，只是测试文件也算（walk 的守卫连测试一起看）。 */
function* everyFile(dir: string): Generator<string> {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "node_modules") yield* everyFile(p); }
    else if (/\.(ts|mts|js|mjs)$/.test(e.name)) yield p;
  }
}
function namedImports(f: string, src: string, target: string, banned: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
    if (path.normalize(path.join(path.dirname(f), m[2])) !== target) continue;
    for (const part of m[1].split(",")) { const name = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0].trim(); if (banned.has(name)) out.push(`${f}: 从 ${target} import 了「${name}」`); }
  }
  return out;
}
/** src/catsup-file 的禁词（施工单第五刀第 8 节；第八刀第 4 节加看法、修改锁）：一行出现第一个就记一条。 */
/** 禁词守卫放过的行：逐字比、钉 1 行（大刀第三十五刀，统筹 11-26 定）。这道守卫守的是「文件库不认识场景是什么」；
 *  类型表里的这一行只是名字对文件名，和别的类型一样，没让文件库多知道任何事——守卫按字眼圈大了。只许减。 */
/** 文件协议的地基（src/backward-compatibility）交出来的两个类型名 Parts、ReadParts（一个客户的地方拆开来的样子）：整个词、大小写一样才放过，和部件（parts）没有关系（上岸表第 165 件）。 */
const FOUNDATION_TYPES = /\b(?:Read)?Parts\b/g;
const FILE_WORDS_PASS = ["  editor_scenes: row(\"editor_scene.json\"),"];
const PIN_FILE_WORDS_PASS = 1;
function fileWords(f: string, src: string): string[] {
  const out: string[] = [];
  src.split("\n").forEach((l, i) => { if (f === "src/catsup-file/types.ts" && FILE_WORDS_PASS.some((p) => l.startsWith(p) && !/scene/i.test(l.slice(p.length)))) return; const w = /parts|placement|transform|scene|paint|gesture|policy|部件|摆放|手势|按键|\.history|\.writer|看法|修改锁/i.exec(l.replace(FOUNDATION_TYPES, "")); if (w) out.push(`${f}:${i + 1}: 出现了「${w[0]}」`); });
  return out;
}
/** 写明的例外：第 2 段排版的测试直接 import src/catsup-file/format.ts（字节一个一个对，公开的面上只看得到整份包）。
 *  只许减：改成经公开的面之后从这里拿掉。 */
const CATSUP_FILE_INSIDE = ["test/catsup-file-format.test.ts"];

/** 大刀第十一刀第 1 节「守卫」：显示那一头（src/workpiece-view）只读、只听。 */
const VIEW = "src/workpiece-view";
/** 出了自己文件夹只许这五个：asset 那一层的出口（只许类型）、走法的出口、引擎的接口文件、切三角那一行纯数学、认网格的那一处（大刀第二十七刀甲：显示问 readMesh，拼读表的 meshTablesOf 也搬去了）。 */
const VIEW_EXITS: Record<string, "type" | "any"> = {
  "src/document-model/asset-workpiece/index.ts": "type",
  "src/document-model/expansion/index.ts": "any",
  "src/minccino/contract/scene-source.ts": "any",
  "src/derived-data/placements/index.ts": "any",   // 上岸表第 79 件：摆放表（哪几行画、每份几何摆在哪几行）
  "src/derived-data/of-document.ts": "any",   // 上岸表第 96 件：这份文档交给显示的三角形和线怎么拿（第一次问才开）
  "src/derived-data/display-geometry/index.ts": "type",   // 上岸表第 96 件：交给显示的三角形和线（派生数据；显示入口订阅它）
  "src/minccino/contract/stream.ts": "type",     // 大刀第三十二刀：转接引块流的类型（过渡用）
  "src/minccino/contract/geometry.ts": "type",   // 大刀第三十二刀：转接引 Vec3 / Xform12（过渡用）
  "src/format/triangulate.ts": "any",
  "lib/mesh/index.ts": "any",
};
/** 出自己文件夹的 import 一共几行：只许降（降了一起改小）。 */
const PIN_VIEW_OUT = 6;   // 上岸表第 96 件（2026-11-29 Claude Fable 5.2）4 → 6：显示入口不再照名字从 document.derived.get 拿「形状怎么画」（那条路不留 import，所以以前不占数），改成直接读派生数据「交给显示的三角形和线」——多两个出口（怎么拿、它的类型）。 上岸表第 79 件（2026-11-29 Claude Fable 5.2）3 → 4：显示入口读摆放表（src/derived-data/placements）——「哪几行画」不再自己判（drawn.ts 删了），多一个出口；user 11-29 定了显示、吸附、拾取都读它。 大刀第四十七刀 7 → 3：切好的网格、显示用的几何、吸附对象搬进 src/freeform，显示那一层不再引 lib/mesh / format / minccino 那几行。 大刀第三十三刀 10 → 7：转接删了。大刀第三十二刀 7 → 10：转接引 scene-source / stream / geometry 三行（过渡用）。第三十一刀戊 8 → 7：mirror.ts 搬去 test/。之前：大刀第二十七刀甲 7 → 8：显示两个文件各 import lib/mesh 一行，display-geometry 不再 import asset 那一层的类型

/** f 里每一条 import / export … from、import()、裸 import：去向（照 f 的位置解开）+ 是不是只要类型。 */
function importsOf(f: string, src: string): { to: string; typeOnly: boolean }[] {
  const out: { to: string; typeOnly: boolean }[] = [];
  const at = (spec: string) => (spec.startsWith(".") ? path.normalize(path.join(path.dirname(f), spec)) : spec);
  for (const m of src.matchAll(/\b(?:import|export)\s+(type\s+)?([^;]*?)\s*from\s*["']([^"']+)["']/g)) {
    const names = /\{([^}]*)\}/.exec(m[2]);
    const allType = !!names && !/^\s*[\w$*]/.test(m[2].replace(/\{[^}]*\}/, "").replace(/,/g, "")) && names[1].split(",").map((x) => x.trim()).filter(Boolean).every((x) => /^type\s/.test(x));
    out.push({ to: at(m[3]), typeOnly: !!m[1] || allType });
  }
  for (const m of src.matchAll(/import\(\s*["']([^"']+)["']/g)) out.push({ to: at(m[1]), typeOnly: false });
  for (const m of src.matchAll(/(?:^|[;\s])import\s*["']([^"']+)["']/g)) out.push({ to: at(m[1]), typeOnly: false });
  return out;
}
/** 显示那一头出自己文件夹的 import 里不合规矩的（不在五个出口里的；asset 那一层不是只要类型的）。 */
function viewOutBad(f: string, src: string): string[] {
  return importsOf(f, src).flatMap(({ to, typeOnly }) => {
    if (to.startsWith(VIEW + "/")) return [];
    const rule = VIEW_EXITS[to];
    if (!rule) return [`${f} → ${to}：不是五个出口之一`];
    if (rule === "type" && !typeOnly) return [`${f} → ${to}：asset 那一层只许 import 类型`];
    return [];
  });
}
/** 只读、只听：这个文件夹里不出现写的通行证和工件上写、做、撤、装、引用那几样（注释也算）。 */
function viewWords(f: string, src: string): string[] {
  const out: string[] = [];
  src.split("\n").forEach((l, i) => { const w = /\bWritePass\b|\.(?:writer|gestures|history|load|refs)\b/.exec(l); if (w) out.push(`${f}:${i + 1}: 出现了「${w[0]}」`); });
  return out;
}

describe("大刀第十一刀：显示那一头（src/workpiece-view）只读、只听（施工单第十一刀第 1 节「守卫」）", () => {
  it(`出了自己文件夹只许 import 五个出口，asset 那一层只许类型；一共 ${PIN_VIEW_OUT} 行，只许降`, () => {
    const fs_ = [...files(VIEW)];
    eq(fs_.length > 0, true, `${VIEW} 不在了：这一组一起删`);
    const bad = fs_.flatMap((f) => viewOutBad(f, fs.readFileSync(f, "utf8")));
    eq(bad.join("\n"), "", "显示只经 asset 那一层的类型、走法、引擎的接口、切三角读东西");
    const n = fs_.reduce((k, f) => k + importsOf(f, fs.readFileSync(f, "utf8")).filter(({ to }) => !to.startsWith(VIEW + "/")).length, 0);
    eq(n <= PIN_VIEW_OUT, true, `出自己文件夹的 import ${n} 行，钉的是 ${PIN_VIEW_OUT}：只许降`);
    eq(n, PIN_VIEW_OUT, `降到 ${n} 了：把 PIN_VIEW_OUT 一起改小`);
  });
  it("对照：不是五个出口的、asset 那一层带值的、写成 type 花括号的、跨行的，都点得出来 / 放得过", () => {
    const f = `${VIEW}/x.ts`;
    const src = [
      'import { AssetWorkpiece } from "../document-model/asset-workpiece/index.ts";',
      'import type { AssetReader } from "../document-model/asset-workpiece/index.ts";',
      'import { type Guid, type AssetChanges } from "../document-model/asset-workpiece/index.ts";',
      'import { Workpiece } from "../../lib/workpiece/index.ts";',
      'import {\n  walk,\n} from "../document-model/expansion/index.ts";',
      'import { tablesOf } from "./display-geometry.ts";',
      'const m = await import("../app/main.ts");',
    ].join("\n");
    eq(viewOutBad(f, src).join("；"), [
      `${f} → src/document-model/asset-workpiece/index.ts：asset 那一层只许 import 类型`,
      `${f} → lib/workpiece/index.ts：不是五个出口之一`,
      `${f} → src/app/main.ts：不是五个出口之一`,
    ].join("；"));
  });
  it("这个文件夹里不出现 WritePass、.writer、.gestures、.history、.load、.refs（注释也算）", () => {
    const bad = [...files(VIEW)].flatMap((f) => viewWords(f, fs.readFileSync(f, "utf8")));
    eq(bad.join("\n"), "", "显示只读、只听发布：不拿写的通行证、不做步、不撤销、不装东西、不碰引用的账");
    const src = ["w.writer.put();", "// aw.gestures.do()", "x.history.undo()", "aw.load.asset()", "r.refs.of(g)", "function f(p: WritePass) {}", "o.loaded; o.reference; o.historyOf; WritePassThing"].join("\n");
    eq(viewWords("x.ts", src).join("；"), [".writer", ".gestures", ".history", ".load", ".refs", "WritePass"].map((w, i) => `x.ts:${i + 1}: 出现了「${w}」`).join("；"), "对照：六样各点得出来，最后一行不算");
  });
});

// ---- 大刀第二十一刀第 5 节：document 是唯一的装配口 ----
const DOC = "src/document-model/document";
/** 可以自己装配的地方：只有 document 本身（文件库上岸表第 116 件起不再造工件）。 */
const ASSEMBLY_OK_DIRS = ["src/document-model/document"];
/** 大刀第三十九刀（统筹 11-26 定，钉 1 个）：产品的总接线可以 import src/document-model/document——它是最上面把 document 递进去的那一处（和开发页 scripts/engine-view/main.ts 同一个角色）。
 *  别的文件照旧不许：界面的同步点、手势路由、工作台都只吃它递进来的东西。 */
const TOP = "src/app/boot.ts";
/** 上岸表第 116 件（2026-11-30 Claude Fable 5.2；user 11-29「应该由壳来协调」，做法 11-30 批）：app 壳里把文件库和文档的口接起来的那一个模块也 import 文档的口
 *  （建文档、检查点的样子）。和总接线同在 app 壳、同一个角色；钉的数从 1 个变成 2 个，别的文件照旧不许。 */
const FILE_SIDE = "src/systems/document-lifecycle/document-file.ts";
// 原来点名放过的三个量的脚本第三十一刀删了，名单一起拿掉。
/** 一个文件里往 src/document-model/document import 的（含 import type）。 */
function docImports(f: string, src: string): string[] {
  return importsOf(f, src).map((x) => x.to).filter((t) => t === DOC || t.startsWith(DOC + "/")).map((t) => `${f} → ${t}`);
}
/** 一个文件里自己装配的调用：new PartGraph(、new DependencyGraph(、partRules(（function partRules( 是定义，不算；注释也算）。 */
function assemblyCalls(f: string, src: string): string[] {
  const out: string[] = [];
  src.split("\n").forEach((l, i) => {
    for (const m of l.matchAll(/\bnew\s+(PartGraph|DependencyGraph)\s*\(|(\bfunction\s+)?\bpartRules\s*\(/g)) {
      if (m[2]) continue;
      out.push(`${f}:${i + 1}: ${m[1] ? `new ${m[1]}(` : "partRules("}`);
    }
  });
  return out;
}
describe("大刀第二十一刀第 5 节：document 是唯一的装配口", () => {
  it("新的线里别的库不许 import src/document-model/document（类型也不许）", () => {
    const bad = LINE.filter((d) => d !== DOC && d !== TOP && d !== FILE_SIDE).flatMap((d) => [...files(d)].filter((f) => f !== FILE_SIDE).flatMap((f) => docImports(f, fs.readFileSync(f, "utf8"))));
    eq(bad.join("\n"), "", "document 在最上面：线里别的库不知道它");
    const src = ['import { createDocument } from "../document/index.ts";', 'import type { Document } from "../document/index.ts";', 'import { x } from "../documents/index.ts";'].join("\n");
    eq(docImports("src/document-model/undo/x.ts", src).join("；"), ["src/document-model/undo/x.ts → src/document-model/document/index.ts", "src/document-model/undo/x.ts → src/document-model/document/index.ts"].join("；"), "对照：值和类型各点得出来，名字像的不算");
  });
  it(`lib/（除了 ${ASSEMBLY_OK_DIRS.join("、")}）、src/、scripts/ 不自己装配：不 new 部件图 / 依赖图、不叫 partRules`, () => {
    const exempt = (f: string) => ASSEMBLY_OK_DIRS.some((d) => f.startsWith(d + "/"));
    const bad = ["lib", "src", "scripts"].flatMap((d) => [...files(d)].filter((f) => !exempt(f)).flatMap((f) => assemblyCalls(f, fs.readFileSync(f, "utf8"))));
    eq(bad.join("\n"), "", "表和规矩只经 document 的登记单建");
    const src = ["const g = new PartGraph(aw);", "  const d = new DependencyGraph (src);", "rules: partRules(() => pg)", "export function partRules(partsOf) {", "class MyPartGraph {}; new PartGraphs(x);"].join("\n");
    eq(assemblyCalls("src/x.ts", src).join("；"), ["src/x.ts:1: new PartGraph(", "src/x.ts:2: new DependencyGraph(", "src/x.ts:3: partRules("].join("；"), "对照：三样各点得出来，定义和名字像的不算");
  });
});

/** 部件图不听发布（大刀第二十二刀第 4 节）：文件里出现 onChanges / onSettled（注释也算）就点出来。 */
function partGraphListens(f: string, src: string): string[] {
  const out: string[] = [];
  src.split("\n").forEach((l, i) => { const w = /onChanges|onSettled/.exec(l); if (w) out.push(`${f}:${i + 1}: 出现了「${w[0]}」`); });
  return out;
}
describe("大刀第二十二刀第 4 节：部件图变回纯的，只在被问到时补账", () => {
  it("src/derived-data/part-graph/index.ts 里没有 onChanges、onSettled（注释也算）", () => {
    const f = "src/derived-data/part-graph/index.ts";   // 上岸表第 93 件：部件图搬进了派生数据
    eq(fs.existsSync(f), true, `${f} 不在了：这一条跟着改`);
    eq(partGraphListens(f, fs.readFileSync(f, "utf8")).join("\n"), "", "部件图不听发布、不叫人：显示那一段在 place-changes.ts");
  });
  it("对照：代码里、注释里出现都点得出来；别的词放得过", () => {
    const src = ["src.onChanges((c) => x);", "// 发布之后叫 onSettled", "const onChange = 1; settled();"].join("\n");
    eq(partGraphListens("x.ts", src).join("；"), ["x.ts:1: 出现了「onChanges」", "x.ts:2: 出现了「onSettled」"].join("；"), "两处点得出来、第三行放得过");
  });
});

/** 大刀第二十七刀甲（施工单「第二十七刀」甲第 2、4 节；added 2026-11-26 by Claude Opus 5.5，Catsup小弟）：认网格只在 lib/mesh 一处。 */
const MESH = "lib/mesh";
const MESH_NAMES = /\b(?:corner\.next|face\.corner)\b/;   // 第 63 刀：corner.face 不再是真相（归自由建模的 derivedEditTime），从这张单子拿掉（edited 2026-11-27 by Claude Opus 5.5）
/** 这一行里出现了只许 lib/mesh 说的列名（注释也算）。 */
function meshNames(f: string, src: string): string[] {
  const out: string[] = [];
  src.split("\n").forEach((l, i) => { const w = MESH_NAMES.exec(l); if (w) out.push(`${f}:${i + 1}: 出现了「${w[0]}」`); });
  return out;
}
const GT = "src/document-model/geometry-type";   // 元婴里的几何类型（上岸表第 99 件）：知道每种几何类型的真相列、表和表之间怎么连
describe("大刀第二十七刀甲：认网格只在 lib/mesh", () => {
  it("lib/mesh 往外只许 import type src/document-model/asset-workpiece/index.ts，和度量衡小库 src/utilities/units/index.ts（单位的常数；上岸表第 62 件，user 11-28）、只读的图元表的形状 src/utilities/attribute-tables/index.ts（修改器工单第 1 刀）", () => {
    const fs_ = [...files(MESH)];
    eq(fs_.length > 0, true, `${MESH} 不在了：这一组一起删`);
    const bad = fs_.flatMap((f) => importsOf(f, fs.readFileSync(f, "utf8")).filter(({ to, typeOnly }) => !to.startsWith(MESH + "/") && !(to === "src/document-model/asset-workpiece/index.ts" && typeOnly) && to !== "src/utilities/units/index.ts" && to !== "src/utilities/attribute-tables/index.ts").map(({ to }) => `${f} → ${to}`));
    eq(bad.join("\n"), "", "lib/mesh 只认 asset 那一层的类型、度量衡小库、只读的图元表的形状");
  });
  it("src/document-model/asset-workpiece、src/document-model/undo、src/catsup-file 不 import lib/mesh（肉身不往元婴里伸）", () => {
    const bad = ["src/document-model/asset-workpiece", "src/document-model/undo", "src/catsup-file"].flatMap((d) => [...files(d)].flatMap((f) => importsOf(f, fs.readFileSync(f, "utf8")).filter(({ to }) => to === MESH || to.startsWith(MESH + "/")).map(({ to }) => `${f} → ${to}`)));
    eq(bad.join("\n"), "", "下面三层不认网格");
  });
  it("src、lib 里除了 lib/mesh 不出现 corner.next、face.corner（注释也算；测试不算）", () => {
    // 上岸表第 99 件（2026-11-29 Claude Fable 5.2）：真相六列是什么归元婴里的几何类型（src/document-model/geometry-type），它也说得出这几列的名字
    const bad = ["src", "lib"].flatMap((d) => [...files(d)].filter((f) => !f.startsWith(MESH + "/") && !f.startsWith(GT + "/")).flatMap((f) => meshNames(f, fs.readFileSync(f, "utf8"))));
    eq(bad.join("\n"), "", "要这几列的名字问几何类型的登记（MESH_GEOMETRY_TYPE.truthColumns）");
    eq(meshNames("x.ts", ["a(\"corner.next\")", "// face.corner 是第一个角", "corner.point; face.corner_end; mycorner.nextx"].join("\n")).join("；"), ["x.ts:1: 出现了「corner.next」", "x.ts:2: 出现了「face.corner」"].join("；"), "对照：代码、注释点得出来；corner.point、带尾巴的放得过");
  });
  it("lib、src、scripts、tools 里没有 corner_end", () => {
    const bad = ["lib", "src", "scripts", "tools"].flatMap((d) => [...files(d)].filter((f) => fs.readFileSync(f, "utf8").includes("corner_end")));
    eq(bad.join("\n"), "", "face.corner_end 退役了");
  });
});

// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十六刀「几何引擎收窄·上」第 3 条：几何算法 src/freeform/ops/ 只对着接口写）。
const OPS = "src/freeform/ops";
/** ops/ 下一个文件里不合规矩的 import：只许接口的类型（kernel/edit-mesh.ts，import type）、src/utilities/exact-math、src/utilities/nurbs、同一个目录。
 *  edited 2026-12-03 by Claude Opus 5.5：加 NURBS 小库（放样用；user 12-03「nurbs可以做成小库，到时候硬表面也可以用」）。它和数学小库一样只认普通数组里的坐标，
 *  不认识网格、表、行号，这一条要守的「算法只经接口读写几何」不受影响。 */
function opsBad(f: string, src: string): string[] {
  return importsOf(f, src).flatMap(({ to, typeOnly }) => {
    if (to.startsWith(OPS + "/")) return [];
    if (to === "src/freeform/kernel/edit-mesh.ts" && typeOnly) return [];
    if (to === "src/utilities/exact-math" || to.startsWith("src/utilities/exact-math/")) return [];
    if (to === "src/utilities/nurbs" || to.startsWith("src/utilities/nurbs/")) return [];
    return [`${f} → ${to}${to === "src/freeform/kernel/edit-mesh.ts" ? "（接口只许 import type）" : ""}`];
  });
}
describe("大刀第四十六刀：几何算法只认接口", () => {
  it("src/freeform/ops/ 只许 import 接口的类型（kernel/edit-mesh.ts）、src/utilities/exact-math、src/utilities/nurbs、同一个目录", () => {
    const fs_ = [...files(OPS)];
    eq(fs_.length > 0, true, `${OPS} 不在了：这一组一起删`);
    eq(fs_.flatMap((f) => opsBad(f, fs.readFileSync(f, "utf8"))).join("\n"), "", "算法只经接口读写几何");
  });
  it("对照：实现一、文档、老内核、带值的接口都点得出来；接口的类型、数学小库、同目录放得过", () => {
    const f = `${OPS}/x.ts`;
    eq(opsBad(f, `import { openEditMesh } from "../kernel/edit-mesh-on-asset.ts";`).length, 1);
    eq(opsBad(f, `import type { Doc } from "../../document-model/document/index.ts";`).length, 1);
    eq(opsBad(f, `import { meshTablesOf } from "../../../lib/mesh/index.ts";`).length, 1);
    eq(opsBad(f, `import { EditMesh } from "../kernel/edit-mesh.ts";`).length, 1);
    eq(opsBad(f, `const m = await import("../../editor/editor.ts");`).length, 1);
    eq(opsBad(f, `import type { EditMesh } from "../kernel/edit-mesh.ts";\nimport { type MeshView } from "../kernel/edit-mesh.ts";\nimport { add } from "../../utilities/exact-math/index.ts";\nimport { faceBlocker } from "./make-face.ts";`).join("\n"), "");
  });
});

// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十七刀「几何引擎收窄·下」第 ③ 步：自由建模这个模块的边）。
const FF = "src/freeform";
const FF_ENTRY = "src/freeform/index.ts";
const DD = "src/derived-data";
/** planar-brep 的底座（BRep 工单第 31 刀）。 */
const PB_BASE = "src/systems/planar-brep/base.ts";
/** 可以 import 模块的：boot、开发页、命令清单的生成脚本（读注册单里的命令）。测试的夹具（test/）不在扫的范围里。 */
const FF_IMPORTERS: ReadonlySet<string> = new Set(["src/app/boot.ts", "scripts/engine-view/main.ts", "scripts/gen-commands.mts", "scripts/gen-command-shelf.mts", "scripts/names-out-the-door.mts"]);   // 上架清单的脚本（UX 表第 5 件）同命令清单脚本；出过门的名字的登记脚本（文件协议收尾工单第 3 刀）照总接线装登记单，读的是登记单交的定义
/** 一个 src/freeform 之外的文件里不合模块边界的地方。 */
function ffBad(f: string, src: string): string[] {
  const out: string[] = [];
  for (const { to } of importsOf(f, src)) {
    if (!to.startsWith(FF + "/")) continue;
    if (to !== FF_ENTRY) out.push(`${f} → ${to}：模块之外只许 import ${FF_ENTRY}`);
    else if (!FF_IMPORTERS.has(f)) out.push(`${f} → ${to}：只有 boot / 开发页 / 命令清单脚本可以 import 模块（显示、吸附读派生数据，不认识编辑引擎）`);
  }
  if (f.startsWith("src/")) {   // 第 ④ 步后一半（手柄定「甲」、挪 / 转 / 缩搬进模块）之后没有例外了
    // 上岸表第 63 件（2026-11-28 Claude Fable 5.2）：派生数据的做法（src/derived-data/）读真相要问网格小库，放过；按点边面角直接读表照旧不许（经网格小库的 meshTablesOf 读）
    if (!f.startsWith(DD + "/")) for (const { to } of importsOf(f, src)) if (to === "lib/mesh" || to.startsWith("lib/mesh/")) out.push(`${f} → ${to}：认识网格的读法归模块（${FF}）和派生数据的做法（${DD}）`);
    // BRep 工单第 31 刀（2026-12-25 Claude Code）：planar-brep 有自己的底座，那一个文件读写的是 planar-brep 自己的表，不是网格；同一个文件夹里别的文件照旧不许直接读表（把手那一头另有 test/planar-brep-base-guard.test.ts）
    if (!f.startsWith("src/document-model/geometry-type/") && f !== PB_BASE) for (const m of src.matchAll(/\.table\(\s*[^,()]+,\s*["'](point|edge|face|corner)["']/g)) out.push(`${f}：按 ${m[1]} 读表（认识网格的读法归模块）`);
  }
  return out;
}
describe("大刀第四十七刀：自由建模这个模块的边", () => {
  it("src/freeform 之外只有 boot / 开发页 / 命令清单脚本 import 它、只 import index.ts；src 里别处不引 lib/mesh、不按点边面角读表（例外只有 planar-brep 的底座，读它自己的表）", () => {
    const all = ["src", "scripts", "tools", "lib"].flatMap((d) => [...files(d)]).filter((f) => !f.startsWith(FF + "/") && !f.startsWith("lib/mesh/"));
    eq(all.flatMap((f) => ffBad(f, fs.readFileSync(f, "utf8"))).join("\n"), "", "模块的边");
  });
  it("对照：深一层的 import、不在名单上的人 import 入口、src 里引 lib/mesh、按点边面角读表都点得出来；入口、名单上的人放得过（底座的手柄不再放过）", () => {
    eq(ffBad("src/view/x.ts", `import { FREEFORM_REGISTRATION } from "../freeform/commands.ts";`).length, 1);
    eq(ffBad("src/systems/snap/x.ts", `import { FREEFORM } from "../../freeform/index.ts";`).length, 1);
    eq(ffBad("src/user-space/tools/base.ts", `import type { MeshView } from "../../freeform/kernel/edit-mesh.ts";`).length, 1);
    eq(ffBad("src/systems/pick/x.ts", `import { meshTablesOf } from "../../../lib/mesh/index.ts";`).length, 1);
    eq(ffBad("src/workpiece-view/x.ts", `const P = r.table(g, "point")!.column("position");`).length, 1);
    eq(ffBad("src/systems/planar-brep/merge-points.ts", `const e = tables.table(asset, "edge");`).length, 1);
    eq(ffBad(PB_BASE, `const e = tables.table(asset, "edge");`).length, 0);
    eq(ffBad(PB_BASE, `import { meshTablesOf } from "../../../lib/mesh/index.ts";`).length, 1);
    eq(ffBad("src/app/boot.ts", `import { FREEFORM } from "../freeform/index.ts";`).length, 0);
    eq(ffBad("src/user-space/tools/handles.ts", `const P = r.table(g, "point");`).length, 1);   // 第 ④ 步后一半之后底座的手柄也不许读网格（以前是例外）
    eq(ffBad("src/derived-data/tri-mesh/x.ts", `import { meshTablesOf } from "../../../lib/mesh/index.ts";`).length, 0);   // 第 63 件：派生数据的做法可以问网格小库
    eq(ffBad("src/derived-data/tri-mesh/x.ts", `const P = r.table(g, "point");`).length, 1);
    eq(ffBad("src/derived-data/tri-mesh/x.ts", `import { meshViewOrWhy } from "../../freeform/kernel/edit-mesh-on-asset.ts";`).length, 1);
  });
});

// 上岸表第 63 件（2026-11-28 Claude Fable 5.2；user：「三角形的缓存是地基里的派生数据，怎么算它不该由编辑引擎说，也不该靠编辑引擎的底座才读得了表」）。
// 派生数据（src/derived-data/）是地基那一层：只读元婴的真相和脚下的小库。不 import 编辑引擎（src/freeform）、读的系统（显示、吸附、拾取、选区）、画风、最上面那一层。
// 上岸表第 80 件（2026-11-29 Claude Opus 5.5；user 11-29「同意」）改写成：上游只能是元婴、别的派生数据、和外面递进来带戳的输入（相机）；仍然不认识上面任何一家系统。
//   相机的形状由派生数据自己定（src/derived-data/screen-index 的 ScreenCamera），不 import 最上面那一层的指针帧（src/view）。
//   「显示、吸附、拾取、选区、画风不 import src/freeform」由上面那一组管（模块之外只有 boot / 开发页 / 命令清单脚本可以 import 它）。
/** src/derived-data 下一个文件可以 import 的：同一个目录树、这几个小库。别的 = 不合规矩。 */
// 上岸表第 79 件（2026-11-29 Claude Fable 5.2）：加 src/document-model/expansion——摆放表、吸附的世界的上游是元婴里的实例表（user 11-29）。
// 上岸表第 93 件（2026-11-29 Claude Fable 5.2）：加 src/document-model/dependency（什么算引用）——部件图、依赖图搬进来了（次数表 PairCounts 跟着搬到 src/derived-data/pair-counts.ts）。
//   反过来 src/document-model/ 现在也 import src/derived-data/（标准登记单建部件图、依赖图；user 11-29 知道这是互相 import）。
const DD_MAY = ["src/backward-compatibility",   /* 文件协议的三个数（纯模块）：派生数据给自己定意思的 property 写定义的号（上岸表第 171 件） */ "src/document-model/asset-workpiece", "src/document-model/geometry-type", "src/document-model/expansion", "src/document-model/dependency", "src/document-model/undo", "lib/mesh", "src/utilities/attribute-tables",   /* 只读的图元表的形状（修改器工单第 1 刀） */ "src/utilities/texel-range",   /* 三角形占着哪些 texel（texel 的映射第 1 刀）：交给显示的三角形问它 */ "src/utilities/place-on-canvas",   /* 「没有位置」的唯一一处读法（绘制工单第 8 刀）：每一格归谁、交给显示的三角形和线都问它 */ "src/utilities/geometry", "src/utilities/units", "src/utilities/exact-math"];
function ddBad(f: string, src: string): string[] {
  return importsOf(f, src).flatMap(({ to }) => (to.startsWith(DD + "/") || DD_MAY.some((m) => to === m || to.startsWith(m + "/")) ? [] : [`${f} → ${to}`]));
}
describe("上岸表第 63 件：派生数据只读真相和脚下的小库", () => {
  it("修改器工单第 1 刀：src/derived-data/ 里不写死几何类型的名字的分派——除了做法文件（from-<来源>.ts），没有文件 import 做法文件、没有 mesh / brep 这样的字面量、没有 MESH_ 开头的名字", () => {
    const bad: string[] = [];
    for (const f of files(DD)) {
      if (/\/from-[a-z-]+\.ts$/.test(f)) continue;
      const code = fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s\/\/ .*$/gm, "");
      for (const { to } of importsOf(f, fs.readFileSync(f, "utf8"))) if (/\/from-[a-z-]+\.ts$/.test(to)) bad.push(`${f} → ${to}`);
      if (/["'`](mesh|brep)["'`]/.test(code)) bad.push(`${f}: 写着几何类型的名字`);
      if (/\bMESH_[A-Z_]+\b/.test(code)) bad.push(`${f}: 用了 MESH_ 开头的名字`);
    }
    eq(bad.join("\n"), "", "哪种几何类型用哪份读法由总接线在建文档时递（src/derived-data/of-document.ts 的 configureGeometryReading；产品的表 = src/app/geometry-readings.ts）");
    eq(/from-mesh/.test(fs.readFileSync("src/app/geometry-readings.ts", "utf8")), true, "产品的那张表在总接线这一侧");
  });
  it("src/derived-data/ 只 import 自己、元婴读的面、撤销库的类型、网格 / 几何 / 单位 / 数学小库", () => {
    const fs_ = [...files(DD)];
    eq(fs_.length > 0, true, `${DD} 不在了：这一组一起删`);
    eq(fs_.flatMap((f) => ddBad(f, fs.readFileSync(f, "utf8"))).join("\n"), "", "派生数据不认识编辑引擎，也不认识读它的人");
    eq(fs.existsSync("src/derived-data/tri-mesh/from-mesh.ts"), true, "多边形网格怎么切的做法住在三角形缓存旁边");
    eq(/from-mesh/.test(fs.readFileSync("src/derived-data/tri-mesh/index.ts", "utf8").replace(/^\s*\/\/.*$/gm, "")), false, "缓存本身不认识任何一种几何：不 import 做法");
    // 上岸表第 64 件（2026-11-28 Claude Fable 5.2）：吸附对象也是地基里的派生数据——定义、留着的那一份、从多边形网格怎么算，都在它自己的目录；编辑引擎和吸附里不再有
    eq(fs.existsSync("src/derived-data/snap-target/from-mesh.ts"), true, "多边形网格怎么变成吸附对象的做法住在样子旁边");
    eq(/from-mesh/.test(fs.readFileSync("src/derived-data/snap-target/index.ts", "utf8").replace(/^\s*\/\/.*$/gm, "")), false, "样子本身不认识任何一种几何：不 import 做法");
    eq(fs.existsSync("src/freeform/snap-shape.ts"), false, "做法不住在编辑引擎里");
    eq(fs.existsSync("src/systems/snap/shape.ts"), false, "样子的定义不住在吸附里（拾取也读它）");
    // 上岸表第 79 件（2026-11-29 Claude Fable 5.2）：「哪几行画、能不能选」只在摆放表里判；吸附的世界是它的下游，住在派生数据里（拾取不再为它伸手进吸附）
    eq(fs.existsSync("src/workpiece-view/drawn.ts"), false, "画不画的规矩不住在显示里（只写在 src/derived-data/placements）");
    eq(fs.existsSync("src/systems/snap/world.ts"), false, "吸附的世界不住在吸附里（src/derived-data/snap-world）");
    // 上岸表第 80 件（2026-11-29 Claude Opus 5.5）：屏幕索引也是派生数据（吸附的世界的下游 + 相机参数），拾取不再为它伸手进吸附
    eq(fs.existsSync("src/derived-data/screen-index/index.ts"), true, "屏幕索引住在派生数据里");
    eq(fs.existsSync("src/systems/snap/screen-index.ts"), false, "屏幕索引不住在吸附里");
    eq(/cameraStamp|lastIndex|lastCam/.test(fs.readFileSync("src/systems/snap/cache.ts", "utf8").replace(/^\s*\/\/.*$/gm, "")), false, "吸附缓存不再手写屏幕索引的比法（相机放进派生数据的参数）");
    // 上岸表第 81 件（2026-11-29 Claude Fable 5.2）：免检名单（点 / 线段自己的面）进了吸附对象，拾取不再从吸附借东西；两家各读吸附对象，手写的现算不回来
    for (const f of files("src/systems/pick")) eq(/systems\/snap\/|\.\.\/snap\//.test(fs.readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")), false, `${f}：拾取不 import 吸附`);
    eq(/adjacencyOf|facesOfPoint/.test(fs.readFileSync("src/systems/snap/align/occlusion.ts", "utf8").replace(/^\s*\/\/.*$/gm, "")), false, "点自己的面不在吸附里现算（读吸附对象）");
    for (const f of [...files("src/systems/snap"), ...files("src/systems/pick")]) eq(/workpiece-view\//.test(fs.readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")), false, `${f}：吸附、拾取不向显示借东西`);
    // 上岸表第 101 件（2026-11-29 Claude Opus 5.5）：吸附只读元婴和派生数据——不 import 显示、手感和键位、相机、最上面那一层（手感由调用方递 SnapFeel 进来；指针这一帧的形状在 src/systems/pointer-frame）
    for (const f of files("src/systems/snap")) for (const m of fs.readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/from\s+"([^"]+)"/g)) eq(/(^|\/)(workpiece-view|controller|view|interface|app|freeform|look)\//.test(m[1].replace(/^(\.\.\/)+/, "")), false, `${f}：吸附不 import 用户态和别的系统（${m[1]}）`);
  });
  it("对照：编辑引擎、显示、吸附、文档点得出来；小库、同目录放得过", () => {
    const f = `${DD}/tri-mesh/x.ts`;
    eq(ddBad(f, `import { meshViewOrWhy } from "../../freeform/kernel/edit-mesh-on-asset.ts";`).length, 1);
    eq(ddBad(f, `import type { SnapWorld } from "../../systems/snap/world.ts";`).length, 1);
    eq(ddBad(f, `import type { PickHit } from "../../systems/pick/index.ts";`).length, 1);
    eq(ddBad(f, `import { x } from "../../workpiece-view/index.ts";`).length, 1);
    eq(ddBad(f, `import type { PointerFrame } from "../../view/pointer-frame.ts";`).length, 1, "相机的形状派生数据自己定，不 import 最上面那一层的");
    eq(ddBad(f, `import type { Document } from "../../document-model/document/index.ts";`).length, 1);
    eq(ddBad(f, `import { readMesh } from "../../../lib/mesh/index.ts";\nimport { ringTriangles } from "../../utilities/geometry/index.ts";\nimport type { DerivedTriMesh } from "./index.ts";`).join("\n"), "");
  });
});

// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十二刀第 2 步第三样：实例化物体的 id 只在内存里——硬规矩 1）。
/** 一个文件里出现 InstanceId 的行（注释也算）。 */
function instanceIdHits(f: string, src: string): string[] {
  const out: string[] = [];
  src.split("\n").forEach((l, i) => { if (/\bInstanceId\b/.test(l)) out.push(`${f}:${i + 1}: 出现了 InstanceId`); });
  return out;
}
describe("第五十二刀：实例化物体的 id 只在内存里（施工单第五十二、五十三刀硬规矩 1）", () => {
  it("InstanceId 不进文件库、撤销历史、选区、任何登记命令的文件（命令参数的类型都在那里）", () => {
    const dirs = ["src/catsup-file", "src/document-model/undo", "lib/editor-scene", "src/systems/select"];
    for (const d of dirs) eq(fs.existsSync(d), true, `${d} 不在了：这一组跟着改`);
    const fixed = dirs.flatMap((d) => [...files(d)]);
    const cmd = ["lib", "src"].flatMap((d) => [...files(d)]).filter((f) => !fixed.includes(f) && /\bCommandRegistry\b/.test(fs.readFileSync(f, "utf8")));
    eq(cmd.length > 0, true, "一个登记命令的文件都没找到：找法过期了");
    const bad = [...fixed, ...cmd].flatMap((f) => instanceIdHits(f, fs.readFileSync(f, "utf8")));
    eq(bad.join("\n"), "", "这些地方带路（从根下来的部件 GUID），不带 instance id；拾取拿到 id 当场换成路");
    eq(instanceIdHits("x.ts", ["const a: InstanceId = 1;", "// InstanceIds 不算", "myInstanceId"].join("\n")).join("；"), "x.ts:1: 出现了 InstanceId", "对照：整词才算");
  });
});

// 上岸表第 96 件（2026-11-29 Claude Fable 5.2；user 11-28：「编辑和显示尽量不相互依赖，只读元婴和derived data」「显示用的几何不应该归自由建模引擎管」）。
// 编辑引擎和读的系统之间断开：src/freeform 里除了工具（src/freeform/tools/）和入口（index.ts：它把工具交出去），
//   不 import 读的系统（显示入口、吸附、拾取、选区）、渲染引擎、画风、相机和最上面那一层、派生数据目录。
//   反过来「派生数据目录不 import 任何一家系统」由上面第 63 件那一组管（ddBad）。
const FF_NOT = ["src/systems", "src/workpiece-view", "src/minccino", "src/look", "src/view", "src/user-space", "src/derived-data", "src/app", "src/controller"];
function ffInnerBad(f: string, src: string): string[] {
  if (f.startsWith("src/freeform/tools/") || f === FF_ENTRY) return [];
  // 例外一处（部件引擎工单第 2 刀，2026-12-05）：src/systems/api 不是读的系统。命令对外怎么叫（参数的 schema、API 里的登记）住那里，自由建模的命令登记要用它。
  return importsOf(f, src).flatMap(({ to }) => (!to.startsWith("src/systems/api/") && FF_NOT.some((m) => to === m || to.startsWith(m + "/")) ? [`${f} → ${to}`] : []));
}
describe("上岸表第 96 件：编辑引擎和读的系统断开；交给显示的三角形和线是派生数据", () => {
  it("src/freeform 里除了工具和入口，不 import 读的系统、渲染引擎、画风、相机、最上面那一层、派生数据目录", () => {
    const fs_ = [...files(FF)];
    eq(fs_.length > 0, true, `${FF} 不在了：这一组一起删`);
    eq(fs_.flatMap((f) => ffInnerBad(f, fs.readFileSync(f, "utf8"))).join("\n"), "", "编辑引擎只读元婴和脚下的小库");
    const entry = fs.readFileSync(FF_ENTRY, "utf8").replace(/^\s*\/\/.*$/gm, "");
    eq(/derived-data|derived\s*\(/.test(entry), false, "自由建模的注册单不建派生数据（它们不经注册单：src/derived-data/of-document.ts）");
  });
  it("交给显示的三角形和线住在派生数据里：样子不认识任何一种几何、不 import 画的引擎；编辑引擎和显示入口里不再有它的做法", () => {
    eq(fs.existsSync("src/derived-data/display-geometry/from-mesh.ts"), true, "多边形网格怎么变成它的做法住在样子旁边");
    eq(/from-mesh/.test(fs.readFileSync("src/derived-data/display-geometry/index.ts", "utf8").replace(/^\s*\/\/.*$/gm, "")), false, "样子本身不 import 做法");
    eq(fs.existsSync("src/freeform/display-geometry.ts"), false); eq(fs.existsSync("src/freeform/display.ts"), false);
    const view = fs.readFileSync("src/workpiece-view/scene-source.ts", "utf8").replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    eq(/subscribeChanges\s*\(\s*\{|AssetTouched|ShapeDisplay/.test(view), false, "显示入口不在元婴上开账、不替显示的几何记「哪几份要重拿」：它订阅派生数据");
    // BRep 第 25 刀（2026-12-21 Claude Code）：算法搬进两种几何共用的 boundary.ts，from-*.ts 只剩出口；两边都查，算法那一份要真的是算法（不是空壳）
    const read = (f: string): string => fs.readFileSync(`src/derived-data/display-geometry/${f}`, "utf8").replace(/^\s*\/\/.*$/gm, "");
    eq(/geo\.column\("corner", "edge"\)/.test(read("corner-normals.ts")) && /cornerNormalsOf\(/.test(read("boundary.ts")), true, "算法在 boundary.ts，角的法向在 corner-normals.ts（角起头的边在那里读真相那一列；模型进出工单第 2 刀搬出去的）；搬走了就改这一条");
    for (const f of ["boundary.ts", "corner-normals.ts", "from-mesh.ts", "from-planar-brep.ts"]) eq(/freeform|MeshView|referrers/.test(read(f)), false, `${f}：做法不开编辑引擎的底座、不问元婴的反查（角起头的边直接读真相那一列）`);
  });
  it("对照：编辑引擎里面 import 派生数据、吸附、引擎的接口都点得出来；工具和入口放得过", () => {
    eq(ffInnerBad("src/freeform/kernel/x.ts", `import type { DerivedTriMesh } from "../../derived-data/tri-mesh/index.ts";`).length, 1);
    eq(ffInnerBad("src/freeform/x.ts", `import type { PoolGeometry } from "../minccino/contract/scene-source.ts";`).length, 1);
    eq(ffInnerBad("src/freeform/ops/x.ts", `import { openSnapCache } from "../../systems/snap/cache.ts";`).length, 1);
    eq(ffInnerBad("src/freeform/tools/x.ts", `import type { Tool } from "../../user-space/tools/tool.ts";`).length, 0);
    eq(ffInnerBad("src/freeform/kernel/x.ts", `import { hypot } from "../../utilities/exact-math/index.ts";`).length, 0);
  });
});

// 上岸表第 104 件 ④（2026-11-29 Claude Opus 5.5）：「各家系统只读元婴和派生数据」这一节的守卫合起来看一遍，一张表查全。
//   各家 = 自由建模的命令、操作、底座（src/freeform 里除了工具和入口）、显示（src/workpiece-view）、吸附、拾取：互相不 import。
//   数据基座 = 元婴（src/document-model）、派生数据（src/derived-data）：不 import 其中任何一家。
//   合起来看时补的三格（之前没有守卫管）：元婴整个目录不 import 各家；吸附不 import 拾取；拾取不 import 自由建模。别的格子上面各组已经管着，这里再查一遍不另起规矩。
const SYSTEMS: Readonly<Record<string, string>> = { freeform: FF, display: VIEW, snap: "src/systems/snap", pick: "src/systems/pick", "resource-management": "src/systems/resource-management", parts: "src/systems/parts", "selection-broadcasting": "src/systems/selection-broadcasting", "to-stored": "src/systems/to-stored" /* 「回到存着的」（修改器工单第 4 刀）：什么都不 import */, modifiers: "src/systems/modifiers" /* 修改器系统（修改器工单第 2 刀，2026-12-07 Claude Fable 5.2）：派生数据不 import 它（它把「清单从哪来」交给总接线递） */, assets: "src/systems/assets", uv: "src/systems/uv" /* UV 系统（绘制工单第 5 刀，2026-12-09 Claude Fable 5.2）：只 import APIRegistry 的类型，别家一个不 import */, paint: "src/systems/paint" /* 绘制系统（第 4 刀起）：和 UV 系统互相不 import（第 8 刀它照名字叫 uv.layout） */, "auto-uv": "src/systems/auto-uv" /* auto uv（绘制工单第 26 刀，2026-12-13）：夹在绘制系统和 UV 系统中间，上下都只照名字叫，互相不 import */ };   // 部件引擎（工单第 3 刀，2026-12-05 Claude Opus 5.5）；它叫 src/systems/api，那一家不在这张表里。第 5 刀 selection-broadcasting 盖在它上面时这张表跟着改   // 上岸表第 111 件：财政部是系统层的一家
const FOUNDATION: Readonly<Record<string, string>> = { "document-model": "src/document-model", "derived-data": DD };
const inDir = (to: string, d: string): boolean => to === d || to.startsWith(d + "/");
/** 一个文件往别的那几家 import 的（自由建模的工具和入口不算：工具是用户态的，入口把工具交出去）。 */
function crossBad(f: string, src: string, own: string | null): string[] {
  if (f.startsWith("src/freeform/tools/") || f === FF_ENTRY) return [];
  return importsOf(f, src).flatMap(({ to }) => Object.entries(SYSTEMS).flatMap(([k, d]) => (k !== own && inDir(to, d) ? [`${f} → ${to}`] : [])));
}
describe("上岸表第 104 件：各家系统互相不 import，数据基座不 import 任何一家", () => {
  it("自由建模（工具和入口不算）、显示、吸附、拾取互相不 import；元婴、派生数据不 import 其中任何一家", () => {
    const rows = [...Object.entries(SYSTEMS), ...Object.entries(FOUNDATION)];
    for (const [, d] of rows) eq([...files(d)].length > 0, true, `${d} 不在了：这一组跟着改`);
    const bad = rows.flatMap(([k, d]) => [...files(d)].flatMap((f) => crossBad(f, fs.readFileSync(f, "utf8"), k in SYSTEMS ? k : null)));
    eq(bad.join("\n"), "", "各家只读元婴和派生数据");
  });
  it("对照：吸附 import 拾取、拾取 import 自由建模、元婴 import 显示都点得出来；同一家、自由建模的工具放得过", () => {
    eq(crossBad("src/systems/snap/x.ts", `import type { PickHit } from "../pick/index.ts";`, "snap").length, 1);
    eq(crossBad("src/systems/pick/x.ts", `import { FREEFORM } from "../../freeform/index.ts";`, "pick").length, 1);
    eq(crossBad("src/document-model/document/x.ts", `import { AssetSceneSource } from "../../workpiece-view/scene-source.ts";`, null).length, 1);
    eq(crossBad("src/systems/snap/x.ts", `import { a } from "./cache.ts";`, "snap").length, 0);
    eq(crossBad("src/freeform/tools/x.ts", `import { openSnapCache } from "../../systems/snap/cache.ts";`, "freeform").length, 0);
  });
});

// 上岸表第 111 件（2026-11-30 Claude Fable 5.2）：派生数据只保新鲜；释放归财政部（src/systems/resource-management），不走订阅。
//   user 11-29：「派生数据负责的是新鲜度的正确性，订阅制度是为了这个。别的机制不要走订阅制度」。
describe("上岸表第 111 件：派生数据不为了释放去订阅；释放由财政部叫「照问法放」", () => {
  const code = (f: string): string => fs.readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  it("第 106 件的做法不在了：孤儿几何的文件、UnkeyedDerivedData 交细账的口、部件图报翻转", () => {
    eq(fs.existsSync("src/derived-data/orphans.ts"), false, "src/derived-data/orphans.ts 拿掉了");
    eq(/\bdetails\b|\btell\s*\(/.test(code("src/derived-data/unkeyed.ts")), false, "UnkeyedDerivedData 不交细账");
    for (const f of files(DD)) eq(/releaseOrphans|PlacementTurn/.test(code(f)), false, `${f}：不听部件图的翻转`);
  });
  it("「照问法放」只有基类定义、of-document 转问法；派生数据自己不叫", () => {
    const callers = [...files(DD)].filter((f) => /releaseUnless/.test(code(f))).sort();
    eq(callers.join(","), "src/derived-data/base.ts,src/derived-data/of-document.ts");
    eq(/releaseGeometryDerivedData/.test(code("src/systems/resource-management/index.ts")), true, "叫的人是财政部");
  });
});

// 上岸表第 168 件（2026-12-09 Claude Fable 5.2）：文档的生命周期是系统层的一家，在无头骑士那条线下面。
describe("上岸表第 168 件：文档的生命周期这一家（src/systems/document-lifecycle）不认识 app 壳和用户态、不碰浏览器的全局", () => {
  const DIR = "src/systems/document-lifecycle";
  const OK = ["src/systems/document-lifecycle/", "src/systems/api/", "src/document-model/", "src/catsup-file/", "src/backward-compatibility/"];
  it("往外只 import 自己、API 的登记、元婴、文件库、文件协议", () => {
    const bad = [...files(DIR)].flatMap((f) => targets(f).filter((t) => !OK.some((p) => t.startsWith(p))).map((t) => `${f} → ${t}`));
    eq(bad.join("\n"), "");
    eq([...files(DIR)].length >= 8, true, "对照：这一家的文件数得到");
  });
  it("不碰浏览器的全局（window、DOM 的 document、navigator、localStorage、indexedDB、location）", () => {
    const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    const re = /\b(?:window|navigator|localStorage|sessionStorage|indexedDB|location)\s*\.|\bdocument\s*\.\s*(?:body|head|createElement|querySelector|addEventListener|getElementById)\b/;
    const bad = [...files(DIR)].filter((f) => re.test(strip(fs.readFileSync(f, "utf8"))));
    eq(bad.join(","), "");
    eq(re.test("window.addEventListener('x')"), true, "对照：点得出来");
  });
  it("别的系统、元婴、派生数据、文件库不 import 它（它在文档外面）；import 它的只有 app 壳和测试", () => {
    const users = ["src/systems", "src/document-model", "src/derived-data", "src/catsup-file", "src/user-space", "src/freeform", "src/workpiece-view"]
      .flatMap((d) => [...files(d)]).filter((f) => !f.startsWith(DIR + "/") && targets(f).some((t) => t.startsWith(DIR + "/")));
    eq(users.join(","), "");
  });
});
