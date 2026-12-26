// 最小例子：描线蹭着一条老边，把老边带弯，弯过去之后碰上另一个老点，围出一块新区域。Claude Fable 5.2 · Claude Code · 2026-12-25。
// 单跑：node experiments/20261225-brep-35-36-acceptance/bend-closes.ts
import { settle, type Edits, type Grid, type Origin, type Segment } from "../../src/systems/planar-brep/index.ts";
import { bench, G, step } from "../../test/planar-brep-base-kit.ts";
import { brepOf } from "../../test/planar-brep-shape.ts";
import { regionsOn, report, selfCheck } from "../../test/planar-brep-self-check.ts";

const fresh: Origin = { kind: "new" };
const empty: Edits = { moves: new Map(), segments: [], removeEdges: new Set(), consumeFaces: new Set(), dissolve: new Set(), images: [], growFaces: true, removeGeneratedWires: false };
const p = (x: number, y: number): Grid => [x, y, 0];
const b = bench();
function draw(...segments: Segment[]) {
  const said = step(b.d, "描线", (g) => { settle({ reader: b.d.reader, derivedData: b.d, openCommand: (a, f) => g.runOpen(a, f) }, { asset: G, group: -1 }, { ...empty, segments: segments.map((ends) => ({ ends, points: [fresh, fresh], edge: fresh })) }); });
  const s = brepOf(b.read()), all = regionsOn(s.points.map(({ at: [x, y] }) => [BigInt(x), BigInt(y)] as const), s.edges.map((e) => e.ends));
  console.log(said ?? "成", "自检", report(selfCheck(b.read())) || "空", "点", s.points.length, "边", s.edges.length, "面", s.faces.length, "有界区域", "crossing" in all ? "交叉" : all.length);
  console.log("  边：", s.edges.map((e) => e.ends.map((q) => s.points[q].at.slice(0, 2).join()).join("–")).join("  "));
}
// 老的线：一条长边，和一串开口的折线。开口的那一头 (288,103) 离长边约 27 格，大于 r。
draw([p(47, 32), p(383, 93)], [p(47, 32), p(122, 90)], [p(122, 90), p(155, 93)], [p(155, 93), p(288, 184)], [p(288, 184), p(316, 118)], [p(316, 118), p(288, 103)]);
// 这一步：蹭着长边画一小段，两头离长边 5 格和 16 格。
draw([p(177, 72), p(83, 44)]);
