# 翻译层的户口（登记册）

> created 2026-11-21 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1 提交 0916a3d8
> user 11-21 晚：「翻译层有户口 这个制度现在就设立，包括ora的翻译层的问题，这个可以当作一个监测指标」（总账 1.377）
> 这一页是给人看的。机器看的那一份是守卫测试里写死的名单（`test/workpiece-view-imports-guard.test.ts`，第七刀之三把它扩到整条新的线）。两边对不上，以守卫为准、这一页跟着改。

## 规矩

1. **什么算翻译层**：同时知道两个世界的代码。「新的线」是一个世界；老程序、画画内核的拷贝、老的文件格式库、引擎，各是一个世界。
2. **新的线是这七个文件夹**：`lib/workpiece`、`lib/undo-tables`、`lib/commands`、`lib/expansion`、`lib/exact-math`、`lib/binary-layout`、`src/workpiece-view`。
3. **每一处都要有户口**：住哪、两头各是谁、多少行、去向。没有户口的跨世界 import，守卫红。
4. **新增一处不许自己加**：施工的会话停下来报，统筹转给 user。
5. **监测指标**：下面那张表的条数和行数。每一刀的报告里带一句「户口有没有变」。

## 现在在册的（11-21 晚）

| # | 是什么 | 住哪 | 两头 | 多大 | 去向 |
|---|---|---|---|---|---|
| 1 | 嵌着的画 | `lib/workpiece/embedded.ts`，加工件主文件里点名它的 25 处 | 工件 ↔ 画画内核的拷贝（它的工件、封步、撤销栈，三个文件） | 232 行，加散在主文件里的 | user 11-21：技术债，能画之后再做设计 |
| 2 | 撤销库踩着画画内核 | `lib/undo-tables/doc.ts`、`timeline.ts`，4 条 import | 撤销库 ↔ 画画内核的令牌、封步、撤销栈 | 不是翻译，是直接踩着；跨了世界所以登记 | 和画画软件抽成公共的库（任务单上不排期的那件） |
| 3 | 喂引擎的那一头 | `src/workpiece-view/scene-source.ts`、`display-geometry.ts`、`mirror.ts`，3 条 import | 工件 ↔ 引擎的接口（`src/minccino/contract/scene-source.ts`，42 行） | 530 行 | 正经的接缝，留着 |
| 4 | 老的切三角 | `display-geometry.ts` 的 1 条 import | 显示几何 → `src/format/triangulate.ts`（48 行，纯数学） | 1 条 | 两个建模内核那两集搬进库里 |
| 5 | 转换工具 | `tools/convert-legacy/`，7 个文件 import 新的线 | 老的文件格式 ↔ 新格式 | 2,236 行 | 过河的桥，上岸时定去留 |

不在新的线里、记一笔的：老程序里 `src/paint/`（4,521 行）是老程序和画画内核之间的那一层；测试里拿老版本当标准答案的那些。

## 变动记录

- 2026-11-21：建册，五处。
