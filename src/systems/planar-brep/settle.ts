// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 35 刀。
// 一轮一段。第 0 轮先接好擦边后的圈，再落下动词交的线和面。点边收敛后按区域定面。
import { faceBoxesOf, spatialIndexOf } from "../../derived-data/of-document.ts";
import { CommandCanceled } from "../api/index.ts";
import { readPlanarBrep, writePlanarBrep, type Grid, type PlanarBrepRead, type PlanarBrepWrite } from "./base.ts";
import { mergePoints } from "./merge-points.ts";
import { chooseGrid, compare, constraint, goal, goalKey, L, R, RR, squared, type Goal, type Constraint } from "./line-geometry.ts";
import { checkPlanes, events, Pending, type Round } from "./line-events.ts";
import { dissolution } from "./line-dissolve.ts";
import { imagePlan } from "./face-images.ts";
import { affected } from "./region-search.ts";
import { faceRound } from "./region-settle.ts";
import { translations } from "./region-plane.ts";
import { combined, flipped, LineTrace, strand, type Strand } from "./line-trace.ts";
import type { Candidates, Edits, Origin, SettleContext, Target, Trace } from "./settle-types.ts";

const LIMIT = 32;
function invalid(why: string): never { throw new CommandCanceled({ code: "invalid_edit", why }); }
function checkGrid(p: Grid): void {
  for (let k = 0; k < 3; k++) {
    const x = p[k];
    if (!Number.isInteger(x)) invalid(`${"xyz"[k]} = ${x}，需要整数格`);
    if (Math.abs(x) > L) throw new CommandCanceled({ code: "out_of_grid", why: `${"xyz"[k]} = ${x}，超出 ±${L} 共 ${Math.abs(x) - L} 格` });
  }
}

/** 同一有理位置只挑一次，所有要求经过的平面一起验。有限面的裁线归明确求交的动词。 */
function intersectionLines(edit: Edits, old: (at: Grid) => Grid[]) {
  const goals = new Map<string, { at: Goal; limits: Constraint[] }>();
  const lines = (edit.intersections ?? []).map(({ anchor, ends, planes }) => {
    checkGrid(anchor);
    const limits = planes.map((plane) => { plane.forEach(checkGrid); return constraint(plane); });
    const keys = ends.map((offset) => {
      const at = goal(anchor, offset), key = goalKey(at);
      let item = goals.get(key);
      if (!item) goals.set(key, item = { at, limits: [] });
      for (const limit of limits) item.limits.push(limit);
      return key;
    });
    return { keys, limits };
  });
  const positions = new Map(Array.from(goals, ([key, { at, limits }]) => [key, chooseGrid(at, [], limits, old(at.floor))]));
  const fresh: Origin = { kind: "new" };
  return lines.map(({ keys: [a, b], limits }) => ({
    line: { ends: [positions.get(a)!, positions.get(b)!], points: [fresh, fresh], edge: fresh } as const, limits,
  }));
}

