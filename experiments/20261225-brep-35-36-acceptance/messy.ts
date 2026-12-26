// BRep 第 35、36 刀的验收探针（开发用，不常驻）。Claude Fable 5.2 · Claude Code · 2026-12-25。
// 施工的随机测试用的是横平竖直、毫米对齐的输入（cleanOps），或者不长面的斜线。
// 这里用斜线、密集、近共面的随机输入，长面开着，逐步：
//   成了 = 第 32 刀的整份自检要空；平面的场景另拿整份区域算法 regionsOn 对「每块有界区域都是面」。
//   拒了 = 每一格和之前一样；记下是哪一类。
// 单跑：node experiments/20261225-brep-35-36-acceptance/messy.ts [场景名]
// 开关（环境变量）：DETAIL=1 打印缺的那块区域的外圈；DUMP=场景:种子:步 打印那一步之前的几何；再加 ONLY=0,1 只画那一步里的第几条线。
// 结果（2026-12-25，本地 main b6ff12d54，Node 24.21.0）记在 BRep 工单第二十九节。种子固定，重跑得到同样的数。
import { settle, type Edits, type Grid, type Origin, type Segment } from "../../src/systems/planar-brep/index.ts";
import { seededRandom } from "../../src/utilities/exact-math/random.ts";
import { bench, G, photo, samePhoto, step, type Bench } from "../../test/planar-brep-base-kit.ts";
import { brepOf, locate, targets } from "../../test/planar-brep-shape.ts";
import { regionsOn, report, selfCheck } from "../../test/planar-brep-self-check.ts";

const fresh: Origin = { kind: "new" };
const empty: Edits = { moves: new Map(), segments: [], removeEdges: new Set(), consumeFaces: new Set(), dissolve: new Set(), images: [], growFaces: true, removeGeneratedWires: false };
const lines = (segments: readonly Segment[]): Edits["segments"] => segments.map((ends) => ({ ends, points: [fresh, fresh], edge: fresh }));
type Random = () => number;

interface Scenario {
  readonly name: string; readonly seeds: number; readonly steps: number;
  point(rnd: Random): Grid;
  /** 给了 = 每一步之后投到这张平面上，对整份区域算法。 */
  readonly flat?: boolean;
  readonly erase?: boolean; readonly move?: boolean;
  /** false = 不长面，只有第 35 刀的点边一层在干活。 */
  readonly grow?: boolean;
}
const int = (rnd: Random, n: number) => Math.floor(rnd() * n);
const SCENARIOS: Scenario[] = [
  { name: "平面稀疏", seeds: 10, steps: 14, flat: true, point: (r) => [int(r, 4001), int(r, 4001), 0] },
  { name: "平面密集", seeds: 10, steps: 12, flat: true, point: (r) => [int(r, 401), int(r, 401), 0] },
  { name: "平面加擦边", seeds: 10, steps: 18, flat: true, erase: true, point: (r) => [int(r, 2001), int(r, 2001), 0] },
  { name: "斜面", seeds: 10, steps: 12, flat: true, point: (r) => { const x = int(r, 3001), y = int(r, 3001); return [x, y, Math.round(x / 37 + y / 53)]; } },
  { name: "微抖", seeds: 10, steps: 12, flat: true, point: (r) => [int(r, 3001), int(r, 3001), int(r, 7) - 3] },
  { name: "三维乱走", seeds: 10, steps: 24, erase: true, move: true, point: (r) => [int(r, 601) - 300, int(r, 601) - 300, int(r, 41) - 20] },
  { name: "薄片只描线", seeds: 10, steps: 20, point: (r) => [int(r, 601) - 300, int(r, 601) - 300, int(r, 41) - 20] },
  { name: "薄片只描线不长面", seeds: 10, steps: 20, grow: false, point: (r) => [int(r, 601) - 300, int(r, 601) - 300, int(r, 41) - 20] },
  { name: "抖 8 格", seeds: 10, steps: 16, flat: true, point: (r) => [int(r, 3001), int(r, 3001), int(r, 17) - 8] },
  { name: "抖 12 格", seeds: 10, steps: 16, point: (r) => [int(r, 3001), int(r, 3001), int(r, 25) - 12] },
  { name: "抖 20 格宽场地", seeds: 10, steps: 16, point: (r) => [int(r, 6001), int(r, 6001), int(r, 41) - 20] },
  { name: "三维大盒", seeds: 10, steps: 20, point: (r) => [int(r, 3001), int(r, 3001), int(r, 3001)] },
  { name: "毫米格斜线", seeds: 10, steps: 20, point: (r) => [1000 * int(r, 6), 1000 * int(r, 6), 1000 * int(r, 4)] },
  { name: "毫米格斜线加擦边", seeds: 10, steps: 24, erase: true, point: (r) => [1000 * int(r, 6), 1000 * int(r, 6), 1000 * int(r, 4)] },
];

function edgeKey(a: Grid, b: Grid): string { const x = a.join(), y = b.join(); return x < y ? x + "|" + y : y + "|" + x; }
function loopsKey(loops: readonly (readonly number[])[], at: (p: number) => Grid): string {
  return loops.flatMap((l) => l.map((p, i) => edgeKey(at(p), at(l[(i + 1) % l.length])))).sort().join(";");
}

