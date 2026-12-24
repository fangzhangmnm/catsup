// planar-brep 引擎：系统的底座和结算机的接口 · 配合同名 .md 第二、三节。
// 第 7 刀原稿：GPT-6（小版本、变体未知）· Codex · 2026-12-22 · 据 acfaba115。
// 第 30 刀重写：Claude Fable 5.2 · Claude Code · 2026-12-24 · 据本地 main 182eb4c9a。照 user 2026-12-23 定的「一轮一段」。
//   作废的：Ref 的 slot（临时槽号）、Plan、settle 交 Plan、apply、Applied、commitGeometry、原来的 Writer（逐格的设值口）。
//   留着的：动词交什么（Edits）、来历的样子（Source、Origin、Trace）、near、面包围盒。
//   新的：读的一份和段里的一份同一个样子（PlanarBrepRead / PlanarBrepWrite）；原子动作每一下做完表都过得了几何类型的规矩；归属（Target.group）；
//         结算只写结构（settle），列的值最后照来历写一次（carry）；损失算在 Trace 上。
// 内部名字，不登记命令，不给元婴加口。用现役类型严格检查过（命令在同名 .md 末尾）。
// 圈的那一组（setLoops）和 Edits 是起点：第 36 刀（面的一层）、第 39–42 刀（动词）做的时候发现要改，改了回写这一份。
import type { AssetReader, Guid, OpenTables } from "../src/document-model/asset-workpiece/index.ts";
import type { ActiveSelection } from "../src/document-model/geometry-type/index.ts";
import type { ColumnSpec } from "../src/document-model/undo/index.ts";
import type { CommandContext } from "../src/systems/api/index.ts";
import type { SpatialIndex } from "../src/derived-data/spatial-index/index.ts";

export type Domain = "point" | "edge" | "corner" | "face" | "hole";
/** 三个整数的格数，绝对值不超过 L。入口查。 */
export type Grid = readonly [number, number, number];
export type Plane = readonly [Grid, Grid, Grid];
export type Segment = readonly [Grid, Grid];
/** 组的绘图轴：三根轴的交点、+X 轴上一点、XY 平面里 +Y 那一侧一点。单位是格，不强制整数。 */
export type Axes = readonly [Grid, Grid, Grid];
export type Corner = { readonly point: number; readonly next: number; readonly edge: number };
/** 一圈的主人：一张面的外圈（hole = −1），或者这张面的一个洞（洞的行）。 */
export type Owner = { readonly face: number; readonly hole: number };
export type Active = ActiveSelection | null;

// ───────────── 系统的底座：读 ─────────────
// 不做几何判断，不懂来历。两份实现同一个样子：段外的一份读元婴的读的面，段里的一份读开着的那一段的把手（照自由建模底座的先例）。
// 读到的是表现在的样子。index 只在这个定义、这一步之内有效。读不查活不活：这一步里删掉的行的格还读得到（元婴的规矩，arrays.ts 文件头）。
// 反过来查的几样交回的先后没有意思：谁先谁后由结算机照格上的坐标定。
export interface PlanarBrepRead {
  readonly asset: Guid;
  alive(domain: Domain | "group", index: number): boolean;
  /** 行号的上界（最大的活行 + 1；这一步里删掉的号还占着）。 */
  end(domain: Domain | "group"): number;
  position(point: number): Grid;
  /** 这个点的归属：组的行号，−1 = 散几何。边看端点，面看外圈第一个角的点。 */
  group(point: number): number;
  /** 边的两头，照它自己写的先后。 */
  ends(edge: number): readonly [number, number];
  /** 这对点之间的边；没有 = −1。 */
  edgeBetween(a: number, b: number): number;
  corner(index: number): Corner;
  /** 上一个角（next 指着它的那一个）。 */
  previous(corner: number): number;
  plane(face: number): Plane;
  frontClockwise(face: number): boolean;
  /** 外圈的第一个角。 */
  outer(face: number): number;
  /** 这张面的洞（洞的行）。 */
  holes(face: number): readonly number[];
  hole(index: number): { readonly face: number; readonly corner: number };
  /** 顺着圈走到主人。代价随这一圈的角数涨；一趟要问很多角时由问的人自己记。 */
  owner(corner: number): Owner;
  edgesAt(point: number): readonly number[];
  cornersAt(point: number): readonly number[];
  /** 用到这条边的角：零个（没挨着面的边）到好几个；桥的两个方向各一个。 */
  uses(edge: number): readonly number[];
  axes(group: number): Axes;
  active(): Active;
  /** 这张表现在挂着的列的声明（真相列也在里面）。 */
  columns(domain: Domain): readonly ColumnSpec[];
  /** 按行读一列：一行 width 个数，照 indices 的先后。列不在 = 抛。 */
  cells(domain: Domain, column: string, indices: ArrayLike<number>): readonly number[];
}
/** 段外的一份。开下一段之前有效。 */
export declare function readPlanarBrep(reader: AssetReader, asset: Guid): PlanarBrepRead;

