// src/model-exchange/mesh-builder.ts —— 读格式的人一张面一张面地攒网格；读完之后收拾成一圈里没有重复的点。模型进出工单第 3 刀。created 2026-12-29 by Claude Code。
import { hypot } from "../utilities/exact-math/index.ts";
import { type ExchangeMesh, type Notes, trianglesOf } from "./scene.ts";

type Three = readonly [number, number, number];
type Two = readonly [number, number];
export interface FaceCorner { readonly point: number; readonly normal?: Three | null; readonly uv?: Two | null }

/** 攒一个网格。指着不存在的点、少于三个角的面不收，数在 badFaces 里。 */
export class MeshBuilder {
  private readonly _name: string;
  private readonly _notes: Notes;
  private readonly _position: number[] = [];
  private readonly _start: number[] = [0];
  private readonly _corner: number[] = [];
  private readonly _normal: number[] = [];
  private readonly _uv: number[] = [];
  private readonly _material: number[] = [];
  private _normals = 0;
  private _uvs = 0;
  constructor(name: string, notes: Notes) { this._name = name; this._notes = notes; }
  get points(): number { return this._position.length / 3; }
  get faces(): number { return this._material.length; }
  /** 交回它是第几个点。 */
  point(x: number, y: number, z: number): number { this._position.push(x, y, z); return this.points - 1; }
  face(corners: readonly FaceCorner[], material: number): void {
    if (corners.length < 3 || !corners.every((c) => Number.isInteger(c.point) && c.point >= 0 && c.point < this.points)) { this._notes.add("badFaces"); return; }
    for (const c of corners) {
      this._corner.push(c.point);
      const n = c.normal, l = n ? hypot(n[0], n[1], n[2]) : 0;
      if (n && l > 0 && Number.isFinite(l)) { this._normal.push(n[0] / l, n[1] / l, n[2] / l); this._normals++; } else this._normal.push(0, 0, 0);
      if (c.uv && Number.isFinite(c.uv[0]) && Number.isFinite(c.uv[1])) { this._uv.push(c.uv[0], c.uv[1]); this._uvs++; } else this._uv.push(NaN, NaN);
    }
    this._start.push(this._corner.length); this._material.push(material);
  }
  /** 有一个角没有法向 = 整个网格当没有法向（平滑照角度算）。有坐标不是数的点 = null，叫的人报文件坏了。 */
  done(): ExchangeMesh | null {
    if (!this._position.every(Number.isFinite)) return null;
    return {
      name: this._name, position: Float64Array.from(this._position), faceStart: Uint32Array.from(this._start), cornerPoint: Uint32Array.from(this._corner),
      normal: this._corner.length && this._normals === this._corner.length ? Float32Array.from(this._normal) : null, uv: this._uvs ? Float64Array.from(this._uv) : null, faceMaterial: Int32Array.from(this._material),
    };
  }
}

/** 收拾成每张面至少三个角、一圈里没有重复的点；没有面用的点拿掉。
 *  mergePoints = 位置一模一样的点并成一个（很多格式为了硬边、为了 UV 的接缝把点拆开存；不设容差）。
 *  并完一圈里挨着重复的角去掉；不挨着的重复 = 这张面切成三角形。剩不下三个角的面不要，数在 badFaces 里。 */
export function tidyMesh(mesh: ExchangeMesh, mergePoints: boolean, notes: Notes): ExchangeMesh {
  const nP = mesh.position.length / 3, to = new Int32Array(nP), at = new Map<string, number>();
  for (let p = 0; p < nP; p++) {
    to[p] = p;
    if (!mergePoints) continue;
    const key = `${mesh.position[3 * p]! + 0} ${mesh.position[3 * p + 1]! + 0} ${mesh.position[3 * p + 2]! + 0}`, seen = at.get(key);
    if (seen === undefined) at.set(key, p); else to[p] = seen;
  }
  const corner: number[] = [], start = [0], material: number[] = [];   // corner = 留下来的是原来第几个角
  const keep = (cs: readonly number[], f: number): void => { corner.push(...cs); start.push(corner.length); material.push(mesh.faceMaterial[f]!); };
  const pointAt = (c: number): number => to[mesh.cornerPoint[c]!]!;
  let triangles: ReturnType<typeof trianglesOf> | null = null, triOf: Map<number, number[]> | null = null;
  for (let f = 0; f + 1 < mesh.faceStart.length; f++) {
    const cs: number[] = [];
    for (let c = mesh.faceStart[f]!; c < mesh.faceStart[f + 1]!; c++) if (!cs.length || pointAt(cs[cs.length - 1]!) !== pointAt(c)) cs.push(c);
    while (cs.length > 1 && pointAt(cs[0]!) === pointAt(cs[cs.length - 1]!)) cs.pop();
    if (cs.length < 3) { notes.add("badFaces"); continue; }
    if (new Set(cs.map(pointAt)).size === cs.length) { keep(cs, f); continue; }
    if (!triOf) { triangles = trianglesOf(mesh); triOf = new Map(); triangles.face.forEach((g, i) => { const l = triOf!.get(g) ?? []; l.push(i); triOf!.set(g, l); }); }
    let some = false;
    for (const t of triOf.get(f) ?? []) { const tri = [0, 1, 2].map((k) => triangles!.corner[3 * t + k]!); if (new Set(tri.map(pointAt)).size === 3) { keep(tri, f); some = true; } }
    if (!some) notes.add("badFaces");
  }
  const number = new Int32Array(nP).fill(-1), position: number[] = [];
  const cornerPoint = Uint32Array.from(corner, (c) => { const p = pointAt(c); if (number[p]! < 0) { number[p] = position.length / 3; position.push(mesh.position[3 * p]!, mesh.position[3 * p + 1]!, mesh.position[3 * p + 2]!); } return number[p]!; });
  const pick = (src: ArrayLike<number>, w: number): number[] => corner.flatMap((c) => Array.from({ length: w }, (_, d) => src[w * c + d]!));
  return {
    name: mesh.name, position: Float64Array.from(position), faceStart: Uint32Array.from(start), cornerPoint, normal: mesh.normal && Float32Array.from(pick(mesh.normal, 3)), uv: mesh.uv && Float64Array.from(pick(mesh.uv, 2)), faceMaterial: Int32Array.from(material),
  };
}
