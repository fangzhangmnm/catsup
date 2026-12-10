# 画风工单

> created 2026-12-09 by Claude Opus 5.5 · as-of 三维仓 v0.21.x（2026-12-09）
> 设计 = `ai-docs/20261209-look-axes-design.md`；讨论 = `ai-docs/talks/20261209-look-design.md`。
> **不抢占主线**（user 12-09：「画风不值得专门一个抢占的小纪元对吧？」，AI 答「对」）：别的会话忙主线时开 worktree 填空做。单位和吸附在三维回到 SketchUp 那个水平之前不管（user 12-09：「单位和吸附在sketchup之前不用管，只要画风就可以了」），不在这一页。

## 刀

| 刀 | 做什么 | 碰哪些地方 | 前置 | 时机 | 状态 |
|---|---|---|---|---|---|
| 1 | 视图、AppState 里的子模块各有自己的 major、minor、patch 拍子，照配置组的做法（号记在模块的表里、模块只保管）。~~视图的样子变了 = 视图自己的号升 major；老文件的视图拒读、原样带着、照默认、说一句~~（施工时改成升 minor，见下面「第 1 刀做出来的样子」），没有转换 | `src/user-space/workbench/files.ts`、`keys.ts` | 无 | 随时 | 做了（2026-12-10，Claude Fable 5.2） |
| 2 | 画风的八条轴（设计第二节）；渲染引擎只收轴的值（`setLook`），不认识画风的名字；七种画风改写成用户态 `src/look/` 里入口树的叶子；Tron 的面和线拆开；视图加 `look`（按编辑器场景）、`look_presets`（整份文件） | `src/minccino/`（`preset/`、`render3.ts`、`contract/render-provider.ts`）、`src/look/` | 1 | **不和绘制工单第 12 刀同时做**（两刀都改渲染引擎的接口）：第 12 刀开工前合回，或者等它合了再做 | 没做 |
| 3 | 看法面板：右上角「视图设置」钮打开；渲染页 = 画风（入口文字列表 + 展开的八条轴）、选中色（按设备记）；X 光钮接回「被挡住的边再画一遍」；单位页的单位制、栅格面、尺度参考摆出来、灰着（「还没接」）；吸附长度不放（已在工具那一条的吸附组里）；降档时状态栏说一句的口 | `src/user-space/ui-adapter/view-column.ts`、交互内核、`src/app/boot.ts` | 1、2 | 随时 | 没做 |

## 第 1 刀做出来的样子（2026-12-10，Claude Fable 5.2）

- **存的样子**：`view.json`、`app-state.json` 的 content = `{ "submodules": { 子模块: { "version": 号, "values": { 键: { scope: 值 } } } } }`，和配置里的配置组同一种做法、同一段读写成员表的代码（`src/user-space/workbench/files.ts` 的 `ValuesMember`、`memberLeases`、`memberTable`）。子模块在程序里的声明 = `src/user-space/workbench/keys.ts` 末尾的两张表（`WorkbenchSubmodule`：名字、号、哪几个键）。工作台的键的表（`KeyStore`）不认识子模块，读写一个键的地方都没动。
- **子模块**（名字进文件；以后要改经改名表）：视图 = `camera`（`editor_camera`）、`active_path`、`hierarchy`（`hierarchy_expanded`、`hierarchy_merged`）、`float_windows`（`float_window`）；AppState = `tool`、`mode`。每个现在都是 1.0.0。
- **一个子模块版本不对** = 只有这个子模块拒读、带着、原样写回、说一句；别的子模块照读照存。
- **视图 1.2.0 → 1.3.0，AppState 1.0.0 → 1.1.0，没有升 major**（工单原来写升 major；审的时候改的）。依据：
  - 照文件协议现在的实现，版本不对拒读的一格带着、占着地方，存的时候这一版的不写进去（`src/backward-compatibility/tree.ts` 的 `saveOne`）。视图升 major = 这之前存的每一份文件里老的 `view.json` 一直占着那一格，新的视图再也写不进去，直到人到「文件里这个程序不认识或者读不了的数据」的面板里清掉。
  - user 2026-12-03 定的三个数：minor =「会丢东西，看不见之类的了」，major =「会导致重大安全事故」；模块几乎不升 major。
  - user 2026-12-07（加层级窗口两个键时）：「这种数据版本错误丢了就丢了，不敏感」。
- **这之前存的文件**：视图、AppState 照默认开（相机、手上的工具、浮窗回到默认）；老的那几个键成了视图、AppState 不认识的字段，带着、原样写回；新的子模块正常写进去，之后照常存、照常读。没有转换，没有读老样子的代码。
- **改名表**里登记了每个老键搬进了哪个子模块（`src/backward-compatibility/name-changes.ts` 的 `view`、`app-state` 两段，「字段搬了地方」那一种行）。改名表现在的实现是目的地的成员不在就不搬，所以这之前存的文件里不会搬。要让老文件的相机跟着搬，得让改名表学会建一个不在的成员（要定给它写什么号），是动 `src/backward-compatibility` 的口子，没做、没提。
- **第 2 刀接着做的**：`look`、`look_presets` 进一个新的子模块 `look`（1.0.0）；视图自己的号不用再升（子模块的表之外没变）。设计页第三节「视图这个模块的号 1.2.0 → 1.3.0（加键）」那一句以这一条为准。
- 常驻测试：`test/document-lifecycle.test.ts`「画风工单第 1 刀」一条（存了再开；一个子模块版本不对；这之前存的文件）。

## 以后的（不在这一期）

颜色轴补全（色板、色深、N64 抖动）、像素的固定屏和切换时的换算、屏幕特效和壳、sculpt 补全（照文档的环境要先有根定义上的天空盒）、全量 GI 和财政部的降档、高级配置、预览页、Tron 的矢量版（第三种显示）。先后由 user 定。
