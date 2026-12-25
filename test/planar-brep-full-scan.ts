// test/planar-brep-full-scan.ts —— 两种候选（点边的 near、面包围盒的 intersecting）的笨办法：每次从表上全扫一遍，交和产品一样的样子。不叫 .test.ts。
// created 2026-12-25 by Claude Code（BRep 工单第 32 刀）。样子 = 接口头文件的 Candidates（ai-docs/20261222-planar-brep-engine-proposal.d.ts）。
// 两种用法：
//   · 递给结算机当候选，和产品的索引各跑一遍，结果要一样（只差在精筛之前多报了多少、先后）；wide = 活着的全交，mix = 打乱先后。
//   · covers：产品的索引交回的包含全扫算出来的每一个。
import type { AssetReader, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { NearTarget, Position } from "../src/derived-data/spatial-index/index.ts";
import { readPlanarBrep, type Grid, type PlanarBrepRead } from "../src/systems/planar-brep/index.ts";
import { compareSegments } from "../src/utilities/exact-math/distance.ts";
import type { Candidates } from "../ai-docs/20261222-planar-brep-engine-proposal.d.ts";

const live = (r: PlanarBrepRead, d: "point" | "edge" | "face"): number[] => Array.from({ length: r.end(d) }, (_, i) => i).filter((i) => r.alive(d, i));
const xyz = (p: Position) => ({ x: p[0], y: p[1], z: p[2] });

/** 全扫的候选。写过表不用重新拿：每问一次都照表现在的样子扫。wide = 不筛，活着的全交；mix = 先后怎么排（默认照行号）。 */
export function fullScan(reader: AssetReader, options: { readonly wide?: boolean; readonly mix?: <T>(xs: readonly T[]) => T[] } = {}): Candidates {
  const mix = options.mix ?? (<T>(xs: readonly T[]): T[] => [...xs]);
  return {
    points: (asset: Guid) => ({
      near(what: NearTarget, d: number) {
        const r = readPlanarBrep(reader, asset), segment = (e: number): readonly [Grid, Grid] => { const [a, b] = r.ends(e); return [r.position(a), r.position(b)]; };
        let q: readonly [Position, Position];
        if ("point" in what) q = [r.position(what.point), r.position(what.point)];
        else if ("edge" in what) q = segment(what.edge);
        else q = typeof what[0] === "number" ? [what as Position, what as Position] : (what as readonly [Position, Position]);
        // 精确的距离只收整数格：不是整数的先取整，每个分量最多挪半格，距离另放一格
        const whole = q.every((p) => p.every(Number.isInteger)), reach = Math.ceil(d) + (whole ? 0 : 1), [a, b] = q.map((p) => xyz([Math.round(p[0]), Math.round(p[1]), Math.round(p[2])]));
        const near = (s: Position, t: Position): boolean => options.wide === true || compareSegments(a, b, xyz(s), xyz(t), reach) <= 0;
        return {
          points: Int32Array.from(mix(live(r, "point").filter((p) => near(r.position(p), r.position(p))))),
          edges: Int32Array.from(mix(live(r, "edge").filter((e) => near(...segment(e))))),
        };
      },
    }),
    faces: (asset: Guid) => ({
      // 盒 = 外圈各点逐轴的最小和最大（提案第四节），闭盒相交
      intersecting(lower: Grid, upper: Grid) {
        const r = readPlanarBrep(reader, asset);
        return mix(live(r, "face").filter((f) => {
          if (options.wide) return true;
          const ring: Grid[] = [], first = r.outer(f);
          let c = first;
          do { const x = r.corner(c); ring.push(r.position(x.point)); c = x.next; } while (c !== first);
          return [0, 1, 2].every((k) => Math.min(...ring.map((p) => p[k])) <= upper[k] && Math.max(...ring.map((p) => p[k])) >= lower[k]);
        }));
      },
    }),
  };
}

/** 产品的候选没有漏：拿这份几何里每个点、每条边（各按几个距离）、每张面的盒去问，全扫有的它都有，而且没有交死行。对 = null。 */
export function covers(got: Partial<Candidates>, reader: AssetReader, asset: Guid, distances: readonly number[]): string | null {
  const want = fullScan(reader), r = readPlanarBrep(reader, asset);
  const lacking = (have: Iterable<number>, need: Iterable<number>, d: "point" | "edge" | "face", what: string): string | null => {
    const set = new Set(have), missed = [...need].filter((i) => !set.has(i)), dead = [...set].filter((i) => !r.alive(d, i));
    return missed.length ? `${what}：漏了 ${d} ${missed.join("、")}` : dead.length ? `${what}：交了不在的 ${d} ${dead.join("、")}` : null;
  };
  if (got.points) {
    const index = got.points(asset), scan = want.points(asset);
    for (const target of [...live(r, "point").map((point) => ({ point })), ...live(r, "edge").map((edge) => ({ edge }))]) for (const d of distances) {
      const a = index.near(target, d), b = scan.near(target, d), what = `near(${JSON.stringify(target)}, ${d})`, bad = lacking(a.points, b.points, "point", what) ?? lacking(a.edges, b.edges, "edge", what);
      if (bad) return bad;
    }
  }
  if (got.faces) {
    const index = got.faces(asset), scan = want.faces(asset);
    for (const p of live(r, "point").map((i) => r.position(i))) for (const d of distances) {
      const lower: Grid = [p[0] - d, p[1] - d, p[2] - d], upper: Grid = [p[0] + d, p[1] + d, p[2] + d], bad = lacking(index.intersecting(lower, upper), scan.intersecting(lower, upper), "face", `intersecting(${lower} … ${upper})`);
      if (bad) return bad;
    }
  }
  return null;
}
