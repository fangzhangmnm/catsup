// test/brep-edge-merge.test.ts —— 硬表面「两条边并成一条」的口子（筑基第一步刀 2b，施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 3.4）。
// created 2026-11-16 by Claude Opus 5.5
// 一、三条并边的路各一例：焊点时另一头已有边（topology.absorbVertex）/ 容差打平并出平行重合（mergeVertex 的平行那一支）/ 切开时半段和已有的边重合（splitEdge 复用；
//     画线盖在已有的边上不走这条路——画的线不先成边，是挪点把一条边叠到另一条边上时才走）。
//     值照列的声明并：硬表面的边列都是「不一样就回缺省」，所以两条都有才留（统筹 11-16 裁定：五类都照声明，认了）。
// 二、守卫（守结构，不列现有那几处的名单）：随机操作链里每一步，被删掉的边只要它占的那一段被一条活着的边接走了——
//     ① 两头沿并点追到底都还活着、两头之间有一条活边；② 有一条活边和它共线叠着、一个整个落在另一个身上（它那一段量在两头现在的位置）——
//     那条活边的血缘（列的 mergeEdges 记下的 into ← from，传递）里必须有它。删的那一刻两头已经并成一个点的（塌成点）不算。
//     以后多出第四条并边的路、没经口子，这里红。
//     另外核：这一步里消失的边都经过拓扑层的两个删边原语（别的路删边 = 红）。守卫自己会不会漏，用两次故意弄坏口子的例子验。
// 三、展平第 ① 步并点落在一张活面的环上：现在抛「vertex N 不存在」，主分支也一样（不是 2b 引进来的）；记 todo、报统筹，不改结算机。
import { describe, it, eq, assert, todo } from "./runner.mjs";
import { Kernel } from "../src/kernel/kernel.ts";
import { PlanarGraph, type EdgeLineage } from "../src/kernel/topology.ts";
import { BrepColumns } from "../src/kernel/columns.ts";
import type { Pt3 } from "../src/kernel/geom.ts";

const P = (x: number, y: number, z = 0): Pt3 => ({ x, y, z });
const d3 = (p: Pt3, q: Pt3): number => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
const edgeAt = (k: Kernel, p: Pt3, q: Pt3): number | undefined => k.edges().find((e) => {
  const a = k.graph.pt(e.a), b = k.graph.pt(e.b);
  return (d3(a, p) < 1e-6 && d3(b, q) < 1e-6) || (d3(a, q) < 1e-6 && d3(b, p) < 1e-6);
})?.id;
const vertAt = (k: Kernel, p: Pt3): number => k.vertices().find((v) => d3(v, p) < 1e-9)!.id;
/** p 离线段 a–b 不超过 3 µm（结算机认「在段上」的同一个容差）。 */
const onSeg = (p: Pt3, a: Pt3, b: Pt3): boolean => {
  const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2;
  const t = L2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y) + (p.z - a.z) * (b.z - a.z)) / L2));
  return d3(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: a.z + t * (b.z - a.z) }) <= 3e-6;
};
const softAt =(k: Kernel, p: Pt3, q: Pt3): number => { const id = edgeAt(k, p, q); assert(id !== undefined, `(${p.x},${p.y},${p.z})–(${q.x},${q.y},${q.z}) 那条边应当在`); return +k.isSoft(id!); };

