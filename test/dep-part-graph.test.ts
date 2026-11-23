// test/dep-part-graph.test.ts —— 大刀第十三刀（改）：依赖图、部件图、分摆和提到（测试第 2、3、4、5、7、8、9 条，第 10 条里两张表那一半）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段；手写的几组从第 1 段的 test/dependency-graph.test.ts 搬来，改成新的接法）。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第十三刀（改）」。只经 lib/dependency/index.ts、lib/expansion/index.ts、lib/asset-workpiece/index.ts 的公开面。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）4½）：分摆和提到只经 usesAt(dep, parts, 时刻)；第 8 条「混着时刻 = 抛」
//   改成「两个时刻各自对、交不进读法」，减出负数用假的比对的人造（两张图有一张错了）；加两张图自己坏了（broken）两条。
// 笨办法在 ref-walk-kit.ts：依赖图 = 每样东西的 JSON 里数引用；部件图 = 照走法的认法数认得出的 parts 里的 of。全程不调 rebuildRefs()。
import { describe, it, eq, assert } from "./runner.mjs";
import type { AssetReader, Guid, Rule } from "../lib/asset-workpiece/index.ts";
import type { AssetChanges } from "../lib/asset-workpiece/index.ts";
import { DependencyGraph, RefDiffer, type DepReads, type RefDelta } from "../lib/dependency/index.ts";
import { PART_SLOT, PartGraph, registerPartCommands, usesAt, type Moment, type PartReads, type PlaceEdge, type Use } from "../lib/expansion/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { J, P, type Doc, brutePlaces, bruteUses, byStr, compareDep, compareParts, dumpTables, graphs, placeCounts, readableParts, refWalk, wired, type Graphs } from "./ref-walk-kit.ts";

const EXTRA = [gid(0xf0), gid(0xf1), gid(1)];
const L = (A: ReturnType<typeof fresh>["aw"], n: number, d: Doc) => A.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
const sortEdges = (es: readonly PlaceEdge[]) => J([...es].map((e) => [e.owner, e.of]).sort((a, b) => byStr(a[0], b[0]) || byStr(a[1], b[1])));
const E = (...xs: [number, number][]) => J(xs.map(([o, f]) => [gid(o), gid(f)]).sort((a, b) => byStr(a[0], b[0]) || byStr(a[1], b[1])));
const want = (...xs: [number, string, number][]) => J(xs.map(([x, kind, count]) => ({ guid: gid(x), kind, count })));
const allLines = (d: RefDiffer) => J([...d.all()].map((x) => `${x.user}|${x.at.key}|${String(x.at.item)}|${x.at.field}|${x.at.direct}|${x.target}`).sort());

/** 笨办法的分摆和提到：摆 = 认得出的 parts 里 of 的次数；提到 = 全部引用减摆。 */
function bruteKinds(r: AssetReader): { uses(g: Guid): string; usedBy(g: Guid): string } {
  const all = bruteUses(r), pl = brutePlaces(r);
  const row = (a: Guid): Use[] => {
    const out: Use[] = [], t = all.get(a) ?? new Map(), p = pl.get(a) ?? new Map();
    for (const b of [...new Set([...t.keys(), ...p.keys()])].sort(byStr)) {
      const pc = p.get(b) ?? 0, mc = (t.get(b) ?? 0) - pc;
      if (pc) out.push({ guid: b, kind: "place", count: pc });
      if (mc) out.push({ guid: b, kind: "mention", count: mc });
    }
    return out;
  };
  return {
    uses: (g) => J(row(g)),
    usedBy: (g) => {
      const out: Use[] = [];
      const users = new Set<Guid>();
      for (const [a, m] of all) if (m.has(g)) users.add(a);
      for (const [a, m] of pl) if (m.has(g)) users.add(a);
      for (const a of [...users].sort(byStr)) for (const u of row(a)) if (u.guid === g) out.push({ guid: a, kind: u.kind, count: u.count });
      return J(out);
    },
  };
}
function compareKinds(gs: Pick<Graphs, "dep" | "parts">, when: Moment, r: AssetReader, what: string): void {
  const b = bruteKinds(r), u = usesAt(gs.dep, gs.parts, when);
  for (const g of new Set([...r.guids(), ...EXTRA])) {
    eq(J(u.uses(g)), b.uses(g), `${what}: usesAt(${when}).uses(${g})`);
    eq(J(u.usedBy(g)), b.usedBy(g), `${what}: usesAt(${when}).usedBy(${g})`);
  }
}
/** 假的比对的人：只给两张图听（真的那一套里造不出「多减」的差）。fire 照登记的先后叫，交回第一个抛的。 */
function fakeDiffer(lines: () => readonly { readonly user: Guid; readonly at: RefDelta["at"]; readonly target: Guid }[] = () => []) {
  const fns: ((c: AssetChanges | null, d: readonly RefDelta[] | null) => void)[] = [];
  const reader = { guids: () => [], doc: () => undefined, has: () => false } as unknown as AssetReader;
  const d = { onDiff: (fn: (typeof fns)[number]) => { fns.push(fn); return () => {}; }, attached: false, broken: null, fault: null, reader,
    all: lines, pending: () => [], pendingWrites: () => new Map() };
  const fire = (c: AssetChanges | null, ds: readonly RefDelta[] | null): unknown => { let first: unknown = null; for (const fn of fns) { try { fn(c, ds); } catch (e) { first ??= e; } } return first; };
  return { differ: d as unknown as RefDiffer, fire };
}
const CH = Object.freeze({ why: "commit", assets: new Map() }) as unknown as AssetChanges;
const OF = (item: Guid, direct = true): RefDelta["at"] => Object.freeze({ key: "parts", item, field: "of", direct });
const throwsRe = (f: () => unknown, re: RegExp, what: string) => { let m = ""; try { f(); } catch (e) { m = String((e as Error).message); } assert(re.test(m), `${what}：该抛 ${re}，实得 ${J(m)}`); };
/** 部件图交来的边盖住了发布前后「谁摆着谁、几次」的差。 */
function edgesCover(before: Map<string, number>, after: Map<string, number>, edges: readonly PlaceEdge[], what: string): void {
  const got = new Set(edges.map((e) => `${e.owner}\u0001${e.of}`));
  eq(got.size, edges.length, `${what}: 一对只出现一次`);
  for (const k of new Set([...before.keys(), ...after.keys()])) if ((before.get(k) ?? 0) !== (after.get(k) ?? 0)) assert(got.has(k), `${what}: 摆变了的 ${k.replace("\u0001", " → ")} 不在边里：${sortEdges(edges)}`);
}
const unreadableSet = (r: AssetReader) => J([...r.guids()].filter((g) => !readableParts((r.doc(g) ?? {}) as Doc)).sort());

