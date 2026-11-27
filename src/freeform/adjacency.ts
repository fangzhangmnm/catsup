// src/freeform/adjacency.ts —— 网格体的三圈（邻接）放在表里：从真相从头建、拍照（第 62 刀，设计 ai-docs/20261127-mesh-adjacency-in-table-definition.md 第三节）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。列名照 Blender 的 BMesh（定义第 3.2 节的表）；名字等统筹 / user 定。
//   · point.edge（点上一条边，圈的入口）、edge.disk_next / disk_prev（宽 2：绕第一个点、绕第二个点）= disk 圈；
//   · edge.corner（边上一个角，圈的入口）、corner.edge（角起头的那条边）、corner.radial_next / radial_prev = radial 圈；
//   · corner.prev（面上的上一个角）。
// 这几列是运行时的列：不写进文件，打开时从真相建（buildAdjacency 交给工件的 runtime 登记）；之后由底座的写口维护（第 2 步）。
// 从头建的先后 = 照行号升序（点上的边、边上的角）；底座维护时先后不一定一样，所以拍照只拍集合（photoAdjacency）。
// 两条新规矩在从头建时一起查：面上的每条边都有边的行；一对点最多一行边。不过 = 交回原因（这样东西读不懂，一列都不装）。
import type { AssetReader, AssetWriter, Guid, RuntimeCells, RuntimeSpec } from "../../lib/asset-workpiece/index.ts";
import type { ColumnInit, Json, WritePass } from "../../lib/undo/index.ts";
import { meshTablesOf, readMesh } from "../../lib/mesh/index.ts";

/** 运行时的列："<domain>.<列名>"（工件的 runtime 登记用）。 */
export const ADJACENCY_COLUMNS: readonly string[] = Object.freeze([
  "point.edge", "edge.disk_next", "edge.disk_prev", "edge.corner", "corner.edge", "corner.radial_next", "corner.radial_prev", "corner.prev",
]);
const ix = (name: string, of: string, width = 1) => ({ name, type: "index" as const, of, width, optional: true as const });
/** 每一列的样子（全都是可以空着的行号列：填洞改号跟着改，「号指着活着的行」那条规矩也查它们）。 */
export const ADJACENCY_SPECS = Object.freeze({
  point: Object.freeze([ix("edge", "edge")]),
  edge: Object.freeze([ix("disk_next", "edge", 2), ix("disk_prev", "edge", 2), ix("corner", "corner")]),
  corner: Object.freeze([ix("edge", "edge"), ix("radial_next", "corner"), ix("radial_prev", "corner"), ix("prev", "corner")]),
});