// —— 记录：这一步里谁并进了谁（列的口子）、谁被删了（拓扑层的两个删边原语）、点并到哪去了 ——
/** collapsed = 删的那一刻两头已经并成同一个点（并点时塌成点的边；之后那个点再并走 / 没了都不影响）。 */
interface Gone { readonly a: number; readonly b: number; readonly pa: Pt3; readonly pb: Pt3; readonly collapsed: boolean }
interface Rec { lin: Map<number, Set<number>>; gone: Map<number, Gone>; vmap: Map<number, number> }
type Patchable = Record<string, (...x: never[]) => unknown>;
function instrument(): { rec: Rec; reset(): void; restore(): void } {
  const GP = PlanarGraph.prototype as unknown as Patchable, CP = BrepColumns.prototype as unknown as Patchable;
  const rec: Rec = { lin: new Map(), gone: new Map(), vmap: new Map() };
  const saved = { mergeEdges: CP.mergeEdges, removeEdge: GP.removeEdge, removeEdgeKeepVerts: GP.removeEdgeKeepVerts, mergeVertex: GP.mergeVertex, absorbVertex: GP.absorbVertex };
  CP.mergeEdges = function (this: unknown, into: number, from: readonly number[]) {
    for (const f of from) if (f !== into) (rec.lin.get(into) ?? rec.lin.set(into, new Set()).get(into)!).add(f);
    return (saved.mergeEdges as (...x: unknown[]) => unknown).call(this, into, from);
  } as never;
  for (const m of ["removeEdge", "removeEdgeKeepVerts"] as const) GP[m] = function (this: PlanarGraph, id: number) {
    const e = this.edge(id);
    const chase = (v: number): number => { let x = v; for (let i = 0; i < 64 && rec.vmap.has(x); i++) x = rec.vmap.get(x)!; return x; };
    rec.gone.set(id, { a: e.a, b: e.b, pa: this.pt(e.a), pb: this.pt(e.b), collapsed: chase(e.a) === chase(e.b) });
    return (saved[m] as (...x: unknown[]) => unknown).call(this, id);
  } as never;
  for (const m of ["mergeVertex", "absorbVertex"] as const) GP[m] = function (this: PlanarGraph, from: number, to: number) {
    if (from !== to) rec.vmap.set(from, to);
    return (saved[m] as (...x: unknown[]) => unknown).call(this, from, to);
  } as never;
  return {
    rec,
    reset() { rec.lin.clear(); rec.gone.clear(); rec.vmap.clear(); },
    restore() { CP.mergeEdges = saved.mergeEdges; GP.removeEdge = saved.removeEdge; GP.removeEdgeKeepVerts = saved.removeEdgeKeepVerts; GP.mergeVertex = saved.mergeVertex; GP.absorbVertex = saved.absorbVertex; },
  };
}

/** 一步做完之后查：被接走的边都在接手那条边的血缘里；消失的边都经过删边原语。返回违规（人话）。 */
function audit(before: Kernel, after: Kernel, rec: Rec): string[] {
  const g = after.graph, bad: string[] = [];
  const resolve = (v: number): number | null => { let x = v; for (let i = 0; i < 64 && rec.vmap.has(x); i++) x = rec.vmap.get(x)!; return g.hasVertex(x) ? x : null; };
  const ancestry = (live: number): Set<number> => {
    const out = new Set<number>(), stack = [live];
    while (stack.length) for (const f of rec.lin.get(stack.pop()!) ?? []) if (!out.has(f)) { out.add(f); stack.push(f); }
    return out;
  };
  for (const [id, e] of rec.gone) {
    if (g.hasEdge(id)) continue;
    const takers = new Set<number>();
    const A = resolve(e.a), B = resolve(e.b);
    if (e.collapsed || (A !== null && A === B)) continue;   // 两头并成了一个点 = 塌成点删掉的，没有一段可接
    if (A !== null && B !== null) { const L = g.edgeBetween(A, B); if (L !== undefined) takers.add(L); }
    // ② 一条活边和它共线叠着、一个整个落在另一个身上 = 接走了它的一截或者整段（切开复用、并点后重合落在中间、溶掉中间点并出的长边都在这里）
    //    它那一段量在两头现在的位置（点被并走 = 跟着去新地方；没了 = 留在删的那一刻的位置）
    const pa = A !== null ? g.pt(A) : e.pa, pb = B !== null ? g.pt(B) : e.pb;
    for (const L of g.edgesNear(pa, pb)) {
      if (L.id === id) continue;
      const la = g.pt(L.a), lb = g.pt(L.b);
      if ((onSeg(la, pa, pb) && onSeg(lb, pa, pb)) || (onSeg(pa, la, lb) && onSeg(pb, la, lb))) takers.add(L.id);
    }
    for (const L of takers) if (!ancestry(L).has(id)) bad.push(`边 ${id} 的那一段被活边 ${L} 接走了，可是 ${L} 的血缘里没有它（没经过并边的口子）`);
  }
  // 消失的边都经过删边原语：这一步之前活着的 + 这一步新铸的
  const ids = [...before.edges().map((e) => e.id)];
  for (let id = before.graph.nextEdgeId; id < g.nextEdgeId; id++) ids.push(id);
  for (const id of ids) if (!g.hasEdge(id) && !rec.gone.has(id)) bad.push(`边 ${id} 没了，可是没经过 removeEdge / removeEdgeKeepVerts`);
  return bad;
}

