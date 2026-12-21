// 多边形网格怎么切进三角形缓存。原构建和补算移至 boundary.ts（BRep 第 11 刀）。
// created 2026-11-28 by Claude Fable 5.2（上岸表第 10 件，原来在 src/freeform/tri-mesh-kind.ts）
// edited 2026-12-21 by GPT-6.2 Sol（Codex，型号由用户在本次会话确认）
import { readMesh } from "../../../lib/mesh/index.ts";
import { MESH_GEOMETRY_TYPE } from "../../document-model/geometry-type/index.ts";
import { ringTriangles } from "../../utilities/geometry/index.ts";
import { boundaryTriMesh } from "./boundary.ts";

export const MESH_TRI_MESH = boundaryTriMesh(
  MESH_GEOMETRY_TYPE.truthColumns,
  readMesh,
  () => (_face, points, count, _holes, out, normal) => ringTriangles(points, count, out, normal),
  "meters",
);
