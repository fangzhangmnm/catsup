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
