// src/derived-data/display-geometry/from-mesh.ts —— 多边形网格（自由建模的那一种表）怎么变成交给显示的三角形和线（样子的定义 = ./index.ts）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀；原来是 src/workpiece-view/display-geometry.ts，大刀第四十七刀搬进 src/freeform/display-geometry.ts）。之前每一刀改了什么在 git 历史里。
// 上岸表第 96 件（edited 2026-11-29 by Claude Fable 5.2；user 11-28：「显示用的几何不应该归自由建模引擎管」）：搬出编辑引擎，和样子本身住同一个目录。算法没改。
//   不再开编辑引擎的底座：「这个角起头的是哪条边」是真相的一列（corner.edge，上岸表第 95 件），直接读。
// 上岸表第 100 件（edited 2026-11-29 by Claude Opus 5.5；user 11-29：「都拿掉」）：真相那一侧不再查——角起头的边、边的两头是两个不同的点，由几何类型在落定前和打开文件时查过。
//   只读递进来的那份表（2026-12-07 之前：元婴的真相，经网格小库 lib/mesh 的 meshTablesOf）、这样东西的 property smooth_default、三角形的缓存。不 import src/freeform、画的引擎、任何一家系统。
// 这里只剩显示自己的事：藏没藏、扇内法向（平滑）、照材质分段、线。点在哪、每张面的一圈、面法向、三角形读三角形的缓存（和吸附对象同一份；绕向由切面的函数保证）。
// 每条边被哪几个圈上位置走过（同一张面走两次算两次，藏着的面也算）：这一趟里沿每张面的圈数出来的局部变量（两趟，CSR），算完就丢。
//   user 11-29（上岸表第 96 件开工时问过三个问题）：留着当局部变量，不问元婴的反查、不进三角形的缓存——它只是 corner.edge 这一列照边重新分一下组，
//   活不过这一次计算；问反查 = 每份画着的几何都常驻一份，比沿圈数一遍贵（「我倾向局部变量，省内存」）。
// 上岸表第 104 件（edited 2026-11-29 by Claude Opus 5.5）：加上点——每个活着的点一格，位置直接抄三角形的缓存里照点表的行号排的那一份，不另算。
//   网格没有「藏点」的列（藏面、藏边有）：活着的点都交；藏着的面、边上的点照样交。
// 什么算读不懂（交回原因，不抛）：三角形的缓存交回了原因（只会是程序的毛病）；default_smooth_mode 的样子不对；太大。
// edited 2026-12-07 by Claude Fable 5.2（修改器工单第 1 刀）：不再拿读的面自己去读元婴，吃一份递进来的只读的表（derived attributes 交的）和缓存本身递来的 property 的值。
import type { AssetTouched } from "../../document-model/asset-workpiece/index.ts";
import type { AttributeTables } from "../../utilities/attribute-tables/index.ts";
import { ringHasPlace } from "../../utilities/place-on-canvas/index.ts";
import { version } from "../../backward-compatibility/index.ts";
import { markerOf } from "../../../lib/mesh/index.ts";
import { MESH_GEOMETRY_TYPE } from "../../document-model/geometry-type/index.ts";
import type { DerivedTriMesh } from "../tri-mesh/index.ts";
import { acos, cos, hypot } from "../../utilities/exact-math/index.ts";
import type { DisplayAttribute, DisplayGeometryFrom, DisplayGeometryShape } from "./index.ts";

/** 显示几何读的列（"<domain>.<列名>"）= 网格的那几列 + 标记。上游的那一头拿它判「显示读的列变了没有」。 */
const READ_COLUMNS: ReadonlySet<string> = new Set([
  ...MESH_GEOMETRY_TYPE.truthColumns.map((c) => `${c.domain}.${c.column}`),
  "edge.sharp", "edge.smooth", "edge.soft", "edge.hidden", "edge.uv_seam", "face.hidden", "face.material_slot",
]);