function prepare(r: PlanarBrepRead, edit: Edits, trace: LineTrace, todo: Pending, candidates: Candidates, dirty: Set<number>) {
  const { group } = trace.target;
  if (group !== -1 && !r.alive("group", group)) invalid(`组 ${group} 不在`);
  function requireRow(d: "point" | "edge" | "face", i: number): void {
    if (!r.alive(d, i)) invalid(`${d} ${i} 不在`);
    const p = d === "point" ? i : d === "edge" ? r.ends(i)[0] : r.corner(r.outer(i)).point;
    if (r.group(p) !== group) invalid(`${d} ${i} 属于 ${r.group(p)}，目标归属 ${group}`);
  }
  if (edit.towardViewer && !edit.towardViewer.every(Number.isFinite)) invalid("画者方向不是有限值");
  if (edit.requireMerge && !edit.removeEdges.size) invalid("合面需要点名要擦的边");
  const before = new Set<number>();
  for (const f of edit.consumeFaces) requireRow("face", f);
  for (const e of edit.removeEdges) {
    requireRow("edge", e);
    before.add(e);
  }
  for (const [p, at] of edit.moves) {
    requireRow("point", p);
    checkGrid(at);
    todo.before.set(p, r.position(p));
    for (const e of r.edgesAt(p)) before.add(e);
  }
  for (const p of edit.dissolve) {
    requireRow("point", p);
    for (const e of r.edgesAt(p)) before.add(e);
  }
  if (before.size) affected(r, candidates, group, before, dirty);
  const eraseFaces = new Set<number>();
  if (edit.removeEdges.size) {
    const seen = new Set<number>();
    for (const e of edit.removeEdges) for (const c of r.uses(e)) if (!seen.has(c)) {
      eraseFaces.add(r.owner(c).face);
      let cur = c;
      do { seen.add(cur); cur = r.corner(cur).next; } while (cur !== c);
    }
  }
  const erase = edit.removeEdges.size ? faceRound(r, candidates, trace, edit, eraseFaces, true) : undefined;
  if (edit.dissolve.size && (edit.moves.size || edit.removeEdges.size || edit.consumeFaces.size)) invalid("溶解要在原边和原点都还在时做");
  const dissolve = edit.dissolve.size ? dissolution(r, edit.dissolve, trace, todo) : undefined;
  const points = new Map<string, { pos: Grid; origins: Origin[]; generated: boolean }>();
  const edges = new Map<string, { a: Grid; b: Grid; parts: Strand[]; planes: Constraint[] }>();
  function add(line: Edits["segments"][number], added: Strand["added"], planes?: Constraint[]): void {
    const { ends: [x, y], supports } = line;
    for (const f of supports ?? []) requireRow("face", f);
    checkGrid(x);
    checkGrid(y);
    if (!compare(x, y)) return;
    for (const k of [0, 1]) {
      const pos = line.ends[k], key = pos.join();
      let item = points.get(key);
      if (!item) points.set(key, item = { pos, origins: [], generated: !!planes });
      item.origins.push(line.points[k]);
    }
    const along = compare(x, y) < 0, a = along ? x : y, b = along ? y : x, key = a + "|" + b;
    let e = edges.get(key);
    if (!e) edges.set(key, e = { a, b, parts: [], planes: [] });
    if (planes) for (const plane of planes) e.planes.push(plane);
    const s = { ...strand(line.edge, line.points, line.smooth), added };
    e.parts.push(along ? s : flipped(s));
  }
  for (const s of edit.segments) add(s, "draw");
  const images = edit.images.map((image) => {
    const plan = imagePlan(r, image, checkGrid);
    for (const ring of [image.outer, ...image.holes]) ring.forEach((c, i) => {
      const next = ring[(i + 1) % ring.length];
      add({ ends: [c.position, next.position], points: [c.point, next.point], edge: c.outgoing }, c.temporary ? "temporary" : "image");
    });
    return plan;
  });
  if (edit.intersections?.length) {
    const index = candidates.points(r.asset);
    // 每轴下取整不到一格，球心最多挪 √3 格。只优先认未动且还有边的同组旧点。
    const old = (floor: Grid) => Array.from(index.near(floor, R + 2).points)
      .filter((p) => r.group(p) === group && !edit.moves.has(p) && !edit.dissolve.has(p) && r.edgesAt(p).some((e) => !edit.removeEdges.has(e)))
      .map((p) => r.position(p));
    for (const { line, limits } of intersectionLines(edit, old)) add(line, "intersection", limits);
  }
  return (w: PlanarBrepWrite): void => {
    if (edit.consumeFaces.size) {
      const m = w.setLoops([], [...edit.consumeFaces]);
      trace.remove("face", edit.consumeFaces);
      trace.remove("hole", m.removedHoles);
      trace.remove("corner", m.removedCorners);
      for (const ref of m.cleared) trace.cleared.push(ref);
    }
    if (edit.removeEdges.size) {
      erase?.(w);
      for (const f of trace.faces.keys()) dirty.add(f);
      for (const e of edit.removeEdges) for (const p of w.ends(e)) todo.touched.add(p);
      for (const ref of w.removeEdges([...edit.removeEdges])) trace.cleared.push(ref);
      trace.remove("edge", edit.removeEdges);
    }
    dissolve?.(w);
    if (edit.moves.size) {
      const shift = translations(w, edit.moves, dirty);
      if (shift.size) w.setPlanes([...shift.keys()], [...shift.values()].flat(2));
      for (const f of shift.keys()) {
        if (!trace.faces.has(f)) trace.faces.set(f, { index: f, role: "surface", origin: trace.copy(f),
          sides: [{ face: { asset: w.asset, index: f }, reversed: false }] });
      }
      w.movePoints([...edit.moves.keys()], [...edit.moves.values()].flat());
      for (const p of edit.moves.keys()) {
        trace.moved.add(p);
        trace.points.set(p, trace.copy(p));
        todo.touch(p);
        for (const e of w.edgesAt(p)) {
          todo.edges.add(e);
          trace.edges.set(e, trace.line(w, e));
        }
      }
    }
    const rows = new Map<string, number>(), incoming = [...points.values()].sort((x, y) => compare(x.pos, y.pos));
    if (incoming.length) {
      const first = w.addPoints(incoming.flatMap((x) => x.pos), group);
      incoming.forEach(({ pos, origins, generated }, i) => {
        const p = first + i;
        todo.touch(p);
        rows.set(pos.join(), p);
        trace.points.set(p, combined(origins));
        if (generated) trace.generated.add(p);
      });
      const lines = [...edges.values()].sort((x, y) => compare(x.a, y.a) || compare(x.b, y.b));
      const start = w.addEdges(lines.flatMap(({ a, b }) => [rows.get(a.join())!, rows.get(b.join())!]));
      lines.forEach(({ parts, planes }, i) => {
        todo.edges.add(start + i);
        trace.edges.set(start + i, parts);
        if (planes.length) todo.planes.set(start + i, planes);
      });
      for (const plan of images) plan(w, rows, trace);
    }
  };
}

