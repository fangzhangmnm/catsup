// tools/convert-legacy/convert.ts —— 老文件（现行读法 readCatsup 读出来的 CatsupDocument）→ 契约第四稿的工程文件。只读老文件、不改 src/。
// 读写只走 lib/file-format（ProjectFile：建定义、放部件、建贴图块、存盘）和 lib/binary-layout（几何块的排法经 encodeGeometryBlock）；
// 这里只管「老数据去哪」：去向照契约第四稿第八节（第三稿、第一稿没被它改到的照旧），稿里没写的不猜：碰到这一轮不转的东西直接抛，说清是哪一样。
// 每一份都记三类话给转换报告：转了什么、没带过来的（逐项点名）、这一份特有的事。verify.ts 另外经新库把文件读回来、对现行读法逐项核，不信这里的话。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
// 第二段丙（2026-11-17，Claude Opus 5.5，Catsup小弟）：整份改写到第三稿 + 新库。自己的读写（codec.ts / zip.ts / safetensors.ts）删了。
// 刀 5 丁（2026-11-18，Claude Opus 5.5，Catsup小弟；施工单第四十六节）：改成第四稿。
//   · 定义转成定义（GUID 照旧），部件转成部件（GUID 照旧）。根定义自成一块、带 scene 的记号；别的定义都住在根那一块（lives_in，第四十节第 5 条）。
//   · 一次都没摆的定义不加 scene，照实转；转完照库的 orphans() 点名孤儿（第四十节第 7 条）。
//   · 没有默认层（第四十一节）：老文件的默认层那一行不转；在默认层上的部件不写 in_layer。默认层藏着 = 这一份不转（转过来那些东西会显示出来）。
//   · 几何挂在定义上（几何的块的 GUID = 定义的 GUID）；共面容差、绘图轴写在定义那一行；对称、默认平滑挂在定义上。
//   · 摆放矩阵拆成位置 / 旋转 / 缩放（placement.ts）；有切变 = 这一份不转，报告里点名。材质槽里指着老的内置正面 / 背面材质的那一格转成空（第三十七节）。
// 第 3 集刀 1 包（2026-11-18，Claude Opus 5.5，Catsup小弟；施工单第十九节）：组转成包（flatBrep），带组的老文件也转；组的绘图轴不带、逐个点名。
// 第 3 集刀 1 明细（2026-11-18，Claude Opus 5.5，Catsup小弟；施工单第十八节）：材质槽、排法槽、参考线 / 点 / 圆 / 球从几何的块搬到 common 的明细
//   （entity = 那个定义）；面上照旧写代号，代号 = 以前几何块里槽表的行号，面上的数组逐字节不变。参考点的坐标落到 1 微米格（和几何的点同一种格子），
//   不在格上的逐个数、报告里点名。空的定义的参考线以前没地方放（空的定义没有几何的块），现在照样转。
import type { CatsupDocument, DefinitionDoc, MeshDoc, GuidesDoc, TextureDoc } from "../../src/format/document.ts";
import { paintLayoutUvSet, isOldPaintRow } from "../../src/format/document.ts";
import type { BrepSnapshot } from "../../src/kernel/kernel.ts";
import { settingsNow } from "../../src/format/migrate/settings.ts";
import { DEFAULT_SCALE_REFS } from "../../src/editor/scale-ref.ts";
import { ProjectFile, encodeGeometryBlock, THUMBNAIL_PATH, type BlockId } from "../../lib/file-format/index.ts";
import type { CellValue, Step } from "../../lib/undo-tables/index.ts";
import { memorySink, type Tensor } from "../../lib/binary-layout/index.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";
import type { Guid } from "./mint.ts";
import { BREP_MARKS, DESK_PATH, EXT_OF_MEDIA, MEDIA_OF_SUFFIX, MESH_MARKS, REFERENCES_DIR } from "./conventions.ts";
import { OLD_BUILTIN_MATERIALS, OLD_DEFAULT_LAYER, isRealMaterial } from "./builtins.ts";
import { decompose, type Placement } from "./placement.ts";

export interface Notes { converted: string[]; dropped: string[]; special: string[]; /** 给 verify 对数的：已经点名、读回来会和现行读法对不上的几类。 */ known: Record<string, number> }

const AXES = ["x", "y", "z"] as const;
type V3 = readonly [number, number, number];
const frame12 = (f: { origin: { x: number; y: number; z: number }; x: { x: number; y: number; z: number }; y: { x: number; y: number; z: number }; z: { x: number; y: number; z: number } }): number[] => [f.origin, f.x, f.y, f.z].flatMap((p) => [p.x, p.y, p.z]);
const IDENTITY_FRAME = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
export const isIdentityFrame = (a: readonly number[]): boolean => a.every((v, i) => v === IDENTITY_FRAME[i] && !Object.is(v, -0));
/** 自由建模的点落到 1 微米格：对称的取整（绝对值四舍五入再带回符号），镜像两半照样互为相反数（第一稿第六节）。 */
export const umSym = (x: number): number => { const q = Math.round(Math.abs(x) * 1e6); return x < 0 ? -q : q; };
const v3 = (p: { x: number; y: number; z: number }): V3 => [p.x, p.y, p.z];

// ───────────── 几何的块：数组直接算出来，排法交给 encodeGeometryBlock ─────────────

