// src/workpiece-view/display-mesh.ts —— 第四刀第四段：工件里一份几何 → 显示用的面和边的记录（FaceRec / EdgeRec，src/editor/pool-mesh.ts）。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第四刀第四段）
// 直白写法：每次调用把这份几何的数组摆成网格体的载荷（MeshDoc），交给现成的 kernelFromMeshDoc 建一个网格体内核，拿它现成的显示契约（MeshView），
// 逐面 buildFaceRec、逐边 buildEdgeRec。扇内法线、切三角、平滑判定都在那几样里面，这里一个都不碰、不抄。
// 代价（施工记录里写着）：每次调用新建一个 MeshKernel + 一个 MeshView，点坐标换成米拷一份、角和面的数组拷一份；不缓存、不听变动。
// 只认自由建模的几何（面直接到角：有 face.corner_end，没有 loop 这一层）；有 loop 这一层的 = 硬表面，这一刀不画。
import type { Geometry, Guid, Json, Workpiece } from "../../lib/workpiece/index.ts";
import type { MeshDoc } from "../format/document.ts";
import type { Material } from "../scene/scene.ts";
import type { EdgeId, FaceId } from "../kernel/kernel.ts";
import type { KernelView } from "../scene/kernel-view.ts";
import { kernelFromMeshDoc } from "../mesh/mesh-doc.ts";
import { MeshView } from "../mesh/mesh-view.ts";
import { buildEdgeRec, buildFaceRec, type EdgeRec, type FaceRec } from "../editor/pool-mesh.ts";
import { F_HIDDEN, F_SEAM, F_SHARP, F_SMOOTH, F_SOFT, F_WIRE } from "../mesh/edge-bits.ts";

export type DisplayMesh =
  | { readonly kind: "freeform"; readonly faces: readonly FaceRec[]; readonly faceIds: readonly FaceId[]; readonly edges: readonly EdgeRec[]; readonly edgeIds: readonly EdgeId[] }
  /** 不出记录：硬表面（这一种这一刀不画）；没有几何；读不懂（why 里说哪里）。 */
  | { readonly kind: "not-drawn"; readonly why: "hardsurface" | "no-geometry" | "unreadable"; readonly detail?: string };

/** 边上的五种标记在文件里的列名 → 网格体载荷那个字节里的位（src/mesh/edge-bits.ts）。 */
const EDGE_MARKS: readonly (readonly [string, number])[] = [["soft", F_SOFT], ["smooth", F_SMOOTH], ["uv_seam", F_SEAM], ["hide_edge", F_HIDDEN], ["sharp_edge", F_SHARP]];
const POINT_UNIT = "1e-6 m";

