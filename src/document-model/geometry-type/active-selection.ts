// 两种几何共用的活动选择表和校验。
// GPT-6.2 Sol（Codex，型号由用户在本次会话确认）· 2026-12-21
import type { AssetChange, AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { ColumnSpec } from "../undo/index.ts";
import { live } from "./boundary-tables.ts";

/** Active Selection 的住处（上岸表第 126 件）：内置的表 active，三列各指着点、边、面。声明只在这里；建表的人（选择系统、自由建模的胶水）来拿。 */
const activeColumn = (of: "point" | "edge" | "face"): ColumnSpec => Object.freeze({ name: of, type: "index", of, default_value: Object.freeze([-1]) });
export const ACTIVE_SELECTION_TABLE = Object.freeze({ domain: "active", columns: Object.freeze([activeColumn("point"), activeColumn("edge"), activeColumn("face")]), rows: 1 });
const ACTIVE = ACTIVE_SELECTION_TABLE.domain, ACTIVE_KINDS = ["point", "edge", "face"] as const;
/** Active Selection 指着的那一个：哪一种图元、哪一行。 */
export interface ActiveSelection { readonly domain: "point" | "edge" | "face"; readonly row: number }
/** 读这个定义的 Active Selection；没有（没有这张表、没有行、三格都是 −1）= null。不查规矩（规矩在每条命令之后查过）；一条命令当中两格有值时交回头一格。 */
export function activeSelectionOf(r: AssetReader, g: Guid): ActiveSelection | null {
  const t = r.table(g, ACTIVE);
  if (!t) return null;
  for (let row = 0; row < t.end; row++) {
    if (!t.alive(row)) continue;
    for (const spec of t.columns()) {
      const d = ACTIVE_KINDS.find((k) => k === spec.name);
      if (!d) continue;
      const x = t.column(d)[row];
      if (x !== -1) return { domain: d, row: x };
    }
    return null;
  }
  return null;
}
/** 这一步动没动过会让 Active Selection 的三条不成立的地方：active 表、点 / 边 / 面的 selected 列。 */
function activeTouched(a: AssetChange): boolean {
  if (a.tables.has(ACTIVE) || a.tablesAdded.includes(ACTIVE)) return true;
  for (const d of ACTIVE_KINDS) {
    if (a.tablesAdded.includes(d)) return true;
    const tc = a.tables.get(d);
    if (tc && (tc.columns.includes("selected") || tc.columnsAdded.includes("selected") || tc.columnsRemoved.includes("selected"))) return true;
  }
  return false;
}
/** Active Selection 的三条。a = null 整份查（也只是一行一格）。 */
export function activeProblem(r: AssetReader, g: Guid, a: AssetChange | null): string | null {
  const t = r.table(g, ACTIVE);
  if (!t || (a !== null && !activeTouched(a))) return null;
  for (const spec of t.columns()) {
    const d = ACTIVE_KINDS.find((k) => k === spec.name);
    if (d && (spec.type !== "index" || spec.of !== d || (spec.tuple_size ?? 1) !== 1)) return `${ACTIVE}.${d} is not a row-number column of ${d}`;
  }
  if (t.count > 1) return `${ACTIVE} has ${t.count} rows, it holds at most one`;
  let at: string | null = null;
  for (let row = 0; row < t.end; row++) {
    if (!t.alive(row)) continue;
    for (const d of ACTIVE_KINDS) {
      if (!t.columns().some((c) => c.name === d)) continue;
      const x = t.column(d)[row], T = r.table(g, d);
      if (x === -1) continue;
      if (at !== null) return `${ACTIVE} points at ${at} and at a ${d}, it points at one element at most`;
      at = `${d} ${x}`;
      if (!T || !live(T, T.end, x)) continue;   // 指着不在的行归工件自带的规矩 index
      if (!T.columns().some((c) => c.name === "selected") || T.column("selected")[x] !== 1) return `${ACTIVE} points at ${d} ${x}, which is not selected`;
    }
  }
  return null;
}