// ───────────── 系统的底座：写 ─────────────
// 每个原子动作做完，表都过得了几何类型的规矩（planar-brep.ts 的 check）和行号列的规矩，所以一段在哪两个原子动作之间关都行。
// 前提不满足 = 抛，抛之前一格不写。坐标不是整数、超过 L = 抛。合不合定义页 D3（距离、平、区域）不查：那是结算机的事。
// 结构列之外的列：加行时填这一列的 default_value，之后不碰（值最后由 carry 照来历写）。

/** 结构列之外的一格行号列（active、文件里带来的不认识的行号列）。 */
export interface Reference { readonly domain: string; readonly column: string; readonly index: number; readonly part: number; readonly was: number }
/** 一个原子动作为了过规矩顺手收拾掉的。都不靠几何判断。行号是动手之前的。结算机拿它记来历、数损失。 */
export interface Cleanup {
  /** 同一对点两行边并成一行：dead 上的角改挂到 kept，dead 删了。 */
  readonly mergedEdges: readonly { readonly dead: number; readonly kept: number }[];
  /** 两头并成了同一个点、整条删掉的边。 */
  readonly collapsedEdges: readonly number[];
  /** 从圈上摘掉、删了的角（它起头的那条边塌了；或者它那一圈整个删了）。 */
  readonly removedCorners: readonly number[];
  /** 一圈剩下不到三个角：是洞 = 这一行洞删掉；是外圈 = 这张面连同它的洞一起删掉。 */
  readonly removedHoles: readonly number[];
  readonly removedFaces: readonly number[];
  /** 【跟着试行的规矩「同一张面的不同圈不共点」】这张面的两圈共了点 at，接成了一圈：hole = 因此删掉的那一行洞。接法不看角度，面的一层会重排。 */
  readonly fused: readonly { readonly face: number; readonly hole: number; readonly at: number }[];
  /** 还指着被删的行的格：写成了 −1。 */
  readonly cleared: readonly Reference[];
}

/** 新圈上的一个位置：留着一个现成的角（行不变；它的点就是这个位置的点），或者在这个点上新加一个角。 */
export type CornerSlot = { readonly keep: number } | { readonly point: number };
/** 一圈：整圈原样留着（给圈上任何一个角；可以是别的面的洞搬过来），或者照先后给每个位置。相邻两个位置的点之间要已经有边。 */
export type LoopSpec = { readonly loop: number } | { readonly corners: readonly CornerSlot[] };
/** 一张面做完之后的圈。 */
export interface FaceLoops {
  /** 现有的面；−1 = 新面（要给 outer、plane、frontClockwise）。 */
  readonly face: number;
  /** 外圈。不给 = 不变。 */
  readonly outer?: LoopSpec;
  /** 多出来的洞。 */
  readonly addHoles?: readonly LoopSpec[];
  /** 不要了的洞（洞的行）。 */
  readonly dropHoles?: readonly number[];
  readonly plane?: Plane;
  readonly frontClockwise?: boolean;
}
export interface LoopsWritten {
  /** 和交进来的一一对上：这张面的行。 */
  readonly faces: readonly number[];
  /** 每张面给了 corners 的每一圈（先外圈，再照 addHoles 的先后）各个位置上的角的行。 */
  readonly corners: readonly (readonly (readonly number[])[])[];
  /** 每张面 addHoles 的每一圈的洞的行。 */
  readonly holes: readonly (readonly number[])[];
  /** 这一批的面原来的角里没有被留着的：删了。 */
  readonly removedCorners: readonly number[];
  readonly cleared: readonly Reference[];
}

