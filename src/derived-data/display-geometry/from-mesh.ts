// src/derived-data/display-geometry/from-mesh.ts —— 多边形网格（自由建模的那一种表）怎么变成交给显示的三角形和线（样子的定义 = ./index.ts）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀；原来是 src/workpiece-view/display-geometry.ts，大刀第四十七刀搬进 src/freeform/display-geometry.ts）。之前每一刀改了什么在 git 历史里。
// 上岸表第 96 件（edited 2026-11-29 by Claude Fable 5.2；user 11-28：「显示用的几何不应该归自由建模引擎管」）：搬出编辑引擎，和样子本身住同一个目录。算法没改。
//   不再开编辑引擎的底座：「这个角起头的是哪条边」是真相的一列（corner.edge，上岸表第 95 件），直接读。
// 上岸表第 100 件（edited 2026-11-29 by Claude Opus 5.5；user 11-29：「都拿掉」）：真相那一侧不再查——角起头的边、边的两头是两个不同的点，由几何类型在落定前和打开文件时查过。
//   只读递进来的那份表（2026-12-07 之前：元婴的真相，经网格小库 lib/mesh 的 meshTablesOf）、三角形的缓存。不读任何 property。不 import src/freeform、画的引擎、任何一家系统。
// 这里只剩显示自己的事：藏没藏、扇内法向（平滑）、照材质分段、线。点在哪、每张面的一圈、面法向、三角形读三角形的缓存（和吸附对象同一份；绕向由切面的函数保证）。
// 每条边被哪几个圈上位置走过（同一张面走两次算两次，藏着的面也算）：这一趟里沿每张面的圈数出来的局部变量（两趟，CSR），算完就丢。
//   user 11-29（上岸表第 96 件开工时问过三个问题）：留着当局部变量，不问元婴的反查、不进三角形的缓存——它只是 corner.edge 这一列照边重新分一下组，
//   活不过这一次计算；问反查 = 每份画着的几何都常驻一份，比沿圈数一遍贵（「我倾向局部变量，省内存」）。
// 上岸表第 104 件（edited 2026-11-29 by Claude Opus 5.5）：加上点——每个活着的点一格，位置直接抄三角形的缓存里照点表的行号排的那一份，不另算。
//   网格没有「藏点」的列（藏面、藏边有）：活着的点都交；藏着的面、边上的点照样交。
// 什么算读不懂（交回原因，不抛）：三角形的缓存交回了原因（只会是程序的毛病）；太大。
// edited 2026-12-15 by Claude Opus 5.5（平滑工单第 3 刀；user 12-14：「这不是要多copy一轮吗?但是确实应该这么做……我建议一次做干净」）：显示只问一件事——
//   递进来的那份表（最后那一份，修改器「按角度平滑」写过的）里这条边标没标 sharp。标了 = 棱：明暗在这里断开、是结构线；没标、挨着正好两张不同的面 = 平滑。
//   只挨着一张面、三张以上、没有面的边不平滑（跨过它没有另一张面可以连），所以照旧是轮廓 / 非流形线，不进「平滑」。
//   没有那条修改器的物体 = 没标的边都平滑：这是 sharp 这一列自己的意思，不是藏起来的默认。按角度判、property default_smooth_mode 这两样这里都不再读。
// edited 2026-12-15 by Claude Opus 5.5（屏幕和画风工单第 72 件，user 12-15：「就用smooth」）：只挨着一张面的边，人标了 smooth、没标 sharp = 曲面在这里没有结束、后面省略（关节上故意切开的口子）：
//   它的线也带「平滑」那一位 = 不画轮廓线。明暗不受影响（没有另一面可以连）。smooth 列只问开放边；挨着两张面的边照旧只问 evaluated sharp_edge。
// edited 2026-12-07 by Claude Fable 5.2（修改器工单第 1 刀）：不再拿读的面自己去读元婴，吃一份递进来的只读的表（derived attributes 交的）和缓存本身递来的 property 的值。
import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { ringHasPlace } from "../../utilities/place-on-canvas/index.ts";
import { triangleTexelRange } from "../../utilities/texel-range/index.ts";
import { markerOf } from "../../../lib/mesh/index.ts";
import { MESH_GEOMETRY_TYPE } from "../../document-model/geometry-type/index.ts";
import type { DerivedTriMesh } from "../tri-mesh/index.ts";
import { acos, hypot } from "../../utilities/exact-math/index.ts";
import { LINE_FLAG_SMOOTH, type DisplayAttribute, type DisplayGeometryFrom, type DisplayGeometryShape } from "./index.ts";

