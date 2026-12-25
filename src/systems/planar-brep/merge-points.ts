// src/systems/planar-brep/merge-points.ts —— 并点：照底座的原子写出来的复合动作。
// created 2026-12-25 by Claude Code（BRep 工单第 31 刀）。规矩和例子 = ai-docs/20261222-planar-brep-engine-proposal.md 第二节「复合动作：并点」。
//
// 不是原子：它会连带改圈、删面、删洞、把同一张面的两圈接成一圈。只看表里谁是谁，不看位置在哪。
// 定义 = mergePoints 上面写的那一串原子。以后要快 = 在底座里加一份直接的实现，拿这一份对拍（同一份几何、同样的来历，不看行号）。
import type { CornerSlot, FaceLoops, LoopSpec, Owner, PlanarBrepWrite, Reference } from "./base.ts";

/** 一对并点的报告。旧行看这一对开始时，added 看这一对结束时，后面仍可能消失。 */
export interface Merged {
  /** from 和 into 之间那条边：没了。 */
  readonly collapsedEdges: readonly number[];
  /** from 上的边（from，x）没了，接替它的是已经在的（into，x）= kept。 */
  readonly mergedEdges: readonly { readonly dead: number; readonly kept: number }[];
  /** from 上的边（from，x）没了，接替它的是为它新加的（into，x）= added。 */
  readonly replacedEdges: readonly { readonly dead: number; readonly added: number }[];
  /** 只报这一对结束时还在、由 from 改指到 into 的角。 */
  readonly movedCorners: readonly number[];
  /** 留下的圈上，多个连续位置缩成一个。corners 含 kept，照正面走向（frontClockwise 假 = 沿 next，真 = 逆着 next），从入口到出口。
   *  记录的是角的每次经过。没缩在一起的两次经过不共用来历。 */
  readonly cornerRuns: readonly { readonly kept: number; readonly corners: readonly number[] }[];
  /** 这次换圈实际删掉的全部角，含 cornerRuns 里除 kept 外的角。整圈删掉只报删除。 */
  readonly removedCorners: readonly number[];
  /** 实际删掉的全部洞和面。fused 里的 hole 计入 removedHoles 一次。 */
  readonly removedHoles: readonly number[];
  readonly removedFaces: readonly number[];
  /** 两圈在 at 临时接起来。hole 是撤下的洞行，keptHole 是另一行洞，−1 表示外圈。
   *  cuts 是在两圈上选的两个角，先报续用圈再报撤下圈。两次经过各自保留。 */
  readonly fused: readonly {
    readonly face: number; readonly hole: number; readonly keptHole: number; readonly at: number;
    readonly cuts: readonly [number, number];
  }[];
  /** 汇总这对并点中换圈、删边、删点清掉的格。 */
  readonly cleared: readonly Reference[];
}

/** 缩完的圈上的一个位置：corners = 缩在一起的角，照正面走向；kept = 留下的那个；moved = 它原来在 from 上，要改指。 */
interface Place { readonly corners: readonly number[]; readonly kept: number; readonly atInto: boolean; readonly moved: boolean }

/** 把一圈上的 from 当成 into，连续的同点（跨首尾也算）缩成一个位置。交回照圈存着的先后，圈原来的首角在第 0 个位置里。整圈都是同一个点 = 空的。
 *  一段里有好几个角 = 留照正面走向最后一个原本就在 into 上的（正面走向：frontClockwise 假 = 沿 next，真 = 逆着 next）。 */