describe("第十三刀（改）测试第 2、5、7、8 条：每次发布之后两张表做完的对笨办法；变了的边一条不漏；没登记清单的比对的人；分摆和提到（随机走，全程不调 rebuildRefs）", () => {
  it("8 个种子 × 250 步：dep.settled、parts.settled 四个读法逐样对笨办法；usesByKind / usedByKind 对笨办法；onSettled 交来的边盖住「谁摆着谁」的差（含认得出 / 认不出来回变）；没一步开着时 now() 就是 settled", () => {
    const sum: Record<string, number> = {};
    for (let seed = 1; seed <= 8; seed++) {
      let gs!: Graphs, g0!: Graphs, r!: AssetReader, open!: () => boolean, failure: unknown = null;
      const kinds = refWalk(seed * 6151, 250, {
        setup(w) {
          r = w.aw.reader; open = () => w.aw.gestures.open !== null;
          gs = graphs(); g0 = graphs(false);
          gs.differ.attach(w.aw); g0.differ.attach(w.aw);
          let snap = placeCounts(r), bad = unreadableSet(r);
          gs.parts.onSettled((c, e) => {
            if (failure) return;
            try {
              const now = placeCounts(r), nb = unreadableSet(r);
              if (!c) { snap = now; bad = nb; return; }
              w.count(`发布:${c.why}`);
              edgesCover(snap, now, e!, `seed ${seed}: ${c.why}`);
              if (e!.length) w.count("边");
              if (nb !== bad) w.count("认得出认不出变了");
              snap = now; bad = nb;
            } catch (x) { failure = x; }
          });
        },
        settled(what) {
          if (failure) throw failure;
          compareDep(gs.dep.settled, r, EXTRA, `${what} (dep)`);
          compareParts(gs.parts.settled, r, EXTRA, `${what} (parts)`);
          compareKinds(gs, "settled", r, what);
          compareDep(g0.dep.settled, r, EXTRA, `${what} (没登记清单的 dep)`);
          for (const g of new Set([...r.guids(), ...EXTRA])) { eq(J(g0.parts.settled.places(g)), "[]", `${what}: 没登记清单 = 部件图里什么都没有`); eq(J(g0.parts.settled.placedBy(g)), "[]", `${what}: 没登记清单（反着）`); }
          if (!open()) { assert(gs.dep.now() === gs.dep.settled, `${what}: 没一步开着 dep.now() 就是 settled`); assert(gs.parts.now() === gs.parts.settled, `${what}: 没一步开着 parts.now() 就是 settled`); }
        },
      });
      for (const [n, c] of Object.entries(kinds)) sum[n] = (sum[n] ?? 0) + c;
      eq(gs.differ.fault, null, "听的人没抛"); eq(gs.differ.broken, null, "没坏");
    }
    for (const n of ["发布:commit", "发布:cancel", "发布:undo", "发布:redo", "边", "认得出认不出变了", "规矩拒了", "命令失败退回去", "写:seq", "写:whole", "写:remove", "写:setOf", "写:overrideDeep",
      "成:part.add", "成:part.setOf", "成:asset.remove", "成:setProp"]) assert((sum[n] ?? 0) > 2, `走到了 ${n}：${sum[n] ?? 0}`);
  });
});