// —— 随机操作（轴对齐 mm 格；和 2b 的对拍同一套，去掉写文件那几样）——
const rng = (seed: number) => { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const mm = (v: number): number => Math.round(v * 1000) / 1000;
type Seg = [Pt3, Pt3];
const rect = (x0: number, y0: number, x1: number, y1: number, z: number): Seg[] => { const a = P(x0, y0, z), b = P(x1, y0, z), c = P(x1, y1, z), d = P(x0, y1, z); return [[a, b], [b, c], [c, d], [d, a]]; };
const circle = (cx: number, cy: number, r: number, z: number, n = 12) => {
  const pt = (i: number) => P(mm(cx + r * Math.cos((2 * Math.PI * i) / n)), mm(cy + r * Math.sin((2 * Math.PI * i) / n)), z);
  const segs: Seg[] = []; for (let i = 0; i < n; i++) segs.push([pt(i), pt(i + 1)]);
  return { segs, spec: { kind: "circle" as const, closed: true, params: { center: P(cx, cy, z), radius: r, normal: P(0, 0, 1), xaxis: P(1, 0, 0), segments: n } } };
};
const BASES: Record<string, () => Kernel> = {
  box: () => { const k = new Kernel(); k.addEdges(rect(0, 0, 1, 1, 0)); k.pushPull(k.faces()[0].id, 1); return k; },
  cyl: () => { const k = new Kernel(); const c = circle(0, 0, 1, 0); k.addEdges(c.segs, { curve: c.spec }); k.pushPull(k.faces()[0].id, 1.5); return k; },
  twoBox: () => { const k = new Kernel(); k.addEdges(rect(0, 0, 1, 1, 0)); k.addEdges(rect(1, 0, 2, 1, 0)); for (const f of [...k.faces()]) if (k.face(f.id)) k.pushPull(f.id, 1); return k; },
  slab: () => { const k = new Kernel(); k.addEdges(rect(0, 0, 3, 2, 0)); k.addEdges([[P(1, 0, 0), P(1, 2, 0)], [P(2, 0, 0), P(2, 2, 0)]]); return k; },
};
const OPS = ["rect", "rect", "circle", "pp", "pp", "pp", "erase", "mark", "mark", "hide", "move", "dissolve", "weld", "explode", "eraseFace", "absorb", "crease", "weldV", "weldV", "nearV", "nearV", "foldV", "foldV"] as const;
const LAY = ["soft", "smooth", "hide_edge", "fold"];
/** 在 c 上做一步随机操作；不适用返回 false。抛错照抛（调用方当这一步没做）。 */
function step(c: Kernel, r: () => number): boolean {
  const pick = <T>(xs: readonly T[]): T | undefined => (xs.length ? xs[Math.floor(r() * xs.length)] : undefined);
  const op = OPS[Math.floor(r() * OPS.length)], f = pick(c.faces()), e = pick(c.edges()), v = pick(c.vertices());
  const g = c.graph;
  if (op === "rect") { const x = mm(r() * 2), y = mm(r() * 2), z = pick([0, 1, 0.5])!, w = mm(0.2 + r()), dd = mm(0.2 + r()), lay = pick([null, null, "soft", "hide_edge", "smooth"])!; c.addEdges(rect(x, y, mm(x + w), mm(y + dd), z), lay ? { layers: [lay] } : undefined); }
  else if (op === "circle") { const cc = circle(mm(r() * 2), mm(r() * 2), mm(0.2 + r() * 0.5), pick([0, 1])!); c.addEdges(cc.segs, { curve: cc.spec }); }
  else if (op === "pp" && f) c.pushPull(f.id, mm((r() - 0.35) * 1.2));
  else if (op === "erase" && e) c.eraseEdges([e.id]);
  else if (op === "mark") { const es = c.edges(); c.setEdgeFlag(pick(LAY)!, [pick(es), pick(es), pick(es)].filter(Boolean).map((x) => x!.id), r() < 0.75); }
  else if (op === "hide" && f) c.setFaceHidden([f.id], r() < 0.7);
  else if (op === "move" && v) c.moveVertices([{ id: v.id, to: P(v.x, v.y, mm(v.z + (r() < 0.5 ? 0.25 : -0.25))) }]);
  else if (op === "crease" && v) c.moveVertices([{ id: v.id, to: P(mm(v.x + 0.2), v.y, mm(v.z + 0.15)) }], { creaseLayers: pick([["soft", "smooth"], ["fold"], ["soft"]])! });
  else if (op === "dissolve" && v) c.dissolveVertices([v.id]);
  else if (op === "weld" && e) { const nb = [...g.vertex(e.b).edges].find((x) => x !== e.id); if (nb === undefined) return false; c.weldEdges([e.id, nb]); }
  else if (op === "explode") { const cv = pick(c.curves()); if (!cv) return false; c.explodeCurves([cv.id]); }
  else if (op === "eraseFace" && f) c.eraseFaces([f.id]);
  else if (op === "weldV" && v) { const u = pick(c.vertices().filter((x) => x.id !== v.id)); if (!u) return false; c.moveVertices([{ id: v.id, to: P(u.x, u.y, u.z) }]); }
  else if (op === "nearV" && v) {
    const nb = [...g.vertex(v.id).edges].map((x) => g.otherEnd(g.edge(x), v.id));
    const u = pick(c.vertices().filter((x) => x.id !== v.id && (nb.length === 0 || r() < 0.5 || [...g.vertex(x.id).edges].some((y) => nb.includes(g.otherEnd(g.edge(y), x.id))))));
    if (!u) return false;
    const ax = Math.floor(r() * 3), dd = 8e-6;
    c.moveVertices([{ id: v.id, to: P(u.x + (ax === 0 ? dd : 0), u.y + (ax === 1 ? dd : 0), u.z + (ax === 2 ? dd : 0)) }]);
  }
  else if (op === "foldV" && v) {
    const opts: [number, number][] = [];
    for (const x of g.vertex(v.id).edges) { const a = g.otherEnd(g.edge(x), v.id); for (const y of g.vertex(a).edges) { const b = g.otherEnd(g.edge(y), a); if (b !== v.id) opts.push([a, b]); } }
    const ab = pick(opts); if (!ab) return false;
    const pa = g.pt(ab[0]), pb = g.pt(ab[1]);
    c.moveVertices([{ id: v.id, to: P(mm((pa.x + pb.x) / 2), mm((pa.y + pb.y) / 2), mm((pa.z + pb.z) / 2)) }]);
  }
  else if (op === "absorb") { const x = mm(3 + r()), y = mm(r()), ring = [P(x, y, 0), P(mm(x + 0.5), y, 0), P(mm(x + 0.5), mm(y + 0.5), 0), P(x, mm(y + 0.5), 0)]; const lay = pick([null, "soft", "hide_edge"])!; c.absorb([[ring]], [], lay ? { edgeSegs: { [lay]: [{ a: ring[0], b: ring[1] }] } } : undefined); }
  else return false;
  return true;
}

/** 在一个场景上跑一步、立刻审；lineage 可以换成故意弄坏的（守卫自检用）。 */
function auditedStep(k: Kernel, act: (c: Kernel) => void, breakLineage?: (h: EdgeLineage) => EdgeLineage): { c: Kernel; bad: string[] } {
  const ins = instrument();
  try {
    const c = k.clone();
    if (breakLineage) c.graph.lineage = breakLineage(c.graph.lineage!);
    ins.reset();
    act(c);
    return { c, bad: audit(k, c, ins.rec) };
  } finally { ins.restore(); }
}

describe("硬表面并边的口子：三条路各一例，值照列的声明并（刀 2b）", () => {
  it("焊点时另一头已有边：标记在搬过来的 / 原来的 / 两条都有 / 都没有 → 只有两条都有才留", () => {
    for (const [moved, orig] of [[1, 0], [0, 1], [1, 1], [0, 0]]) {
      const k = new Kernel();
      const u = P(0, 0), v = P(1, 0), o = P(0.5, 1);
      k.addEdges([[u, o]]); k.addEdges([[v, o]]);
      if (orig) k.setEdgeFlag("soft", [edgeAt(k, u, o)!], true);
      if (moved) k.setEdgeFlag("soft", [edgeAt(k, v, o)!], true);
      const { c, bad } = auditedStep(k, (c) => c.moveVertices([{ id: vertAt(c, v), to: u }]));
      eq(bad.length, 0, bad.join("; "));
      eq(c.edges().length, 1, "焊完剩一条边");
      eq(softAt(c, u, o), moved & orig, `搬过来的 ${moved} / 原来的 ${orig}`);
    }
  });
  it("容差打平并出平行重合的边（一条线挪到面边上方 8 µm）：两条都有才留", () => {
    for (const [oldS, newS] of [[1, 1], [1, 0], [0, 1], [0, 0]]) {
      const k = new Kernel();
      k.addEdges(rect(0, 0, 1, 1, 0));
      k.addEdges([[P(0, 5), P(1, 5)]]);
      if (oldS) k.setEdgeFlag("soft", [edgeAt(k, P(0, 0), P(1, 0))!], true);
      if (newS) k.setEdgeFlag("soft", [edgeAt(k, P(0, 5), P(1, 5))!], true);
      const GP = PlanarGraph.prototype as unknown as Patchable, mv = GP.mergeVertex;
      let fused = 0;
      const { c, bad } = auditedStep(k, (c) => {
        GP.mergeVertex = function (this: PlanarGraph, from: number, to: number) { if (this.hasVertex(from)) for (const eid of this.vertex(from).edges) { const o = this.otherEnd(this.edge(eid), from); if (o !== to && this.edgeBetween(o, to) !== undefined) fused++; } return (mv as (...x: unknown[]) => unknown).call(this, from, to); } as never;
        try { c.moveVertices([{ id: vertAt(c, P(0, 5)), to: P(0, 0, 8e-6) }, { id: vertAt(c, P(1, 5)), to: P(1, 0, 8e-6) }]); } finally { GP.mergeVertex = mv; }
      });
      assert(fused > 0, "走的是合并点的平行重合那一支");
      eq(bad.length, 0, bad.join("; "));
      eq(c.faces().length, 1); eq(c.edges().length, 4);
      eq(softAt(c, P(0, 0), P(1, 0)), oldS & newS, `原来的 ${oldS} / 挪过来的 ${newS}`);
    }
  });
  it("切开时半段落在已有的边上（点挪到别的边中间、它的一条边和那条边的一半重合）：重合那一段两条都有才留，另一半照抄", () => {
    // a–b 一条边；v 带两条边（a–v、v–c），把 v 挪到 a–b 正中间：拆 a–b 时前一半正好是 a–v，复用它（切开复用那条路）。
    // v 上还挂着 v–c，挪完是三条边的点，不会被溶掉，看得到两半各自的值。
    for (const [ab, av] of [[1, 0], [0, 1], [1, 1], [0, 0]]) {
      const k = new Kernel();
      k.addEdges([[P(0, 0), P(2, 0)]]); k.addEdges([[P(0, 0), P(1, 1)], [P(1, 1), P(1, 2)]]);
      if (ab) k.setEdgeFlag("soft", [edgeAt(k, P(0, 0), P(2, 0))!], true);
      if (av) k.setEdgeFlag("soft", [edgeAt(k, P(0, 0), P(1, 1))!], true);
      let fusedSeen = 0;
      const { c, bad } = auditedStep(k, (c) => c.moveVertices([{ id: vertAt(c, P(1, 1)), to: P(1, 0) }]), (h) => ({ ...h, split: (p, ch, fused) => { fusedSeen += fused.size; h.split(p, ch, fused); } }));
      assert(fusedSeen > 0, "走的是切开复用那条路");
      eq(bad.length, 0, bad.join("; "));
      eq(softAt(c, P(0, 0), P(1, 0)), ab & av, `重合那一段：a–b ${ab} / a–v ${av}`);
      eq(softAt(c, P(1, 0), P(2, 0)), ab, "另一半照抄 a–b");
    }
  });
  todo("展平第 ① 步并点落在一张活面的环上：现在抛「vertex N 不存在」（主分支也一样；2026-11-16 报统筹，不在 2b 改结算机）");
});

describe("守卫：被接走的边都经过并边的口子（随机操作链，守结构不列名单）", () => {
  it("守卫自己会红：故意让焊点不经口子 / 切开复用不报，都抓得到", () => {
    const k = new Kernel();
    k.addEdges([[P(0, 0), P(0.5, 1)]]); k.addEdges([[P(1, 0), P(0.5, 1)]]);
    const w = auditedStep(k, (c) => c.moveVertices([{ id: vertAt(c, P(1, 0)), to: P(0, 0) }]), (h) => ({ ...h, fuse: () => {} }));
    assert(w.bad.length > 0, "焊点的口子被拆掉，守卫应当红");
    const k2 = new Kernel();
    k2.addEdges([[P(0, 0), P(2, 0)]]); k2.addEdges([[P(0, 0), P(1, 1)], [P(1, 1), P(1, 2)]]);
    const s = auditedStep(k2, (c) => c.moveVertices([{ id: vertAt(c, P(1, 1)), to: P(1, 0) }]), (h) => ({ ...h, split: (p, ch, fused) => h.split(p, ch.filter((x) => !fused.has(x)), new Set()) }));
    assert(s.bad.length > 0, "切开复用不报给口子，守卫应当红");
  });
  it("4 个底子 × 6 个种子 × 20 步：每一步都没有绕过口子的并边", () => {
    const bad: string[] = [];
    let done = 0;
    for (const base of Object.keys(BASES)) for (let seed = 1; seed <= 6; seed++) {
      let k = BASES[base]();
      const r = rng(seed * 7919 + base.length * 131);
      for (let i = 0; i < 20; i++) {
        let ok = false, res: { c: Kernel; bad: string[] } | null = null;
        try { res = auditedStep(k, (c) => { ok = step(c, r); }); } catch { continue; }   // 合法拒绝（守恒断言 / 焊接不成链）= 这一步没做
        if (!ok) continue;
        done++;
        for (const b of res.bad) bad.push(`${base}#${seed} 第 ${i} 步：${b}`);
        k = res.c;
      }
    }
    assert(done > 300, `做成的步数太少（${done}），随机操作没走起来`);
    eq(bad.length, 0, bad.slice(0, 5).join("\n"));
  });
});