function shrink(ring: readonly number[], pointOf: (corner: number) => number, frontClockwise: boolean, from: number, into: number): Place[] {
  const n = ring.length, points = ring.map((c) => { const p = pointOf(c); return p === from ? into : p; });
  const start = points.findIndex((p, i) => p !== points[(i + n - 1) % n]);
  if (start < 0) return [];
  const runs: number[][] = [];
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (k && points[i] === points[(i + n - 1) % n]) runs[runs.length - 1].push(ring[i]); else runs.push([ring[i]]);
  }
  const first = runs.findIndex((run) => run.includes(ring[0]));
  return [...runs.slice(first), ...runs.slice(0, first)].map((run) => {
    if (frontClockwise) run.reverse();
    let kept = run[0];
    for (const c of run) if (pointOf(c) === into) kept = c;   // 只有一个角的 = 它自己
    const was = pointOf(kept);
    return { corners: run, kept, atInto: was === from || was === into, moved: was === from };
  });
}

function mergeOne(write: PlanarBrepWrite, from: number, into: number): Merged {
  // 1. from 的每个邻居到 into 要有边：没有的先加上（旧边写着的方向照旧）
  const edges = write.edgesAt(from), collapsedEdges: number[] = [], mergedEdges: { dead: number; kept: number }[] = [], missing: number[] = [], pairs: number[] = [];
  for (const e of edges) {
    const [a, b] = write.ends(e), x = a === from ? b : a;
    if (x === into) { collapsedEdges.push(e); continue; }
    const kept = write.edgeBetween(into, x);
    if (kept >= 0) mergedEdges.push({ dead: e, kept });
    else { missing.push(e); pairs.push(a === from ? into : a, b === from ? into : b); }
  }
  const added = write.addEdges(pairs);

  // 2. 经过 from 的圈：先缩，再数，再接。同一张面最多一圈经过 from（各圈不共点）
  const pointOf = (c: number): number => write.corner(c).point;
  const ringFrom = (first: number): number[] => { const ring: number[] = []; let c = first; do { ring.push(c); c = write.corner(c).next; } while (c !== first); return ring; };
  const firstOf = (o: Owner): number => (o.hole < 0 ? write.outer(o.face) : write.hole(o.hole).corner);
  /** 经过一个点的每一圈一次。 */
  const ringsAt = (point: number): { readonly owner: Owner; readonly ring: readonly number[] }[] => {
    const seen = new Set<number>(), out: { owner: Owner; ring: number[] }[] = [];
    for (const c of write.cornersAt(point)) {
      if (seen.has(c)) continue;
      const owner = write.owner(c), ring = ringFrom(firstOf(owner));
      for (const x of ring) seen.add(x);
      out.push({ owner, ring });
    }
    return out;
  };
  let atInto: Map<number, { readonly owner: Owner; readonly ring: readonly number[] }[]> | null = null;
  /** 这张面另外一圈（不是 mine）经过 into 的。只在这张面不止一圈时才问；问一次把 into 上的圈走一遍。 */
  const otherRing = (mine: Owner): { readonly owner: Owner; readonly ring: readonly number[] } | undefined => {
    if (mine.hole < 0 && !write.holes(mine.face).length) return undefined;
    if (!atInto) { atInto = new Map(); for (const r of ringsAt(into)) atInto.set(r.owner.face, [...(atInto.get(r.owner.face) ?? []), r]); }
    return atInto.get(mine.face)?.find((r) => r.owner.hole !== mine.hole);
  };

  const faces: FaceLoops[] = [], removedFaces: number[] = [], fused: Merged["fused"][number][] = [], places: Place[] = [];
  const slot = (p: Place): CornerSlot => (p.moved ? { move: p.kept, to: into } : { keep: p.kept });
  for (const { owner, ring } of ringsAt(from)) {
    const { face, hole } = owner, left = shrink(ring, pointOf, write.frontClockwise(face), from, into);
    if (left.length < 3) { if (hole < 0) removedFaces.push(face); else faces.push({ face, dropHoles: [hole] }); continue; }
    places.push(...left);
    const other = otherRing(owner);
    if (!other) { const loop: LoopSpec = { corners: left.map(slot) }; faces.push(hole < 0 ? { face, outer: loop } : { face, holes: [{ hole, loop }] }); continue; }
    // 接圈：外圈和洞留外圈；两洞留原来经过 into 的那一行
    const theirs: Place[] = other.ring.map((c) => ({ corners: [c], kept: c, atInto: pointOf(c) === into, moved: false }));
    const [stay, drop, keptHole, gone] = hole < 0 ? [left, theirs, -1, other.owner.hole] : [theirs, left, other.owner.hole, hole];
    const i = stay.findIndex((p) => p.atInto), j = drop.findIndex((p) => p.atInto);
    // 两个前角互换下一个：…→前角 i→角 j→…→前角 j→角 i→…。续用圈的第 0 个位置还排在头一个（i = 0 时撤下的圈接在末尾）
    const cut = i || stay.length;
    const loop: LoopSpec = { corners: [...stay.slice(0, cut), ...drop.slice(j), ...drop.slice(0, j), ...stay.slice(cut)].map(slot) };
    faces.push(keptHole < 0 ? { face, outer: loop, dropHoles: [gone] } : { face, holes: [{ hole: keptHole, loop }], dropHoles: [gone] });
    fused.push({ face, hole: gone, keptHole, at: into, cuts: [stay[i].kept, drop[j].kept] });
  }
  const loops = faces.length || removedFaces.length ? write.setLoops(faces, removedFaces) : null;

  // 3. 这时没有角用 from 上的边了；4. 没有边连着 from 了
  const cleared = [...(loops?.cleared ?? []), ...write.removeEdges(edges), ...write.removePoints([from])];
  return {
    collapsedEdges, mergedEdges, replacedEdges: missing.map((dead, k) => ({ dead, added: added + k })),
    movedCorners: places.filter((p) => p.moved).map((p) => p.kept),
    cornerRuns: places.filter((p) => p.corners.length > 1).map(({ kept, corners }) => ({ kept, corners })),
    removedCorners: loops?.removedCorners ?? [], removedHoles: loops?.removedHoles ?? [], removedFaces, fused, cleared,
  };
}

