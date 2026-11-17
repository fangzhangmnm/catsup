// tools/convert-legacy/convert.ts —— 老文件（现行读法 readCatsup 读出来的 CatsupDocument）→ 契约稿第一稿的 Model（codec.ts）。只读老文件、不改 src/。
// 去向照契约稿第六节、第十一节；稿里没写的不猜：碰到这一轮不转的东西（组、素材架、角上的自定义列、几张图的材质通道……）直接抛，说清是哪一样。
// 每一份都记三类话给转换报告：转了什么、没带过来的（逐项点名）、这一份特有的事。verify.ts 另外按「读回来对现行读法」逐项核，不信这里的话。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
import crypto from "node:crypto";
import type { CatsupDocument, DefinitionDoc, InstanceDoc, MeshDoc, GuidesDoc, TextureDoc } from "../../src/format/document.ts";
import { paintLayoutUvSet, isOldPaintRow } from "../../src/format/document.ts";
import type { BrepSnapshot } from "../../src/kernel/kernel.ts";
import { settingsNow } from "../../src/format/migrate/settings.ts";
import { CONTRACT, CONVENTIONS, MEDIA_OF_SUFFIX, MESH_MARKS, BREP_MARKS, type BrepPkg, type Entity, type Geometry, type Guid, type Guides, type Layer, type Layout, type M12, type Material, type MeshPkg, type Model, type Slots, type Texture, type V3 } from "./codec.ts";

export interface Notes { converted: string[]; dropped: string[]; special: string[]; /** 给 verify 对数的：已经点名、读回来会和现行读法对不上的几类。 */ known: Record<string, number> }

