// src/freeform/kernel/base.ts —— 自由建模几何的底座：一个舒服的数据结构（第六十一刀甲；设计 ai-docs/20261127-freeform-base-provenance-and-inheritance.md 第四节「底座」、第六节）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。只有类型。
// user 2026-11-27：「底座不用太懂几何，只是提供一个舒服的数据结构。中层是共用的规则和几何。上层是几何拓扑算法。」「旧的adapter是同一个数据拷很多份。我们这一轮必须根治它」
// 规矩：
//   · 不懂几何、不懂来历、不认识任何一列的意思。只管结构那几列（真相六列：点的位置；角的点、下一个、起头的边；面的第一个角；边的两头）和行的生死。
//   · 直接读写，不拍快照：读到的永远是现在的样子，改了马上读得到。「反过来查」（点上的角、点上的边）：写在表上的那一份问元婴的行号反查，内存里的那一份整份扫；建面、换圈时边由叫的人明着交进来，底座不找、不补（第 65 刀）。
//   · 两份实现：写在表上的（edit-mesh-on-asset.ts）、内存里的（edit-mesh-in-memory.ts）。中层（edit-mesh-core.ts）只对着这里写一遍。
//   · 行号：一条命令之内新行接在末尾、删过的号不再发，两份实现发出来的号一样（第五十七刀）。落定时元婴拿表末尾的行填删出来的洞，行号会变；底座不管、也看不到（上岸表第 113 件改，2026-11-30 by Claude Opus 5.5）。
//   · 前提各有一个主人（上岸表第 113 件，user 2026-11-30 定）：读不查活不活（「不是活的 = 抛」不再是底座的承诺，读到死行是叫的人写错了）；
//     写到死行、同一行删两遍、写进表的数不是有限数由元婴的容器拦；改完之后的拓扑由每条命令之后的规矩拦。底座自己只查个数、列的规矩、交进来的边和角对不对得上。
//     内存里的那一份底下没有容器，照旧自己模仿容器查（活不活、两遍、有限数）。
//   · 长度一律米（表里怎么存归实现）。

import type { ColumnInheritance } from "../../document-model/undo/index.ts";

/** 一格值：这一列这一行的数（宽度个）。每一格永远有值（上岸表第 127 件）。 */
export type Cell = readonly number[];
/** 加行时别的列给什么：列名 → 每一新行一格（和新行一一对上）。不给的列 = 那一列的默认值。 */
export type Cells = Readonly<Record<string, readonly Cell[]>>;
/** 六列之外的一列。inheritance = 这一列自己声明的继承规则（上岸表第 114 件；中层照它取值，不认识列名）。default = 这一列没给值的格填的一格（这一列声明的 default_value，null 已经换成 NaN；元婴的 cellFromNothing）。 */
export interface OtherColumn { readonly name: string; readonly width: number; readonly default: Cell; readonly inheritance: ColumnInheritance }
export type BaseDomain = "point" | "edge" | "face" | "corner";

/** 给面换一圈时，新圈每个位置的角从哪来。 */
export type RingSlot =
  | { readonly keep: number }                              // 留着这个角（它指的点不变）
  | { readonly move: number; readonly to: number }         // 留着这个角的行，改指到点 to
  | { readonly add: number };                              // 新角，指到这个点

export interface MeshBase {
  // ---- 读
  pointAlive(p: number): boolean;
  edgeAlive(e: number): boolean;
  faceAlive(f: number): boolean;
  cornerAlive(c: number): boolean;
  /** 所有活着的点，照行号升序（2026-11-28：按距离合并「并到没给的点上」要问）。 */
  allPoints(): number[];
  /** 点在哪（米）。 */
  pointAt(p: number): readonly [number, number, number];
  /** 成批：rows 里每个点三个数（米）写进 out。out 放不下 = 抛。 */
  pointsAt(rows: ArrayLike<number>, out: Float64Array): void;
  /** 边的两头（照它自己写的先后）。 */
  edgePoints(e: number): readonly [number, number];
  /** 角的点、面、下一个。 */
  cornerPoint(c: number): number;
  cornerFace(c: number): number;
  cornerNext(c: number): number;
  /** 面的第一个角。 */
  faceCorner(f: number): number;
  /** 成批（第六十一刀丙，名字暂定）：一张面的一圈点照先后（从第一个角起）写进 out，交回几个点。不是活的面 = 0。
   *  out 放不下 = 只写放得下的那几格、照样交回个数（比 out 长 = 调的人加长了再问）。不新开数组。 */
  ringPointsInto(f: number, out: Int32Array): number;
  // ---- 反过来查（底座自己算的那一份；照行号升序）
  /** 指着这个点的活着的角。 */
  cornersOfPoint(p: number): number[];
  /** 一头是这个点的活着的边。 */
  edgesOfPoint(p: number): number[];
  /** 角挂在哪条边上（第 65 刀：一对点暂时两行边时，按点对去找会找错，问这一口）。 */
  cornerEdge(c: number): number;
  /** 挂在这条边上的角（照行号升序）。 */
  edgeCorners(e: number): number[];

