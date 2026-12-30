// src/systems/model-exchange/to-document.ts —— 枢纽的场景 → 建出它要跑的命令。模型进出工单第 4 刀。created 2026-12-29 by Claude Code。
// 全用现成的命令拼：part.add_child、document.part.add、mesh.replace_all、paint.*、modifier.add。只拼，不跑，不碰文档；跑成一步归叫的人。
//
//   · 只有一样东西 = 一个新的定义，它在文件里的摆放（连同缩放、镜像）做进点里；几样 = 外面套一个空的（叫文件名），里面照文件的上下级，摆放原样。
//   · 几处用同一个网格、下面都没有别的 = 一个定义摆几份。
//   · 几张图用在一个网格上 = 并排放在同一张画布上，一张图一个图层，UV 跟着挪。三维一个定义只有一张颜色的画。
//   · 角上带着法向 = 边两边的法向不一样的标成 sharp_edge，不加修改器；没带 = 照人新建一个物体的样子（按角度平滑）。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../api/index.ts";
import type { AttributeTablesJson } from "../../utilities/attribute-tables/index.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { type ExchangeMesh, type ExchangeNode, type ExchangeScene, type Matrix34, type Notes, axisAngleOf, decompose, placedMeshes } from "../../model-exchange/index.ts";

/** 解好码的一张图：RGBA，逐行，不预乘。 */
export interface Picture { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray }
export interface ToDocumentOptions {
  /** 放进谁下面。 */
  readonly owner: Guid;
  /** 这一次导入叫什么（文件名）。 */
  readonly name: string;
  /** 原点落在场景里的哪一点（米，枢纽的坐标）。 */
  readonly origin: readonly [number, number, number];
  /** 场景里的第几张图 → 像素；没有的 = 不带。 */
  readonly pictures: ReadonlyMap<number, Picture>;
  /** 同一个 key 每次都交同一个 GUID：改一格重跑，出来的还是那几样东西。 */
  id(key: string): Guid;
  /** 没带法向的网格生来带着什么（按角度平滑）。 */
  smoothByAngle(asset: Guid): readonly ApiCall[];
}

const UV_COLUMN = "UVMap";
const MICRONS = 1e6;   // 点存成整数微米
/** 边两边的法向差不到约 1 度 = 平滑的。 */
const SAME_NORMAL = 0.99985;

export function documentCallsOf(scene: ExchangeScene, o: ToDocumentOptions, notes: Notes): readonly ApiCall[] {
  const { nodes, meshes } = scene, solid = (n: ExchangeNode): boolean => n.mesh !== null && meshes[n.mesh]!.faceStart.length > 1;
  const kept = nodes.map(solid), leaf = nodes.map(() => true);
  for (let i = nodes.length - 1; i >= 0; i--) if (kept[i] && nodes[i]!.parent >= 0) { kept[nodes[i]!.parent] = true; leaf[nodes[i]!.parent] = false; }   // 上一级总在前面
  const wanted = nodes.flatMap((_, i) => (kept[i] ? [i] : [])), calls: ApiCall[] = [];
  const geometry = (asset: Guid, mesh: ExchangeMesh): void => { calls.push(...meshCalls(asset, mesh, scene, o, notes)); };

  if (wanted.length === 1) {
    const n = nodes[wanted[0]!]!, mesh = placedMeshes({ ...scene, nodes: [{ ...n, matrix: [...n.matrix.map((x, k) => (k % 4 === 3 ? x - o.origin[(k - 3) / 4]! : x))] }] })[0]!, asset = o.id("top");
    calls.push(child(o.owner, asset, o.id("top part"), "mesh", o.name));
    geometry(asset, mesh);
    return calls;
  }
  const top = o.id("top"), uses = new Map<number, number>(), assetAt: Guid[] = [];
  for (const i of wanted) if (leaf[i]) uses.set(nodes[i]!.mesh!, (uses.get(nodes[i]!.mesh!) ?? 0) + 1);
  calls.push(child(o.owner, top, o.id("top part"), "empty", o.name));
  const made = new Set<Guid>();
  for (const i of wanted) {
    const n = nodes[i]!, shared = leaf[i]! && uses.get(n.mesh!)! > 1, asset = (assetAt[i] = o.id(shared ? `mesh ${n.mesh}` : `node ${i}`)), part = o.id(`part ${i}`);
    const owner = n.parent < 0 ? top : assetAt[n.parent]!, at = placement(n.parent < 0 ? n.matrix.map((x, k) => (k % 4 === 3 ? x - o.origin[(k - 3) / 4]! : x)) : n.matrix);
    if (made.has(asset)) { calls.push({ name: "document.part.add", args: { owner, entry: { guid: part, asset, ...(at ? { override: { transform: at } } : {}) } } }); continue; }
    made.add(asset);
    calls.push(child(owner, asset, part, solid(n) ? "mesh" : "empty", (shared ? meshes[n.mesh!]!.name || n.name : n.name || (n.mesh === null ? "" : meshes[n.mesh]!.name)), at));
    if (solid(n)) geometry(asset, meshes[n.mesh!]!);
  }
  return calls;
}

