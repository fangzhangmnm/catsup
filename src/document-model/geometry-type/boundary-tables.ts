// mesh 和 planar_brep 的点、边、角、面共用的表读法和引用校验。
// GPT-6.2 Sol（Codex，型号由用户在本次会话确认）· 2026-12-21
import type { AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { ArrayTable, ReadonlyNumbers, TableChanges } from "../undo/index.ts";

/** 四张表和要读的几列，读一次。 */
export interface BoundaryTables {
  readonly P: ArrayTable; readonly C: ArrayTable; readonly F: ArrayTable; readonly E: ArrayTable;
  readonly nP: number; readonly nC: number; readonly nF: number; readonly nE: number;
  readonly cp: ReadonlyNumbers; readonly cn: ReadonlyNumbers; readonly ce: ReadonlyNumbers; readonly fc: ReadonlyNumbers; readonly ep: ReadonlyNumbers;
}
export function openBoundaryTables(r: AssetReader, g: Guid): BoundaryTables {
  const P = r.table(g, "point")!, C = r.table(g, "corner")!, F = r.table(g, "face")!, E = r.table(g, "edge")!;
  return {
    P, C, F, E, nP: P.end, nC: C.end, nF: F.end, nE: E.end,
    cp: C.column("point"), cn: C.column("next"), ce: C.column("edge"), fc: F.column("corner"), ep: E.column("point"),
  };
}
export const live = (t: ArrayTable, n: number, row: number): boolean => Number.isInteger(row) && row >= 0 && row < n && t.alive(row);

/** 一条活着的边自己：有两头、两头是两个不同的活着的点（−1 不是活着的点）。 */
export function edgeProblem(m: BoundaryTables, e: number): string | null {
  const a = m.ep[2 * e], b = m.ep[2 * e + 1];
  if (!live(m.P, m.nP, a) || !live(m.P, m.nP, b)) return `edge ${e} has an endpoint that is not a live point`;
  if (a === b) return `edge ${e} goes from point ${a} to itself`;
  return null;
}
/** 一个活着的角自己：三格都有，点、下一个角、边都活着；边的两头正是这个角的点和下一个角的点。 */
export function cornerProblem(m: BoundaryTables, c: number): string | null {
  const p = m.cp[c], n = m.cn[c], e = m.ce[c];
  if (!live(m.P, m.nP, p)) return `corner ${c} points at point ${p}, which is not a live point`;
  if (!live(m.C, m.nC, n)) return `corner ${c}: its next ${n} is not a live corner`;
  if (!live(m.E, m.nE, e)) return `corner ${c}: its edge ${e} is not a live edge`;
  const q = m.cp[n], a = m.ep[2 * e], b = m.ep[2 * e + 1];
  if (!((a === p && b === q) || (a === q && b === p))) return `corner ${c}: its edge ${e} goes between points ${a} and ${b}, not ${p} and ${q}`;
  return null;
}

/** 这一步里这张表写过、加过的活着的行（cols = 只在这几列里有写过的、或者加过行时才算；都没有 = 空）。 */
export function touchedRows(t: ArrayTable, n: number, tc: TableChanges | undefined, cols: readonly string[]): number[] {
  if (!tc || (!tc.added.length && !cols.some((c) => tc.columns.includes(c)))) return [];
  const s = new Set<number>();
  for (const r of tc.rows) if (live(t, n, r)) s.add(r);
  for (const r of tc.added) if (live(t, n, r)) s.add(r);
  return [...s].sort((a, b) => a - b);
}
