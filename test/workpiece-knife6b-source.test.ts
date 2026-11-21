// test/workpiece-knife6b-source.test.ts —— 弥补刀第四段：交数据那一头收窄。施工单 ai-docs/20261121-knife6b-fixup-workorder.md 第六节第 20–24 条（第 23 条 = 第六刀那两份测试照旧过）。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，弥补刀）。只用公开的面。
import { describe, it, eq, assert } from "./runner.mjs";
import { open, type Guid, type Workpiece } from "../lib/workpiece/index.ts";
import { WorkpieceSceneSource } from "../src/workpiece-view/scene-source.ts";
import { SourceMirror } from "../src/workpiece-view/mirror.ts";

const MANIFEST = new TextEncoder().encode(`{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`);
let etags = 0;
const SRC = { mintEtag: () => `e${++etags}`, now: () => "2026-11-21T00:00:00Z" };
const blank = (): Workpiece => open(new Map([["manifest.json", MANIFEST]]), [], { sources: SRC, devChecks: false });
const G = (i: number): Guid => `00000000-0000-4000-c600-${i.toString(16).padStart(12, "0")}`;
const P = (i: number): Guid => `00000000-0000-4000-e600-${i.toString(16).padStart(12, "0")}`;
const R = G(0);
type Step = ReturnType<Workpiece["begin"]>;
function tri(s: Step, g: Guid): void {
  s.addGeometryKind(g, "point", 3, [{ info: { name: "position", type: "i32", width: 3 }, data: Int32Array.from([0, 0, 0, 1e6, 0, 0, 0, 1e6, 0]) }]);
  s.addGeometryKind(g, "corner", 3, [{ info: { name: "point", type: "i32" }, data: Int32Array.from([0, 1, 2]) }]);
  s.addGeometryKind(g, "face", 1, [{ info: { name: "corner_end", type: "i32" }, data: Int32Array.from([3]) }]);
  s.addGeometryKind(g, "edge", 3, [{ info: { name: "point", type: "i32", width: 2 }, data: Int32Array.from([0, 1, 1, 2, 2, 0]) }]);
  s.setNote(g, "geometry", { "unit.point.position": "1e-6 m" });
}
/** 根下面平摆着 n 样不同的网格体（第 i 样 = G(i)，部件 P(i)）。 */
function flat(n: number): Workpiece {
  const wp = blank(), s = wp.begin({ name: "搭" });
  s.addAsset("definitions", R, { name: "根", scene: {} });
  for (let i = 1; i <= n; i++) { s.addAsset("definitions", G(i), { definition_type: "mesh" }); tri(s, G(i)); s.addPart(R, { guid: P(i), of: G(i), transform: { position: [i, 0, 0] } }); }
  s.commit();
  return wp;
}
const step = (wp: Workpiece, f: (s: Step) => void): void => { const s = wp.begin({ name: "改" }); f(s); s.commit(); };
const sorted = (a: readonly string[]): string => [...a].sort().join(",");

describe("弥补刀第四段：交数据那一头收窄", () => {
  it("第 20 条：根下面平摆一千样，挪其中一个部件：placements 里只有它摆的那一份，geometry 空", () => {
    const wp = flat(1000), src = new WorkpieceSceneSource(wp, R), r0 = src.revision;
    step(wp, (s) => s.setPartCells("position", [wp.parts.rowOf(R, P(500))!], [9, 9, 9]));
    const d = src.changedSince(r0)!;
    eq(sorted(d.placements), G(500));
    eq(d.geometry.length, 0);
    // 改它盖的 display（藏起来）也一样
    const r1 = src.revision;
    step(wp, (s) => s.setPartOverride(R, P(7), "display", { hidden: true }));
    eq(sorted(src.changedSince(r1)!.placements), G(7));
  });

  it("第 21 条：一份几何已经摆着一次，再摆一次：geometry 空、placements 有它；假引擎同步后两次都在、顶点没重拿", () => {
    const wp = flat(3), src = new WorkpieceSceneSource(wp, R), m = new SourceMirror();
    m.sync(src);
    const before = m.geometry.get(G(2));
    const r0 = src.revision;
    step(wp, (s) => s.addPart(R, { guid: P(100), of: G(2), transform: { position: [0, 5, 0] } }));
    const d = src.changedSince(r0)!;
    eq(d.geometry.length, 0, "摆多了一次：不答 geometry");
    assert(d.placements.includes(G(2)), "placements 有它");
    const got = m.sync(src);
    eq(got.all, false);
    eq(got.geometry.length, 0, "顶点没有重拿");
    eq(m.placements.get(G(2))!.length, 24, "两次都在（两个 3×4 矩阵）");
    assert(m.geometry.get(G(2)) === before, "还是原来那份顶点");
    // 摆少了一次也只答放置；最后一次也拿掉 = 引擎拿回零个、两张表都删
    const r1 = src.revision;
    step(wp, (s) => s.removePart(R, P(100)));
    eq(src.changedSince(r1)!.geometry.length, 0);
    step(wp, (s) => s.removePart(R, P(2)));
    m.sync(src);
    eq(m.placements.has(G(2)), false); eq(m.geometry.has(G(2)), false);
  });

  it("第 22 条：换两个孩子的先后：placements 里有 owner 下面走得到的全部", () => {
    const wp = flat(5), src = new WorkpieceSceneSource(wp, R), r0 = src.revision;
    step(wp, (s) => s.movePart(R, P(4), R, P(2)));
    const d = src.changedSince(r0)!;
    eq(sorted(d.placements), sorted([1, 2, 3, 4, 5].map(G)));
    eq(d.geometry.length, 0);
  });

  it("第 24 条：一次带进来一万样之后再做几十个小步：更早的号答 null，近的答得出", () => {
    const wp = flat(1), src = new WorkpieceSceneSource(wp, R), r0 = src.revision;
    step(wp, (s) => { for (let i = 2; i <= 10_001; i++) { s.addAsset("definitions", G(i), { definition_type: "mesh" }); tri(s, G(i)); s.addPart(R, { guid: P(i), of: G(i) }); } });
    const rBig = src.revision;
    eq(src.changedSince(r0)!.geometry.length, 10_000, "刚带进来时答得出（它是最新的那一号，总留着）");
    for (let i = 0; i < 40; i++) { step(wp, (s) => s.setPartCells("position", [wp.parts.rowOf(R, P(1))!], [i, 0, 0])); void src.revision; }
    eq(src.changedSince(r0), null, "带进来一万样那一号已经不留");
    eq(src.changedSince(rBig - 1), null);
    eq(sorted(src.changedSince(src.revision - 30)!.placements), G(1), "近的答得出");
  });
});
