// src/workpiece-view/display-geometry.ts —— 第六刀第二段：一份自由建模的几何 → 交给引擎的三角形和线（读列，现算，不带颜色）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀）。规矩照 ai-docs/20261121-knife6-display-rewrite-workorder.md 第三节；
// 老的那条线（面和边的记录、扇内法线、平滑判定）是标准答案，只在测试里对数，这里一行都不 import。切三角照旧用 src/format/triangulate.ts。
// 大刀第十一刀第 2 节（2026-11-23，Claude Opus 5.5，Catsup小弟）：函数体不动，只换读数据的口——读的那几样写成这个文件自己的只读接口 DisplayTables
//   （上一代的几何形状上正好合它，对着老内核对数的测试原样能跑），tablesOf 从 asset 那一层的读的面和一个 GUID 拼出它；READ_COLUMNS = 它读哪几列。
// 大刀第二十四刀第 2 节（2026-11-25，Claude Opus 5.5）：corner.point、edge.point 要是行号列、指着 point（列交出 of）；不是 = 读不懂。面的角那一段第二十七刀换了。
// 大刀第二十六刀（2026-11-26，Claude Opus 5.5）：行号列一律可以空着；活着的角 / 边那一格空着 = 读不懂。
// 大刀第二十七刀甲（2026-11-26，Claude Opus 5.5）：每张面的角从 lib/mesh 的 readMesh 拿（它是唯一说认不认得出、每张面的角照先后是哪几个的地方）；
//   这里不再有自己的表接口和 tablesOf（换成 MeshTables、meshTablesOf），也不读面和角之间那几列。别的算法（法向、扇、线）没动。
// 现算的邻接（返回之后一样都不留）：每个环上位置往下一个角的那条边（Int32Array，环上位置数）；「两个点 → 边」一张数字键的 Map；
// 每条边挨着的面（两趟：先数、再填，CSR 两条 Int32Array）；每张面的法向（Float64Array，面数 × 3）。一趟跟着点、角、边的个数走。
// 大刀第三十三刀（2026-11-26，Claude Opus 5.5）：多交两个行号的对照——tris.face（每个三角形来自哪张面）、lines.edge（每段线来自哪条边；补出来的 = -1）。
// 大刀第三十六刀（2026-11-26，Claude Opus 5.5，Catsup小弟）：切三角那一半拆成 meshCut（cutWith），吸附的「能吸的样子」src/snap/shape.ts 也从这一份出——点得中、吸得到的 = 画出来的；
//   displayGeometry 只在它上面加扇内法向和线。顺手写紧，一万张面的球算一次 40.0 → 35.1 ms（中位数）。
// 大刀第四十四刀（2026-11-26，Claude Opus 5.5，Catsup小弟）：切好的一份照戳留在 document 的名单上（mesh-cuts.ts，名单上叫 MeshCut），显示和能吸的样子都读它；
//   displayGeometry 不再自己切，切好的那一份由调的人递进来。留着的是普通数据：藏没藏从函数改成算好的数组（hideFace / hideEdge，一格一个 0 / 1）。
import type { PoolGeometry } from "../minccino/contract/scene-source.ts";
import { triangulateFace } from "../format/triangulate.ts";
import { MESH_COLUMNS, meshTablesOf, readMesh, type MeshTables } from "../../lib/mesh/index.ts";

/** 显示几何读的列（"<domain>.<列名>"）= 网格的那几列 + 标记。上游的那一头拿它判「显示读的列变了没有」。 */
export const READ_COLUMNS: readonly string[] = Object.freeze([
  ...MESH_COLUMNS,
  "edge.sharp_edge", "edge.smooth", "edge.soft", "edge.hide_edge", "edge.uv_seam", "face.hide_poly", "face.material_slot",
]);

export type DisplayResult =
  | { readonly kind: "drawn"; readonly geometry: PoolGeometry }
  | { readonly kind: "unreadable"; readonly detail: string };

