import type { MeshTables } from "../../../lib/mesh/index.ts";
/** 都成立 = null；不成立 = 原因（点名哪一行）。没有边表 = null。不抛。一趟随边数。 */
export declare function edgeRowsProblem(t: MeshTables): string | null;
