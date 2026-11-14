// 冻结副本，只读（筑基第一步刀 0，2026-11-14 Claude Opus 5.5）：读文件的代码当时从 format 外面借的东西，照 c9c134c3 上的样子抄成本地一份。
// 为什么不直接 import 现行的：筑基要改这些形状（BrepSnapshot 的层换成列……），冻住的读法读出来的必须一直是「当时的形状」，
// 由 src/format/from-legacy.ts 换成现行的。改了 = test/format-legacy-guard.test.ts 红。
// 出处（c9c134c3）：Pt3 / PlaneParams = src/kernel/geom.ts；CurveParams = src/kernel/curves.ts；BrepSnapshot = src/kernel/kernel.ts；
//   Frame / Xform / WORLD_FRAME = src/scene/xform.ts；BodyKind = src/scene/body-kind.ts；UV_Q = src/scene/uv.ts；
//   emptyBrepSnapshot = `new Kernel().toBrep()`（空内核：coplanarTol = COPLANAR_TOL_DEFAULT = 10 * Q，Q = 1e-6）；
//   dropUnknownMarks / FILE_FACE_KNOWN / FILE_EDGE_KNOWN = src/mesh/mesh-doc.ts（FILE_EDGE_KNOWN = reserved-columns.ts EDGE_BYTE_KNOWN，当时 = 63）。
import type { MeshDoc } from "./document.ts";

export interface Pt3 { readonly x: number; readonly y: number; readonly z: number; }
export interface PlaneParams { readonly n: Pt3; readonly d: number; }
export interface CurveParams { center: Pt3; radius: number; normal: Pt3; xaxis: Pt3; segments: number }

/** 硬表面的存储态快照（当时的形状：边、面上的标记是两本「层」）。 */
export interface BrepSnapshot {
  readonly coplanarTol: number;
  readonly vertices: readonly Pt3[];
  readonly edges: readonly (readonly [number, number])[];
  readonly planes: readonly PlaneParams[];
  readonly faces: readonly { readonly plane: number; readonly outer: readonly number[]; readonly holes: readonly (readonly number[])[] }[];
  readonly edgeLayers?: Readonly<Record<string, readonly number[]>>;
  readonly faceLayers?: Readonly<Record<string, readonly number[]>>;
  readonly curves?: readonly { readonly edges: readonly number[]; readonly kind: "circle" | "arc" | "polyline"; readonly closed: boolean; readonly params?: CurveParams }[];
}

export type Xform = readonly [number, number, number, number, number, number, number, number, number, number, number, number];
export interface Frame { origin: Pt3; x: Pt3; y: Pt3; z: Pt3; }
export const WORLD_FRAME: Frame = { origin: { x: 0, y: 0, z: 0 }, x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } };

export type BodyKind = "brep" | "mesh" | "empty";

export const UV_Q = 1024;

/** 空物体那份几何快照：每次现造一份（不共用同一个对象）。 */
export const emptyBrepSnapshot = (): BrepSnapshot => ({ coplanarTol: 10 * 1e-6, vertices: [], edges: [], planes: [], faces: [] });

export const FILE_FACE_KNOWN = 1, FILE_EDGE_KNOWN = 63;
/** 网格体载荷里这一版不认识的标记位就地去掉，返回带着它们的面、边各几个（当时读的门口就这么做）。 */
export function dropUnknownMarks(d: MeshDoc): { faces: number; edges: number } {
  let faces = 0, edges = 0;
  for (let i = 0; i < d.faceFlags.length; i++) if (d.faceFlags[i] & ~FILE_FACE_KNOWN) { faces++; d.faceFlags[i] &= FILE_FACE_KNOWN; }
  for (let i = 0; i < d.edgeFlags.length; i++) if (d.edgeFlags[i] & ~FILE_EDGE_KNOWN) { edges++; d.edgeFlags[i] &= FILE_EDGE_KNOWN; }
  return { faces, edges };
}
