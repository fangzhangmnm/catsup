// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 35 刀。
// 明确点名的度二点整串验，绝不逐点放宽折线。相邻边必须有同一批面、同一套标记。
import { CommandCanceled } from "../api/index.ts";
import type { PlanarBrepRead, PlanarBrepWrite, Segment } from "./base.ts";
import { compare, near, ONE, order, project, R, ZERO } from "./line-geometry.ts";
import { flipped, type LineTrace, type Strand } from "./line-trace.ts";
import type { Pending } from "./line-events.ts";

function reject(why: string): never { throw new CommandCanceled({ code: "cannot_dissolve", why }); }
export function dissolution(r: PlanarBrepRead, points: ReadonlySet<number>, trace: LineTrace, todo: Pending) {
  const chains: { inside: number[]; lines: number[]; start: number; parts: Strand[] }[] = [];
  const edges = new Map<number, readonly number[]>(), ends = new Set<string>();
  const other = (e: number, p: number) => { const [a, b] = r.ends(e); return p === a ? b : a; };
  const columns = r.columns("edge").filter((c) => c.name !== "point");
  for (const p of points) {
    const pair = r.edgesAt(p);
    if (pair.length !== 2) reject(`${r.position(p)} 连着 ${pair.length} 条边`);
    for (const c of r.cornersAt(p)) if (r.corner(c).edge === r.corner(r.previous(c)).edge) reject(`圈在 ${r.position(p)} 处折返`);
    for (const col of columns) {
      const a = r.cells("edge", col.name, [pair[0]]), b = r.cells("edge", col.name, [pair[1]]);
      if (a.some((v, i) => v !== b[i])) reject(`${r.position(p)} 处 ${col.name} 不同`);
    }
    edges.set(p, pair);
  }
  const visited = new Set<number>();
  for (const [p, pair] of edges) for (const e of pair) {
    let a = other(e, p);
    if (points.has(a) || visited.has(p)) continue;
    const path = [a], lines: number[] = [];
    let at = p, last = e;
    while (points.has(at)) {
      visited.add(at);
      lines.push(last);
      path.push(at);
      const [x, y] = edges.get(at)!;
      last = last === x ? y : x;
      at = other(last, at);
    }
    path.push(at);
    lines.push(last);
    if (compare(r.position(a), r.position(at)) > 0) { path.reverse(); lines.reverse(); [a, at] = [at, a]; }
    const line: Segment = [r.position(a), r.position(at)], key = line.join();
    if (a === at || ends.has(key) || r.edgeBetween(a, at) >= 0) reject(`溶解后闭回或重边 ${line}`);
    ends.add(key);
    const parts: Strand[] = [];
    let lo = ZERO;
    for (let i = 0; i < lines.length; i++) {
      const x = r.position(path[i + 1]), hi = i + 1 === lines.length ? ONE : project(x, line);
      if (!near(x, line) || order(lo, hi) >= 0) reject(`原点 ${x} 到最终段 ${line} 超过 ${R} 格或次序倒退`);
      const source = trace.line(r, lines[i])[0];
      parts.push({ ...(r.ends(lines[i])[0] === path[i] ? source : flipped(source)), lo, hi });
      lo = hi;
    }
    chains.push({ inside: path.slice(1, -1), lines, start: a, parts });
  }
  if (visited.size < points.size) reject("整圈没有保留的端点");
  return (w: PlanarBrepWrite): void => {
    const rows = chains.flatMap((c) => c.inside);
    const out = w.joinEdges(rows);
    for (const ref of out.cleared) trace.cleared.push(ref);
    for (const { removed, corners } of out.joined) {
      trace.remove("edge", [removed]);
      trace.remove("corner", corners);
    }
    trace.remove("point", rows);
    for (const { lines, start, parts } of chains) {
      const kept = lines.find((e) => w.alive("edge", e))!;
      trace.edges.set(kept, w.ends(kept)[0] === start ? parts : parts.map(flipped));
      todo.edges.add(kept);
    }
  };
}