/** 显示几何读的列（"<domain>.<列名>"）= 网格的那几列 + 标记。上游的那一头拿它判「显示读的列变了没有」。 */
const READ_COLUMNS: ReadonlySet<string> = new Set([
  ...MESH_GEOMETRY_TYPE.truthColumns.map((c) => `${c.domain}.${c.column}`),
  "edge.sharp_edge", "edge.smooth", "edge.hidden", "edge.uv_seam", "face.hidden", "face.material_slot",
]);

const DOMAINS: ReadonlySet<string> = new Set(["point", "corner", "face", "edge"]);
/** 这份做法读的 property：没有（平滑工单第 3 刀起；以前是 default_smooth_mode，退役了，见 src/backward-compatibility/name-changes.ts）。 */
export const MESH_DISPLAY_GEOMETRY_KEYS: ReadonlySet<string> = new Set();
/** 账上这样东西的表和说明写过的地方，这份做法读的有没有被写到：四张表整张换 / 加删行 / 列有增删、读的那几列、表的说明。
 *  角上的列（绘制工单第 4 刀，2026-12-09）：叫的人点名要带的 UV 列是角上的任意一列，这里不知道是哪几列，所以角那张表上任何一列被写过都算（多报，不漏）。 */
function meshTouched(a: AssetTouched): boolean {
  if (a.notes) return true;
  for (const [domain, t] of a.tables) {
    if (!DOMAINS.has(domain)) continue;
    if (t.whole || t.rows || t.columnsChanged) return true;
    if (domain === "corner" && t.columns.length > 0) return true;
    for (const c of t.columns) if (READ_COLUMNS.has(`${domain}.${c}`)) return true;
  }
  return false;
}

/** 一份几何交出去的数组最多这么多格（双精度位置 = 每格 8 字节；2^27 格 = 1 GiB）。超了 = 太大，读不懂。 */
const MAX_CELLS = 1 << 27;
const FAN_STEPS = 256;

/** 一样东西 → 交给显示的那一份；读不懂 = 原因那一句。不抛：什么毛病都交回原因。 */
function meshDisplayGeometry(tables: AttributeTables, tris: DerivedTriMesh | string, _properties: Readonly<Record<string, unknown>>, uvColumns: readonly string[]): DisplayGeometryShape | string {
  try { return compute(tables, tris, uvColumns); } catch (e) {
    // 程序的毛病才走到这里；不往外抛，交回读不懂、说是什么
    return `internal: ${e instanceof RangeError ? "too large" : e instanceof Error ? e.message : String(e)}`;
  }
}
/** 多边形网格的那一份做法、它读的表有没有被写到（和它的三角形缓存一起交给 DisplayGeometries）。 */
export const MESH_DISPLAY_GEOMETRY: DisplayGeometryFrom = meshDisplayGeometry;
export const MESH_DISPLAY_GEOMETRY_TOUCHED: (a: AssetTouched) => boolean = meshTouched;