/** 从真相从头建三圈。一张几何的表（点 / 边 / 角 / 面）都没有 = null（这一样没有这几列：根、空网格）。读不懂、违反两条新规矩 = 交回原因。
 *  只看表，不看 definition_type：三圈是表的事，跟着一个 JSON 属性变的话，属性改了列不会跟着走（随机走里有：几何放在不是 mesh 的定义上）。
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
  for (const [t, d, cols] of [[P, "point", ["position"]], [E, "edge", ["point"]], [C, "corner", ["point", "face", "next"]], [F, "face", ["corner"]]] as const) {
    if (!t) return `the ${d} table is missing`;
    for (const c of cols) if (!t.columns().some((x) => x.name === c)) return `${d}.${c} is missing`;
  }
  const mt = meshTablesOf(r, g), rm = readMesh(mt);
  if (rm.kind === "unreadable") return rm.detail;
  const nP = P!.end, nE = E!.end, nC = C!.end;
  const ep = E!.column("point"), eh = E!.has("point"), cp = C!.column("point");
  // 点上的边（照行号升序）+ 一对点最多一行边
  const pe: number[][] = Array.from({ length: nP }, () => []), pair = new Map<number, number>();
  for (let e = 0; e < nE; e++) {
    if (!E!.alive(e)) continue;
    if (eh && eh[e] === 0) return `edge ${e} has no endpoints`;
    const a = ep[2 * e], b = ep[2 * e + 1];
    if (!(a >= 0 && a < nP && P!.alive(a)) || !(b >= 0 && b < nP && P!.alive(b))) return `edge ${e} has an endpoint that is not a live point`;
    if (a === b) return `edge ${e} goes from point ${a} to itself`;
    const key = a < b ? a * nP + b : b * nP + a, was = pair.get(key);
    if (was !== undefined) return `points ${Math.min(a, b)} and ${Math.max(a, b)} have two edge rows (${was} and ${e})`;
    pair.set(key, e);
    pe[a].push(e); pe[b].push(e);
  }
  const pEdge = new Int32Array(nP), pEdgeHas = new Uint8Array(nP);
  const dNext = new Int32Array(2 * nE), dPrev = new Int32Array(2 * nE);
  for (let p = 0; p < nP; p++) {
    const es = pe[p], m = es.length;
    if (!m) continue;
    pEdge[p] = es[0]; pEdgeHas[p] = 1;
    for (let i = 0; i < m; i++) {
      const e = es[i], k = ep[2 * e] === p ? 0 : 1;
      dNext[2 * e + k] = es[(i + 1) % m]; dPrev[2 * e + k] = es[(i - 1 + m) % m];
    }
  }
  const eHas = new Uint8Array(nE); for (let e = 0; e < nE; e++) eHas[e] = E!.alive(e) ? 1 : 0;
  // 角起头的边、面上的上一个角（环照 readMesh 交的先后）
  const cEdge = new Int32Array(nC), cHas = new Uint8Array(nC), cPrev = new Int32Array(nC), cOn = new Uint8Array(nC);
  const { start, corners } = rm.rings;
  for (let f = 0; f + 1 < start.length; f++) {
    const s = start[f], m = start[f + 1] - s;
    for (let i = 0; i < m; i++) {
      const c = corners[s + i], d = corners[s + ((i + 1) % m)], a = cp[c], b = cp[d];
      if (!(c >= 0 && c < nC && d >= 0 && d < nC && a >= 0 && a < nP && b >= 0 && b < nP)) return `face ${f}: a corner or its point is out of range`;
      const e = pair.get(a < b ? a * nP + b : b * nP + a);
      cPrev[d] = c; cOn[d] = 1;   // 上一个角跟着面的圈走，和这对点有没有边行无关
      if (e === undefined) return `face ${f}: points ${a} and ${b} are next to each other on it but have no edge row`;
      cEdge[c] = e; cHas[c] = 1;
    }
  }
  // 边上的角（照行号升序）
  const ec: number[][] = Array.from({ length: nE }, () => []);
  for (let c = 0; c < nC; c++) if (cHas[c]) ec[cEdge[c]].push(c);
  const eCorner = new Int32Array(nE), eCornerHas = new Uint8Array(nE), rNext = new Int32Array(nC), rPrev = new Int32Array(nC);
  for (let e = 0; e < nE; e++) {
    const cs = ec[e], m = cs.length;
    if (!m) continue;
    eCorner[e] = cs[0]; eCornerHas[e] = 1;
    for (let i = 0; i < m; i++) { rNext[cs[i]] = cs[(i + 1) % m]; rPrev[cs[i]] = cs[(i - 1 + m) % m]; }
  }
  const S = ADJACENCY_SPECS, out: Record<string, ColumnInit[]> = {};
  out.point = [{ spec: S.point[0], data: pEdge, has: pEdgeHas }];
  out.edge = [{ spec: S.edge[0], data: dNext, has: eHas }, { spec: S.edge[1], data: dPrev, has: eHas.slice() }, { spec: S.edge[2], data: eCorner, has: eCornerHas }];
  out.corner = [{ spec: S.corner[0], data: cEdge, has: cHas }, { spec: S.corner[1], data: rNext, has: cHas.slice() }, { spec: S.corner[2], data: rPrev, has: cHas.slice() }, { spec: S.corner[3], data: cPrev, has: cOn }];
  // 死了的行：所有格空着、数是 0（表这一层的规矩）
  for (const cs of Object.values(out)) for (const c of cs) { const w = c.spec.width ?? 1, h = c.has!; for (let x = 0; x < h.length; x++) if (!h[x]) for (let j = 0; j < w; j++) (c.data as Int32Array)[x * w + j] = 0; }
  return out;
}

/** 拍照：只拍集合，不拍圈里的先后。点 → 绕它一圈走到的边（排好）；边 → 绕它一圈走到的角（排好）；角 → [起头的边, 上一个角]。
 *  圈走不回来、prev 和 next 对不上 = 那一项写 "broken"。表 / 列不在 = 那一类不拍。 */
