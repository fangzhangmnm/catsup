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

（施工时往下记）
