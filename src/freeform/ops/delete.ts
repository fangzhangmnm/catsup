// src/freeform/ops/delete.ts —— 删（不溶解；mesh.deleteElements 的几何那一段）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十六刀「几何引擎收窄·上」）：从 src/freeform/commands.ts 的 deleteRule 原样搬来（判法一个字没改）。
import type { EditMesh } from "../kernel/edit-mesh.ts";

/**
 * 删（不溶解）：照老的 src/mesh/ops/delete.ts deleteSelection 原样搬——先删面、再删边、再删点：
 *   删面 = 面一起删；面上的边没有面走了就删（老内核 removeFace 的规矩：挂过面的边不是裸线）；面上的点没有边、没有面了就删。
 *   删边 = 走这条边的面一起删（照上一条，连带的边一起）、这条边删；两头的点和那些面上的点孤立了就删。
 *   删点 = 连着它的边（有行的和面上推出来的）照上一条删，再删点。
 *   和老的差一处（老毛病，不带过来，报统筹）：老的删边只查两头的点，被一起删掉的面上别的点会孤零零地留下；这里一起查。
 */
export function deleteElements(A: EditMesh, faces: readonly number[], edges: readonly number[], points: readonly number[]): void {
  const dropFaces = (fs: readonly number[]): number[] => {
    const live = [...new Set(fs)].filter((f) => A.faceAlive(f)).sort((x, y) => x - y);
    if (!live.length) return [];
    const pairs: [number, number][] = [], pts = new Set<number>();
    for (const f of live) { const r = A.ringPoints(f); for (let i = 0; i < r.length; i++) { pairs.push([r[i], r[(i + 1) % r.length]]); pts.add(r[i]); } }
    A.deleteFaces(live);
    const orphan = new Set<number>();
    for (const [a, b] of pairs) if (!A.facesOnPair(a, b).length) for (const e of A.edgeRowsOfPair(a, b)) orphan.add(e);
    A.deleteEdges([...orphan]);
    return [...pts];
  };
  const dropLonely = (ps: Iterable<number>): void => { A.deletePoints([...new Set(ps)].filter((p) => A.pointAlive(p) && !A.pointUsed(p))); };
  const dropPairs = (pairs: readonly (readonly [number, number])[]): void => {
    const fs: number[] = [], ends: number[] = [];
    for (const [a, b] of pairs) { fs.push(...A.facesOnPair(a, b)); ends.push(a, b); }
    const pts = dropFaces(fs);
    const rows = new Set<number>();
    for (const [a, b] of pairs) for (const e of A.edgeRowsOfPair(a, b)) rows.add(e);
    A.deleteEdges([...rows]);
    dropLonely([...ends, ...pts]);
  };
  if (faces.length) dropLonely(dropFaces(faces));
  const es = edges.filter((e) => A.edgeAlive(e));
  if (es.length) dropPairs(es.map((e) => A.edgePoints(e)));
  const vs = points.filter((p) => A.pointAlive(p));
  if (vs.length) {
    const pairs = new Map<string, [number, number]>();
    const put = (a: number, b: number) => pairs.set(a < b ? `${a},${b}` : `${b},${a}`, [a, b]);
    for (const v of vs) {
      for (const e of A.edgesOfPoint(v)) { const [a, b] = A.edgePoints(e); put(a, b); }
      for (const f of A.facesOfPoint(v)) { const r = A.ringPoints(f), i = r.indexOf(v), n = r.length; put(v, r[(i + 1) % n]); put(r[(i + n - 1) % n], v); }
    }
    dropPairs([...pairs.values()]);
    A.deletePoints(vs.filter((v) => A.pointAlive(v)));
  }
}
