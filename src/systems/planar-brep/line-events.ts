// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 35 刀。
// 一轮在段外定。点点、反切、点边、边边依次处理。前一类改了端点，后一类等索引补好再判。
// 同一类一次处理全部，不让行号、索引返回顺序或边的存向决定先后。
import type { SpatialIndex } from "../../derived-data/spatial-index/index.ts";
import { CommandCanceled } from "../api/index.ts";
import type { Grid, PlanarBrepRead, Segment } from "./base.ts";
import type { Fraction } from "./settle-types.ts";
import { chooseGrid, compare, constraint, crossing, goalKey, near, order, project, R, RR, squared, T, type Constraint, type Goal } from "./line-geometry.ts";
import type { LineTrace } from "./line-trace.ts";

export interface Pair { from: number; into: number }
interface Cut { at: Grid; t: Fraction; point?: number }
export interface Cuts { edge: number; cuts: Cut[] }
export interface Round { pairs: Pair[]; splits: Cuts[]; kind: string }
export class Pending {
  readonly points = new Set<number>();
  readonly edges = new Set<number>();
  // 同位的移动点按移动前的格序破平手。
  readonly before = new Map<number, Grid>();
  readonly touched = new Set<number>();
  // 动词直接交的交线还没有面行，挑完格还要逐次约束其后继。
  readonly planes = new Map<number, readonly Constraint[]>();
  // 代表以后若又要并走，仍逐个对最初的落点验距，不能借一串近邻越走越远。
  readonly arrivals = new Map<number, { at: Grid; limit: bigint }[]>();
  touch(p: number): void { this.touched.add(p); this.points.add(p); }
}

export function segment(r: PlanarBrepRead, e: number): Segment {
  const [a, b] = r.ends(e);
  return [r.position(a), r.position(b)];
}
function canonical([a, b]: Segment): Segment { return compare(a, b) < 0 ? [a, b] : [b, a]; }
function edgeOrder(r: PlanarBrepRead, e: number, f: number): number {
  const [a, b] = canonical(segment(r, e)), [c, d] = canonical(segment(r, f));
  return compare(a, c) || compare(b, d);
}

/** 一张面在本轮只算一次。沿圈标主人，边的多个使用者（含桥的两次）都参与。 */
export function faceLimits(r: PlanarBrepRead) {
  const byCorner = new Map<number, Constraint>();
  return (c: number): Constraint => {
    const found = byCorner.get(c);
    if (found) return found;
    const f = r.owner(c).face;
    const plane = constraint(r.plane(f));
    for (const first of [r.outer(f), ...r.holes(f).map((h) => r.hole(h).corner)]) {
      let i = first;
      do {
        byCorner.set(i, plane);
        const { point, next } = r.corner(i), h = plane.height2(r.position(point));
        if (h > plane.previous) plane.previous = h;
        i = next;
      } while (i !== first);
    }
    return plane;
  };
}

/** 当前还没有折面。碰到挪出原平面的点整条拒绝，绝不把原有面拍平。 */
export function checkPlanes(r: PlanarBrepRead, todo: Pending): void {
  for (const [e, planes] of todo.planes) for (const at of segment(r, e)) for (const plane of planes) {
    const h = plane.height2(at);
    if (h > plane.limit) throw new CommandCanceled({ code: "no_common_grid", why: `交线 ${e} 的点 ${at} 到必需平面的距离平方 ${h}/${plane.den}，τ=${T}` });
  }
  const limit = faceLimits(r);
  for (const p of todo.touched) if (r.alive("point", p)) for (const c of r.cornersAt(p)) {
    const pl = limit(c), x = r.position(p), h = pl.height2(x);
    if (h > pl.limit) throw new CommandCanceled({ code: "off_plane", why: `点 ${x} 到面 ${r.owner(c).face} 的距离平方 ${h}/${pl.den}，τ=${T}` });
  }
}

