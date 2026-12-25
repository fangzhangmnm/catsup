// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 36 刀。
// 在段外认回旧行。角的身份是某一次经过，沿相同方向的出边找，切面后一侧改用入边找。
// 同一个旧角可给两块提供值，行只能续用一次。照几何顺序决定哪块留下旧行。
import type { FaceLoops, Grid, LoopSpec, PlanarBrepRead, PlanarBrepWrite } from "./base.ts";
import type { FaceChange, Origin } from "./settle-types.ts";
import { combined, type LineTrace } from "./line-trace.ts";
import { edgeOf, projection, start, type Ring } from "./region-graph.ts";
import { identity, type Boundary, type Result } from "./region-boundary.ts";
import { orient } from "./region-sides.ts";

const fresh: Origin = { kind: "new" };
const reverse = (ds: Ring) => [...ds].reverse().map((d) => -d);

export function writeRegions(r: PlanarBrepRead, old: Map<number, Boundary>, results: Result[], trace: LineTrace, viewer?: Grid) {
  const kept = new Set<number>(), used = new Set<number>(), holes = new Set<number>(), survive = new Set<number>();
  const initial = new Map(trace.faces), turns = new Map<number, Map<string, boolean>>();
  const plans: { spec: FaceLoops; change: Omit<FaceChange, "index">; angles: Origin[][]; origins: Origin[] }[] = [];
  const facing = (x: Result, b: Boundary) => {
    const values = turns.get(b.face) ?? new Map<string, boolean>();
    if (!values.has(x.s.key)) values.set(x.s.key, projection(r, x.s).area(b.loops[0]) < 0n);
    turns.set(b.face, values);
    return values.get(x.s.key)!;
  };
  orient(r, old, results, trace, facing, viewer);
  const incident = new Map<number, Set<Boundary>>();
  for (const b of old.values()) for (const d of b.corners.keys()) {
    const list = incident.get(edgeOf(d)) ?? new Set<Boundary>();
    list.add(b);
    incident.set(edgeOf(d), list);
  }
  for (const x of results) {
    const row = x.from.find((b) => !kept.has(b.face)), face = row?.face ?? -1;
    if (row) kept.add(face);
    for (const b of x.from) survive.add(b.face);
    const flip = !!row && facing(x, row);
    // 朝向和外圈没变且没有要叠合的来源时，切点、改接已由点边轮直接写完。
    if (row && !trace.images.has(face) && x.from.length === 1 && row.s.key === x.s.key &&
        identity(r, row.loops) === identity(r, x.loops)) {
      const dirs = new Set(x.loops.flat());
      if (row.loops.every((ring) => ring.every((d) => dirs.has(flip ? -d : d)))) continue;
    }
    const loops = flip ? x.loops.map(reverse) : x.loops;
    const from = x.from.map((b) => ({ b, rev: facing(x, b) !== flip }));
    const rank = new Map(from.map(({ b }, i) => [b, i]));
    const origins: Origin[] = [], angles: Origin[][] = [];
    const inner: { hole: number; loop: LoopSpec }[] = [];
    let outer: FaceLoops["outer"];
    loops.forEach((ring, i) => {
      const via = new Set<number>(), values: Origin[] = [];
      const corners = ring.map((d, j) => {
        const prev = ring[(j || ring.length) - 1], p = start(r, d), rows: number[] = [];
        const candidates = new Set(incident.get(edgeOf(d)));
        for (const b of incident.get(edgeOf(prev)) ?? []) candidates.add(b);
        const indices = [...candidates].flatMap((b) => rank.has(b) ? [rank.get(b)!] : []).sort((a, b) => a - b);
        for (const idx of indices) {
          const { b, rev } = from[idx];
          const out = rev ? -d : d, incoming = rev ? -prev : prev;
          const a = b.corners.get(out), z = b.corners.get(incoming);
          const end = (c: number) => { const next = r.corner(c).next; return trace.incoming.get(next) ?? next; };
          const first = a === undefined ? undefined : rev ? end(a) : a;
          const last = z === undefined ? undefined : rev ? z : end(z);
          const c = (r.frontClockwise(b.face) !== rev) ? last ?? first : first ?? last;
          if (c !== undefined) rows.push(c);
          const h = b.holes.get(out);
          if (h !== undefined) via.add(h);
        }
        const keep = rows.find((c) => !used.has(c));
        values.push(rows.length ? combined(rows.map((c) => trace.corners.get(c) ?? trace.copy(c))) : fresh);
        if (keep === undefined) return { point: p };
        used.add(keep);
        return { keep };
      });
      const hole = i ? [...via].find((h) => !holes.has(h)) ?? -1 : -1;
      if (hole !== -1) holes.add(hole);
      // 只开一扇窗，旧外圈和别的窗不用交给 setLoops。整圈搬给另一块时仍要交。
      if (row && !trace.images.has(face) && from.length === 1 &&
          (i ? hole >= 0 && r.hole(hole).face === face : row.corners.has(ring[0]) && !row.holes.has(ring[0])) &&
          corners.every((slot, j) => {
            const next = corners[(j + 1) % corners.length];
            return slot.keep !== undefined && next.keep !== undefined && r.corner(slot.keep).next === next.keep;
          })) return;
      angles.push(values);
      if (i) {
        origins.push(via.size ? combined([...via].map((h) => trace.holes.get(h) ?? trace.copy(h))) : fresh);
        inner.push({ hole, loop: { corners } });
      } else outer = { corners };
    });
    const sides: FaceChange["sides"][number][] = [], seen = new Set<string>();
    const inputs = from.map(({ b, rev }) => {
      const prev = initial.get(b.face);
      for (const side of prev?.sides ?? [{ face: { asset: r.asset, index: b.face }, reversed: false }]) {
        const key = side.face.asset + "/" + side.face.index;
        if (!seen.has(key)) { sides.push({ face: side.face, reversed: side.reversed !== rev }); seen.add(key); }
      }
      return prev?.origin ?? trace.copy(b.face);
    });
    const role = x.from.map((b) => initial.get(b.face)?.role).find((v) => v && v !== "surface") ?? "surface";
    const change = { origin: inputs.length ? combined(inputs) : fresh, role, sides };
    const spec = { face, outer, holes: inner, plane: x.s.plane, frontClockwise: x.front !== flip };
    plans.push({ spec, change, angles, origins });
  }
  const drop = [...old.keys()].filter((f) => !kept.has(f));
  const specs = plans.map(({ spec }) => spec.face < 0 ? spec :
    { ...spec, dropHoles: r.holes(spec.face).filter((h) => !holes.has(h)) });
  if (!specs.length && !drop.length) return;
  return (w: PlanarBrepWrite) => {
    const made = w.setLoops(specs, drop);
    for (const ref of made.cleared) trace.cleared.push(ref);
    trace.remove("face", drop);
    trace.remove("corner", made.removedCorners);
    trace.remove("hole", made.removedHoles);
    for (const f of drop) if (!survive.has(f) && f < trace.initial.face) trace.lostFaces++;
    plans.forEach(({ change, angles, origins }, i) => {
      const index = made.faces[i];
      trace.faces.set(index, { index, ...change });
      made.corners[i].forEach((loop, j) => loop.forEach((c, k) => {
        const o = angles[j][k];
        if (o.kind !== "copy" || o.from.asset !== r.asset || o.from.index !== c) trace.corners.set(c, o);
      }));
      made.holes[i].forEach((h, j) => trace.holes.set(h, origins[j]));
    });
  };
}