class Arrays {
  readonly t = new Map<string, Tensor>();
  readonly meta: Record<string, string> = {};
  private put(name: string, x: Tensor, unit?: string): void {
    if (this.t.has(name)) throw new Error(`array ${name} twice`);
    this.t.set(name, x);
    if (unit) this.meta[`unit.${name}`] = unit;
  }
  i32(name: string, v: ArrayLike<number>, width = 1, unit?: string): void {
    const data = Int32Array.from(v, (x) => { if (!Number.isInteger(x) || x < -2147483648 || x > 2147483647) throw new Error(`${name}: ${x} is not a 32-bit integer`); return x; });
    this.put(name, { dtype: "I32", shape: width === 1 ? [data.length] : [data.length / width, width], data }, unit);
  }
  f64(name: string, v: ArrayLike<number>, width = 1, unit?: string): void { const data = Float64Array.from(v); this.put(name, { dtype: "F64", shape: width === 1 ? [data.length] : [data.length / width, width], data }, unit); }
  bool(name: string, v: ArrayLike<number>, width = 1): void { const data = Uint8Array.from(v, (x) => (x ? 1 : 0)); this.put(name, { dtype: "BOOL", shape: width === 1 ? [data.length] : [data.length / width, width], data }); }
  text(name: string, v: readonly string[]): void {
    const enc = v.map((s) => new TextEncoder().encode(s)), ends: number[] = [];
    let at = 0; for (const e of enc) { at += e.length; ends.push(at); }
    const bytes = new Uint8Array(at); at = 0; for (const e of enc) { bytes.set(e, at); at += e.length; }
    this.put(`${name}.bytes`, { dtype: "U8", shape: [bytes.length], data: bytes }); this.i32(`${name}.end`, ends);
  }
  ref(arr: string, table: string): void { this.meta[`ref.${arr}`] = table; }
  range(arr: string, table: string): void { this.meta[`range.${arr}`] = table; }
  encode(): Uint8Array { return encodeGeometryBlock(this.t, this.meta); }
}

/**
 * 材质槽：只列用到的真材质，先后照老槽号从小到大（第一稿第六节 D）。没有面用真材质 = 一个数组都不写。
 * 「没上材质」= 那一格 .has 是假、值写 0（第三十七节）：老槽号是 −1，或者老槽指着内置正面 / 背面材质。
 * 面上写代号（施工单第十八节）：代号 = 这里的先后（0、1、2……），返回按代号排的材质 GUID，由 convert() 写进 common 的 material_slot。
 */
function slotsInto(a: Arrays, def: DefinitionDoc, values: ArrayLike<number>, width: number): Guid[] {
  for (const v of Array.from(values)) if (v < -1 || !Number.isInteger(v)) throw new Error(`「${def.name}」material value ${v} is not a slot`);
  const slotGuid = (s: number): Guid => { const g = def.materialSlots[s]; if (g === undefined) throw new Error(`「${def.name}」a face uses slot ${s}, the slot table has ${def.materialSlots.length}`); if (g === null) throw new Error(`「${def.name}」a face uses slot ${s}, which is an empty slot (null)`); return g; };
  const real = (v: number): boolean => v >= 0 && isRealMaterial(slotGuid(v));
  const used = [...new Set(Array.from(values).filter(real))].sort((x, y) => x - y);
  if (!used.length) return [];
  const at = new Map(used.map((s, i) => [s, i]));
  a.i32("face.material_slot", Array.from(values, (v) => (real(v) ? at.get(v)! : 0)), width);
  a.bool("face.material_slot.has", Array.from(values, (v) => (real(v) ? 1 : 0)), width);
  return used.map(slotGuid);
}
/** 一份几何：块的字节 + 要写进 common 的槽（按代号排的 GUID）。 */
interface GeometryOut { readonly bytes: Uint8Array; readonly materials: readonly Guid[]; readonly layouts: readonly Guid[] }
const anyTrue = (v: ArrayLike<number>): boolean => Array.from(v).some((x) => x);

function meshBlock(def: DefinitionDoc, notes: Notes): GeometryOut {
  const m = def.mesh as MeshDoc;
  if (m.columns?.length) throw new Error(`「${def.name}」has corner columns besides texture coordinates; this round does not convert them`);
  const nF = m.faceLen.length, a = new Arrays();
  a.i32("point.position", Array.from(m.positions, umSym), 3, "1e-6 m");
  // 边表整张存：先按面走、第一次碰到的先后；再补只在边表里列着的（不在任何面上的线）。
  const key = (x: number, y: number): string => (x < y ? `${x},${y}` : `${y},${x}`);
  const edgeAt = new Map<string, number>(), edges: number[] = [], onFace = new Set<string>();
  for (let f = 0; f < nF; f++) for (let i = 0; i < m.faceLen[f]; i++) {
    const p = m.loopVert[m.faceStart[f] + i], q = m.loopVert[m.faceStart[f] + ((i + 1) % m.faceLen[f])];
    if (p === q) throw new Error(`「${def.name}」face ${f} repeats point ${p} at neighbouring corners`);
    const k = key(p, q); onFace.add(k);
    if (!edgeAt.has(k)) { edgeAt.set(k, edges.length / 2); edges.push(p, q); }
  }
  const flagOf = new Map<number, number>();
  for (let j = 0; j < m.edgeFlags.length; j++) {
    const k = key(m.edgePairs[2 * j], m.edgePairs[2 * j + 1]);
    if (!edgeAt.has(k)) { edgeAt.set(k, edges.length / 2); edges.push(m.edgePairs[2 * j], m.edgePairs[2 * j + 1]); }
    flagOf.set(edgeAt.get(k)!, (flagOf.get(edgeAt.get(k)!) ?? 0) | m.edgeFlags[j]);
  }
  a.i32("edge.point", edges, 2); a.ref("edge.point", "point");
  const nE = edges.length / 2, BIT: Record<(typeof MESH_MARKS)[number], number> = { soft: 1, smooth: 2, uv_seam: 4, hide_edge: 8, sharp_edge: 32 };
  for (const name of MESH_MARKS) { const col = new Uint8Array(nE); for (const [e, fl] of flagOf) if (fl & BIT[name]) col[e] = 1; if (anyTrue(col)) a.bool(`edge.${name}`, col); }
  let wireOnFace = 0;
  for (const [e, fl] of flagOf) if (fl & 16 && onFace.has(key(edges[2 * e], edges[2 * e + 1]))) wireOnFace++;
  if (wireOnFace) { notes.dropped.push(`「${def.name}」${wireOnFace} 条挂着面的边带着「裸线」位：不带（第一稿第十一节第 5 条；新格式里「不在任何面上」是从表里算出来的）`); notes.known.wireOnFace = (notes.known.wireOnFace ?? 0) + wireOnFace; }
  let at = 0;
  const ends = new Int32Array(nF);
  for (let f = 0; f < nF; f++) { if (m.faceStart[f] !== at) throw new Error(`「${def.name}」face ${f} corners are not stored in order`); at += m.faceLen[f]; ends[f] = at; }
  if (at !== m.loopVert.length) throw new Error(`「${def.name}」corner count ${m.loopVert.length} ≠ ${at}`);
  a.i32("face.corner_end", ends); a.range("face.corner_end", "corner");
  a.i32("corner.point", m.loopVert); a.ref("corner.point", "point");
  const materials = slotsInto(a, def, m.faceMat, 1);
  const hide = Uint8Array.from(m.faceFlags, (x) => x & 1);
  if (anyTrue(hide)) a.bool("face.hide_poly", hide);
  if (m.uv) {
    for (const s of m.uv.faceSet) if (s >= m.uv.sets.length) throw new Error(`「${def.name}」face uses texture layout slot ${s}, the table has ${m.uv.sets.length}`);
    a.i32("face.layout_slot", Array.from(m.uv.faceSet, (s) => (s >= 0 ? s : 0))); a.bool("face.layout_slot.has", Array.from(m.uv.faceSet, (s) => (s >= 0 ? 1 : 0)));
    a.i32("corner.uv_at", Array.from(m.uv.data, (x) => { const q = x * 1024; if (!Number.isInteger(q)) throw new Error(`「${def.name}」texture coordinate ${x} is not on the 1/1024 cell grid`); return q; }), 2, "0.0009765625 cell");
  }
  return { bytes: a.encode(), materials, layouts: m.uv ? m.uv.sets : [] };
}

