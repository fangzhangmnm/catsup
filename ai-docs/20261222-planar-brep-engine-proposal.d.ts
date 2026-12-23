// planar-brep 引擎的系统底座和结算机 · BRep 第 7 刀提案，配合同名 .md。
// GPT-6（小版本、变体未知）· Codex · 2026-12-22 · 据 acfaba115。
// 只供讨论。内部名字，不登记命令，不给元婴加口。用现役类型检查开段和写表的边界。
// 〔2026-12-23，Claude Fable 5.2 · Claude Code，BRep 第 8 刀验收〕user 定了结算机用一轮一段：下面 Ref 的 slot、Plan、settle 交 Plan、apply、commitGeometry 这一部分作废，由工单第 30 刀重写；Boundary、Edits、Origin、Trace、SpatialIndex、FaceCandidates 留作起点。
import type { AssetReader, Guid, OpenTables } from "../src/document-model/asset-workpiece/index.ts";
import type { ActiveSelection } from "../src/document-model/geometry-type/index.ts";
import type { ColumnSpec } from "../src/document-model/undo/index.ts";
import type { CommandContext } from "../src/systems/api/index.ts";

export type Domain = "point" | "edge" | "corner" | "face" | "hole";
export type Grid = readonly [number, number, number]; // 三个有界的整数格数，入口查
export type Plane = readonly [Grid, Grid, Grid];
export type Segment = readonly [Grid, Grid];
export type Loop = { readonly start: number; readonly hole: number | null };
export type Corner = { readonly point: number; readonly next: number; readonly edge: number };
export type Active = ActiveSelection | null;

// 一次绑定、只读。index 只在该定义此刻有效。读圈按出现次数，桥的两个方向不去重。
export interface Boundary {
  readonly asset: Guid;
  active(): Active;
  alive(domain: Domain, index: number): boolean;
  indices(domain: Domain): Iterable<number>;
  position(point: number): Grid;
  ends(edge: number): readonly [number, number];
  corner(index: number): Corner;
  plane(face: number): Plane;
  loops(face: number): Iterable<Loop>; // 外圈在前
  owner(corner: number): { readonly face: number; readonly loop: Loop };
  edgesAt(point: number): Iterable<number>;
  cornersAt(point: number): Iterable<number>;
  uses(edge: number): Iterable<number>; // 交角，可能零次或多次
  attributes(domain: Domain): readonly ColumnSpec[];
  cell(domain: Domain, name: string, index: number): readonly number[];
}
export declare function readBoundary(reader: AssetReader, asset: Guid): Boundary;

// 第 16 刀的 near。d 用格，坐标和元素两种问法都可用，结果是超集。
export interface SpatialIndex {
  near(what: { readonly point: number } | { readonly edge: number } | Grid | Segment,
       d: number): { readonly points: Int32Array; readonly edges: Int32Array };
}
// 按定义维护的面包围盒已获准。闭盒相交，结果是超集。全扫对照用同一个口。
export interface FaceCandidates {
  intersecting(lower: Grid, upper: Grid): Iterable<number>;
}

// 每一项都指回命令开始时的输入，可以来自别的定义。数组按提案的几何次序。
export type Source = { readonly asset: Guid; readonly index: number };
export type Origin =
  | { readonly kind: "copy"; readonly from: Source }
  | { readonly kind: "blend"; readonly terms: readonly { readonly from: Source; readonly weight: number }[] }
  | { readonly kind: "merge"; readonly inputs: readonly Origin[] }
  | { readonly kind: "new"; readonly neighbour?: Source };

