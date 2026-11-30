# 上岸表第 116 件：文件库和元婴解开，由 app 壳来协调（方案，等 user 批）

> created 2026-11-30 by Claude Fable 5.2 · as-of 本地 main 532190ab（v 号没动）
> 状态：**没拍**。下面的做法是 Claude Fable 5.2 提的，user 还没回。

## user 的话

- 2026-11-29（看重排的大局图时）：「文件库在代码里和元婴有关系 这个需要修，应该由壳来协调」
- 2026-11-30（开这一件）：「catsup 116 文件库和元婴解开，由壳来协调」

## 现状：五处连着（只算程序，不算测试）

1. 文档的口（`src/document-model/document/index.ts`）建文档时叫文件库造工件：`createDocument` 叫文件库的 `create`，`inspectDocument` 叫文件库的 `inspect`。
2. 文档的口上挂着 `file` 一组（`dirty`、`differences`、`freeze`、`confirm`、`discard`、`close`、`conventions`、`writtenBy`、`pending`），原样转手文件库的 `CatsupFile`。选项里的 `blobs`、进门检查的 `Problem` 也是文件库的类型。
3. 文件库自己 `new AssetWorkpiece`、经 `aw.load` 放东西、订阅 `aw.onChanges`、读戳；写几何时直接读 `AssetReader`；还用容器的 `inheritanceProblem`、工件的 `rowNumberTarget`、`isGuid`、`RawBytes`。
4. 有哪九种 asset 类型的表（`TYPES`）住在文件库，工件的类型名单是文件库给的。
5. 没存的 asset 的清单（派生数据 `UnsavedAssets`）由文件库建、文件库喂。

## 提的做法

- **文件库**：只做「包 ↔ 一批普通数据」。读 = 包进来，交回读好的内容（每样东西的 JSON、表、表的说明、内容字节）和文件本身的毛病；写 = 收一批普通数据和要删的东西，交出要删的路径和要写的字节。不 import `src/document-model` 的任何东西，要的形状自己声明。写出来的字节一个不变，契约号不动。
- **文档的口**：不认识文件库。建文档两个入口：建一份空的；照一批读好的内容建一份。`file` 一组整个拿掉。选项里加类型名单、去掉 `blobs`。
- **app 壳里新开一个协调的模块**（`src/app/`）：把两边接起来。
  - 开文件 = 叫文件库读 → 用读好的内容建一份试的文档 → 问文档的规矩（现成的 `checkRules`）→ 把毛病对回包里的文件夹 → 人选丢掉哪些 → 建正式的文档。
  - 改没改过（存档点的戳、钉一份要写的、写成之后回话）搬到这个模块，经文档公开的读法和 `onChanges` 做。
  - 没存的 asset 的清单照旧是派生数据，改由这个模块建和喂。
  - 内容字节 → blob 的工厂由这个模块拿着。
- **目录**：文件库搬出 `src/document-model`。守卫改成：文件库不 import 元婴，文档的口不 import 文件库。大局图的脚本同一个提交改。
- **测试**：常驻的「存了再开」改成经协调的模块走；文件库的单个文件对字节的测试照旧。

## 等 user 定的四件

1. 改没改过住哪：app 壳里协调的模块（提的）／留在文件库、用文件库自己声明的窄读法。
2. asset 类型名单的主人：元婴的标准登记单（提的；文件库另有一张「每种类型在包里怎么放」的表，壳启动时对一遍，对不上当场抛）／文件库（壳把名字递给文档的口）。
3. 文件库的目录：`src/utilities/catsup-file/`（提的）／顶层单开。
4. 文档的口的三处改动批不批：拿掉 `file` 一组；`inspectDocument` 换成「照读好的内容建」；选项加类型名单、去掉 `blobs`。

## 第二轮（2026-11-30）：照无地骑士的理念判断

user：「考古一下无地骑士的理念，可能就能做一些判断了。看一下weebpaint和moonsinger的itch模式，本地html模式等和有库模式」

查到的出处（Claude Fable 5.2 查的；带引号的是 user 的话，别的是当时的记录）：

- 2026-08-02 六骑士：无地骑士 = store 变插件，胜利条件 = store 缺席仍可画（WeebPaint `ai-docs/20260802-v08-recon-index-six-knights.md`）。
- 2026-08-21 user：「我当时 propose 无地就是除了云之外所有功能都应该有。所有功能只要不需要持久化就不应该依赖持久化，深查。」
- 2026-08-25 结案（WeebPaint `ai-docs/20260825-localfile-knight-grill-verdicts.md`）：一画一家（家 = 图库 / 硬盘上的文件 / 还没有家）；保存 = 回家，回了家才清 dirty；导出永不清 dirty；器官学 = 脑定义 port、器官实现 port、脑永不 import 器官；html build = 全量 build 运行时 gate，不做阉割的 build。
- 2026-08-27 user：「代码随地引用 take-as-granted 全局 store，无地=把依赖整理好」。
- 2026-11-03 家族规则书（家族根 `ai-docs/20261103-three-shapes-rulebook.md`）：三种部署方式（官网 / itch / 备用版）同一份代码；承重层三件 = 脏标记 + 关页挽留 + 「存」= 回家或下载；库必须有家（网盘或本地文件夹），没有家 = 文件模式；部署方式只在一个叶子文件里认一次；孵化期不照规则书，接 store 那一刻一次做全。
- 两个兄弟的代码：WeebPaint `src/doc-home.ts`（家和 dirty 的唯一持权的模块，在 app 层；`saveRoute` 一张表按家派发）；MoonSinger `src/format/`（只管字节和歌之间来回）、`src/app/doc-file.ts`（文件模式）、`src/library-home.ts` + `src/app-store.ts`（库的家，懒建）。两家里「改没改过」都不在管文件格式的那一块。

照这些得出的判断（Claude Fable 5.2 的读法，user 没逐条说）：

1. 改没改过住 app 壳的协调模块。改没改过是「和家里那一份比」，家有三种，元婴和文件库都不该认识家。文件库的「写」做成不带状态的函数：导出也叫它，不碰改没改过。
2. asset 类型名单归元婴。照器官学，元婴是脑，文件库是器官；文件库只留「每种类型在包里怎么放」。
3. 目录：无地骑士没有管到，照源码目录的五类放 `src/utilities/catsup-file/`。
4. 文档的口三处改动成立，另加一处：新建一份空的文档不再要 `conventions`、`writtenBy`（文件的东西，由协调模块拿着）。「照读好的内容建一份」是所有来源共用的进门的口（选文件、库、拖进来、崩溃影子、导入）。
5. 第 116 件只做到「两边解开、协调模块管存档点」；家的三种、按部署方式开关、文件模式的界面留给第 118 件（接持久化），照规则书那时一次做全。

状态：判断列给 user；元婴的口的改动等 user 一句话。
