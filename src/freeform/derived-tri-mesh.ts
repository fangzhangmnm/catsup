// src/freeform/derived-tri-mesh.ts —— 三角形的缓存 derivedTriMesh（上岸表第 10 件；名字 user 11-27 定的，总账 1.885）。
// created 2026-11-28 by Claude Fable 5.2（user 11-28：「三角形的缓存：显示、吸附、拾取共用一份，只挪点时只补碰到的面。旧设计可能过时，你重新审视一下，然后做」）。
//
// 这是什么：一样网格的「切好的样子」——点在哪（米）、每张面的一圈角、每张面的法向、每张面的三角形。从真相五列算出来，不进文件、不进撤销记录。
//   显示（display-geometry.ts）、能吸的样子（snap-shape.ts）都从这一份出；拾取读的是能吸的样子，跟着共用。所以：画出来的 = 吸得到的 = 点得中的。
//
// 它知道什么、不知道什么：
//   · 只认几何：真相五列（lib/mesh 的 MESH_COLUMNS）和表的说明（点的单位写在那里）。藏没藏、材质、平滑、选中这些列它不认识——那是读它的人自己往上叠的。
//   · 不知道编辑态、手势、撤销、戳。它只开一本元婴现成的账（哪张表的哪一列被写过），问到的时候照账补。
//   · 读它的人只有一个问法 get(g)（外加拍照用的 fresh(g)）；什么时候整份重算、什么时候只补几张面，读的人不知道。
//
// 怎么补（问到才补，不问不花）：
//   · 账上这样东西的四张表有加行 / 删行 / 列有增删 / 真相列（位置之外）被写过 / 说明被写过 = 整份重算。
//   · 账上只有 point.position 被写过 = 只挪了点：拿留着的那一列和现在的逐格比，真变了的点才算动过；只重算用到这些点的面（法向、三角形）和这些点的位置。
//     比的是数、不是账，所以账多报、拖动每一帧退回再写、撤销重做，补出来的都和从头算的一样。
//   · 别的列被写过 = 和它无关，不动。
//   代价（指导意见）：只挪点 = 一趟比位置（随点数，只是比数）+ 动过的点挨着的面；整份 = 随整个网格。第一次只挪点时多数一份「点 → 面」（随角数），留到下一次整份重算。
//
// 和旧设计不一样的两处（旧 = 20261127-freeform-mesh-design-draft1.md 第七节）：
//   · 旧稿「照戳留着，戳变了重算」：照戳那一套在一步开着时一律现算（拖动的每一帧都是），做不了只补碰到的面。改成听账。
//   · 旧稿「找碰到的面靠反查列」：反查只在编辑态有。这里自己数一份点 → 面，不用知道编辑态。
//
// 交出去的东西（DerivedTriMesh）下一次写表之后就可能被原地改掉：拿到就用，不留着。
import type { AssetCursor, AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Json } from "../../lib/undo/index.ts";
import { MESH_COLUMNS, meshTablesOf } from "../../lib/mesh/index.ts";
import { meshViewOrWhy } from "./kernel/edit-mesh-on-asset.ts";
import { faceTriangles } from "./kernel/face-geometry.ts";

/** 一样网格切好的样子。数组照表的行号排（点、面），一张面的东西在它自己那一段里。只读。 */
export interface DerivedTriMesh {
  /** 点表、面表各有几行（含一步当中暂时死着的行）。 */
  readonly pointRows: number;
  readonly faceRows: number;
  /** 点在哪（米），三个一组，照点的行号。死着的行 = 0（不许读）。 */
  readonly position: Float64Array;
  /** 面 f 的一圈 = 第 ringStart[f] 到 ringStart[f + 1] 格（照先后，从这张面的第一个角起）：ringCorner = 角的行，ringPoint = 那个角的点的行。死着的面 = 空。 */
  readonly ringStart: Int32Array;
  readonly ringCorner: Int32Array;
  readonly ringPoint: Int32Array;
  /** 面 f 的法向（一圈点的 Newell 法向，归一），三个一组。不到三个角、面积是零 = 0 0 0。 */
  readonly normal: Float64Array;
  /** 面 f 的三角形 = 从第 triStart[f] 个起的 triCount[f] 个（位子按「角数 − 2」留，没切出来的位子不许读）。
   *  一个三角形 = tri 里连着的三格，每格是环上的位置 j（相对这张面的第一个角）：它的角 = ringCorner[ringStart[f] + j]，它的点 = ringPoint[ringStart[f] + j]。
   *  绕向 = 这张面的绕向。面积是零、切不开的面 triCount = 0。 */
  readonly triStart: Int32Array;
  readonly triCount: Int32Array;
  readonly tri: Int32Array;
}

