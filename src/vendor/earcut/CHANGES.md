# earcut.js 和原版 3.0.1 差在哪

> 2026-12-21 · Claude Code 写（BRep 第 25 刀）。改动是 GPT-6.2 Sol（Codex）同日在提交 `6d847f885` 里做的（BRep 第 11 刀）；user 同日定：留着，在库旁边写明改了哪里。

**为什么改**：窗洞和墙角对齐时，搭桥、切耳之后会出现三个角在一条直线上。原版把中间那个角当多余的点拿掉，三角形的面积不变，但是没有一个三角形用到它。planar_brep 要求圈上的每个角都有三角形用到、每条真边都是某个三角形的边，所以加了第四个参数 `keepCorners`，默认 `false`。只有 `src/utilities/geometry/triangulate.ts` 的 `planarFaceTriangles` 开它；mesh 和老内核不开。

**改了哪几处**（`earcut.js`）

| 函数 | 开着 `keepCorners` 时 |
|---|---|
| `filterPoints` | 只拿掉和下一个点重合的点，共线的点留着 |
| `blocksEar`（新加） | 判一个点挡不挡这只耳。原版的条件之外多一条：点正好落在要切出来的那条对角线上（又不是对角线的那一头）也算挡，免得对角线盖过一个角 |
| `isEar`、`isEarHashed` | 用 `blocksEar` 代替原来写在行里的那个条件 |
| `earcutLinked` | 第二遍不做 `cureLocalIntersections`（它会拿掉点），直接走 `splitEarcut` |
| `earcut`、`eliminateHoles`、`eliminateHole`、`splitEarcut` | 只是把参数往下传 |

另外 `earcut.d.ts`（类型壳，本来就是家里写的）多一个可以省的参数，`earcut.js` 开头多两行注释。

开着参数时，切不全会少交三角形，不报错；全不全由 `planarFaceTriangles` 自己查（个数、每条真边），不全就换一个方向再切。

**不开这个参数时和原版走同一条路**。逐处对过：上面每个新条件都带着 `keepCorners`；`earcutLinked` 最后一支从 `pass === 2` 改成 `else`，`pass` 只有 0、1、2，不开时走到那里的只有 2。2026-12-21 拿 `6d847f885^` 的原版和现在这一份在 13,503 个多边形上比（凹的、共线和重合的点、超过 80 个点走 z 序的、带洞的、自己相交的、三个数一个点的、空的；合计 551,004 个三角形），交回的下标逐个一样。

**以后升级这个库**

1. 换上新的原版，先单独提交一次，再照上面的表把改动加上去（现成的差异 = `git show 6d847f885 -- src/vendor/earcut/`）。
2. 更新 `VERSION` 和这一页。
3. 核对：`npm test`（mesh 那一侧看 `test/frozen-texel-samples.test.ts`，planar_brep 看 `test/planar-brep-geometry-type.test.ts`）；再跑 `node experiments/20261221-planar-brep-acceptance/run.mjs`（带洞的切面）；拿新的原版和加了改动的那一份在同一批多边形上再比一遍。