/** 没写 smooth_default = 老的默认：全部是棱（src/mesh/mesh-kernel.ts SMOOTH_DEFAULT_NEW = { hard, 30 }；读的门口 format/migrate/mesh.ts「老文件 = 全是棱」）。 */
const DEFAULT_SMOOTH = { mode: "hard" as const, angle: 30 };
/** 安静的线在旗上加的数（老的 src/editor/profile-edges.ts CONTOUR_ONLY 同值）。 */
const QUIET = 10;
/** 一份几何交出去的数组最多这么多格（双精度位置 = 每格 8 字节；2^27 格 = 1 GiB）。超了 = 太大，读不懂。 */
const MAX_CELLS = 2 ** 27;
const FAN_STEPS = 256;

const bad = (detail: string): { readonly kind: "unreadable"; readonly detail: string } => ({ kind: "unreadable", detail });
const isObj = (v: unknown): v is { readonly [k: string]: unknown } => !!v && typeof v === "object" && !Array.isArray(v);

/** geo = 一个自由建模的 asset 的几何；smoothDefault = 它的 property smooth_default，原样给；cut = 同一份几何切好的那一份（meshCut 交的，
 *  照戳留着的那一份就行：同一样东西、同一个戳）。不抛：什么毛病都交回 unreadable。不改 cut。 */
export function displayGeometry(geo: MeshTables, smoothDefault: unknown, cut: CutResult): DisplayResult {
  try { return compute(geo, smoothDefault, cut); } catch (e) {
    // 照规矩走不到这里（下面每一样先查过）；真走到了也不往外抛，交回读不懂、说是什么
    return bad(`internal: ${e instanceof RangeError ? "too large" : e instanceof Error ? e.message : String(e)}`);
  }
}

/** 切好的一份网格体（大刀第三十六刀从 compute 拆出来，代码没改）：显示几何和吸附的「能吸的样子」都从这一份出——
 *  切三角形只许这一处，点得中、吸得到的 = 画出来的。只读、不留，每次现算；环上的位置、点、面都是这一份表里的行号。 */
export interface MeshCut {
  readonly nP: number; readonly nF: number; readonly nE: number;
  /** 点，米，每行三个（死的行是 0）。 */
  readonly P: Float64Array;
  /** 第 f 张面的环 = 环上位置 start[f] 到 start[f + 1]；cpr[位置] = 那个角在哪个点上（readMesh 查过：活着、有、指着活着的点）。 */
  readonly start: Int32Array; readonly cpr: Int32Array;
  /** 活的、至少三个角的面 = 1（进邻接）。 */
  readonly ring: Uint8Array;
  /** 面积不是零 = 1；N = 环的 Newell 法向归一（面积是零的留 0）。 */
  readonly formed: Uint8Array; readonly N: Float64Array;
  /** 画出来的面（formed、没藏、切得开）的三角形：环上的位置（相对这张面的第一个角），三个一组；画不出来 = null。 */
  readonly faceTris: readonly ([number, number, number][] | null)[];
  readonly triCount: number;
  /** 藏着的面 / 边（hide_poly / hide_edge）：一格一个 0 / 1，长 = 面 / 边那张表的行数。 */
  readonly hideFace: Uint8Array; readonly hideEdge: Uint8Array;
}
export type CutResult = MeshCut | { readonly kind: "unreadable"; readonly detail: string };

/** 一样东西的切好的一份（照戳留着的那一份就是它算的）：reader 读得到这样东西的表就行（窄的读法也行）。 */
export function cutOf(reader: Parameters<typeof meshTablesOf>[0], guid: Parameters<typeof meshTablesOf>[1]): CutResult {
  return meshCut(meshTablesOf(reader, guid));
}

/** 只切：不算显示用的扇内法向和线（吸附用）。不抛：什么毛病都交回 unreadable（和 displayGeometry 交回的同一句）。 */
export function meshCut(geo: MeshTables): CutResult {
  try {
    const rm = readMesh(geo);
    return rm.kind === "unreadable" ? bad(rm.detail) : cutWith(geo, rm.rings);
  } catch (e) {
    return bad(`internal: ${e instanceof RangeError ? "too large" : e instanceof Error ? e.message : String(e)}`);
  }
}