/** 新铸的身份要能重现（第六节）：从老定义的 GUID 和用途算出来；写成和现在一样的 v4 形状（现行的 isGuid 只认 v4）。 */
export function mintFrom(source: Guid, purpose: string): Guid {
  const b = crypto.createHash("sha256").update(`catsup contract ${CONTRACT} conversion / ${purpose} / ${source}`).digest().subarray(0, 16);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const AXES = ["x", "y", "z"] as const;
const frame12 = (f: { origin: { x: number; y: number; z: number }; x: { x: number; y: number; z: number }; y: { x: number; y: number; z: number }; z: { x: number; y: number; z: number } }): number[] => [f.origin, f.x, f.y, f.z].flatMap((p) => [p.x, p.y, p.z]);
const IDENTITY_FRAME = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
export const isIdentityFrame = (a: readonly number[]): boolean => a.every((v, i) => v === IDENTITY_FRAME[i] && !Object.is(v, -0));
/** 自由建模的点落到 1 微米格：对称的取整（绝对值四舍五入再带回符号），镜像两半照样互为相反数（第六节）。 */
export const umSym = (x: number): number => { const q = Math.round(Math.abs(x) * 1e6); return x < 0 ? -q : q; };
const v3 = (p: { x: number; y: number; z: number }): V3 => [p.x, p.y, p.z];

function guidesOf(g: GuidesDoc): Guides {
  return { lines: g.lines.map((l) => ({ p: v3(l.p), dir: v3(l.dir) })), points: g.points.map((p) => ({ p: v3(p.p) })), circles: (g.circles ?? []).map((c) => ({ c: v3(c.c), n: v3(c.n), r: c.r })), spheres: (g.spheres ?? []).map((s) => ({ c: v3(s.c), r: s.r })) };
}
/** 材质槽：只列用到的槽，先后照老槽号从小到大（第六节 D）。 */
function slotsOf(def: DefinitionDoc, values: ArrayLike<number>, width: number): Slots | null {
  const used = [...new Set(Array.from(values).filter((v) => v >= 0))].sort((a, b) => a - b);
  if (!used.length) return null;
  const slots = used.map((s) => { const g = def.materialSlots[s]; if (g === undefined) throw new Error(`「${def.name}」a face uses slot ${s}, the slot table has ${def.materialSlots.length}`); if (g === null) throw new Error(`「${def.name}」a face uses slot ${s}, which is an empty slot (null)`); return g; });
  const at = new Map(used.map((s, i) => [s, i]));
  for (const v of Array.from(values)) if (v < -1) throw new Error(`「${def.name}」material value ${v} is not a slot`);
  return { index: Int32Array.from(values, (v) => (v >= 0 ? at.get(v)! : 0)), has: Uint8Array.from(values, (v) => (v >= 0 ? 1 : 0)), slots };
  void width;
}
const anyTrue = (a: Uint8Array): Uint8Array | undefined => (a.some((x) => x) ? a : undefined);

function meshPkg(def: DefinitionDoc, notes: Notes): MeshPkg {
  const m = def.mesh as MeshDoc;
  if (m.columns?.length) throw new Error(`「${def.name}」has corner columns besides texture coordinates; this round does not convert them`);
  const nV = m.positions.length / 3, nF = m.faceLen.length;
  const position = Int32Array.from(m.positions, umSym);
  let at = 0;
  const faceCornerEnd = new Int32Array(nF);
  for (let f = 0; f < nF; f++) { if (m.faceStart[f] !== at) throw new Error(`「${def.name}」face ${f} corners are not stored in order`); at += m.faceLen[f]; faceCornerEnd[f] = at; }
  if (at !== m.loopVert.length) throw new Error(`「${def.name}」corner count ${m.loopVert.length} ≠ ${at}`);
  const cornerPoint = Int32Array.from(m.loopVert);
  // 边表整张存：先按面走、第一次碰到的先后；再补只在边表里列着的（不在任何面上的线）。
  const key = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);
  const edgeAt = new Map<string, number>(), edges: number[] = [], onFace = new Set<string>();
  for (let f = 0; f < nF; f++) for (let i = 0; i < m.faceLen[f]; i++) {
    const a = m.loopVert[m.faceStart[f] + i], b = m.loopVert[m.faceStart[f] + ((i + 1) % m.faceLen[f])];
    if (a === b) throw new Error(`「${def.name}」face ${f} repeats point ${a} at neighbouring corners`);
    const k = key(a, b); onFace.add(k);
    if (!edgeAt.has(k)) { edgeAt.set(k, edges.length / 2); edges.push(a, b); }
  }
  const flagOf = new Map<number, number>();
  for (let j = 0; j < m.edgeFlags.length; j++) {
    const a = m.edgePairs[2 * j], b = m.edgePairs[2 * j + 1], k = key(a, b);
    if (!edgeAt.has(k)) { edgeAt.set(k, edges.length / 2); edges.push(a, b); }
    flagOf.set(edgeAt.get(k)!, (flagOf.get(edgeAt.get(k)!) ?? 0) | m.edgeFlags[j]);
  }
  const nE = edges.length / 2, BIT: Record<(typeof MESH_MARKS)[number], number> = { soft: 1, smooth: 2, uv_seam: 4, hide_edge: 8, sharp_edge: 32 };
  const marks: MeshPkg["marks"] = {};
  for (const name of MESH_MARKS) { const col = new Uint8Array(nE); for (const [e, fl] of flagOf) if (fl & BIT[name]) col[e] = 1; const v = anyTrue(col); if (v) marks[name] = v; }
  let wireOnFace = 0;
  for (const [e, fl] of flagOf) if (fl & 16 && onFace.has(key(edges[2 * e], edges[2 * e + 1]))) wireOnFace++;
  if (wireOnFace) { notes.dropped.push(`「${def.name}」${wireOnFace} 条挂着面的边带着「裸线」位：不带（第十一节第 5 条；新格式里「不在任何面上」是从表里算出来的）`); notes.known.wireOnFace = (notes.known.wireOnFace ?? 0) + wireOnFace; }
  const hidePoly = anyTrue(Uint8Array.from(m.faceFlags, (x) => x & 1)) ?? null;
  const material = slotsOf(def, m.faceMat, 1);
  let uv: MeshPkg["uv"] = null;
  if (m.uv) {
    const atUv = Int32Array.from(m.uv.data, (x) => { const q = x * 1024; if (!Number.isInteger(q)) throw new Error(`「${def.name}」texture coordinate ${x} is not on the 1/1024 cell grid`); return q; });
    uv = { set: Int32Array.from(m.uv.faceSet, (s) => (s >= 0 ? s : 0)), has: Uint8Array.from(m.uv.faceSet, (s) => (s >= 0 ? 1 : 0)), slots: [...m.uv.sets], at: atUv };
    for (const s of m.uv.faceSet) if (s >= m.uv.sets.length) throw new Error(`「${def.name}」face uses texture layout slot ${s}, the table has ${m.uv.sets.length}`);
  }
  void nV;
  return { kind: "mesh", position, edgePoint: Int32Array.from(edges), marks, faceCornerEnd, cornerPoint, material, hidePoly, uv, guides: guidesOf(def.guides) };
}