function applyRound(w: PlanarBrepWrite, round: Round, trace: LineTrace, todo: Pending): void {
  const { splits, pairs } = round;
  if (splits.length) {
    // 这一轮查完了所有无序对。缓做的边边事件都涉及下面至少一条被切的边。
    todo.points.clear();
    todo.edges.clear();
    const record = splits.map(({ edge, cuts }) => trace.beforeCut(w, edge, cuts.map((x) => x.t)));
    const made = w.splitEdges(splits.map(({ edge, cuts }) => ({ edge, positions: cuts.map((x) => x.at) })));
    // 同一格切出的副本在这一段直接并到一个代表。先切完全部原边，后面的并点不会使待切的行失效。
    const at = new Map<string, number>();
    splits.forEach(({ edge, cuts }, i) => {
      record[i](w, made[i]);
      todo.edges.add(edge);
      made[i].forEach(({ point, edge: next }, j) => {
        todo.touch(point);
        todo.edges.add(next);
        const planes = todo.planes.get(edge);
        if (planes) todo.planes.set(next, planes);
        const cut = cuts[j], key = cut.at.join(), into = cut.point ?? at.get(key);
        if (into === undefined) at.set(key, point);
        else pairs.push({ from: point, into });
      });
    });
  }
  for (const { from, into } of pairs) {
    const at = w.position(into), prior = todo.arrivals.get(from) ?? [];
    for (const x of prior) {
      const d = squared(x.at, at);
      if (d > x.limit) throw new CommandCanceled({ code: "snap_chain", why: `连续并点 ${x.at} 到 ${at}，距离平方 ${d}，上限 ${x.limit}` });
    }
    if (trace.priority(into) !== 0) {
      const list = todo.arrivals.get(into) ?? [];
      for (const x of prior) list.push(x);
      list.push({ at: w.position(from), limit: round.kind === "反切" ? 2n * RR : RR });
      todo.arrivals.set(into, list);
    }
    todo.arrivals.delete(from);
    const [report] = mergePoints(w, [{ from, into }]);
    trace.merged(w, from, into, report);
    todo.points.delete(from);
    todo.touch(into);
    for (const e of report.collapsedEdges) todo.planes.delete(e);
    const follow = (e: number, next: number) => {
      todo.edges.add(next);
      const planes = todo.planes.get(e);
      if (planes) {
        todo.planes.set(next, [...(todo.planes.get(next) ?? []), ...planes]);
        todo.planes.delete(e);
      }
    };
    for (const { dead, added } of report.replacedEdges) follow(dead, added);
    for (const { dead, kept } of report.mergedEdges) follow(dead, kept);
  }
  for (const e of todo.edges) if (!w.alive("edge", e)) todo.edges.delete(e);
}

