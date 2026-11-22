# 大刀的施工单（第零刀、第一刀）

> created 2026-11-21 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1 提交 61e68ccf（只在本机）
> user 11-21 夜：「开始做，第零刀20min，做完直接进第一刀，30min，然后停」。
> 设计 = `ai-docs/20261121-workpiece-as-data-structures-design.md`（第二稿，为准）；大局的图 = `ai-docs/20261121-big-picture.svg`。
> 这一页只给定义和接口，机制你定。后面几刀等 user 说开再写。

## 总则

1. **卡住就停下来报，不自己选**：这一页里两句话顶着；照定义做不下去；要新增一条跨到别的世界的 import（lib 里 import `src/`、画画内核、node 的包，都算）。
2. **测试只许用公开的面**（库的 `index.ts` 出口）。
3. 统筹的说法是读代码得的，没跑过。和代码对不上，以代码为准，写进报告。
4. 提交：只提交自己的文件，不用 `git add -A`；不推远端；`src/paint/kernel/` 不许改；`journals/` 不碰。
5. 测试的节奏：平时点名跑（`node test/par.mjs --files=…`）；每一刀结束跑一次 `npm test`。
6. **报告写在这一页最后的「施工记录」里**，每刀三样，写短：做了什么（提交号）；跑了什么测试、过没过；和这一页或第二稿不一样的地方。
7. 时间的上限写在各刀里，从你开始那一刀算。

## 第零刀：清路（上限 20 分钟；到 30 分钟还没完，停下来报）

**做完之后是这样：**

1. `tools/convert-legacy/` 和 `lib/file-format/` 两个目录不存在。仓里没有任何一句 import 指着它们。

2. **先冻数据（删之前做，单独一个提交）。**
   - 现在测试里转的那些仓里的老样本（`test/fixtures/format/` 下、四个测试点到的目录），每一份转出来的工件用工件自己的 `encode` 写出来，一份一个 zip，放 `test/fixtures/workpiece-frozen/<原目录>/<原名>.zip`。戳和时刻用 `convertSources()` 那一份确定的。现在转不出来、被测试 catch 掉的那几份，照旧没有。
   - 测试里现在靠转换工具那边的代码算的标准答案（`expandOld` 的物体表）也冻成 JSON，放同一个目录。
   - 目录里放一个 README：是哪个提交的转换工具转的、一句怎么转的。以后要再转，从 git 历史里检出那个提交跑。
   - 冻出来的数据进仓。总共超过 3 MB，停下来报。
   - 检疫桶里的真模型这一刀不转（没有测试在用它们）。

3. **测试。**
   - 测转换工具、测上一代格式库自己的：跟着删（`workpiece-convert.test.ts`、`file-format-*.test.ts` 里测那个库的、`test/file-format/`、`file-format-random.ts`、`file-format-scale.ts`）。
   - 拿转换结果当输入的四个（`expansion`、`workpiece-display`、`workpiece-mirror`、`workpiece-scene-source`）：改成读冻住的 zip 再 `open`。原来比什么现在还比什么。少了哪一条，写进报告。
   - 这四个里原来直接拿 `src/` 的老代码当标准答案的地方不动（那是另一笔账）。要把老样本读成老的文档对象的，直接用 `src/format` 的老读法，不经 `tools/`。
   - `node-zip-codec.ts` 搬到 `test/` 下的工具文件（不叫 `.test.ts`）。字节库的两个测试和读冻数据的都用它。

4. **守卫和户口。**
   - `file-format-guard.test.ts`：管字节库边界的、管 `tools/` 里没有自己的读写的、管 `lib/` 里不出现 component 的，这几条留下，文件改名 `binary-layout-guard.test.ts`。管上一代格式库的几条跟着删。
   - 加一条守卫：这两个目录不存在；仓里没有 import 句里出现 `convert-legacy` 或 `lib/file-format`。
   - 户口（`test/workpiece-view-imports-guard.test.ts` 和 `ai-docs/20261121-translation-registry.md`）里这两块的行删掉。
   - `test/run.mjs`、`test/par.mjs` 这些登记处跟着改。
   - 注释里还指着已删路径的：`lib/binary-layout` 里的改掉；`lib/undo-tables` 里的不用管（第一刀要重写）。

5. `npm test` 全过。有和这一刀无关、之前就红的，列出来。

**做完不停，直接进第一刀**（下面那一节；你做第零刀的时候统筹在写它，做完时它已经在这一页里了。还没有的话发一句消息问）。

## 第一刀：底盘（统筹正在写，见下次提交）

## 施工记录

（小弟写）