function walk(s: Scenario) {
  const codes: Record<string, number> = {}, problems: string[] = [];
  let done = 0, ok = 0, missing = 0, extra = 0, regions = 0, checkedSteps = 0;
  const bump = (k: string) => { codes[k] = (codes[k] ?? 0) + 1; };
  for (let seed = 1; seed <= s.seeds; seed++) {
    const rnd = seededRandom(3536 * 1000 + seed), b: Bench = bench();
    for (let i = 0; i < s.steps; i++) {
      const now = targets(brepOf(b.read()));
      const at = (): Grid => now.points.length && rnd() < 0.3 ? now.points[int(rnd, now.points.length)] : s.point(rnd);
      let label: string, edit: Partial<Edits>;
      if (s.erase && i % 6 === 5 && now.edges.length) {
        const e = now.edges[int(rnd, now.edges.length)];
        label = "擦边"; edit = { removeEdges: new Set([locate(b.read()).edge(e)]) };
      } else if (s.move && i % 7 === 6 && now.points.length) {
        const from = now.points[int(rnd, now.points.length)];
        label = "挪点"; edit = { moves: new Map([[locate(b.read()).point(from), s.point(rnd)]]) };
      } else {
        const batch: Segment[] = Array.from({ length: 1 + int(rnd, 3) }, () => [at(), at()]);
        const pickOnly = process.env.DUMP === `${s.name}:${seed}:${i}` && process.env.ONLY ? process.env.ONLY.split(",").map((k) => batch[Number(k)]) : batch;
        label = "描线"; edit = { segments: lines(pickOnly) };
      }
      if (process.env.DUMP === `${s.name}:${seed}:${i}`) console.log("DUMP " + JSON.stringify({ points: now.points, edges: now.edges, faces: now.faces, segments: "segments" in edit ? edit.segments!.map((x) => x.ends) : null }));
      const before = photo(b.d), where = `${s.name} 种子 ${seed} 第 ${i} 步 ${label}`;
      let said: string | null;
      try {
        said = step(b.d, label, (g) => { settle({ reader: b.d.reader, derivedData: b.d, openCommand: (a, f) => g.runOpen(a, f) }, { asset: G, group: -1 }, { ...empty, growFaces: s.grow !== false, ...edit }); });
      } catch (e) { problems.push(`${where}：抛了别的错 ${String(e).slice(0, 300)}`); break; }
      done++;
      if (said !== null) {
        bump(`${label} 拒 ${said.split(":")[0]}`);
        try { samePhoto(photo(b.d), before); } catch (e) { problems.push(`${where}：拒了之后照片变了 ${String(e).slice(0, 200)}`); break; }
        continue;
      }
      ok++; bump(`${label} 成`);
      const bad = report(selfCheck(b.read()));
      if (bad) { problems.push(`${where}：自检 ${bad.slice(0, 400)}`); break; }
      if (b.seen.disagreed.length) { problems.push(`${where}：只查碰过的和整份查不一样 ${b.seen.disagreed.join().slice(0, 200)}`); break; }
      if (!s.flat) continue;
      const shape = brepOf(b.read()), pos = (p: number) => shape.points[p].at;
      const all = regionsOn(shape.points.map(({ at: [x, y] }) => [BigInt(x), BigInt(y)] as const), shape.edges.map((e) => e.ends));
      if ("crossing" in all) { problems.push(`${where}：投影有交叉 ${all.crossing}`); break; }
      checkedSteps++;
      const want = new Set(all.map((c) => loopsKey([c.outer, ...c.holes], pos))), have = new Set(shape.faces.map((f) => loopsKey(f.loops, pos)));
      regions += want.size;
      let lack = 0, more = 0;
      for (const k of want) if (!have.has(k)) lack++;
      for (const k of have) if (!want.has(k)) more++;
      if ((lack || more) && problems.length < 12) problems.push(`${where}：有界区域 ${want.size} 块，面 ${have.size} 张，缺 ${lack}，多 ${more}`);
      if (lack && process.env.DETAIL) {
        const batch = "segments" in edit ? edit.segments!.map((x) => x.ends.map((q) => q.join()).join(" → ")) : [];
        for (const c of all) if (!have.has(loopsKey([c.outer, ...c.holes], pos))) console.log(where, "这一步画的", batch, "缺的外圈", c.outer.map((q) => pos(q).join()).join(" / "), "洞", c.holes.length);
      }
      missing += lack; extra += more;
    }
  }
  return { 场景: s.name, 步数: done, 成: ok, 各类: codes, ...(s.flat ? { 对过的步: checkedSteps, 区域合计: regions, 缺面: missing, 多面: extra } : {}), 问题: problems };
}

const only = process.argv[2];
for (const s of SCENARIOS) if (!only || s.name === only) {
  const t = Date.now(), out = walk(s);
  console.log(JSON.stringify(out, null, 1), `（${Math.round((Date.now() - t) / 1000)} 秒）`);
}
