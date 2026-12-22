# 第七刀 · 相交的两张面与墙中央的窗

> GPT-6（小版本、变体未知）· Codex · 2026-12-22。本轮用户答复逐字记录。下文方案和查证由我负责。[提案](../20261222-planar-brep-engine-proposal.md)

我问两张完全平的面没有整数交点，是否要因为落格增加了偏差而拒绝。用户说「面当然应该有交线啊，先把人类可以感知的主观行为给稳住」。我追问互穿是否直接留下作品里的边。用户说「好问题，sketchup是什么行为？和他对齐」。

**对齐 SketchUp 的行为已定。** [墙穿过天花板的实例与确认](https://forums.sketchup.com/t/no-line-where-planes-intersect/265544)、[官方的相交面命令](https://help.sketchup.com/en/context-menu-items-entities)与[画线切面](https://help.sketchup.com/en/sketchup/dividing-splitting-and-exploding-lines-and-faces)给出三种情况。只是普通异面互穿可无边，明确求交会生边，在面上从边画到边可以切面。保留 CatsUp 的交线推断。我的落格提议是共享同一个点，优先不增加偏差，必要时允许在每张面的 τ 内增加。**具体算法待审**。

我问为了在大墙中央画窗时找到墙，是否同意另外按变化维护面的包围盒。用户说「同意维护，完了给我报个数看胖了多少。」**允许跨步保留面包围盒，需回报增量。** 提案第四节给出数组容量试算。产品建树后要另报实际开销。
