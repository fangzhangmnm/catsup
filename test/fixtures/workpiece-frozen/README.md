# 冻住的工件（老样本转出来的）

> created 2026-11-21 by Claude Opus 5.5（Catsup小弟，大刀第零刀）· as-of foundation-1，冻数据那个提交（下面「怎么再转」里的提交号）

`test/fixtures/format/` 里两个目录（`v1`、`v3.5.0-4.2.0-8.0.0-…`）的老样本，用当时的转换工具（`tools/convert-legacy/`）转成工件冻在这里。转换工具和上一代的格式库（`lib/file-format/`）在大刀第零刀删掉了，测试改成读这里的 zip 再 `open`。

每份样本两个文件，名字照老样本（去掉 `.glb`）：

- `<名>.zip`：转出来的工件。工件自己的 `encode` 写出来的那几份文件，原样放进一个 zip。戳和时刻用的是转换工具 `convertSources()` 那一份确定的（`c1`、`c2`…，`2026-11-20T00:00:00Z`），`written_by` 是 `t`。
- `<名>.json`：
  - `mints`：老读法读那份 `.glb` 时当场铸的 GUID，按顺序排。测试里用 `src/identity/guid.ts` 的 `replayMints` 放回去，再用 `src/format/read.ts` 的 `readCatsup` 读，读出来的老文档和转换工具那份身份一样。
  - `root`：老文档的根定义。
  - `scenes`：转换工具认出来的场景。
  - `objects`：`expandOld` 的物体表，是 `expansion.test.ts` 第 3 条的标准答案。

转不出来的 7 份照旧没有：`compassed`、`cylinder`、`drawFramed`、`grouped`、`guided`、`hidden`、`referenced`，都在 `v3.5.0-…` 那个目录里。

**怎么再转**：检出冻数据那个提交 `655cf179`（`git log -- test/fixtures/workpiece-frozen` 最早的那一个），在仓根跑 `node tools/convert-legacy/freeze-fixtures.ts`。
