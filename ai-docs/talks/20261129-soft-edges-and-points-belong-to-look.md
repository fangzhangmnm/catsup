# 软边淡线和网格的点归画风；标记只留给选中的

> created 2026-11-29 by Claude Opus 5.5 · 状态见每一轮末尾

## 第一轮：倒角后段与段之间的线为什么看不见（11-29）

user（附截图：立方体一条边倒角，段数 3、形状 0.5，带子两头有点、中间没有线）：「catsup ctrl b的时候为什么中间没接上」；接着：「感觉是因为hidden边」。

AI 查的：
- 倒角做完把圆角里面的边写成「平滑」（`src/freeform/commands.ts` 的 `bevelGlue`，`markValues("smooth")`），这一档同时写 `smooth = 1` 和 `soft = 1`（老程序 `edge-smooth.ts` 原样搬来的写法）。
- 显示（`src/derived-data/display-geometry/from-mesh.ts`）把 soft 的边记成软边（旗号 +10）；渲染引擎的线着色器（`src/minccino/providers/three/profile-line-shader.ts`）对软边照 SketchUp：平时线宽 0，只在转成外轮廓时画。
- 所以边都在，只是没画。user 的判断对。

状态：原因查清。

## 第二轮：软边能不能看见归谁（11-29）

user：「那么这个应该是一个显示的问题，软边应该是能显示的，看画风，现在的设计是什么样的」

AI 查的：
- 画风（`src/minccino/preset/index.ts`）只有一个开关 `edges: "none" | "all"`，没有管软边的一档；任何画风里软边平时都看不见。
- 老程序：自由建模里正在编辑的那一层，软边另外画成淡线、点得中（`src/editor/edit-marks.ts` 的 `softEdgesOf`，纪元账本 FM138）；淡线的样子在画风表 `src/look/aux.ts` 的 `softEdge`（`0x6e6e6e`、1 像素、被挡住不画）。新程序里没有人用这个角色，搬的时候漏了。

AI 给了三个方向（跟顶点小圆点一样走标记 / 归画风 / 两个都要）。

## 第三轮：「编辑标记」是什么、哪些是标记（11-29）

user：「编辑标记是什么意思？」

AI：「编辑标记」不是官方术语，是 AI 临时拼的词，撤回；代码里的叫法是渲染引擎接口的「标记」（`Mark`，`src/minccino/contract/render-provider.ts`）。

user：「其他的点线面都是画风而不是编辑标记对吧，只有被选的才是对吧」

AI 核对 `src/derived-data/selection-marks/index.ts`：面和线是画风画的；点没有画风那一份——正在编辑的那一层的全部点是一条标记（槽 `point`），不靠选中触发；选中的面、边、点是标记。

## 第四轮：拍了（11-29）

user：「首先，上一个问题，淡线归画风」「以后显示相关的都尽量归画风」「然后，点能不能不要用编辑标记」「只有selected才用编辑标记」

**拍了**：
1. 软边淡线归画风。
2. 以后和显示有关的东西尽量归画风（已写进本仓 `CLAUDE.md` 第七节）。
3. 网格的点不用标记画；标记只留给选中的东西。

**没定**：画风画点和淡线时，是所有物体都画，还是只画正在编辑的那一层（user 11-13 说过「默认物体有线，在编辑的物体有额外的点，不要改变默认的画风」）。已问 user。定了之后记进上岸表。