/** u8 / bool 的标记列：不是零就算标着；可以没有值的列，没有值当没标；表里没有这一列 = 都没标；行号 ≥ rows（补出来的边）什么都没标。 */
function markerOf(geo: MeshTables, domain: string, name: string, rows: number): (r: number) => boolean {
  if (!geo.domains().includes(domain) || !geo.columns(domain).some((c) => c.name === name)) return () => false;
  const v = geo.column(domain, name), h = geo.has(domain, name);
  return (r) => r < rows && (!h || h[r] !== 0) && v[r] !== 0;
}

function compute(geo: MeshTables, smoothDefault: unknown, c: CutResult): DisplayResult {
  // ---- 认不认得出、每张面的角：切好的那一份说了（它问过 readMesh）；smooth_default
  if ("kind" in c) return c;
  const domains = geo.domains();
  const col = (domain: string, name: string) => (domains.includes(domain) ? geo.columns(domain).find((c) => c.name === name) : undefined);
  let mode: "hard" | "smooth" | "angle" = DEFAULT_SMOOTH.mode, deg = DEFAULT_SMOOTH.angle;
  if (smoothDefault !== undefined) {
    const s = smoothDefault;
    if (!isObj(s) || (s.mode !== "hard" && s.mode !== "smooth" && s.mode !== "angle") || typeof s.angle !== "number" || !Number.isFinite(s.angle)) return bad("smooth_default is not { mode: hard | smooth | angle, angle: degrees }");
    mode = s.mode; deg = s.angle;
  }
  const cosMin = Math.cos((deg * Math.PI) / 180) - 1e-12;
  const { nP, nF, nE, P, cpr, ring, formed, N, faceTris, triCount, hideEdge: hideE } = c, st = { start: c.start };
  const ep = geo.column("edge", "point");
  const startOf = (f: number): number => st.start[f], endOf = (f: number): number => st.start[f + 1];
  const nR = cpr.length;
  // ---- 边：表里活的边按行号；面用到、表里没有的补在后面（照面的行号、角的先后）。键 = 两个点的编号（小 × nP + 大），数字不是文字
  const key = (a: number, b: number): number => (a < b ? a * nP + b : b * nP + a);
  const edgeOf = new Map<number, number>();
  const extraA: number[] = [], extraB: number[] = [];
  for (let e = 0; e < nE; e++) if (geo.alive("edge", e)) { const k = key(ep[2 * e], ep[2 * e + 1]); if (!edgeOf.has(k)) edgeOf.set(k, e); }
  const ringEdge = new Int32Array(nR).fill(-1);
  for (let f = 0; f < nF; f++) {
    if (!ring[f]) continue;
    const s = startOf(f), m = endOf(f) - s;
    for (let i = 0; i < m; i++) {
      const a = cpr[s + i], b = cpr[s + ((i + 1) % m)], k = key(a, b);
      let e = edgeOf.get(k);
      if (e === undefined) { e = nE + extraA.length; extraA.push(a); extraB.push(b); edgeOf.set(k, e); }
      ringEdge[s + i] = e;
    }
  }
  const nAll = nE + extraA.length;
  const endA = (e: number): number => (e < nE ? ep[2 * e] : extraA[e - nE]), endB = (e: number): number => (e < nE ? ep[2 * e + 1] : extraB[e - nE]);
  // 每条边挨着的面（同一张面在这条边上出现两次算两次），照面的行号升序
  const fStart = new Int32Array(nAll + 1);
  for (let k = 0; k < nR; k++) if (ringEdge[k] >= 0) fStart[ringEdge[k] + 1]++;
  for (let e = 0; e < nAll; e++) fStart[e + 1] += fStart[e];
  const fill = fStart.slice(0, nAll), fList = new Int32Array(fStart[nAll]);
  for (let f = 0; f < nF; f++) {
    if (!ring[f]) continue;
    const s = startOf(f), m = endOf(f) - s;
    for (let i = 0; i < m; i++) { const e = ringEdge[s + i]; fList[fill[e]++] = f; }
  }
  const facesOf = (e: number): Int32Array => fList.subarray(fStart[e], fStart[e + 1]);

  // ---- 标记（u8 或 bool，不是零就算标着；可以没有值的列，没有值当没标）；补出来的边什么都没标
  const sharp = markerOf(geo, "edge", "sharp_edge", nE), smoothM = markerOf(geo, "edge", "smooth", nE), soft = markerOf(geo, "edge", "soft", nE), seamM = markerOf(geo, "edge", "uv_seam", nE);
  const auto = (e: number): boolean => {
    if (mode === "hard") return false;
    const fs = facesOf(e);
    if (fs.length !== 2 || fs[0] === fs[1]) return false;
    if (mode === "smooth") return true;
    const a = 3 * fs[0], b = 3 * fs[1];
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
    const lu = Math.hypot(ux, uy, uz), lw = Math.hypot(wx, wy, wz);
    return lu > 0 && lw > 0 ? Math.acos(Math.max(-1, Math.min(1, (ux * wx + uy * wy + uz * wz) / (lu * lw)))) : 0;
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
        const fs = facesOf(e);
        let other = -1, many = false;
        for (let i = 0; i < fs.length; i++) { const x = fs[i]; if (x === cur) continue; if (other === -1) other = x; else if (x !== other) { many = true; break; } }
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
    const l = Math.hypot(ax, ay, az);
    if (!crossed || l < 1e-12) { out[0] = N[n0]; out[1] = N[n0 + 1]; out[2] = N[n0 + 2]; return; }
    const sg = ax * N[n0] + ay * N[n0 + 1] + az * N[n0 + 2] < 0 ? -1 / l : 1 / l;
    out[0] = ax * sg; out[1] = ay * sg; out[2] = az * sg;
  };

  // ---- 三角形：每张画出来的面切好（三角 = 环上的位置），照材质槽号分段
  const slotOf = col("face", "material_slot")
    ? ((v, h) => (f: number): number => (!h || h[f] !== 0 ? v[f] : -1))(geo.column("face", "material_slot"), geo.has("face", "material_slot"))
    : () => -1;
  const slots = new Map<number, number[]>();
  for (let f = 0; f < nF; f++) if (faceTris[f]) { const sl = slotOf(f); let a = slots.get(sl); if (!a) slots.set(sl, (a = [])); a.push(f); }
  const triFace = new Int32Array(triCount);   // 第三十三刀：每个三角形来自哪张面（面那张表的行号）
  const position = new Float64Array(9 * triCount), normal = new Float32Array(9 * triCount), groups: { slot: number; start: number; count: number }[] = [];
  const nrm = new Float64Array(3);
  let o = 0;
  for (const sl of [...slots.keys()].sort((x, y) => x - y)) {
    const start = o / 3;
    for (const f of slots.get(sl)!) {
      const s = startOf(f), n0 = 3 * f;
      for (const [a, b0, c0] of faceTris[f]!) {
        triFace[o / 9] = f;
        const pa = 3 * cpr[s + a], pb = 3 * cpr[s + b0], pc = 3 * cpr[s + c0];
        const ux = P[pb] - P[pa], uy = P[pb + 1] - P[pa + 1], uz = P[pb + 2] - P[pa + 2], vx = P[pc] - P[pa], vy = P[pc + 1] - P[pa + 1], vz = P[pc + 2] - P[pa + 2];
        const flip = (uy * vz - uz * vy) * N[n0] + (uz * vx - ux * vz) * N[n0 + 1] + (ux * vy - uy * vx) * N[n0 + 2] < 0;   // 绕向 = 面的绕向
        for (const j of flip ? [a, c0, b0] : [a, b0, c0]) {
          const p = 3 * cpr[s + j];
          position[o] = P[p]; position[o + 1] = P[p + 1]; position[o + 2] = P[p + 2];
          fan(f, j, nrm);
          normal[o] = nrm[0]; normal[o + 1] = nrm[1]; normal[o + 2] = nrm[2];
          o += 3;
        }
      }
    }
    groups.push({ slot: sl, start, count: o / 3 - start });
  }

  // ---- 线：每条活的、没藏的边一段（表里的按行号，补出来的在后面）
  const drawn: number[] = [];
  for (let e = 0; e < nAll; e++) {
    if (e < nE && (!geo.alive("edge", e) || hideE[e])) continue;
    if (endA(e) === endB(e)) continue;   // 两端是同一个点：没有长度，不出
    drawn.push(e);
  }
  const L = drawn.length, lineEdge = new Int32Array(L), A = new Float64Array(3 * L), B = new Float64Array(3 * L), W1 = new Float32Array(3 * L), W2 = new Float32Array(3 * L), flag = new Uint8Array(L), seam = new Uint8Array(L);
  const inward = (f: number, e: number, out: Float32Array, at: number): void => {
    const a = 3 * endA(e), b = 3 * endB(e), dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], n = 3 * f, sg = dirAlong(f, e);
    out[at] = sg * (N[n + 1] * dz - N[n + 2] * dy); out[at + 1] = sg * (N[n + 2] * dx - N[n] * dz); out[at + 2] = sg * (N[n] * dy - N[n + 1] * dx);
  };
  for (let i = 0; i < L; i++) {
    const e = drawn[i], a = 3 * endA(e), b = 3 * endB(e);
    lineEdge[i] = e < nE ? e : -1;   // 第三十三刀：边那张表的行号；面的环上补出来的（表里没有这条边）= -1
    for (let k = 0; k < 3; k++) { A[3 * i + k] = P[a + k]; B[3 * i + k] = P[b + k]; }
    const fe = edgeOf.get(key(endA(e), endB(e)))!, fs = e < nE && fe !== e ? new Int32Array(0) : facesOf(e);   // 重复的那一条：表里第二次出现，面都记在第一条上
    if (fs.length > 0) { inward(fs[0], e, W1, 3 * i); if (fs.length > 1) inward(fs[1], e, W2, 3 * i); else { W2[3 * i] = W1[3 * i]; W2[3 * i + 1] = W1[3 * i + 1]; W2[3 * i + 2] = W1[3 * i + 2]; } }
    flag[i] = Math.min(fs.length, 3) + (isQuiet(e) ? QUIET : 0);
    seam[i] = seamM(e) ? 1 : 0;
  }
  return {
    kind: "drawn",
    geometry: {
      tris: { count: o / 3, attributes: { position: { array: position, size: 3 }, normal: { array: normal, size: 3 } }, face: triFace },
      groups,
      lines: { count: L, attributes: { a: { array: A, size: 3 }, b: { array: B, size: 3 }, w1: { array: W1, size: 3 }, w2: { array: W2, size: 3 }, flag: { array: flag, size: 1 }, seam: { array: seam, size: 1 } }, edge: lineEdge },
    },
  };
}