const DOMAINS: ReadonlySet<string> = new Set(["point", "corner", "face", "edge"]);
/** 这份做法读的 property。 */
export const MESH_DISPLAY_GEOMETRY_KEYS: ReadonlySet<string> = new Set(["default_smooth_mode"]);
/** default_smooth_mode 的意思是这份做法定的：它的定义（名字 → 现在的号）。总接线把这张登记单递给文档的口。 */
export const MESH_DISPLAY_REGISTRATION = Object.freeze({ name: "mesh-display", properties: Object.freeze({ default_smooth_mode: version(1, 0, 0) }), definitionOnly: Object.freeze(["default_smooth_mode"]) });   // definitionOnly（2026-12-09）：这份做法只读定义上的 default_smooth_mode，部件的覆盖里写了不起作用，写覆盖的命令拒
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

/** 没写 default_smooth_mode = 老的默认：全部是棱（src/mesh/mesh-kernel.ts SMOOTH_DEFAULT_NEW = { hard, 30 }；读的门口 format/migrate/mesh.ts「老文件 = 全是棱」）。 */
const DEFAULT_SMOOTH = { mode: "hard" as const, angle: 30 };
/** 安静的线在旗上加的数（老的 src/editor/profile-edges.ts CONTOUR_ONLY 同值）。 */
const QUIET = 10;
/** 一份几何交出去的数组最多这么多格（双精度位置 = 每格 8 字节；2^27 格 = 1 GiB）。超了 = 太大，读不懂。 */
const MAX_CELLS = 1 << 27;
const FAN_STEPS = 256;

const isObj = (v: unknown): v is { readonly [k: string]: unknown } => !!v && typeof v === "object" && !Array.isArray(v);

/** 一样东西 → 交给显示的那一份；读不懂 = 原因那一句。不抛：什么毛病都交回原因。 */
function meshDisplayGeometry(tables: AttributeTables, tris: DerivedTriMesh | string, properties: Readonly<Record<string, unknown>>, uvColumns: readonly string[]): DisplayGeometryShape | string {
  try { return compute(tables, properties.default_smooth_mode, tris, uvColumns); } catch (e) {
    // 程序的毛病才走到这里；不往外抛，交回读不懂、说是什么
    return `internal: ${e instanceof RangeError ? "too large" : e instanceof Error ? e.message : String(e)}`;
  }
}
/** 多边形网格的那一份做法、它读的表有没有被写到（和它的三角形缓存一起交给 DisplayGeometries）。 */
export const MESH_DISPLAY_GEOMETRY: DisplayGeometryFrom = meshDisplayGeometry;
export const MESH_DISPLAY_GEOMETRY_TOUCHED: (a: AssetTouched) => boolean = meshTouched;