type Placement = { position?: [number, number, number]; rotation?: { axis: [number, number, number]; angle: number }; scale?: [number, number, number] };
function child(owner: Guid, asset: Guid, part: Guid, type: string, name: string, at?: Placement | null): ApiCall {
  return { name: "part.add_child", args: { owner, geometry_type: type, new_asset: asset, new_part: part, ...(name ? { name } : {}), ...(at ? { placement: at } : {}) } };
}
/** 矩阵 → 部件的摆放；没动 = null。 */
function placement(m: Matrix34): Placement | null {
  const t = decompose(m);
  if (!t) throw new Error("documentCallsOf: a node's matrix has skew or no size; the hub bakes those first");
  const { axis, degrees } = axisAngleOf(t.rotation), out: Placement = {}, three = (v: readonly number[]): [number, number, number] => [v[0]!, v[1]!, v[2]!];
  if (t.translation.some((x) => x !== 0)) out.position = three(t.translation);
  if (degrees > 1e-6) out.rotation = { axis: three(axis), angle: degrees };
  if (t.scale.some((x) => Math.abs(x - 1) > 1e-6)) out.scale = three(t.scale);
  return Object.keys(out).length ? out : null;
}

function meshCalls(asset: Guid, mesh: ExchangeMesh, scene: ExchangeScene, o: ToDocumentOptions, notes: Notes): ApiCall[] {
  const canvas = canvasOf(mesh, scene, o.pictures, notes);
  return [
    // 整份换表要求那几张表已经在，新的定义还没有：先放一张最简单的平面，再整份换掉
    { name: "mesh.add_primitive", args: { asset, kind: "plane", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 0] } },
    ...(canvas ? [{ name: "document.asset.add_attribute", args: { asset, domain: "corner", spec: { name: UV_COLUMN, type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] } } } satisfies ApiCall] : []),
    { name: "mesh.replace_all", args: { asset, tables: tablesOf(mesh, canvas) } },
    ...(canvas ? paintCalls(asset, o.id(`image ${asset}`), mesh, canvas) : []),
    ...(mesh.normal ? [] : o.smoothByAngle(asset)),
  ];
}

