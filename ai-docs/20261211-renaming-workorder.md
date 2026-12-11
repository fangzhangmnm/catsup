# 改名施工工单（用语规范落到代码和文件里）

> created 2026-12-11 by Claude Fable 5.2。as-of 2026-12-11（开工时 main = 99332d39，v0.23.39）。
> 名字以 `ai-docs/golden/用语规范/用语规范.tsv` 的 `user` 一栏和 `param-renames.tsv` 为准；这一页只记施工的先后、user 批了什么、做到哪。

## user 批了的（2026-12-11）

- **内核升 major**（「好，升major」）：这之前开发版存的文件整份拒开；不留 remapping。依据：新程序的文件格式没有上过正式版（正式版 = v0.19.114 老程序），user：「我新版本没有做任何有意义的模型」「我又不想留一大堆很脏的remapping，尤其是如果有swap的话」。
- **改名表（NAME_CHANGES）清空、名字的登记（names-out-the-door.json）从这个 major 重新记**；改名表的机制留着。
- **九个 API 模块各升 major**；**内核下面名字变了的客户各升自己的 major**（几何类型 mesh、画风的子模块、工作台的配置和各配置组；需要的话加上容器）（「好」）。
- 五处补定：modifier 命令的 `guid` → `modifier` / `new_modifier`；attribute 的类型换成 snake_case；带连字符的名字全部换成下划线；`proportional.proportional` → `enabled`；`mesh.movePoints` 的 `new_positions` 不动。
- 在哪做：Fable 在同一个会话里做，直接在 main 上；别的活都停着（绘制工单第 13 刀的设计讨论停在一半，改完之后在绘制工单里留一段给它）。

## 先后

1. **persistence**：存进文件的名字全部换掉（asset 类型、property、attribute、attribute 定义的键和类型、模块名、配置组和字段、画风的键和值），内核和下面的客户升 major，清改名表和登记，文件契约大局图跟着改。类型检查和全套测试绿，升补丁号。
2. **API**：命令名和参数照 `param-renames.tsv` 用脚本改，九个模块升 major，`api/commands.md` 重新生成。类型检查和全套测试绿，升补丁号。
3. 收尾：golden 的图、三维仓 `CLAUDE.md` 里写着老名字的地方、绘制工单里给第 13 刀的一段。

## 开工之后补定的

- attribute 定义的键 `inherit` → `inheritance`（user 12-11：「可以」）。

## 这一轮不做的（不是改名，是重新设计，另排）

- `mesh.mergeEach`、`mergePoints`、`mergeByDistance`、`weldOnto` 并成一条 `mesh.merge`（规范 E11、E12）：四条命令并成一条带选项的，行为要设计。这一轮四条各自只换成 snake_case。
- 硬表面的推拉 `new_starting_face`（E33）：brep 施工时做。

## 做到哪

- **第 1 段（persistence）做完**（2026-12-11，Claude Fable 5.2）。全套 = 开工前的基线（953 过；红的 4 条开工前就红：自由建模随机走 3 条、一条 import 守卫，和改名无关）。
  - 号：容器 3.0.0（清单里写的 who 换成了下划线，所以容器也升了）、内核 22.0.0、几何类型 mesh 2.0.0、配置 2.0.0、键换过的配置组 2.0.0（pick、snap、proportional、bevel、create、copy、move、rotate、scale、transform）、视图的子模块 camera / float_windows / look 2.0.0、AppState 的子模块 tool 2.0.0。名字也变了的（import_replicas、color_settings、inset、extrude_freeform……）是新的客户，从 1.0.0 起。
  - 改名表清空；名字的登记从空的重新生成（67 个客户）；新守卫：声明的名字一律 snake_case（`test/name-changes.test.ts` 末尾）。
  - **工具选项在代码里的键没有改**（披露）：一把工具的选项在代码里是平铺的一行，几组共用的选项和工具自己的并排，所以代码里的键带着组名（`proportionalSize`、`bevelClamp`）。存进文件的键名写在每个选项的声明里（`stored`，`src/controller/tool-options.ts`），读写配置之前过 `storedKey`。要把代码里的键也改掉 = 把平铺的一行改成按组取，是另一件事。
  - 工具的 id 是存进文件的值，直接改了：extrude、inset、follow_me、loop_cut、poly_build、edge_mark、dissolve_erase、weld_erase、soft_erase、erase_face、brush_*、paint_pen、paint_eraser、paint_bucket。**没有 user 的决定、没动的缩写**：rrect、crect、eyedrop。
  - 推拉的配置组拆成 extrude_freeform（mode、even）和 extrude_hard_surface（mode）；工具位叫 extrude，它自己的配置组没有键。
  - 画风：`edge_style` 是 `{}`（画）或者 null（不画）；DeviceFill、DEVICE_BLOCKS 里的 glow 跟着叫 bloom；引擎里面的结构（recipe、overlay）没有动。
  - 老程序的目录（src/editor、src/kernel、src/scene、src/format、src/mesh、src/attr）没有动。
- 第 2 段（API）：接着做。