const bad = (detail: string): string => detail;
function compute(geo: AttributeTables, tm: DerivedTriMesh | string, uvColumns: readonly string[]): DisplayGeometryShape | string {
  // ---- 三角形的缓存交回原因 = 照样交回
  if (typeof tm === "string") return bad(tm);
  const domains = geo.domains();
  const col = (domain: string, name: string) => (domains.includes(domain) ? geo.columns(domain).find((c) => c.name === name) : undefined);
  // ---- 点在哪、每张面的一圈、法向、三角形：都读三角形的缓存（src/derived-data/tri-mesh）
  const nP = tm.pointRows, nF = tm.faceRows, nE = geo.rows("edge");
  const P = tm.position, st = { start: tm.ringStart }, rc = tm.ringCorner, cpr = tm.ringPoint, nR = rc.length, N = tm.normal;
  // 每个环上位置在哪张面、起头的那条边（真相的一列 corner.edge，直接读）：这一趟的草稿
  const posFace = new Int32Array(nR), ringEdge = new Int32Array(nR);
  for (let f = 0; f < nF; f++) for (let k = st.start[f]; k < st.start[f + 1]; k++) posFace[k] = f;
  const ce = geo.column("corner", "edge");
  for (let k = 0; k < nR; k++) ringEdge[k] = ce[rc[k]];
  const startOf = (f: number): number => st.start[f], endOf = (f: number): number => st.start[f + 1];
  // ---- 藏着的面不出三角形（法向照样参加平滑）；藏不藏是显示自己读的列，缓存不认识
  const hideE = new Uint8Array(nE), hf = markerOf(geo, "face", "hidden", nF), he = markerOf(geo, "edge", "hidden", nE);
  for (let e = 0; e < nE; e++) if (he(e)) hideE[e] = 1;
  const drawn = new Uint8Array(nF);
  let triCount = 0;
  for (let f = 0; f < nF; f++) if (tm.triCount[f] > 0 && !hf(f)) { drawn[f] = 1; triCount += tm.triCount[f]; }
  if (9 * triCount > MAX_CELLS) return bad("too large");
  const ep = geo.column("edge", "point");
  const endA = (e: number): number => ep[2 * e], endB = (e: number): number => ep[2 * e + 1];
  // 每条边挨着的面 = 「边 → 走这条边的环上位置」（同一张面走两次算两次），照环上位置升序 = 照面的行号升序；这一趟数两趟（CSR）
  const ES = new Int32Array(nE + 1);
  for (let k = 0; k < nR; k++) ES[ringEdge[k] + 1]++;
  for (let e = 0; e < nE; e++) ES[e + 1] += ES[e];
  const EC = new Int32Array(ES[nE]), fill = ES.slice(0, nE);
  for (let k = 0; k < nR; k++) EC[fill[ringEdge[k]]++] = k;
  const fCount = (e: number): number => ES[e + 1] - ES[e], fAt = (e: number, i: number): number => posFace[EC[ES[e] + i]];

  // ---- 标记（u8 或 bool，不是零就算标着；可以没有值的列，没有值当没标）
  const sharp = markerOf(geo, "edge", "sharp_edge", nE), smoothM = markerOf(geo, "edge", "smooth", nE), seamM = markerOf(geo, "edge", "uv_seam", nE);
  /** 平滑 = 没标 sharp、挨着正好两张不同的面（文件头）。明暗跨过它连着、它不是结构线：两件事是同一个事实。 */
  const isSmooth = (e: number): boolean => !sharp(e) && fCount(e) === 2 && fAt(e, 0) !== fAt(e, 1);
  /** 开放边上人标了 smooth（没标 sharp）= 曲面从这里延续出去、后面省略：不画轮廓线（文件头）。 */
  const isOmitted = (e: number): boolean => fCount(e) === 1 && smoothM(e) && !sharp(e);

  // ---- 扇的规矩
  /** 面 f 沿边 e 走的方向和边的 a → b 一样 = +1，反着 = −1（取环上第一次碰到它的那一处）。 */
  const dirAlong = (f: number, e: number): number => {
    const s = startOf(f), m = endOf(f) - s;
    for (let i = 0; i < m; i++) if (ringEdge[s + i] === e) return cpr[s + i] === endA(e) ? 1 : -1;
    return 0;
  };
  const cornerAngle = (f: number, j: number): number => {
    const s = startOf(f), m = endOf(f) - s, p = 3 * cpr[s + j], u = 3 * cpr[s + ((j - 1 + m) % m)], w = 3 * cpr[s + ((j + 1) % m)];
    const ux = P[u] - P[p], uy = P[u + 1] - P[p + 1], uz = P[u + 2] - P[p + 2], wx = P[w] - P[p], wy = P[w + 1] - P[p + 1], wz = P[w + 2] - P[p + 2];
    const lu = hypot(ux, uy, uz), lw = hypot(wx, wy, wz);
    return lu > 0 && lw > 0 ? acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy + uz * wz) / (lu * lw)))) : 0;
  };
  /** 面 f 在点 v 上、边 e 之外的另一条环边。 */
  const otherEdgeAt = (f: number, e: number, v: number): number => {
    const s = startOf(f), m = endOf(f) - s;
    for (let i = 0; i < m; i++) {
      if (ringEdge[s + i] !== e) continue;
      if (cpr[s + i] === v) return ringEdge[s + ((i - 1 + m) % m)];
      if (cpr[s + ((i + 1) % m)] === v) return ringEdge[s + ((i + 1) % m)];
    }
    return -1;
  };
  const seen: number[] = [];
  const fan = (f: number, j: number, out: Float64Array): void => {
    const s = startOf(f), m = endOf(f) - s, v = cpr[s + j], n0 = 3 * f;
    // 自己这张面的那一份（角度 × 法向）到真跨过一条边时才算：不跨 = 直接用面的法向，角度白算（第三十六刀写紧；加的先后不变，逐位一样）
    let ax = 0, ay = 0, az = 0, crossed = false;
    seen.length = 0; seen.push(f);
    for (const start of [ringEdge[s + j], ringEdge[s + ((j - 1 + m) % m)]]) {
      let cur = f, sign = 1, e = start;
      for (let step = 0; step < FAN_STEPS && e >= 0; step++) {
        if (!isSmooth(e)) break;
        const nfs = fCount(e);
        let other = -1, many = false;
        for (let i = 0; i < nfs; i++) { const x = fAt(e, i); if (x === cur) continue; if (other === -1) other = x; else if (x !== other) { many = true; break; } }
        if (other === -1 || many) break;
        if (seen.includes(other)) break;
        const la = dirAlong(cur, e), lb = dirAlong(other, e);
        if (la === 0 || lb === 0) break;
        sign *= la * lb < 0 ? 1 : -1;
        if (!crossed) { const w0 = cornerAngle(f, j); ax = N[n0] * w0; ay = N[n0 + 1] * w0; az = N[n0 + 2] * w0; }
        seen.push(other); crossed = true;
        const os = startOf(other), om = endOf(other) - os;
        let jj = -1;
        for (let i = 0; i < om; i++) if (cpr[os + i] === v) { jj = i; break; }
        if (jj >= 0) { const w = cornerAngle(other, jj) * sign, o = 3 * other; ax += N[o] * w; ay += N[o + 1] * w; az += N[o + 2] * w; }
        const ne = otherEdgeAt(other, e, v);
        if (ne < 0) break;
        e = ne; cur = other;
      }
    }
    const l = hypot(ax, ay, az);
    if (!crossed || l < 1e-12) { out[0] = N[n0]; out[1] = N[n0 + 1]; out[2] = N[n0 + 2]; return; }
    const sg = ax * N[n0] + ay * N[n0 + 1] + az * N[n0 + 2] < 0 ? -1 / l : 1 / l;
    out[0] = ax * sg; out[1] = ay * sg; out[2] = az * sg;
  };

  // ---- 三角形：每张画出来的面切好（三角 = 环上的位置），照材质槽号分段
  //   每个三角形顶点在它那张面一圈上的位置（环上位置；下面换成 line 用，这一趟的草稿）、每个三角形是第几张画出来的面（交出去的 polygon；第 57 刀）
  const triRingPos = new Int32Array(3 * triCount), triPolygon = new Int32Array(triCount);
  let polygons = 0;
  const slotOf = col("face", "material_slot")
    ? ((v) => (f: number): number => v[f])(geo.column("face", "material_slot"))
    : () => -1;
  const slots = new Map<number, number[]>();
  for (let f = 0; f < nF; f++) if (drawn[f]) { const sl = slotOf(f); let a = slots.get(sl); if (!a) slots.set(sl, (a = [])); a.push(f); }
  const triFace = new Int32Array(triCount);   // 第三十三刀：每个三角形来自哪张面（面那张表的行号）
  const triCorner = new Int32Array(3 * triCount);   // 每个三角形顶点是角那张表的哪一行（带 UV 列用；绘制工单第 4 刀）
  const position = new Float64Array(9 * triCount), normal = new Float32Array(9 * triCount), groups: { slot: number; start: number; count: number }[] = [];
  const nrm = new Float64Array(3);
  let o = 0;
  for (const sl of [...slots.keys()].sort((x, y) => x - y)) {
    const start = o / 3;
    for (const f of slots.get(sl)!) {
      const s = startOf(f), polygon = polygons++;
      for (let t = tm.triStart[f], end = t + tm.triCount[f]; t < end; t++) {
        triFace[o / 9] = f; triPolygon[o / 9] = polygon;
        for (let i = 0; i < 3; i++) {   // 绕向 = 面的绕向（缓存交出来就是）
          const j = tm.tri[3 * t + i];
          const p = 3 * cpr[s + j];
          triCorner[o / 3] = rc[s + j]; triRingPos[o / 3] = s + j;
          position[o] = P[p]; position[o + 1] = P[p + 1]; position[o + 2] = P[p + 2];
          fan(f, j, nrm);
          normal[o] = nrm[0]; normal[o + 1] = nrm[1]; normal[o + 2] = nrm[2];
          o += 3;
        }
      }
    }
    groups.push({ slot: sl, start, count: o / 3 - start });
  }

  // ---- 点名要带的角上的列（UV）：是角上宽 2 的小数的，照三角形的顶点排好带上；别的不带
  //   一张面在这一列上没有位置（问小库 src/utilities/place-on-canvas；绘制工单第 8 刀，2026-12-10）= 这张面的每个顶点在这一列上都交 NaN。
  //   渲染引擎什么都不 import、只认 NaN（有角是 NaN 的三角形照白模画），所以由这里替它判好：有角是 NaN 的面、画布上没有面积的面，整张照白模画。
  //   同一趟算好每个三角形占着哪些 texel（小库 src/utilities/texel-range，照这一列存着的 64 位小数；texel 的映射第 1 刀，2026-12-16 Claude Opus 5.5）：
  //   四个整数三个顶点写一样的，渲染引擎选格照它夹，自己不算。没有位置的面 = 0。
  const uvs: Record<string, DisplayAttribute> = {}, uvTexels: Record<string, DisplayAttribute> = {};
  for (const name of uvColumns) {
    const c = col("corner", name);
    if (!c || c.tuple_size !== 2 || Object.hasOwn(uvs, name)) continue;
    const v = geo.column("corner", name);
    if (!(v instanceof Float64Array) && !(v instanceof Float32Array)) continue;
    const out = new Float32Array(2 * (o / 3)), placed = new Uint8Array(nF);
    for (let f = 0; f < nF; f++) if (drawn[f] && ringHasPlace(v, rc, startOf(f), endOf(f) - startOf(f))) placed[f] = 1;
    for (let i = 0, n = o / 3; i < n; i++) {
      if (!placed[triFace[(i / 3) | 0]]) { out[2 * i] = NaN; out[2 * i + 1] = NaN; continue; }
      const k = 2 * triCorner[i]; out[2 * i] = v[k]; out[2 * i + 1] = v[k + 1];
    }
    const texels = new Float32Array(4 * (o / 3));
    for (let t = 0, T = o / 9; t < T; t++) {
      if (!placed[triFace[t]] || !triangleTexelRange(v, triCorner[3 * t], triCorner[3 * t + 1], triCorner[3 * t + 2], texels, 12 * t)) continue;
      texels.copyWithin(12 * t + 4, 12 * t, 12 * t + 4); texels.copyWithin(12 * t + 8, 12 * t, 12 * t + 4);
    }
    uvs[name] = { array: out, size: 2 }; uvTexels[name] = { array: texels, size: 4 };
  }
  // ---- 线：每条活的边一段（按行号）。没藏的 = lines；藏着的 = hiddenLines（不画，只给要拓扑的人读；第 57 刀）
  const shown: number[] = [], hiddenEdges: number[] = [];
  for (let e = 0; e < nE; e++) if (geo.alive("edge", e)) (hideE[e] ? hiddenEdges : shown).push(e);
  /** 边的行号 → 第几段线（先 lines、接着 hiddenLines；这份几何自己的下标）。死的边 = −1。 */
  const lineIndex = new Int32Array(nE).fill(-1);
  shown.forEach((e, i) => { lineIndex[e] = i; }); hiddenEdges.forEach((e, i) => { lineIndex[e] = shown.length + i; });
  const inward = (f: number, e: number, out: Float32Array, at: number): void => {
    const a = 3 * endA(e), b = 3 * endB(e), dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], n = 3 * f, sg = dirAlong(f, e);
    out[at] = sg * (N[n + 1] * dz - N[n + 2] * dy); out[at + 1] = sg * (N[n + 2] * dx - N[n] * dz); out[at + 2] = sg * (N[n] * dy - N[n + 1] * dx);
  };
  const linesOf = (lineOf: readonly number[]): DisplayGeometryShape["lines"] => {
    const L = lineOf.length, lineEdge = new Int32Array(L), A = new Float64Array(3 * L), B = new Float64Array(3 * L), W1 = new Float32Array(3 * L), W2 = new Float32Array(3 * L), flag = new Uint8Array(L), seam = new Uint8Array(L);
    for (let i = 0; i < L; i++) {
      const e = lineOf[i], a = 3 * endA(e), b = 3 * endB(e);
      lineEdge[i] = e;   // 第三十三刀：边那张表的行号（第 62 刀起面上的每条边边表里都有一行，没有 -1 了）
      for (let k = 0; k < 3; k++) { A[3 * i + k] = P[a + k]; B[3 * i + k] = P[b + k]; }
      const nfs = fCount(e);   // 没有面的边（零面）：两侧往里的方向都是 0。w1 = 走这条边的头一个环上位置的那张面，w2 = 第二个（三角形的 line 的「哪一侧」照同一个先后）
      if (nfs > 0) { inward(fAt(e, 0), e, W1, 3 * i); if (nfs > 1) inward(fAt(e, 1), e, W2, 3 * i); else { W2[3 * i] = W1[3 * i]; W2[3 * i + 1] = W1[3 * i + 1]; W2[3 * i + 2] = W1[3 * i + 2]; } }
      flag[i] = Math.min(nfs, 3) | (isSmooth(e) || isOmitted(e) ? LINE_FLAG_SMOOTH : 0);
      seam[i] = seamM(e) ? 1 : 0;
    }
    return { count: L, attributes: { a: { array: A, size: 3 }, b: { array: B, size: 3 }, w1: { array: W1, size: 3 }, w2: { array: W2, size: 3 }, flag: { array: flag, size: 1 }, seam: { array: seam, size: 1 } }, edge: lineEdge };
  };
  // ---- 三角形的每条边落在哪段线、哪一侧（交出去的 line）：三角形里挨着的两个顶点在面的一圈上也挨着 = 面的边，照那个环上位置起头的边查
  const triLine = new Int32Array(o / 3).fill(-1);
  for (let t = 0, T = o / 9; t < T; t++) {
    const f = triFace[t], s = startOf(f), m = endOf(f) - s;
    for (let i = 0; i < 3; i++) {
      const ka = triRingPos[3 * t + i], kb = triRingPos[3 * t + (i + 1) % 3];
      const k = s + (ka - s + 1) % m === kb ? ka : s + (kb - s + 1) % m === ka ? kb : -1;
      if (k < 0) continue;
      const e = ringEdge[k], li = e >= 0 && e < nE ? lineIndex[e] : -1;
      if (li >= 0) triLine[3 * t + i] = 2 * li + (fCount(e) > 1 && EC[ES[e] + 1] === k ? 1 : 0);
    }
  }
  // ---- 点：每个活着的点一格（按行号），位置抄三角形的缓存
  const pointOf: number[] = [];
  for (let p = 0; p < nP; p++) if (geo.alive("point", p)) pointOf.push(p);
  const nPt = pointOf.length, pointRow = Int32Array.from(pointOf), PP = new Float64Array(3 * nPt);
  for (let i = 0; i < nPt; i++) { const p = 3 * pointOf[i]; PP[3 * i] = P[p]; PP[3 * i + 1] = P[p + 1]; PP[3 * i + 2] = P[p + 2]; }
  return {
    tris: { count: o / 3, attributes: { position: { array: position, size: 3 }, normal: { array: normal, size: 3 } }, face: triFace, line: triLine, polygon: triPolygon },
    groups,
    lines: linesOf(shown), hiddenLines: linesOf(hiddenEdges),
    points: { count: nPt, attributes: { position: { array: PP, size: 3 } }, point: pointRow },
    faceEdges: { start: Int32Array.from(st.start), edge: ringEdge },   // 每张面那一圈起头的边（corner.edge 照环的先后，上面那份草稿原样交出去；2026-12-10 画风工单第 3 刀之后）
    uvs, uvTexels,
  };
}