export interface PlanarBrepWrite extends PlanarBrepRead {
  // ---- 点
  addPoint(position: Grid, group: number): number;
  movePoint(point: number, position: Grid): void;
  /** 并点：from 上每条边的那一头、每个角的点改成 into，from 删掉。两点之间的边塌掉；成了同一对点的边并成一行；
   *  不到三个角的圈连主人删掉；同一张面共了点的两圈接成一圈。不看两个点离多远、同不同归属（结算机筛过才叫）。 */
  mergePoint(from: number, into: number): Cleanup;
  /** 删点。还有边连着 = 抛。 */
  removePoint(point: number): Cleanup;
  setGroup(points: ArrayLike<number>, group: number): void;
  // ---- 边
  /** 加边。两头是同一个点、这对点已经有边 = 抛。 */
  addEdge(a: number, b: number): number;
  /** 切边：edge =（a，b）留给 a 那一半，新边 =（point，b）；用到它的每个角 after 后面多一个在 point 上的角 corner。
   *  point 是它的一头 = 抛。某一半和已有的边成了同一对点 = 并成一行（记在 cleanup 里）。 */
  splitEdge(edge: number, point: number): {
    readonly edge: number;
    readonly corners: readonly { readonly after: number; readonly corner: number }[];
    readonly cleanup: Cleanup;
  };
  /** 删边。还有角用着 = 抛（先用 setLoops、removeFace 把圈改掉）。 */
  removeEdge(edge: number): Cleanup;
  // ---- 面
  /** 换圈：一批面做完之后的圈一次交齐（切开、并、搭桥、拆桥、开洞、补洞、新面都是它）。只写变了的格。
   *  查过才写：每圈至少三个位置；相邻位置之间有边；留着的角每个只用一次、点对得上；同一张面的各圈不共点；每圈正好一个主人。 */
  setLoops(faces: readonly FaceLoops[]): LoopsWritten;
  /** 删面：连它的角、它的洞；边留着。 */
  removeFace(face: number): Cleanup;
  setPlane(face: number, plane: Plane): void;
  setFrontClockwise(face: number, value: boolean): void;
  // ---- 组（第 43 刀用）
  addGroup(axes?: Axes): number;
  /** 删组。还有点指着它 = 抛。 */
  removeGroup(group: number): void;
  setAxes(group: number, axes: Axes): void;
  // ---- 结构列之外的列（carry 用；结算的各轮不叫）
  ensureColumn(domain: Domain, spec: ColumnSpec): void;
  write(domain: Domain, column: string, indices: ArrayLike<number>, values: ArrayLike<number>): void;
  setActive(active: Active): void;
}
/** 段里的一份。这一段关了就失效。 */
export declare function writePlanarBrep(tables: OpenTables, asset: Guid): PlanarBrepWrite;

// ───────────── 两种候选 ─────────────
/** 按定义维护的面包围盒（第 34 刀）。闭盒相交，结果是超集。 */
export interface FaceCandidates {
  intersecting(lower: Grid, upper: Grid): Iterable<number>;
}
/** 段和段之间拿，拿到就用，写过表之后重新拿。都不按归属分，候选由结算机筛。全扫的对照（第 32 刀）交同一个样子。 */
export interface Candidates {
  points(asset: Guid): SpatialIndex;   // 第 16、33 刀的 near
  faces(asset: Guid): FaceCandidates;
}

// ───────────── 动词交什么（第 7 刀原样留着，只改两处名字） ─────────────
/** 写进哪里：哪个定义；散几何（−1）还是哪个组（组的行号）。一次结算只管一个归属。 */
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
/** 照来历写列的值（第 38 刀）：一条命令的各次结算都做完之后叫一次。先把要读的来源行的值读齐，再开一段写齐；
 *  中途写成 −1 的引用、活动项在这里接回去。叫它之前，这条命令新加的行在结构列之外的列上是 default_value。 */
export declare function carry(ctx: SettleContext, traces: readonly Trace[]): void;
