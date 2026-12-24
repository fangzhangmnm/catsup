// planar_brep 的几何类型登记（BRep 工单第 9 刀，数据契约第二、四节）。
// GPT-6.2 Sol（Codex，型号由用户在本次会话确认）· 2026-12-21
// edited 2026-12-24 by Claude Code（BRep 第 27 刀）：登记 face.front_clockwise、point.group、group.axes（第 26 刀定的）；多一条规矩「同一张面的不同圈不共点」。
import { version } from "../../backward-compatibility/index.ts";
import { unitEntry } from "../../utilities/units/index.ts";
import type { AssetChange, AssetReader, CellsBefore, Guid } from "../asset-workpiece/index.ts";
import type { ArrayTable } from "../undo/index.ts";
import { ACTIVE_SELECTION_TABLE, activeProblem } from "./active-selection.ts";
import { cornerProblem, edgeProblem, live, openBoundaryTables, touchedRows, type BoundaryTables } from "./boundary-tables.ts";
import type { GeometryTypeEntry, TruthColumn } from "./index.ts";
import { inheritanceProblemOf, MESH_GEOMETRY_TYPE, meshDefaultInheritance } from "./mesh.ts";

/** 第 13 刀试行的格和容差。容差、范围以格为单位；文件里只写格的单位。 */
export const PLANAR_BREP_GRID = Object.freeze({
  metersPerGrid: 1e-6,
  planeTolerance: 10,
  snapRadius: 20,
  coordinateLimit: 4_503_599_627_370_496,   // 2⁵² 格
});
const GRID_UNIT = `${PLANAR_BREP_GRID.metersPerGrid.toExponential()} m`;
if (unitEntry(GRID_UNIT)?.quantity !== "length") throw new Error(`planar_brep: grid unit ${GRID_UNIT} is not registered`);
if (PLANAR_BREP_GRID.planeTolerance < 6 || PLANAR_BREP_GRID.snapRadius < 2 * PLANAR_BREP_GRID.planeTolerance) {
  throw new Error("planar_brep: tolerance must be at least 6 grid units and radius at least twice the tolerance");
}

const TRUTH: readonly TruthColumn[] = Object.freeze([
  ...MESH_GEOMETRY_TYPE.truthColumns.map((c) => c.domain === "point" ? Object.freeze({ ...c, newUnit: GRID_UNIT }) : c),
  Object.freeze({ domain: "face", column: "plane", type: "float_with_unit", tuple_size: 9, quantity: "length", newUnit: GRID_UNIT, default_value: [0, 0, 0, 0, 0, 0, 0, 0, 0] } as const),
  Object.freeze({ domain: "hole", column: "face", type: "index", tuple_size: 1, of: "face", default_value: [-1] } as const),
  Object.freeze({ domain: "hole", column: "corner", type: "index", tuple_size: 1, of: "corner", default_value: [-1] } as const),
  // 第 26 刀定的三列，意思和谁来写 = 数据契约第二节末尾。值合不合几何（两头同组、三个位置不共线……）归结算机的自检，这里不查。
  // 从正面看，外圈是顺时针 = 1
  Object.freeze({ domain: "face", column: "front_clockwise", type: "bool", tuple_size: 1, default_value: [0] } as const),
  // 属于哪个组，−1 = 散几何
  Object.freeze({ domain: "point", column: "group", type: "index", tuple_size: 1, of: "group", default_value: [-1] } as const),
  // 组的绘图轴：三根轴的交点、+X 轴上一点、XY 平面里 +Y 那一侧一点。不强制整数。默认 = 定义坐标轴
  Object.freeze({ domain: "group", column: "axes", type: "float_with_unit", tuple_size: 9, quantity: "length", newUnit: GRID_UNIT, default_value: [0, 0, 0, 1, 0, 0, 0, 1, 0] } as const),
]);
const BUILTIN_NAMES = new Set(["selected", "smooth", "auxiliary", "hidden"]);
const BUILTIN = Object.freeze(MESH_GEOMETRY_TYPE.builtinColumns!.filter(({ spec }) => BUILTIN_NAMES.has(spec.name)));

