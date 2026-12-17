// src/systems/paint/flood-pieces.ts —— 模型的表面翻成画画的漫延听得懂的「几块」：从一个 texel 往外走，另外挨着谁、哪里算墙。
// created 2026-12-17 by Claude Opus 5.5（绘制工单 ai-docs/20261209-paint-workorder.md 第 72 刀；user 12-17：「你一格，比如说往左走，可能会碰到两三格」）。只读，node 里能跑。
//
// 一块 = 「每一格归谁」里的一块（一张存着的面）。一块里面画画自己走；走到块的边上才问这里（FloodPieces.next）。答的照最后那一份（镜出来的、细分出来的都在里面）：
//   · 两张面共用的边在 UV 上是同一条 = 平的：旁边那一格就是旁边那一格。
//   · 在 UV 上是两条（UV 接缝）= 这一格压着这条边的哪一截，对面压着同一截的每一格都挨着（0 格、1 格、好几格）。两侧同一个判法：重叠的长度大于零；只碰到端点不算。
//     过去之后坐标怎么转 = 沿边的方向对沿边的方向、出去对进来，再乘两段边在 UV 上的长度比（对面 ÷ 这边）：向量一直是用当地的 texel 写的同一处，绕一圈回来不变。
//     容隙照当地的 texel 数（user 12-17）：和 r 比的是当地的长度。同一片里大小最多差几倍交给画画（stretch），向量传到 r × stretch 才停。
//     （2026-12-17 Claude Opus 5.5，第 73 刀重新打开的第 1 处：之前只转不缩，密度不一样的接缝上绕几圈向量短到 0，容隙开着时漏填一大块。）
//   · 要停的边 = 过不去，容隙把它当成外面贴着一格墙。没有对面的边（开口）= 过不去，不是墙，和画布的边一样。
// 要停的边只有这里一处判（StopAt）：棱（evaluated sharp_edge）、标了的 UV 接缝（uv_seam），碰到任何一种就停；auxiliary 永远不停（ai-docs/talks/20261215-bucket-stop-edges-and-auxiliary.md）。
// 内存：一条边几个数，加一张粗格子的索引。没有一格一行的表：接缝对面是哪几格走到的时候当场算，用完就丢。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { derivedAttributesOf } from "../../derived-data/of-document.ts";
import type { TexelOwnersOf } from "../../derived-data/texel-owners/index.ts";
import type { PaintingFloodPieces } from "../../paint-blob/painting.ts";
import type { CommandContext } from "../api/registry.ts";
import { hasPolygon, type PaintFinalSurface } from "./reads.ts";

export interface StopAt { readonly sharp: boolean; readonly uvSeam: boolean }

/** 一条边上的一张面：h = 它在环上的第几格（角 = ringCorner[h]，从这个角到下一个角就是这条边）。 */
interface Side { readonly face: number; readonly c0: number; readonly c1: number; readonly p0: number }
interface Edge { readonly sides: readonly Side[]; readonly stop: boolean }

/** 最后那一份上的边：每条有哪几张面、停不停。 */
export function surfaceEdges(ctx: Pick<CommandContext, "derivedData">, asset: Guid, surface: PaintFinalSurface, stopAt: StopAt): readonly Edge[] {
  const t = derivedAttributesOf(ctx.derivedData).get(asset).final, { mesh } = surface, edgeOf = t.column("corner", "edge"), names = new Set(t.columns("edge").map((c) => c.name));
  const mark = (name: string, on = true): ArrayLike<number> | null => (on && names.has(name) ? t.column("edge", name) : null), sharp = mark("sharp_edge", stopAt.sharp), seam = mark("uv_seam", stopAt.uvSeam), aux = mark("auxiliary");
  const sides = new Map<number, Side[]>();
  for (let f = 0; f < mesh.faceRows; f++) for (let s = mesh.ringStart[f], e = mesh.ringStart[f + 1], j = s; j < e; j++) {
    const c0 = mesh.ringCorner[j], k = j + 1 < e ? j + 1 : s, edge = edgeOf[c0], side = { face: f, c0, c1: mesh.ringCorner[k], p0: mesh.ringPoint[j] }, had = sides.get(edge);
    if (had) had.push(side); else sides.set(edge, [side]);
  }
  return [...sides].map(([e, s]) => ({ sides: s, stop: !aux?.[e] && !!(sharp?.[e] || seam?.[e]) }));
}

class Union {
  private readonly up: Int32Array;
  constructor(n: number) { this.up = Int32Array.from({ length: n }, (_, i) => i); }
  find(i: number): number { while (this.up[i] !== i) i = this.up[i] = this.up[this.up[i]]; return i; }
  join(a: number, b: number): void { this.up[this.find(a)] = this.find(b); }
}