function cleanup(w: PlanarBrepWrite, trace: LineTrace, todo: Pending): void {
  const loose = [...todo.touched].filter((p) => w.alive("point", p) && !w.edgesAt(p).length);
  if (!loose.length) return;
  for (const ref of w.removePoints(loose)) trace.cleared.push(ref);
  trace.remove("point", loose);
  for (const p of loose) todo.points.delete(p);
  const { group } = trace.target;
  if (group !== -1 && !w.groupHasPoints(group)) for (const ref of w.removeGroup(group)) trace.cleared.push(ref);
}

/** 只写结构，起点是合法的表。失败抛 CommandCanceled，由外层命令一起撤回所有段。 */
export function settle(ctx: SettleContext, target: Target, edit: Edits, candidates?: Candidates): Trace {
  const { asset } = target, read = () => readPlanarBrep(ctx.reader, asset);
  const todo = new Pending(), trace = new LineTrace(read(), target);
  const indexOf: Candidates = candidates ?? {
    points: (g) => spatialIndexOf(ctx.derivedData).get(g),
    faces: (g) => faceBoxesOf(ctx.derivedData).get(g),
  };
  const dirty = new Set<number>();
  const first = prepare(read(), edit, trace, todo, indexOf, dirty);
  const write = (run: (w: PlanarBrepWrite) => void) => ctx.openCommand([asset], (tables) => {
    const w = writePlanarBrep(ctx.reader, tables, asset);
    run(w);
    cleanup(w, trace, todo);
  });
  write(first);
  let rounds = 0;
  while (todo.points.size || todo.edges.size) {
    const r = read(), index = indexOf.points(asset);
    const round = events(r, index, trace, todo);
    const count = round.pairs.length + round.splits.reduce((n, x) => n + x.cuts.length, 0);
    if (!count) break;
    if (rounds === LIMIT) {
      const at = round.pairs.length ? r.position(round.pairs[0].from) : round.splits[0].cuts[0].at;
      throw new CommandCanceled({ code: "settle_limit", why: `${rounds} 轮后仍有 ${count} 处${round.kind}，例如 ${at}`, rounds, count });
    }
    rounds++;
    const before = new Set(round.splits.map((x) => x.edge));
    for (const { from } of round.pairs) for (const e of r.edgesAt(from)) before.add(e);
    affected(r, indexOf, target.group, before, dirty);
    write((w) => applyRound(w, round, trace, todo));
  }
  checkPlanes(read(), todo);
  const temporary = new Set<number>();
  for (const [e, parts] of trace.edges) if (parts.every((s) => s.added === "temporary")) temporary.add(e);
  const finish = faceRound(read(), indexOf, trace, edit, dirty, false, temporary);
  if (finish || edit.removeGeneratedWires || temporary.size) {
    if (++rounds > LIMIT) throw new CommandCanceled({ code: "settle_limit", why: "点边结算已用完 32 轮，仍需定面" });
    write((w) => {
      finish?.(w);
      const loose = [...temporary];
      if (edit.removeGeneratedWires) for (const [e, parts] of trace.edges) {
        if (!temporary.has(e) && parts.every((s) => s.added) && !w.uses(e).length) loose.push(e);
      }
      if (loose.length) {
        for (const e of loose) for (const p of w.ends(e)) todo.touched.add(p);
        for (const ref of w.removeEdges(loose)) trace.cleared.push(ref);
        trace.remove("edge", loose);
      }
    });
  }
  return trace.finish(rounds);
}
