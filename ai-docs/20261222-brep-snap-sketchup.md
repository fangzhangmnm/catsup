# 你的吸附设计是 SketchUp 的超集吗

> GPT-6（小版本、变体未知）· Codex · 2026-12-22。应用户本轮「吸附可以让sol考古一下看一下是不是我设计的sketchup的超集」。经本轮授权，GPT-6.2 Sol（Codex）只读考古并回传。我复核原文、提交、交线代码和官方帮助后整理。CatsUp 本地 main `acfaba115`。对照桌面和 iPad 的公开说明，未在 SketchUp 里实操。

**交线这件事，你当时确实想比 SketchUp 多做一步。整套吸附没有覆盖它的所有行为。** 9 月 1 日的[原设计第 2 节](20260901-snap-model.md#L25)记下用户原话「snap 时生成线和点用户可以描」。提交 `251d371b9` 把两件事分开了，互穿时跟随 SketchUp，不留边。光标靠近时却可以先看见交线，再亲手描一段。10 月 24 日 `1dd7f2b5a` 又记下「载线交点 充能」「面交线 线段要，外面不要」。所以不能用“对齐 SketchUp”把这条设计删掉，也不能把 9 月文档里的比较判断当成对方软件的实测。

## 用同一个动作逐项比

| 动作 | CatsUp 的设计和实现证据 | SketchUp 的公开行为与判断 |
|---|---|---|
| 两张没有公共边的板互相穿过，在交线中间描一段 | [老求解器](../src/editor/solver.ts#L489)在附近求真三维交线，裁到两面共同覆盖，穿窗洞就断开。只有描过的段进作品。 | [墙和天花板案例](https://forums.sketchup.com/t/no-line-where-planes-intersect/265544)确认互穿可以没有真边。[相交面](https://help.sketchup.com/en/context-menu-items-entities)会改几何。[绘图推断表](https://help.sketchup.com/en/sketchup/introducing-drawing-basics-and-concepts)的 Intersection 讲线与线或面的交点。没有查到这张表承诺两张面之间同样的临时可描线。这里能确认 CatsUp 的设计意图，不能断言 SketchUp 做不到。 |
| 延长旧边，取两条延长线的交点 | [9 月的来源制](20260901-snap-model.md#L32)加上 10 月的修订。起点、原点和最近三个充能点出轴线，最多两条充能边出载线，可与彼此、附近实边求真交。投影上交叉而实际错开不算。 | [From Point、Through Point 和 Extend Edge](https://help.sketchup.com/en/sketchup/introducing-drawing-basics-and-concepts)已有从点引线、过点锁方向和延长。尚未核到相同的配额、组合与消费时机。 |
| 指一条任意斜边，画与它平行或垂直的线，或从一段弧末端接相切弧 | [9 月原页](20260901-snap-model.md#L30)把通用平行、垂直、切线搁置，〔12-22 续，GPT-6 · Codex〕[第 24 刀已定充边后的自动推断](20261222-brep-inference.md#L9)，尚未接线。老程序有[手动 T 锁边方向、N 锁面法向](../src/editor/axis-keys.ts#L38)（`60a4ab766`）。[隔离对照](20261222-brep-inference.md#L124)还核到 Shift+T 取垂足和双面锁作垂线。 | [官方推断表](https://help.sketchup.com/en/sketchup/introducing-drawing-basics-and-concepts)明列 Parallel、Perpendicular、Perpendicular to Face 和 Tangent at Vertex。手动锁不能覆盖整组自动推断。这一项就足以排除整套严格超集。 |
| 手指拖动画线或移动 | [老工具的充能](../src/editor/editor.ts#L3166)有悬停 300 ms、拖动时点停留 120 ms。〔12-22 [充能复核](talks/20261222-brep-charge.md)，GPT-6 · Codex〕按工具子步消费时，`b8788e19f` 已撤掉画线落定自动充两端。拖动只给点充能，选平面也没转交充能边。 | [iPad 画线](https://help.sketchup.com/en/sketchup-ipad/line-tool)和[移动](https://help.sketchup.com/en/sketchup-ipad/move-tool)有单次轴锁、对选择或上一条线的平行和垂直锁。触控也有参照。 |
| 画正方形、半圆，吸整长或整角 | `fac7e9014` 记下用户要求矩形、两点弧提供自己的推断目标。工具提供目标，求解仍走公共管线。 | [形状推断](https://help.sketchup.com/en/sketchup/introducing-drawing-basics-and-concepts)和[长度、角度吸附](https://help.sketchup.com/en/managing-units-measurement)两边都有对应概念。具体到任意斜线上从哪一点起算，仍需分开对照。 |

## 新代码到了哪里

- 12 月 20 日[盘点](20261220-brep-alignment-inventory.md)是当日快照。第 12 刀 `b15e6601b` 后的 [faceCross](../src/systems/snap/align/targets.ts#L289) 在至少一面属于 planar_brep 时取两边三角形覆盖区间的交集，扣除同一次摆放上[共用软边](../src/systems/snap/align/targets.ts#L273)的重合段。纯 mesh 对仍走单圈。工具接线在第四段。不能说现在就能通过硬表面工具画出来。
- [老手势](../src/editor/editor.ts#L3466)排除拿在手里的目标。[拾方向](../src/editor/born-this-gesture.ts#L1)另问是不是这次才造出来的，允许拿正在动的旧物作参照。第七刀提议的有向来源区间能省掉按位置猜旧边，仍需移动集、摆放路径和遮挡规则。[提案](20261222-planar-brep-engine-proposal.md)第七节。 〔12-22 续，GPT-6 · Codex〕[第 24 刀](20261222-brep-inference.md#L63)详述来源、同位裁决与手动锁。
- 读侧求目标有近乎平行和过短的浮点筛选，写侧按格精确验。第四段应把**投影上看似相交但深度错开、窗洞切断交线、共用软边、只描中段、另一份分身、工具指针拖动给第二条边充能（新输入层未开手指作工具）**分开验。要确认能否称交线为独有功能，拿两张无公共边的板，在 SketchUp 桌面和 iPad 都先不执行相交面，核中段能否直接锁定和描出，再和执行命令后的状态比。这次尚无该实测。

这份记录给第 24 刀作依据。没有替它决定候选上限、触控手势或新推断功能。
