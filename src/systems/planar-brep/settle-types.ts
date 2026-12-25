// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 35 刀。
// 从第 30 刀的接口头文件移来。只在一次命令里使用。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { CommandContext } from "../api/index.ts";
import type { FaceCandidates } from "../../derived-data/face-boxes/index.ts";
import type { SpatialIndex } from "../../derived-data/spatial-index/index.ts";
import type { Domain, Grid, Plane, Reference, Segment } from "./base.ts";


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
  /** 本次图像内部的分界，只用来算覆盖。重叠的真边仍保留。 */
  readonly temporary?: boolean;
}
export interface FaceImage {
  readonly outer: readonly ImageCorner[];
  readonly holes: readonly (readonly ImageCorner[])[];
  readonly plane?: Plane;
  readonly origin: Origin;
  /** 按传入外圈的走向。复制或镜像可显式交侧的对应，侧壁和新底默认接邻面。 */
  readonly frontClockwise?: boolean;
  readonly sides?: FaceChange["sides"];
  readonly holeOrigins?: readonly Origin[];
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
  /** 从落笔处指向画者，定义坐标。N8 打平时才用。 */
  readonly towardViewer?: Grid;
  /** 明确要求合面时，擦边未能合成一张就整条拒绝。 */
  readonly requireMerge?: boolean;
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
