// test/display-old-line.ts —— 第六刀：老的那条线（只给测试当标准答案）。不是 .test.ts：测试文件之间不互相 import，公共的放这里。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀）。把新格式的几何摆成老的网格体载荷（MeshDoc）→ 老内核 → 老的面和边的记录。
// 这一段是从第四刀 src/workpiece-view/display-mesh.ts 的 displayView 挪过来的（施工单第六节第 1 条：那个文件删了，把摆成老载荷的那一段挪进测试的工具文件）。
import type { Geometry, Json } from "../lib/workpiece/index.ts";
import type { MeshDoc } from "../src/format/document.ts";
import type { Material } from "../src/scene/scene.ts";
import type { Pt3 } from "../src/kernel/kernel.ts";
import { kernelFromMeshDoc } from "../src/mesh/mesh-doc.ts";
import { MeshView } from "../src/mesh/mesh-view.ts";
import { buildEdgeRec, buildFaceRec } from "../src/editor/pool-mesh.ts";
import { F_HIDDEN, F_SEAM, F_SHARP, F_SMOOTH, F_SOFT, F_WIRE } from "../src/mesh/edge-bits.ts";

const EDGE_MARKS: readonly (readonly [string, number])[] = [["soft", F_SOFT], ["smooth", F_SMOOTH], ["uv_seam", F_SEAM], ["hide_edge", F_HIDDEN], ["sharp_edge", F_SHARP]];
const isObj = (v: Json | undefined): v is { [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
const hasColumn = (g: Geometry, kind: string, name: string): boolean => g.kinds().includes(kind) && g.columns(kind).some((c) => c.name === name);

export interface OldTri { readonly slot: number; readonly pos: readonly number[]; readonly nor: readonly number[] }
export interface OldLine { readonly a: Pt3; readonly b: Pt3; readonly w1: Pt3; readonly w2: Pt3; readonly flag: number; readonly seam: boolean }

/** 老的线：交回三角形（带槽号，位置法线都是单精度）和线（flag 照 seams = false，seam 照 seams = true）。读不进老内核 = null。 */
export function oldLine(geo: Geometry, smoothDefault: Json | undefined): { tris: OldTri[]; lines: OldLine[] } | null {
  const nP = geo.rows("point"), nC = geo.rows("corner"), nF = geo.rows("face"), nE = geo.rows("edge");
  const q = geo.column("point", "position"), positions = new Float64Array(3 * nP);
  for (let i = 0; i < 3 * nP; i++) positions[i] = q[i] * 1e-6;
  const cp = geo.column("corner", "point"), loopVert = new Int32Array(nC);
  for (let i = 0; i < nC; i++) loopVert[i] = cp[i];
  const ce = geo.column("face", "corner_end"), faceStart = new Int32Array(nF), faceLen = new Int32Array(nF);
  for (let f = 0, at = 0; f < nF; f++) { faceStart[f] = at; faceLen[f] = ce[f] - at; at = ce[f]; }
  const faceMat = new Int32Array(nF).fill(-1);
  if (hasColumn(geo, "face", "material_slot")) { const v = geo.column("face", "material_slot"), h = geo.has("face", "material_slot"); for (let f = 0; f < nF; f++) if (!h || h[f]) faceMat[f] = v[f]; }
  const faceFlags = new Uint8Array(nF);
  if (hasColumn(geo, "face", "hide_poly")) { const v = geo.column("face", "hide_poly"), h = geo.has("face", "hide_poly"); for (let f = 0; f < nF; f++) if ((!h || h[f]) && v[f]) faceFlags[f] = 1; }
  const onFace = new Set<number>(), key = (a: number, b: number): number => (a < b ? a * nP + b : b * nP + a);
  for (let f = 0; f < nF; f++) for (let i = 0; i < faceLen[f]; i++) onFace.add(key(loopVert[faceStart[f] + i], loopVert[faceStart[f] + ((i + 1) % faceLen[f])]));
  const ep = geo.column("edge", "point"), bits = new Uint8Array(nE);
  for (const [name, bit] of EDGE_MARKS) if (hasColumn(geo, "edge", name)) { const v = geo.column("edge", name), h = geo.has("edge", name); for (let e = 0; e < nE; e++) if ((!h || h[e]) && v[e]) bits[e] |= bit; }
  const pairs: number[] = [], flags: number[] = [];
  for (let e = 0; e < nE; e++) { const b = bits[e] | (onFace.has(key(ep[2 * e], ep[2 * e + 1])) ? 0 : F_WIRE); if (b) { pairs.push(ep[2 * e], ep[2 * e + 1]); flags.push(b); } }
  let sd: MeshDoc["smoothDefault"];
  if (smoothDefault !== undefined) { const s = smoothDefault; if (!isObj(s) || typeof s.angle !== "number") return null; sd = { mode: s.mode as "hard", deg: s.angle }; }
  const doc: MeshDoc = { positions, faceStart, faceLen, loopVert, faceMat, faceFlags, edgePairs: Int32Array.from(pairs), edgeFlags: Uint8Array.from(flags), ...(sd ? { smoothDefault: sd } : {}) };
  let view: MeshView;
  try { view = new MeshView(kernelFromMeshDoc(doc, "old line")); } catch { return null; }
  const mats = new Map<number, Material>(), matOf = (slot: number | undefined): Material | null => {
    if (slot === undefined || slot < 0) return null;
    let m = mats.get(slot); if (!m) mats.set(slot, (m = { guid: String(slot), name: "", color: [0, 0, 0] } as Material)); return m;
  };
  const tris: OldTri[] = [];
  for (const f of view.faces()) {
    const r = buildFaceRec(view, f.id, matOf);
    if (!r) continue;
    const slot = r.mF ? Number(r.mF.guid) : -1;
    for (let t = 0; t < r.pos.length; t += 9) tris.push({ slot, pos: Array.from(r.pos.subarray(t, t + 9)), nor: Array.from(r.nor.subarray(t, t + 9)) });
  }
  const lines: OldLine[] = [];
  for (const e of view.edges()) {
    const r = buildEdgeRec(view, e.id, false), s = buildEdgeRec(view, e.id, true);
    if (r) lines.push({ a: r.a, b: r.b, w1: r.w1, w2: r.w2, flag: r.flag, seam: !!s?.seam });
  }
  return { tris, lines };
}