function brepPkg(def: DefinitionDoc, notes: Notes): BrepPkg {
  const b = def.brep as BrepSnapshot;
  const position = new Int32Array(b.vertices.length * 3);
  b.vertices.forEach((p, i) => [p.x, p.y, p.z].forEach((v, a) => { const q = Math.round(v * 1e6); if (q * 1e-6 !== v) throw new Error(`「${def.name}」point ${i} is not on the 1 µm grid`); position[3 * i + a] = q; }));
  const nE = b.edges.length, nF = b.faces.length;
  const marks: BrepPkg["marks"] = {};
  let hidePoly: Uint8Array | null = null, material: Slots | null = null, curveCol: readonly number[] | null = null;
  for (const c of b.columns ?? []) {
    const id = c.def.id, on = c.def.on;
    if (on === "edge" && (BREP_MARKS as readonly string[]).includes(id)) { if (c.data.length !== nE) throw new Error(`「${def.name}」${id} length`); const v = anyTrue(Uint8Array.from(c.data, (x) => (x ? 1 : 0))); if (v) marks[id as (typeof BREP_MARKS)[number]] = v; }
    else if (on === "edge" && id === "curve") curveCol = c.data;
    else if (on === "face" && id === "hide_poly") hidePoly = anyTrue(Uint8Array.from(c.data, (x) => (x ? 1 : 0))) ?? null;
    else if (on === "faceSide" && id === "material_index") { if (c.data.length !== 2 * nF) throw new Error(`「${def.name}」material_index length`); material = slotsOf(def, c.data, 2); }
    else throw new Error(`「${def.name}」hard-surface column ${on}.${id} is not in the contract`);
  }
  // 曲线和边的关系只存曲线的边表；只在边上标着、不在任何曲线里的不带（第十一节第 4 条）
  const inCurve = new Set<number>(); for (const cv of b.curves ?? []) for (const e of cv.edges) inCurve.add(e);
  let curveOnly = 0, curveUnmarked = 0;
  for (let e = 0; e < nE; e++) { const flagged = !!curveCol?.[e]; if (flagged && !inCurve.has(e)) curveOnly++; if (!flagged && inCurve.has(e)) curveUnmarked++; }
  if (curveOnly) { notes.dropped.push(`「${def.name}」${curveOnly} 条边只在边上标了「曲线」、不在任何曲线里：不带（第十一节第 4 条；后果：沿这些边用「跟随」时拐角是尖的）`); notes.known.curveOnly = (notes.known.curveOnly ?? 0) + curveOnly; }
  if (curveUnmarked) { notes.special.push(`「${def.name}」${curveUnmarked} 条在曲线里的边，边上那一层没标「曲线」：新格式只存曲线的边表，读回来这些边算在曲线里`); notes.known.curveUnmarked = (notes.known.curveUnmarked ?? 0) + curveUnmarked; }
  const faceLoopEnd = new Int32Array(nF), loopEnds: number[] = [], corners: number[] = [];
  b.faces.forEach((f, i) => { for (const ring of [f.outer, ...f.holes]) { corners.push(...ring); loopEnds.push(corners.length); } faceLoopEnd[i] = loopEnds.length; });
  const cv = b.curves ?? [], nK = cv.length;
  const edgeEnd = new Int32Array(nK), cedges: number[] = [];
  const has = new Uint8Array(nK), center = new Float64Array(3 * nK), radius = new Float64Array(nK), normal = new Float64Array(3 * nK), xaxis = new Float64Array(3 * nK), segments = new Int32Array(nK);
  cv.forEach((c, i) => {
    cedges.push(...c.edges); edgeEnd[i] = cedges.length;
    if (c.params) { has[i] = 1; center.set(v3(c.params.center), 3 * i); radius[i] = c.params.radius; normal.set(v3(c.params.normal), 3 * i); xaxis.set(v3(c.params.xaxis), 3 * i); if (!Number.isInteger(c.params.segments)) throw new Error(`「${def.name}」curve ${i} segments ${c.params.segments}`); segments[i] = c.params.segments; }
  });
  return {
    kind: "brep", position, edgePoint: Int32Array.from(b.edges.flat()), marks,
    planeNormal: Float64Array.from(b.planes.flatMap((p) => v3(p.n))), planeOffset: Float64Array.from(b.planes.map((p) => p.d)),
    facePlane: Int32Array.from(b.faces.map((f) => f.plane)), faceLoopEnd, loopCornerEnd: Int32Array.from(loopEnds), cornerPoint: Int32Array.from(corners),
    material, hidePoly, curves: { kind: cv.map((c) => c.kind), closed: Uint8Array.from(cv.map((c) => (c.closed ? 1 : 0))), edgeEnd, edge: Int32Array.from(cedges), has, center, radius, normal, xaxis, segments },
    guides: guidesOf(def.guides),
  };
}