/**
 * 组 → 包（施工单第十九节，统筹 11-18 定的四处写法；edited by Claude Opus 5.5 2026-11-18）：组的几何本来就在定义的坐标里
 * （现行读法 transfer.ts 转网格体时也是直接拼），拼在根的几何后面，点、边、平面、面各自往后挪；每张面、每条边记它属于第几个包（组的先后 = 包的行号）。
 * 列照声明拼：哪一份没有这一列就填它的缺省值；同一列两份声明不一样 = 不转。组的绘图轴不带（包没有自己的绘图轴），点名；组的参考几何、套着的组 = 不转。
 */
interface Flat { snap: BrepSnapshot; faceBag: number[]; edgeBag: number[]; names: (string | undefined)[] }
export function flatBrep(def: DefinitionDoc, notes: Notes): Flat {
  const root = def.brep as BrepSnapshot, parts = [root, ...def.groups.map((g) => g.brep)];
  if (!def.groups.length) return { snap: root, faceBag: [], edgeBag: [], names: [] };
  def.groups.forEach((g, i) => {
    const who = `「${def.name}」group ${i}${g.name !== undefined ? ` 「${g.name}」` : ""}`;
    if (g.parent !== null) throw new Error(`${who} sits inside another group; bags do not nest`);
    if (g.guides.lines.length || g.guides.points.length || (g.guides.circles ?? []).length || (g.guides.spheres ?? []).length) throw new Error(`${who} has guides of its own; not decided where they go`);
    if (g.brep.coplanarTol !== root.coplanarTol) throw new Error(`${who} coplanar tolerance ${g.brep.coplanarTol} differs from the definition's ${root.coplanarTol}`);
    const ax = frame12(g.axes);
    notes.dropped.push(`「${def.name}」第 ${i + 1} 个组${g.name !== undefined ? `「${g.name}」` : "（没名字）"}的绘图轴${isIdentityFrame(ax) ? "（就是世界的轴）" : `（原点 ${ax.slice(0, 3).join(", ")}；三轴 ${ax.slice(3).join(", ")}）`}：不带（包没有自己的绘图轴，统筹 11-18 第 ③ 条）`);
  });
  const vertices: BrepSnapshot["vertices"][number][] = [], edges: [number, number][] = [], planes: BrepSnapshot["planes"][number][] = [], faces: BrepSnapshot["faces"][number][] = [], curves: NonNullable<BrepSnapshot["curves"]>[number][] = [];
  const faceBag: number[] = [], edgeBag: number[] = [];
  const cols = new Map<string, { def: NonNullable<BrepSnapshot["columns"]>[number]["def"]; data: number[] }>();
  for (const p of parts) for (const c of p.columns ?? []) {
    const k = `${c.def.on}.${c.def.id}`, was = cols.get(k);
    if (!was) cols.set(k, { def: c.def, data: [] });
    else if (JSON.stringify(was.def) !== JSON.stringify(c.def)) throw new Error(`「${def.name}」column ${k} is declared differently in the definition and in a group`);
  }
  parts.forEach((p, bag) => {
    const v0 = vertices.length, e0 = edges.length, p0 = planes.length, nF = p.faces.length, nE = p.edges.length;
    vertices.push(...p.vertices);
    for (const [x, y] of p.edges) edges.push([x + v0, y + v0]);
    planes.push(...p.planes);
    for (const f of p.faces) faces.push({ ...f, plane: f.plane + p0, outer: f.outer.map((q) => q + v0), holes: f.holes.map((h) => h.map((q) => q + v0)) });
    for (const c of p.curves ?? []) curves.push({ ...c, edges: c.edges.map((e) => e + e0) });
    for (let f = 0; f < nF; f++) faceBag.push(bag - 1);
    for (let e = 0; e < nE; e++) edgeBag.push(bag - 1);
    for (const [k, col] of cols) {
      const len = col.def.on === "edge" ? nE : col.def.on === "face" ? nF : col.def.on === "faceSide" ? 2 * nF : NaN;
      if (Number.isNaN(len)) throw new Error(`「${def.name}」column ${k} is on ${col.def.on}`);
      const mine = (p.columns ?? []).find((c) => `${c.def.on}.${c.def.id}` === k);
      if (mine && mine.data.length !== len) throw new Error(`「${def.name}」column ${k} has ${mine.data.length} values, expected ${len}`);
      for (let i = 0; i < len; i++) col.data.push(mine ? mine.data[i] : col.def.fill);
    }
  });
  notes.known.groupAxes = (notes.known.groupAxes ?? 0) + def.groups.length;
  const nGF = faceBag.filter((b) => b >= 0).length, nGE = edgeBag.filter((b) => b >= 0).length;
  notes.converted.push(`「${def.name}」${def.groups.length} 个组转成包（拼在定义的几何后面：包里 ${nGF} 张面、${nGE} 条边、${vertices.length - root.vertices.length} 个点）`);
  const snap: BrepSnapshot = { ...root, vertices, edges, planes, faces, columns: [...cols.values()], ...(curves.length || root.curves ? { curves } : {}) };
  return { snap, faceBag, edgeBag, names: def.groups.map((g) => g.name) };
}

