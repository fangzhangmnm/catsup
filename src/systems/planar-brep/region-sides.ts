// GPT-6（小版本、变体未知）· Codex · 2026-12-25 · BRep 第 36 刀。
// D6 续、N8。所有结果暂按规范法向的左手区域走。传方向只过恰有两个不同使用者的边。
import type { Grid, PlanarBrepRead } from "./base.ts";
import { compare, squared } from "./line-geometry.ts";
import { directed, edgeOf, start } from "./region-graph.ts";
import { sequence, type Boundary, type Result } from "./region-boundary.ts";
import type { LineTrace } from "./line-trace.ts";

interface Side { arc: number; result?: Result; front?: boolean }
type Contact = { side: Side; different: boolean; lo: Grid; hi: Grid };

function root(n: bigint) {
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const next = (x + n / x) / 2n;
    if (next >= x) return x;
    x = next;
  }
}

/** 共边的长度是整数的平方根。先用上下界比；打平时按根号内相差有理平方分组，
 *  组内精确抵消（例如一边被切成三段）。仍未决就提高精度，不用浮点相加的先后破平手。 */
function vote(lengths: Map<bigint, bigint>) {
  const terms = [...lengths].filter(([, count]) => count);
  if (!terms.length) return 0;
  for (let bits = 32n; ; bits *= 2n) {
    let sum = 0n, error = 0n;
    for (const [n, count] of terms) {
      const scaled = n << bits, v = root(scaled);
      sum += v * count;
      if (v * v !== scaled) error += count > 0n ? count : -count;
    }
    if (!error || sum > error || sum < -error) return sum > 0n ? 1 : sum < 0n ? -1 : 0;
    if (bits === 32n) {
      const groups = new Map<bigint, bigint>();
      next: for (const [n, count] of terms) {
        for (const [m, total] of groups) {
          const k = root(n * m);
          if (k * k !== n * m) continue;
          groups.set(m, total + k * count);
          continue next;
        }
        groups.set(n, n * count);
      }
      if ([...groups.values()].every((x) => !x)) return 0;
    }
  }
}

// 方向可以带小数。先把三个二进制数化成同分母再点乘，平行时确实得到零。
function direction(viewer: Grid) {
  const terms = viewer.map((v) => {
    let shift = 0;
    while (!Number.isInteger(v)) { v *= 2; shift++; }
    return { value: BigInt(v), shift };
  });
  const max = Math.max(...terms.map((t) => t.shift));
  return terms.map((t) => t.value << BigInt(max - t.shift));
}

export function orient(r: PlanarBrepRead, old: Map<number, Boundary>, results: Result[], trace: LineTrace,
  facing: (x: Result, b: Boundary) => boolean, viewer?: Grid) {
  const uses = new Map<number, Side[]>(), other = new Map<number, boolean | undefined>();
  for (const b of old.values()) for (const c of b.corners.values()) other.set(c, undefined);
  for (const x of results) {
    const b = x.from.find(({ face }) => {
      const img = trace.images.get(face);
      return !img || img.frontClockwise !== undefined || (img.role !== "side" && img.role !== "base" && !!trace.faces.get(face)?.sides.length);
    });
    if (b) x.front = r.frontClockwise(b.face) !== facing(x, b);
    for (const loop of x.loops) for (const arc of loop) {
      const e = edgeOf(arc), list = uses.get(e) ?? [];
      list.push({ arc, result: x });
      uses.set(e, list);
    }
  }
  function contacts(x: Result): Contact[] {
    const list: Contact[] = [];
    for (const loop of x.loops) for (const arc of loop) {
      const e = edgeOf(arc), sides = uses.get(e)!;
      if (sides.length === 1) for (const c of r.uses(e)) {
        if (!other.has(c)) {
          const f = r.owner(c).face;
          const value = old.has(f) ? undefined : r.frontClockwise(f);
          let t = c;
          do {
            other.set(t, value);
            t = r.corner(t).next;
          } while (t !== c);
        }
        if (other.get(c) === undefined) continue;
        sides.push({ arc: directed(r, e, r.corner(c).point), front: other.get(c)! });
      }
      const side = sides.find((u) => u.result !== x);
      if (sides.length !== 2 || !side) continue;
      const a = r.position(start(r, arc)), b = r.position(start(r, -arc));
      const [lo, hi] = compare(a, b) < 0 ? [a, b] : [b, a];
      list.push({ side, different: arc === side.arc, lo, hi });
    }
    return list.sort((a, b) => compare(a.lo, b.lo) || compare(a.hi, b.hi));
  }
  // 推拉先从帽接侧壁，再让底接侧壁。一般新面同片广搜，闭路冲突保留首次到达的结果。
  const base = (x: Result) => x.from.some((b) => trace.images.get(b.face)?.role === "base");
  const eye = viewer && direction(viewer);
  for (const bottom of [false, true]) for (const first of results) {
    if (first.front !== undefined || base(first) !== bottom) continue;
    const relative = new Map<Result, boolean>([[first, false]]), lengths = new Map<bigint, bigint>();
    for (const [x, turn] of relative) for (const { side, different, lo, hi } of contacts(x)) {
      const required = turn !== different;
      const known = side.result?.front ?? side.front;
      if (known !== undefined) {
        const d = squared(lo, hi);
        lengths.set(d, (lengths.get(d) ?? 0n) + (known !== required ? 1n : -1n));
      } else if (side.result && !relative.has(side.result) && base(side.result) === bottom) relative.set(side.result, required);
    }
    const score = vote(lengths);
    let flip = score > 0;
    if (eye && !score) {
      for (const x of [...relative.keys()].sort((a, b) => sequence(a.key, b.key))) {
        const n = x.s.n, dot = eye[0] * n[0] + eye[1] * n[1] + eye[2] * n[2];
        if (dot) { flip = (dot < 0n) !== relative.get(x)!; break; }
      }
    }
    for (const [x, turn] of relative) x.front = flip !== turn;
  }
}