/** 一份文档的三角形缓存。get = 这样东西现在的（读不懂 = 原因那一句）；fresh = 不看留着的、从真相从头算一份（别人拍「从头算的」照片时用）。 */
export interface DerivedTriMeshes {
  get(g: Guid): DerivedTriMesh | string;
  fresh(g: Guid): DerivedTriMesh | string;
  close(): void;
}

/** 一份几何的数组最多这么多格（同显示：超了 = 太大，读不懂）。 */
const MAX_CELLS = 2 ** 27;
const DOMAINS: ReadonlySet<string> = new Set(["point", "corner", "face", "edge"]);
const TRUTH: ReadonlySet<string> = new Set(MESH_COLUMNS);

interface Built { readonly mesh: DerivedTriMesh; /** 算的时候 point.position 那一列原样的数（只用来比哪几个点动过）。 */ readonly raw: Float64Array }

/** 从真相从头算一份。读不懂 = 原因。 */
function build(r: AssetReader, g: Guid): Built | string {
  const view = meshViewOrWhy(r, g);
  if (typeof view === "string") return view;
  const geo = meshTablesOf(r, g);
  if (!geo.domains().includes("point")) return "there are no points";
  const nP = geo.rows("point"), nC = geo.rows("corner"), nF = geo.rows("face"), nE = geo.rows("edge");
  if (nC > MAX_CELLS / 9 || nE + nC > MAX_CELLS / 6 || nP > MAX_CELLS / 3) return "too large";
  const q = geo.column("point", "position"), raw = new Float64Array(3 * nP);
  for (let p = 0; p < nP; p++) {
    const o = 3 * p;
    raw[o] = q[o]; raw[o + 1] = q[o + 1]; raw[o + 2] = q[o + 2];
    if (geo.alive("point", p) && !(Number.isFinite(q[o]) && Number.isFinite(q[o + 1]) && Number.isFinite(q[o + 2]))) return `point ${p} has a coordinate that is not a finite number`;
  }
  // 点：换成米只在底座一处（pointsAt）
  const position = new Float64Array(3 * nP);
  { const live: number[] = []; for (let p = 0; p < nP; p++) if (view.pointAlive(p)) live.push(p);
    const m = new Float64Array(3 * live.length); view.pointsAt(live, m);
    for (let i = 0; i < live.length; i++) { const o = 3 * live[i]; position[o] = m[3 * i]; position[o + 1] = m[3 * i + 1]; position[o + 2] = m[3 * i + 2]; } }
  // 每张面的一圈
  const ringStart = new Int32Array(nF + 1), triStart = new Int32Array(nF + 1);
  let ring: number[] = [];
  for (let f = 0; f < nF; f++) {
    if (view.faceAlive(f)) for (const c of view.ringCorners(f)) ring.push(c);
    ringStart[f + 1] = ring.length;
    const m = ringStart[f + 1] - ringStart[f];
    triStart[f + 1] = triStart[f] + (m >= 3 ? m - 2 : 0);
  }
  const ringCorner = Int32Array.from(ring); ring = [];
  const ringPoint = new Int32Array(ringCorner.length);
  for (let k = 0; k < ringCorner.length; k++) ringPoint[k] = view.cornerPoint(ringCorner[k]);
  // 每张面的法向和三角形
  const normal = new Float64Array(3 * nF), triCount = new Int32Array(nF), tri = new Int32Array(3 * triStart[nF]);
  const mesh: DerivedTriMesh = { pointRows: nP, faceRows: nF, position, ringStart, ringCorner, ringPoint, normal, triStart, triCount, tri };
  const cut = cutter(view, mesh);
  for (let f = 0; f < nF; f++) cut(f);
  return { mesh, raw };
}