/** 并点：先查点名。照给定先后，每对须为两个不同的活点，先前的 from 已死。整批点名不合法则一格不写。
 *  结果与 pairs 一一对应，同序接来历。后一对看前一对做完的样子。距离和归属由结算机筛。
 *  照原子的定义，四步（先后不能换：改道要用的边得先在）：
 *    1. from 的每个邻居 x（into 除外）：into 和 x 之间没有边就加一条（addEdges）。
 *    2. 换圈一次（setLoops）。先在圈上把 from 当 into，跨首尾的连续同点也缩成一个，隔开的不缩。
 *       单独的 from 用 move。连续一段留正面走向最后一个旧 into，整圈同点直接删圈。先缩再数，再接圈。
 *       不足三个角删洞或删面连洞。余下同面共点的两圈照提案第二节接成一圈，存续的洞指定旧行。
 *    3. 删掉 from 上所有的边（removeEdges）：这时没有角用它们了。
 *    4. 删点 from（removePoints）。
 *  例（四边形 ABCD、没有对角线，A 并进 B）：加边 BD；圈 A→B→C→D 换成 B→C→D（D 的角改走 BD）；删 AB、AD；删 A。
 *  工作量：两端的关联项、涉及的圈长和连带删掉的行。 */
export function mergePoints(write: PlanarBrepWrite, pairs: readonly { readonly from: number; readonly into: number }[]): readonly Merged[] {
  const gone = new Set<number>();
  for (const { from, into } of pairs) {
    for (const p of [from, into]) if (!write.alive("point", p) || gone.has(p)) throw new Error(`planar_brep.mergePoints: point ${p} is not a live point here (merging ${from} into ${into})`);
    if (from === into) throw new Error(`planar_brep.mergePoints: point ${from} into itself`);
    gone.add(from);
  }
  return pairs.map(({ from, into }) => mergeOne(write, from, into));
}
