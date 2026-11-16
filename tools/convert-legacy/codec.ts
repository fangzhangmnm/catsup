// tools/convert-legacy/codec.ts —— 契约稿第一稿（ai-docs/20261116-file-contract-draft1.md）的新包：内存里的样子（Model）↔ 一包字节。只给转换工具和它的读回用，不是 app 的读写。
// 写：Model → 每张表、每个几何包一个 .safetensors，清单 / 桌面态是 JSON，画和图片原样 → zip。读：反过来，每一列都解出来、核形状和指向，再拼回 Model。
// 「读回来再写一次逐字节一样」靠的是：写的每一步只看 Model 里的值，先后、格式都是固定的（zip.ts、safetensors.ts 头注释）。
// 稿里没写细、这里自己定的写法都列在 tools/convert-legacy/README.md「我自己定的」。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
import { type Tensor, type TensorData, readSafetensors, writeSafetensors } from "./safetensors.ts";
import { readZip, writeZip, type ZipEntry } from "./zip.ts";

export type Guid = string;
export type V3 = readonly [number, number, number];
export type M12 = readonly number[];   // 12 个数：3×4 位置矩阵（按行）或坐标架（原点、x、y、z）

export interface Entity { guid: Guid; absent: boolean; parent: number | null; transform: M12 | null; geometry: number | null; model: number | null; layer: number | null; name: string; locked: boolean; hidden: boolean }
export interface Guides { lines: { p: V3; dir: V3 }[]; points: { p: V3 }[]; circles: { c: V3; n: V3; r: number }[]; spheres: { c: V3; r: number }[] }
export const MESH_MARKS = ["soft", "smooth", "uv_seam", "hide_edge", "sharp_edge"] as const;
export const BREP_MARKS = ["soft", "smooth", "fold", "hide_edge"] as const;
export interface Slots { index: Int32Array; has: Uint8Array; slots: Guid[] }
export interface MeshPkg {
  kind: "mesh";
  position: Int32Array;            // 点 × 3，微米
  edgePoint: Int32Array;           // 边 × 2
  marks: Partial<Record<(typeof MESH_MARKS)[number], Uint8Array>>;   // 整列都是假的不写
  faceCornerEnd: Int32Array; cornerPoint: Int32Array;
  material: Slots | null;          // 面 × 1；整列都没有材质 = null
  hidePoly: Uint8Array | null;
  uv: { set: Int32Array; has: Uint8Array; slots: Guid[]; at: Int32Array } | null;   // at = 角 × 2，1/1024 格
  guides: Guides;
}
export interface Curves { kind: string[]; closed: Uint8Array; edgeEnd: Int32Array; edge: Int32Array; has: Uint8Array; center: Float64Array; radius: Float64Array; normal: Float64Array; xaxis: Float64Array; segments: Int32Array }
export interface BrepPkg {
  kind: "brep";
  position: Int32Array; edgePoint: Int32Array;
  marks: Partial<Record<(typeof BREP_MARKS)[number], Uint8Array>>;
  planeNormal: Float64Array; planeOffset: Float64Array;
  facePlane: Int32Array; faceLoopEnd: Int32Array; loopCornerEnd: Int32Array; cornerPoint: Int32Array;
  material: Slots | null;          // 面 × 2（第 0 个 = 平面法向那一侧）
  hidePoly: Uint8Array | null;
  curves: Curves;
  guides: Guides;
}
export interface Geometry { guid: Guid; absent: boolean; kind: "mesh" | "brep"; mirror: { mode: string; axis: string } | null; smoothDefault: { mode: string; angle: number } | null; coplanarTolerance: number | null; drawFrame: M12 | null; pkg: MeshPkg | BrepPkg | null }
export interface Material { guid: Guid; absent: boolean; name: string; color: V3; colorTexture: number | null }
export interface Layer { guid: Guid; absent: boolean; name: string; visible: boolean }
export interface Texture { guid: Guid; absent: boolean; name: string; value: string; content: string; mediaType: string; size: readonly [number, number] | null; layout: number | null; bytes: Uint8Array | null }
export interface Layout { guid: Guid; absent: boolean; name: string; width: number; height: number; cellsPerMeter: number; fit: string; freed: number[] }
export interface Model {
  contract: number; savedBy: string; conventions: Record<string, string>; settings: Record<string, unknown>; root: Guid;
  entities: Entity[]; geometries: Geometry[]; materials: Material[]; layers: Layer[]; textures: Texture[]; layouts: Layout[];
  desk: unknown; references: { path: string; bytes: Uint8Array }[]; thumbnail: Uint8Array | null;
}