/** 交回「把面 f 重切一遍、写进 mesh」的函数（整份算和只补几张面用同一个）。 */
function cutter(view: Exclude<ReturnType<typeof meshViewOrWhy>, string>, mesh: DerivedTriMesh): (f: number) => void {
  let buf = new Int32Array(48);
  const n = new Float64Array(3);
  return (f) => {
    const m = mesh.ringStart[f + 1] - mesh.ringStart[f];
    if (m < 3) return;   // 没有圈（死着的面）、不到三个角：法向 0、没有三角形
    if (buf.length < 3 * m) buf = new Int32Array(3 * m);
    const t = faceTriangles(view, f, buf, n);
    if (t > m - 2) throw new Error(`face ${f} with ${m} corners was cut into ${t} triangles`);   // 位子按角数 − 2 留的；切法不加点，到不了这里
    mesh.normal[3 * f] = n[0]; mesh.normal[3 * f + 1] = n[1]; mesh.normal[3 * f + 2] = n[2];
    mesh.triCount[f] = t;
    mesh.tri.set(buf.subarray(0, 3 * t), 3 * mesh.triStart[f]);
  };
}

const whyOf = (e: unknown): string => `internal: ${e instanceof RangeError ? "too large" : e instanceof Error ? e.message : String(e)}`;
function buildOrWhy(r: AssetReader, g: Guid): Built | string { try { return build(r, g); } catch (e) { return whyOf(e); } }

/** 从真相从头算一份三角形（不留）。读不懂 = 原因那一句。不抛。 */
export function derivedTriMeshOf(r: AssetReader, g: Guid): DerivedTriMesh | string {
  const b = buildOrWhy(r, g);
  return typeof b === "string" ? b : b.mesh;
}

/** 拍成普通 JSON（名单拍照用）：只拍读的人读得到的（没切出来的位子不拍）。 */
function photo(v: DerivedTriMesh | string): Json {
  if (typeof v === "string") return { unreadable: v };
  const a = (x: ArrayLike<number>): number[] => Array.from(x), tri: number[] = [];
  for (let f = 0; f < v.faceRows; f++) for (let i = 3 * v.triStart[f], e = i + 3 * v.triCount[f]; i < e; i++) tri.push(v.tri[i]);
  return { pointRows: v.pointRows, faceRows: v.faceRows, position: a(v.position), ringStart: a(v.ringStart), ringCorner: a(v.ringCorner), ringPoint: a(v.ringPoint),
    normal: a(v.normal), triStart: a(v.triStart), triCount: a(v.triCount), tri };
}

const CLEAN = 0, MOVED = 1, ALL = 2;
interface Kept {
  built: Built | string;
  /** 账上记着、还没补的：CLEAN 没有；MOVED 只有点的位置写过；ALL 要整份重算。 */
  dirt: number;
  /** 点 → 用到它的面（第一次只挪点时数；整份重算就扔）。 */
  faces: { readonly start: Int32Array; readonly face: Int32Array } | null;
}

/** 点 → 用到它的面（照圈数一遍；一张面用同一个点两次就记两次，重切时自己去重）。 */
function facesOfPoints(m: DerivedTriMesh): { readonly start: Int32Array; readonly face: Int32Array } {
  const start = new Int32Array(m.pointRows + 1);
  for (let k = 0; k < m.ringPoint.length; k++) start[m.ringPoint[k] + 1]++;
  for (let p = 0; p < m.pointRows; p++) start[p + 1] += start[p];
  const face = new Int32Array(m.ringPoint.length), at = start.slice(0, m.pointRows);
  for (let f = 0; f < m.faceRows; f++) for (let k = m.ringStart[f]; k < m.ringStart[f + 1]; k++) face[at[m.ringPoint[k]]++] = f;
  return { start, face };
}

