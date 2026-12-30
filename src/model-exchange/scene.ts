// src/model-exchange/scene.ts —— 枢纽里那一种中间的场景，和对着它做的几样操作。模型进出工单第 1 刀。created 2026-12-29 by Claude Code。
// 每种格式只读写它，每种几何类型只变成它。里面没有哪种格式、哪种几何类型的事。
// 面是没有洞的一圈角；面上有洞的，交进来的人先切成几张。
import { hypot } from "../utilities/exact-math/index.ts";
import { ringTriangles } from "../utilities/geometry/index.ts";
import { IDENTITY, type Matrix34, compose, decompose, determinant, multiply, normalMatrix } from "./matrix.ts";

export interface ExchangeImage {
  readonly name: string;
  /** 编好的图，原样带着。 */
  readonly bytes: Uint8Array;
  readonly mimeType: string;
  /** 取最近的那个 texel，不平滑。 */
  readonly nearest: boolean;
}
export interface ExchangeMaterial {
  readonly name: string;
  readonly image: number | null;
  /** 图上 alpha 不到一半的地方是洞；false = alpha 不管用。 */
  readonly cutout: boolean;
}
export interface ExchangeMesh {
  readonly name: string;
  /** 每个点三个数。 */
  readonly position: Float64Array;
  /** 第 f 张面的角 = faceStart[f] 到 faceStart[f + 1]（不含）；一共面数 + 1 格。从外面看逆时针（右手系）。 */
  readonly faceStart: Uint32Array;
  /** 每个角是哪个点。 */
  readonly cornerPoint: Uint32Array;
  /** 每个角三个数，长度 1。null = 没有。 */
  readonly normal: Float32Array | null;
  /** 每个角两个数，整张图 = 0 到 1。NaN = 这个角没有位置。null = 都没有。 */
  readonly uv: Float64Array | null;
  /** 每张面用第几个材质；−1 = 没有。 */
  readonly faceMaterial: Int32Array;
}
export interface ExchangeNode {
  readonly name: string;
  /** 上一级是第几个节点，一定排在自己前面；−1 = 最上面。 */
  readonly parent: number;
  /** 相对上一级。拆得成平移、旋转、缩放（读的那一侧经 withoutSkew 保证）。 */
  readonly matrix: Matrix34;
  readonly mesh: number | null;
}
export interface ExchangeScene {
  readonly nodes: readonly ExchangeNode[];
  readonly meshes: readonly ExchangeMesh[];
  readonly materials: readonly ExchangeMaterial[];
  readonly images: readonly ExchangeImage[];
}

/** 没带过去、没读进来的东西，一样一条。count = 多少；names = 哪几样（要点名的才有）。 */
export type ExchangeNoteCode =
  | "linesAndLoosePoints" | "zeroAreaFaces" | "openEdges" | "texturesNotCarried"
  | "materialColors" | "otherTextures" | "missingImages" | "unsupportedImages" | "skins" | "morphs" | "animations" | "cameras" | "lights" | "curvesAndPatches" | "skewBaked" | "badFaces" | "repeatedTextures";
export interface ExchangeNote { readonly code: ExchangeNoteCode; readonly count: number; readonly names?: readonly string[] }
/** 攒 notes：同一样加在一起。 */
export class Notes {
  private readonly _count = new Map<ExchangeNoteCode, number>();
  private readonly _names = new Map<ExchangeNoteCode, Set<string>>();
  add(code: ExchangeNoteCode, count = 1, name?: string): void {
    if (count <= 0) return;
    this._count.set(code, (this._count.get(code) ?? 0) + count);
    if (name !== undefined) { const s = this._names.get(code) ?? new Set<string>(); s.add(name); this._names.set(code, s); }
  }
  list(): ExchangeNote[] {
    return [...this._count].map(([code, count]) => { const n = this._names.get(code); return n ? { code, count, names: [...n] } : { code, count }; });
  }
}

/** 做不了的事。code 给用它的 app 照着说给人听，message 给开发者。 */
export type ExchangeErrorCode = "unknownFormat" | "damagedFile" | "unsupportedFile" | "nothingInside";
export class ExchangeError extends Error {
  readonly code: ExchangeErrorCode;
  constructor(code: ExchangeErrorCode, message: string) { super(`${code}: ${message}`); this.code = code; this.name = "ExchangeError"; }
}

/** 切成三角形：三个三个的角；face = 每个三角形出自哪张面。切不出来的面（面积是零）数在 skipped 里。三角形照角的先后，绕向不变。 */
export function trianglesOf(mesh: ExchangeMesh): { readonly corner: Uint32Array; readonly face: Uint32Array; readonly skipped: number } {
  const corner: number[] = [], face: number[] = [], { position: P, faceStart, cornerPoint } = mesh;
  let ring = new Float64Array(3 * 16), out = new Int32Array(3 * 16), skipped = 0;
  for (let f = 0; f + 1 < faceStart.length; f++) {
    const a = faceStart[f]!, n = faceStart[f + 1]! - a;
    if (ring.length < 3 * n) { ring = new Float64Array(6 * n); out = new Int32Array(6 * n); }
    for (let k = 0; k < n; k++) for (let d = 0; d < 3; d++) ring[3 * k + d] = P[3 * cornerPoint[a + k]! + d]!;
    const t = ringTriangles(ring, n, out);
    if (!t) skipped++;
    for (let i = 0; i < t; i++) { corner.push(a + out[3 * i]!, a + out[3 * i + 1]!, a + out[3 * i + 2]!); face.push(f); }
  }
  return { corner: Uint32Array.from(corner), face: Uint32Array.from(face), skipped };
}