/** 整份几何的表：点、边（一对点一行）、角、面；边两边法向不一样的标 sharp_edge。 */
function tablesOf(mesh: ExchangeMesh, canvas: Canvas | null): AttributeTablesJson {
  const { position: P, faceStart, cornerPoint, normal: N } = mesh, nP = P.length / 3, nC = cornerPoint.length, nF = faceStart.length - 1;
  const next = new Array<number>(nC), edge = new Array<number>(nC), ends: number[] = [], rowOf = new Map<number, number>(), users: number[] = [], one: number[] = [], two: number[] = [];
  for (let f = 0; f < nF; f++) for (let a = faceStart[f]!, b = faceStart[f + 1]!, c = a; c < b; c++) {
    const n = (next[c] = c + 1 < b ? c + 1 : a), p = cornerPoint[c]!, q = cornerPoint[n]!, key = p < q ? p * nP + q : q * nP + p;
    let e = rowOf.get(key);
    if (e === undefined) { rowOf.set(key, (e = users.length)); ends.push(p, q); users.push(1); one.push(c); two.push(-1); } else { if (users[e]!++ === 1) two[e] = c; }
    edge[c] = e;
  }
  const sharp = new Array<number>(users.length).fill(0);
  if (N) {
    const same = (c: number, d: number): boolean => N[3 * c]! * N[3 * d]! + N[3 * c + 1]! * N[3 * d + 1]! + N[3 * c + 2]! * N[3 * d + 2]! >= SAME_NORMAL;
    users.forEach((k, e) => {
      if (k !== 2) return;
      const a = one[e]!, b = two[e]!, a2 = next[a]!, b2 = next[b]!, along = cornerPoint[a] === cornerPoint[b];   // along = 两张面沿同一个方向走这条边
      if (!same(a, along ? b : b2) || !same(a2, along ? b2 : b)) sharp[e] = 1;
    });
  }
  const zeros = (n: number): number[] => new Array<number>(n).fill(0), col = (tuple_size: number, values: readonly number[]) => ({ tuple_size, values });
  return {
    point: { rows: nP, dead: [], columns: { position: col(3, Array.from(P, (x) => Math.round(x * MICRONS) + 0)), selected: col(1, zeros(nP)) } },
    edge: { rows: users.length, dead: [], columns: { point: col(2, ends), selected: col(1, zeros(users.length)), sharp_edge: col(1, sharp) } },
    corner: { rows: nC, dead: [], columns: { point: col(1, Array.from(cornerPoint)), next: col(1, next), edge: col(1, edge), ...(canvas ? { [UV_COLUMN]: col(2, canvas.extent) } : {}) } },
    face: { rows: nF, dead: [], columns: { corner: col(1, Array.from(faceStart.subarray(0, nF))), selected: col(1, zeros(nF)) } },
  };
}

interface Canvas {
  readonly width: number; readonly height: number;
  readonly pictures: readonly { readonly name: string; readonly x: number; readonly y: number; readonly picture: Picture; readonly cutout: boolean }[];
  /** 每个角在画布上的 px；没有贴图的面 = NaN。 */
  readonly uv: Float64Array;
  /** 开画的那一下用的 UV：正好铺满画布，没有一个角是空的。 */
  readonly extent: readonly number[];
}
/** 这个网格用到哪几张图，怎么摆在一张画布上，每个角落在哪。一张都用不上 = null。 */
function canvasOf(mesh: ExchangeMesh, scene: ExchangeScene, pictures: ReadonlyMap<number, Picture>, notes: Notes): Canvas | null {
  const { uv: src, faceStart, faceMaterial } = mesh, used = new Map<number, boolean>();   // 第几张图 → 有没有洞
  const imageOf = (f: number): number => { const m = faceMaterial[f]!, i = m < 0 ? null : scene.materials[m]!.image; return i !== null && pictures.has(i) ? i : -1; };
  if (!src) return null;
  for (let f = 0; f < faceMaterial.length; f++) { const i = imageOf(f); if (i >= 0) used.set(i, (used.get(i) ?? false) || scene.materials[faceMaterial[f]!]!.cutout); }
  if (!used.size) return null;
  const sizes = [...used.keys()].map((i) => pictures.get(i)!), columns = canvasColumns(used.size), cellW = Math.max(...sizes.map((p) => p.width)), cellH = Math.max(...sizes.map((p) => p.height));
  const placed = [...used].map(([i, cutout], k) => ({ image: i, name: scene.images[i]!.name, x: (k % columns) * cellW, y: Math.floor(k / columns) * cellH, picture: pictures.get(i)!, cutout }));
  const at = new Map(placed.map((p) => [p.image, p])), uv = new Float64Array(src.length).fill(NaN);
  let any = false;
  for (let f = 0; f < faceMaterial.length; f++) {
    const p = at.get(imageOf(f)), a = faceStart[f]!, b = faceStart[f + 1]!;
    if (!p) continue;
    const w = p.picture.width, h = p.picture.height, u = inOneTile(src, a, b, 0, w), v = inOneTile(src, a, b, 1, h);
    if (u === "blank" || v === "blank") continue;
    if (!u || !v) { notes.add("repeatedTextures"); continue; }
    for (let c = a; c < b; c++) { uv[2 * c] = p.x + u[c - a]!; uv[2 * c + 1] = p.y + v[c - a]!; }
    any = true;
  }
  if (!any) return null;
  const width = Math.max(...placed.map((p) => p.x + p.picture.width)), height = Math.max(...placed.map((p) => p.y + p.picture.height)), extent = new Array<number>(src.length).fill(0);
  extent[2] = width; extent[4] = width; extent[5] = height;   // 头一张面的头三个角：左上、右上、右下
  return { width, height, pictures: placed, uv, extent };
}
/** n 张图并排摆几列：接近正方形。 */
export const canvasColumns = (n: number): number => Math.ceil(Math.sqrt(n));
/** 一张面在一个方向上的 px，整块挪进图里（贴图是一块一块重复的，挪整块看上去一样）。跨过不止一块 = null；没有 UV = "blank"。出去不到一个 texel 当作误差，收回边上。 */
function inOneTile(uv: ArrayLike<number>, a: number, b: number, axis: 0 | 1, size: number): number[] | null | "blank" {
  let lo = Infinity, hi = -Infinity;
  for (let c = a; c < b; c++) { const x = uv[2 * c + axis]!; if (!Number.isFinite(x)) return "blank"; if (x < lo) lo = x; if (x > hi) hi = x; }
  const tile = Math.floor((lo + hi) / 2), out: number[] = [];
  if ((lo - tile) * size < -1 || (hi - tile) * size > size + 1) return null;
  for (let c = a; c < b; c++) out.push(Math.min(size, Math.max(0, (uv[2 * c + axis]! - tile) * size)));
  return out;
}

