// test/planar-brep-compare.test.ts —— BRep 工单第 32 刀：两台引擎一步一步对的驱动，老内核那一台，新 API 那一台。
// created 2026-12-25 by Claude Code。新 API 的动词从第 39 刀起才有，这里只有测试自己照底座写的「擦面」，验驱动两头都接得通。
// 顺带拿老内核的结果验自检：老内核找区域的程序和自检那一份没有共用的代码，横平竖直的一串做下来，每一步的几何自检都该过。
import { covered, walkSeeds } from "./walk-share.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { CommandCanceled, type CommandRegistry } from "../src/document-model/command-registry/index.ts";
import type { AssetWriter } from "../src/document-model/asset-workpiece/index.ts";
import type { Registration } from "../src/document-model/document/index.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";
import type { Grid } from "../src/systems/planar-brep/index.ts";
import { G } from "./planar-brep-base-kit.ts";
import { cleanOps, compareRuns, newDocument, oldKernel, OLD_KERNEL_LACKS, reworded, rewording, unexplained, type Engine, type Op, type Verbs } from "./planar-brep-compare-kit.ts";
import { EVERY_SAMPLE, SAMPLES } from "./planar-brep-samples.ts";
import { report, violations } from "./planar-brep-self-check.ts";
import { difference, EMPTY, locate, moved, targets, type Brep } from "./planar-brep-shape.ts";

const verbs: Verbs = {
  erase_faces(g, op, b) {
    g.runOpen([G], (tables) => { const w = b.writing(tables), at = locate(w); w.setLoops([], op.faces.map((f) => at.face(f))); });
  },
};
const without = OLD_KERNEL_LACKS;
const drawn = (seed: number, steps: number): Brep => { const k = oldKernel(), ops = cleanOps(seededRandom(seed)); for (let i = 0; i < steps; i++) { const op = ops(k.brep(), i); if (op) k.run(op); } return k.brep(); };

describe("老内核那一台", () => {
  it("随机的横平竖直的一串：局部结算和全局结算每一步一样；换一种说法（先后、线段的两头）一样；每一步的几何自检都过", () => {
    const met: Record<string, number> = {};
    let holes = 0, bridges = 0;
    for (const seed of walkSeeds(Array.from({ length: 80 }, (_, i) => i + 1), 12)) {
      const other = rewording(seededRandom(1000 + seed)), all = oldKernel({ settleMode: "global" }), otherwise: Engine = { ...all, run: (op) => all.run(reworded(op, other)) };
      const ops = cleanOps(seededRandom(seed));
      const c = compareRuns(oldKernel(), otherwise, { steps: 25, without, next(b, step) {
        eq(report(violations(b)), "", `种子 ${seed} 第 ${step} 步之前`);
        holes += +b.faces.some((f) => f.loops.length > 1); bridges += +b.faces.some((f) => f.loops.some((l) => new Set(l).size < l.length));
        return ops(b, step);
      } });
      eq(unexplained(c), "", `种子 ${seed}`);
      for (const [k, n] of Object.entries(c.met)) met[k] = (met[k] ?? 0) + n;
    }
    for (const what of ["draw 成", "push_pull 成", "erase_edges 成", "erase_faces 成"]) covered((met[what] ?? 0) > 50, `${what} ${met[what] ?? 0} 次`);
    assert(holes > 20, `有洞的样子 ${holes} 份`); covered(bridges > 0, `一圈重复经过同一个点的样子 ${bridges} 份`);
  });
  it("同一串换到别处做，结果就是挪过去的那一份", () => {
    const by: Grid = [-40_000_000, 7_000_000, 1_000_000];
    for (const seed of [1, 2, 3]) {
      const here = oldKernel(), there = oldKernel(), ops = cleanOps(seededRandom(seed)), away = cleanOps(seededRandom(seed), undefined, by);
      for (let i = 0; i < 20; i++) { const a = ops(here.brep(), i), b = away(there.brep(), i); assert(!!a === !!b); if (a && b) { here.run(a); there.run(b); } }
      eq(difference(moved(here.brep(), by), there.brep(), { without }), null, `种子 ${seed}`);
    }
  });
  it("手写的几份：没有组的都装得下，读回来一样；有组的说装不下、原来的留着", () => {
    let loaded = 0;
    for (const [name, b] of EVERY_SAMPLE) {
      const k = oldKernel();
      if (b.groups.length) { eq(k.load(b), "老内核没有组", name); eq(k.brep().points.length, 0); continue; }
      eq(k.load(b), null, name); eq(difference(k.brep(), b, { without }), null, name); loaded++;
    }
    assert(loaded >= 12);
  });
  it("点名的东西不在 = 抛，不当成拒", () => {
    const k = oldKernel(); k.load(SAMPLES["方盒"]);
    let said = ""; try { k.run({ op: "erase_edges", edges: [[[1, 2, 3], [4, 5, 6]]] }); } catch (e) { said = String(e); }
    assert(/没有点/.test(said), said);
  });
});

