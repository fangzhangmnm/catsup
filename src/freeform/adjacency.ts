// src/freeform/adjacency.ts —— 网格体的派生列：从真相从头建、拍照（第 62 刀起；2026-11-28 九列变一列）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）；edited 2026-11-28 by Claude Opus 5.5（九列变一列，user 11-27「只留一列 行」）。
//   · 只剩一列：corner.edge（这个角起头的那条边）。一条命令当中同一对点上可以暂时有两行边，按点找不准，所以留着。
//   · 原来的另外八列（点上的边、边绕点的圈、边上的角、角绕边的圈、上一个角、角属于哪张面）退场：
//     那些问题都问元婴的反查（AssetReader.referrers：谁的 点、边、角、面表里哪一格指着这一行）。
// 这一列是 derivedEditTime 列：不写进文件；进编辑态时从真相建（buildAdjacency），之后由底座的写口维护。
// 两条规矩在从头建时一起查：面上的每条边都有边的行；一对点最多一行边。不过 = 交回原因（这样东西读不懂，一列都不装）。
import type { AssetReader, AssetWriter, Guid, DerivedEditTimeCells, DerivedEditTimeSpec } from "../../lib/asset-workpiece/index.ts";
import type { ColumnInit, Json, WritePass } from "../../lib/undo/index.ts";
import { meshTablesOf, readMesh } from "../../lib/mesh/index.ts";

/** derivedEditTime 列："<domain>.<列名>"（工件的 derivedEditTime 登记用）。 */
export const ADJACENCY_COLUMNS: readonly string[] = Object.freeze(["corner.edge"]);
/** 每一列的样子（可以空着的行号列：填洞改号跟着改）。 */
export const ADJACENCY_SPECS = Object.freeze({
  point: Object.freeze([] as { readonly name: string; readonly type: "index"; readonly of: string; readonly width: number; readonly optional: true }[]),
  edge: Object.freeze([] as { readonly name: string; readonly type: "index"; readonly of: string; readonly width: number; readonly optional: true }[]),
  corner: Object.freeze([{ name: "edge", type: "index" as const, of: "edge", width: 1, optional: true as const, excludedInUndoHistory: true as const }]),   // 不进撤销记录（派生的）
});

/** 从真相从头建派生列（现在只有 corner.edge）。一张几何的表（点 / 边 / 角 / 面）都没有 = null（这一样没有这几列：根、空网格）。读不懂、违反两条新规矩 = 交回原因。
 *  缺的表 = 那一种图元零行（统筹 11-27 定，第 62 刀第 5 步）：只交在的表的列；只有点、只有点和边 = 读得懂；有面却没有角表 / 边表 = 照现成的规矩读不懂。
 *  只看表，不看 definition_type：派生列是表的事，跟着一个 JSON 属性变的话，属性改了列不会跟着走（随机走里有：几何放在不是 mesh 的定义上）。
 *  对什么样的真相都不抛（统筹 11-27：打开时直接叫它，抛了整份文件开不了）：先查列在不在、号在不在范围里，最外面再兜一层。 */
export function buildAdjacency(r: AssetReader, g: Guid): Readonly<Record<string, readonly ColumnInit[]>> | string | null {
  try {
    return build(r, g);
  } catch (e) {
    return `adjacency could not be worked out: ${e instanceof Error ? e.message : String(e)}`;
  }
}
function build(r: AssetReader, g: Guid): Readonly<Record<string, readonly ColumnInit[]>> | string | null {
  const P = r.table(g, "point"), E = r.table(g, "edge"), C = r.table(g, "corner"), F = r.table(g, "face");
  if (!P && !E && !C && !F) return null;
  for (const [t, d, cols] of [[P, "point", ["position"]], [E, "edge", ["point"]], [C, "corner", ["point", "next"]], [F, "face", ["corner"]]] as const) {
    if (!t) continue;   // 缺的表 = 那一种零行
    for (const c of cols) if (!t.columns().some((x) => x.name === c)) return `${d}.${c} is missing`;
  }
  // 有活着的角或面才有环可读（这时六列都得在，缺表 = readMesh 说哪一列没有）；只有点 / 点和边 = 没有环，点的单位照同一条规矩查
  const anyLive = (t: typeof P): boolean => { if (!t) return false; for (let x = 0; x < t.end; x++) if (t.alive(x)) return true; return false; };
  const mt = meshTablesOf(r, g);
  let rings: { readonly start: Int32Array; readonly corners: Int32Array } = { start: new Int32Array(1), corners: new Int32Array(0) };
  if (anyLive(C) || anyLive(F)) {
    const rm = readMesh(mt);
    if (rm.kind === "unreadable") return rm.detail;
    rings = rm.rings;
  } else if (P) {
    const note = mt.note as { readonly [k: string]: unknown } | undefined;
    if (!note || note["unit.point.position"] !== "1e-6 m") return "point.position unit is not 1e-6 m";   // 同 lib/mesh readMesh 那一条（它要六列都在，这里只有点）
  }
  const nP = P ? P.end : 0, nE = E ? E.end : 0, nC = C ? C.end : 0;
  const ep = E ? E.column("point") : new Int32Array(0), eh = E ? E.has("point") : null, cp = C ? C.column("point") : new Int32Array(0);
  // 一对点最多一行边
  const pair = new Map<number, number>();
  for (let e = 0; e < nE; e++) {
    if (!E || !E.alive(e)) continue;
    if (eh && eh[e] === 0) return `edge ${e} has no endpoints`;
    const a = ep[2 * e], b = ep[2 * e + 1];
    if (!(P && a >= 0 && a < nP && P.alive(a)) || !(P && b >= 0 && b < nP && P.alive(b))) return `edge ${e} has an endpoint that is not a live point`;
    if (a === b) return `edge ${e} goes from point ${a} to itself`;
    const key = a < b ? a * nP + b : b * nP + a, was = pair.get(key);
    if (was !== undefined) return `points ${Math.min(a, b)} and ${Math.max(a, b)} have two edge rows (${was} and ${e})`;
    pair.set(key, e);
  }
  // 角起头的边（环照 readMesh 交的先后）
  const cEdge = new Int32Array(nC), cHas = new Uint8Array(nC);
  const { start, corners } = rings;
  for (let f = 0; f + 1 < start.length; f++) {
    const s = start[f], m = start[f + 1] - s;
    for (let i = 0; i < m; i++) {
      const c = corners[s + i], d = corners[s + ((i + 1) % m)], a = cp[c], b = cp[d];
      if (!(c >= 0 && c < nC && d >= 0 && d < nC && a >= 0 && a < nP && b >= 0 && b < nP)) return `face ${f}: a corner or its point is out of range`;
      const e = pair.get(a < b ? a * nP + b : b * nP + a);
      if (e === undefined) return `face ${f}: points ${a} and ${b} are next to each other on it but have no edge row`;
      cEdge[c] = e; cHas[c] = 1;
    }
  }
  const out: Record<string, ColumnInit[]> = {};   // 不在的表不交列
  if (C) out.corner = [{ spec: ADJACENCY_SPECS.corner[0], data: cEdge, has: cHas }];
  return out;
}