// 动词交位置和预期的面。沿边走的方向和角来历均不能由无向边的两个端点代替。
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
  readonly group?: number; // 同一组覆盖同一区域只算一次
}
export interface Edits {
  readonly moves: ReadonlyMap<number, Grid>;
  readonly removeEdges: ReadonlySet<number>;
  readonly consumeFaces: ReadonlySet<number>;
  readonly images: readonly FaceImage[];
  readonly segments: readonly {
    readonly ends: Segment;
    readonly points: readonly [Origin, Origin];
    readonly edge: Origin;
    readonly supports?: readonly number[]; // 同定义的面，只加速定位
    readonly smooth?: boolean; // 动词明示的侧棱标记。省略时照来源带列。
  }[];
  // 显式相交时保留未落格的位置，和第五节的切点一起挑格。坐标相对 anchor，以格为单位。
  readonly intersections?: readonly {
    readonly anchor: Grid;
    readonly ends: readonly [RationalPoint, RationalPoint];
    readonly planes: readonly Plane[]; // 已换到目标定义
  }[];
  readonly dissolve: ReadonlySet<number>;
  readonly growFaces: boolean;
  readonly removeGeneratedWires: boolean;
}

// 内部的写入清单。每个 domain 独立编号，新增用本次的槽位，绝不拿负数索引数组。
export type Ref = { readonly index: number } | { readonly slot: number };
export interface Change {
  readonly target: Ref;
  readonly origin: Origin;
}
export interface FaceChange extends Change {
  readonly sides: readonly { readonly face: Source; readonly reversed: boolean }[];
  readonly role: FaceImage["role"];
}
export interface EdgeChange extends Change {
  // 同一条源边切成的片段可按这两个有理参数排回去，反向时终点参数更小。
  readonly spans: readonly { readonly edge: Source; readonly start: Fraction; readonly end: Fraction }[];
}
export interface Fraction { readonly numerator: bigint; readonly denominator: bigint }
export type RationalPoint = readonly [Fraction, Fraction, Fraction];
export interface Trace {
  readonly points: readonly Change[];
  readonly edges: readonly EdgeChange[];
  readonly corners: readonly Change[];
  readonly faces: readonly FaceChange[];
  readonly holes: readonly Change[];
  readonly removed: Readonly<Record<Domain, readonly number[]>>;
}

// 系统底座只做表的结构动作。分配完成后传入的一律是真实 index。写哪几格由差异决定。
export interface Writer {
  ensureColumn(domain: Domain, spec: ColumnSpec): void; // 缺时 addColumn，已有时核声明
  allocate(domain: Domain, count: number): number; // reserve + addRows，交第一行
  setPosition(point: number, position: Grid): void;
  setEnds(edge: number, a: number, b: number): void;
  setCorner(index: number, change: Partial<Corner>): void;
  setFace(face: number, change: { readonly start?: number; readonly plane?: Plane }): void;
  setHole(hole: number, face: number, start: number): void;
  write(domain: Domain, attribute: string, indices: ArrayLike<number>, values: ArrayLike<number>): void;
  setActive(active: Active): void;
  remove(domain: Domain, indices: ArrayLike<number>): void;
}
export declare function writer(tables: OpenTables, asset: Guid): Writer;

// 只有结算机能产生已验过的写入清单。它拥有要写的值，开段后不再读旧视图和派生数据。
declare const checked: unique symbol;
export interface Plan {
  readonly [checked]: true;
  readonly asset: Guid;
  readonly trace: Trace;
  readonly losses: { readonly mergedPoints: number; readonly lostFaces: number };
}
export declare function settle(before: Boundary, edit: Edits, near: SpatialIndex,
                               faces: FaceCandidates, reader: AssetReader): Plan;
export interface Applied {
  readonly asset: Guid;
  readonly trace: Trace;
  resolve(domain: Domain, ref: Ref): number; // 只查已取得的新增区间，不持有把手
}
export declare function apply(tables: OpenTables, plans: readonly Plan[]): readonly Applied[];

// 命令层只做一次同步调用。每个定义至多一份计划，跨定义时一起开。
// ctx.openCommand(plans.map(p => p.asset), tables => apply(tables, plans))
export declare function commitGeometry(ctx: Pick<CommandContext, "openCommand">,
                                       plans: readonly Plan[]): readonly Applied[];
