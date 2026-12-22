import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import type { TruthColumn } from "../../document-model/geometry-type/index.ts";
import { type DerivedTriMesh } from "../tri-mesh/index.ts";
import { type DisplayGeometryShape } from "./index.ts";
/** 账上这样东西的表和说明写过的地方，这份做法读的有没有被写到：四张表整张换 / 加删行 / 列有增删、读的那几列（递进来的真相的列 + 标记）、表的说明。
 *  角上的列（绘制工单第 4 刀，2026-12-09）：叫的人点名要带的 UV 列是角上的任意一列，这里不知道是哪几列，所以角那张表上任何一列被写过都算（多报，不漏）。 */
export declare function boundaryTouched(truthColumns: readonly TruthColumn[]): (a: AssetTouched) => boolean;
/** 一样东西 → 交给显示的那一份（planarBrep = 线是不是平滑只看派生硬边）；读不懂 = 原因那一句。不抛：什么毛病都交回原因。 */
export declare function boundaryDisplayGeometry(tables: AttributeTables, tris: DerivedTriMesh | string, uvColumns: readonly string[], planarBrep: boolean): DisplayGeometryShape | string;
