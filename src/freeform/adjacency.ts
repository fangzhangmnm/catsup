// src/freeform/adjacency.ts —— 网格体的三圈（邻接）放在表里：从真相从头建、拍照（第 62 刀，设计 ai-docs/20261127-mesh-adjacency-in-table-definition.md 第三节）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。列名照 Blender 的 BMesh（定义第 3.2 节的表）；名字等统筹 / user 定。
//   · point.edge（点上一条边，圈的入口）、edge.disk_next / disk_prev（宽 2：绕第一个点、绕第二个点）= disk 圈；
//   · edge.corner（边上一个角，圈的入口）、corner.edge（角起头的那条边）、corner.radial_next / radial_prev = radial 圈；
//   · corner.prev（面上的上一个角）；corner.face（角属于哪张面，BMesh 的 BMLoop.f；第 63 刀从真相搬来，edited 2026-11-27 by Claude Opus 5.5）。
// 这几列是derivedEditTime 列：不写进文件，打开时从真相建（buildAdjacency 交给工件的 derivedEditTime 登记）；之后由底座的写口维护（第 2 步）。
// 从头建的先后 = 照行号升序（点上的边、边上的角）；底座维护时先后不一定一样，所以拍照只拍集合（photoAdjacency）。
// 两条新规矩在从头建时一起查：面上的每条边都有边的行；一对点最多一行边。不过 = 交回原因（这样东西读不懂，一列都不装）。
import type { AssetChange, AssetChanges, AssetReader, AssetWriter, Guid, DerivedEditTimeCells, DerivedEditTimeSpec } from "../../lib/asset-workpiece/index.ts";
import type { ColumnInit, Json, WritePass } from "../../lib/undo/index.ts";
import { meshTablesOf, readMesh } from "../../lib/mesh/index.ts";

/** derivedEditTime 列："<domain>.<列名>"（工件的 derivedEditTime 登记用）。 */
export const ADJACENCY_COLUMNS: readonly string[] = Object.freeze([
  "point.edge", "edge.disk_next", "edge.disk_prev", "edge.corner", "corner.edge", "corner.radial_next", "corner.radial_prev", "corner.prev", "corner.face",
]);
const ix = (name: string, of: string, width = 1) => ({ name, type: "index" as const, of, width, optional: true as const });
/** 每一列的样子（全都是可以空着的行号列：填洞改号跟着改，「号指着活着的行」那条规矩也查它们）。 */
export const ADJACENCY_SPECS = Object.freeze({
  point: Object.freeze([ix("edge", "edge")]),
  edge: Object.freeze([ix("disk_next", "edge", 2), ix("disk_prev", "edge", 2), ix("corner", "corner")]),
  corner: Object.freeze([ix("edge", "edge"), ix("radial_next", "corner"), ix("radial_prev", "corner"), ix("prev", "corner"), ix("face", "face")]),
});

