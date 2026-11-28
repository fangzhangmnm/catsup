// src/freeform/ops/select-more.ts —— 扩选 / 缩选（Blender 的 Select More / Less）。只读网格，交回新的选区，不写。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 14 件剩下的「扩选」；user 11-28「catsup: 加上选成环、扩选、软选择」）。
// 照 Blender 4.5.0：bmo_utils.cc 的 bmo_region_extend_expand / _contract（源码在 ~/jupyter/third-party/blender-source/delete-cleanup/bmo_utils.cc），
//   editmesh_utils.cc 的 EDBM_select_more / EDBM_select_less（选的模式是面 = 按面算；不然按点算；use_face_step 默认开）。
// 我们和 Blender 不一样的一处（结构上的）：Blender 的选中点线面是联动的（选了面它的边和点也算选中，按选择模式冲刷），
//   我们点、边、面三列各记各的。所以三种各自照 Blender 那一种选择模式算一遍：
//   · 选着的点 = Blender 的点模式：边 = 两头都选着、面 = 一圈点都选着，算完只留点；
//   · 选着的边 = Blender 的边模式：点 = 选着的边的两头、面 = 一圈边都选着，算完只留边；
//   · 选着的面 = Blender 的面模式（use_faces）。
//   Blender 只有一种模式时这和它一模一样；我们三种同时有时，各算各的、互不影响。
// 没有「藏起来」（我们的网格还没有这个功能），Blender 跳过藏着的那几处不用。
import type { MeshView } from "../kernel/edit-mesh.ts";

export interface SelSets { readonly points: ReadonlySet<number>; readonly edges: ReadonlySet<number>; readonly faces: ReadonlySet<number> }
interface Flags { points: Set<number>; edges: Set<number>; faces: Set<number> }
const blank = (): Flags => ({ points: new Set(), edges: new Set(), faces: new Set() });

const otherVert = (m: MeshView, e: number, v: number): number => { const [a, b] = m.edgePoints(e); return a === v ? b : a; };
const facesOfEdge = (m: MeshView, e: number): number[] => { const [a, b] = m.edgePoints(e); return m.facesOnPair(a, b); };
const isWire = (m: MeshView, e: number) => facesOfEdge(m, e).length === 0;

/** bmo_region_extend：orig = SEL_ORIG（输入的 geom）；交回 SEL_FLAG（geom.out）。 */
function regionExtend(m: MeshView, orig: SelSets, contract: boolean, useFaces: boolean, faceStep: boolean): Flags {
  const out = blank();
  const flushFace = (f: number) => { out.faces.add(f); for (const c of m.ringCorners(f)) { out.edges.add(m.cornerEdge(c)); out.points.add(m.cornerPoint(c)); } };
  if (!contract) {
    if (!useFaces) {
      for (const v of orig.points) {
        if (!m.pointAlive(v)) continue;
        if (!m.edgesOfPoint(v).some((e) => !orig.edges.has(e))) continue;   // 这个点的边都在原来的选区里 = 里面的点，不往外长
        if (!faceStep) {
          for (const e of m.edgesOfPoint(v)) if (!out.edges.has(e)) { out.edges.add(e); out.points.add(otherVert(m, e, v)); }
        } else {
          for (const f of m.facesOfPoint(v)) if (!out.faces.has(f)) flushFace(f);
          for (const e of m.edgesOfPoint(v)) if (isWire(m, e) && !out.edges.has(e)) { out.edges.add(e); out.points.add(otherVert(m, e, v)); }   // 隔着面走时的裸线
        }
      }
    } else {
      for (const f of orig.faces) {
        if (!m.faceAlive(f)) continue;
        for (const c of m.ringCorners(f)) {
          const around = faceStep ? m.facesOfPoint(m.cornerPoint(c)) : facesOfEdge(m, m.cornerEdge(c));
          for (const g of around) if (!orig.faces.has(g)) out.faces.add(g);
        }
      }
    }
  } else {
    if (!useFaces) {
      for (const v of orig.points) {
        if (!m.pointAlive(v)) continue;
        let found = false;
        if (!faceStep) found = m.edgesOfPoint(v).some((e) => !orig.edges.has(e));
        else {
          found = m.facesOfPoint(v).some((f) => !orig.faces.has(f));
          if (!found) found = m.edgesOfPoint(v).some((e) => isWire(m, e) && !orig.edges.has(e));
        }
        if (found) { out.points.add(v); for (const e of m.edgesOfPoint(v)) out.edges.add(e); }
      }
    } else {
      for (const f of orig.faces) {
        if (!m.faceAlive(f)) continue;
        for (const c of m.ringCorners(f)) {
          const around = faceStep ? m.facesOfPoint(m.cornerPoint(c)) : facesOfEdge(m, m.cornerEdge(c));
          if (around.some((g) => !orig.faces.has(g))) out.faces.add(f);
        }
      }
    }
  }
  return out;
}

/** 点模式下 Blender 看到的选区：点 = 选着的点；边 = 两头都选着；面 = 一圈点都选着。 */
function fromPoints(m: MeshView, pts: ReadonlySet<number>): SelSets {
  const edges = new Set<number>(), faces = new Set<number>();
  for (const v of pts) {
    if (!m.pointAlive(v)) continue;
    for (const e of m.edgesOfPoint(v)) if (pts.has(otherVert(m, e, v))) edges.add(e);
    for (const f of m.facesOfPoint(v)) if (m.ringPoints(f).every((p) => pts.has(p))) faces.add(f);
  }
  return { points: pts, edges, faces };
}
/** 边模式下 Blender 看到的选区：边 = 选着的边；点 = 它们的两头；面 = 一圈边都选着。 */
function fromEdges(m: MeshView, es: ReadonlySet<number>): SelSets {
  const points = new Set<number>(), faces = new Set<number>();
  for (const e of es) {
    if (!m.edgeAlive(e)) continue;
    for (const v of m.edgePoints(e)) points.add(v);
    for (const f of facesOfEdge(m, e)) if (m.ringCorners(f).every((c) => es.has(m.cornerEdge(c)))) faces.add(f);
  }
  return { points, edges: es, faces };
}

/** 扩一圈（more = true）或缩一圈（false）。三种各算各的（见文件头）；faceStep = Blender 的 use_face_step（默认开：隔着共点的面走，关 = 隔着边走）。
 *  交回三种新的选区（只含活着的行，升序）。 */
export function selectMoreLess(m: MeshView, sel: SelSets, more: boolean, faceStep = true): { points: number[]; edges: number[]; faces: number[] } {
  const live = (s: ReadonlySet<number>, alive: (x: number) => boolean) => new Set([...s].filter(alive));
  const P = live(sel.points, (x) => m.pointAlive(x)), E = live(sel.edges, (x) => m.edgeAlive(x)), F = live(sel.faces, (x) => m.faceAlive(x));
  const apply = (base: Set<number>, got: Set<number>): number[] => {
    const s = new Set(base);
    for (const x of got) if (more) s.add(x); else s.delete(x);
    return [...s].sort((a, b) => a - b);
  };
  return {
    points: P.size ? apply(P, regionExtend(m, fromPoints(m, P), !more, false, faceStep).points) : [],
    edges: E.size ? apply(E, regionExtend(m, fromEdges(m, E), !more, false, faceStep).edges) : [],
    faces: F.size ? apply(F, regionExtend(m, { points: new Set(), edges: new Set(), faces: F }, !more, true, faceStep).faces) : [],
  };
}
