// planar_brep 交出去的「交给显示的三角形和线」的做法。算法和 mesh 共用，在 ./boundary.ts。
// 「读的表有没有被写到」和读的 property 用 mesh 的那两份（src/app/geometry-readings.ts）：这份做法不直接读 face.plane，平面变了由三角形的缓存报。
// created 2026-12-21 by Claude Code（BRep 第 25 刀；出口是第 12 刀写的，原来在 from-mesh.ts 里）
import { boundaryDisplayGeometry } from "./boundary.ts";
import type { DisplayGeometryFrom } from "./index.ts";

export const PLANAR_BREP_DISPLAY_GEOMETRY: DisplayGeometryFrom = (tables, tris, _properties, uvColumns) => boundaryDisplayGeometry(tables, tris, uvColumns, true);