function brepBlock(def: DefinitionDoc, notes: Notes): GeometryOut {
  const flat = flatBrep(def, notes), b = flat.snap, a = new Arrays();
  const pos: number[] = [];
  b.vertices.forEach((p, i) => [p.x, p.y, p.z].forEach((v) => { const q = Math.round(v * 1e6); if (q * 1e-6 !== v) throw new Error(`「${def.name}」point ${i} is not on the 1 µm grid`); pos.push(q); }));
  a.i32("point.position", pos, 3, "1e-6 m");
  a.i32("edge.point", b.edges.flat(), 2); a.ref("edge.point", "point");
  const nE = b.edges.length, nF = b.faces.length;
  let curveCol: readonly number[] | null = null, hide: Uint8Array | null = null, sides: readonly number[] | null = null;
  for (const c of b.columns ?? []) {
    const id = c.def.id, on = c.def.on;
    if (on === "edge" && (BREP_MARKS as readonly string[]).includes(id)) { if (c.data.length !== nE) throw new Error(`「${def.name}」${id} length`); if (anyTrue(c.data)) a.bool(`edge.${id}`, c.data); }
    else if (on === "edge" && id === "curve") curveCol = c.data;
    else if (on === "face" && id === "hide_poly") hide = Uint8Array.from(c.data, (x) => (x ? 1 : 0));
    else if (on === "faceSide" && id === "material_index") { if (c.data.length !== 2 * nF) throw new Error(`「${def.name}」material_index length`); sides = c.data; }
    else throw new Error(`「${def.name}」hard-surface column ${on}.${id} is not in the contract`);
  }
  // 曲线和边的关系只存曲线的边表；只在边上标着、不在任何曲线里的不带（第一稿第十一节第 4 条）
  const inCurve = new Set<number>(); for (const cv of b.curves ?? []) for (const e of cv.edges) inCurve.add(e);
  let curveOnly = 0, curveUnmarked = 0;
  for (let e = 0; e < nE; e++) { const flagged = !!curveCol?.[e]; if (flagged && !inCurve.has(e)) curveOnly++; if (!flagged && inCurve.has(e)) curveUnmarked++; }
  if (curveOnly) { notes.dropped.push(`「${def.name}」${curveOnly} 条边只在边上标了「曲线」、不在任何曲线里：不带（第一稿第十一节第 4 条；后果：沿这些边用「跟随」时拐角是尖的）`); notes.known.curveOnly = (notes.known.curveOnly ?? 0) + curveOnly; }
  if (curveUnmarked) { notes.special.push(`「${def.name}」${curveUnmarked} 条在曲线里的边，边上那一层没标「曲线」：新格式只存曲线的边表，读回来这些边算在曲线里`); notes.known.curveUnmarked = (notes.known.curveUnmarked ?? 0) + curveUnmarked; }
  a.f64("plane.normal", b.planes.flatMap((p) => v3(p.n)), 3); a.f64("plane.offset", b.planes.map((p) => p.d), 1, "1 m");
  a.i32("face.plane", b.faces.map((f) => f.plane)); a.ref("face.plane", "plane");
  const loopEnd: number[] = [], cornerEnd: number[] = [], corners: number[] = [];
  for (const f of b.faces) { for (const ring of [f.outer, ...f.holes]) { corners.push(...ring); cornerEnd.push(corners.length); } loopEnd.push(cornerEnd.length); }
  a.i32("face.loop_end", loopEnd); a.range("face.loop_end", "loop");
  a.i32("loop.corner_end", cornerEnd); a.range("loop.corner_end", "corner");
  a.i32("corner.point", corners); a.ref("corner.point", "point");
  const materials = sides ? slotsInto(a, def, sides, 2) : [];
  if (hide && anyTrue(hide)) a.bool("face.hide_poly", hide);
  const cv = b.curves ?? [];
  if (cv.length) {
    const edgeEnd: number[] = [], cedges: number[] = [];
    for (const c of cv) { cedges.push(...c.edges); edgeEnd.push(cedges.length); }
    a.text("curve.kind", cv.map((c) => c.kind)); a.bool("curve.closed", cv.map((c) => (c.closed ? 1 : 0)));
    a.i32("curve.edge_end", edgeEnd); a.range("curve.edge_end", "curve_edge");
    a.i32("curve_edge.edge", cedges); a.ref("curve_edge.edge", "edge");
    const has = cv.map((c) => (c.params ? 1 : 0)), z3 = [0, 0, 0] as const;
    for (const c of cv) if (c.params && !Number.isInteger(c.params.segments)) throw new Error(`「${def.name}」curve segments ${c.params.segments}`);
    a.f64("curve.center", cv.flatMap((c) => (c.params ? v3(c.params.center) : z3)), 3, "1 m"); a.bool("curve.center.has", has);
    a.f64("curve.radius", cv.map((c) => c.params?.radius ?? 0), 1, "1 m"); a.bool("curve.radius.has", has);
    a.f64("curve.normal", cv.flatMap((c) => (c.params ? v3(c.params.normal) : z3)), 3); a.bool("curve.normal.has", has);
    a.f64("curve.xaxis", cv.flatMap((c) => (c.params ? v3(c.params.xaxis) : z3)), 3); a.bool("curve.xaxis.has", has);
    a.i32("curve.segments", cv.map((c) => c.params?.segments ?? 0)); a.bool("curve.segments.has", has);
  }
  if (flat.names.length) {
    a.i32("face.group", flat.faceBag.map((g) => Math.max(g, 0))); a.bool("face.group.has", flat.faceBag.map((g) => (g >= 0 ? 1 : 0))); a.ref("face.group", "group");
    a.i32("edge.group", flat.edgeBag.map((g) => Math.max(g, 0))); a.bool("edge.group.has", flat.edgeBag.map((g) => (g >= 0 ? 1 : 0))); a.ref("edge.group", "group");
    a.text("group.name", flat.names.map((n) => n ?? "")); a.bool("group.name.has", flat.names.map((n) => (n === undefined ? 0 : 1)));
  }
  return { bytes: a.encode(), materials, layouts: [] };
}

