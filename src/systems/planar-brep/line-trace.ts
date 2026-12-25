// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 35 刀。
// 行号在一步中不复用。每次切、并都直接接回命令开始时的行，只有那时活着的行能进 removed。
import type { Domain, PlanarBrepRead, Reference, SplitPoint } from "./base.ts";
import type { Merged } from "./merge-points.ts";
import type { EdgeChange, FaceChange, FaceImage, Fraction, Origin, Source, Target, Trace } from "./settle-types.ts";
import { between, fraction, ONE, order, reverse, ZERO } from "./line-geometry.ts";

const inputs = (o: Origin): readonly Origin[] => o.kind === "merge" ? o.inputs.flatMap(inputs) : [o];
export function combined(origins: readonly Origin[]): Origin {
  if (origins.length === 1) return origins[0];
  const seen = new Set<string>(), list: Origin[] = [];
  for (const o of origins.flatMap(inputs)) {
    if (o.kind === "copy") {
      const key = o.from.asset + "/" + o.from.index;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    list.push(o);
  }
  return list.length === 1 ? list[0] : { kind: "merge", inputs: list };
}
function blend(a: Origin, b: Origin, t: Fraction): Origin {
  if (order(t, ZERO) === 0) return a;
  if (order(t, ONE) === 0) return b;
  if (a.kind === "new" || b.kind === "new") return { kind: "new" };
  const terms: { from: Source; weight: number }[] = [];
  function add(o: Origin, weight: number): void {
    if (o.kind === "copy") terms.push({ from: o.from, weight });
    if (o.kind === "blend") for (const s of o.terms) terms.push({ from: s.from, weight: weight * s.weight });
    if (o.kind === "merge") for (const x of o.inputs) add(x, weight / o.inputs.length);
  }
  add(a, Number(t.denominator - t.numerator) / Number(t.denominator));
  add(b, Number(t.numerator) / Number(t.denominator));
  return { kind: "blend", terms };
}

// 一段在当前边上占 lo..hi，对应来源上的 start..end。重边可以重叠，溶解后的几段首尾相接。
export interface Strand {
  readonly added?: "draw" | "image" | "intersection" | "temporary";
  readonly origin: Origin;
  readonly points: readonly [Origin, Origin];
  readonly lo: Fraction; readonly hi: Fraction;
  readonly start: Fraction; readonly end: Fraction;
  readonly smooth?: boolean;
}
export const strand = (origin: Origin, points: Strand["points"], smooth?: boolean): Strand =>
  ({ origin, points, smooth, lo: ZERO, hi: ONE, start: ZERO, end: ONE });
export function flipped(s: Strand): Strand {
  return { ...s, lo: reverse(s.hi), hi: reverse(s.lo), start: s.end, end: s.start };
}
function relative(t: Fraction, a: Fraction, b: Fraction): Fraction {
  return fraction((t.numerator * a.denominator - a.numerator * t.denominator) * b.denominator,
    (b.numerator * a.denominator - a.numerator * b.denominator) * t.denominator);
}
const parameter = (s: Strand, t: Fraction): Fraction => between(s.start, s.end, relative(t, s.lo, s.hi));
function clip(s: Strand, a: Fraction, b: Fraction): Strand[] {
  const x = order(s.lo, a) < 0 ? a : s.lo, y = order(s.hi, b) > 0 ? b : s.hi;
  if (order(x, y) >= 0) return [];
  return [{ ...s, lo: relative(x, a, b), hi: relative(y, a, b), start: parameter(s, x), end: parameter(s, y) }];
}
function change(index: number, parts: readonly Strand[]): EdgeChange {
  const spans: EdgeChange["spans"][number][] = [], seen = new Set<string>();
  for (const { origin, start, end } of parts) for (const o of inputs(origin)) if (o.kind === "copy") {
    const key = [o.from.asset, o.from.index, start.numerator, start.denominator, end.numerator, end.denominator].join("/");
    if (!seen.has(key)) { seen.add(key); spans.push({ edge: o.from, start, end }); }
  }
  const flags = parts.flatMap((s) => s.smooth === undefined ? [] : [s.smooth]);
  return { index, origin: combined(parts.map((s) => s.origin)), spans, ...(flags.length ? { smooth: flags.every(Boolean) } : {}) };
}
export class LineTrace {
  readonly target: Target;
  readonly points = new Map<number, Origin>();
  readonly edges = new Map<number, Strand[]>();
  readonly corners = new Map<number, Origin>();
  // 临时把同点的两圈接在一起时，next 换过，入边末端仍来自换接前的那次经过。
  readonly incoming = new Map<number, number>();
  readonly faces = new Map<number, FaceChange>();
  readonly holes = new Map<number, Origin>();
  readonly images = new Map<number, FaceImage>();
  readonly removed: Record<Domain, number[]> = { point: [], edge: [], corner: [], face: [], hole: [] };
  readonly cleared: Reference[] = [];
  readonly initial: Record<Domain, number>;
  readonly moved = new Set<number>();
  readonly generated = new Set<number>();
  mergedPoints = 0;
  lostFaces = 0;

  constructor(r: PlanarBrepRead, target: Target) {
    this.target = target;
    this.initial = { point: r.end("point"), edge: r.end("edge"), face: r.end("face"), corner: r.end("corner"), hole: r.end("hole") };
  }
  copy(index: number): Origin { return { kind: "copy", from: { asset: this.target.asset, index } }; }
  priority(p: number): number { return this.generated.has(p) ? 2 : this.moved.has(p) || p >= this.initial.point ? 1 : 0; }
  line(r: PlanarBrepRead, e: number): Strand[] {
    const saved = this.edges.get(e);
    if (saved) return saved;
    const [a, b] = r.ends(e);
    return [strand(this.copy(e), [this.copy(a), this.copy(b)])];
  }
  remove(d: Domain, rows: Iterable<number>): void {
    for (const i of rows) {
      if (i < this.initial[d]) this.removed[d].push(i);
      if (d === "point") this.points.delete(i);
      if (d === "edge") this.edges.delete(i);
      if (d === "corner") this.corners.delete(i);
      if (d === "face") { this.faces.delete(i); this.images.delete(i); }
      if (d === "hole") this.holes.delete(i);
    }
  }
  /** 切之前取每一侧的两个角。切之后沿 next 找新角，桥的两次经过分开算。 */
  beforeCut(r: PlanarBrepRead, e: number, ts: readonly Fraction[]) {
    const parts = this.line(r, e), [a] = r.ends(e);
    const sides = r.uses(e).map((c) => {
      const x = r.corner(c);
      const end = this.incoming.get(x.next) ?? x.next;
      return { c, along: x.point === a, first: this.corners.get(c) ?? this.copy(c), last: this.corners.get(end) ?? this.copy(end) };
    });
    return (w: PlanarBrepRead, cuts: readonly SplitPoint[]) => {
      const rows = [e, ...cuts.map((x) => x.edge)], ends = [ZERO, ...ts, ONE];
      rows.forEach((edge, i) => this.edges.set(edge, parts.flatMap((s) => clip(s, ends[i], ends[i + 1]))));
      cuts.forEach(({ point }, i) => {
        const t = ts[i], meet = parts.filter((s) => order(s.lo, t) <= 0 && order(t, s.hi) <= 0);
        this.points.set(point, combined(meet.map((s) => blend(...s.points, parameter(s, t)))));
        this.generated.add(point);
      });
      for (const side of sides) {
        let c = side.c;
        for (let i = 0; i < cuts.length; i++) {
          c = w.corner(c).next;
          this.corners.set(c, blend(side.first, side.last, side.along ? ts[i] : reverse(ts[ts.length - i - 1])));
        }
      }
    };
  }
  /** 并点这一对做完就接报告。刚删的行还读得到两头，下一对可能又换了行。 */
  merged(w: PlanarBrepRead, from: number, into: number, m: Merged): void {
    if (from < this.initial.point) this.mergedPoints++;
    this.points.set(into, combined([this.points.get(into) ?? this.copy(into), this.points.get(from) ?? this.copy(from)]));
    this.remove("point", [from]);
    this.remove("edge", m.collapsedEdges);
    for (const { dead, added } of m.replacedEdges) {
      this.edges.set(added, this.line(w, dead));
      this.remove("edge", [dead]);
    }
    for (const { dead, kept } of m.mergedEdges) {
      const [a] = w.ends(dead), along = (a === from ? into : a) === w.ends(kept)[0];
      const extra = this.line(w, dead);
      this.edges.set(kept, [...this.line(w, kept), ...(along ? extra : extra.map(flipped))]);
      this.remove("edge", [dead]);
    }
    for (const { kept, corners } of m.cornerRuns) {
      this.corners.set(kept, combined([...corners].reverse().map((c) => this.corners.get(c) ?? this.copy(c))));
    }
    if (this.incoming.size && m.removedCorners.length) {
      const to = new Map<number, number>();
      for (const { kept, corners } of m.cornerRuns) for (const c of corners) to.set(c, kept);
      const was = [...this.incoming];
      this.incoming.clear();
      for (const [a, b] of was) {
        const x = to.get(a) ?? a, y = to.get(b) ?? b;
        if (x !== y && w.alive("corner", x) && w.alive("corner", y)) this.incoming.set(x, y);
      }
    }
    for (const { cuts: [a, b] } of m.fused) {
      const left = this.incoming.get(a) ?? a, right = this.incoming.get(b) ?? b;
      this.incoming.set(a, right);
      this.incoming.set(b, left);
    }
    for (const { keptHole, hole } of m.fused) if (keptHole >= 0) {
      this.holes.set(keptHole, combined([this.holes.get(keptHole) ?? this.copy(keptHole), this.holes.get(hole) ?? this.copy(hole)]));
    }
    this.remove("corner", m.removedCorners);
    this.remove("hole", m.removedHoles);
    this.remove("face", m.removedFaces);
    this.lostFaces += m.removedFaces.filter((f) => f < this.initial.face).length;
    for (const ref of m.cleared) this.cleared.push(ref);
  }
  finish(rounds: number): Trace {
    const changes = (rows: Map<number, Origin>) => Array.from(rows, ([index, origin]) => ({ index, origin }));
    return {
      target: this.target, rounds, removed: this.removed, cleared: this.cleared,
      points: changes(this.points), edges: Array.from(this.edges, ([e, parts]) => change(e, parts)),
      corners: changes(this.corners), faces: [...this.faces.values()], holes: changes(this.holes), losses: { mergedPoints: this.mergedPoints, lostFaces: this.lostFaces },
    };
  }
}