const bad = (detail: string): string => detail;
function compute(geo: AttributeTables, smoothDefault: unknown, tm: DerivedTriMesh | string, uvColumns: readonly string[]): DisplayGeometryShape | string {
  // ---- 三角形的缓存交回原因 = 照样交回；default_smooth_mode
  if (typeof tm === "string") return bad(tm);
  const domains = geo.domains();
  const col = (domain: string, name: string) => (domains.includes(domain) ? geo.columns(domain).find((c) => c.name === name) : undefined);
  let mode: "hard" | "smooth" | "angle" = DEFAULT_SMOOTH.mode, deg = DEFAULT_SMOOTH.angle;
  if (smoothDefault !== undefined) {
    const s = smoothDefault;
    if (!isObj(s) || (s.mode !== "hard" && s.mode !== "smooth" && s.mode !== "angle") || typeof s.angle !== "number" || !Number.isFinite(s.angle)) return bad("default_smooth_mode is not { mode: hard | smooth | angle, angle: degrees }");
    mode = s.mode; deg = s.angle;
  }
  const cosMin = cos((deg * Math.PI) / 180) - 1e-12;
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
  const sharp = markerOf(geo, "edge", "sharp", nE), smoothM = markerOf(geo, "edge", "smooth", nE), soft = markerOf(geo, "edge", "soft", nE), seamM = markerOf(geo, "edge", "uv_seam", nE);
  const auto = (e: number): boolean => {
    if (mode === "hard") return false;
    if (fCount(e) !== 2 || fAt(e, 0) === fAt(e, 1)) return false;
    if (mode === "smooth") return true;
    const a = 3 * fAt(e, 0), b = 3 * fAt(e, 1);
    return Math.abs(N[a] * N[b] + N[a + 1] * N[b + 1] + N[a + 2] * N[b + 2]) >= cosMin;
  };
  const isSmooth = (e: number): boolean => !sharp(e) && (smoothM(e) || auto(e));
  const isQuiet = (e: number): boolean => soft(e) || (!sharp(e) && !smoothM(e) && auto(e));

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
  //   每个三角形记下它画到的是哪张面的哪几个环上的位置（下面硬边的那几列要用）
  const triRing = new Int32Array(3 * triCount);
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
      const s = startOf(f);
      for (let t = tm.triStart[f], end = t + tm.triCount[f]; t < end; t++) {
        triFace[o / 9] = f;
        for (let i = 0; i < 3; i++) {   // 绕向 = 面的绕向（缓存交出来就是）
          const j = tm.tri[3 * t + i];
          const p = 3 * cpr[s + j];
          triCorner[o / 3] = rc[s + j]; triRing[o / 3] = j;
          position[o] = P[p]; position[o + 1] = P[p + 1]; position[o + 2] = P[p + 2];
          fan(f, j, nrm);
          normal[o] = nrm[0]; normal[o + 1] = nrm[1]; normal[o + 2] = nrm[2];
          o += 3;
        }
      }
    }
    groups.push({ slot: sl, start, count: o / 3 - start });
  }

  // ---- 每个三角形三条边各自是不是面的一条硬边、对面那张面朝哪、这条边离哪多远、这里有多厚（显示的倒角用；样子 = ./index.ts 的 HARD_EDGE_ATTRIBUTES）
  const edgeAttributes = hardEdgeInfo({
    vertices: o / 3, triFace, triRing, position, P, N, cpr, ringEdge, startOf, endOf,
    neighbor: (f, e) => {
      if (isSmooth(e) || fCount(e) !== 2) return -1;
      const a = fAt(e, 0), b = fAt(e, 1);
      return a === b ? -1 : a === f ? b : b === f ? a : -1;
    },
    sameWay: (f, g, e) => dirAlong(f, e) * dirAlong(g, e) > 0,
  });

  // ---- 点名要带的角上的列（UV）：是角上宽 2 的小数的，照三角形的顶点排好带上；别的不带
  //   一张面在这一列上没有位置（问小库 src/utilities/place-on-canvas；绘制工单第 8 刀，2026-12-10）= 这张面的每个顶点在这一列上都交 NaN。
  //   渲染引擎什么都不 import、只认 NaN（有角是 NaN 的三角形照白模画），所以由这里替它判好：有角是 NaN 的面、画布上没有面积的面，整张照白模画。
  const uvs: Record<string, DisplayAttribute> = {};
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
    uvs[name] = { array: out, size: 2 };
  }
  // ---- 线：每条活的、没藏的边一段（按行号）
  const lineOf: number[] = [];
  for (let e = 0; e < nE; e++) if (geo.alive("edge", e) && !hideE[e]) lineOf.push(e);
  const L = lineOf.length, lineEdge = new Int32Array(L), A = new Float64Array(3 * L), B = new Float64Array(3 * L), W1 = new Float32Array(3 * L), W2 = new Float32Array(3 * L), flag = new Uint8Array(L), seam = new Uint8Array(L);
  const inward = (f: number, e: number, out: Float32Array, at: number): void => {
    const a = 3 * endA(e), b = 3 * endB(e), dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], n = 3 * f, sg = dirAlong(f, e);
    out[at] = sg * (N[n + 1] * dz - N[n + 2] * dy); out[at + 1] = sg * (N[n + 2] * dx - N[n] * dz); out[at + 2] = sg * (N[n] * dy - N[n + 1] * dx);
  };
  for (let i = 0; i < L; i++) {
    const e = lineOf[i], a = 3 * endA(e), b = 3 * endB(e);
    lineEdge[i] = e;   // 第三十三刀：边那张表的行号（第 62 刀起面上的每条边边表里都有一行，没有 -1 了）
    for (let k = 0; k < 3; k++) { A[3 * i + k] = P[a + k]; B[3 * i + k] = P[b + k]; }
    const nfs = fCount(e);   // 没有面的边（零面）：两侧往里的方向都是 0
    if (nfs > 0) { inward(fAt(e, 0), e, W1, 3 * i); if (nfs > 1) inward(fAt(e, 1), e, W2, 3 * i); else { W2[3 * i] = W1[3 * i]; W2[3 * i + 1] = W1[3 * i + 1]; W2[3 * i + 2] = W1[3 * i + 2]; } }
    flag[i] = Math.min(nfs, 3) + (isQuiet(e) ? QUIET : 0);
    seam[i] = seamM(e) ? 1 : 0;
  }
  // ---- 点：每个活着的点一格（按行号），位置抄三角形的缓存
  const pointOf: number[] = [];
  for (let p = 0; p < nP; p++) if (geo.alive("point", p)) pointOf.push(p);
  const nPt = pointOf.length, pointRow = Int32Array.from(pointOf), PP = new Float64Array(3 * nPt);
  for (let i = 0; i < nPt; i++) { const p = 3 * pointOf[i]; PP[3 * i] = P[p]; PP[3 * i + 1] = P[p + 1]; PP[3 * i + 2] = P[p + 2]; }
  return {
    tris: { count: o / 3, attributes: { position: { array: position, size: 3 }, normal: { array: normal, size: 3 }, ...edgeAttributes }, face: triFace },
    groups,
    lines: { count: L, attributes: { a: { array: A, size: 3 }, b: { array: B, size: 3 }, w1: { array: W1, size: 3 }, w2: { array: W2, size: 3 }, flag: { array: flag, size: 1 }, seam: { array: seam, size: 1 } }, edge: lineEdge },
    points: { count: nPt, attributes: { position: { array: PP, size: 3 } }, point: pointRow },
    faceEdges: { start: Int32Array.from(st.start), edge: ringEdge },   // 每张面那一圈起头的边（corner.edge 照环的先后，上面那份草稿原样交出去；2026-12-10 画风工单第 3 刀之后）
    uvs,
  };
}

