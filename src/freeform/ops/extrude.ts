// src/freeform/ops/extrude.ts —— 挤出：选的面 / 边 / 点复制一份，原来的边界和复制出来的边界之间连一圈四边形，单独的点连一条线。不挪：挪归命令（offset / along）。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 12 件，user 11-28「挤出、插入、倒角在新的底层动作上重写」）。算法只对着接口（../kernel/edit-mesh.ts）写。
// 照 Blender 4.5 的 bmo_extrude_face_region_exec（source/blender/bmesh/operators/bmo_extrude.cc）一段一段搬，段落和那边对齐：
//   ① 输入 = 面、边、点；和 editmesh 交给它的一样「冲刷」过：面带上它的边和点，边带上它的两头（EXT_INPUT）。
//   ② 原来的要不要删（delorig）：输入的边里只要有一条挨着输入以外的面 = 删；输入的边的面全在输入里、而且不止一张 = 这条边是里面的边（EXT_DEL）。
//   ③ 复制（bmo_duplicate）：点 → copyPoints；面 → 照着原面建在新点上；边 → 补上新点之间的边（照抄原来的边）。
//      边界（duplicate 的 boundary_map）= 输入里、输入的面在它上面不到两张的边：每条长一张四边形 [e.v1 e.v2 e_new.v2 e_new.v1]，照着「例子面」，绕向照 Blender 的 edge_normal_flip。
//      单独的点（isovert_map：输入里、不在任何输入的边上的点）= 新点和老点连一条边。
//   ④ delorig = 删原来的面、里面的边，没人用了的点跟着删（Blender 的 delete DEL_ONLYTAGGED）；不删 = 原来的面翻过来当底（Blender：「if not delorig, reverse loops of original face」），挤一块孤零零的面得一个封闭的盒子。
// 和 Blender 不一样的地方：
//   · 例子面（新面的属性从哪抄）：Blender 用 e_new->l->f（复制出来的那张）/ e->l->f（第一个挨着的面）；这里照着它的原面 / 行号最小的那张挨着的面——复制出来的面和原面一样，「第一个」在 Blender 里是半边结构的先后，我们没有，取行号最小的。
//   · 要删的点：Blender 按「这个点的边、面全在输入里」标；这里删完面和里面的边以后，给的点里没人用的才删（dropUnused）——Blender 那样标会把破口那一圈的点也标上，删点会连着边一起删，这里不照抄。
//   · 没搬：use_keep_orig、use_normal_flip、use_dissolve_ortho_edges、use_select_history（编辑器的挤出都不开）；选区归命令那一层（胶水）。
import type { EditMesh, FaceHow } from "../kernel/edit-mesh.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

export interface ExtrudeInput { readonly faces: readonly number[]; readonly edges: readonly number[]; readonly points: readonly number[] }
export interface ExtrudeResult {
  /** 被复制的点（照冲刷的先后）和它们各自的新点，一一对上。 */
  readonly sources: readonly number[];
  readonly copies: readonly number[];
  /** 复制出来的面（照给的面的先后）、复制出来的边（照冲刷后的边的先后）、边界上长出来的四边形、单独的点连出来的线。 */
  readonly faces: readonly number[];
  readonly edges: readonly number[];
  readonly sides: readonly number[];
  readonly wires: readonly number[];
  /** 原来的删了没有（Blender 的 delorig）。没删 = 原来的面翻过来当底。 */
  readonly deletedOriginal: boolean;
}

/** 这张面上 p 之后是不是 q（绕向）。 */
function goesTo(A: EditMesh, f: number, p: number, q: number): boolean {
  const r = A.ringPoints(f), i = r.indexOf(p);
  return i >= 0 && r[(i + 1) % r.length] === q;
}