function cutWith(geo: MeshTables, st: { readonly start: Int32Array; readonly corners: Int32Array }): CutResult {
  const nP = geo.rows("point"), nC = geo.rows("corner"), nF = geo.rows("face"), nE = geo.rows("edge");
  if (nC > MAX_CELLS / 9 || nE + nC > MAX_CELLS / 6 || nP > MAX_CELLS / 3) return bad("too large");
  const q = geo.column("point", "position"), cp = geo.column("corner", "point"), ep = geo.column("edge", "point");
  // 环：第 f 张面 = 环上位置 st[f] 到 st[f + 1]；cpr[位置] = 那个角在哪个点上（readMesh 查过：活着、有、指着活着的点）
  const nR = st.corners.length, cpr = new Int32Array(nR);
  for (let k = 0; k < nR; k++) cpr[k] = cp[st.corners[k]];
  const startOf = (f: number): number => st.start[f], endOf = (f: number): number => st.start[f + 1];
  const pAlive = (p: number): boolean => geo.alive("point", p);
  const pointOk = (p: number): boolean => Number.isInteger(p) && p >= 0 && p < nP;

  // ---- 编号和个数先查一遍（坏的输入不抛、不卡、不乱开数组）
  // 第二十六刀：行号列可以空着（表里没有默认数）；一个活着的角、一条活着的边，point 那一格空着 = 认不出（不当成指着第 0 个点）
  // 第二十六刀：一条活着的边 point 那一格空着 = 认不出（不当成指着第 0 个点）；角那一头归 readMesh
  const eph = geo.has("edge", "point");
  if (eph) for (let e = 0; e < nE; e++) if (eph[e] === 0 && geo.alive("edge", e)) return bad(`edge ${e} has no endpoints`);
  for (let p = 0; p < nP; p++) if (pAlive(p)) for (let k = 0; k < 3; k++) if (!Number.isFinite(q[3 * p + k])) return bad(`point ${p} has a coordinate that is not a finite number`);
  for (let e = 0; e < nE; e++) if (geo.alive("edge", e)) for (let k = 0; k < 2; k++) {
    const p = ep[2 * e + k];
    if (!pointOk(p)) return bad(`edge ${e} has endpoint ${p}, which does not exist`);
    if (!pAlive(p)) return bad(`edge ${e} uses dead point ${p}`);
  }

  // ---- 点换成米（双精度）
  const P = new Float64Array(3 * nP);
  for (let i = 0; i < 3 * nP; i++) P[i] = q[i] * 1e-6;

  // ---- 面：活的、至少三个角的面进邻接（ring = 1；面积是零的也算挨着，照施工单「环上有相邻两个角正好是这两个点的那些面」）；
  //      面积不是零的才出三角形、法向才有值（formed = 1）；法向 = 环的 Newell 法向归一，面积是零的法向留 0
  const N = new Float64Array(3 * nF), formed = new Uint8Array(nF), ring = new Uint8Array(nF);
  for (let f = 0; f < nF; f++) {
    if (!geo.alive("face", f)) continue;
    const s = startOf(f), m = endOf(f) - s;
    if (m < 3) continue;
    ring[f] = 1;
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < m; i++) {
      const a = 3 * cpr[s + i], b = 3 * cpr[s + ((i + 1) % m)];
      nx += (P[a + 1] - P[b + 1]) * (P[a + 2] + P[b + 2]); ny += (P[a + 2] - P[b + 2]) * (P[a] + P[b]); nz += (P[a] - P[b]) * (P[a + 1] + P[b + 1]);
    }
    const l = Math.hypot(nx, ny, nz);
    if (!(l > 0)) continue;   // 面积是零：这一张不出
    N[3 * f] = nx / l; N[3 * f + 1] = ny / l; N[3 * f + 2] = nz / l; formed[f] = 1;
  }

  const hf = markerOf(geo, "face", "hide_poly", nF), he = markerOf(geo, "edge", "hide_edge", nE);
  const hideFace = new Uint8Array(nF), hideEdge = new Uint8Array(nE);
  for (let f = 0; f < nF; f++) if (hf(f)) hideFace[f] = 1;
  for (let e = 0; e < nE; e++) if (he(e)) hideEdge[e] = 1;
  // ---- 三角形：每张画出来的面切好（三角 = 环上的位置）
  const faceTris: ([number, number, number][] | null)[] = new Array(nF).fill(null);
  let triCount = 0;
  for (let f = 0; f < nF; f++) {
    if (!formed[f] || hideFace[f]) continue;
    const s = startOf(f), m = endOf(f) - s;
    let t: [number, number, number][];
    if (m === 3) t = [[0, 1, 2]];
    else {
      const pts = [];
      for (let i = 0; i < m; i++) { const p = 3 * cpr[s + i]; pts.push({ x: P[p], y: P[p + 1], z: P[p + 2] }); }
      try { t = triangulateFace(pts); } catch { continue; }   // 切不开 = 这一张面不成形，不出
    }
    faceTris[f] = t; triCount += t.length;
  }
  if (9 * triCount > MAX_CELLS) return bad("too large");
  return { nP, nF, nE, P, start: st.start, cpr, ring, formed, N, faceTris, triCount, hideFace, hideEdge };
}
