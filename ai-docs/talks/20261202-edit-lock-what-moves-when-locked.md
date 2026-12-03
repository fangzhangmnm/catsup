# 修改锁锁着时什么能动：物体的眼睛、display 怎么分、「看法」这个概念要不要换

> created 2026-12-02 by Claude Fable 5.2。as-of 本地 main `cda1aa68`（上岸表第 134 件合回之后）。
> 起因：上岸表第 134 件（修改锁：无地的一半）做完，物体的眼睛没进修改锁的表。前五轮是讨论；**第六轮 user 定了、当晚做了**（见末尾）。

## 第一轮：物体的眼睛卡在哪

user：「解释一下眼睛的问题」

AI 说的：物体的眼睛 = 部件的 `display.hidden`；同一格 `display` 里还有 `layer`（部件在哪一层）。`part.setProperty` 以整个 property 为单位写（部件还没有覆盖值时写整格 `override`）。修改锁的表 = 元婴写入的门的放行清单，照「写落在哪个地方」判，不看值；放行整格 `display` = 连 `layer` 一起放行。AI 当时提的改法是让元婴有一个只写 `hidden` 一格的写法。

## 第二轮：问题在 display 的定义

user：「应该是display的定义有问题吧，放行的是display，所以layer应该是一个单独的property，如果它不能改的话」

AI 说的：对。词典写着「覆盖以整个 property 为单位」，所以一个 property 整格要么锁着能动、要么不能，不混；第一轮提的「只写一格」和这条拧着，收回。搬完还剩一处和 `layer` 无关：部件第一次写覆盖值时落在整格 `override` 上，要改 `part.setProperty` 里面的落点（改元婴命令的内部写法，要批）。

## 第三轮：display 里有什么、去向

user：「现在display里面有什么，应该的去向propose一下」

核到的：`display` 里只有 `hidden`、`layer` 两个键（读的只有元婴的展开和实例化物体的表；写的只有 H / Alt+H）；旁边 `edit` 里是 `locked`、`select_locked`。`layer`、`locked`、`select_locked` 新程序里都没有入口写。

user：「两个锁和layer一样都是管理。但是你说的对，select lock的话就没法复制出来了，所以sel lock和hidden都算看法。能不能想一个比display更宽的词装他们」

AI 提的：`visibility`。Blender 5.3 手册物体属性的 Visibility 面板里正好是 Selectable、Show In Viewports、Show In Renders。提的表：`visibility`（`hidden`、`select_locked`）锁着能动；`edit`（`locked`）、`layer` 不能动；`display` 这个名字退掉；「进不进渲染 / 导出」不放进 `visibility`；层自己的 `edit.select_locked` 跟着搬。

状态：user 没回这张表，下一轮把前提换了。

## 第四轮：layer 是不是也算；「看法」这个概念要换

user：「以及layer是否也应该算看法 想一下修改锁的定义，你可以打开，拆开来给别人演示，以及拷东西走 这样以后有动画和交互了我们要开的口会很大。也许不应该叫看法，看法这个概念得换」

AI 说的（全文在当轮的回复里，这里记要点）：
- 「看法」是照数据的种类分的（这一格是怎么看、那一格是作品）。user 说的用途（拆开演示、拷走；以后放动画、玩交互）是照「这一场」分的：锁着时做的事属于这一场，不进文件。照种类分，每多一样锁着要动的东西就要开一个口，而且每个口都要求有一条只写那一处的命令。
- 摆了三种做法：甲 = 接着用放行清单；乙 = 这一场的状态不住工件，住另一层（像工作台）；丙 = 锁只管文件（一个字节不写），内存里能做什么由界面照工具和动作定，不照数据的地方定。
- 丙和家族的修改锁标准有出入（标准里写入口、撤销重做两道要拦内容）。
- 要 user 定的问题列在回复末尾。

状态：**没定。**

## 第五轮：前提定了一半——锁只管文件，防误触靠 revert；property 怎么分

user：「关键是以后如果blender那样脚本动画，就很麻烦。防误触可以锁模式提供revert，然后这个前提下几个property正确的划分方法是什么」

AI 读作：照地方开口的做法（第四轮的甲）不走；锁着时内存里不拦，锁着的模式里给一个 revert。user 没逐字说「元婴写入的门不再为修改锁拦」「上岸表第 134 件里做的门、表、底座的起手前先问要拆」，这两句是 AI 的推论，回复里问了。

AI 提的划分（要点）：
- 划分不再看修改锁，只看词典里那一条「覆盖以整个 property 为单位」：一个 property = 一样会被整个盖掉、整个继承的东西。两个互不相干的开关住同一格，盖其中一个就把另一个也定住了（现在藏一个部件，是把整格 `display` 抄一份再改 `hidden`，`layer` 跟着被抄死）。
- 所以四样各是一个 property，平着放：`hidden`、`select_locked`、`locked`、`layer`；`display`、`edit` 两个名字退掉。Blender 里也是各自一个属性（`hide_viewport`、`hide_select`、`hide_render`），Visibility 面板只是界面上的分组；动画的通道也是一条指着一个属性。
- 分组（哪几样摆在一个面板里、叫不叫 visibility）是界面的事，不进数据。

状态：**没定。** 要 user 定的四件在回复末尾。

## 第六轮：定了，做了

user：「可以 / 不用拒绝开，property制度就是碰到不认识的不会坏 / 拆 / revert重读硬盘，以后做 / 开干」（四行各答第五轮末尾的一件）

定了的：
1. 藏、锁、锁定选择、在哪一层各是一个 property（`hidden` / `locked` / `select_locked` / `layer`），`display`、`edit` 退掉。
2. 契约号不升；老文件里的 `display`、`edit` 是不认识的 property，带着、不读。
3. 上岸表第 134 件里内存的那几道拆掉：锁只管文件，不管内存。
4. revert = 重读硬盘上的文件，以后做（上岸表第 154 件）。

做了的（2026-12-02 晚，Claude Fable 5.2，本地 main，没推开发版）：1、2、3。四个名字只写在 `src/document-model/expansion/flags.ts`；H / Alt+H 现在写 `hidden`（藏 = `true`，全部显示 = `false`）。拆掉的和留着的写在上岸表第 134 件那一行开头。

没定的：这一条和家族的修改锁标准不一样，家族标准要不要跟着改；锁着时改过、点「接着改」之后那些改动带进文件（现在的做法：带着，成了改过没存的）——第四轮 AI 问过，user 没单独回，revert 做了之后人可以先 revert 再解锁。

状态：**定了，落地在本地 main。**