function* liveRows(t: ArrayTable): Iterable<number> {
  for (let row = 0; row < t.end; row++) if (t.alive(row)) yield row;
}

function coordinateProblem(t: ArrayTable, domain: string, column: string, width: number, rows: Iterable<number>): string | null {
  const values = t.column(column);
  for (const row of rows) {
    for (let i = 0; i < width; i++) {
      const x = values[row * width + i];
      if (!Number.isInteger(x)) return `${domain} ${row}: ${column}[${i}] ${x} is not an integer grid coordinate`;
      const excess = Math.abs(x) - PLANAR_BREP_GRID.coordinateLimit;
      if (excess > 0) return `${domain} ${row}: ${column}[${i}] ${x} exceeds the grid limit by ${excess}`;
    }
  }
  return null;
}

function ownerProblem(m: BoundaryTables, holes: ArrayTable, domain: "face" | "hole", row: number, corner: number): string | null {
  if (!live(m.C, m.nC, corner)) return `${domain} ${row}: its first corner ${corner} is not a live corner`;
  if (domain === "hole") {
    const face = holes.column("face")[row];
    if (!live(m.F, m.nF, face)) return `hole ${row}: its face ${face} is not a live face`;
  }
  return null;
}

/** 每个活角在恰好一圈里，每圈一个主人。桥和缝允许重复经过点和边，角仍各占一行。 */
function checkRings(m: BoundaryTables, starts: Iterable<number>, mark: (corner: number) => boolean, owners: (corner: number) => number): string | null {
  for (const start of starts) {
    if (mark(start)) continue;
    let c = start, size = 0, count = 0;
    do {
      const problem = cornerProblem(m, c);
      if (problem) return problem;
      size++;
      count += owners(c);
      c = m.cn[c];
      if (c !== start && mark(c)) return `corner ${start}: following next from it does not come back to it`;
    } while (c !== start);
    if (size < 3) return `ring from corner ${start} has ${size} corners, expected at least 3`;
    if (count !== 1) return `ring from corner ${start} has ${count} owners, expected one`;
  }
  return null;
}

const sharedPoint = (face: number, point: number): string => `face ${face}: point ${point} is on two of its rings`;

/** 【试行】同一张面的不同圈不共点（工单第三段第 4 条，user 2026-12-22：「先 tentative」）；共点的写成一圈，一圈经过同一个点两次照许。整份查：有洞的面逐张走完它的几圈。 */
function sharedPointAll(m: BoundaryTables, holes: ArrayTable): string | null {
  const faces = holes.column("face"), corners = holes.column("corner"), rings = new Map<number, number[]>();
  for (const h of liveRows(holes)) {
    const f = faces[h], starts = rings.get(f);
    if (starts) starts.push(corners[h]); else rings.set(f, [m.fc[f], corners[h]]);
  }
  for (const [f, starts] of rings) {
    const ringOf = new Map<number, number>();
    for (const start of starts) {
      let c = start;
      do {
        const p = m.cp[c], was = ringOf.get(p);
        if (was !== undefined && was !== start) return sharedPoint(f, p);
        ringOf.set(p, start);
        c = m.cn[c];
      } while (c !== start);
    }
  }
  return null;
}

/** 同一条规矩，只看碰过的圈：圈上每个点，经过它的别的圈是不是同一张面的。不走这张面别的洞——墙上多开一扇窗，不跟着已有的窗数涨。
 *  叫的时候每一圈都已经走得回起点、正好一个主人（starts 上的刚查过，别的是上一条命令留下的）。 */