/** 从真相从头建三圈。一张几何的表（点 / 边 / 角 / 面）都没有 = null（这一样没有这几列：根、空网格）。读不懂、违反两条新规矩 = 交回原因。
 *  缺的表 = 那一种图元零行（统筹 11-27 定，第 62 刀第 5 步）：只交在的表的列；只有点、只有点和边 = 读得懂；有面却没有角表 / 边表 = 照现成的规矩读不懂。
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
  // 点上的边（照行号升序）+ 一对点最多一行边
  const pe: number[][] = Array.from({ length: nP }, () => []), pair = new Map<number, number>();
  for (let e = 0; e < nE; e++) {
    if (!E || !E.alive(e)) continue;
    if (eh && eh[e] === 0) return `edge ${e} has no endpoints`;
    const a = ep[2 * e], b = ep[2 * e + 1];
    if (!(P && a >= 0 && a < nP && P.alive(a)) || !(P && b >= 0 && b < nP && P.alive(b))) return `edge ${e} has an endpoint that is not a live point`;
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
  const cEdge = new Int32Array(nC), cHas = new Uint8Array(nC), cPrev = new Int32Array(nC), cOn = new Uint8Array(nC), cFace = new Int32Array(nC);
  const { start, corners } = rings;
  for (let f = 0; f + 1 < start.length; f++) {
    const s = start[f], m = start[f + 1] - s;
    for (let i = 0; i < m; i++) {
      const c = corners[s + i], d = corners[s + ((i + 1) % m)], a = cp[c], b = cp[d];
      if (!(c >= 0 && c < nC && d >= 0 && d < nC && a >= 0 && a < nP && b >= 0 && b < nP)) return `face ${f}: a corner or its point is out of range`;
      const e = pair.get(a < b ? a * nP + b : b * nP + a);
      cPrev[d] = c; cOn[d] = 1; cFace[d] = f;   // 上一个角、属于哪张面跟着面的圈走，和这对点有没有边行无关（第 63 刀：corner.face 从真相搬进 derivedEditTime）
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
  const S = ADJACENCY_SPECS, out: Record<string, ColumnInit[]> = {};   // 不在的表不交列
  if (P) out.point = [{ spec: S.point[0], data: pEdge, has: pEdgeHas }];
  if (E) out.edge = [{ spec: S.edge[0], data: dNext, has: eHas }, { spec: S.edge[1], data: dPrev, has: eHas.slice() }, { spec: S.edge[2], data: eCorner, has: eCornerHas }];
  if (C) out.corner = [{ spec: S.corner[0], data: cEdge, has: cHas }, { spec: S.corner[1], data: rNext, has: cHas.slice() }, { spec: S.corner[2], data: rPrev, has: cHas.slice() }, { spec: S.corner[3], data: cPrev, has: cOn }, { spec: S.corner[4], data: cFace, has: cOn.slice() }];
  // 死了的行：所有格空着、数是 0（表这一层的规矩）
  for (const cs of Object.values(out)) for (const c of cs) { const w = c.spec.width ?? 1, h = c.has!; for (let x = 0; x < h.length; x++) if (!h[x]) for (let j = 0; j < w; j++) (c.data as Int32Array)[x * w + j] = 0; }
  return out;
}

/** 拍照：只拍集合，不拍圈里的先后。点 → 绕它一圈走到的边（排好）；边 → 绕它一圈走到的角（排好）；角 → [起头的边, 上一个角]。
 *  圈走不回来、prev 和 next 对不上 = 那一项写 "broken"。表 / 列不在 = 那一类不拍。 */