  // ---- 写（每一下只动结构那六列和行的生死；别的列只在加行时照 cells 原样写进去）
  /** 加点行。meters = x y z 一组一组。交回新行。 */
  addPoints(meters: ArrayLike<number>, cells?: Cells): number[];
  /** 挪点。meters 和 rows 一一对上。 */
  movePoints(rows: readonly number[], meters: ArrayLike<number>): void;
  /** 加边行。交回新行。 */
  addEdges(pairs: readonly (readonly [number, number])[], cells?: Cells): number[];
  /** 换边的一头：end = 0 / 1，换成点 to。只改这一头和两头的边圈，不碰走它的角（第 65 刀，加二：叫的人接着换圈；命令当中角的那对点可以暂时和它挂的边对不上）。 */
  setEdgeEnd(e: number, end: 0 | 1, to: number): void;
  /** 加面行连同它的一圈角行：先分这几张面，再分这几张面的角（照环的先后）。交回新面、每张新面的一圈角。
   *  edges[i][j] = 第 i 张面第 j 个角起头的那条边（ring[j] → ring[j + 1]）的行（第 65 刀，加二，照 BMesh 的 BM_face_create）：两头正是这对点，不对 = 抛；底座不找、不等。 */
  addFaces(rings: readonly (readonly number[])[], edges: readonly (readonly number[])[], faceCells?: Cells, cornerCells?: Cells): { readonly faces: number[]; readonly corners: number[][] };
  /** 给面换一圈：新圈照 slots 的先后；新角照先后分行；不在新圈里的老角行删掉。交回新圈的角。edges[j] = 新圈第 j 个角起头的那条边（同 addFaces）。
   *  absorb（第六十一刀乙，并面用）= 被这张面吞掉的面：它们的角也可以放进 slots（行不变，改挂到 f 上）；它们的行和没放进来的角一起删掉。
   *  只给中层自己用（第 65 刀：上层接口没有「直接给面换一圈」）。 */
  setRing(f: number, slots: readonly RingSlot[], edges: readonly number[], newCornerCells?: Cells, absorb?: readonly number[]): number[];
  /** 点并进点（第 65 刀，加二；BMesh 的 BM_vert_splice）：from 上每条边的那一头改成 into，from 上每个角的点改成 into；角挂在哪条边上不变。
   *  两点之间有边 = 并完成了自己连自己，mesh 规矩拒（叫的人先处理那条边）。from 留给叫的人删（Blender 那边当场删）。 */
  splicePoints(from: number, into: number): void;
  /** 边并进边（第 65 刀，加二；BMesh 的 BM_edge_splice）：两条边走同一对点（不是 = 抛）；from 上的角改挂到 into，from 从两头的边圈摘下并删掉。值怎么并归中层，先并好再叫。 */
  spliceEdges(from: number, into: number): void;
  /** 拷贝边（2026-11-28，区域插入；BMesh 的 BM_edge_create(e->v1, e->v2, e, BM_CREATE_NOP)）：新加一行边，两头和 e 一样（照 cells 写别的列），一个角都不挪。
   *  做完同一对点两行边（一条命令当中允许，同拆边）。交回新边。 */
  copyEdge(e: number, cells?: Cells): number;
  /** 拆边（第 65 刀；BMesh 的 bmesh_kernel_edge_separate）：新加一行边，两头和 e 一样（照 cells 写别的列）；角 c 从 e 摘下挂到新边上。
   *  c 不挂在 e 上、e 上不到两个角 = 抛。交回新边。做完同一对点两行边（一条命令当中允许）。 */
  separateEdge(e: number, c: number, cells?: Cells): number;
  /** 拆点的最底下那一步（第 65 刀；BMesh 的 bmesh_kernel_vert_separate 里「一把扇子挪到新点」）：新加一个点，位置和 p 一样（照 cells 写别的列）；
   *  edges 每条那一头从 p 改成新点，corners 每个的点改成新点；角挂在哪条边上不变。哪几条边、哪几个角算一把扇子由中层算好交进来。
   *  edges 有不碰 p 的、corners 有不在 p 上的 = 抛。交回新点。 */
  separatePoint(p: number, edges: readonly number[], corners: readonly number[], cells?: Cells): number;
  /** 删面（连它的角）、删边（走它的角挪到同一对点上剩下的那行边；没有剩下的 = 角没有边，每条命令之后的 mesh 规矩拒）、删点（还有角或边指着它 = 行号规矩拒）。 */
  deleteFaces(rows: readonly number[]): void;
  deleteEdges(rows: readonly number[]): void;
  deletePoints(rows: readonly number[]): void;

  // ---- 列（给中层算值用，底座不解释）
  /** 一种图元六列之外的列。内存里那一份没有别的列，交回空的。 */
  columnsOf(d: BaseDomain): readonly OtherColumn[];
  /** 按行读值。死的行也读得到（一步之内删掉的行，格还在）。列不在 = 抛。 */
  readCells(d: BaseDomain, column: string, rows: readonly number[]): Cell[];
  /** 按行写值（列要已经在）。 */
  writeCells(d: BaseDomain, column: string, rows: readonly number[], cells: readonly Cell[]): void;
}