function sharedPointTouched(m: BoundaryTables, holes: ArrayTable, starts: Iterable<number>, refs: (domain: string, row: number, fromDomain: string, fromColumn: string) => number[]): string | null {
  if (!holes.count) return null;
  interface Ring { face: number; outer: boolean }
  const faces = holes.column("face"), ringOf = new Map<number, Ring>(), done = new Set<Ring>();
  const ringAt = (start: number): Ring => {
    const known = ringOf.get(start);
    if (known) return known;
    const ring: Ring = { face: -1, outer: false };
    let c = start;
    do {
      ringOf.set(c, ring);
      for (const f of refs("corner", c, "face", "corner")) { ring.face = f; ring.outer = true; }
      for (const h of refs("corner", c, "hole", "corner")) ring.face = faces[h];
      c = m.cn[c];
    } while (c !== start);
    return ring;
  };
  for (const start of starts) {
    const ring = ringAt(start);
    if (done.has(ring)) continue;
    done.add(ring);
    if (ring.outer && !refs("face", ring.face, "hole", "face").length) continue;   // 没有洞的面只有一圈
    let c = start;
    do {
      const p = m.cp[c];
      for (const other of refs("point", p, "corner", "point")) {
        const there = ringAt(other);
        if (there !== ring && there.face === ring.face) return sharedPoint(ring.face, p);
      }
      c = m.cn[c];
    } while (c !== start);
  }
  return null;
}

function checkAll(m: BoundaryTables, holes: ArrayTable): string | null {
  const coordinates = coordinateProblem(m.P, "point", "position", 3, liveRows(m.P))
    ?? coordinateProblem(m.F, "face", "plane", 9, liveRows(m.F));
  if (coordinates) return coordinates;

  const edges = new Map<string, number>();
  for (const e of liveRows(m.E)) {
    const problem = edgeProblem(m, e);
    if (problem) return problem;
    const p = m.ep[2 * e], q = m.ep[2 * e + 1];
    const key = p < q ? `${p}:${q}` : `${q}:${p}`;
    const other = edges.get(key);
    if (other !== undefined) return `points ${p} and ${q} have two edge rows (${other} and ${e})`;
    edges.set(key, e);
  }

  const owners = new Map<number, number>();
  for (const [domain, table] of [["face", m.F], ["hole", holes]] as const) {
    const corners = table.column("corner");
    for (const row of liveRows(table)) {
      const corner = corners[row];
      const problem = ownerProblem(m, holes, domain, row, corner);
      if (problem) return problem;
      owners.set(corner, (owners.get(corner) ?? 0) + 1);
    }
  }
  const visited = new Uint8Array(m.nC);
  return checkRings(m, liveRows(m.C), (c) => {
    if (visited[c]) return true;
    visited[c] = 1;
    return false;
  }, (c) => owners.get(c) ?? 0) ?? sharedPointAll(m, holes);
}