/** 桌面态：字段照搬（第六节 B）；读法带着的「不认识的键」那几格不带。 */
function deskOf(d: CatsupDocument, notes: Notes): unknown {
  const { extra, paint, ...rest } = d.desk;
  const dropped: string[] = Object.keys(extra).map((k) => `desk.${k}`);
  const out: Record<string, unknown> = { ...rest };
  if (paint) {
    const { extra: pe, brushes, ...pr } = paint;
    dropped.push(...Object.keys(pe).map((k) => `desk.paint.${k}`));
    const bs: Record<string, unknown> = {};
    for (const [id, k] of Object.entries(brushes)) { const { extra: be, ...br } = k; dropped.push(...Object.keys(be).map((x) => `desk.paint.brushes.${id}.${x}`)); bs[id] = br; }
    out.paint = { ...pr, brushes: bs };
  }
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  if (dropped.length) notes.dropped.push(`桌面态里现行读法不认识的键：${dropped.join("、")}（不带）`);
  return out;
}

export function convert(d: CatsupDocument, savedBy: string): { model: Model; notes: Notes } {
  const notes: Notes = { converted: [], dropped: [], special: [], known: {} };
  const defs = d.definitions, byGuid = new Map(defs.map((x) => [x.guid, x]));
  for (const x of defs) {
    if (x.groups.length) throw new Error(`「${x.name}」has ${x.groups.length} group(s); groups are decided in the hard-surface episode, this round does not convert files with groups`);
    for (const it of x.instances) if (it.parent !== null) throw new Error(`「${x.name}」places something inside a group`);
    if (x.extras && Object.keys(x.extras).length) notes.dropped.push(`「${x.name}」定义上带着的 extras：${Object.keys(x.extras).join("、")}（不带）`);
  }
  if (d.shelf && (d.shelf.folders.length || d.shelf.items.length)) throw new Error("the shelf is used; this round has no real file with a shelf, its two tables are not written yet");
  if (Object.keys(d.references.extra).length) throw new Error(`references carry keys ${Object.keys(d.references.extra).join(", ")}; not handled`);
  // brepKeep = 现行读法给根的硬表面留的原样 JSON：本版认得的属性层已经剔掉，curves 是根上曲线的同一份（下面照常转、verify 逐项比）——
  // 只有剩下不认识的属性层 / extras 才算「没带过来」；curves 和根上的条数对不上就点名。
  const keep = (d.carry.brepKeep ?? {}) as { attributes?: Record<string, Record<string, unknown>>; curves?: unknown[]; extras?: unknown };
  const keepLayers = Object.entries(keep.attributes ?? {}).flatMap(([dom, ls]) => Object.keys(ls ?? {}).map((n) => `${dom}.${n}`));
  const keepReal: Record<string, unknown> = {};
  if (keepLayers.length) keepReal.attributes = keepLayers.join("、");
  if (keep.extras !== undefined) keepReal.extras = keep.extras;
  if ((keep.curves ?? []).length !== (d.root.brep.curves ?? []).length) notes.special.push(`根的硬表面原样留的曲线 ${(keep.curves ?? []).length} 条，读出来的根上 ${(d.root.brep.curves ?? []).length} 条：对不上（转的是读出来的那份）`);
  const carried = Object.entries({ topLevel: d.carry.topLevel, extensions: d.carry.extensions, documentExtra: d.carry.documentExtra, definitionsExtra: d.carry.definitionsExtra, uvSetsExtra: d.carry.uvSetsExtra ?? {}, texturesExtra: d.carry.texturesExtra ?? {}, brepKeep: keepReal }).filter(([, v]) => Object.keys(v).length);
  if (carried.length) notes.dropped.push(`「原样带回」的东西：${carried.map(([k, v]) => `${k}（${Object.keys(v).join("、")}）`).join("；")}（不带，第七节）`);

  // 层
  const layerRow = new Map<number, number>();
  const layers: Layer[] = d.layers.map((l, i) => { layerRow.set(l.id, i); return { guid: l.guid, absent: false, name: l.name, visible: l.visible }; });
  const colored = d.layers.filter((l) => l.color).map((l) => `「${l.name}」`);
  if (colored.length) notes.dropped.push(`层的颜色：${colored.join("、")}（没人写也没人读，不带）`);
  // 排法
  const layouts: Layout[] = d.uvSets.map((u) => {
    if (!Number.isInteger(u.width) || !Number.isInteger(u.height)) throw new Error(`layout「${u.name}」size ${u.width}×${u.height} is not whole cells`);
    if (u.extra) notes.dropped.push(`排法「${u.name}」上现行读法不认识的键（不带）`);
    return { guid: u.guid, absent: false, name: u.name, width: u.width, height: u.height, cellsPerMeter: u.pxPerM, fit: u.fit, freed: [...(u.freed ?? [])] };
  });
  const layoutRow = (g: Guid, why: string): number => {
    let i = layouts.findIndex((l) => l.guid === g);
    if (i < 0) { i = layouts.length; layouts.push({ guid: g, absent: true, name: "", width: 0, height: 0, cellsPerMeter: 0, fit: "", freed: [] }); notes.special.push(`排法的表里写了一行占位的（${g}）：${why}指着它，它不在这个文件里（第十一节第 10 条）`); }
    return i;
  };
  // 贴图
  const textures: Texture[] = [];
  const textureRow = (g: Guid, why: string): number => {
    let i = textures.findIndex((t) => t.guid === g);
    if (i < 0) { i = textures.length; textures.push({ guid: g, absent: true, name: "", value: "", content: "", mediaType: "", size: null, layout: null, bytes: null }); notes.special.push(`贴图的表里写了一行占位的（${g}）：${why}指着它，它不在这个文件里`); }
    return i;
  };
  let composites = 0;
  for (const t of d.textures as TextureDoc[]) {
    const v = t.value as { kind?: unknown } | null;
    if (!v || typeof v !== "object" || Object.keys(v).join() !== "kind" || v.kind !== "color") throw new Error(`texture「${t.name}」value ${JSON.stringify(t.value)} is not the only kind this round knows (color)`);
    if (t.extra) notes.dropped.push(`贴图「${t.name}」行里现行读法不认识的键（不带）`);
    if (t.composite) composites++;
    let content: string, mediaType: string, bytes: Uint8Array;
    if (t.content.kind === "image") { content = "image"; mediaType = t.content.mimeType; bytes = t.content.bytes; }
    else if (t.content.kind === "layered") { if (!t.content.ora) throw new Error(`painting「${t.name}」has no bytes`); content = "layered"; mediaType = "image/openraster"; bytes = t.content.ora; }
    else throw new Error(`texture「${t.name}」content of a kind this round does not know`);
    let size: readonly [number, number] | null = null, layout: number | null = null;
    if (t.sizeM && t.layout === undefined) size = [t.sizeM[0], t.sizeM[1]];
    else if (!t.sizeM && t.layout !== undefined) {
      const g = paintLayoutUvSet(t.layout);
      if (g) layout = layoutRow(g, `画「${t.name}」`);
      else if (isOldPaintRow(t)) {
        const l = t.layout as { definition: string; uvSet: string };
        layout = layoutRow(l.uvSet, `旧存法的画「${t.name}」`);
        notes.dropped.push(`旧存法的画「${t.name}」上记着的「画在哪个定义上」（${l.definition}）：契约的排法那一格只有排法，没有地方放（现行读法也不把这一行当画，按底色显示）`);
        notes.known.oldPaintDefinition = (notes.known.oldPaintDefinition ?? 0) + 1;
      } else throw new Error(`texture「${t.name}」layout ${JSON.stringify(t.layout)} has a shape this round does not know`);
    } else throw new Error(`texture「${t.name}」must have exactly one of size and layout`);
    textures.push({ guid: t.guid, absent: false, name: t.name, value: "color", content, mediaType, size, layout, bytes });
  }
  if (composites) notes.dropped.push(`${composites} 张画的合成图缓存（派生的，第七节；代价：打开一张没在画的画时要现算一次）`);
  // 材质
  const materials: Material[] = d.materials.map((m) => {
    if (m.extra) notes.dropped.push(`材质「${m.name}」上现行读法不认识的键（不带）`);
    const ch = m.channels ?? {};
    for (const k of Object.keys(ch)) if (k !== "color") throw new Error(`material「${m.name}」channel ${k} is not in the contract`);
    const list = ch.color ?? [];
    if (list.length > 1) throw new Error(`material「${m.name}」has ${list.length} pictures in one channel; the contract keeps one`);
    if (m.color.length !== 3 || m.color.some((x) => typeof x !== "number")) throw new Error(`material「${m.name}」color`);
    return { guid: m.guid, absent: false, name: m.name, color: [m.color[0], m.color[1], m.color[2]] as V3, colorTexture: list.length ? textureRow(list[0], `材质「${m.name}」`) : null };
  });

  // 定义摆了几次；几何的表（照定义的先后）；身份怎么分（第六节）
  const placed = new Map<Guid, number>();
  for (const x of defs) for (const it of x.instances) placed.set(it.definition, (placed.get(it.definition) ?? 0) + 1);
  const timesPlaced = (x: DefinitionDoc): number => placed.get(x.guid) ?? 0;
  const geometries: Geometry[] = [], geoRow = new Map<Guid, number>();
  for (const x of defs) {
    const kind = x.kind ?? "brep";
    if (kind === "empty") continue;
    if (kind !== "mesh" && kind !== "brep") throw new Error(`「${x.name}」kind ${kind} is not in the contract`);
    const own = x !== d.root && timesPlaced(x) === 1;
    const frame = x === d.root ? (isIdentityFrame(frame12(d.axes)) ? null : frame12(d.axes)) : x.drawFrame ? frame12(x.drawFrame) : null;
    const g: Geometry = {
      guid: own ? x.guid : mintFrom(x.guid, "geometry"), absent: false, kind,
      mirror: kind === "mesh" && x.mesh!.mirror ? { mode: x.mesh!.mirror.mode, axis: AXES[x.mesh!.mirror.axis] } : null,
      smoothDefault: kind === "mesh" && x.mesh!.smoothDefault ? { mode: x.mesh!.smoothDefault.mode, angle: x.mesh!.smoothDefault.deg } : null,
      coplanarTolerance: kind === "brep" ? x.brep.coplanarTol : null, drawFrame: frame, pkg: kind === "mesh" ? meshPkg(x, notes) : brepPkg(x, notes),
    };
    if (g.mirror && !g.mirror.axis) throw new Error(`「${x.name}」mirror axis ${x.mesh!.mirror!.axis}`);
    geoRow.set(x.guid, geometries.length); geometries.push(g);
    if (kind === "brep" && !x.brep.faces.length && !x.brep.edges.length && !x.brep.vertices.length) notes.special.push(`「${x.name}」是还没画东西的硬表面：种类不变，几何的表里照样一行，包里零行${frame ? "；它的绘图轴放在这一行的 draw_frame" : ""}（第十一节第 6 条）`);
  }
  // 实体：先场景的树（从根往下、先序），再按碰到的先后排模型，最后是一次都没摆的
  const entities: Entity[] = [];
  const modelOf = new Map<number, Guid>(), modelQueue: DefinitionDoc[] = [], modelRootRow = new Map<Guid, number>();
  const wantModel = (x: DefinitionDoc): void => { if (!modelQueue.includes(x)) modelQueue.push(x); };
  const add = (e: Entity): number => { entities.push(e); return entities.length - 1; };
  const contentOf = (x: DefinitionDoc, row: number, depth: number): void => {
    if (depth > 64) throw new Error("placements nest deeper than 64 (a loop?)");
    for (const it of x.instances) placeOne(it, row, depth + 1);
  };
  const placeOne = (it: InstanceDoc, parent: number, depth: number): void => {
    const T = byGuid.get(it.definition);
    if (!T) throw new Error(`placement ${it.guid} points at a definition that is not in the file`);
    if (T === d.root) throw new Error("the root definition is placed somewhere");
    if (it.layer !== undefined && !layerRow.has(it.layer)) throw new Error(`placement ${it.guid} layer ${it.layer} is not in the layer table`);
    const base = { guid: it.guid, absent: false, parent, transform: [...it.xform] as M12, layer: it.layer === undefined ? null : layerRow.get(it.layer)!, locked: !!it.locked, hidden: !!it.hidden };
    if (timesPlaced(T) === 1) { const row = add({ ...base, geometry: geoRow.get(T.guid) ?? null, model: null, name: it.name ?? T.name }); contentOf(T, row, depth); }
    else { const row = add({ ...base, geometry: null, model: null, name: it.name ?? "" }); modelOf.set(row, T.guid); wantModel(T); }
  };
  const rootRow = add({ guid: d.root.guid, absent: false, parent: null, transform: null, geometry: geoRow.get(d.root.guid) ?? null, model: null, layer: null, name: d.root.name, locked: false, hidden: false });
  contentOf(d.root, rootRow, 0);
  const orphans = defs.filter((x) => x !== d.root && timesPlaced(x) === 0);
  for (let i = 0; i < modelQueue.length || orphans.length; i++) {
    if (i >= modelQueue.length) modelQueue.push(orphans.shift()!);
    const T = modelQueue[i];
    if (modelRootRow.has(T.guid)) continue;
    const row = add({ guid: T.guid, absent: false, parent: null, transform: null, geometry: geoRow.get(T.guid) ?? null, model: null, layer: null, name: T.name, locked: false, hidden: false });
    modelRootRow.set(T.guid, row); contentOf(T, row, 0);
    const k = orphans.indexOf(T); if (k >= 0) orphans.splice(k, 1);
  }
  for (const [row, g] of modelOf) entities[row].model = modelRootRow.get(g)!;
  for (const x of defs) if (timesPlaced(x) > 1) notes.special.push(`「${x.name}」摆了 ${timesPlaced(x)} 份：转成一个模型（根实体用定义的 GUID），加 ${timesPlaced(x)} 个摆它的实体`);
  for (const x of defs) if (x !== d.root && timesPlaced(x) === 0) notes.special.push(`「${x.name}」一次都没摆：转成一个没人摆的模型（第十一节第 7 条）`);
  const single = defs.filter((x) => x !== d.root && timesPlaced(x) === 1).length;
  notes.converted.push(`实体 ${entities.length} 个（场景的根 1；只摆一次的定义并成普通实体 ${single} 个；模型的根 ${modelRootRow.size} 个；摆模型的实体 ${modelOf.size} 个）`);
  notes.converted.push(`几何 ${geometries.length} 份（硬表面 ${geometries.filter((g) => g.kind === "brep").length}、自由建模 ${geometries.filter((g) => g.kind === "mesh").length}）；材质 ${materials.filter((m) => !m.absent).length}；层 ${layers.length}；贴图 ${textures.filter((t) => !t.absent).length}；排法 ${layouts.filter((l) => !l.absent).length}`);

  // 设置：照现行读法读出来、明着写进去（第十一节第 11 条）
  const s = d.settings as Record<string, unknown>;
  const now = settingsNow(d.settings) as unknown as Record<string, unknown>;
  const legacy = ["displayUnit", "gridStep", "gridSubdiv", "gridPreset", "scaleRef"].filter((k) => s[k] !== undefined);
  if (!s.unitSystem) notes.special.push(`文件里没写单位制：照现行读法读成「${String(now.unitSystem)}」，明着写进清单${now.unitSystem === "dnd" ? "（读成了 D&D，点名）" : ""}`);
  if (legacy.length) notes.dropped.push(`设置里写给老读者的键：${legacy.map((k) => `${k} = ${JSON.stringify(s[k])}`).join("、")}（现行读法已换算进上面那几样，不带）`);
  const unknownSettings = Object.keys(s).filter((k) => !["displayUnit", "gridStep", "gridSubdiv", "gridPreset", "scaleRef", "unitSystem", "snapIncrement", "absoluteGrid", "gridPlane", "gridHidden", "scaleRefs"].includes(k));
  if (unknownSettings.length) notes.dropped.push(`设置里现行读法不认识的键：${unknownSettings.join("、")}（不带）`);
  // 杂项
  notes.dropped.push("glb 外壳、给别的软件看的节点树和烘焙的三角形（派生的，第七节）");
  notes.dropped.push(`烘焙方式 bake = ${JSON.stringify(d.bakeMode)}（第七节）`);
  if (d.final || d.finalRev !== undefined) { notes.dropped.push(`定稿记录${d.final ? "（final）" : ""}${d.finalRev !== undefined ? `（finalRev = ${d.finalRev}）` : ""}：不带（第十一节最后一行：定稿 10-29 起不起作用）`); notes.known.final = 1; }
  if (d.readNotes) {
    const said = Object.entries(d.readNotes).filter(([, v]) => (Array.isArray(v) ? v.length : v)).map(([k, v]) => `${k} = ${JSON.stringify(v)}`);
    if (said.length) notes.special.push(`现行读法打开这一份时说的话：${said.join("；")}`);
    if ((d.readNotes as unknown as Record<string, unknown>).oldUvColumns) notes.dropped.push(`${String((d.readNotes as unknown as Record<string, unknown>).oldUvColumns)} 个网格体上旧写法（2.x）的贴图坐标：现行读法不读，这次没转（第六节最后一条：要留的由 AI 手动转时单独处理）`);
  }
  if (!d.thumbnail) notes.special.push("没有缩略图");
  else if (d.thumbnail.mimeType !== "image/jpeg") throw new Error(`thumbnail is ${d.thumbnail.mimeType}; the contract has thumbnail.jpg`);
  const model: Model = {
    contract: CONTRACT, savedBy, conventions: { ...CONVENTIONS }, settings: now, root: d.root.guid,
    entities, geometries, materials, layers, textures, layouts,
    desk: deskOf(d, notes), references: d.references.files.map((r) => { const ext = r.path.split(".").pop()!.toLowerCase(); if (MEDIA_OF_SUFFIX[ext] !== r.mimeType) throw new Error(`reference file ${r.path} is ${r.mimeType}; its suffix does not say so, and the package keeps only the suffix`); return { path: r.path, bytes: r.bytes }; }), thumbnail: d.thumbnail ? d.thumbnail.bytes : null,
  };
  return { model, notes };
}