/** 硬边那几列要读的（compute 里的草稿，原样递进来）。 */
interface HardEdgeInput {
  readonly vertices: number;
  readonly triFace: Int32Array;
  /** 每个三角形顶点是它那张面的环上第几个位置。 */
  readonly triRing: Int32Array;
  /** 三角形顶点的位置（照顶点排）。 */
  readonly position: Float64Array;
  /** 点的位置、面的法向（三角形的缓存）。 */
  readonly P: ArrayLike<number>;
  readonly N: ArrayLike<number>;
  readonly cpr: ArrayLike<number>;
  readonly ringEdge: Int32Array;
  startOf(f: number): number;
  endOf(f: number): number;
  /** 面 f 沿边 e 的另一张面；不是一条两张面之间的硬边 = −1。 */
  neighbor(f: number, e: number): number;
  /** 两张面沿边 e 走的方向一样（绕向不一致，对面的法向要翻过来）。 */
  sameWay(f: number, g: number, e: number): boolean;
}
/** 交给显示的倒角那几列（名字和意思写在 ./index.ts 的 HARD_EDGE_ATTRIBUTES）。三角形的第 i 条边 = 顶点 i 对着的那条边。 */
function hardEdgeInfo(x: HardEdgeInput): Record<string, DisplayAttribute> {
  const V = x.vertices, P = x.P, N = x.N;
  const n0 = new Int8Array(3 * V), n1 = new Int8Array(3 * V), n2 = new Int8Array(3 * V), height = new Float32Array(3 * V), thick = new Float32Array(3 * V);
  const normals = [n0, n1, n2];
  // 面上一条边在这张面里有多宽：面上的点离这条边所在直线最远多远（平面多边形 = 面在垂直于这条边方向上的宽度）；照环上的位置记，用到才算
  const widthMemo = new Map<number, Float64Array>();
  const widths = (f: number): Float64Array => {
    let w = widthMemo.get(f);
    if (w) return w;
    const s = x.startOf(f), m = x.endOf(f) - s;
    w = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      const a = 3 * x.cpr[s + i], b = 3 * x.cpr[s + ((i + 1) % m)];
      const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l = hypot(dx, dy, dz);
      if (l <= 0) continue;
      let best = 0;
      for (let k = 0; k < m; k++) {
        const p = 3 * x.cpr[s + k], px = P[p] - P[a], py = P[p + 1] - P[a + 1], pz = P[p + 2] - P[a + 2];
        const d = hypot(dy * pz - dz * py, dz * px - dx * pz, dx * py - dy * px) / l;
        if (d > best) best = d;
      }
      w[i] = best;
    }
    widthMemo.set(f, w);
    return w;
  };
  /** 边 e 在面 f 里有多宽（面走两次的边取窄的那一次）。 */
  const widthOf = (f: number, e: number): number => {
    const s = x.startOf(f), m = x.endOf(f) - s, w = widths(f);
    let best = Infinity;
    for (let i = 0; i < m; i++) if (x.ringEdge[s + i] === e && w[i] < best) best = w[i];
    return best === Infinity ? 0 : best;
  };
  const q = (v: number): number => Math.max(-127, Math.min(127, Math.round(v * 127)));
  for (let t = 0; 3 * t + 2 < V; t++) {
    const f = x.triFace[t], s = x.startOf(f), m = x.endOf(f) - s, v0 = 3 * t;
    // 三角形的三条边的长度、面积的两倍 → 每个顶点到对边的高
    const p = (i: number): number => 3 * (v0 + i), X = x.position;
    const len = (i: number, j: number): number => hypot(X[p(j)] - X[p(i)], X[p(j) + 1] - X[p(i) + 1], X[p(j) + 2] - X[p(i) + 2]);
    const ux = X[p(1)] - X[p(0)], uy = X[p(1) + 1] - X[p(0) + 1], uz = X[p(1) + 2] - X[p(0) + 2], wx = X[p(2)] - X[p(0)], wy = X[p(2) + 1] - X[p(0) + 1], wz = X[p(2) + 2] - X[p(0) + 2];
    const area2 = hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx);
    const h = [0, 1, 2].map((i) => { const l = len((i + 1) % 3, (i + 2) % 3); return l > 0 ? area2 / l : 0; });
    for (let i = 0; i < 3; i++) {
      // 顶点 i 对着的那条边 = 顶点 i+1 → i+2；是面的一条边 = 两个顶点在环上挨着
      const ja = x.triRing[v0 + (i + 1) % 3], jb = x.triRing[v0 + (i + 2) % 3];
      const k = (ja + 1) % m === jb ? ja : (jb + 1) % m === ja ? jb : -1;
      let nx = 0, ny = 0, nz = 0, th = 0;
      if (k >= 0) {
        const e = x.ringEdge[s + k], g = x.neighbor(f, e);
        if (g >= 0) {
          const sg = x.sameWay(f, g, e) ? -1 : 1;
          nx = sg * N[3 * g]; ny = sg * N[3 * g + 1]; nz = sg * N[3 * g + 2];
          th = Math.min(widthOf(f, e), widthOf(g, e));
        }
      }
      for (let c = 0; c < 3; c++) {   // 照顶点排：一个三角形的三个顶点写一样的（显卡里当 flat 用）
        const o = 3 * (v0 + c) + i;
        height[o] = h[i]!; thick[o] = th;
        const nn = normals[i]!, b = 3 * (v0 + c);
        nn[b] = q(nx); nn[b + 1] = q(ny); nn[b + 2] = q(nz);
      }
    }
  }
  return {
    edge_neighbor_0: { array: n0, size: 3, normalized: true }, edge_neighbor_1: { array: n1, size: 3, normalized: true }, edge_neighbor_2: { array: n2, size: 3, normalized: true },
    edge_height: { array: height, size: 3 }, edge_thickness: { array: thick, size: 3 },
  };
}
