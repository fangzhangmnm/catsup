// src/freeform/ops/add-primitive.ts —— 新建基本体（mesh.add_primitive 的几何那一段）。算法只对着接口（../kernel/edit-mesh.ts）写。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十六刀「几何引擎收窄·上」）：从 src/freeform/commands.ts 原样搬来（形状、点的先后、面的环一个字没改）。
import type { EditMesh } from "../kernel/edit-mesh.ts";
import { cos, sin } from "../../utilities/exact-math/index.ts";

type Pt = { readonly x: number; readonly y: number; readonly z: number };
export type PrimitiveKind = "circle_loop" | "square_loop" | "box" | "cylinder" | "cone" | "sphere" | "plane";
export const KINDS: readonly PrimitiveKind[] = ["box", "plane", "cylinder", "cone", "sphere", "circle_loop", "square_loop"];
/** 平的（第三个尺寸不用给）：照老的 src/mesh/ops/primitives.ts isFlatPrimitive。 */
export const isFlat = (kind: PrimitiveKind): boolean => kind === "circle_loop" || kind === "square_loop" || kind === "plane";
/** 参数（胶水查过的）：落在哪（原点 o + 三根轴，米）、尺寸（米；平的第三个是 0）、一圈几段（3 到 1024）。 */
export interface PrimitiveArgs { readonly kind: PrimitiveKind; readonly frame: { readonly o: Pt; readonly x: Pt; readonly y: Pt; readonly z: Pt }; readonly size: readonly [number, number, number]; readonly segments: number }

/**
 * 基本体的形状（照老的 src/mesh/ops/primitives.ts addPrimitive 原样搬：点的先后、面的环、尺寸的意思、段数、原点在底面中心 / 球心、面朝外 / 朝 +z）。
 * 只算数：points = 米，x y z 一组一组；faces = 每张面的点（points 里第几个）；loops = 只有边的圈 / 框的边（点对）。
 */
function primitiveShape(kind: PrimitiveKind, f: PrimitiveArgs["frame"], size: readonly [number, number, number], segments: number) {
  const points: number[] = [], faces: number[][] = [], loops: [number, number][] = [];
  const V = (a: number, b: number, c: number): number => {
    points.push(f.o.x + f.x.x * a + f.y.x * b + f.z.x * c, f.o.y + f.x.y * a + f.y.y * b + f.z.y * c, f.o.z + f.x.z * a + f.y.z * b + f.z.z * c);
    return points.length / 3 - 1;
  };
  const F = (ring: number[]): void => { faces.push(ring); };
  const W = (ring: number[]): void => { for (let i = 0; i < ring.length; i++) loops.push([ring[i], ring[(i + 1) % ring.length]]); };
  const n = Math.max(3, Math.round(segments));
  const [s0, s1, s2] = size;
  if (kind === "circle_loop") W(Array.from({ length: n }, (_, i) => V(s0 * cos(2 * Math.PI * i / n), s1 * sin(2 * Math.PI * i / n), 0)));
  else if (kind === "square_loop") { const w = s0 / 2, d = s1 / 2; W([V(-w, -d, 0), V(w, -d, 0), V(w, d, 0), V(-w, d, 0)]); }
  else if (kind === "box") {
    const w = s0 / 2, d = s1 / 2, h = s2;
    const b = [V(-w, -d, 0), V(w, -d, 0), V(w, d, 0), V(-w, d, 0)], t = [V(-w, -d, h), V(w, -d, h), V(w, d, h), V(-w, d, h)];
    F([b[0], b[3], b[2], b[1]]); F([t[0], t[1], t[2], t[3]]);
    for (let i = 0; i < 4; i++) F([b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i]]);
  } else if (kind === "plane") {
    const w = s0 / 2, d = s1 / 2;
    F([V(-w, -d, 0), V(w, -d, 0), V(w, d, 0), V(-w, d, 0)]);
  } else if (kind === "cylinder" || kind === "cone") {
    const r = s0, h = s2, ring = (z: number): number[] => Array.from({ length: n }, (_, i) => V(r * cos(2 * Math.PI * i / n), r * sin(2 * Math.PI * i / n), z));
    const b = ring(0);
    F([...b].reverse());
    if (kind === "cylinder") { const t = ring(h); F(t); for (let i = 0; i < n; i++) F([b[i], b[(i + 1) % n], t[(i + 1) % n], t[i]]); }
    else { const apex = V(0, 0, h); for (let i = 0; i < n; i++) F([b[i], b[(i + 1) % n], apex]); }
  } else {
    const r = s0, rings = Math.max(2, Math.round(n / 2));
    const top = V(0, 0, r), bottom = V(0, 0, -r), lat: number[][] = [];
    for (let j = 1; j < rings; j++) { const phi = Math.PI * j / rings; lat.push(Array.from({ length: n }, (_, i) => V(r * sin(phi) * cos(2 * Math.PI * i / n), r * sin(phi) * sin(2 * Math.PI * i / n), r * cos(phi)))); }
    for (let i = 0; i < n; i++) F([top, lat[0][i], lat[0][(i + 1) % n]]);
    for (let j = 0; j + 1 < lat.length; j++) for (let i = 0; i < n; i++) F([lat[j][i], lat[j + 1][i], lat[j + 1][(i + 1) % n], lat[j][(i + 1) % n]]);
    const last = lat[lat.length - 1];
    for (let i = 0; i < n; i++) F([bottom, last[(i + 1) % n], last[i]]);
  }
  return { points, faces, loops };
}

/** 加点 + 建面（全是新长）；圈 / 框 = 加点 + 补边。交回新长出来的 { points, edges, faces }。 */
export function addPrimitive(m: EditMesh, a: PrimitiveArgs): { readonly points: number[]; readonly edges: number[]; readonly faces: number[] } {
  const shape = primitiveShape(a.kind, a.frame, a.size, a.segments);
  const pts = m.addPoints(shape.points);
  const built = m.buildFaces(shape.faces.map((r) => r.map((i) => pts[i])));
  const loose = m.addEdges(shape.loops.map(([i, j]) => [pts[i], pts[j]] as const));
  return { points: pts, edges: [...built.edges, ...loose.added], faces: built.faces };
}
