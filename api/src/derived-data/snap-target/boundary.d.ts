import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { type DerivedTriMesh } from "../tri-mesh/index.ts";
import { type SnapTarget } from "./index.ts";
/** 账上这样东西写过的地方，这份做法读的有没有被写到（上岸表第 78 件，2026-11-29 Claude Fable 5.2）。表的说明写过、三张表整张换 / 加删行 / 列有增删也算。 */
export declare function boundaryTouched(a: AssetTouched, planarBrep: boolean): boolean;
/** 表和三角形的缓存 → 吸附对象。planarBrep = 平面读存着的那一列、按派生硬边分软边。 */
export declare function boundarySnapTarget(geo: AttributeTables, tm: DerivedTriMesh, planarBrep: boolean): Omit<SnapTarget, "asset" | "motion">;
