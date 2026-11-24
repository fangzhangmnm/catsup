# 讨论日记：要不要深拷贝、一次挪十万个、大的 property 怎么改、命令分级

> created 2026-11-24 by Claude Fable 5.2（Catsup统筹）· as-of 分支 foundation-1、第十八刀（命令的登记）小弟在做的时候
> user 的原话逐字在总账 1.570；统筹的回答在 2.574。这一页按主题记两边的说法和状态。

## user 的四件（11-24 上午，语音）

1. 导入或者别的要深拷贝的场景，真的需要深拷贝吗？要的只是改某一份几何——导进来之后想在它上面建模、想给它贴图。
2. 一次挪动十万个物体，经典场景。
3. 对比较大的 property 做大规模的编辑：前面都支持一行一行地改，为什么这里又变成整个 property 传一遍？「还是我理解错了？」
4. 建议命令分级：底层命令直接碰下层、写得高效、有批量的版本；上层命令是语法糖（移动、清掉全部没人用的），只能经底层命令走。「你觉得这样好不好？」

## 统筹的回答（提案）

| 件 | 现在是什么样 | 统筹的看法 |
|---|---|---|
| 深拷贝 | 导进来的是只读的 replica；抄一样东西是浅的，但它的表整份抄 | 不需要深拷贝；要改哪一样才抄哪一样。再省一层 = 表先共用、写到哪一列才抄哪一列（没有，记欠账） |
| 挪十万个 | `part.setProperty` 每个部件各给一个整值；位置住在 JSON 里 | 命令传「这些部件加一个变换」，一批写完；真要十万个流畅是摆放搬进表的事 |
| 大的 property | 底下两层能一格一格改；登记的命令没露出来；改 asset 自己的 property 一条命令都没有 | user 没理解错。「整个盖住」是语义，留着；改的时候应该能只写一格 |
| 命令分级 | 命令只能经工件写的面上那十几个动作写数据，这些动作没登记 | 好。把它们登记成底层命令，上层命令是打包的 |

**统筹的三处保留**：数据对不对要靠落定前的规矩，不靠上层命令里的检查（要清点）；上层在里面直接叫写的面，不再过一遍登记册；历史里记调的人叫的那一条。

## 别家

- Blender 的 implicit sharing（3.6 起）：抄一个网格不再把属性的数组都抄一遍，共用着，谁要写才抄。
- Maya：`setAttr` 是通用的底层命令，界面上改一个属性录下来的就是它；`move`、`rotate` 是上层命令，都能撤销。

来源：[Blender: Implicit Sharing](https://developer.blender.org/docs/features/core/implicit_sharing/)、[Blender 3.6 release notes](https://developer.blender.org/docs/release_notes/3.6/nodes_physics/)、[Maya: Modifying object attributes](https://download.autodesk.com/us/maya/Maya2012_Getting_Started/files/Commands_in_MEL_Modifying_object_attributes.htm)、[Maya: move](https://help.autodesk.com/cloudhelp/2023/ENU/Maya-Tech-Docs/Commands/move.html)

## 状态

user 1.571「设计写」：命令分两级写成了一页 `ai-docs/20261124-command-tiers-design.md`（提案，等他看）。「表先共用、写到才抄」他没回。