/** 拍照：角 → 起头的边（空着 = null）。列不在 = 不拍。 */
export function photoAdjacency(r: AssetReader, g: Guid, cells: (domain: string, column: string) => DerivedEditTimeCells | null): Json {
  const C = r.table(g, "corner"), cE = cells("corner", "edge"), out: Record<string, Json> = {};
  if (C && cE) {
    const rows: Json[] = [];
    for (let c = 0; c < C.end; c++) if (C.alive(c)) rows.push([c, cE.has && !cE.has[c] ? null : cE.data[c]]);
    out.corner = rows;
  }
  return out;
}

/** 转接写完真相之后、同一步里照真相重建派生列（第 62 刀第 2 步：转接直接写表，不走底座的写口）。只写和现在不一样的格；列不在先加。
 *  真相违反两条新规矩（面上的边没有边的行、一对点两行边）= 抛：这一条命令不成（跟着这一步一起撤）。 */
export function rewriteAdjacency(w: AssetWriter, pass: WritePass, g: Guid): void {
  const b = buildAdjacency(w, g);
  if (b === null) return;
  if (typeof b === "string") throw new Error(`adjacency: ${b}`);
  for (const [d, cols] of Object.entries(b)) {
    const t = w.table(g, d);
    if (!t) throw new Error(`adjacency: ${g} has no ${d} table`);
    for (const c of cols) {
      const name = c.spec.name, wd = c.spec.width ?? 1, want = c.data, wantHas = c.has!;
      if (!t.columns().some((x) => x.name === name)) t.addColumn(pass, c.spec);
      const cur = t.column(name), h = t.has(name), setR: number[] = [], setV: number[] = [], clear: number[] = [];
      for (let x = 0; x < t.end; x++) {
        if (!t.alive(x)) continue;
        const nowHas = !h || h[x] !== 0;
        if (!wantHas[x]) { if (nowHas) clear.push(x); continue; }
        let same = nowHas;
        for (let j = 0; j < wd && same; j++) same = cur[x * wd + j] === want[x * wd + j];
        if (!same) { setR.push(x); for (let j = 0; j < wd; j++) setV.push(want[x * wd + j]); }
      }
      if (setR.length) t.set(pass, name, setR, setV);
      if (clear.length) t.setHas(pass, name, clear, false);
    }
  }
}

// 第 64 刀（edited 2026-11-27 by Claude Opus 5.5；user 1.920「不拦，只在开发时查 以及即使管也是编辑引擎管」）：落定前的规矩 ADJACENCY_RULE 和它「只查碰过的行」的检查删了。
//   派生列对不对只在开发时查：名单上 derivedEditTime:<类型> 那一行每次发布之后拿「表里的」比「从真相从头建的」，从头建不出来 = 两边不一样 = 红。

/** 工件的 derivedEditTime 登记（按类型 "definitions"；没有几何的表的定义 build 交 null）。 */
export const ADJACENCY_DERIVED_EDIT_TIME: DerivedEditTimeSpec = Object.freeze({ columns: ADJACENCY_COLUMNS, build: buildAdjacency, photo: photoAdjacency });
