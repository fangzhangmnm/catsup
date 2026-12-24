// planar_brep 的三角形来自存着的平面与逐圈读取的角。
// GPT-6.2 Sol（Codex，型号由用户在本次会话确认）· 2026-12-21
import { readPlanarBrepRings } from "../../../lib/mesh/index.ts";
import { PLANAR_BREP_GEOMETRY_TYPE } from "../../document-model/geometry-type/index.ts";
import { planarFaceTriangles } from "../../utilities/geometry/index.ts";
import { boundaryTriMesh } from "./boundary.ts";

/** 和切三角形不相干的真相列：翻面、换组、设轴都不重切（数据契约第二节末尾）。没列在这里的真相列一律当成要读的。edited 2026-12-24 by Claude Code（BRep 第 27 刀） */
const NOT_READ: ReadonlySet<string> = new Set(["face.front_clockwise", "point.group", "group.axes"]);

export const PLANAR_BREP_TRI_MESH = boundaryTriMesh(
  PLANAR_BREP_GEOMETRY_TYPE.truthColumns.filter((c) => !NOT_READ.has(`${c.domain}.${c.column}`)),
  readPlanarBrepRings,
  (geo) => {
    const plane = geo.column("face", "plane");
    return (face, points, count, holes, out, normal) => planarFaceTriangles(points, count, holes, plane, 9 * face, out, normal);
  },
  "grid",
);