/** 一张面的一条边在 UV 上的那一段。link = 对面那一段在 segs 里的号（同样从同一个端点往另一个走）；墙、平的要停的边 = −1。 */
interface Seg { readonly ax: number; readonly ay: number; readonly bx: number; readonly by: number; /** 往面里面的方向（长 1）。 */ readonly nx: number; readonly ny: number; readonly block: number; readonly kind: "link" | "wall" | "inner"; link: number }
const BUCKET = 16;

/** 线段落在闭的一格 [x, x + 1] × [y, y + 1] 里的那一截的两头（0–1）；不到一段 = null。 */
function within(s: Seg, x: number, y: number): readonly [number, number] | null {
  let t0 = 0, t1 = 1;
  const dx = s.bx - s.ax, dy = s.by - s.ay;
  for (let k = 0; k < 4; k++) {
    const p = k === 0 ? -dx : k === 1 ? dx : k === 2 ? -dy : dy, q = k === 0 ? s.ax - x : k === 1 ? x + 1 - s.ax : k === 2 ? s.ay - y : y + 1 - s.ay;
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
  }
  return t0 < t1 ? [t0, t1] : null;
}
/** 从格 (x, y) 的中心平着走一格（dx、dy 一个是 ±1）穿不穿过这一段。中心正好在线上 = 算在数小的那一边，所以首尾相接的几段之间没有缝。 */
function crosses(s: Seg, x: number, y: number, dx: number, dy: number): boolean {
  const flat = dy === 0, c = (flat ? y : x) + 0.5, from = (flat ? x + Math.min(dx, 0) : y + Math.min(dy, 0)) + 0.5;
  const a = flat ? s.ay : s.ax, b = flat ? s.by : s.bx, u = flat ? s.ax : s.ay, v = flat ? s.bx : s.by;
  if ((a > c) === (b > c)) return false;
  const at = u + ((c - a) / (b - a)) * (v - u);
  return at > from && at <= from + 1;
}

