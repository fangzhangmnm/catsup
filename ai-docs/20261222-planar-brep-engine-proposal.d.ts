// planar-brep 引擎：系统的底座和结算机的接口 · 配合同名 .md 第二、三节。
// 第 7 刀原稿：GPT-6（小版本、变体未知）· Codex · 2026-12-22 · 据 acfaba115。
// 第 30 刀重写：Claude Fable 5.2 · Claude Code · 2026-12-24 · 据本地 main 182eb4c9a。照 user 2026-12-23 定的「一轮一段」。
//   作废的：Ref 的 slot（临时槽号）、Plan、settle 交 Plan、apply、Applied、commitGeometry、原来的 Writer（逐格的设值口）。
//   留着的：动词交什么（Edits）、来历的样子（Source、Origin、Trace）、near、面包围盒。
//   新的：读的一份和段里的一份同一个样子（PlanarBrepRead / PlanarBrepWrite）；底座 = 一份完备的成批原子；并点是照原子写的复合动作；
//         归属（Target.group）；结算只写结构（settle），列的值最后照来历写一次（carry）；损失算在 Trace 上。
//   user 2026-12-24 逐条谈过（ai-docs/talks/20261224-brep-knife-30-engine-interface.md）：原子、只有底座写表、损失的预演、一次结算一个归属 = 定了；
//         列的值最后写一次、面一直留在表里 = 试行。
//   返工（同日夜，起因 = GPT-6 · Codex 提的四边形并点；自查又查出几处，user：「那么修，修好了合」）：并点改成四步（要用的边先加）；
//         换圈多一种位置 move；并点的报告加 replacedEdges、movedCorners；并边交回 cleared；切边一次收一串位置；对拍不看行号。
// 第 30 刀续修：GPT-6（小版本、变体未知）· Codex · 2026-12-25。折返、洞和成批操作，例子和来历见提案第二节。
// 第 31 刀：Claude Code · 2026-12-25。底座和并点做出来了（src/systems/planar-brep/），照实现回写：writePlanarBrep 多收一个 reader；
//   切边、并边交回的两个样子起了名字（SplitPoint、EdgesJoined）；切边新点的归属、并边留哪一条、换圈的首角、cleared 的范围写明。别的没动。
// 第 32 刀：Claude Code · 2026-12-25。底座和并点的类型收成一份（user 同日：「同意你的建议，可以并」）：以 src/systems/planar-brep/ 为准，
//   这里从那里引，前提和例子搬进了那边的注释；这一份只留还没做的（候选、Edits、Trace、settle、carry）。做出来一样就照样搬走一样。
// 第 34 刀：Claude Code · 2026-12-25。面包围盒做了（src/derived-data/face-boxes/），FaceCandidates 从那里引，口没变。
// 内部名字，不登记命令，不给元婴加口。用现役类型严格检查过（命令在同名 .md 末尾）。
// 圈的那一组（setLoops）和 Edits 是起点：第 36 刀（面的一层）、第 39–42 刀（动词）做的时候发现要改，改了回写这一份。
// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 35 刀。
import type { SettleContext, Trace } from "../src/systems/planar-brep/index.ts";
// ───────────── 系统的底座（读、写的原子）和并点：做了 ─────────────
// 类型、每个原子的前提和代价 = src/systems/planar-brep/base.ts、merge-points.ts 的注释。这里转交出去，读这一份的人拿得到全部名字。
export type {
  Active, Axes, Corner, CornerSlot, Domain, EdgesJoined, FaceLoops, Grid, LoopSpec, LoopsWritten, Merged,
  Owner, PlanarBrepRead, PlanarBrepWrite, Plane, Reference, Segment, SplitPoint,
} from "../src/systems/planar-brep/index.ts";
export { mergePoints, readPlanarBrep, writePlanarBrep } from "../src/systems/planar-brep/index.ts";

// ───────────── 两种候选 ─────────────
export type { FaceCandidates } from "../src/derived-data/face-boxes/index.ts";   // 按定义维护的面包围盒，第 34 刀做了
export type { Candidates, Change, EdgeChange, Edits, FaceChange, FaceImage, Fraction, ImageCorner, Losses, Origin, RationalPoint, SettleContext, Source, Target, Trace } from "../src/systems/planar-brep/index.ts";
// GPT-6（小版本、变体未知）· Codex · 2026-12-25。第 36 刀已接区域。Edits 增加 towardViewer、requireMerge，
// FaceImage 增加 frontClockwise、sides、holeOrigins，ImageCorner 增加 temporary，都是可选项。挪点折开归第 37 刀。
export { settle } from "../src/systems/planar-brep/index.ts";
/** 【试行，user 2026-12-24】照来历写列的值（第 38 刀）：一条命令的各次结算都做完之后叫一次。先把要读的来源行的值读齐，再开一段写齐；
 *  被清过的来源格用 cleared.was 读旧值，再照后继改指。先清会失效的活动项，选中列写好再设活动项。 */
export declare function carry(ctx: SettleContext, traces: readonly Trace[]): void;