/** 只挪了点：照现在的位置补 k。补成了 = true；有对不上的（行数变了、动的点不是活的、坐标不是有限的数、读不懂……）= false，调的人整份重算。 */
function patch(r: AssetReader, g: Guid, k: Kept): boolean {
  if (typeof k.built === "string") return false;
  const { mesh, raw } = k.built;
  const view = meshViewOrWhy(r, g);
  if (typeof view === "string") return false;
  const geo = meshTablesOf(r, g);
  if (geo.rows("point") !== mesh.pointRows || geo.rows("face") !== mesh.faceRows) return false;
  const q = geo.column("point", "position"), moved: number[] = [];
  for (let p = 0, o = 0; p < mesh.pointRows; p++, o += 3) {
    if (q[o] === raw[o] && q[o + 1] === raw[o + 1] && q[o + 2] === raw[o + 2]) continue;
    if (!view.pointAlive(p) || !(Number.isFinite(q[o]) && Number.isFinite(q[o + 1]) && Number.isFinite(q[o + 2]))) return false;
    raw[o] = q[o]; raw[o + 1] = q[o + 1]; raw[o + 2] = q[o + 2];
    moved.push(p);
  }
  if (!moved.length) return true;
  const at = new Float64Array(3 * moved.length);
  view.pointsAt(moved, at);
  for (let i = 0; i < moved.length; i++) { const o = 3 * moved[i]; mesh.position[o] = at[3 * i]; mesh.position[o + 1] = at[3 * i + 1]; mesh.position[o + 2] = at[3 * i + 2]; }
  const pf = (k.faces ??= facesOfPoints(mesh)), cut = cutter(view, mesh), done = new Set<number>();
  for (const p of moved) for (let i = pf.start[p]; i < pf.start[p + 1]; i++) {
    const f = pf.face[i];
    if (done.has(f)) continue;
    done.add(f); cut(f);
  }
  return true;
}

/** 名单上的一行（形状照 document 的名单收的那一个写）。 */
interface Row { rebuild(): void; readonly fault: null; readonly loadBearing: boolean; readonly discard: "anytime"; snapshot(): Json; scratch(): Json }
/** 开这份文档的三角形缓存：一份文档只开一次（名单上叫 DerivedTriMesh，名字重了 = 抛）。不承重：规矩和写之前都不问它。随时能扔。 */
export function openDerivedTriMeshes(src: {
  readonly reader: AssetReader;
  cursor(want: { readonly tables?: boolean }): AssetCursor;
  readonly derived: { add(name: string, row: Row): () => void };
}): DerivedTriMeshes {
  const r = src.reader, kept = new Map<Guid, Kept>(), book = src.cursor({ tables: true });
  /** 把账翻成每样留着的东西身上的 dirt；不在了的放掉。 */
  const drain = (): void => {
    const touched = book.take();
    if (!touched) return;
    for (const [g, a] of touched) {
      const k = kept.get(g);
      if (!k) continue;
      if (!r.has(g)) { kept.delete(g); continue; }
      let d = a.notes ? ALL : CLEAN;
      for (const [domain, t] of a.tables) {
        if (!DOMAINS.has(domain)) continue;
        if (t.whole || t.rows || t.columnsChanged) { d = ALL; break; }
        for (const c of t.columns) {
          if (domain === "point" && c === "position") d = Math.max(d, MOVED);
          else if (TRUTH.has(`${domain}.${c}`)) d = ALL;
        }
      }
      k.dirt = Math.max(k.dirt, d);
    }
  };
  const get = (g: Guid): DerivedTriMesh | string => {
    drain();
    let k = kept.get(g);
    if (k && k.dirt === MOVED) {
      let ok = false;
      try { ok = patch(r, g, k); } catch { ok = false; }
      k.dirt = ok ? CLEAN : ALL;
    }
    if (!k || k.dirt !== CLEAN) { k = { built: buildOrWhy(r, g), dirt: CLEAN, faces: null }; kept.set(g, k); }
    return typeof k.built === "string" ? k.built : k.built.mesh;
  };
  const shot = (pick: (g: Guid) => DerivedTriMesh | string): Json => {
    drain();
    const out: Record<string, Json> = {};
    for (const g of [...kept.keys()].sort()) out[g] = photo(pick(g));
    return out;
  };
  const remove = src.derived.add("DerivedTriMesh", {
    rebuild: () => kept.clear(), fault: null, loadBearing: false, discard: "anytime",
    snapshot: () => shot(get),
    scratch: () => shot((g) => derivedTriMeshOf(r, g)),
  });
  let open = true;
  const need = (what: string): void => { if (!open) throw new Error(`DerivedTriMesh is closed (${what})`); };
  return {
    get: (g) => { need("get"); return get(g); },
    fresh: (g) => derivedTriMeshOf(r, g),
    close: () => { if (!open) return; open = false; book.close(); remove(); kept.clear(); },
  };
}