export function events(r: PlanarBrepRead, index: SpatialIndex, trace: LineTrace, todo: Pending): Round {
  const group = trace.target.group;
  const mine = (p: number) => r.group(p) === group;
  const sameEdgeGroup = (e: number) => mine(r.ends(e)[0]);
  const pointOrder = (p: number, q: number) => trace.priority(p) - trace.priority(q) || compare(r.position(p), r.position(q))
    || Number(q < trace.initial.point) - Number(p < trace.initial.point)
    || compare(todo.before.get(p) ?? r.position(p), todo.before.get(q) ?? r.position(q));
  const nearest = (p: number, q: number, best: number): boolean => {
    const x = r.position(p);
    return (trace.priority(q) - trace.priority(best) || Number(squared(x, r.position(q)) - squared(x, r.position(best))) || pointOrder(q, best)) < 0;
  };

  // 只向已经定下、这轮不会再动的代表并。甲乙、乙丙都近，不代表甲丙能并。
  const gone = new Set<number>(), pairs: Pair[] = [];
  for (const p of [...todo.points].sort(pointOrder)) {
    let into: number | undefined;
    for (const q of index.near({ point: p }, R).points) {
      if (!mine(q) || gone.has(q) || pointOrder(q, p) >= 0 || squared(r.position(p), r.position(q)) > RR) continue;
      if (into === undefined || nearest(p, q, into)) into = q;
    }
    if (into !== undefined) { gone.add(p); pairs.push({ from: p, into }); }
  }
  if (pairs.length) return { pairs, splits: [], kind: "并点" };

  const cuts = new Map<number, Map<string, Cut>>(), back = new Map<number, Set<number>>();
  const insert = (e: number, cut: Cut): void => {
    let row = cuts.get(e);
    if (!row) cuts.set(e, row = new Map());
    const key = cut.at.join(), other = row.get(key);
    // 两次极近的公垂线算出同一格，来源区间按该格的垂足分。避免后看到的一对覆盖前一对。
    if (other && order(other.t, cut.t)) cut.t = project(cut.at, segment(r, e));
    row.set(key, cut);
  };
  const reverseCut = (a: number, p: number, b: number): void => {
    if (!near(r.position(a), [r.position(p), r.position(b)])) return;
    const [into, from] = pointOrder(a, p) < 0 ? [a, p] : [p, a];
    const distance = squared(r.position(a), r.position(p));
    if (trace.priority(from) === 0 || distance > 2n * RR) {
      throw new CommandCanceled({ code: "reverse_cut", why: `反切无法并点 ${r.position(a)} / ${r.position(b)} / ${r.position(p)}，距离平方 ${distance}，上限 ${2n * RR}` });
    }
    let targets = back.get(from);
    if (!targets) back.set(from, targets = new Set());
    targets.add(into);
  };
  const on = (p: number, e: number): void => {
    const [a, b] = r.ends(e);
    if (p === a || p === b) return;
    const at = r.position(p), line = segment(r, e);
    if (!near(at, line)) return;
    reverseCut(a, p, b);
    reverseCut(b, p, a);
    insert(e, { at, t: project(at, line), point: p });
  };
  for (const p of todo.points) for (const e of index.near({ point: p }, R).edges) {
    if (!todo.edges.has(e) && sameEdgeGroup(e)) on(p, e);
  }
  for (const e of todo.edges) for (const p of index.near({ edge: e }, R).points) if (mine(p)) on(p, e);
  if (back.size) {
    for (const from of [...back.keys()].sort(pointOrder)) {
      let into: number | undefined;
      for (const q of back.get(from)!) if (!gone.has(q) && (into === undefined || nearest(from, q, into))) into = q;
      if (into !== undefined) { gone.add(from); pairs.push({ from, into }); }
    }
    return { pairs, splits: [], kind: "反切" };
  }

  // 点边事件已经处理平行、重叠和带公共端的回描。两边都不涉及这些切点时，同轮处理内部相遇。
  const kind = cuts.size ? "点切边" : "边切边";
  {
    const meetings = new Map<string, { at: Goal; edges: Map<number, Fraction> }>();
    for (const e of todo.edges) {
      if (cuts.has(e)) continue;
      const [a, b] = r.ends(e), ab = segment(r, e);
      for (const f of index.near({ edge: e }, R).edges) {
        if (cuts.has(f) || (todo.edges.has(f) && f <= e) || !sameEdgeGroup(f)) continue;
        const [c, d] = r.ends(f);
        if (a === c || a === d || b === c || b === d) continue;
        const hit = crossing(ab, segment(r, f));
        if (!hit) continue;
        const key = goalKey(hit.at);
        let item = meetings.get(key);
        if (!item) meetings.set(key, item = { at: hit.at, edges: new Map() });
        item.edges.set(e, hit.s);
        item.edges.set(f, hit.t);
      }
    }
    const plane = faceLimits(r);
    for (const { at, edges } of meetings.values()) {
      const rows = [...edges.keys()], limits = new Set(rows.flatMap((e) => r.uses(e).map(plane)));
      for (const e of rows) for (const pl of todo.planes.get(e) ?? []) limits.add(pl);
      // 能共用的旧点必在两条线的 r 内，上面的点边事件已经先接。此处剩的都是内部相遇。
      const pos = chooseGrid(at, rows.map((e) => segment(r, e)), [...limits], []);
      for (const [e, t] of edges) insert(e, { at: pos, t });
    }
  }

  const splits: Cuts[] = [];
  for (const [edge, entries] of cuts) {
    const line = segment(r, edge);
    const sorted = [...entries.values()].sort((x, y) => order(x.t, y.t) || compare(x.at, y.at));
    // 同一垂足上的两个点可能互距 > r。先接其中一个，另一处留给改过的段重新验。
    const list: Cut[] = [];
    let last: Fraction | undefined;
    for (const cut of sorted) {
      if (last && !order(last, cut.t)) continue;
      const t = project(cut.at, line);
      if (list.length && order(t, project(list[list.length - 1].at, line)) < 0) {
        throw new CommandCanceled({ code: "cut_order", why: `交点落格后次序颠倒，边 ${line}，交点 ${cut.at}` });
      }
      list.push(cut);
      last = cut.t;
    }
    splits.push({ edge, cuts: list });
  }
  splits.sort((x, y) => edgeOrder(r, x.edge, y.edge));
  return { pairs, splits, kind };
}