const isObj = (v: Json | undefined): v is { [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
const hasColumn = (g: Geometry, kind: string, name: string): boolean => g.kinds().includes(kind) && g.columns(kind).some((c) => c.name === name);
const allAlive = (g: Geometry, kind: string): boolean => { const n = g.rows(kind); for (let r = 0; r < n; r++) if (!g.alive(kind, r)) return false; return true; };

/** 一个材质 asset → 显示用的材质（只要名字和底色；贴图这一刀不管）。不在 / 底色认不出 = null。 */
export function materialOf(wp: Workpiece, g: Guid): Material | null {
  const a = wp.asset(g);
  if (!a) return null;
  const c = a.property("color"), n = a.property("name");
  if (!Array.isArray(c) || c.length !== 3 || !c.every((x) => typeof x === "number" && Number.isFinite(x))) return null;
  return { guid: g, name: typeof n === "string" ? n : "", color: [c[0] as number, c[1] as number, c[2] as number] };
}

/** material_slots（[{ code, material: { ref } }]）→ 代号 → 材质 GUID。认不出的一条不进表（那个代号的面 = 没有材质）。 */
function slotTable(slots: Json | undefined): Map<number, Guid> {
  const m = new Map<number, Guid>();
  if (!Array.isArray(slots)) return m;
  for (const s of slots) if (isObj(s) && typeof s.code === "number" && isObj(s.material) && typeof s.material.ref === "string") m.set(s.code, s.material.ref);
  return m;
}

/**
 * 一份几何的显示记录。smoothDefault / materialSlots = 这个 asset 的 property（smooth_default、material_slots），原样给；material = 材质 GUID → 显示用的材质。
 * 面的两侧材质照 buildFaceRec：正面 = 槽号查到的材质，背面没有（网格体单面）。seams = 画不画接缝（照 buildEdgeRec）。
 */
export function displayMesh(geo: Geometry | null, smoothDefault: Json | undefined, materialSlots: Json | undefined, material: (g: Guid) => Material | null, seams = false): DisplayMesh {
  const v = displayView(geo, smoothDefault, materialSlots, material);
  if (v.kind !== "freeform") return v;
  const { view, matOf } = v;
  const faces: FaceRec[] = [], faceIds: FaceId[] = [], edges: EdgeRec[] = [], edgeIds: EdgeId[] = [];
  for (const f of view.faces()) { const r = buildFaceRec(view, f.id, matOf); if (r) { faces.push(r); faceIds.push(f.id); } }
  for (const e of view.edges()) { const r = buildEdgeRec(view, e.id, seams); if (r) { edges.push(r); edgeIds.push(e.id); } }
  return { kind: "freeform", faces, faceIds, edges, edgeIds };
}

/** 同一件事的前一半：这份几何的显示契约 + 槽号 → 材质。现成的 PoolMesh 吃的是显示契约（它在里面自己逐面 buildFaceRec），第五段把这个交给它。 */
export type DisplayView =
  | { readonly kind: "freeform"; readonly view: KernelView; readonly matOf: (slot: number | undefined) => Material | null }
  | { readonly kind: "not-drawn"; readonly why: "hardsurface" | "no-geometry" | "unreadable"; readonly detail?: string };
export function displayView(geo: Geometry | null, smoothDefault: Json | undefined, materialSlots: Json | undefined, material: (g: Guid) => Material | null): DisplayView {
  if (!geo || !geo.kinds().length) return { kind: "not-drawn", why: "no-geometry" };
  if (geo.kinds().includes("loop")) return { kind: "not-drawn", why: "hardsurface" };
  for (const [k, c] of [["point", "position"], ["corner", "point"], ["face", "corner_end"], ["edge", "point"]]) if (!hasColumn(geo, k, c)) return { kind: "not-drawn", why: "unreadable", detail: `no ${k}.${c}` };
  const note = geo.note;
  if (!isObj(note) || note["unit.point.position"] !== POINT_UNIT) return { kind: "not-drawn", why: "unreadable", detail: `point.position unit is not ${POINT_UNIT}` };
  for (const k of ["point", "corner", "face", "edge"]) if (!allAlive(geo, k)) return { kind: "not-drawn", why: "unreadable", detail: `${k} has dead rows` };

  const nP = geo.rows("point"), nC = geo.rows("corner"), nF = geo.rows("face"), nE = geo.rows("edge");
  const q = geo.column("point", "position"), positions = new Float64Array(3 * nP);
  for (let i = 0; i < 3 * nP; i++) positions[i] = q[i] * 1e-6;
  const cp = geo.column("corner", "point"), loopVert = new Int32Array(nC);
  for (let i = 0; i < nC; i++) loopVert[i] = cp[i];
  const ce = geo.column("face", "corner_end"), faceStart = new Int32Array(nF), faceLen = new Int32Array(nF);
  for (let f = 0, at = 0; f < nF; f++) { faceStart[f] = at; faceLen[f] = ce[f] - at; at = ce[f]; }

  const faceMat = new Int32Array(nF).fill(-1);
  if (hasColumn(geo, "face", "material_slot")) {
    const v = geo.column("face", "material_slot"), h = geo.has("face", "material_slot");
    for (let f = 0; f < nF; f++) if (!h || h[f]) faceMat[f] = v[f];
  }
  const faceFlags = new Uint8Array(nF);
  if (hasColumn(geo, "face", "hide_poly")) {
    const v = geo.column("face", "hide_poly"), h = geo.has("face", "hide_poly");
    for (let f = 0; f < nF; f++) if ((!h || h[f]) && v[f]) faceFlags[f] = 1;
  }

  // 边表：标记打进那个字节；不在任何面上的边 = 裸线（新格式里这一条是从表里看出来的，载荷里要明写那一位）
  const onFace = new Set<number>(), key = (a: number, b: number): number => (a < b ? a * nP + b : b * nP + a);
  for (let f = 0; f < nF; f++) for (let i = 0; i < faceLen[f]; i++) onFace.add(key(loopVert[faceStart[f] + i], loopVert[faceStart[f] + ((i + 1) % faceLen[f])]));
  const ep = geo.column("edge", "point"), bits = new Uint8Array(nE);
  for (const [name, bit] of EDGE_MARKS) if (hasColumn(geo, "edge", name)) {
    const v = geo.column("edge", name), h = geo.has("edge", name);
    for (let e = 0; e < nE; e++) if ((!h || h[e]) && v[e]) bits[e] |= bit;
  }
  const pairs: number[] = [], flags: number[] = [];
  for (let e = 0; e < nE; e++) {
    const b = bits[e] | (onFace.has(key(ep[2 * e], ep[2 * e + 1])) ? 0 : F_WIRE);
    if (b) { pairs.push(ep[2 * e], ep[2 * e + 1]); flags.push(b); }
  }

  let sd: MeshDoc["smoothDefault"];
  if (smoothDefault !== undefined) {
    const s = smoothDefault;
    if (!isObj(s) || (s.mode !== "angle" && s.mode !== "smooth" && s.mode !== "hard") || typeof s.angle !== "number") return { kind: "not-drawn", why: "unreadable", detail: "smooth_default" };
    sd = { mode: s.mode, deg: s.angle };
  }
  const doc: MeshDoc = { positions, faceStart, faceLen, loopVert, faceMat, faceFlags, edgePairs: Int32Array.from(pairs), edgeFlags: Uint8Array.from(flags), ...(sd ? { smoothDefault: sd } : {}) };
  let view: MeshView;
  try { view = new MeshView(kernelFromMeshDoc(doc, "workpiece geometry")); } catch (e) { return { kind: "not-drawn", why: "unreadable", detail: e instanceof Error ? e.message : String(e) }; }

  const slots = slotTable(materialSlots);
  const matOf = (slot: number | undefined): Material | null => { if (slot === undefined) return null; const g = slots.get(slot); return g === undefined ? null : material(g); };
  return { kind: "freeform", view, matOf };
}