describe("老内核对新 API", () => {
  it("老内核随机画出来的几份装进新的表：读回来一样、自检过；之后一张一张擦面，每一步一样", () => {
    let erased = 0;
    for (const seed of walkSeeds(Array.from({ length: 30 }, (_, i) => i + 1), 6)) {
      const start = drawn(seed, 25), neu = newDocument(verbs), old = oldKernel(), rnd = seededRandom(seed);
      eq(neu.load(start), null); eq(difference(neu.brep(), start), null, `种子 ${seed}`); eq(report(violations(neu.brep())), "", `种子 ${seed}`);
      const c = compareRuns(old, neu, { start, steps: 12, without, next: cleanOps(rnd, ["erase_faces"]) });
      eq(unexplained(c), "", `种子 ${seed}`); erased += c.met["erase_faces 成"] ?? 0;
      eq(neu.bench.seen.disagreed.length, 0);
    }
    assert(erased > 20, `擦了 ${erased} 次`);
  });
  it("还没有的动词 = 抛，说是哪一个", () => {
    let said = ""; try { newDocument(verbs).run({ op: "draw", segments: [[[0, 0, 0], [5000, 0, 0]]] }); } catch (e) { said = String(e); }
    assert(/还没有动词 draw/.test(said), said);
  });
});

