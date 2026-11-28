import { type ColumnDef } from "../attr/column-def.ts";
import type { Edge, EdgeId, FaceId } from "./topology.ts";
import type { FaceEvent } from "./face-lifecycle.ts";
import { type Pt3 } from "./geom.ts";
import type { ChangeLog } from "./change-log.ts";
export interface Seg3 {
    readonly a: Pt3;
    readonly b: Pt3;
}
/** 名字 → 保留的声明（不是保留名 = null）。内核构造时传进来；核心自己不认名字。 */
export type ColumnResolver = (id: string) => ColumnDef | null;
/** 一张新面带的值（像带的 / 拷贝载荷里的）：面上的列 = 一个数；面的一侧的列 = [这一侧, 另一侧]。没写的列 = 缺省值。 */
export type FaceVals = Readonly<Record<string, number | readonly [number, number]>>;
/** 一组面的值两侧对调（面翻了）：面的一侧的列倒过来，面上的列不动。不看名字。 */
export declare function swapFaceVals(v: FaceVals): FaceVals;
/** 快照里的一列（BrepSnapshot.columns）：声明 + 按 3.9 的顺序排的稠密数据（边 = 快照的边序；面 = 面序；面的一侧 = 面序 × 2 + 哪一侧）。 */
export interface BrepColumnSnap {
    readonly def: ColumnDef;
    readonly data: readonly number[];
}
/** restoreFrom 的来源（另一个容器 / 差量）。键 = 边号、面号、面号 × 2 + 哪一侧。 */
export interface ColumnSource {
    columnDefs(): readonly ColumnDef[];
    columnValue(id: string, key: number): number;
}
/** 差量里的列：这几格在某一刻的值（键同上）。 */
export type ColumnsDelta = Map<string, {
    readonly def: ColumnDef;
    readonly vals: Map<number, number>;
}>;
/** 硬表面做得了哪些声明：边 / 面 / 面的一侧；布尔（缺省 0）或整数；离散；不跟旁边（新面的两侧是 kernel/face-sides.ts 的事）。不合 = 抛（人话里带 id）。 */
export declare function checkBrepColumnDef(d: ColumnDef): void;
export declare class BrepColumns implements ColumnSource {
    private cols;
    /** 改动日志（Kernel 接上）：哪一格改了记一笔（边 → 边号；面、面的一侧 → 面号）。 */
    log: ChangeLog | null;
    readonly resolve: ColumnResolver;
    constructor(resolve: ColumnResolver);
    private newCol;
    /** 声明一列（声明的先后 = 内核里的先后）。已经有一样的 = 什么都不做；有不一样的 / 保留名对不上保留的那一份 / 做不了 = 抛。 */
    declare(def: ColumnDef): void;
    def(id: string): ColumnDef | undefined;
    has(id: string): boolean;
    /** 声明了的列（声明的先后）。 */
    defs(): ColumnDef[];
    columnDefs(): readonly ColumnDef[];
    /** 去掉一列（= 全部回缺省值）。 */
    remove(id: string): boolean;
    /** 这一列里不是缺省值的键（边 / 面 = id；面的一侧 = 面 id × 2 + 哪一侧）；没声明 = 空。不变量检查用（kernel-invariants：列不漏）。 */
    keysOf(id: string): number[];
    /** 这一列有没有不是缺省值的格子。 */
    nonEmpty(id: string): boolean;
    /** 读的那一列：没声明的保留名 = null（全是缺省值）；没声明的别的名字 = 抛。 */
    private readCol;
    /** 写的那一列：没声明的保留名在写非缺省值时才声明；写缺省值又没声明 = null（什么都不用做）。 */
    private writeCol;
    private static at;
    private static put;
    private get;
    private set;
    getEdge(id: string, e: EdgeId): number;
    setEdge(id: string, e: EdgeId, v: number): void;
    getFace(id: string, f: FaceId): number;
    setFace(id: string, f: FaceId, v: number): void;
    getSide(id: string, f: FaceId, side: 0 | 1): number;
    setSide(id: string, f: FaceId, side: 0 | 1, v: number): void;
    /** 按键读（ColumnSource；键同 restoreFrom）：没声明 = 那份声明的缺省值。 */
    columnValue(id: string, key: number): number;
    /** 一条布尔边列里值是 1 的边（热路径直接拿集合，不每次按名字查格子）。没声明 = 空集。 */
    edgeSet(id: string): ReadonlySet<EdgeId>;
    /** 这条边带着哪几条布尔边列（声明的先后）。 */
    edgeFlagsOf(e: EdgeId): string[];
    /** 这张面的值（面上的列 = 数、面的一侧的列 = 两侧）；全是缺省值的列不写。 */
    faceValsOf(f: FaceId): FaceVals;
    private edgeCols;
    private faceCols;
    /**
     * **两条（或几条）边成了一条 into，into 上每一列的值是什么——全内核只在这里回答**（刀 2b；施工单「统筹裁定：刀 2a 之后」第 4 条）。
     * from = 来源，按先后（into 自己早就在、留着 = 它也在 from 里，通常排第一）；每一列照声明的并成规则取（attr/merge.ts，和自由网格同一份）。
     * 先读完全部来源再写：into 也是来源时读到的是它原来的值。不清来源（来源是删掉的边 → 删边那一步清）。只有一个来源 = 照抄（切开、搬到另一个点上）。
     * 谁来调：内核接到拓扑层的边血缘（topology.ts EdgeLineage）——切开 / 点并进点时落到同一对点上——和溶解（settle.ts dissolveAt）。别处不许自己并值（守卫 test/brep-edge-merge.test.ts）。
     */
    mergeEdges(into: EdgeId, from: readonly EdgeId[]): void;
    /**
     * 切开：父边的身份由 children 接替（沿父边的先后）。新长出来的子边 = 照抄父边；fused 里的（父边的一段落在早就在的边上）= 它和父边并成一条（mergeEdges，它在前）。
     * 父边随后删掉，它的值跟着清。
     */
    onSplit(parent: EdgeId, children: readonly EdgeId[], fused: ReadonlySet<EdgeId>): void;
    /** 删边：每一列里都没了。 */
    onRemove(e: EdgeId): void;
    /** 这些线段上落下的边，这一列写 1（只给布尔边列；保留名第一次写才声明）。 */
    markSegs(id: string, edges: readonly Edge[], pt: (id: number) => Pt3, segs: readonly Seg3[]): void;
    /** 只清这批删掉的边（id 不复用 → 结果 = 全量清）。 */
    pruneIds(ids: readonly EdgeId[]): void;
    private sidesOf;
    /**
     * 按事件血缘：DIVIDE 子面照抄、MERGE 照声明的并成规则取（先后 = 事件里的先后）、ABSORB 搬过去、BURST / FACE_ERASED 没了。
     * beforeMerge = 每个 MERGE 之前先调（默认背面的那一条，kernel/face-sides.ts；核心不知道它看哪一列）。
     */
    applyEvents(events: readonly FaceEvent[], beforeMerge?: (from: readonly FaceId[]) => void): void;
    /** 只清这批删掉的面；alive = 现在还在的（保 id 的事件可能删了又铸回同一个 id）。 */
    pruneFaceIds(ids: readonly FaceId[], alive: (id: FaceId) => boolean): void;
    /** 面翻了：所有挂在面的一侧的列两侧对调（不看名字）。 */
    swapSides(f: FaceId): void;
    /** 一张新面带的值（像带的 / 拷贝载荷）：面上的列写数、面的一侧的列写两侧。没写的列不动。 */
    setAllFace(f: FaceId, vals: FaceVals | undefined): void;
    /** 拷一份（全是缺省值的列不拷，和旧的两本登记处一样）。 */
    clone(): BrepColumns;
    /** 倒带 / 撤销（O1）：这几条边、这几张面在每一列上的值照 src。src 有我没有的列先声明；我有 src 没有的列 = 这几格回缺省值。 */
    restoreFrom(src: ColumnSource, E: ReadonlySet<EdgeId>, F: ReadonlySet<FaceId>): void;
    /** 差量：这几条边、这几张面在每一列上现在的值。 */
    extract(E: ReadonlySet<EdgeId>, F: ReadonlySet<FaceId>): ColumnsDelta;
    /** 快照（3.9 的顺序排成稠密数组）：边 = edgeIds 的先后；面 = faceIds；面的一侧 = 面序 × 2 + 哪一侧。这批图元上全是缺省值的列不写（2a：和旧文件一样）。 */
    toSnapshot(edgeIds: readonly EdgeId[], faceIds: readonly FaceId[]): BrepColumnSnap[] | undefined;
    /** 装载（toSnapshot 的逆）：长度不对 / 值不合声明 / 声明做不了 = fail（整份拒开，不修不猜）。 */
    static fromSnapshot(snaps: readonly BrepColumnSnap[] | undefined, edgeIds: readonly EdgeId[], faceIds: readonly FaceId[], resolve: ColumnResolver, fail: (msg: string) => never): BrepColumns;
}
type SnapLike = {
    readonly columns?: readonly BrepColumnSnap[];
};
/** 快照里叫这个名字的那一列（没有 = undefined）。 */
export declare const snapColumn: (snap: SnapLike, id: string) => BrepColumnSnap | undefined;
/** 一条布尔边列里值是 1 的边下标（快照的边序）。 */
export declare function snapEdgeFlags(snap: SnapLike, id: string): number[];
/** 第 i 张面在一列上的值：面上的列不看 side；面的一侧的列看 side（缺省 0）。没有这一列 = fallback。 */
export declare function snapFaceValue(snap: SnapLike, id: string, i: number, side?: 0 | 1, fallback?: number): number;
export {};
