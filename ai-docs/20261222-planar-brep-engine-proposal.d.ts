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
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandContext } from "../src/systems/api/index.ts";
import type { FaceCandidates } from "../src/derived-data/face-boxes/index.ts";
import type { SpatialIndex } from "../src/derived-data/spatial-index/index.ts";
import type { Domain, Grid, Plane, Reference, Segment } from "../src/systems/planar-brep/index.ts";

// ───────────── 系统的底座（读、写的原子）和并点：做了 ─────────────
// 类型、每个原子的前提和代价 = src/systems/planar-brep/base.ts、merge-points.ts 的注释。这里转交出去，读这一份的人拿得到全部名字。
export type {
  Active, Axes, Corner, CornerSlot, Domain, EdgesJoined, FaceLoops, Grid, LoopSpec, LoopsWritten, Merged,
  Owner, PlanarBrepRead, PlanarBrepWrite, Plane, Reference, Segment, SplitPoint,
} from "../src/systems/planar-brep/index.ts";
export { mergePoints, readPlanarBrep, writePlanarBrep } from "../src/systems/planar-brep/index.ts";

// ───────────── 两种候选 ─────────────
export type { FaceCandidates };   // 按定义维护的面包围盒，第 34 刀做了
/** 段和段之间拿，拿到就用，写过表之后重新拿。都不按归属分，候选由结算机筛。全扫的对照（第 32 刀）交同一个样子。 */
export interface Candidates {
  points(asset: Guid): SpatialIndex;   // 第 16、33 刀的 near
  faces(asset: Guid): FaceCandidates;
}

// ───────────── 动词交什么（第 7 刀原样留着，只改两处名字） ─────────────
/** 写进哪里：哪个定义；散几何（−1）还是哪个组（组的行号）。一次结算只在一个归属里干（user 2026-12-24 定）。 */
export interface Target { readonly asset: Guid; readonly group: number }

/** 命令开始时的一行，可以在别的定义里。 */
export type Source = { readonly asset: Guid; readonly index: number };
export type Origin =
  | { readonly kind: "copy"; readonly from: Source }
  | { readonly kind: "blend"; readonly terms: readonly { readonly from: Source; readonly weight: number }[] }
  | { readonly kind: "merge"; readonly inputs: readonly Origin[] }
  | { readonly kind: "new"; readonly neighbour?: Source };

/** 动词交位置和预期的面。沿边走的方向和角的来历不能由无向边的两个端点代替。 */
export interface ImageCorner {
  readonly position: Grid;
  readonly point: Origin;
  readonly corner: Origin;
  readonly outgoing: Origin;
}
export interface FaceImage {
  readonly outer: readonly ImageCorner[];
  readonly holes: readonly (readonly ImageCorner[])[];
  readonly plane?: Plane;
  readonly origin: Origin;
  readonly role: "surface" | "cap" | "side" | "base";
  readonly fill: "union" | "xor";
  /** 同一批的几张盖着同一块区域只算一次（一串扫掠片）。原来叫 group，和归属的组不是一回事，改了名。 */
  readonly batch?: number;
}
export interface Fraction { readonly numerator: bigint; readonly denominator: bigint }
export type RationalPoint = readonly [Fraction, Fraction, Fraction];
/** 里面点名的行（moves、removeEdges、consumeFaces、dissolve、supports）都得是 Target 那个归属的活行，不是 = 整条不做。 */
export interface Edits {
  readonly moves: ReadonlyMap<number, Grid>;
  readonly removeEdges: ReadonlySet<number>;
  readonly consumeFaces: ReadonlySet<number>;
  readonly images: readonly FaceImage[];
  readonly segments: readonly {
    readonly ends: Segment;
    readonly points: readonly [Origin, Origin];
    readonly edge: Origin;
    readonly supports?: readonly number[];   // 同一定义、同一归属的面，只加速定位
    readonly smooth?: boolean;               // 动词明示的侧棱标记。省略时照来源带列
  }[];
  /** 明确求交时留着没落格的位置，和切点一起挑格。坐标相对 anchor，以格为单位。 */
  readonly intersections?: readonly {
    readonly anchor: Grid;
    readonly ends: readonly [RationalPoint, RationalPoint];
    readonly planes: readonly Plane[];       // 已换到目标定义
  }[];
  readonly dissolve: ReadonlySet<number>;
  readonly growFaces: boolean;
  readonly removeGeneratedWires: boolean;
}

// ───────────── 来历的记录（结算机在内存里留的只有这一样；只有行号和分数，没有表里的值） ─────────────
/** 现在表里的一行，和它接回命令开始时的来历。没列出来的活行 = 就是它自己、没变。 */
export interface Change { readonly index: number; readonly origin: Origin }
export interface EdgeChange extends Change {
  /** 同一条源边切成的几段照这两个分数排得回去；反向时终点的分数更小。并成一行的边有几条源边。 */
  readonly spans: readonly { readonly edge: Source; readonly start: Fraction; readonly end: Fraction }[];
  /** 动词明示的标记（Edits.segments 的 smooth）：carry 照它写，不照来源。 */
  readonly smooth?: boolean;
}
export interface FaceChange extends Change {
  readonly sides: readonly { readonly face: Source; readonly reversed: boolean }[];
  readonly role: FaceImage["role"];
}
/** 应用缩放这一类会问 yes / no 的命令报的两个数。 */
export interface Losses {
  /** 命令开始时在、并进了别的点的点。 */
  readonly mergedPoints: number;
  /** 命令开始时在、做完没有后继的面（动词点名消费的不算）。 */
  readonly lostFaces: number;
}
export interface Trace {
  readonly target: Target;
  readonly points: readonly Change[];
  readonly edges: readonly EdgeChange[];
  readonly corners: readonly Change[];
  readonly faces: readonly FaceChange[];
  readonly holes: readonly Change[];
  /** 命令开始时活着、现在没了的行。它们的格到这一步落定之前还读得到。 */
  readonly removed: Readonly<Record<Domain, readonly number[]>>;
  /** 中途写成 −1 的引用，等 carry 照来历接回去。 */
  readonly cleared: readonly Reference[];
  readonly losses: Losses;
  /** 跑了几轮（上限试行 32）。 */
  readonly rounds: number;
}

// ───────────── 结算机 ─────────────
export type SettleContext = Pick<CommandContext, "reader" | "openCommand" | "derivedData">;
/** 结算：一轮一段，只写结构。返回时这个归属满足定义页 D3；每关一段表过得了规矩。
 *  做不出合法的结果 = 抛 CommandCanceled（带证据：哪一类、哪里、量到多少），叫它的那条命令整条退回。
 *  candidates 不给 = 这份文档的派生数据（点边的空间索引、面包围盒）。 */
export declare function settle(ctx: SettleContext, target: Target, edit: Edits, candidates?: Candidates): Trace;
/** 【试行，user 2026-12-24】照来历写列的值（第 38 刀）：一条命令的各次结算都做完之后叫一次。先把要读的来源行的值读齐，再开一段写齐；
 *  被清过的来源格用 cleared.was 读旧值，再照后继改指。先清会失效的活动项，选中列写好再设活动项。 */
export declare function carry(ctx: SettleContext, traces: readonly Trace[]): void;