/** 桌面态：老字段照搬（第一稿第六节 B）；读法带着的「不认识的键」那几格不带。 */
function deskOf(d: CatsupDocument, notes: Notes): Record<string, unknown> {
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
const json = (v: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(v, null, 2) + "\n");

/** 一个孤儿（第四稿第七节第 7 条）：转完照库的 orphans() 点名。 */
export interface OrphanNote { guid: Guid; kind: string; name: string }
export interface Converted {
  bytes: Uint8Array; notes: Notes;
  /** 打开时看到的那个场景（根定义）。 */
  openScene: Guid;
  /** 定义几个、部件几个、孤儿是哪些（给汇总）。 */
  counts: { definitions: number; parts: number }; orphans: OrphanNote[];
}

export async function convert(d: CatsupDocument, savedBy: string): Promise<Converted> {
  const notes: Notes = { converted: [], dropped: [], special: [], known: {} };
  const defs = d.definitions, byGuid = new Map(defs.map((x) => [x.guid, x]));
  for (const x of defs) {
    if (x.groups.length && (x.kind ?? "brep") !== "brep") throw new Error(`「${x.name}」is ${x.kind} and has ${x.groups.length} group(s); only hard surface has bags`);
    for (const it of x.instances) if (it.parent !== null) throw new Error(`「${x.name}」places something inside a group`);
    if (x.extras && Object.keys(x.extras).length) notes.dropped.push(`「${x.name}」定义上带着的 extras：${Object.keys(x.extras).join("、")}（不带）`);
  }
  if (d.shelf && (d.shelf.folders.length || d.shelf.items.length)) throw new Error("the shelf is used; this round has no real file with a shelf, its two tables are not filled yet");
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
  if (carried.length) notes.dropped.push(`「原样带回」的东西：${carried.map(([k, v]) => `${k}（${Object.keys(v).join("、")}）`).join("；")}（不带，第一稿第七节）`);

  const placed = new Map<Guid, number>();
  for (const x of defs) for (const it of x.instances) placed.set(it.definition, (placed.get(it.definition) ?? 0) + 1);
  const times = (x: DefinitionDoc): number => placed.get(x.guid) ?? 0;
  const kindOf = (x: DefinitionDoc): "mesh" | "brep" | "empty" => { const k = x.kind ?? "brep"; if (k !== "mesh" && k !== "brep" && k !== "empty") throw new Error(`「${x.name}」kind ${k} is not in the contract`); return k; };
  for (const x of defs) for (const it of x.instances) {
    const T = byGuid.get(it.definition);
    if (!T) throw new Error(`placement ${it.guid} points at a definition that is not in the file`);
    if (T === d.root) throw new Error("the root definition is placed somewhere");
  }

  // 新库铸的 GUID 一律由这里给（定义 = 老定义的 GUID、部件 = 老摆放的 GUID、贴图 = 老贴图的 GUID）：同一份老文件转两次，字节一样
  const queue: Guid[] = [];
  const f = ProjectFile.create({ codec: nodeZipCodec, savedBy, devChecks: true, mintGuid: () => { const g = queue.shift(); if (g === undefined) throw new Error("the library minted a GUID the converter did not plan"); return g; } });
  const s: Step = f.doc.begin({ name: "convert a legacy file" });
  const common = (t: string) => f.table("common", t);
  const ref = (block: BlockId, g: Guid): number => f.refRow(s, block, g);
  const addRow = (block: BlockId, comp: string, values: Readonly<Record<string, CellValue>>): number => f.table(block, comp).addRow(s, values);
  const entity = (block: BlockId, g: Guid): number => addRow(block, "entity", { guid: g, absent: 0 });
  const named = (block: BlockId, e: number, name: string | undefined): void => { if (name) addRow(block, "name", { entity: e, text: name }); };

  // 层（照老的先后）。默认层那一行不转（第四十一节）：老文件里它的 GUID 是写死的那个、id 是 0。
  const isDefaultLayer = (l: { id: number; guid: Guid }): boolean => l.guid === OLD_DEFAULT_LAYER || l.id === 0;
  const defaultLayers = d.layers.filter(isDefaultLayer);
  if (defaultLayers.length > 1) throw new Error(`the layer table has ${defaultLayers.length} default layers`);
  const dl = defaultLayers[0];
  if (dl && !dl.visible) throw new Error(`the default layer「${dl.name}」is hidden; with no default layer the things on it would show, this file is not converted`);
  if (dl && dl.name !== "默认") notes.dropped.push(`默认层的名字「${dl.name}」（默认层那一行不转，第四十一节）`);
  if (dl?.color) notes.dropped.push(`默认层的颜色（默认层那一行不转）`);
  const layerGuidOfId = new Map<number, Guid | null>();
  for (const l of d.layers) {
    if (isDefaultLayer(l)) { layerGuidOfId.set(l.id, null); continue; }
    if (OLD_BUILTIN_MATERIALS.has(l.guid)) throw new Error(`layer「${l.name}」uses a builtin material's GUID`);
    layerGuidOfId.set(l.id, l.guid);
    const e = entity("common", l.guid); addRow("common", "layer", { entity: e, visible: l.visible ? 1 : 0 }); named("common", e, l.name);
  }
  const colored = d.layers.filter((l) => l.color && !isDefaultLayer(l)).map((l) => `「${l.name}」`);
  if (colored.length) notes.dropped.push(`层的颜色：${colored.join("、")}（没人写也没人读，不带）`);
  // 排法
  for (const u of d.uvSets) {
    if (!Number.isInteger(u.width) || !Number.isInteger(u.height)) throw new Error(`layout「${u.name}」size ${u.width}×${u.height} is not whole cells`);
    if (u.extra) notes.dropped.push(`排法「${u.name}」上现行读法不认识的键（不带）`);
    const e = entity("common", u.guid);
    addRow("common", "uv_layout", { entity: e, width: u.width, height: u.height, cells_per_meter: u.pxPerM, fit: u.fit, freed: [...(u.freed ?? [])] }); named("common", e, u.name);
  }
  const haveLayout = new Set(d.uvSets.map((u) => u.guid));
  const layoutRef = (g: Guid, why: string): number => { if (!haveLayout.has(g)) { haveLayout.add(g); notes.special.push(`common 里写了一行占位的排法（${g}，断的引用）：${why}指着它，它不在这个文件里（第一稿第十一节第 10 条）`); notes.known.absentLayout = (notes.known.absentLayout ?? 0) + 1; } return ref("common", g); };
  // 贴图
  let composites = 0;
  const texRow = common("texture");
  for (const t of d.textures as TextureDoc[]) {
    const v = t.value as { kind?: unknown } | null;
    if (!v || typeof v !== "object" || Object.keys(v).join() !== "kind" || v.kind !== "color") throw new Error(`texture「${t.name}」value ${JSON.stringify(t.value)} is not the only kind this round knows (color)`);
    if (t.extra) notes.dropped.push(`贴图「${t.name}」行里现行读法不认识的键（不带）`);
    if (t.composite) composites++;
    let content: string, media: string, bytes: Uint8Array;
    if (t.content.kind === "image") { content = "image"; media = t.content.mimeType; bytes = t.content.bytes; }
    else if (t.content.kind === "layered") { if (!t.content.ora) throw new Error(`painting「${t.name}」has no bytes`); content = "layered"; media = "image/openraster"; bytes = t.content.ora; }
    else throw new Error(`texture「${t.name}」content of a kind this round does not know`);
    const ext = EXT_OF_MEDIA[media];
    if (!ext) throw new Error(`texture「${t.name}」media type ${media} has no file suffix here`);
    queue.push(t.guid);
    const g = f.addTexture(s, { value: "color", content, media_type: media, ext, bytes, name: t.name || undefined });
    const row = rowOfGuid(f, "common", g, "texture");
    if (t.sizeM && t.layout === undefined) texRow.set(s, "size", row, [t.sizeM[0], t.sizeM[1]]);
    else if (!t.sizeM && t.layout !== undefined) {
      const lg = paintLayoutUvSet(t.layout);
      if (lg) texRow.set(s, "uv_layout", row, layoutRef(lg, `画「${t.name}」`));
      else if (isOldPaintRow(t)) {
        const l = t.layout as { definition: string; uvSet: string };
        texRow.set(s, "uv_layout", row, layoutRef(l.uvSet, `旧存法的画「${t.name}」`));
        notes.dropped.push(`旧存法的画「${t.name}」上记着的「画在哪个定义上」（${l.definition}）：贴图的排法那一格只有排法，没有地方放（现行读法也不把这一行当画，按底色显示）`);
        notes.known.oldPaintDefinition = (notes.known.oldPaintDefinition ?? 0) + 1;
      } else throw new Error(`texture「${t.name}」layout ${JSON.stringify(t.layout)} has a shape this round does not know`);
    } else throw new Error(`texture「${t.name}」must have exactly one of size and layout`);
  }
  if (composites) notes.dropped.push(`${composites} 张画的合成图缓存（派生的，第一稿第七节；代价：打开一张没在画的画时要现算一次）`);
  const haveTexture = new Set(d.textures.map((t) => t.guid));
  // 材质
  for (const m of d.materials) {
    if (m.extra) notes.dropped.push(`材质「${m.name}」上现行读法不认识的键（不带）`);
    const ch = m.channels ?? {};
    for (const k of Object.keys(ch)) if (k !== "color") throw new Error(`material「${m.name}」channel ${k} is not in the contract`);
    const list = ch.color ?? [];
    if (list.length > 1) throw new Error(`material「${m.name}」has ${list.length} pictures in one channel; the contract keeps one`);
    if (m.color.length !== 3 || m.color.some((x) => typeof x !== "number")) throw new Error(`material「${m.name}」color`);
    if (OLD_BUILTIN_MATERIALS.has(m.guid)) throw new Error(`material「${m.name}」is a builtin material in the material table`);
    let tex: number | null = null;
    if (list.length) {
      if (!haveTexture.has(list[0])) { haveTexture.add(list[0]); notes.special.push(`common 里写了一行占位的贴图（${list[0]}，断的引用）：材质「${m.name}」指着它，它不在这个文件里`); notes.known.absentTexture = (notes.known.absentTexture ?? 0) + 1; }
      tex = ref("common", list[0]);
    }
    const e = entity("common", m.guid);
    addRow("common", "material", { entity: e, color: [m.color[0], m.color[1], m.color[2]], color_texture: tex }); named("common", e, m.name);
  }

  // 材质槽指着的材质不在这个文件里：common 写一行占位（断的引用），和贴图、排法一样
  const haveMaterial = new Set(d.materials.map((m) => m.guid));
  const materialRef = (g: Guid, why: string): number => {
    if (!haveMaterial.has(g)) { haveMaterial.add(g); notes.special.push(`common 里写了一行占位的材质（${g}，断的引用）：${why}指着它，它不在这个文件里`); notes.known.absentMaterial = (notes.known.absentMaterial ?? 0) + 1; }
    return ref("common", g);
  };
  // 参考线、点、圆、球（施工单第十八节第 2 条）：点的坐标落到 1 微米格（和几何的点同一种格子），方向不归一，半径照写（米）
  const offGrid = (p: { x: number; y: number; z: number }): number => [p.x, p.y, p.z].filter((v) => Math.abs(umSym(v) * 1e-6 - v) > 1e-12).length;
  const cells = (p: { x: number; y: number; z: number }): number[] => [umSym(p.x), umSym(p.y), umSym(p.z)];
  const guideRows = (g: GuidesDoc, e: number, who: string): void => {
    let moved = 0;
    for (const l of g.lines) { moved += offGrid(l.p); addRow("common", "guide_line", { entity: e, point: cells(l.p), direction: [l.dir.x, l.dir.y, l.dir.z] }); }
    for (const q of g.points) { moved += offGrid(q.p); addRow("common", "guide_point", { entity: e, point: cells(q.p) }); }
    for (const c of g.circles ?? []) { moved += offGrid(c.c); addRow("common", "guide_circle", { entity: e, center: cells(c.c), normal: [c.n.x, c.n.y, c.n.z], radius: c.r }); }
    for (const c of g.spheres ?? []) { moved += offGrid(c.c); addRow("common", "guide_sphere", { entity: e, center: cells(c.c), radius: c.r }); }
    if (moved) { notes.special.push(`「${who}」参考线 / 点 / 圆 / 球上 ${moved} 个坐标不在 1 微米格上：取到最近的格（和几何的点一样，第十八节第 2 条）`); notes.known.guideOffGrid = (notes.known.guideOffGrid ?? 0) + moved; }
  };

  // 定义（第四稿第八节）：先根（自成一块、带 scene），再照老的先后，别的都住在根那一块（第四十节第 5 条）
  const defTable = common("definition");
  let nMesh = 0, nBrep = 0, nEmpty = 0;
  for (const x of [d.root, ...defs.filter((y) => y !== d.root)]) {
    const kind = kindOf(x);
    const geo = kind === "mesh" ? meshBlock(x, notes) : kind === "brep" ? brepBlock(x, notes) : undefined;
    queue.push(x.guid);
    const isRoot = x === d.root;
    f.addDefinition(s, { kind, geometry: geo?.bytes, name: x.name || undefined, scene: isRoot, livesIn: isRoot ? undefined : d.root.guid });
    const row = rowOfGuid(f, "common", x.guid, "definition"), e = defTable.col("entity")[row];
    // 槽和参考线：common 里的明细，entity = 这个定义（施工单第十八节）
    (geo?.materials ?? []).forEach((g, code) => addRow("common", "material_slot", { entity: e, code, material: materialRef(g, `「${x.name || "根"}」的材质槽`) }));
    (geo?.layouts ?? []).forEach((g, code) => addRow("common", "layout_slot", { entity: e, code, uv_layout: layoutRef(g, `「${x.name || "根"}」的排法槽`) }));
    guideRows(x.guides, e, x.name || "根");
    if (kind === "brep") defTable.set(s, "coplanar_tolerance", row, x.brep.coplanarTol);
    const frame = isRoot ? (isIdentityFrame(frame12(d.axes)) ? null : frame12(d.axes)) : x.drawFrame ? frame12(x.drawFrame) : null;
    if (frame) defTable.set(s, "draw_frame", row, frame);
    if (kind === "mesh") {
      nMesh++;
      const mi = x.mesh!.mirror, sd = x.mesh!.smoothDefault;
      if (mi) { const axis = AXES[mi.axis]; if (!axis) throw new Error(`「${x.name}」mirror axis ${mi.axis}`); addRow("common", "mirror", { entity: e, mode: mi.mode, axis }); }
      if (sd) addRow("common", "smooth_default", { entity: e, mode: sd.mode, angle: sd.deg });
    } else if (kind === "brep") nBrep++;
    else nEmpty++;
    if (kind === "brep" && !x.brep.faces.length && !x.brep.edges.length && !x.brep.vertices.length) notes.special.push(`「${x.name || "根"}」是还没画东西的硬表面：种类不变，几何的块零行${frame ? "；它的绘图轴写在定义那一行的 draw_frame" : ""}（第一稿第十一节第 6 条）`);
  }

  // 部件：照定义的先后、每个定义里照老的先后（行的先后不带意思，第四稿第三节；只是照写）
  let nParts = 0, nSiblingGroups = 0, onDefault = 0;
  for (const x of [d.root, ...defs.filter((y) => y !== d.root)]) {
    if (x.instances.length > 1) nSiblingGroups++;
    for (const it of x.instances) {
      const T = byGuid.get(it.definition)!;
      if (it.layer !== undefined && !layerGuidOfId.has(it.layer)) throw new Error(`placement ${it.guid} layer ${it.layer} is not in the layer table`);
      const here = `「${it.name ?? T.name}」（${it.guid}）`;
      let p: Placement;
      try { p = decompose(it.xform); } catch (err) { throw new Error(`placement ${here}: ${(err as Error).message}; this file is not converted`); }
      queue.push(it.guid);
      const { block, row: e } = f.addPart(s, x.guid, it.definition);
      nParts++;
      named(block, e, it.name);
      if (p.position) addRow(block, "position", { entity: e, xyz: p.position });
      if (p.rotation) addRow(block, "rotation", { entity: e, axis: p.rotation.axis, angle: p.rotation.angle });
      if (p.scale) addRow(block, "scale", { entity: e, xyz: p.scale });
      const lg = it.layer === undefined ? null : layerGuidOfId.get(it.layer)!;
      if (lg) addRow(block, "in_layer", { entity: e, layer: ref(block, lg) });
      else if (it.layer !== undefined) onDefault++;
      if (it.locked) addRow(block, "locked", { entity: e });
      if (it.hidden) addRow(block, "hidden", { entity: e });
    }
  }
  if (queue.length) throw new Error(`planned GUIDs the library never asked for: ${queue.join(", ")}`);
  notes.converted.push(`定义 ${defs.length} 个（根 1 个带 scene 的记号、自成一块；别的都住在根那一块）：硬表面 ${nBrep}、自由建模 ${nMesh}、空的 ${nEmpty}；部件 ${nParts} 个`);
  notes.converted.push(`材质 ${d.materials.length}；层 ${d.layers.length - defaultLayers.length}（默认层那一行不转）；贴图 ${d.textures.length}；排法 ${d.uvSets.length}`);
  if (onDefault) { notes.special.push(`${onDefault} 个部件老文件里写着在默认层上：转成没写在哪一层（第四十一节）`); notes.known.onDefaultLayer = onDefault; }
  for (const x of defs) if (x !== d.root && times(x) === 0) notes.special.push(`「${x.name}」一次都没摆：照实转成定义，不加 scene 的记号（第四十节第 7 条）`);
  if (nSiblingGroups) notes.special.push(`${nSiblingGroups} 个定义里有不止一个部件：老文件里孩子有先后（存盘的顺序，换父亲 / 同级排序会改它）；第四稿没有放先后的列（行的先后不带意思），新文件里只是照老的先后写行`);

  // 设置、尺度参考、开着哪个场景 → 工作台（第三稿第三节 1.68）；照现行读法读出来、明着写进去（第一稿第十一节第 11 条）
  const sraw = d.settings as Record<string, unknown>;
  const { scaleRefs, ...settings } = settingsNow(d.settings);
  const legacy = ["displayUnit", "gridStep", "gridSubdiv", "gridPreset", "scaleRef"].filter((k) => sraw[k] !== undefined);
  if (!sraw.unitSystem) notes.special.push(`文件里没写单位制：照现行读法读成「${String(settings.unitSystem)}」，明着写进工作台${settings.unitSystem === "dnd" ? "（读成了 D&D，点名）" : ""}`);
  if (!scaleRefs) notes.special.push(`文件里没写尺度参考：照现行读法用默认的（${DEFAULT_SCALE_REFS.join("、")}），明着写进工作台`);
  if (legacy.length) notes.dropped.push(`设置里写给老读者的键：${legacy.map((k) => `${k} = ${JSON.stringify(sraw[k])}`).join("、")}（现行读法已换算进上面那几样，不带）`);
  const unknownSettings = Object.keys(sraw).filter((k) => !["displayUnit", "gridStep", "gridSubdiv", "gridPreset", "scaleRef", "unitSystem", "snapIncrement", "absoluteGrid", "gridPlane", "gridHidden", "scaleRefs"].includes(k));
  if (unknownSettings.length) notes.dropped.push(`设置里现行读法不认识的键：${unknownSettings.join("、")}（不带）`);
  const workbench = new Map<string, Uint8Array | null>();
  workbench.set(DESK_PATH, json({ open_scene: d.root.guid, settings, scale_references: [...(scaleRefs ?? DEFAULT_SCALE_REFS)], desk: deskOf(d, notes) }));
  for (const r of d.references.files) {
    const ext = r.path.split(".").pop()!.toLowerCase();
    if (MEDIA_OF_SUFFIX[ext] !== r.mimeType) throw new Error(`reference file ${r.path} is ${r.mimeType}; its suffix does not say so, and the file keeps only the suffix`);
    const p = `${REFERENCES_DIR}${r.path}`;
    if (workbench.has(p)) throw new Error(`reference file ${r.path} twice`);
    workbench.set(p, r.bytes);
  }
  if (!d.thumbnail) notes.special.push("没有缩略图");
  else if (d.thumbnail.mimeType !== "image/jpeg") throw new Error(`thumbnail is ${d.thumbnail.mimeType}; the file has ${THUMBNAIL_PATH}`);
  else workbench.set(THUMBNAIL_PATH, d.thumbnail.bytes);
  // 杂项
  notes.dropped.push("glb 外壳、给别的软件看的节点树和烘焙的三角形（派生的，第一稿第七节）");
  notes.dropped.push(`烘焙方式 bake = ${JSON.stringify(d.bakeMode)}（第一稿第七节）`);
  if (d.final || d.finalRev !== undefined) { notes.dropped.push(`定稿记录${d.final ? "（final）" : ""}${d.finalRev !== undefined ? `（finalRev = ${d.finalRev}）` : ""}：不带（第一稿第十一节最后一行：定稿 10-29 起不起作用）`); notes.known.final = 1; }
  if (d.readNotes) {
    const said = Object.entries(d.readNotes).filter(([, v]) => (Array.isArray(v) ? v.length : v)).map(([k, v]) => `${k} = ${JSON.stringify(v)}`);
    if (said.length) notes.special.push(`现行读法打开这一份时说的话：${said.join("；")}`);
    if ((d.readNotes as unknown as Record<string, unknown>).oldUvColumns) notes.dropped.push(`${String((d.readNotes as unknown as Record<string, unknown>).oldUvColumns)} 个网格体上旧写法（2.x）的贴图坐标：现行读法不读，这次没转（第一稿第六节最后一条：要留的由 AI 手动转时单独处理）`);
  }

  s.commit();
  const problems = f.check();
  if (problems.length) throw new Error(`the converted file breaks the contract: ${problems.slice(0, 5).map((p) => `${p.code} ${p.block} ${p.detail}`).join("; ")}${problems.length > 5 ? ` (+${problems.length - 5})` : ""}`);
  // 孤儿（第四十节第 7 条）：从带 scene 的定义和素材架出发走不到的资源，照库的算法；名字从 common 的 name 表取
  const oa = f.orphans();
  if (!oa.complete) throw new Error("the library could not tell the orphans of a file it just built");
  const nameOf = (g: Guid): string => { const ent = common("entity"), nt = common("name"); let e = -1; for (let r = 0; r < ent.end; r++) if (ent.alive(r) && ent.guid(r) === g) { e = r; break; } for (let r = 0; r < nt.end; r++) if (nt.alive(r) && nt.col("entity")[r] === e) return nt.text("text", r); return ""; };
  const orphans: OrphanNote[] = oa.orphans.map((o) => ({ guid: o.guid, kind: o.kind, name: nameOf(o.guid) }));
  if (orphans.length) notes.special.push(`孤儿 ${orphans.length} 个（从场景走不到，由人清；第四十节第 7 条）：${orphans.map((o) => `${o.kind}「${o.name || "没名字"}」（${o.guid}）`).join("、")}`);
  const sink = memorySink();
  const r = await f.save({ sink, workbench });
  if (r.issues.length) throw new Error(`saving the converted file reported: ${r.issues.slice(0, 5).map((p) => `${p.code} ${p.block} ${p.detail}`).join("; ")}`);
  return { bytes: sink.bytes(), notes, openScene: d.root.guid, counts: { definitions: defs.length, parts: nParts }, orphans };
}

/** common 里一个 GUID 的行（要住在这里、带着那种组件），返回那种组件的行。 */
function rowOfGuid(f: ProjectFile, block: BlockId, g: Guid, comp: string): number {
  const ent = f.table(block, "entity"), t = f.table(block, comp);
  let e = -1;
  for (let r = 0; r < ent.end; r++) if (ent.alive(r) && ent.guid(r) === g) { e = r; break; }
  if (e < 0) throw new Error(`${g} is not in ${block}`);
  const ec = t.col("entity");
  for (let r = 0; r < t.end; r++) if (t.alive(r) && ec[r] === e) return r;
  throw new Error(`${g} in ${block} has no ${comp}`);
}