/** 每个节点在世界里的矩阵。 */
export function worldMatrices(nodes: readonly ExchangeNode[]): Matrix34[] {
  const out: Matrix34[] = [];
  for (const n of nodes) out.push(n.parent < 0 ? n.matrix : multiply(out[n.parent]!, n.matrix));
  return out;
}

/** 每张面倒过来走一圈，角上的数跟着走。 */
export function reversedFaces(mesh: ExchangeMesh): ExchangeMesh {
  const nC = mesh.cornerPoint.length, from = new Uint32Array(nC);
  for (let f = 0; f + 1 < mesh.faceStart.length; f++) for (let a = mesh.faceStart[f]!, b = mesh.faceStart[f + 1]!, k = a; k < b; k++) from[k] = a + b - 1 - k;
  const pick = <T extends Uint32Array | Float32Array | Float64Array>(src: T, w: number): T => { const o = src.slice() as T; for (let k = 0; k < nC; k++) for (let d = 0; d < w; d++) o[w * k + d] = src[w * from[k]! + d]!; return o; };
  return { ...mesh, cornerPoint: pick(mesh.cornerPoint, 1), normal: mesh.normal && pick(mesh.normal, 3), uv: mesh.uv && pick(mesh.uv, 2) };
}

/** 把一个矩阵做进点和法向里。矩阵翻了左右手 = 面也倒过来，外面仍是外面。 */
export function bakeMesh(mesh: ExchangeMesh, m: Matrix34): ExchangeMesh {
  const position = mesh.position.slice(), nm = normalMatrix(m);
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i]!, y = position[i + 1]!, z = position[i + 2]!;
    for (let d = 0; d < 3; d++) position[i + d] = m[4 * d]! * x + m[4 * d + 1]! * y + m[4 * d + 2]! * z + m[4 * d + 3]!;
  }
  const normal = mesh.normal && mesh.normal.slice();
  if (normal) for (let i = 0; i < normal.length; i += 3) {
    const x = normal[i]!, y = normal[i + 1]!, z = normal[i + 2]!, v = [0, 3, 6].map((r) => nm[r]! * x + nm[r + 1]! * y + nm[r + 2]! * z), l = hypot(v[0]!, v[1]!, v[2]!);
    for (let d = 0; d < 3; d++) normal[i + d] = l > 0 ? v[d]! / l : normal[i + d]!;
  }
  const out = { ...mesh, position, normal };
  return determinant(m) < 0 ? reversedFaces(out) : out;
}

/** 每一份摆出来的网格，点已经在世界里。给没有「同一个网格摆几份」、没有上下级的格式用。 */
export function placedMeshes(scene: ExchangeScene): ExchangeMesh[] {
  const world = worldMatrices(scene.nodes);
  return scene.nodes.flatMap((n, i) => (n.mesh === null ? [] : [{ ...bakeMesh(scene.meshes[n.mesh]!, world[i]!), name: n.name || scene.meshes[n.mesh]!.name }]));
}

/** 拆不成平移、旋转、缩放的节点：斜切做进它自己那一份网格里，往下传给下一级，自己只剩平移。 */
export function withoutSkew(scene: ExchangeScene, notes: Notes): ExchangeScene {
  if (scene.nodes.every((n) => decompose(n.matrix))) return scene;
  const meshes = [...scene.meshes], nodes: ExchangeNode[] = [], push = new Map<number, Matrix34>();   // push = 从上一级传下来的那一截
  scene.nodes.forEach((n, i) => {
    const given = push.get(n.parent), m = given ? multiply(given, n.matrix) : n.matrix;
    if (decompose(m)) { nodes.push({ ...n, matrix: m }); return; }
    const linear = [m[0]!, m[1]!, m[2]!, 0, m[4]!, m[5]!, m[6]!, 0, m[8]!, m[9]!, m[10]!, 0];
    push.set(i, linear);
    let mesh = n.mesh;
    if (mesh !== null) { meshes.push(bakeMesh(meshes[mesh]!, linear)); mesh = meshes.length - 1; }
    nodes.push({ ...n, mesh, matrix: compose([m[3]!, m[7]!, m[11]!], [1, 0, 0, 0, 1, 0, 0, 0, 1], [1, 1, 1]) });
    notes.add("skewBaked");
  });
  return { ...scene, nodes, meshes };
}

export { IDENTITY, type Matrix34 };