export const CONTRACT = 1;
/** 第二节「约定」，写在清单里，只写一份。 */
export const CONVENTIONS: Record<string, string> = {
  coordinates: "right-handed, +Z up, X red, Y green = north",
  length: "metre; a column's step is unit.<column> in its file's metadata",
  transform: "3x4, row-major, 12 numbers, maps child coordinates into parent coordinates",
  draw_frame: "origin, x axis, y axis, z axis; 3 numbers each",
  angle: "degree",
  color: "sRGB 0..1, straight (not premultiplied) alpha",
  mesh_face_front: "the side from which the corners run counter-clockwise",
  brep_face_sides: "side 0 = the side the plane normal points to, side 1 = the other side",
  brep_plane: "normal . point = offset; first non-zero component of the normal is positive",
  brep_loops: "first loop is the outer one; seen from the normal side outer is counter-clockwise, holes clockwise",
  texture_coordinates: "origin at top-left, v grows downwards, unit = cell",
  indices: "start at 0; a row's number is its index",
  absent_value: "a sibling <name>.has column of booleans; the value of a row without it is 0",
  absent_row: "column absent = true: only the GUID is meaningful; references to it are broken",
};

// ---------------- GUID ----------------
export function guidBytes(g: Guid): Uint8Array {
  const h = g.replace(/-/g, "");
  if (!/^[0-9a-f]{32}$/.test(h)) throw new Error(`not a GUID: ${g}`);
  const b = new Uint8Array(16);
  for (let i = 0; i < 16; i++) b[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return b;
}
export function guidText(b: Uint8Array): Guid {
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// ---------------- 列的写法（第三节） ----------------
class Cols {
  readonly t = new Map<string, Tensor>();
  readonly meta: Record<string, string> = {};
  put(name: string, dtype: Tensor["dtype"], shape: number[], data: TensorData, unit?: string): void {
    if (this.t.has(name)) throw new Error(`column ${name} twice`);
    this.t.set(name, { dtype, shape, data });
    if (unit) this.meta[`unit.${name}`] = unit;
  }
  guid(name: string, gs: readonly Guid[]): void { const d = new Uint8Array(gs.length * 16); gs.forEach((g, i) => d.set(guidBytes(g), i * 16)); this.put(name, "U8", [gs.length, 16], d); }
  bool(name: string, v: ArrayLike<number | boolean>): void { this.put(name, "BOOL", [v.length], Uint8Array.from(Array.from(v, (x) => (x ? 1 : 0)))); }
  i32(name: string, v: ArrayLike<number>, width = 1, unit?: string): void { this.put(name, "I32", width === 1 ? [v.length] : [v.length / width, width], Int32Array.from(v, (x) => { if (!Number.isInteger(x) || x < -2147483648 || x > 2147483647) throw new Error(`${name}: ${x} is not a 32-bit integer`); return x; }), unit); }
  f64(name: string, v: ArrayLike<number>, width = 1, unit?: string): void { this.put(name, "F64", width === 1 ? [v.length] : [v.length / width, width], Float64Array.from(v), unit); }
  text(name: string, v: readonly string[]): void {
    const enc = v.map((s) => new TextEncoder().encode(s)), ends: number[] = [];
    let at = 0; for (const e of enc) { at += e.length; ends.push(at); }
    const bytes = new Uint8Array(at); at = 0; for (const e of enc) { bytes.set(e, at); at += e.length; }
    this.put(`${name}.bytes`, "U8", [bytes.length], bytes); this.i32(`${name}.end`, ends);
  }
  /** 长短不一的一串数：<名字>.data + <名字>.end。 */
  ragged(name: string, rows: readonly (readonly number[])[], unit?: string): void {
    const ends: number[] = [], flat: number[] = [];
    for (const r of rows) { flat.push(...r); ends.push(flat.length); }
    this.f64(`${name}.data`, flat, 1, unit); this.i32(`${name}.end`, ends);
  }
  /** 可以没有的一格：值 + .has；没有的那一行值写 0。 */
  optI32(name: string, v: readonly (number | null)[]): void { this.i32(name, v.map((x) => x ?? 0)); this.bool(`${name}.has`, v.map((x) => x !== null)); }
  optF64(name: string, v: readonly (readonly number[] | number | null)[], width: number, unit?: string): void {
    this.f64(name, v.flatMap((x) => (x === null ? new Array(width).fill(0) : typeof x === "number" ? [x] : (x as number[]))), width, unit);
    this.bool(`${name}.has`, v.map((x) => x !== null));
  }
  bytes(): Uint8Array { return writeSafetensors(this.t, this.meta); }
}

class Reader {
  readonly what: string; readonly f: ReturnType<typeof readSafetensors>;
  constructor(what: string, f: ReturnType<typeof readSafetensors>) { this.what = what; this.f = f; }
  has(name: string): boolean { return this.f.tensors.has(name); }
  get(name: string, dtype: Tensor["dtype"], rows: number | null, width = 1): TensorData {
    const t = this.f.tensors.get(name);
    if (!t) throw new Error(`${this.what}: column ${name} missing`);
    if (t.dtype !== dtype) throw new Error(`${this.what}: ${name} is ${t.dtype}, expected ${dtype}`);
    const shapeOk = width === 1 ? t.shape.length === 1 : t.shape.length === 2 && t.shape[1] === width;
    if (!shapeOk) throw new Error(`${this.what}: ${name} shape ${JSON.stringify(t.shape)}, expected width ${width}`);
    if (rows !== null && t.shape[0] !== rows) throw new Error(`${this.what}: ${name} has ${t.shape[0]} rows, expected ${rows}`);
    return t.data;
  }
  rows(name: string): number { const t = this.f.tensors.get(name); if (!t) throw new Error(`${this.what}: column ${name} missing`); return t.shape[0]; }
  guid(name: string, rows: number | null): Guid[] { const d = this.get(name, "U8", rows, 16) as Uint8Array; return Array.from({ length: d.length / 16 }, (_, i) => guidText(d.subarray(i * 16, i * 16 + 16))); }
  bool(name: string, rows: number | null): Uint8Array { return this.get(name, "BOOL", rows) as Uint8Array; }
  i32(name: string, rows: number | null, width = 1): Int32Array { return this.get(name, "I32", rows, width) as Int32Array; }
  f64(name: string, rows: number | null, width = 1): Float64Array { return this.get(name, "F64", rows, width) as Float64Array; }
  text(name: string, rows: number): string[] {
    const b = this.get(`${name}.bytes`, "U8", null) as Uint8Array, e = this.i32(`${name}.end`, rows);
    const out: string[] = []; let at = 0;
    for (const x of e) { if (x < at || x > b.length) throw new Error(`${this.what}: ${name}.end not increasing`); out.push(new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(at, x))); at = x; }
    if (at !== b.length) throw new Error(`${this.what}: ${name}.bytes has bytes after the last row`);
    return out;
  }
  ragged(name: string, rows: number): number[][] {
    const d = this.f64(`${name}.data`, null), e = this.i32(`${name}.end`, rows);
    const out: number[][] = []; let at = 0;
    for (const x of e) { if (x < at || x > d.length) throw new Error(`${this.what}: ${name}.end not increasing`); out.push(Array.from(d.subarray(at, x))); at = x; }
    if (at !== d.length) throw new Error(`${this.what}: ${name}.data has values after the last row`);
    return out;
  }
  optI32(name: string, rows: number, limit: number): (number | null)[] {
    const v = this.i32(name, rows), h = this.bool(`${name}.has`, rows);
    return Array.from(v, (x, i) => { if (!h[i]) { if (x !== 0) throw new Error(`${this.what}: ${name} row ${i} has no value but stores ${x}`); return null; } if (x < 0 || x >= limit) throw new Error(`${this.what}: ${name} row ${i} points at ${x}, table has ${limit}`); return x; });
  }
  optF64(name: string, rows: number, width: number): (number[] | null)[] {
    const v = this.f64(name, rows, width), h = this.bool(`${name}.has`, rows);
    return Array.from({ length: rows }, (_, i) => { const row = Array.from(v.subarray(i * width, i * width + width)); if (!h[i]) { if (row.some((x) => x !== 0 || Object.is(x, -0))) throw new Error(`${this.what}: ${name} row ${i} has no value but stores numbers`); return null; } return row; });
  }
}

// ---------------- 每张表（第四节） ----------------
const blank = (n: number): boolean[] => new Array(n).fill(false);

function encodeEntities(es: readonly Entity[]): Uint8Array {
  const c = new Cols();
  c.guid("guid", es.map((e) => e.guid)); c.bool("absent", es.map((e) => e.absent));
  c.optI32("parent", es.map((e) => e.parent));
  c.optF64("transform", es.map((e) => e.transform), 12, "1 m");
  c.optI32("geometry", es.map((e) => e.geometry)); c.optI32("model", es.map((e) => e.model)); c.optI32("layer", es.map((e) => e.layer));
  c.text("name", es.map((e) => e.name)); c.bool("locked", es.map((e) => e.locked)); c.bool("hidden", es.map((e) => e.hidden));
  return c.bytes();
}
function decodeEntities(r: Reader, nGeo: number, nLayer: number): Entity[] {
  const n = r.rows("guid"), g = r.guid("guid", n), ab = r.bool("absent", n);
  const parent = r.optI32("parent", n, n), tr = r.optF64("transform", n, 12), geo = r.optI32("geometry", n, nGeo), model = r.optI32("model", n, n), layer = r.optI32("layer", n, nLayer);
  const name = r.text("name", n), locked = r.bool("locked", n), hidden = r.bool("hidden", n);
  return g.map((guid, i) => ({ guid, absent: !!ab[i], parent: parent[i], transform: tr[i], geometry: geo[i], model: model[i], layer: layer[i], name: name[i], locked: !!locked[i], hidden: !!hidden[i] }));
}

function encodeGeometryTable(gs: readonly Geometry[]): Uint8Array {
  const c = new Cols();
  c.guid("guid", gs.map((g) => g.guid)); c.bool("absent", gs.map((g) => g.absent)); c.text("kind", gs.map((g) => (g.absent ? "" : g.kind)));
  c.text("mirror.mode", gs.map((g) => g.mirror?.mode ?? "")); c.text("mirror.axis", gs.map((g) => g.mirror?.axis ?? "")); c.bool("mirror.has", gs.map((g) => g.mirror !== null));
  c.text("smooth_default.mode", gs.map((g) => g.smoothDefault?.mode ?? "")); c.f64("smooth_default.angle", gs.map((g) => g.smoothDefault?.angle ?? 0), 1, "1 deg"); c.bool("smooth_default.has", gs.map((g) => g.smoothDefault !== null));
  c.optF64("coplanar_tolerance", gs.map((g) => g.coplanarTolerance), 1, "1 m");
  c.optF64("draw_frame", gs.map((g) => g.drawFrame), 12, "1 m");
  return c.bytes();
}
function decodeGeometryTable(r: Reader): Geometry[] {
  const n = r.rows("guid"), g = r.guid("guid", n), ab = r.bool("absent", n), kind = r.text("kind", n);
  const mm = r.text("mirror.mode", n), ma = r.text("mirror.axis", n), mh = r.bool("mirror.has", n);
  const sm = r.text("smooth_default.mode", n), sa = r.f64("smooth_default.angle", n), sh = r.bool("smooth_default.has", n);
  const tol = r.optF64("coplanar_tolerance", n, 1), fr = r.optF64("draw_frame", n, 12);
  return g.map((guid, i) => {
    if (!ab[i] && kind[i] !== "mesh" && kind[i] !== "brep") throw new Error(`geometry row ${i}: kind "${kind[i]}" not known`);
    if (!mh[i] && (mm[i] || ma[i])) throw new Error(`geometry row ${i}: mirror has no value but stores text`);
    if (!sh[i] && (sm[i] || sa[i] !== 0)) throw new Error(`geometry row ${i}: smooth_default has no value but stores something`);
    return { guid, absent: !!ab[i], kind: kind[i] as "mesh" | "brep", mirror: mh[i] ? { mode: mm[i], axis: ma[i] } : null, smoothDefault: sh[i] ? { mode: sm[i], angle: sa[i] } : null, coplanarTolerance: tol[i] ? tol[i]![0] : null, drawFrame: fr[i], pkg: null };
  });
}

function encodeMaterials(ms: readonly Material[]): Uint8Array {
  const c = new Cols();
  c.guid("guid", ms.map((m) => m.guid)); c.bool("absent", ms.map((m) => m.absent)); c.text("name", ms.map((m) => m.name));
  c.f64("color", ms.flatMap((m) => [...m.color]), 3); c.optI32("color_texture", ms.map((m) => m.colorTexture));
  return c.bytes();
}
function decodeMaterials(r: Reader, nTex: number): Material[] {
  const n = r.rows("guid"), g = r.guid("guid", n), ab = r.bool("absent", n), name = r.text("name", n), col = r.f64("color", n, 3), tex = r.optI32("color_texture", n, nTex);
  return g.map((guid, i) => ({ guid, absent: !!ab[i], name: name[i], color: [col[3 * i], col[3 * i + 1], col[3 * i + 2]] as V3, colorTexture: tex[i] }));
}
function encodeLayers(ls: readonly Layer[]): Uint8Array {
  const c = new Cols();
  c.guid("guid", ls.map((l) => l.guid)); c.bool("absent", ls.map((l) => l.absent)); c.text("name", ls.map((l) => l.name)); c.bool("visible", ls.map((l) => l.visible));
  return c.bytes();
}
function decodeLayers(r: Reader): Layer[] {
  const n = r.rows("guid"), g = r.guid("guid", n), ab = r.bool("absent", n), name = r.text("name", n), vis = r.bool("visible", n);
  return g.map((guid, i) => ({ guid, absent: !!ab[i], name: name[i], visible: !!vis[i] }));
}
function encodeTextures(ts: readonly Texture[]): Uint8Array {
  const c = new Cols();
  c.guid("guid", ts.map((t) => t.guid)); c.bool("absent", ts.map((t) => t.absent)); c.text("name", ts.map((t) => t.name));
  c.text("value", ts.map((t) => t.value)); c.text("content", ts.map((t) => t.content)); c.text("media_type", ts.map((t) => t.mediaType));
  c.optF64("size", ts.map((t) => t.size), 2, "1 m"); c.optI32("layout", ts.map((t) => t.layout));
  return c.bytes();
}
function decodeTextures(r: Reader, nLayout: number): Texture[] {
  const n = r.rows("guid"), g = r.guid("guid", n), ab = r.bool("absent", n), name = r.text("name", n), value = r.text("value", n), content = r.text("content", n), mt = r.text("media_type", n);
  const size = r.optF64("size", n, 2), lay = r.optI32("layout", n, nLayout);
  return g.map((guid, i) => {
    if (!ab[i] && (size[i] === null) === (lay[i] === null)) throw new Error(`texture row ${i}: size and layout must have exactly one`);
    return { guid, absent: !!ab[i], name: name[i], value: value[i], content: content[i], mediaType: mt[i], size: size[i] ? [size[i]![0], size[i]![1]] as const : null, layout: lay[i], bytes: null };
  });
}
function encodeLayouts(ls: readonly Layout[]): Uint8Array {
  const c = new Cols();
  c.guid("guid", ls.map((l) => l.guid)); c.bool("absent", ls.map((l) => l.absent)); c.text("name", ls.map((l) => l.name));
  c.i32("width", ls.map((l) => l.width), 1, "1 cell"); c.i32("height", ls.map((l) => l.height), 1, "1 cell");
  c.f64("cells_per_meter", ls.map((l) => l.cellsPerMeter), 1, "1 cell/m"); c.text("fit", ls.map((l) => l.fit)); c.ragged("freed", ls.map((l) => l.freed), "1 cell");
  return c.bytes();
}
function decodeLayouts(r: Reader): Layout[] {
  const n = r.rows("guid"), g = r.guid("guid", n), ab = r.bool("absent", n), name = r.text("name", n), w = r.i32("width", n), h = r.i32("height", n), cpm = r.f64("cells_per_meter", n), fit = r.text("fit", n), freed = r.ragged("freed", n);
  return g.map((guid, i) => ({ guid, absent: !!ab[i], name: name[i], width: w[i], height: h[i], cellsPerMeter: cpm[i], fit: fit[i], freed: freed[i] }));
}

// ---------------- 几何的包（第五节） ----------------
function encodeGuides(c: Cols, g: Guides): void {
  c.f64("guide_line.point", g.lines.flatMap((l) => [...l.p]), 3, "1 m"); c.f64("guide_line.direction", g.lines.flatMap((l) => [...l.dir]), 3);
  c.f64("guide_point.point", g.points.flatMap((p) => [...p.p]), 3, "1 m");
  c.f64("guide_circle.center", g.circles.flatMap((x) => [...x.c]), 3, "1 m"); c.f64("guide_circle.normal", g.circles.flatMap((x) => [...x.n]), 3); c.f64("guide_circle.radius", g.circles.map((x) => x.r), 1, "1 m");
  c.f64("guide_sphere.center", g.spheres.flatMap((x) => [...x.c]), 3, "1 m"); c.f64("guide_sphere.radius", g.spheres.map((x) => x.r), 1, "1 m");
}
const v3 = (a: Float64Array, i: number): V3 => [a[3 * i], a[3 * i + 1], a[3 * i + 2]];
function decodeGuides(r: Reader): Guides {
  const lp = r.f64("guide_line.point", null, 3), ld = r.f64("guide_line.direction", lp.length / 3, 3), pp = r.f64("guide_point.point", null, 3);
  const cc = r.f64("guide_circle.center", null, 3), nC = cc.length / 3, cn = r.f64("guide_circle.normal", nC, 3), cr = r.f64("guide_circle.radius", nC);
  const sc = r.f64("guide_sphere.center", null, 3), nS = sc.length / 3, sr = r.f64("guide_sphere.radius", nS);
  return {
    lines: Array.from({ length: lp.length / 3 }, (_, i) => ({ p: v3(lp, i), dir: v3(ld, i) })),
    points: Array.from({ length: pp.length / 3 }, (_, i) => ({ p: v3(pp, i) })),
    circles: Array.from({ length: nC }, (_, i) => ({ c: v3(cc, i), n: v3(cn, i), r: cr[i] })),
    spheres: Array.from({ length: nS }, (_, i) => ({ c: v3(sc, i), r: sr[i] })),
  };
}
function encodeSlots(c: Cols, col: string, slotTable: string, s: Slots | null, width: number): void {
  if (!s) return;
  if (width === 1) { c.i32(col, s.index); c.bool(`${col}.has`, s.has); }
  else { c.i32(col, s.index, width); c.put(`${col}.has`, "BOOL", [s.has.length / width, width], s.has); }
  c.guid(slotTable, s.slots);
}
function decodeSlots(r: Reader, col: string, slotTable: string, rows: number, width: number): Slots | null {
  if (!r.has(col)) { if (r.has(`${col}.has`) || r.has(slotTable)) throw new Error(`${r.what}: ${col} missing but its parts are there`); return null; }
  const index = r.i32(col, rows, width), has = r.get(`${col}.has`, "BOOL", rows, width) as Uint8Array, slots = r.guid(slotTable, null);
  for (let i = 0; i < index.length; i++) { if (!has[i] && index[i] !== 0) throw new Error(`${r.what}: ${col} item ${i} has no value but stores ${index[i]}`); if (has[i] && (index[i] < 0 || index[i] >= slots.length)) throw new Error(`${r.what}: ${col} item ${i} points at slot ${index[i]}, table has ${slots.length}`); }
  return { index, has, slots };
}
function checkPoints(r: Reader, what: string, v: Int32Array, nPoints: number): void { for (const x of v) if (x < 0 || x >= nPoints) throw new Error(`${r.what}: ${what} points at point ${x}, there are ${nPoints}`); }
function checkEnds(r: Reader, what: string, e: Int32Array, total: number): void { let at = 0; for (const x of e) { if (x < at) throw new Error(`${r.what}: ${what} goes backwards`); at = x; } if (at !== total) throw new Error(`${r.what}: ${what} ends at ${at}, expected ${total}`); }

function encodePackage(p: MeshPkg | BrepPkg): Uint8Array {
  const c = new Cols();
  c.i32("point.position", p.position, 3, "1e-6 m");
  c.i32("edge.point", p.edgePoint, 2);
  const marks = p.kind === "mesh" ? MESH_MARKS : BREP_MARKS;
  for (const m of marks) { const v = (p.marks as Record<string, Uint8Array | undefined>)[m]; if (v) c.bool(`edge.${m}`, v); }
  if (p.kind === "mesh") {
    c.i32("face.corner_end", p.faceCornerEnd); c.i32("corner.point", p.cornerPoint);
    encodeSlots(c, "face.material_index", "material_slot.guid", p.material, 1);
    if (p.hidePoly) c.bool("face.hide_poly", p.hidePoly);
    if (p.uv) { c.i32("face.uv_set", p.uv.set); c.bool("face.uv_set.has", p.uv.has); c.guid("layout_slot.guid", p.uv.slots); c.i32("corner.uv_at", p.uv.at, 2, "0.0009765625 cell"); }
  } else {
    c.f64("plane.normal", p.planeNormal, 3); c.f64("plane.offset", p.planeOffset, 1, "1 m");
    c.i32("face.plane", p.facePlane); c.i32("face.loop_end", p.faceLoopEnd); c.i32("loop.corner_end", p.loopCornerEnd); c.i32("corner.point", p.cornerPoint);
    encodeSlots(c, "face.material_index", "material_slot.guid", p.material, 2);
    if (p.hidePoly) c.bool("face.hide_poly", p.hidePoly);
    const k = p.curves;
    c.text("curve.kind", k.kind); c.bool("curve.closed", k.closed); c.i32("curve.edge_end", k.edgeEnd); c.i32("curve_edge.edge", k.edge);
    const has = Array.from(k.has);
    for (const [name, arr, w, unit] of [["center", k.center, 3, "1 m"], ["radius", k.radius, 1, "1 m"], ["normal", k.normal, 3, undefined], ["xaxis", k.xaxis, 3, undefined]] as const) { c.f64(`curve.${name}`, arr, w, unit); c.bool(`curve.${name}.has`, has); }
    c.i32("curve.segments", k.segments); c.bool("curve.segments.has", has);
  }
  encodeGuides(c, p.guides);
  return c.bytes();
}
function decodePackage(kind: "mesh" | "brep", bytes: Uint8Array, what: string): MeshPkg | BrepPkg {
  const r = new Reader(what, readSafetensors(bytes));
  const position = r.i32("point.position", null, 3), nP = position.length / 3, edgePoint = r.i32("edge.point", null, 2), nE = edgePoint.length / 2;
  checkPoints(r, "edge.point", edgePoint, nP);
  const marks: Record<string, Uint8Array> = {};
  for (const m of kind === "mesh" ? MESH_MARKS : BREP_MARKS) if (r.has(`edge.${m}`)) marks[m] = r.bool(`edge.${m}`, nE);
  const guides = decodeGuides(r);
  if (kind === "mesh") {
    const faceCornerEnd = r.i32("face.corner_end", null), nF = faceCornerEnd.length, cornerPoint = r.i32("corner.point", null);
    checkEnds(r, "face.corner_end", faceCornerEnd, cornerPoint.length); checkPoints(r, "corner.point", cornerPoint, nP);
    const material = decodeSlots(r, "face.material_index", "material_slot.guid", nF, 1);
    const hidePoly = r.has("face.hide_poly") ? r.bool("face.hide_poly", nF) : null;
    let uv: MeshPkg["uv"] = null;
    if (r.has("face.uv_set")) {
      const set = r.i32("face.uv_set", nF), has = r.bool("face.uv_set.has", nF), slots = r.guid("layout_slot.guid", null), at = r.i32("corner.uv_at", cornerPoint.length, 2);
      for (let i = 0; i < nF; i++) { if (!has[i] && set[i] !== 0) throw new Error(`${what}: face.uv_set ${i} has no value but stores ${set[i]}`); if (has[i] && (set[i] < 0 || set[i] >= slots.length)) throw new Error(`${what}: face.uv_set ${i} points at slot ${set[i]}`); }
      uv = { set, has, slots, at };
    }
    return { kind, position, edgePoint, marks, faceCornerEnd, cornerPoint, material, hidePoly, uv, guides };
  }
  const planeNormal = r.f64("plane.normal", null, 3), nL = planeNormal.length / 3, planeOffset = r.f64("plane.offset", nL);
  for (let i = 0; i < nL; i++) {
    const len = Math.hypot(planeNormal[3 * i], planeNormal[3 * i + 1], planeNormal[3 * i + 2]);
    if (!(Math.abs(len - 1) <= 1e-6)) throw new Error(`${what}: plane ${i} normal length ${len} is too far from 1`);   // 原样收，只查长度（第五节）
  }
  const facePlane = r.i32("face.plane", null), nF = facePlane.length, faceLoopEnd = r.i32("face.loop_end", nF), loopCornerEnd = r.i32("loop.corner_end", null), cornerPoint = r.i32("corner.point", null);
  for (const x of facePlane) if (x < 0 || x >= nL) throw new Error(`${what}: face.plane points at ${x}, there are ${nL}`);
  checkEnds(r, "face.loop_end", faceLoopEnd, loopCornerEnd.length); checkEnds(r, "loop.corner_end", loopCornerEnd, cornerPoint.length); checkPoints(r, "corner.point", cornerPoint, nP);
  const material = decodeSlots(r, "face.material_index", "material_slot.guid", nF, 2);
  const hidePoly = r.has("face.hide_poly") ? r.bool("face.hide_poly", nF) : null;
  const kindCol = r.text("curve.kind", r.rows("curve.closed")), nK = kindCol.length;
  const closed = r.bool("curve.closed", nK), edgeEnd = r.i32("curve.edge_end", nK), edge = r.i32("curve_edge.edge", null);
  checkEnds(r, "curve.edge_end", edgeEnd, edge.length); for (const e of edge) if (e < 0 || e >= nE) throw new Error(`${what}: curve_edge.edge points at ${e}`);
  const has = r.bool("curve.center.has", nK);
  for (const n of ["radius", "normal", "xaxis", "segments"]) { const h = r.bool(`curve.${n}.has`, nK); for (let i = 0; i < nK; i++) if (h[i] !== has[i]) throw new Error(`${what}: curve.${n}.has differs from curve.center.has at ${i}`); }
  const curves: Curves = { kind: kindCol, closed, edgeEnd, edge, has, center: r.f64("curve.center", nK, 3), radius: r.f64("curve.radius", nK), normal: r.f64("curve.normal", nK, 3), xaxis: r.f64("curve.xaxis", nK, 3), segments: r.i32("curve.segments", nK) };
  return { kind, position, edgePoint, marks, planeNormal, planeOffset, facePlane, faceLoopEnd, loopCornerEnd, cornerPoint, material, hidePoly, curves, guides };
}

// ---------------- 整包 ----------------
const MEDIA_EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/openraster": "ora" };
export const extOf = (mediaType: string): string => { const e = MEDIA_EXT[mediaType]; if (!e) throw new Error(`no file suffix for ${mediaType}`); return e; };
/** 自己带压缩的（图片、ora）：存着不压（1.1）。 */
export const SELF_COMPRESSED = /\.(png|jpe?g|webp|gif|ora)$/i;
/** 参考窗的文件不另存媒体类型：读的时候按后缀认（转换时核过后缀和老文件记的一致）。 */
export const MEDIA_OF_SUFFIX: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", json: "application/json" };
const json = (v: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(v, null, 2) + "\n");
const byPath = (a: ZipEntry, b: ZipEntry): number => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

export function encodeModel(m: Model): Uint8Array {
  const entries: ZipEntry[] = [];
  const manifest = { contract: m.contract, saved_by: m.savedBy, root: m.root, conventions: m.conventions, settings: m.settings };
  entries.push({ path: "manifest.json", data: json(manifest), store: false });
  entries.push({ path: "tables/entity.safetensors", data: encodeEntities(m.entities), store: false });
  entries.push({ path: "tables/geometry.safetensors", data: encodeGeometryTable(m.geometries), store: false });
  entries.push({ path: "tables/layer.safetensors", data: encodeLayers(m.layers), store: false });
  entries.push({ path: "tables/layout.safetensors", data: encodeLayouts(m.layouts), store: false });
  entries.push({ path: "tables/material.safetensors", data: encodeMaterials(m.materials), store: false });
  entries.push({ path: "tables/texture.safetensors", data: encodeTextures(m.textures), store: false });
  const geo: ZipEntry[] = [];
  for (const g of m.geometries) if (!g.absent) { if (!g.pkg || g.pkg.kind !== g.kind) throw new Error(`geometry ${g.guid}: package missing or of the wrong kind`); geo.push({ path: `geometry/${g.guid}.safetensors`, data: encodePackage(g.pkg), store: false }); }
  const tex: ZipEntry[] = [];
  for (const t of m.textures) if (!t.absent) { if (!t.bytes) throw new Error(`texture ${t.guid}: no bytes`); tex.push({ path: `textures/${t.guid}.${extOf(t.mediaType)}`, data: t.bytes, store: true }); }
  const wb: ZipEntry[] = [];
  if (m.desk !== null && m.desk !== undefined) wb.push({ path: "workbench/desk.json", data: json(m.desk), store: false });
  for (const r of m.references) wb.push({ path: `workbench/references/${r.path}`, data: r.bytes, store: SELF_COMPRESSED.test(r.path) });
  entries.push(...geo.sort(byPath), ...tex.sort(byPath), ...wb.sort(byPath));
  if (m.thumbnail) entries.push({ path: "thumbnail.jpg", data: m.thumbnail, store: true });
  return writeZip(entries);
}

export function decodeModel(bytes: Uint8Array): Model {
  const z = readZip(bytes);
  // 压法照契约 1.1：自己带压缩的（图片、ora）存着不压，别的一律 deflate；不对 = 不是这个工具写的包，明说打不开
  for (const [p, e] of z) if (e.method !== (SELF_COMPRESSED.test(p) ? 0 : 8)) throw new Error(`package: ${p} is ${e.method === 0 ? "stored" : "deflated"}, contract 1.1 wants ${SELF_COMPRESSED.test(p) ? "stored" : "deflated"}`);
  const need = (p: string): Uint8Array => { const e = z.get(p); if (!e) throw new Error(`package: ${p} missing`); return e.data; };
  const used = new Set<string>();
  const take = (p: string): Uint8Array => { used.add(p); return need(p); };
  const man = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(take("manifest.json"))) as Record<string, unknown>;
  if (man.contract !== CONTRACT) throw new Error(`package: contract ${String(man.contract)}, this reader knows ${CONTRACT}`);
  const tab = (name: string): Reader => new Reader(`tables/${name}`, readSafetensors(take(`tables/${name}.safetensors`)));
  const layouts = decodeLayouts(tab("layout"));
  const textures = decodeTextures(tab("texture"), layouts.length);
  const materials = decodeMaterials(tab("material"), textures.length);
  const layers = decodeLayers(tab("layer"));
  const geometries = decodeGeometryTable(tab("geometry"));
  const entities = decodeEntities(tab("entity"), geometries.length, layers.length);
  for (const g of geometries) if (!g.absent) g.pkg = decodePackage(g.kind, take(`geometry/${g.guid}.safetensors`), `geometry/${g.guid}`);
  for (const t of textures) if (!t.absent) t.bytes = take(`textures/${t.guid}.${extOf(t.mediaType)}`);
  let desk: unknown = null;
  if (z.has("workbench/desk.json")) desk = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(take("workbench/desk.json")));
  const references: Model["references"] = [];
  for (const [p, e] of z) if (p.startsWith("workbench/references/")) { used.add(p); references.push({ path: p.slice("workbench/references/".length), bytes: e.data }); }
  const thumbnail = z.has("thumbnail.jpg") ? take("thumbnail.jpg") : null;
  const extra = [...z.keys()].filter((p) => !used.has(p));
  if (extra.length) throw new Error(`package: files this reader does not know: ${extra.join(", ")}`);   // 读回只给这个工具用：不认识的就报，不悄悄丢
  // 指向和形状的总规矩（第四节）
  entities.forEach((e, i) => {
    if (e.geometry !== null && e.model !== null) throw new Error(`entity ${i}: geometry and model at the same time`);
    if (e.model !== null) { const r = entities[e.model]; if (r.parent !== null || r.guid === man.root) throw new Error(`entity ${i}: model points at a row that is not a model root`); }
    if (e.parent === null && e.transform !== null) throw new Error(`entity ${i}: a root has no transform`);
  });
  const seen = new Set<number>();
  const walk = (i: number, stack: Set<number>): void => { if (stack.has(i)) throw new Error(`entity ${i}: the tree loops`); if (seen.has(i)) return; seen.add(i); stack.add(i); for (let c = 0; c < entities.length; c++) if (entities[c].parent === i) walk(c, stack); const mo = entities[i].model; if (mo !== null) walk(mo, stack); stack.delete(i); };
  const rootRow = entities.findIndex((e) => e.guid === man.root);
  if (rootRow < 0) throw new Error("package: manifest root is not in the entity table");
  walk(rootRow, new Set());
  entities.forEach((e, i) => { if (e.parent === null && !seen.has(i)) walk(i, new Set()); });
  return { contract: man.contract as number, savedBy: man.saved_by as string, root: man.root as Guid, conventions: man.conventions as Record<string, string>, settings: man.settings as Record<string, unknown>, entities, geometries, materials, layers, textures, layouts, desk, references, thumbnail };
}

/** 对比表用：包里每个文件压过之后多大。 */
export function packageSizes(bytes: Uint8Array): { path: string; stored: number; raw: number }[] {
  return [...readZip(bytes)].map(([path, e]) => ({ path, stored: e.compressedSize, raw: e.data.length }));
}