/** 画画的漫延要的那一份。owners、surface 用到这一次漫延做完为止，中间不许写文档。 */
export function floodPieces(edges: readonly Edge[], surface: PaintFinalSurface, owners: TexelOwnersOf): PaintingFloodPieces {
  const uv = surface.uv!, n = owners.blockFaces.length, chart = new Union(n), region = new Union(n), segs: Seg[] = [], buckets = new Map<number, number[]>(), across = Math.ceil(owners.width / BUCKET) + 2;
  const turn = new Map<number, number>();
  /** 一圈在 UV 上往哪边绕：面积为正 = 1。 */
  const turnOf = (f: number): number => {
    let got = turn.get(f);
    if (got === undefined) { const r = surface.mesh; let a = 0; for (let s = r.ringStart[f], e = r.ringStart[f + 1], j = e - 1, i = s; i < e; j = i++) { const p = 2 * r.ringCorner[j], q = 2 * r.ringCorner[i]; a += uv[p] * uv[q + 1] - uv[q] * uv[p + 1]; } turn.set(f, got = a > 0 ? 1 : -1); }
    return got;
  };
  /** 这张面的这条边，从 first 那个点往另一头走。 */
  const segOf = (s: Side, first: number, kind: Seg["kind"]): Seg | null => {
    const same = s.p0 === first, a = 2 * (same ? s.c0 : s.c1), b = 2 * (same ? s.c1 : s.c0), dx = uv[b] - uv[a], dy = uv[b + 1] - uv[a + 1], l = hypot(dx, dy), way = (same ? 1 : -1) * turnOf(s.face);
    return l > 0 ? { ax: uv[a], ay: uv[a + 1], bx: uv[b], by: uv[b + 1], nx: (-dy / l) * way, ny: (dx / l) * way, block: owners.blockOf(s.face), kind, link: -1 } : null;
  };
  const add = (s: Seg): number => {
    const i = segs.push(s) - 1, steep = Math.abs(s.by - s.ay) > Math.abs(s.bx - s.ax);
    // 一条一条横着（或者竖着）的桶里走，每条只放这一段经过的那几个；四周多放一格，正好躺在桶边上的也找得到
    const [p0, p1, q0, q1] = steep ? [s.ay, s.by, s.ax, s.bx] : [s.ax, s.bx, s.ay, s.by], lo = Math.min(p0, p1) - 1, hi = Math.max(p0, p1) + 1;
    for (let k = Math.max(0, Math.floor(lo / BUCKET)); k * BUCKET <= hi; k++) {
      const at = (p: number): number => q0 + ((Math.min(Math.max(p, Math.min(p0, p1)), Math.max(p0, p1)) - p0) / (p1 - p0)) * (q1 - q0), u = at(k * BUCKET - 1), v = at((k + 1) * BUCKET + 1);
      for (let m = Math.max(0, Math.floor((Math.min(u, v) - 1) / BUCKET)); m * BUCKET <= Math.max(u, v) + 1; m++) { const key = steep ? k * across + m : m * across + k, had = buckets.get(key); if (had) had.push(i); else buckets.set(key, [i]); }
    }
    return i;
  };
  for (const { sides, stop } of edges) {
    const on = sides.filter((s) => owners.blockOf(s.face) >= 0);
    for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
      const A = on[i], B = on[j], a = segOf(A, A.p0, stop ? "wall" : "link"), b = segOf(B, A.p0, stop ? "wall" : "link");
      if (!a || !b) continue;
      if (!stop) region.join(a.block, b.block);
      const same = a.ax === b.ax && a.ay === b.ay && a.bx === b.bx && a.by === b.by;
      if (same) chart.join(a.block, b.block);
      if (same && a.nx * b.nx + a.ny * b.ny < 0) { if (stop && a.block !== b.block) add({ ...a, kind: "inner" }); }   // 平的
      else if (stop) { add(a); add(b); }
      else { const k = add(a), m = add(b); segs[k].link = m; segs[m].link = k; }   // 接缝；镜像面两边叠在同一批 texel 上的也走这一条（过去 = 折回来）
    }
  }
  const chartOf = Int32Array.from({ length: n }, (_, i) => chart.find(i)), stretch = stretchOf(segs, chartOf), regionOf = Int32Array.from({ length: n }, (_, i) => region.find(i));
  const centred = (x: number, y: number): boolean => { const s = owners.sample(x, y); return s !== null && s.u === x + 0.5 && s.v === y + 0.5; };
  return {
    map: { ids: owners.owner, rects: [{ x: 0, y: 0, w: owners.width, h: owners.height, offset: 0, stride: owners.width }] }, nobody: owners.nobody, stretch,
    next(x, y, to, wall) {
      const me = owners.blockAt(x, y), here = buckets.get(Math.floor(y / BUCKET) * across + Math.floor(x / BUCKET)) ?? [];
      for (let k = 0; k < 4; k++) {
        const dx = k === 0 ? -1 : k === 1 ? 1 : 0, dy = k === 2 ? -1 : k === 3 ? 1 : 0, b = owners.blockAt(x + dx, y + dy);
        if (b < 0 || b === me || chartOf[b] !== chartOf[me]) continue;
        // 两格的中心都在面里面 = 看中间有没有要停的边；有一格只是被面蹭到（中心在外面）= 还要看两块是不是一片，不然会从要停的边的尽头绕过去
        const blocked = here.some((i) => segs[i].kind !== "link" && crosses(segs[i], x, y, dx, dy)) || (regionOf[b] !== regionOf[me]) && !(centred(x, y) && centred(x + dx, y + dy));
        if (blocked) wall(dx, dy); else to(x + dx, y + dy, 1, 0, 0, 1, dx, dy);
      }
      for (const i of here) {
        const s = segs[i];
        if (s.kind === "inner" || chartOf[s.block] !== chartOf[me]) continue;
        const a = within(s, x, y);
        if (!a) continue;
        if (s.kind === "wall") { const t = (a[0] + a[1]) / 2; wall(s.ax + t * (s.bx - s.ax) - x - 0.5 - s.nx / 2, s.ay + t * (s.by - s.ay) - y - 0.5 - s.ny / 2); continue; }
        const o = segs[s.link], ox = o.bx - o.ax, oy = o.by - o.ay, u0 = o.ax + a[0] * ox, u1 = o.ax + a[1] * ox, v0 = o.ay + a[0] * oy, v1 = o.ay + a[1] * oy;
        const ls = hypot(s.bx - s.ax, s.by - s.ay), lo = hypot(ox, oy), sx = (s.bx - s.ax) / ls, sy = (s.by - s.ay) / ls, tx = ox / lo, ty = oy / lo;
        const k = lo / ls, A = k * (tx * sx - o.nx * s.nx), B = k * (tx * sy - o.nx * s.ny), C = k * (ty * sx - o.ny * s.nx), D = k * (ty * sy - o.ny * s.ny);   // 沿边 → 沿边，出去 → 进来，大小照两段边的长度比
        for (let Y = Math.max(0, Math.ceil(Math.min(v0, v1)) - 1); Y <= Math.max(v0, v1); Y++) for (let X = Math.max(0, Math.ceil(Math.min(u0, u1)) - 1); X <= Math.max(u0, u1); X++) {
          const q = owners.blockAt(X, Y), c = q < 0 || chartOf[q] !== chartOf[o.block] ? null : within(o, X, Y), t0 = c && Math.max(a[0], c[0]), t1 = c && Math.min(a[1], c[1]);
          if (c === null || !(t0! < t1!)) continue;
          const t = (t0! + t1!) / 2, px = s.ax + t * (s.bx - s.ax) - x - 0.5, py = s.ay + t * (s.by - s.ay) - y - 0.5;
          to(X, Y, A, B, C, D, A * px + B * py - (o.ax + t * ox - X - 0.5), C * px + D * py - (o.ay + t * oy - Y - 0.5));
        }
      }
    },
  };
}