// 驱动自己：故意让其中一台做错，看它报不报、接不接得下去
describe("一步一步对的驱动", () => {
  const start = SAMPLES["方盒"];
  /** 第 n 次叫 run 时改做 instead 的老内核。 */
  const faulty = (n: number, instead: (k: Engine, op: Op) => string | null): Engine => { const k = oldKernel(); let i = 0; return { ...k, name: "做错的", run: (op) => (i++ === n ? instead(k, op) : k.run(op)) }; };
  const faces = (seed: number) => cleanOps(seededRandom(seed), ["erase_faces"]);
  it("哪一步开始不一样就报哪一步，带着之前的样子和那个操作；之后接着跑，不再报", () => {
    const c = compareRuns(oldKernel(), faulty(2, () => null), { start, steps: 5, without, next: faces(1) });
    eq(c.divergences.map((d) => `${d.step} ${d.resumed}`).join(), "2 second");
    const [d] = c.divergences;
    assert(/只有做错的有：面/.test(d.difference), d.difference); assert(/^第 2 步 \{"op":"erase_faces"/.test(unexplained(c)), unexplained(c));
    eq(c.met["erase_faces 成"], 4); eq(d.before.faces.length, 4); eq(d.after.map((x) => x.faces.length).join(), "3,4");
    // 拿记下的那一份和那个操作单独重放，还是同一处不一样
    const again = compareRuns(oldKernel(), faulty(0, () => null), { start: d.before, steps: 1, without, next: () => d.op });
    eq(again.divergences[0].difference, d.difference);
  });
  it("一台拒、一台做了 = 不一样；两台都拒 = 一样；叫的人认下的带着理由，不算没人认", () => {
    const one = compareRuns(oldKernel(), faulty(0, () => "太薄"), { start, steps: 2, without, next: faces(2) });
    assert(/只有做错的拒了：太薄/.test(one.divergences[0].difference), one.divergences[0].difference);
    // 做了、但什么都没变：几何一样，还是一台拒、一台做
    const idle = compareRuns(faulty(0, () => null), faulty(0, () => "太薄"), { start, steps: 1, without, next: faces(2) });
    eq(idle.divergences.map((d) => d.difference).join(), "只有做错的拒了：太薄");
    const known = compareRuns(oldKernel(), faulty(0, () => "太薄"), { start, steps: 2, without, next: faces(2), explain: (d) => (d.said[1] === "太薄" ? "定义页 N17" : null) });
    eq(unexplained(known), ""); eq(known.divergences.length, 1); eq(known.divergences[0].expected, "定义页 N17");
    const both = compareRuns(faulty(0, () => "甲"), faulty(0, () => "乙"), { start, steps: 1, without, next: faces(2) });
    eq(both.divergences.length, 0); eq(both.met["erase_faces 拒"], 1);
  });
  it("第二台的样子第一台装不下 = 从第一台的样子接着跑；都装不下 = 退回这一步之前", () => {
    const grouped = SAMPLES["两组同位，散几何也同位；标记"];
    const strange = (): Engine & { put(b: Brep): void } => { let held: Brep = EMPTY; return { name: "怪的", load: (b) => { held = b; return null; }, brep: () => held, run: () => { held = grouped; return null; }, put: (b) => { held = b; } }; };
    const c = compareRuns(oldKernel(), strange(), { start, steps: 2, without, next: faces(3) });
    eq(c.divergences.map((d) => `${d.step} ${d.resumed}`).join(), "0 first,1 first");
    eq(c.divergences[1].before.faces.length, 5);
    const odd = strange(), picky: Engine = { ...odd, load: (b) => (b.faces.length === 6 ? odd.load(b) : "只装六张面的") }, back = compareRuns(oldKernel(), picky, { start, steps: 2, without, next: faces(3) });
    eq(back.divergences.map((d) => `${d.step} ${d.resumed} ${d.before.faces.length}`).join(), "0 before 6,1 before 6");
  });
  it("新 API 那一台：命令一格没写就说做不了、写过了才说做不了，都是拒，什么都没变；抛别的 = 一路抛出来", () => {
    const no = () => new CommandCanceled({ code: "tooThin", why: "2 格" });
    const reg: Registration = { name: "test-refusing", commands(r: CommandRegistry<AssetWriter>): void {
      r.define({ name: "test.refuse", run() { throw no(); } });
      r.define({ name: "test.refuse_late", run(w, p, a) { w.removeTable(p, G, (a as { domain: string }).domain); throw no(); } });
    } };
    const op = faces(1)(start, 0)!, erase = verbs.erase_faces!;
    for (const verb of [
      (g) => { g.appendCommand("test.refuse", {}); }, (g) => { g.appendCommand("test.refuse_late", { domain: "hole" }); },
      (g, o, b) => { erase(g, o, b); g.appendCommand("test.refuse", {}); }, (g, o, b) => { erase(g, o, b); throw no(); },
    ] as NonNullable<Verbs["erase_faces"]>[]) {
      const e = newDocument({ erase_faces: verb }, [reg]);
      e.load(start); eq(e.run(op), "tooThin: 2 格"); eq(difference(e.brep(), start), null); eq(e.bench.d.gestureOpen, false);
    }
    const broken = newDocument({ erase_faces(g, o, b) { erase(g, o, b); throw new Error("程序错"); } });
    broken.load(start);
    let said = ""; try { broken.run(op); } catch (e) { said = String(e); } assert(/程序错/.test(said));
    eq(targets(broken.brep()).faces.length, 6); eq(broken.bench.d.gestureOpen, false);
  });
});