export function photoAdjacency(r: AssetReader, g: Guid, cells: (domain: string, column: string) => DerivedEditTimeCells | null): Json {
  const P = r.table(g, "point"), E = r.table(g, "edge"), C = r.table(g, "corner");
  const cell = (x: DerivedEditTimeCells | null, row: number, w = 1, j = 0): number | null => (!x || (x.has && !x.has[row]) ? null : x.data[row * w + j]);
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
  const cE = cells("corner", "edge"), cP = cells("corner", "prev"), cF = cells("corner", "face");
  if (C && (cE || cP || cF)) {
    const rows: Json[] = [];
    for (let c = 0; c < C.end; c++) if (C.alive(c)) rows.push([c, cell(cE, c), cell(cP, c), cell(cF, c)]);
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

/** 落定前的规矩（第 62 刀第 4 步收窄；定义 3.5）。changes = null（从头查全部）不说话；没有三圈的东西跳过（读不懂，重开才建）。
 *  快路：点、边、角、面四张表都没加行删行、没填洞，碰过的列里也没有真相的结构列和三圈的列 = 什么都不查（只挪点、只改标记走这条）。
 *  不然只查碰过的行，往外带一圈：碰过的角带上它的上一个角和它的点；碰过的边带上它 radial 圈上的角和两头的点；碰过的面带上它的一圈角。
 *  「在不在圈里」走圈来答，走圈按表的行数封顶。读的口抛了也只拒不抛。 */
export const ADJACENCY_RULE = Object.freeze({
  name: "freeform.adjacency",
  check(r: AssetReader, changes: AssetChanges | null): readonly { rule: string; guid: Guid | null; detail: string }[] {
    if (!changes) return [];
    const out: { rule: string; guid: Guid | null; detail: string }[] = [];
    for (const [g, ch] of changes.assets) try {
      if (!r.has(g)) continue;
      const P = r.table(g, "point");
      if (!P || !P.columns().some((x) => x.name === "edge")) continue;
      const touched = touchedRows(r, g, ch);
      if (!touched) continue;
      const why = checkTouched(r, g, touched);
      if (why) out.push({ rule: "freeform.adjacency", guid: g, detail: why });
    } catch (e) { out.push({ rule: "freeform.adjacency", guid: g, detail: `adjacency could not be checked: ${e instanceof Error ? e.message : String(e)}` }); }   // 读的口自己抛了也不让规矩抛
    return out;
  },
});

/** 每张几何的表上，结构的列（真相里管连法的 + 三圈）：碰了这些、或者加行删行，才要查。 */
const STRUCTURE: Readonly<Record<string, readonly string[]>> = Object.freeze({
  point: ["edge"], edge: ["point", "disk_next", "disk_prev", "corner"], corner: ["point", "face", "next", "edge", "radial_next", "radial_prev", "prev"], face: ["corner"],
});
type Touched = Readonly<Record<"point" | "edge" | "corner" | "face", ReadonlySet<number>>>;
/** 这一步碰过的几何的行（快路 = null）。整张表放进来 / 拿掉 / 填过洞 = 这张表活着的行全算碰过。 */
function touchedRows(r: AssetReader, g: Guid, ch: AssetChange): Touched | null {
  const out = { point: new Set<number>(), edge: new Set<number>(), corner: new Set<number>(), face: new Set<number>() };
  let any = false;
  for (const d of ["point", "edge", "corner", "face"] as const) {
    const t = r.table(g, d);
    const whole = ch.tablesAdded.includes(d) || ch.tablesRemoved.includes(d), tc = ch.tables.get(d);
    if (!whole && !tc) continue;
    const struct = STRUCTURE[d], hit = (cs: readonly string[] | undefined) => !!cs && cs.some((c) => struct.includes(c));
    if (!whole && tc && !tc.added.length && !tc.removed.length && !tc.packed && !hit(tc.columns) && !hit(tc.columnsAdded) && !hit(tc.columnsRemoved) && !hit(tc.columnsRenumbered)) continue;
    any = true;
    if (!t) continue;
    if (whole || tc!.packed || hit(tc!.columnsAdded) || hit(tc!.columnsRemoved) || hit(tc!.columnsRenumbered)) { for (let x = 0; x < t.end; x++) if (t.alive(x)) out[d].add(x); continue; }
    for (const x of tc!.rows) if (x < t.end && t.alive(x)) out[d].add(x);
    for (const x of tc!.added) if (x < t.end && t.alive(x)) out[d].add(x);
  }
  return any ? out : null;
}

/** 照定义 3.5 查碰过的行（往外带一圈之后）。对 = null；不对 = 第一条原因。 */
function checkTouched(r: AssetReader, g: Guid, t: Touched): string | null {
  // 缺的表 = 那一种零行（统筹 11-27）：拿一张空的顶上，指过去的号自然不是活着的行
  type Tb = NonNullable<ReturnType<AssetReader["table"]>>;
  const EMPTY = { end: 0, alive: () => false } as unknown as Tb;
  const P = r.table(g, "point") ?? EMPTY, E = r.table(g, "edge") ?? EMPTY, C = r.table(g, "corner") ?? EMPTY, F = r.table(g, "face") ?? EMPTY;
  const col = (tb: Tb, d: string, c: string) => { if (tb === EMPTY) return { v: new Int32Array(0) as ArrayLike<number>, h: null as ArrayLike<number> | null }; if (!tb.columns().some((x) => x.name === c)) throw new Error(`${d}.${c} is missing`); return { v: tb.column(c) as ArrayLike<number>, h: tb.has(c) as ArrayLike<number> | null }; };
  const pE = col(P, "point", "edge"), eP = col(E, "edge", "point"), dN = col(E, "edge", "disk_next"), dP = col(E, "edge", "disk_prev"), eC = col(E, "edge", "corner");
  const cP = col(C, "corner", "point"), cF = col(C, "corner", "face"), cN = col(C, "corner", "next"), cE = col(C, "corner", "edge"), rN = col(C, "corner", "radial_next"), rP = col(C, "corner", "radial_prev"), cPr = col(C, "corner", "prev");
  const fC = col(F, "face", "corner");
  const nP = P.end, nE = E.end, nC = C.end, nF = F.end;
  const on = (x: { h: ArrayLike<number> | null }, i: number) => !x.h || x.h[i] !== 0;
  const pOk = (p: number) => Number.isInteger(p) && p >= 0 && p < nP && P.alive(p), eOk = (e: number) => Number.isInteger(e) && e >= 0 && e < nE && E.alive(e);
  const cOk = (c: number) => Number.isInteger(c) && c >= 0 && c < nC && C.alive(c), fOk = (f: number) => Number.isInteger(f) && f >= 0 && f < nF && F.alive(f);
  const end = (e: number, p: number): 0 | 1 | -1 => (eP.v[2 * e] === p ? 0 : eP.v[2 * e + 1] === p ? 1 : -1);
  /** 绕点 p 走 disk 圈（从 point.edge 起）；走不回来 / 走到不活的 / 圈上的边没有一头是 p = 原因。 */
  const disk = (p: number, visit?: (e: number) => void): string | null => {
    if (!on(pE, p)) return null;
    const s = pE.v[p];
    let e = s;
    for (let n = 0; n <= nE; n++) {
      if (!eOk(e)) return `point ${p}: its disk reaches ${e}, which is not a live edge`;
      const k = end(e, p);
      if (k < 0) return `point ${p}: edge ${e} on its disk has no end at it`;
      visit?.(e);
      const nx = dN.v[2 * e + k];
      if (!eOk(nx)) return `point ${p}: edge ${e} has disk_next ${nx}, which is not a live edge`;
      const kn = end(nx, p);
      if (kn < 0 || dP.v[2 * nx + kn] !== e) return `point ${p}: disk_prev of edge ${nx} is not ${e}`;
      e = nx;
      if (e === s) return null;
    }
    return `point ${p}: its disk does not come back`;
  };
  /** 绕边 e 走 radial 圈（从 edge.corner 起）。 */
  const radial = (e: number, visit?: (c: number) => void): string | null => {
    if (!on(eC, e)) return null;
    const s = eC.v[e];
    let c = s;
    for (let n = 0; n <= nC; n++) {
      if (!cOk(c)) return `edge ${e}: its radial reaches ${c}, which is not a live corner`;
      if (!on(cE, c) || cE.v[c] !== e) return `edge ${e}: corner ${c} on its radial does not start this edge`;
      visit?.(c);
      const nx = rN.v[c];
      if (!cOk(nx) || rP.v[nx] !== c) return `edge ${e}: radial_prev of corner ${nx} is not ${c}`;
      c = nx;
      if (c === s) return null;
    }
    return `edge ${e}: its radial does not come back`;
  };
  // 往外带一圈
  const pts = new Set(t.point), eds = new Set(t.edge), cos = new Set(t.corner), fas = new Set(t.face);
  for (const f of fas) {
    if (!on(fC, f)) return `face ${f} has no first corner`;
    let c = fC.v[f];
    for (let n = 0; n <= nC && cOk(c); n++) { cos.add(c); c = cN.v[c]; if (c === fC.v[f]) break; }
  }
  for (const e of eds) { pts.add(eP.v[2 * e]); pts.add(eP.v[2 * e + 1]); const why = radial(e, (c) => cos.add(c)); if (why) return why; }
  for (const c of [...cos]) { if (on(cPr, c) && cOk(cPr.v[c])) cos.add(cPr.v[c]); if (pOk(cP.v[c])) pts.add(cP.v[c]); }
  // 碰过的面：角连成正好一圈；每个角指着活着的点、这张面、活着的下一个；圈上没有重复的点；至少三个角
  for (const f of fas) {
    const s = fC.v[f];
    if (!cOk(s)) return `face ${f}: its first corner ${s} is not a live corner`;
    const seen = new Set<number>();
    let c = s, m = 0;
    for (;;) {
      if (!on(cF, c) || cF.v[c] !== f) return `face ${f}: corner ${c} belongs to face ${cF.v[c]}`;
      if (!pOk(cP.v[c])) return `face ${f}: corner ${c} uses ${cP.v[c]}, which is not a live point`;
      if (seen.has(cP.v[c])) return `face ${f}: point ${cP.v[c]} comes twice on its ring`;
      seen.add(cP.v[c]); m++;
      const nx = cN.v[c];
      if (!cOk(nx)) return `face ${f}: corner ${c} has next ${nx}, which is not a live corner`;
      c = nx;
      if (c === s) break;
      if (m > nC) return `face ${f}: its corners do not come back to the first one`;
    }
    if (m < 3) return `face ${f} has ${m} corners`;
  }
  // 碰过的角：起头的那对点上有边的行，corner.edge 就是它；在那条边的 radial 圈里；prev 的 next 是它；空着 = 等边的角没收完
  for (const c of cos) {
    if (!on(cE, c)) return `corner ${c} has no edge (a corner waiting for its edge was left)`;
    const e = cE.v[c], nx = cN.v[c];
    if (!eOk(e)) return `corner ${c}: its edge ${e} is not a live edge`;
    if (!cOk(nx)) return `corner ${c}: its next ${nx} is not a live corner`;
    const a = cP.v[c], b = cP.v[nx];
    if (!((eP.v[2 * e] === a && eP.v[2 * e + 1] === b) || (eP.v[2 * e] === b && eP.v[2 * e + 1] === a))) return `corner ${c}: edge ${e} does not go between points ${a} and ${b}`;
    let found = false;
    const why = radial(e, (x) => { if (x === c) found = true; });
    if (why) return why;
    if (!found) return `corner ${c} is not on the radial of edge ${e}`;
    if (!on(cPr, c) || !cOk(cPr.v[c]) || cN.v[cPr.v[c]] !== c) return `corner ${c}: the next of its prev is not it`;
  }
  // 碰过的边：两头活着、不同；这对点上没有别的边行；在两头的 disk 圈里；edge.corner 空着当且仅当没有角走它
  for (const e of eds) {
    const a = eP.v[2 * e], b = eP.v[2 * e + 1];
    if (!on(eP, e)) return `edge ${e} has no endpoints`;
    if (!pOk(a) || !pOk(b)) return `edge ${e} has an endpoint that is not a live point`;
    if (a === b) return `edge ${e} goes from point ${a} to itself`;
    for (const p of [a, b]) {
      let found = false, other = -1;
      const why = disk(p, (x) => { if (x === e) found = true; else if (eP.v[2 * x] + eP.v[2 * x + 1] - p === a + b - p) other = x; });
      if (why) return why;
      if (!found) return `edge ${e} is not on the disk of point ${p}`;
      if (other >= 0) return `points ${Math.min(a, b)} and ${Math.max(a, b)} have two edge rows (${Math.min(e, other)} and ${Math.max(e, other)})`;
    }
    // 走这对点的角：绕 a 的边上的角和它们的下一个里，从 a 到 b 或从 b 到 a 的那些（局部的，跟着点的度数涨）
    const use = new Set<number>();
    const look = (c: number) => { if (!cOk(c) || !cOk(cN.v[c])) return; const u = cP.v[c], v = cP.v[cN.v[c]]; if ((u === a && v === b) || (u === b && v === a)) use.add(c); };
    const why = disk(a, (x) => { radial(x, (c) => { look(c); look(cN.v[c]); if (on(cPr, c)) look(cPr.v[c]); }); });
    if (why) return why;
    const ring = new Set<number>();
    radial(e, (c) => ring.add(c));
    for (const c of use) if (!ring.has(c)) return `corner ${c} goes between points ${a} and ${b} but is not on the radial of edge ${e}`;
  }
  // 碰过的点：顺着它的 disk 圈走一遍，圈上每条边都有一头是它
  for (const p of pts) { if (!pOk(p)) continue; const why = disk(p); if (why) return why; }
  return null;
}


/** 工件的 derivedEditTime 登记（按类型 "definitions"；没有几何的表的定义 build 交 null）。 */
export const ADJACENCY_DERIVED_EDIT_TIME: DerivedEditTimeSpec = Object.freeze({ columns: ADJACENCY_COLUMNS, build: buildAdjacency, photo: photoAdjacency });