/** 一片里 chart 和 chart 的 texel 大小最多差几倍：沿接缝把相对大小推过去（第一次推到的为准），每一片取最大 ÷ 最小。 */
function stretchOf(segs: readonly Seg[], chartOf: Int32Array): number {
  const next = new Map<number, [number, number][]>(), scale = new Map<number, number>();
  for (const s of segs) if (s.kind === "link") {
    const o = segs[s.link], a = chartOf[s.block], b = chartOf[o.block], k = hypot(o.bx - o.ax, o.by - o.ay) / hypot(s.bx - s.ax, s.by - s.ay), had = next.get(a);
    if (a !== b) { if (had) had.push([b, k]); else next.set(a, [[b, k]]); }
  }
  let most = 1;
  for (const from of next.keys()) {
    if (scale.has(from)) continue;
    let lo = 1, hi = 1;
    const stack = [from]; scale.set(from, 1);
    for (let c = stack.pop(); c !== undefined; c = stack.pop()) for (const [d, k] of next.get(c) ?? []) if (!scale.has(d)) { const v = scale.get(c)! * k; scale.set(d, v); lo = Math.min(lo, v); hi = Math.max(hi, v); stack.push(d); }
    most = Math.max(most, hi / lo);
  }
  return most;
}

/** 漫延到了一张面的边上、对面那张还没有位置：从这几张起，没有位置的面隔着不停的边连着的一片，换成存着的面。reached(x, y) = 这一格在漫延的那一片里。 */
export function unplacedFrom(edges: readonly Edge[], surface: PaintFinalSurface, owners: TexelOwnersOf | null, start: { readonly storedFace: number } | { readonly reached: (x: number, y: number) => boolean }): Set<number> {
  const uv = surface.uv!, open = edges.filter((e) => !e.stop), bare = (f: number): boolean => surface.storedFace(f) >= 0 && !hasPolygon(surface, f), next = new Map<number, number[]>(), stack: number[] = [], seen = new Set<number>(), out = new Set<number>();
  const take = (f: number): void => { if (!seen.has(f)) { seen.add(f); stack.push(f); } };
  for (const { sides } of open) for (const s of sides) if (bare(s.face)) for (const o of sides) if (o !== s) { if (bare(o.face)) { const had = next.get(s.face); if (had) had.push(o.face); else next.set(s.face, [o.face]); }
    else if ("reached" in start && owners && touches(uv, o, owners, start.reached)) take(s.face); }
  if ("storedFace" in start) for (let f = 0; f < surface.mesh.faceRows; f++) if (surface.storedFace(f) === start.storedFace && bare(f)) take(f);
  for (let f = stack.pop(); f !== undefined; f = stack.pop()) { out.add(surface.storedFace(f)); for (const g of next.get(f) ?? []) take(g); }
  return out;
}
/** 沿着这条边压着的格里有没有 reached 的。 */
function touches(uv: ArrayLike<number>, s: Side, owners: TexelOwnersOf, reached: (x: number, y: number) => boolean): boolean {
  const block = owners.blockOf(s.face);
  if (block < 0) return false;
  const ax = uv[2 * s.c0], ay = uv[2 * s.c0 + 1], dx = uv[2 * s.c1] - ax, dy = uv[2 * s.c1 + 1] - ay, steps = Math.max(1, Math.ceil(2 * hypot(dx, dy)));
  for (let i = 0; i <= steps; i++) { const u = ax + (i / steps) * dx, v = ay + (i / steps) * dy; for (let y = Math.ceil(v) - 1; y <= Math.floor(v); y++) for (let x = Math.ceil(u) - 1; x <= Math.floor(u); x++) if (owners.blockAt(x, y) === block && reached(x, y)) return true; }
  return false;
}
