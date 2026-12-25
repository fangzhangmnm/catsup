// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 36 刀。
// 来源用表上有向边的绕数。各圈在并点时怎样临时接起来，不参与区的归属。
import { CommandCanceled } from "../api/index.ts";
import type { PlanarBrepRead } from "./base.ts";
import type { Candidates, Edits } from "./settle-types.ts";
import type { LineTrace } from "./line-trace.ts";
import { bestPlane, deviation, planeOrder, type Surface } from "./region-plane.ts";
import { coverage, edgeOf, regions, start, type Graph } from "./region-graph.ts";
import { affected, patches, seekGrowth, type Patch } from "./region-search.ts";
import { writeRegions } from "./region-write.ts";
import { boundary, identity, ringKey, sequence, sourceOrder, type Boundary, type Result } from "./region-boundary.ts";

function components() {
  const parent = new Map<number, number>();
  const root = (p: number) => {
    let q = p;
    while (parent.has(q)) q = parent.get(q)!;
    while (p !== q) { const t = parent.get(p)!; parent.set(p, q); p = t; }
    return q;
  };
  const join = (a: number, b: number) => {
    a = root(a); b = root(b);
    if (a !== b) parent.set(a, b);
  };
  return { root, join };
}

/** 擦公共边成批选平面，不能靠相邻两两在 τ 内把一长排面带走。不同方向的墙各自开口。 */
function mergePlanes(r: PlanarBrepRead, old: Map<number, Boundary>, remove: ReadonlySet<number>) {
  const links = components(), incident = new Map<number, Set<Boundary>>();
  for (const b of old.values()) for (const loop of b.loops) for (const d of loop) if (remove.has(edgeOf(d))) {
    const set = incident.get(edgeOf(d)) ?? new Set();
    set.add(b);
    incident.set(edgeOf(d), set);
  }
  const positions = (b: Boundary) => b.loops.flat().map((d) => r.position(start(r, d)));
  for (const set of incident.values()) for (const a of set) for (const b of set) if (a !== b && links.root(a.face) !== links.root(b.face)) {
    if (a.s.key === b.s.key || bestPlane([a.s, b.s], [...positions(a), ...positions(b)])) links.join(a.face, b.face);
  }
  const groups = new Map<number, Boundary[]>();
  for (const b of old.values()) {
    const key = links.root(b.face), group = groups.get(key) ?? [];
    group.push(b);
    groups.set(key, group);
  }
  const selected = new Map<number, Surface>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const planes = new Map(group.map((b) => [b.s.key, b.s]));
    const s = bestPlane(planes.values(), group.flatMap(positions));
    if (s) for (const b of group) selected.set(b.face, s);
  }
  return selected;
}

/** 有分界时先算覆盖，擦掉的边让两边归到一起。重新走圈时，旧的无界区没有有界后继。 */
function erased(r: PlanarBrepRead, job: Patch, before: Graph, cover: number[][], remove: ReadonlySet<number>) {
  const { join, root } = components();
  for (const [d, i] of before.left) if (d > 0 && remove.has(edgeOf(d))) join(i, before.left.get(-d)!);
  const sets = new Map<number, Set<number>>();
  cover.forEach((ids, i) => {
    const k = root(i), set = sets.get(k) ?? new Set();
    for (const id of ids) set.add(id);
    sets.set(k, set);
  });
  const graph = regions(r, job.s, job.edges, remove);
  const ids = graph.cells.map((loops, i) => {
    if (!i) return [];
    const k = root(before.left.get(loops[0][0])!);
    return k === root(0) ? [] : [...sets.get(k)!];
  });
  return { graph, ids };
}

function survives(inputs: Boundary[], trace: LineTrace): boolean {
  let regular = false;
  const toggle = new Set<number | Boundary>();
  for (const b of inputs) {
    const image = trace.images.get(b.face);
    if (image?.fill !== "xor") regular = true;
    else toggle.add(image.batch ?? b);
  }
  return !toggle.size || (Number(regular) + toggle.size) % 2 === 1;
}