/** 挤出（区域）= bmo_extrude_face_region_exec。面、边、点不是活的、给了两遍 = 命令那一层查（这里不再查）。 */
export function extrudeRegion(A: EditMesh, input: ExtrudeInput): ExtrudeResult {
  // ① 冲刷：面 → 边、点；边 → 点（先后 = 给的先后，第一次见到的位置）
  const faceSet = new Set(input.faces);
  const edges: number[] = [], edgeSeen = new Set<number>();
  const addE = (e: number): void => { if (!edgeSeen.has(e)) { edgeSeen.add(e); edges.push(e); } };
  for (const f of input.faces) for (const c of A.ringCorners(f)) addE(A.cornerEdge(c));
  for (const e of input.edges) addE(e);
  const sources: number[] = [], pointSeen = new Set<number>();
  const addP = (p: number): void => { if (!pointSeen.has(p)) { pointSeen.add(p); sources.push(p); } };
  for (const f of input.faces) for (const p of A.ringPoints(f)) addP(p);
  for (const e of edges) { const [a, b] = A.edgePoints(e); addP(a); addP(b); }
  for (const p of input.points) addP(p);

  // ② delorig、里面的边（EXT_DEL）、边界（rlen < 2）和每条边界的四边形怎么绕、照着谁
  let delorig = false;
  const innerEdges: number[] = [], onEdge = new Set<number>();
  const sides: { readonly a: number; readonly b: number; readonly example: number }[] = [];
  for (const e of edges) {
    const [p, q] = A.edgePoints(e);
    onEdge.add(p); onEdge.add(q);
    const fs = A.facesOnPair(p, q).sort((x, y) => x - y), inR = fs.filter((f) => faceSet.has(f));
    if (fs.some((f) => !faceSet.has(f))) delorig = true;
    else if (fs.length >= 2) innerEdges.push(e);
    if (inR.length >= 2) continue;
    // edge_normal_flip：有输入的面 = 新面在这条边上和它反着走（它 a → b，四边形 [a b b' a'] 在复制出来的那条边上走 b' → a'）；
    //   只有输入以外的面 = 在原来那条边上和它反着走（它 a → b，四边形 [b a a' b']）；一张面都没有 = 照边自己写的先后
    if (inR.length === 1) { const f = inR[0], fwd = goesTo(A, f, p, q); sides.push({ a: fwd ? p : q, b: fwd ? q : p, example: f }); }
    else if (fs.length) { const f = fs[0], fwd = goesTo(A, f, p, q); sides.push({ a: fwd ? q : p, b: fwd ? p : q, example: f }); }
    else sides.push({ a: p, b: q, example: -1 });
  }

  // ③ 复制：点、面（照着原面）、边（补上新点之间的；照抄原来的边由 copyPoints 推）
  const copies = A.copyPoints(sources), copyOf = new Map(sources.map((p, i) => [p, copies[i]] as const));
  const m = (p: number): number => copyOf.get(p)!;
  const faces = A.buildFaces(input.faces.map((f) => A.ringPoints(f).map(m)), input.faces.map((f): FaceHow => ({ from: f }))).faces;
  const dupEdges = A.addEdges(edges.map((e) => { const [a, b] = A.edgePoints(e); return [m(a), m(b)] as const; })).rows;
  const sideFaces = A.buildFaces(sides.map((s) => [s.a, s.b, m(s.b), m(s.a)]), sides.map((s) => (s.example >= 0 ? { from: s.example } : undefined))).faces;
  const iso = input.points.filter((p) => !onEdge.has(p));
  const wires = iso.length ? A.addEdges(iso.map((p) => [p, m(p)] as const)).rows : [];

  // ④ 原来的：删（面、里面的边、没人用了的点）或者翻过来当底
  if (delorig) {
    if (input.faces.length) A.deleteFaces(input.faces);
    A.dropUnused(sources, innerEdges);
  } else if (input.faces.length) A.flipFaces(input.faces);
  return { sources, copies, faces, edges: dupEdges, sides: sideFaces, wires, deletedOriginal: delorig };
}

type V3 = [number, number, number];
const ZUP: V3 = [0, 0, 1];
/** 一张面的 Newell 法向（没归一；算法只经接口，同 inset.ts / make-face.ts）。 */
function newell(A: EditMesh, f: number): V3 {
  const P = A.ringPoints(f).map((p) => A.pointAt(p)), n: V3 = [0, 0, 0];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return n;
}
const unit = (v: V3): V3 | null => { const l = hypot(v[0], v[1], v[2]); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
const addTo = (acc: Map<number, V3>, p: number, d: readonly number[]): void => { const a = acc.get(p) ?? [0, 0, 0]; acc.set(p, [a[0] + d[0], a[1] + d[1], a[2] + d[2]]); };

/**
 * 每个被挤的点往哪「垂直」走（本地、单位长）：挤之前按原来的样子算。这不是 Blender 的（Blender 的 E 是挤完平移；沿法向是另一个操作 shrink / fatten），
 * 是老页面挤出手柄中心那一种拖法的读法（user 10-27「默认垂直」，10-28 晚改成手柄中心）原样搬来：
 *   有面 = 这个点所在的输入面的法向之和；只有边 = 每条输入边两侧面的法向平均、加到它的两头；只有点 = 连着它的面的法向之和。没有面、抵消了 = 本地 +Z。
 */
export function extrudeDirections(A: EditMesh, input: ExtrudeInput): Map<number, readonly number[]> {
  const acc = new Map<number, V3>();
  if (input.faces.length) for (const f of input.faces) { const n = unit(newell(A, f)) ?? [0, 0, 0]; for (const p of A.ringPoints(f)) addTo(acc, p, n); }
  else if (input.edges.length) for (const e of input.edges) {
    const [a, b] = A.edgePoints(e), s: V3 = [0, 0, 0];
    for (const f of A.facesOnPair(a, b)) { const n = unit(newell(A, f)) ?? [0, 0, 0]; s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; }
    const n = unit(s) ?? [0, 0, 0];
    addTo(acc, a, n); addTo(acc, b, n);
  }
  for (const p of input.points) if (!acc.has(p)) {
    const s: V3 = [0, 0, 0];
    for (const f of A.facesOfPoint(p)) { const n = unit(newell(A, f)) ?? [0, 0, 0]; s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; }
    acc.set(p, s);
  }
  const out = new Map<number, readonly number[]>();
  for (const [p, d] of acc) out.set(p, unit(d) ?? ZUP);
  return out;
}