describe("第十三刀（改）测试第 3 条：一步开着时问这一刻（now）", () => {
  it("6 个种子 × 200 步：每写一下、预演、发帧、被拒、命令失败之后，还有落定前在门口（规矩里），dep.now()、parts.now() 和分摆提到逐样对笨办法；问之前之后 settled 的全部答案和 differ.all() 没变", () => {
    const sum: Record<string, number> = {};
    for (let seed = 1; seed <= 6; seed++) {
      let gs: Graphs | null = null, r!: AssetReader, gate: unknown = null;
      const ask = (what: string) => {
        const names = [...new Set([...r.guids(), ...EXTRA])].slice(0, 12);
        const before = dumpTables(gs!.dep.settled, gs!.parts.settled, names), lines = allLines(gs!.differ);
        const dn = gs!.dep.now(), pn = gs!.parts.now();
        compareDep(dn, r, EXTRA, `${what} (dep.now)`);
        compareParts(pn, r, EXTRA, `${what} (parts.now)`);
        compareKinds(gs!, "now", r, `${what} (now)`);
        eq(dumpTables(gs!.dep.settled, gs!.parts.settled, names), before, `${what}: 问完 settled 一个字没变`);
        eq(allLines(gs!.differ), lines, `${what}: 问完 differ.all() 没变`);
      };
      const kinds = refWalk(seed * 104729, 200, {
        rules: (w) => [{ name: "probe", check: (_r, c) => { if (c && gs && !gate) { try { ask("门口"); w.count("门口问过"); } catch (x) { gate = x; } } return []; } } satisfies Rule],
        setup(w) { r = w.aw.reader; gs = graphs(); gs.differ.attach(w.aw); gs.differ.onDiff((c) => { if (c) w.count(`发布:${c.why}`); }); },
        settled(what) { if (gate) throw gate; void what; },
        midStep(what) { ask(what); },
      });
      for (const [n, c] of Object.entries(kinds)) sum[n] = (sum[n] ?? 0) + c;
    }
    for (const n of ["一步开着时问过", "门口问过", "规矩拒了", "命令失败退回去", "预演", "发布:frame", "写:seq", "写:whole", "写:overrideDeep"]) assert((sum[n] ?? 0) > 5, `走到了 ${n}：${sum[n] ?? 0}`);
  });
  it("手写：一步里新建一样摆着别人的、删掉一样被摆着的、改一项 override 里的提到——门口问 now 答这一刻，settled 照旧", () => {
    let probe: ((dep: DepReads, parts: PartReads, kinds: ReturnType<typeof usesAt>) => void) | null = null;
    const gs = wired({
      rules: (x) => [{ name: "probe", check: (_r, c) => { if (c && probe) probe(x.dep.now(), x.parts.now(), usesAt(x.dep, x.parts, "now")); return []; } }],
      load: (A) => { L(A, 1, { parts: [{ guid: P(1), of: { ref: gid(2) }, override: { material: { ref: gid(3) } } }] }); L(A, 2, {}); L(A, 3, {}); },
    });
    const A = gs.k.aw, r = A.reader, g = A.gestures, W = A.writer;
    const names = [gid(1), gid(2), gid(3), gid(4)], before = dumpTables(gs.dep.settled, gs.parts.settled, names);
    let asked = 0;
    probe = (dep, parts, kinds) => {
      asked++;
      eq(J(kinds.uses(gid(4))), want([1, "place", 1], [2, "mention", 1]), "新建的 4：摆着 1、提到 2（2 这一刻已经删了，照样列着）");
      eq(J(parts.placedBy(gid(1))), J([gid(4)]), "反着：4 摆着 1");
      eq(J(kinds.uses(gid(1))), want([2, "place", 1], [4, "mention", 1]), "1 的 override 改成提到 4");
      eq(J(dep.usedBy(gid(3))), "[]", "3 这一刻没人用了");
      eq(parts.reaches(gid(4), gid(2)), true, "4 摆 1、1 摆 2");
      eq(parts.reaches(gid(1), gid(1)), false, "不绕回来");
      eq(J(dep.closure(gid(4))), J([gid(1), gid(2)]), "4 用到的全部");
      eq(dep.userCount(gid(2)), 2, "1 摆着、4 提到");
      compareDep(dep, r, [], "这一刻对笨办法（dep）"); compareParts(parts, r, [], "这一刻对笨办法（parts）");
      eq(dumpTables(gs.dep.settled, gs.parts.settled, names), before, "settled 还是这一步开始前的样子");
    };
    const o = g.begin({ label: "一步", direct: true });
    W.add(o.pass, gid(4), "plain", { parts: [{ guid: P(2), of: { ref: gid(1) } }], m: { ref: gid(2) } });
    W.remove(o.pass, gid(2));
    W.put(o.pass, gid(1), ["parts", { by: "guid", is: P(1) }, "override"], ["material"], [{ ref: gid(4) }]);
    o.commit();
    eq(asked, 1, "门口问过一次");
    probe = null;
    compareDep(gs.dep.settled, r, [], "落定之后（dep）"); compareParts(gs.parts.settled, r, [], "落定之后（parts）");
  });
  it("一项的 override 写成认不出的、还没落定：now() 里它什么都不摆（只靠这一步碰过 parts 的记号现查，差里没有 of 的那一种）；发一帧之后 settled 也是；预演倒回去之后 now() 又摆着", () => {
    const gs = wired({ load: (A) => { L(A, 1, { parts: [{ guid: P(1), of: { ref: gid(2) } }, { guid: P(2), of: { ref: gid(3) } }] }); L(A, 2, {}); L(A, 3, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures, W = A.writer;
    const o = g.begin({ label: "一步", direct: true });
    W.put(o.pass, gid(1), ["parts", { by: "guid", is: P(1) }], ["override"], [[1]]);
    eq(J(gs.differ.pending()), "[]", "引用一条没变");
    eq(J(gs.parts.now().places(gid(1))), "[]", "now()：parts 认不出了");
    eq(J(gs.parts.settled.places(gid(1))), J([gid(2), gid(3)]), "settled 照旧");
    compareParts(gs.parts.now(), r, [], "认不出的这一刻");
    o.flush();
    eq(J(gs.parts.settled.places(gid(1))), "[]", "发了一帧：settled 也认不出了");
    const m = o.mark();
    W.put(o.pass, gid(1), ["parts", { by: "guid", is: P(1) }], ["override"], [{}]);
    eq(J(gs.parts.now().places(gid(1))), J([gid(2), gid(3)]), "改回来：now() 又摆着");
    o.flush();
    eq(J(gs.parts.settled.places(gid(1))), J([gid(2), gid(3)]), "又发一帧：settled 也摆着");
    o.backTo(m);
    compareParts(gs.parts.now(), r, [], "倒回去（这一步发过帧的写也现查）");
    eq(J(gs.parts.now().places(gid(1))), "[]", "倒回去：认不出");
    o.cancel();
    compareParts(gs.parts.settled, r, [], "取消之后");
    eq(J(gs.parts.settled.places(gid(1))), J([gid(2), gid(3)]), "取消：回到开头");
  });
});

describe("第十三刀（改）测试第 4 条：取消", () => {
  it("没发过帧就取消 = settled 和开始前一模一样；发过帧再取消 = 对笨办法、也回到开始前", () => {
    const gs = wired({ load: (A) => { L(A, 1, { parts: [{ guid: P(1), of: { ref: gid(2) } }] }); L(A, 2, { m: { ref: gid(1) } }); L(A, 3, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures, W = A.writer;
    let calls = 0; const whys: string[] = [];
    gs.parts.onSettled((c) => { calls++; if (c) whys.push(c.why); });
    const names = [gid(1), gid(2), gid(3), gid(9)], before = dumpTables(gs.dep.settled, gs.parts.settled, names);
    const o1 = g.begin({ label: "不发帧", direct: true });
    W.insert(o1.pass, gid(1), ["parts"], [{ guid: P(2), of: { ref: gid(3) } }], { by: "guid" });
    W.put(o1.pass, gid(2), [], ["m"], [{ ref: gid(9) }]);
    W.remove(o1.pass, gid(3));
    o1.cancel();
    eq(calls, 0, "没发帧：没有发布"); eq(dumpTables(gs.dep.settled, gs.parts.settled, names), before, "一个字没变");
    const o2 = g.begin({ label: "发帧", direct: true });
    W.insert(o2.pass, gid(1), ["parts"], [{ guid: P(2), of: { ref: gid(3) } }], { by: "guid" });
    o2.flush();
    eq(J(gs.parts.settled.places(gid(1))), J([gid(2), gid(3)]), "发过一帧：跟上了这一帧");
    W.put(o2.pass, gid(2), [], ["m"], [{ ref: gid(9) }]);
    W.remove(o2.pass, gid(3));
    o2.flush();
    eq(J(gs.dep.settled.usedBy(gid(9))), J([{ guid: gid(2), count: 1 }]), "第二帧也跟上");
    o2.cancel();
    eq(J(whys), J(["frame", "frame", "cancel"]), "两帧 + 取消");
    compareDep(gs.dep.settled, r, [gid(9)], "发过帧再取消（dep）"); compareParts(gs.parts.settled, r, [gid(9)], "发过帧再取消（parts）");
    eq(dumpTables(gs.dep.settled, gs.parts.settled, names), before, "回到开始前");
  });
});

describe("第十三刀（改）测试第 5 条：变了的边（手写）", () => {
  it("加部件、删部件、换摆的是谁、只改盖的、整张换掉（guid 重了）、删一样东西、撤销、重做、认不出、一项认不出又改回来", () => {
    const it2 = (p: number, of: number): Doc => ({ guid: P(p), of: { ref: gid(of) } });
    const gs = wired({ load: (A) => { L(A, 1, { parts: [it2(1, 2), it2(2, 3), it2(3, 3)] }); L(A, 2, { parts: [it2(4, 3)] }); L(A, 3, {}); L(A, 4, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures, h = A.history, W = A.writer;
    registerPartCommands(g.table);
    let last: readonly PlaceEdge[] | null = null, snap = placeCounts(r);
    gs.parts.onSettled((c, e) => { if (!c) return; last = e; const now = placeCounts(r); edgesCover(snap, now, e!, `publish ${c.why}`); snap = now; });
    const step = (what: string, fn: () => void, wantE: string) => { last = null; fn(); eq(last === null ? null : sortEdges(last), wantE, what); eq(gs.differ.fault, null, `${what}: 没抛`); };
    step("加部件：1 多摆一次 4", () => g.do({ name: "part.add", args: { owner: gid(1), part: { guid: P(5), of: gid(4) } } }), E([1, 4]));
    step("删部件：1 摆 3 从两次变一次", () => g.do({ name: "part.remove", args: { owner: gid(1), parts: [P(2)] } }), E([1, 3]));
    step("换摆的是谁：p1 从 2 换成 3", () => g.do({ name: "part.setOf", args: { owner: gid(1), parts: [P(1)], of: gid(3) } }), E([1, 2], [1, 3]));
    step("只改盖的、里面提到一种材质：摆的次数没动 = 空的", () => g.do({ name: "part.setOverride", args: { owner: gid(1), parts: [P(1)], name: "material", values: [{ ref: gid(4) }] } }), "[]");
    step("整张 parts 换掉，guid 重了（重的那一项摆 4）", () => g.do({ name: "setProp", args: { guid: gid(2), name: "parts", value: [it2(6, 1), { ...it2(6, 4) }] } }), E([2, 1], [2, 3], [2, 4]));
    step("删一样东西：它原来摆着的每一样各一条", () => g.do({ name: "remove", args: { guid: gid(1) } }), E([1, 3], [1, 4]));
    step("撤销：都回来", () => h.undo(), E([1, 3], [1, 4]));
    step("重做：又都没了", () => h.redo(), E([1, 3], [1, 4]));
    step("parts 换成认不出的：原来摆着的全没了", () => g.do({ name: "setProp", args: { guid: gid(2), name: "parts", value: { not: "a list" } } }), E([2, 1], [2, 4]));
    step("整份换回一样的 parts：次数没动 = 空的", () => g.do({ name: "setProp", args: { guid: gid(3), name: "parts", value: [] } }), "[]");
    L(A, 5, {});
    step("给 3 加两项（摆 4、摆 2）", () => g.do({ name: "setProp", args: { guid: gid(3), name: "parts", value: [it2(7, 4), it2(8, 2)] } }), E([3, 2], [3, 4]));
    const o = g.begin({ label: "一项认不出", direct: true });
    W.put(o.pass, gid(3), ["parts", { by: "guid", is: P(7) }], ["override"], [[1]]);
    step("只写一项的 override、写成认不出的：差里没有 of 的那一种，它摆着的每一样都在边里", () => o.commit(), E([3, 2], [3, 4]));
    const o2 = g.begin({ label: "改回来", direct: true });
    W.put(o2.pass, gid(3), ["parts", { by: "guid", is: P(7) }], ["override"], [{}]);
    step("改回来：又都在边里", () => o2.commit(), E([3, 2], [3, 4]));
    compareParts(gs.parts.settled, r, [], "手写的边之后"); compareDep(gs.dep.settled, r, [], "手写的边之后（dep）");
  });
});

describe("第十三刀（改）测试第 7 条：认不出的 parts；guid 重了；没登记清单", () => {
  it("parts 换成不是清单的：部件图里它什么都不摆，依赖图里引用照数（都算提到）；有一项认不出也一样；再换回来对", () => {
    const gs = wired({ load: (A) => { L(A, 1, { parts: [{ guid: P(1), of: { ref: gid(2) }, note: { ref: gid(3) } }] }); L(A, 2, {}); L(A, 3, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures;
    const K = (x: number) => J(usesAt(gs.dep, gs.parts, "settled").uses(gid(x)));
    eq(K(1), want([2, "place", 1], [3, "mention", 1]), "开头");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: { not: "a list", x: { ref: gid(2) } } } });
    eq(J(gs.parts.settled.places(gid(1))), "[]", "不是清单 = 没有部件");
    eq(J(gs.dep.settled.uses(gid(1))), J([{ guid: gid(2), count: 1 }]), "依赖图照数");
    eq(K(1), want([2, "mention", 1]), "里面的引用算提到");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(1), of: { ref: gid(2) } }, { guid: P(2), of: gid(3) }] } });
    eq(J(gs.parts.settled.places(gid(1))), "[]", "有一项认不出 = 整张认不出");
    eq(K(1), want([2, "mention", 1]), "认得出的那一项的 of 也只算提到（gid(3) 那个裸字符串不算引用）");
    eq(J(gs.parts.settled.placedBy(gid(2))), "[]", "反着：没人摆 2");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(1), of: { ref: gid(2) } }, { guid: P(3), of: { ref: gid(3) } }] } });
    eq(K(1), want([2, "place", 1], [3, "place", 1]), "换回来：对");
    compareParts(gs.parts.settled, r, [], "认不出那一串之后"); compareDep(gs.dep.settled, r, [], "认不出那一串之后（dep）");
  });
  it("一份 parts 里两项 guid 相同（load 进来的、不装规矩写出来的各一种）：部件图的四个读法等于笨办法（照走法的认法数）；再把其中一项删掉 → 对（统筹 11-23 加的一组）", () => {
    const gs = wired({ load: (A) => { L(A, 1, { parts: [{ guid: P(1), of: { ref: gid(2) } }, { guid: P(1), of: { ref: gid(3) } }] }); L(A, 2, { parts: [{ guid: P(5), of: { ref: gid(3) } }] }); L(A, 3, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures, W = A.writer;
    const both = (what: string) => { compareParts(gs.parts.settled, r, [], what); compareDep(gs.dep.settled, r, [], `${what}（dep）`); compareKinds(gs, "settled", r, what); };
    both("load 进来就重");
    eq(J(gs.parts.settled.places(gid(1))), J([gid(2), gid(3)]), "重了的两项都摆着");
    eq(gs.parts.settled.reaches(gid(1), gid(3)), true, "走得到");
    const o = g.begin({ label: "删一项", direct: true });   // 底层不能按身份找重了的项：整张换成只剩一项
    W.put(o.pass, gid(1), [], ["parts"], [[{ guid: P(1), of: { ref: gid(3) } }]]);
    o.commit();
    both("删掉其中一项");
    eq(J(gs.parts.settled.places(gid(1))), J([gid(3)]), "剩下摆 3 的那一项");
    g.do({ name: "setProp", args: { guid: gid(2), name: "parts", value: [{ guid: P(5), of: { ref: gid(1) } }, { guid: P(5), of: { ref: gid(3) } }, { guid: P(6), of: { ref: gid(1) } }] } });
    both("不装规矩写出来的重");
    eq(gs.parts.settled.placeCount(gid(2), gid(1)), 2, "重的那一项和另一项都摆 1");
    const o2 = g.begin({ label: "再删一项", direct: true });
    W.put(o2.pass, gid(2), [], ["parts"], [[{ guid: P(5), of: { ref: gid(1) } }, { guid: P(6), of: { ref: gid(1) } }]]);
    o2.commit();
    both("再删掉其中一项");
    eq(J(gs.parts.settled.places(gid(2))), J([gid(1)]), "只剩摆 1 的");
  });
  it("没登记清单的比对的人（keyed 不给）：依赖图照样对，部件图里什么都没有", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures;
    L(A, 1, { parts: [{ guid: P(1), of: { ref: gid(2) } }], m: { ref: gid(2) } }); L(A, 2, {});
    const gs = graphs(false); gs.differ.attach(A);
    g.do({ name: "setProp", args: { guid: gid(2), name: "parts", value: [{ guid: P(2), of: { ref: gid(1) } }] } });
    compareDep(gs.dep.settled, r, [], "没登记（dep）");
    eq(gs.dep.settled.uses(gid(1))[0]?.count, 2, "1 指着 2 两次");
    for (const x of [gid(1), gid(2)]) { eq(J(gs.parts.settled.places(x)), "[]", "部件图空"); eq(J(gs.parts.settled.placedBy(x)), "[]", "部件图空（反着）"); }
  });
});

describe("第十三刀（改）测试第 8 条：分摆和提到；两个时刻交不进去（4½ 第 1 条）；两张图有一张错了 = 抛", () => {
  it("部件盖的 property 里指着一种材质：「提到」；换成另一种跟上；改 override 里更深的一处跟上；删掉这一项没了；整张 parts 换掉对（第 1 段那一组搬来）", () => {
    const gs = wired({ load: (A) => { L(A, 1, { parts: [{ guid: P(1), of: { ref: gid(2) } }, { guid: P(2), of: { ref: gid(2) } }] }); L(A, 2, {}); L(A, 0x31, {}); L(A, 0x32, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures, W = A.writer;
    registerPartCommands(g.table);
    const U2 = (o: number) => J(usesAt(gs.dep, gs.parts, "settled").uses(gid(o)));
    eq(U2(1), want([2, "place", 2]), "开头：只摆着 2");
    g.do({ name: "part.setOverride", args: { owner: gid(1), parts: [P(1)], name: "material", values: [{ ref: gid(0x31) }] } });
    eq(U2(1), want([2, "place", 2], [0x31, "mention", 1]), "盖的材质 = 提到");
    eq(J(usesAt(gs.dep, gs.parts, "settled").usedBy(gid(0x31))), want([1, "mention", 1]), "反着也有");
    g.do({ name: "part.setOverride", args: { owner: gid(1), parts: [P(1)], name: "material", values: [{ ref: gid(0x32) }] } });
    eq(U2(1), want([2, "place", 2], [0x32, "mention", 1]), "换成另一种：跟上");
    eq(J(usesAt(gs.dep, gs.parts, "settled").usedBy(gid(0x31))), "[]", "原来那种没人用了");
    g.do({ name: "part.setOverride", args: { owner: gid(1), parts: [P(2)], name: "look", values: [{ layers: [{ tex: { ref: gid(0x31) } }] }] } });
    eq(U2(1), want([2, "place", 2], [0x31, "mention", 1], [0x32, "mention", 1]), "另一项 look 里的贴图");
    const o = g.begin({ label: "深处", direct: true });
    W.put(o.pass, gid(1), ["parts", { by: "guid", is: P(2) }, "override", "look"], ["layers"], [[{ tex: { ref: gid(0x32) } }]]);
    o.commit();
    eq(U2(1), want([2, "place", 2], [0x32, "mention", 2]), "改 override 里更深的一处：跟上");
    g.do({ name: "part.remove", args: { owner: gid(1), parts: [P(1)] } });
    eq(U2(1), want([2, "place", 1], [0x32, "mention", 1]), "删掉一项：它盖的提到一起没了");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(9), of: { ref: gid(0x31) }, override: { material: { ref: gid(2) } } }] } });
    eq(U2(1), want([2, "mention", 1], [0x31, "place", 1]), "整张 parts 换掉：对");
    compareKinds(gs, "settled", r, "override 那一串之后");
  });
  it("一步开着：usesAt 的两个时刻各自对（now 已经少了一个部件，settled 还摆着）；交读法、交错的东西、时刻写错 = 抛", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures, W = A.writer;
    L(A, 1, { parts: [{ guid: P(1), of: { ref: gid(2) } }] }); L(A, 2, {});
    const gs = graphs(); gs.differ.attach(A);
    const o = g.begin({ label: "删部件", direct: true });
    W.put(o.pass, gid(1), [], ["parts"], [[]]);
    eq(J(usesAt(gs.dep, gs.parts, "now").uses(gid(1))), "[]", "这一刻：对");
    eq(J(usesAt(gs.dep, gs.parts, "now").usedBy(gid(2))), "[]", "这一刻反着：对");
    eq(J(usesAt(gs.dep, gs.parts, "settled").uses(gid(1))), want([2, "place", 1]), "settled：对");
    eq(J(usesAt(gs.dep, gs.parts, "settled").usedBy(gid(2))), want([1, "place", 1]), "settled 反着：对");
    compareKinds(gs, "now", r, "这一刻");
    throwsRe(() => usesAt(gs.dep.now() as never, gs.parts, "now"), /dep is the DependencyGraph/, "交依赖图的读法");
    throwsRe(() => usesAt(gs.dep, gs.parts.settled as never, "settled"), /parts is the PartGraph/, "交部件图的读法");
    throwsRe(() => usesAt(gs.parts as never, gs.parts, "now"), /dep is the DependencyGraph/, "两张都交部件图");
    throwsRe(() => usesAt(gs.dep, gs.parts, "later" as never), /when is "settled" or "now"/, "时刻写错");
    o.cancel();
  });
});

describe("第十三刀（改）4½：两张图有一张错了；两张图自己坏了（broken）", () => {
  it("假的比对的人只让依赖图少一次（部件图不收的那一种差）：分种类减出负数 = 抛「两张图有一张错了」", () => {
    const f = fakeDiffer(), dep = new DependencyGraph(f.differ), parts = new PartGraph(f.differ);
    const A = gid(0xa1), B = gid(0xb1);
    eq(f.fire(CH, [Object.freeze({ user: A, at: OF(P(1)), target: B, d: 1 as const })]), null, "加一次摆");
    eq(J(usesAt(dep, parts, "settled").uses(A)), J([{ guid: B, kind: "place", count: 1 }]), "先对");
    eq(f.fire(CH, [Object.freeze({ user: A, at: OF(P(1), false), target: B, d: -1 as const })]), null, "只有依赖图收的那一种少一次：两张图都不抛");
    throwsRe(() => usesAt(dep, parts, "settled").uses(A), /one of the two graphs is wrong/, "uses");
    throwsRe(() => usesAt(dep, parts, "settled").usedBy(B), /one of the two graphs is wrong/, "usedBy");
  });
  it("依赖图：一条多减的差 → broken 记上、照旧往外抛；两个时刻都抛；再来的差不叠；两个 null 重建成功 → 好了", () => {
    const A = gid(0xa1), B = gid(0xb1), C = gid(0xc1);
    const f = fakeDiffer(() => [{ user: A, at: OF(P(1)), target: B }]), dep = new DependencyGraph(f.differ);
    eq(dep.broken, null, "开头好的");
    const e = f.fire(CH, [Object.freeze({ user: A, at: OF(P(1)), target: C, d: -1 as const })]);
    assert(/below zero/.test(String((e as Error)?.message)), `往外抛的是多减的那个错：${String(e)}`);
    assert(dep.broken !== null && dep.broken.error === e, "broken 记的就是往外抛的那一个");
    throwsRe(() => dep.settled.uses(A), /DependencyGraph is broken/, "settled");
    throwsRe(() => dep.now(), /DependencyGraph is broken/, "now()");
    eq(f.fire(CH, [Object.freeze({ user: A, at: OF(P(2)), target: C, d: 1 as const })]), null, "坏着时再来的差：不叠、不抛");
    assert(dep.broken?.error === e, "还是那一个");
    eq(f.fire(null, null), null, "两个 null：重建");
    eq(dep.broken, null, "好了");
    eq(J(dep.settled.uses(A)), J([{ guid: B, count: 1 }]), "照 all() 重建的样子（坏着时那条差没叠上去）");
    assert(dep.now() === dep.settled, "now() 也好了");
  });
  it("部件图：一条多减的差 → broken 记上、照旧往外抛、这一次不叫 onSettled；坏着时再来的差不叠不叫；两个 null 重建成功 → 好了、叫两个 null；听的人抛了不算坏", () => {
    const A = gid(0xa1), B = gid(0xb1), C = gid(0xc1);
    const f = fakeDiffer(() => [{ user: A, at: OF(P(1)), target: B }]), parts = new PartGraph(f.differ);
    const heard: string[] = [];
    parts.onSettled((c, es) => { heard.push(c === null ? "null" : J(es)); });
    const e = f.fire(CH, [Object.freeze({ user: A, at: OF(P(1)), target: C, d: -1 as const })]);
    assert(/below zero/.test(String((e as Error)?.message)), `往外抛的是多减的那个错：${String(e)}`);
    assert(parts.broken !== null && parts.broken.error === e, "broken 记的就是往外抛的那一个");
    eq(J(heard), "[]", "补到一半抛了：不叫听的人");
    throwsRe(() => parts.settled.places(A), /PartGraph is broken/, "settled");
    throwsRe(() => parts.now(), /PartGraph is broken/, "now()");
    eq(f.fire(CH, [Object.freeze({ user: A, at: OF(P(2)), target: C, d: 1 as const })]), null, "坏着时再来的差：不叠、不抛");
    eq(J(heard), "[]", "坏着：不叫听的人");
    eq(f.fire(null, null), null, "两个 null：重建");
    eq(parts.broken, null, "好了");
    eq(J(heard), J(["null"]), "重建之后叫两个 null");
    eq(J(parts.settled.places(A)), J([B]), "照 all() 重建的样子");
    parts.onSettled(() => { throw new Error("listener"); });
    const e2 = f.fire(CH, [Object.freeze({ user: A, at: OF(P(2)), target: C, d: 1 as const })]);
    eq(String((e2 as Error)?.message), "listener", "听的人抛的照样往外抛");
    eq(parts.broken, null, "听的人抛了不算部件图坏");
    eq(J(parts.settled.places(A)), J([B, C]), "表照常");
  });
});

describe("第十三刀（改）测试第 9 条、第 10 条两张表那一半：只有一处喂、没有不说时刻的问法；坏了；听的人抛了", () => {
  it("两张表身上没有读法、没有补齐的口；读法只经 settled 和 now() 拿得到", () => {
    const READS = ["uses", "usedBy", "closure", "userCount", "places", "placedBy", "placeCount", "reaches"];
    const FEED = ["attach", "rebuild", "apply", "feed", "onApplied", "rebuildRefs"];
    const gs = graphs();
    eq(J(Object.getOwnPropertyNames(DependencyGraph.prototype).sort()), J(["broken", "constructor", "now"]), "依赖图的原型（broken 是 4½ 加的、只读）");
    eq(J(Object.getOwnPropertyNames(PartGraph.prototype).sort()), J(["broken", "constructor", "now", "onSettled"]), "部件图的原型（broken 是 4½ 加的、只读）");
    eq(J(Object.getOwnPropertyNames(PartGraph).filter((n) => !["length", "name", "prototype"].includes(n)).sort()), J(["scan"]), "部件图的静态：只有 scan");
    for (const t of [gs.dep, gs.parts] as const) for (const n of [...READS, ...FEED]) assert(!(n in t), `${t.constructor.name} 身上没有 ${n}`);
    eq(J(Object.keys(gs.dep)), J(["settled"]), "依赖图身上只有 settled");
    eq(J(Object.keys(gs.parts)), J(["settled"]), "部件图身上只有 settled");
    assert(Object.isFrozen(gs.dep.settled) && Object.isFrozen(gs.parts.settled), "settled 冻着");
    eq(PART_SLOT.key, "parts"); eq(PART_SLOT.by, "guid"); assert(Object.isFrozen(PART_SLOT), "PART_SLOT 冻着");
    let threw = false;
    try { new DependencyGraph({} as RefDiffer); } catch { threw = true; }
    assert(threw, "不给比对的人 = 抛");
  });
  it("PartGraph.scan 照现在的样子算一份，等于笨办法（不接工件）", () => {
    const k = fresh(), A = k.aw, r = A.reader;
    L(A, 1, { parts: [{ guid: P(1), of: { ref: gid(2) } }, { guid: P(1), of: { ref: gid(2) } }] }); L(A, 2, { parts: [{ guid: P(2), of: { ref: gid(3) } }] }); L(A, 3, { parts: { no: 1 } });
    compareParts(PartGraph.scan(r), r, [], "scan");
  });
  it("比对的人读到一半抛：两张表两个时刻的读法都抛；rebuild() 之后都好、对笨办法", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures;
    L(A, 1, { parts: [{ guid: P(1), of: { ref: gid(2) } }], m: { ref: gid(2) } }); L(A, 2, {});
    let flaky = false;
    const reader = new Proxy(r, { get(t, p) { const v = Reflect.get(t, p, t); if (p === "doc" && typeof v === "function") return (x: Guid) => { if (flaky) throw new Error("flaky"); return (v as (x: Guid) => unknown).call(t, x); }; return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(t) : v; } }) as AssetReader;
    const gs = graphs();
    gs.differ.attach({ reader, onChanges: (fn) => A.onChanges(fn), pending: () => A.pending() });
    flaky = true;
    let threw = false;
    try { g.do({ name: "setProp", args: { guid: gid(2), name: "m", value: { ref: gid(1) } } }); } catch { threw = true; }
    void threw;
    assert(gs.differ.broken !== null, "比对的人坏了");
    for (const [n, f] of [["dep.settled", () => gs.dep.settled.uses(gid(1))], ["dep.now", () => gs.dep.now()], ["parts.settled", () => gs.parts.settled.places(gid(1))], ["parts.now", () => gs.parts.now()]] as const) {
      let m = "";
      try { f(); } catch (e) { m = String((e as Error).message); }
      assert(/broken/.test(m), `${n} 该抛「坏了」，实得 ${J(m)}`);
    }
    flaky = false;
    gs.differ.rebuild();
    compareDep(gs.dep.settled, r, [], "rebuild 之后（dep）"); compareParts(gs.parts.settled, r, [], "rebuild 之后（parts）");
  });
  it("onSettled 的人抛了：别的照叫；记在比对的人的 fault 上（留第一个）；表自己照常", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures;
    L(A, 1, {}); L(A, 2, {});
    const gs = graphs(); gs.differ.attach(A);
    let other = 0;
    const off = gs.parts.onSettled(() => { throw new Error("first"); });
    gs.parts.onSettled(() => { throw new Error("second"); });
    gs.parts.onSettled(() => { other++; });
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(1), of: { ref: gid(2) } }] } });
    eq(other, 1, "别的照叫");
    eq(String(((gs.differ.fault?.error) as Error)?.message), "first", "留第一个");
    compareParts(gs.parts.settled, r, [], "表照常");
    off();
    gs.differ.clearFault();
    g.do({ name: "setProp", args: { guid: gid(2), name: "x", value: 1 } });
    eq(String(((gs.differ.fault?.error) as Error)?.message), "second", "退订了第一个之后");
    eq(other, 2, "又叫了一次");
  });
});
