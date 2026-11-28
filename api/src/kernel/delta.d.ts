import type { Vertex, Edge, VertexId, EdgeId, FaceId } from "./topology.ts";
import type { Face } from "./face-lifecycle.ts";
import type { PlaneRec, PlaneId } from "./planes.ts";
import type { Curve, CurveId } from "./curves.ts";
import type { ColumnDef } from "../attr/column-def.ts";
import type { ColumnSource, ColumnsDelta } from "./columns.ts";
export interface TouchedIds {
    readonly V: Set<VertexId>;
    readonly E: Set<EdgeId>;
    readonly F: Set<FaceId>;
    readonly P: Set<PlaneId>;
    readonly C: Set<CurveId>;
}
export interface KernelDelta {
    readonly ids: TouchedIds;
    readonly verts: Map<VertexId, Vertex | null>;
    readonly edges: Map<EdgeId, Edge | null>;
    readonly faces: Map<FaceId, Face | null>;
    readonly planes: Map<PlaneId, PlaneRec | null>;
    readonly curves: Map<CurveId, Curve | null>;
    readonly curveOfEdge: Map<EdgeId, CurveId | null>;
    /** 列：这几条边、这几张面在每一列上那一刻的值（键 = 边号、面号、面号 × 2 + 哪一侧；kernel/columns.ts）。 */
    readonly columns: ColumnsDelta;
    readonly nextVertexId: number;
    readonly nextEdgeId: number;
    readonly nextFaceId: number;
    readonly nextPlaneId: number;
    readonly nextCurveId: number;
    readonly removedEdges: readonly EdgeId[];
    readonly removedFaces: readonly FaceId[];
    readonly planeBucketWidth: number;
    readonly planePending: readonly PlaneRec[];
    /** 事件日志长度（撤销 / 倒带截回）。 */
    readonly events: number;
}
/** 字节估计（配额用；量纲：字节；常数是对象图的量级，不求准）。 */
export declare function deltaBytes(d: KernelDelta): number;
/** 让差量长成各表 restoreFrom 要的「来源」样子。 */
export declare class DeltaSource implements ColumnSource {
    readonly d: KernelDelta;
    constructor(d: KernelDelta);
    vertexOrNull(id: VertexId): Vertex | null;
    edgeOrNull(id: EdgeId): Edge | null;
    get nextVertexId(): number;
    get nextEdgeId(): number;
    removedEdges(): readonly EdgeId[];
    face(id: FaceId): Face | null;
    get nextFaceId(): number;
    removedFaces(): readonly FaceId[];
    planeOrNull(id: PlaneId): PlaneRec | null;
    get nextPlaneId(): number;
    get bucketWidth(): number;
    pendingRecs(): readonly PlaneRec[];
    curve(id: CurveId): Curve | null;
    curveOf(e: EdgeId): CurveId | undefined;
    get nextCurveId(): number;
    columnDefs(): readonly ColumnDef[];
    /** 那一刻的值（没抽到的键 = 缺省值；差量里没有这一列 = 程序错误，restoreFrom 只问差量里有的列）。 */
    columnValue(id: string, key: number): number;
}