function paintCalls(asset: Guid, image: Guid, mesh: ExchangeMesh, canvas: Canvas): ApiCall[] {
  const nC = mesh.cornerPoint.length;
  return [
    { name: "paint.add_image", args: { asset, new_image: image, uv_map: UV_COLUMN, method: "manual", texel_density: densityOf(mesh, canvas.uv) } },
    ...canvas.pictures.map((p) => ({ name: "paint.add_layer", args: { asset, name: p.name || UV_COLUMN, pixels: p.cutout ? p.picture.data : opaque(p.picture.data), rect: { x: p.x, y: p.y, w: p.picture.width, h: p.picture.height } } }) satisfies ApiCall),
    ...(canvas.pictures.some((p) => p.cutout) ? [{ name: "paint.set_background", args: { asset, visible: false } } satisfies ApiCall] : []),
    // 画布开好了，换成真的 UV：没有贴图的面在画布上没有位置
    { name: "document.asset.set_attribute_values", args: { asset, domain: "corner", attribute: UV_COLUMN, indices: Int32Array.from({ length: nC }, (_, c) => c), values: canvas.uv } },
  ];
}
/** 这个材质不看 alpha：每个 texel 都不透明。 */
function opaque(data: Uint8ClampedArray): Uint8ClampedArray {
  let out: Uint8ClampedArray | null = null;
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) { out ??= data.slice(); out[i] = 255; }
  return out ?? data;
}
/** 一米几个 texel：有贴图的面，画布上的面积和真的面积比。 */
function densityOf(mesh: ExchangeMesh, uv: Float64Array): number {
  const { position: P, faceStart, cornerPoint: C } = mesh;
  let texels = 0, meters = 0;
  for (let f = 0; f + 1 < faceStart.length; f++) {
    const a = faceStart[f]!, b = faceStart[f + 1]!;
    if (Number.isNaN(uv[2 * a]!)) continue;
    for (let c = a + 1; c + 1 < b; c++) {
      texels += Math.abs((uv[2 * c]! - uv[2 * a]!) * (uv[2 * c + 3]! - uv[2 * a + 1]!) - (uv[2 * c + 2]! - uv[2 * a]!) * (uv[2 * c + 1]! - uv[2 * a + 1]!));
      const d = (k: number, i: number): number => P[3 * C[k]! + i]! - P[3 * C[a]! + i]!, x = [d(c, 0), d(c, 1), d(c, 2)], y = [d(c + 1, 0), d(c + 1, 1), d(c + 1, 2)];
      meters += hypot(x[1]! * y[2]! - x[2]! * y[1]!, x[2]! * y[0]! - x[0]! * y[2]!, x[0]! * y[1]! - x[1]! * y[0]!);
    }
  }
  const density = Math.sqrt(texels / meters);
  return Number.isFinite(density) && density > 0 ? density : 1;
}