export function faceRound(r: PlanarBrepRead, candidates: Candidates, trace: LineTrace, edit: Edits, dirty: Set<number>, erase: boolean,
  temporary: ReadonlySet<number> = new Set()) {
  const { group } = trace.target, drawn = new Set<number>();
  if (!erase) {
    affected(r, candidates, group, trace.edges.keys(), dirty);
    for (const f of trace.images.keys()) dirty.add(f);
    for (const [e, parts] of trace.edges) {
      if (edit.growFaces && parts.some((s) => s.added === "draw") && parts.every((s) => s.added)) drawn.add(e);
    }
  }
  const old = new Map<number, Boundary>();
  for (const f of dirty) if (r.alive("face", f) && !edit.consumeFaces.has(f)) old.set(f, boundary(r, f));
  if (!old.size && !drawn.size) {
    if (erase && edit.requireMerge) throw new CommandCanceled({ code: "cannot_merge", why: "没有可合并的面" });
    return;
  }
  const { jobs, collect } = patches(r, candidates, group);
  const selected = erase ? mergePlanes(r, old, edit.removeEdges) : undefined;
  for (const b of old.values()) {
    const s = selected?.get(b.face) ?? b.s;
    const job = collect(s, b.loops.flat().map((d) => r.position(start(r, d))));
    job.faces.add(b.face);
    for (const loop of b.loops) for (const d of loop) job.edges.add(edgeOf(d));
  }
  if (drawn.size) seekGrowth(r, drawn, collect, candidates, old);
  const kept = new Map<string, Result>();
  for (const job of jobs.values()) {
    const { s } = job, before = regions(r, s, job.edges);
    const cover = coverage(before, new Map([...job.faces].map((f) => [f, old.get(f)!.loops])));
    // 临时分界不能变成一张面的外沿。抵消先逐小块算，之后才撤分界并来源。
    const overlay = temporary.size && [...job.edges].some((e) => temporary.has(e));
    if (overlay) {
      cover.forEach((ids, i) => { if (!survives(ids.map((f) => old.get(f)!), trace)) cover[i] = []; });
      for (const [d, i] of before.left) if (d > 0 && temporary.has(edgeOf(d)) &&
        !!cover[i].length !== !!cover[before.left.get(-d)!].length) {
        throw new CommandCanceled({ code: "open_image", why: "临时分界 " + edgeOf(d) + " 两侧填充不同，需要真边" });
      }
    }
    const { graph, ids } = erase || overlay ? erased(r, job, before, cover, erase ? edit.removeEdges : temporary)
      : { graph: before, ids: cover };
    for (let i = 1; i < graph.cells.length; i++) {
      const loops = graph.cells[i], outer = loops[0];
      if (!ids[i].length && !outer.some((d) => job.grow.has(d) && graph.left.get(-d) !== i)) continue;
      const key = identity(r, loops);
      const from = ids[i].map((f) => old.get(f)!);
      const result = { loops, s, key: ringKey(r, outer), from, settled: !!overlay };
      const prev = kept.get(key);
      if (!prev) { kept.set(key, result); continue; }
      // 不同的平面值也不能留下两份完全相同的圈。沿用有来源的值。
      if (!!prev.from.length !== !!from.length) { if (from.length) kept.set(key, result); continue; }
      const points = loops.flat().map((d) => r.position(start(r, d)));
      const h = deviation(s, points) * prev.s.den - deviation(prev.s, points) * s.den;
      const winner = (h ? h < 0n : planeOrder(s, prev.s) < 0) ? result : prev;
      winner.from = [...prev.from, ...from];
      kept.set(key, winner);
    }
  }
  // 跨平面也先去重，再按批抵消。旧面和同圈的新面图像并存时优先续用旧行。
  const results = [...kept.values()].filter((x) => x.settled || survives(x.from, trace))
    .sort((a, b) => sequence(a.key, b.key) || planeOrder(a.s, b.s));
  for (const x of results) x.from.sort((a, b) => sequence(a.key, b.key) ||
    Number(trace.images.has(a.face)) - Number(trace.images.has(b.face)) || sourceOrder(a, b));
  if (erase && edit.requireMerge && (results.length !== 1 || results[0].from.length !== old.size || old.size < 2)) {
    throw new CommandCanceled({ code: "cannot_merge", why: "擦边后没有共同的有界区域或原平面放不下全部点" });
  }
  return writeRegions(r, old, results, trace, edit.towardViewer);
}