export function photoAdjacency(r: AssetReader, g: Guid, cells: (domain: string, column: string) => RuntimeCells | null): Json {
  const P = r.table(g, "point"), E = r.table(g, "edge"), C = r.table(g, "corner");
  const cell = (x: RuntimeCells | null, row: number, w = 1, j = 0): number | null => (!x || (x.has && !x.has[row]) ? null : x.data[row * w + j]);
  const out: Record<string, Json> = {};
  const pE = cells("point", "edge"), dN = cells("edge", "disk_next"), dP = cells("edge", "disk_prev");
  if (P && pE) {
    const ep = E ? E.column("point") : null, rows: Json[] = [];
    for (let p = 0; p < P.end; p++) {
      if (!P.alive(p)) continue;
      const first = cell(pE, p);
      if (first === null) { rows.push([p, []]); continue; }
      const seen: number[] = [];
      let e = first, ok = !!ep && !!dN && !!dP;
      while (ok) {
        seen.push(e);
        const k = ep![2 * e] === p ? 0 : ep![2 * e + 1] === p ? 1 : -1;
        if (k < 0) { ok = false; break; }
        const nx = cell(dN, e, 2, k);
        if (nx === null) { ok = false; break; }
        const kn = ep![2 * nx] === p ? 0 : 1;
        if (cell(dP, nx, 2, kn) !== e) { ok = false; break; }
        e = nx;
        if (e === first) break;
        if (seen.length > E!.end) { ok = false; break; }
      }
      rows.push([p, ok ? seen.sort((a, b) => a - b) : "broken"]);
    }
    out.point = rows;
  }
  const eC = cells("edge", "corner"), rN = cells("corner", "radial_next"), rP = cells("corner", "radial_prev");
  if (E && eC) {
    const rows: Json[] = [];
    for (let e = 0; e < E.end; e++) {
      if (!E.alive(e)) continue;
      const first = cell(eC, e);
      if (first === null) { rows.push([e, []]); continue; }
      const seen: number[] = [];
      let c = first, ok = !!rN && !!rP;
      while (ok) {
        seen.push(c);
        const nx = cell(rN, c);
        if (nx === null || cell(rP, nx) !== c) { ok = false; break; }
        c = nx;
        if (c === first) break;
        if (seen.length > (C?.end ?? 0)) { ok = false; break; }
      }
      rows.push([e, ok ? seen.sort((a, b) => a - b) : "broken"]);
    }
    out.edge = rows;
  }
  const cE = cells("corner", "edge"), cP = cells("corner", "prev");
  if (C && (cE || cP)) {
    const rows: Json[] = [];
    for (let c = 0; c < C.end; c++) if (C.alive(c)) rows.push([c, cell(cE, c), cell(cP, c)]);
    out.corner = rows;
  }
  return out;
}

/** 转接写完真相之后、同一步里照真相重建三圈（第 62 刀第 2 步：转接直接写表，不走底座的写口）。只写和现在不一样的格；列不在先加。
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

/** 落定前的规矩（第 62 刀第 3 步初版：碰过的每一样整样重建一遍来比；第 4 步收窄到只查碰过的行）。
 *  changes = null（从头查全部）不说话；没有三圈的东西跳过（读不懂，重开才建）。三圈和真相对不上、真相违反两条新规矩 = 拒这一步。 */
export const ADJACENCY_RULE = Object.freeze({
  name: "freeform.adjacency",
  check(r: AssetReader, changes: { readonly assets: ReadonlyMap<Guid, unknown> } | null): readonly { rule: string; guid: Guid | null; detail: string }[] {
    if (!changes) return [];
    const out: { rule: string; guid: Guid | null; detail: string }[] = [];
    for (const g of changes.assets.keys()) try {
      if (!r.has(g)) continue;
      const cur = cellsOf(r, g);
      if (!cur("point", "edge")) continue;
      let b: ReturnType<typeof buildAdjacency>;
      try { b = build(r, g); } catch (e) { b = `adjacency could not be worked out: ${e instanceof Error ? e.message : String(e)}`; }
      if (b === null) continue;
      if (typeof b === "string") { out.push({ rule: "freeform.adjacency", guid: g, detail: b }); continue; }
      const built = (d: string, c: string): RuntimeCells | null => { const x = b[d]?.find((y) => y.spec.name === c); return x ? { data: x.data, has: x.has ?? null } : null; };
      if (JSON.stringify(photoAdjacency(r, g, cur)) !== JSON.stringify(photoAdjacency(r, g, built))) out.push({ rule: "freeform.adjacency", guid: g, detail: "the adjacency columns do not match the mesh" });
    } catch (e) { out.push({ rule: "freeform.adjacency", guid: g, detail: `adjacency could not be checked: ${e instanceof Error ? e.message : String(e)}` }); }   // 读的口自己抛了也不让规矩抛
    return out;
  },
});
function cellsOf(r: AssetReader, g: Guid): (d: string, c: string) => RuntimeCells | null {
  return (d, c) => { const t = r.table(g, d); if (!t || !t.columns().some((x) => x.name === c)) return null; return { data: t.column(c), has: t.has(c) }; };
}

/** 工件的 runtime 登记（按类型 "definitions"；没有几何的表的定义 build 交 null）。 */
export const ADJACENCY_RUNTIME: RuntimeSpec = Object.freeze({ columns: ADJACENCY_COLUMNS, build: buildAdjacency, photo: photoAdjacency });
