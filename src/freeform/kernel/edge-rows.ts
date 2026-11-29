// src/freeform/kernel/edge-rows.ts —— 边表自己的三条规矩：每条活着的边有两头；两头是两个不同的活着的点；一对点最多一行边。
// created 2026-11-29 by Claude Fable 5.2（上岸表第 95 件）。
// 归自由建模的编辑引擎（user 11-29：「边表自己的三条规矩 归管自由建模的的编辑引擎，它应该是这个几何的专家。以后别的要用可以和他共同成立一个中间服务」）：
//   靠这三条的只有底座（按一对点找边拿第一行，默认两步之间只有一行）；写的时候由底座的动作保证，一条命令当中可以暂时不成立。
//   这里只是「两步之间成不成立」的查法：不拦落定，产品里现在没有人叫；开发时公共乱走每一步叫它对账。
//   读网格的人（lib/mesh 的 readMesh、三角形的缓存、吸附对象、显示）用不到这三条，不查。别家以后要用 = 先和 user 说，立中间服务，不直接 import 这里。
// 原来这三条在「进编辑态时从真相建 corner.edge」的地方顺手查（src/freeform/adjacency.ts，已删）。
import type { MeshTables } from "../../../lib/mesh/index.ts";

/** 都成立 = null；不成立 = 原因（点名哪一行）。没有边表 = null。不抛。一趟随边数。 */
export function edgeRowsProblem(t: MeshTables): string | null {
  try {
    if (!t.domains().includes("edge")) return null;
    const info = t.columns("edge").find((c) => c.name === "point");
    if (!info || info.width !== 2 || info.of !== "point") return "no edge.point";
    const nP = t.rows("point"), nE = t.rows("edge"), ep = t.column("edge", "point"), eph = t.has("edge", "point");
    const ok = (p: number): boolean => Number.isInteger(p) && p >= 0 && p < nP && t.alive("point", p);
    const pair = new Map<number, number>();
    for (let e = 0; e < nE; e++) {
      if (!t.alive("edge", e)) continue;
      if (eph && eph[e] === 0) return `edge ${e} has no endpoints`;
      const a = ep[2 * e], b = ep[2 * e + 1];
      if (!ok(a) || !ok(b)) return `edge ${e} has an endpoint that is not a live point`;
      if (a === b) return `edge ${e} goes from point ${a} to itself`;
      const key = a < b ? a * nP + b : b * nP + a, was = pair.get(key);
      if (was !== undefined) return `points ${Math.min(a, b)} and ${Math.max(a, b)} have two edge rows (${was} and ${e})`;
      pair.set(key, e);
    }
    return null;
  } catch (e) { return `internal: ${e instanceof Error ? e.message : String(e)}`; }
}