function checkTouched(
  r: AssetReader, g: Guid, m: BoundaryTables, holes: ArrayTable, a: AssetChange,
  before: ((domain: string, column: string) => CellsBefore | null) | undefined,
): string | null {
  const points = touchedRows(m.P, m.nP, a.tables.get("point"), ["position"]);
  const planes = touchedRows(m.F, m.nF, a.tables.get("face"), ["plane"]);
  const coordinates = coordinateProblem(m.P, "point", "position", 3, points)
    ?? coordinateProblem(m.F, "face", "plane", 9, planes);
  if (coordinates) return coordinates;

  const refs = (domain: string, row: number, fromDomain: string, fromColumn: string): number[] => {
    const found: number[] = [];
    r.referrers(g, domain, row, (d, c, from) => { if (d === fromDomain && c === fromColumn) found.push(from); });
    return found;
  };
  const corners = touchedRows(m.C, m.nC, a.tables.get("corner"), ["point", "next", "edge"]);
  const starts = new Set(corners);
  const checkCorners = new Set(corners);

  for (const e of touchedRows(m.E, m.nE, a.tables.get("edge"), ["point"])) {
    const problem = edgeProblem(m, e);
    if (problem) return problem;
    const p = m.ep[2 * e], q = m.ep[2 * e + 1];
    for (const other of refs("point", p, "edge", "point")) {
      if (other === e) continue;
      const x = m.ep[2 * other], y = m.ep[2 * other + 1];
      if ((x === p && y === q) || (x === q && y === p)) return `points ${p} and ${q} have two edge rows (${other} and ${e})`;
    }
    for (const c of refs("edge", e, "corner", "edge")) checkCorners.add(c);
  }

  // 从已过规矩的一份出发，只有新写的 next 可能造成第二个前驱。
  // 活角上的 next 仍是单射才会全落在环上。容器先拦指向已删行的引用。
  for (const c of corners) {
    const next = m.cn[c];
    if (!live(m.C, m.nC, next)) return `corner ${c}: its next ${next} is not a live corner`;
    const predecessors = refs("corner", next, "corner", "next");
    if (predecessors.length !== 1) return `corner ${next} is the next of ${predecessors.length} corners`;
    for (const prev of refs("corner", c, "corner", "next")) checkCorners.add(prev);
  }
  for (const c of checkCorners) {
    const problem = cornerProblem(m, c);
    if (problem) return problem;
  }

  for (const [domain, table] of [["face", m.F], ["hole", holes]] as const) {
    const change = a.tables.get(domain);
    if (!change) continue;
    const ownerCorners = table.column("corner");
    for (const row of touchedRows(table, table.end, change, domain === "face" ? ["corner"] : ["corner", "face"])) {
      const c = ownerCorners[row];
      const problem = ownerProblem(m, holes, domain, row, c);
      if (problem) return problem;
      starts.add(c);
    }
    // 主人搬走或被删除时，旧圈可能还活着。
    if (change.columns.includes("corner") || change.removed.length) {
      if (!before) return checkAll(m, holes);
      const old = before(domain, "corner");
      if (old) for (let i = 0; i < old.rows.length; i++) {
        const c = old.values[i];
        if (live(m.C, m.nC, c)) starts.add(c);
      }
    }
    for (const row of change.removed) {
      const c = ownerCorners[row];
      if (live(m.C, m.nC, c)) starts.add(c);
    }
  }

  const visited = new Set<number>();
  return checkRings(m, starts, (c) => {
    if (visited.has(c)) return true;
    visited.add(c);
    return false;
  }, (c) => refs("corner", c, "face", "corner").length + refs("corner", c, "hole", "corner").length)
    ?? sharedPointTouched(m, holes, starts, refs);
}

export const PLANAR_BREP_GEOMETRY_TYPE: GeometryTypeEntry = Object.freeze({
  name: "planar_brep",
  version: version(2, 0, 0),
  truthColumns: TRUTH,
  builtinColumns: BUILTIN,
  builtinTables: Object.freeze([ACTIVE_SELECTION_TABLE]),
  defaultInheritance: meshDefaultInheritance,
  check(r: AssetReader, g: Guid, a: AssetChange | null, before?: (domain: string, column: string) => CellsBefore | null): string | null {
    const attributes = inheritanceProblemOf(r, g, a, PLANAR_BREP_GEOMETRY_TYPE) ?? activeProblem(r, g, a);
    if (attributes) return attributes;
    const m = openBoundaryTables(r, g), holes = r.table(g, "hole")!;
    for (const [domain, column, table] of [["point", "position", m.P], ["face", "plane", m.F]] as const) {
      const spec = table.columns().find((c) => c.name === column)!;
      if (spec.unit !== GRID_UNIT) return `${domain}.${column}: expected grid unit ${GRID_UNIT}`;
    }
    // 整表或真相列被替换，没有可依赖的旧行账。
    if (a === null || TRUTH.some(({ domain, column }) => a.tablesAdded.includes(domain) || a.tablesRemoved.includes(domain)
        || a.tables.get(domain)?.columnsAdded.includes(column) || a.tables.get(domain)?.columnsRemoved.includes(column))) return checkAll(m, holes);
    return checkTouched(r, g, m, holes, a, before);
  },
});
