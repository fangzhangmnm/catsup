// test/dep-part-graph.test.ts —— 大刀第十三刀（改）：依赖图、部件图、分摆和提到（测试第 2、3、4、5、7、8、9 条，第 10 条里两张表那一半）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 2 段；手写的几组从第 1 段的 test/dependency-graph.test.ts 搬来，改成新的接法）。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第十三刀（改）」。只经 lib/dependency/index.ts、lib/expansion/index.ts、lib/asset-workpiece/index.ts 的公开面。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，第十三刀（改）4½、第十四刀、第十六刀）：两张图直接听工件、只有这一刻、问到才补账；坏了 = 源的 doc() 抛
//   （一次 = 记 fault、重算成、部件图下一次发布叫两个 null；一直 = 读就抛、发布不往外抛）。第十七刀两个假源并成一个（edited 2026-11-24）。
// 笨办法在 ref-walk-kit.ts：依赖图 = 每样东西的 JSON 里数引用；部件图 = 照走法的认法数认得出的 parts 里的 asset。全程不调 rebuildRefs()。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 1 段）：原型上多了上名单的三样（loadBearing、snapshot、scratch）。
import { describe, it, eq, assert } from "./runner.mjs";
import type { AssetDoc, AssetReader, Guid, Rule } from "../lib/asset-workpiece/index.ts";
import type { AssetChanges } from "../lib/asset-workpiece/index.ts";
import { DependencyGraph, type DepReads, type DepSource } from "../lib/dependency/index.ts";
import { PartGraph, PlaceChanges, registerPartCommands, usesAt, type PartReads, type PartSource, type PlaceEdge, type PlaceSource, type Use } from "../lib/expansion/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { DerivedList } from "../lib/derived/index.ts";
import { J, P, type Doc, brutePlaces, bruteUses, byStr, compareDep, compareParts, dumpTables, graphs, placeCounts, readableParts, refWalk, wired, type LateGraphs } from "./ref-walk-kit.ts";

const EXTRA = [gid(0xf0), gid(0xf1), gid(1)];
const L = (A: ReturnType<typeof fresh>["aw"], n: number, d: Doc) => A.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
const sortEdges = (es: readonly PlaceEdge[]) => J([...es].map((e) => [e.owner, e.asset]).sort((a, b) => byStr(a[0], b[0]) || byStr(a[1], b[1])));
const E = (...xs: [number, number][]) => J(xs.map(([o, f]) => [gid(o), gid(f)]).sort((a, b) => byStr(a[0], b[0]) || byStr(a[1], b[1])));
const want = (...xs: [number, string, number][]) => J(xs.map(([x, kind, count]) => ({ guid: gid(x), kind, count })));

/** 笨办法的分摆和提到：摆 = 认得出的 parts 里 asset 的次数；提到 = 全部引用减摆。 */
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
function compareKinds(gs: Pick<LateGraphs, "dep" | "parts">, r: AssetReader, what: string): void {
  const b = bruteKinds(r), u = usesAt(gs.dep, gs.parts);
  for (const g of new Set([...r.guids(), ...EXTRA])) {
    eq(J(u.uses(g)), b.uses(g), `${what}: usesAt.uses(${g})`);
    eq(J(u.usedBy(g)), b.usedBy(g), `${what}: usesAt.usedBy(${g})`);
  }
}
/** 假的源（两张图共用一个，第十七刀并成一个）：docs = 读到的样子（可以抛）；touch(g) = 在账上记一笔 g 整份写过；publish() = 叫听发布的人，交回第一个抛的。 */
function fakeSource(docs: () => Record<Guid, unknown> = () => ({})) {
  const fns: ((c: AssetChanges) => void)[] = [];
  let pending: Map<Guid, unknown> | null = null;
  const reader = { guids: () => Object.keys(docs()), has: (g: Guid) => g in docs(), find: (g: Guid, path: readonly unknown[]) => (path.length ? undefined : docs()[g]) } as unknown as AssetReader;
  const src: PlaceSource & DepSource = { reader, derived: new DerivedList(), cursor: () => ({ take: () => { const t = pending; pending = null; return t as never; }, close: () => {} }), onChanges: (fn) => { fns.push(fn); return () => {}; } };
  // 账的样子照工件的 AssetTouched（第二十三刀第 2 节）：只有 json 那一栏
  const touch = (g: Guid) => { (pending ??= new Map()).set(g, Object.freeze({ json: [Object.freeze({ at: [], children: null })], tables: new Map(), notes: false, blob: false }) as never); };
  const publish = (): unknown => {
    const c = Object.freeze({ why: "commit", assets: new Map() }) as unknown as AssetChanges;
    let first: unknown = null;
    for (const fn of fns) { try { fn(c); } catch (e) { first ??= e; } }
    return first;
  };
  return { src, touch, publish };
}
/** 什么都不指着的依赖图读法（只把部件图的表倒出来时用）。 */
const NO_DEP: DepReads = Object.freeze({ uses: () => [], usedBy: () => [], closure: () => [], userCount: () => 0 });
const ASSET_AT = (item: Guid): readonly unknown[] => Object.freeze(["parts", Object.freeze({ by: "guid", is: item }), "asset"]);
const throwsRe = (f: () => unknown, re: RegExp, what: string) => { let m = ""; try { f(); } catch (e) { m = String((e as Error).message); } assert(re.test(m), `${what}：该抛 ${re}，实得 ${J(m)}`); };
/** 部件图交来的边盖住了发布前后「谁摆着谁、几次」的差。 */
function edgesCover(before: Map<string, number>, after: Map<string, number>, edges: readonly PlaceEdge[], what: string): void {
  const got = new Set(edges.map((e) => `${e.owner}\u0001${e.asset}`));
  eq(got.size, edges.length, `${what}: 一对只出现一次`);
  for (const k of new Set([...before.keys(), ...after.keys()])) if ((before.get(k) ?? 0) !== (after.get(k) ?? 0)) assert(got.has(k), `${what}: 摆变了的 ${k.replace("\u0001", " → ")} 不在边里：${sortEdges(edges)}`);
}
const unreadableSet = (r: AssetReader) => J([...r.guids()].filter((g) => !readableParts(((r.find(g, []) as AssetDoc | undefined) ?? {}) as Doc)).sort());

describe("第十三刀（改）测试第 2、5、7、8 条：每次发布之后两张表做完的对笨办法；变了的边一条不漏；分摆和提到（随机走，全程不调 rebuildRefs）", () => {
  it("8 个种子 × 250 步：dep（这一刻）、parts 四个读法逐样对笨办法；usesByKind / usedByKind 对笨办法；onSettled 交来的边盖住「谁摆着谁」的差（含认得出 / 认不出来回变）；没一步开着时 parts 就是 settled", () => {
    const sum: Record<string, number> = {};
    for (let seed = 1; seed <= 8; seed++) {
      let gs!: LateGraphs, r!: AssetReader, open!: () => boolean, failure: unknown = null;
      const kinds = refWalk(seed * 6151, 250, {
        setup(w) {
          r = w.aw.reader; open = () => w.aw.gestures.open !== null;
          gs = graphs(); gs.attach(w.aw);
          let snap = placeCounts(r), bad = unreadableSet(r);
          gs.places.onSettled((c, e) => {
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
        published(what) {
          if (failure) throw failure;
          compareDep(gs.dep, r, EXTRA, `${what} (dep)`);
          compareParts(gs.parts, r, EXTRA, `${what} (parts)`);
          compareKinds(gs, r, what);
        },
      });
      for (const [n, c] of Object.entries(kinds)) sum[n] = (sum[n] ?? 0) + c;
      eq(gs.dep.fault, null, "依赖图没出过错"); eq(gs.parts.fault, null, "部件图没出过错");
    }
    for (const n of ["发布:commit", "发布:cancel", "发布:undo", "发布:redo", "边", "认得出认不出变了", "规矩拒了", "命令失败退回去", "写:seq", "写:whole", "写:remove", "写:setOf", "写:inPlace", "写:overrideDeep",
      "成:part.add", "成:part.setAsset", "成:asset.delete", "成:setProp"]) assert((sum[n] ?? 0) > 2, `走到了 ${n}：${sum[n] ?? 0}`);
  });
});

describe("第十三刀（改）测试第 3 条：一步开着时问这一刻（now）", () => {
  it("6 个种子 × 200 步：每写一下、预演、发帧、被拒、命令失败之后，还有落定前在门口（规矩里），dep、parts 和分摆提到逐样对笨办法；问之前之后两张表的全部答案没变", () => {
    const sum: Record<string, number> = {};
    for (let seed = 1; seed <= 6; seed++) {
      let gs: LateGraphs | null = null, r!: AssetReader, gate: unknown = null;
      const ask = (what: string) => {
        const names = [...new Set([...r.guids(), ...EXTRA])].slice(0, 12);
        const before = dumpTables(gs!.dep, gs!.parts, names);
        const pn = gs!.parts;
        compareDep(gs!.dep, r, EXTRA, `${what} (dep)`);
        compareParts(pn, r, EXTRA, `${what} (parts)`);
        compareKinds(gs!, r, `${what} (now)`);
        eq(dumpTables(gs!.dep, gs!.parts, names), before, `${what}: 问完两张表一个字没变`);
      };
      const kinds = refWalk(seed * 104729, 200, {
        rules: (w) => [{ name: "probe", check: (_r, c) => { if (c && gs && !gate) { try { ask("门口"); w.count("门口问过"); } catch (x) { gate = x; } } return []; } } satisfies Rule],
        setup(w) {
          r = w.aw.reader; gs = graphs(); gs.attach(w.aw); w.aw.onChanges((c) => { w.count(`发布:${c.why}`); });
          // 第十六刀测试第 4 条：两次发布之间读过图（每写一下都问），发布时交的边照样盖住这两次发布之间真改了的
          let snap = placeCounts(r);
          gs.places.onSettled((c, e) => {
            if (gate) return;
            try {
              const now = placeCounts(r);
              if (c) { edgesCover(snap, now, e!, `seed ${seed}: ${c.why}（中间读过）`); if (e!.length) w.count("读过之后交的边"); }
              snap = now;
            } catch (x) { gate = x; }
          });
        },
        published(what) { if (gate) throw gate; void what; },
        midStep(what) { ask(what); },
      });
      for (const [n, c] of Object.entries(kinds)) sum[n] = (sum[n] ?? 0) + c;
    }
    for (const n of ["一步开着时问过", "门口问过", "规矩拒了", "命令失败退回去", "预演", "发布:frame", "写:seq", "写:whole", "写:overrideDeep", "写:inPlace", "读过之后交的边"]) assert((sum[n] ?? 0) > 5, `走到了 ${n}：${sum[n] ?? 0}`);
  });
  it("手写：一步里新建一样摆着别人的、删掉一样被摆着的、改一项 override 里的提到——门口问答这一刻（部件图也是这一刻）", () => {
    let probe: ((dep: DepReads, parts: PartReads, kinds: ReturnType<typeof usesAt>) => void) | null = null;
    const gs = wired({
      rules: (x) => [{ name: "probe", check: (_r, c) => { if (c && probe) probe(x().dep, x().parts, usesAt(x().dep, x().parts)); return []; } }],
      load: (A) => { L(A, 1, { parts: [{ guid: P(1), asset: { ref: gid(2) }, override: { material: { ref: gid(3) } } }] }); L(A, 2, {}); L(A, 3, {}); },
    });
    const A = gs.k.aw, r = A.reader, g = A.gestures, W = A.writer;
    const names = [gid(1), gid(2), gid(3), gid(4)], before = dumpTables(NO_DEP, gs.parts, names);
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
      assert(dumpTables(NO_DEP, gs.parts, names) !== before, "第十六刀起部件图只有这一刻：门口问到的已经不是开始前的样子");
    };
    const o = g.begin({ label: "一步", direct: true });
    W.add(o.pass, gid(4), "plain", { parts: [{ guid: P(2), asset: { ref: gid(1) } }], m: { ref: gid(2) } });
    W.remove(o.pass, gid(2));
    W.put(o.pass, gid(1), ["parts", { by: "guid", is: P(1) }, "override"], ["material"], [{ ref: gid(4) }]);
    o.commit();
    eq(asked, 1, "门口问过一次");
    probe = null;
    compareDep(gs.dep, r, [], "落定之后（dep）"); compareParts(gs.parts, r, [], "落定之后（parts）");
  });
  it("一项的 override 写成认不出的、还没落定：这一刻它什么都不摆（账上记着这一项、问到时补）；发一帧照旧；改回来又摆着；倒回去、取消都对", () => {
    const gs = wired({ load: (A) => { L(A, 1, { parts: [{ guid: P(1), asset: { ref: gid(2) } }, { guid: P(2), asset: { ref: gid(3) } }] }); L(A, 2, {}); L(A, 3, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures, W = A.writer;
    const o = g.begin({ label: "一步", direct: true });
    W.put(o.pass, gid(1), ["parts", { by: "guid", is: P(1) }], ["override"], [[1]]);
    compareDep(gs.dep, r, EXTRA, "这一刻：依赖图对笨办法");
    eq(J(gs.parts.places(gid(1))), "[]", "这一刻：parts 认不出了");
    compareParts(gs.parts, r, [], "认不出的这一刻");
    o.flush();
    eq(J(gs.parts.places(gid(1))), "[]", "发了一帧：照旧认不出");
    const m = o.mark();
    W.put(o.pass, gid(1), ["parts", { by: "guid", is: P(1) }], ["override"], [{}]);
    eq(J(gs.parts.places(gid(1))), J([gid(2), gid(3)]), "改回来：又摆着");
    o.flush();
    eq(J(gs.parts.places(gid(1))), J([gid(2), gid(3)]), "又发一帧：照旧摆着");
    o.backTo(m);
    compareParts(gs.parts, r, [], "倒回去（这一步发过帧的写也现查）");
    eq(J(gs.parts.places(gid(1))), "[]", "倒回去：认不出");
    o.cancel();
    compareParts(gs.parts, r, [], "取消之后");
    eq(J(gs.parts.places(gid(1))), J([gid(2), gid(3)]), "取消：回到开头");
  });
});

describe("第十三刀（改）测试第 4 条：取消", () => {
  it("没发过帧就取消 = 两张图和开始前一模一样；发过帧再取消 = 对笨办法、也回到开始前", () => {
    const gs = wired({ load: (A) => { L(A, 1, { parts: [{ guid: P(1), asset: { ref: gid(2) } }] }); L(A, 2, { m: { ref: gid(1) } }); L(A, 3, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures, W = A.writer;
    let calls = 0; const whys: string[] = [];
    gs.places.onSettled((c) => { calls++; if (c) whys.push(c.why); });
    const names = [gid(1), gid(2), gid(3), gid(9)], before = dumpTables(gs.dep, gs.parts, names);
    const o1 = g.begin({ label: "不发帧", direct: true });
    W.insert(o1.pass, gid(1), ["parts"], [{ guid: P(2), asset: { ref: gid(3) } }], { by: "guid" });
    W.put(o1.pass, gid(2), [], ["m"], [{ ref: gid(9) }]);
    W.remove(o1.pass, gid(3));
    o1.cancel();
    eq(calls, 0, "没发帧：没有发布"); eq(dumpTables(gs.dep, gs.parts, names), before, "一个字没变");
    const o2 = g.begin({ label: "发帧", direct: true });
    W.insert(o2.pass, gid(1), ["parts"], [{ guid: P(2), asset: { ref: gid(3) } }], { by: "guid" });
    o2.flush();
    eq(J(gs.parts.places(gid(1))), J([gid(2), gid(3)]), "发过一帧：跟上了这一帧");
    W.put(o2.pass, gid(2), [], ["m"], [{ ref: gid(9) }]);
    W.remove(o2.pass, gid(3));
    o2.flush();
    eq(J(gs.dep.usedBy(gid(9))), J([{ guid: gid(2), count: 1 }]), "第二帧也跟上");
    o2.cancel();
    eq(J(whys), J(["frame", "frame", "cancel"]), "两帧 + 取消");
    compareDep(gs.dep, r, [gid(9)], "发过帧再取消（dep）"); compareParts(gs.parts, r, [gid(9)], "发过帧再取消（parts）");
    eq(dumpTables(gs.dep, gs.parts, names), before, "回到开始前");
  });
});

describe("第十三刀（改）测试第 5 条：变了的边（手写）", () => {
  it("加部件、删部件、换摆的是谁、只改盖的、整张换掉（guid 重了）、删一样东西、撤销、重做、认不出、一项认不出又改回来", () => {
    const it2 = (p: number, asset: number): Doc => ({ guid: P(p), asset: { ref: gid(asset) } });
    const gs = wired({ load: (A) => { L(A, 1, { parts: [it2(1, 2), it2(2, 3), it2(3, 3)] }); L(A, 2, { parts: [it2(4, 3)] }); L(A, 3, {}); L(A, 4, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures, h = A.history, W = A.writer;
    registerPartCommands(gs.k.reg);
    let last: readonly PlaceEdge[] | null = null, snap = placeCounts(r);
    gs.places.onSettled((c, e) => { if (!c) return; last = e; const now = placeCounts(r); edgesCover(snap, now, e!, `publish ${c.why}`); snap = now; });
    const step = (what: string, fn: () => void, wantE: string) => { last = null; fn(); eq(last === null ? null : sortEdges(last), wantE, what); eq(gs.parts.fault, null, `${what}: 没出错`); };
    step("加部件：1 多摆一次 4", () => g.do({ name: "part.add", args: { owner: gid(1), part: { guid: P(5), asset: gid(4) } } }), E([1, 4]));
    step("删部件：1 摆 3 从两次变一次", () => g.do({ name: "part.delete", args: { owner: gid(1), parts: [P(2)] } }), E([1, 3]));
    step("换摆的是谁：p1 从 2 换成 3", () => g.do({ name: "part.setAsset", args: { owner: gid(1), parts: [P(1)], asset: gid(3) } }), E([1, 2], [1, 3]));
    step("只改盖的、里面提到一种材质：摆的次数没动 = 空的", () => g.do({ name: "part.setProperty", args: { owner: gid(1), parts: [P(1)], name: "material", values: [{ ref: gid(4) }] } }), "[]");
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
    step("只写一项的 override、写成认不出的：差里没有 asset 的那一种，它摆着的每一样都在边里", () => o.commit(), E([3, 2], [3, 4]));
    const o2 = g.begin({ label: "改回来", direct: true });
    W.put(o2.pass, gid(3), ["parts", { by: "guid", is: P(7) }], ["override"], [{}]);
    step("改回来：又都在边里", () => o2.commit(), E([3, 2], [3, 4]));
    compareParts(gs.parts, r, [], "手写的边之后"); compareDep(gs.dep, r, [], "手写的边之后（dep）");
  });
});

describe("第十三刀（改）测试第 7 条：认不出的 parts；guid 重了；没登记清单", () => {
  it("parts 换成不是清单的：部件图里它什么都不摆，依赖图里引用照数（都算提到）；有一项认不出也一样；再换回来对", () => {
    const gs = wired({ load: (A) => { L(A, 1, { parts: [{ guid: P(1), asset: { ref: gid(2) }, note: { ref: gid(3) } }] }); L(A, 2, {}); L(A, 3, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures;
    const K = (x: number) => J(usesAt(gs.dep, gs.parts).uses(gid(x)));
    eq(K(1), want([2, "place", 1], [3, "mention", 1]), "开头");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: { not: "a list", x: { ref: gid(2) } } } });
    eq(J(gs.parts.places(gid(1))), "[]", "不是清单 = 没有部件");
    eq(J(gs.dep.uses(gid(1))), J([{ guid: gid(2), count: 1 }]), "依赖图照数");
    eq(K(1), want([2, "mention", 1]), "里面的引用算提到");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(1), asset: { ref: gid(2) } }, { guid: P(2), asset: gid(3) }] } });
    eq(J(gs.parts.places(gid(1))), "[]", "有一项认不出 = 整张认不出");
    eq(K(1), want([2, "mention", 1]), "认得出的那一项的 asset 也只算提到（gid(3) 那个裸字符串不算引用）");
    eq(J(gs.parts.placedBy(gid(2))), "[]", "反着：没人摆 2");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(1), asset: { ref: gid(2) } }, { guid: P(3), asset: { ref: gid(3) } }] } });
    eq(K(1), want([2, "place", 1], [3, "place", 1]), "换回来：对");
    compareParts(gs.parts, r, [], "认不出那一串之后"); compareDep(gs.dep, r, [], "认不出那一串之后（dep）");
  });
  it("一份 parts 里两项 guid 相同（load 进来的、不装规矩写出来的各一种）：部件图的四个读法等于笨办法（照走法的认法数）；再把其中一项删掉 → 对（统筹 11-23 加的一组）", () => {
    const gs = wired({ load: (A) => { L(A, 1, { parts: [{ guid: P(1), asset: { ref: gid(2) } }, { guid: P(1), asset: { ref: gid(3) } }] }); L(A, 2, { parts: [{ guid: P(5), asset: { ref: gid(3) } }] }); L(A, 3, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures, W = A.writer;
    const both = (what: string) => { compareParts(gs.parts, r, [], what); compareDep(gs.dep, r, [], `${what}（dep）`); compareKinds(gs, r, what); };
    both("load 进来就重");
    eq(J(gs.parts.places(gid(1))), J([gid(2), gid(3)]), "重了的两项都摆着");
    eq(gs.parts.reaches(gid(1), gid(3)), true, "走得到");
    const o = g.begin({ label: "删一项", direct: true });   // 底层不能按身份找重了的项：整张换成只剩一项
    W.put(o.pass, gid(1), [], ["parts"], [[{ guid: P(1), asset: { ref: gid(3) } }]]);
    o.commit();
    both("删掉其中一项");
    eq(J(gs.parts.places(gid(1))), J([gid(3)]), "剩下摆 3 的那一项");
    g.do({ name: "setProp", args: { guid: gid(2), name: "parts", value: [{ guid: P(5), asset: { ref: gid(1) } }, { guid: P(5), asset: { ref: gid(3) } }, { guid: P(6), asset: { ref: gid(1) } }] } });
    both("不装规矩写出来的重");
    eq(gs.parts.placeCount(gid(2), gid(1)), 2, "重的那一项和另一项都摆 1");
    const o2 = g.begin({ label: "再删一项", direct: true });
    W.put(o2.pass, gid(2), [], ["parts"], [[{ guid: P(5), asset: { ref: gid(1) } }, { guid: P(6), asset: { ref: gid(1) } }]]);
    o2.commit();
    both("再删掉其中一项");
    eq(J(gs.parts.places(gid(2))), J([gid(1)]), "只剩摆 1 的");
  });
});

describe("第十三刀（改）测试第 8 条：分摆和提到；两个时刻交不进去（4½ 第 1 条）；两张图有一张错了 = 抛", () => {
  it("部件盖的 property 里指着一种材质：「提到」；换成另一种跟上；改 override 里更深的一处跟上；删掉这一项没了；整张 parts 换掉对（第 1 段那一组搬来）", () => {
    const gs = wired({ load: (A) => { L(A, 1, { parts: [{ guid: P(1), asset: { ref: gid(2) } }, { guid: P(2), asset: { ref: gid(2) } }] }); L(A, 2, {}); L(A, 0x31, {}); L(A, 0x32, {}); } });
    const A = gs.k.aw, r = A.reader, g = A.gestures, W = A.writer;
    registerPartCommands(gs.k.reg);
    const U2 = (o: number) => J(usesAt(gs.dep, gs.parts).uses(gid(o)));
    eq(U2(1), want([2, "place", 2]), "开头：只摆着 2");
    g.do({ name: "part.setProperty", args: { owner: gid(1), parts: [P(1)], name: "material", values: [{ ref: gid(0x31) }] } });
    eq(U2(1), want([2, "place", 2], [0x31, "mention", 1]), "盖的材质 = 提到");
    eq(J(usesAt(gs.dep, gs.parts).usedBy(gid(0x31))), want([1, "mention", 1]), "反着也有");
    g.do({ name: "part.setProperty", args: { owner: gid(1), parts: [P(1)], name: "material", values: [{ ref: gid(0x32) }] } });
    eq(U2(1), want([2, "place", 2], [0x32, "mention", 1]), "换成另一种：跟上");
    eq(J(usesAt(gs.dep, gs.parts).usedBy(gid(0x31))), "[]", "原来那种没人用了");
    g.do({ name: "part.setProperty", args: { owner: gid(1), parts: [P(2)], name: "look", values: [{ layers: [{ tex: { ref: gid(0x31) } }] }] } });
    eq(U2(1), want([2, "place", 2], [0x31, "mention", 1], [0x32, "mention", 1]), "另一项 look 里的贴图");
    const o = g.begin({ label: "深处", direct: true });
    W.put(o.pass, gid(1), ["parts", { by: "guid", is: P(2) }, "override", "look"], ["layers"], [[{ tex: { ref: gid(0x32) } }]]);
    o.commit();
    eq(U2(1), want([2, "place", 2], [0x32, "mention", 2]), "改 override 里更深的一处：跟上");
    g.do({ name: "part.delete", args: { owner: gid(1), parts: [P(1)] } });
    eq(U2(1), want([2, "place", 1], [0x32, "mention", 1]), "删掉一项：它盖的提到一起没了");
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(9), asset: { ref: gid(0x31) }, override: { material: { ref: gid(2) } } }] } });
    eq(U2(1), want([2, "mention", 1], [0x31, "place", 1]), "整张 parts 换掉：对");
    compareKinds(gs, r, "override 那一串之后");
  });
  it("一步开着：usesAt 答这一刻（已经少了一个部件）；交长得像的读法、两张都交部件图 = 抛", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures, W = A.writer;
    L(A, 1, { parts: [{ guid: P(1), asset: { ref: gid(2) } }] }); L(A, 2, {});
    const gs = graphs(); gs.attach(A);
    const o = g.begin({ label: "删部件", direct: true });
    W.put(o.pass, gid(1), [], ["parts"], [[]]);
    eq(J(usesAt(gs.dep, gs.parts).uses(gid(1))), "[]", "这一刻：对");
    eq(J(usesAt(gs.dep, gs.parts).usedBy(gid(2))), "[]", "这一刻反着：对");
    compareKinds(gs, r, "这一刻");
    throwsRe(() => usesAt(gs.dep, { places: () => [], placedBy: () => [], placeCount: () => 0, reaches: () => false } as never), /parts is the PartGraph/, "交长得像部件图的读法");
    throwsRe(() => usesAt(gs.parts as never, gs.parts), /dep is the DependencyGraph/, "两张都交部件图");
    throwsRe(() => usesAt({} as never, gs.parts), /dep is the DependencyGraph/, "交不是图的东西");
    o.cancel();
  });
});

describe("第十三刀（改）4½ / 第十四刀第 2.5 节：两张图有一张错了；两张图自己出错（fault）", () => {
  it("依赖图读的 JSON 里没有那个部件的 asset、部件图照摆着（两张图有一张错了）：分种类减出负数 = 抛", () => {
    const A = gid(0xa1), B = gid(0xb1);
    const docs: Record<Guid, unknown> = { [A]: { _type: "plain", parts: [{ guid: P(1), asset: { ref: B } }] }, [B]: { _type: "plain" } };
    const pdocs: Record<Guid, unknown> = { ...docs };
    const d = fakeSource(() => docs), dep = new DependencyGraph(d.src), f = fakeSource(() => pdocs), parts = new PartGraph(f.src);
    eq(J(usesAt(dep, parts).uses(A)), J([{ guid: B, kind: "place", count: 1 }]), "先对");
    docs[A] = { _type: "plain", parts: [] }; d.touch(A);
    throwsRe(() => usesAt(dep, parts).uses(A), /one of the two graphs is wrong/, "uses");
    throwsRe(() => usesAt(dep, parts).usedBy(B), /one of the two graphs is wrong/, "usedBy");
  });
  it("依赖图：补账时抛 → fault 记上第一个、从真相重算、读照常；重算也抛 = 读就抛，写不受影响，下一次重算成了就好", () => {
    const A = gid(0xa1), B = gid(0xb1), C = gid(0xc1);
    let throwNext = 0, flaky = false;
    const docs: Record<Guid, unknown> = { [A]: { _type: "plain", m: { ref: B } }, [B]: { _type: "plain" } };
    const d = fakeSource(() => { if (flaky) throw new Error("flaky"); if (throwNext > 0) { throwNext--; throw new Error("once"); } return docs; }), dep = new DependencyGraph(d.src);
    eq(dep.fault, null, "开头好的");
    docs[A] = { _type: "plain", m: { ref: C } }; d.touch(A); throwNext = 1;
    eq(J(dep.uses(A)), J([{ guid: C, count: 1 }]), "补账抛了：从真相重算，读照常");
    assert(dep.fault !== null && /once/.test(String((dep.fault.error as Error)?.message)), `fault 记的是补账时那个错：${String(dep.fault?.error)}`);
    const first = dep.fault!.error;
    flaky = true; docs[A] = { _type: "plain", m: { ref: B } }; d.touch(A);
    throwsRe(() => dep.uses(A), /cannot be read/, "重算也坏：读就抛");
    throwsRe(() => dep.userCount(B), /cannot be read/, "别的读法也抛");
    assert(dep.fault?.error === first, "fault 还是第一个");
    throwsRe(() => dep.rebuild(), /flaky/, "rebuild() 重算也坏 = 原样往外抛");
    flaky = false;
    eq(J(dep.uses(A)), J([{ guid: B, count: 1 }]), "源好了：下一次读先重算，好了");
    flaky = true; d.touch(A);
    throwsRe(() => dep.closure(A), /cannot be read/, "又坏");
    flaky = false; dep.rebuild();
    eq(J(dep.usedBy(B)), J([{ guid: A, count: 1 }]), "rebuild() 之后好了");
  });
  it("部件图问到时补账抛 → fault 记上、从真相重算；PlaceChanges（第二十二刀第 4 节，发布时补账）：抛 → fault、下一次发布叫两个 null；重算也坏 = 拍照抛、发布不往外抛；听的人抛了不算坏、照样往外抛", () => {
    const A = gid(0xa1), B = gid(0xb1), C = gid(0xc1);
    let throwNext = 0, flaky = false;
    const docs: Record<Guid, unknown> = { [A]: { _type: "plain", parts: [{ guid: P(1), asset: { ref: B } }] }, [B]: { _type: "plain" } };
    const read = () => { if (flaky) throw new Error("flaky"); if (throwNext > 0) { throwNext--; throw new Error("once"); } return docs; };
    // 部件图：只在问到时补账（fakeSource 的账是一份共用的，所以两张表各接一份）
    const fp = fakeSource(read), parts = new PartGraph(fp.src);
    docs[A] = { _type: "plain", parts: [{ guid: P(1), asset: { ref: C } }] }; fp.touch(A); throwNext = 1;
    eq(J(parts.places(A)), J([C]), "部件图问到时补账抛了：从真相重算的样子");
    assert(parts.fault !== null && /once/.test(String((parts.fault.error as Error)?.message)), `部件图 fault 记的是补账时那个错：${String(parts.fault?.error)}`);
    docs[A] = { _type: "plain", parts: [{ guid: P(1), asset: { ref: B } }] };
    // PlaceChanges：发布时补账
    const f = fakeSource(read), places = new PlaceChanges(f.src);
    const heard: string[] = [];
    places.onSettled((c, es) => { heard.push(c === null ? "null" : J(es)); });
    docs[A] = { _type: "plain", parts: [{ guid: P(1), asset: { ref: C } }] }; f.touch(A); throwNext = 1;
    eq(f.publish(), null, "补账抛了：发布不往外抛");
    assert(places.fault !== null && /once/.test(String((places.fault.error as Error)?.message)), `fault 记的是补账时那个错：${String(places.fault?.error)}`);
    eq(J(heard), J(["null"]), "从头重算过：叫两个 null");
    eq(J(places.snapshot()), J([[A, [[C, 1]]]]), "从真相重算的样子");
    heard.length = 0;
    docs[A] = { _type: "plain", parts: [{ guid: P(1), asset: { ref: C } }, { guid: P(2), asset: { ref: B } }] }; f.touch(A);
    eq(f.publish(), null, "好的时候");
    eq(J(heard), J([J([{ owner: A, asset: B }])]), "交的边 = 变了的那一对");
    flaky = true; f.touch(A);
    eq(f.publish(), null, "重算也坏：发布不往外抛");
    throwsRe(() => places.snapshot(), /cannot be read/, "拍照");
    assert(/once/.test(String((places.fault?.error as Error)?.message)), "fault 还是第一个");
    flaky = false;
    heard.length = 0;
    places.rebuild();
    eq(J(heard), J(["null"]), "rebuild() 叫两个 null");
    eq(J(places.snapshot()), J([[A, [[B, 1], [C, 1]]]]), "好了");
    places.onSettled(() => { throw new Error("listener"); });
    f.touch(A);
    const e2 = f.publish();
    eq(String((e2 as Error)?.message), "listener", "听的人抛的照样往外抛");
    eq(J(places.snapshot()), J([[A, [[B, 1], [C, 1]]]]), "表照常");
  });
});

describe("第十三刀（改）测试第 9 条、第 10 条两张表那一半：只有一处喂、没有不说时刻的问法；坏了；听的人抛了", () => {
  it("两张图的读法都在图上（只有这一刻，没有 settled / now）；都没有补齐的口", () => {
    const READS = ["uses", "usedBy", "closure", "userCount", "places", "placedBy", "placeCount", "reaches"];
    const FEED = ["attach", "apply", "feed", "onApplied", "rebuildRefs"];
    const gs = graphs(); gs.attach(fresh().aw);
    eq(J(Object.getOwnPropertyNames(DependencyGraph.prototype).sort()), J(["closure", "constructor", "fault", "loadBearing", "rebuild", "scratch", "snapshot", "usedBy", "userCount", "uses"]), "依赖图的原型（四个读法、fault 只读、rebuild = 从头数、上名单的 loadBearing / snapshot / scratch（第二十二刀）；没有 settled / now）");
    eq(J(Object.getOwnPropertyNames(PartGraph.prototype).sort()), J(["constructor", "fault", "loadBearing", "placeCount", "placedBy", "places", "reaches", "rebuild", "scratch", "snapshot"]), "部件图的原型（四个读法、fault、rebuild、onSettled、上名单的 loadBearing / snapshot / scratch（第二十二刀）；没有 settled / now）");
    eq(J(Object.getOwnPropertyNames(PlaceChanges.prototype).sort()), J(["constructor", "fault", "loadBearing", "onSettled", "rebuild", "scratch", "snapshot"]), "PlaceChanges 的原型（第二十二刀第 4 节：上名单的五样 + onSettled）");
    eq(J(Object.getOwnPropertyNames(PartGraph).filter((n) => !["length", "name", "prototype"].includes(n)).sort()), J(["scan"]), "部件图的静态：只有 scan");
    for (const n of FEED) assert(!(n in gs.dep), `DependencyGraph 身上没有 ${n}`);
    for (const n of ["settled", "now"]) assert(!(n in gs.dep), `DependencyGraph 身上没有 ${n}`);
    for (const n of [...FEED, "settled", "now"]) assert(!(n in gs.parts), `PartGraph 身上没有 ${n}`);
    for (const n of READS.slice(4)) assert(typeof (gs.parts as unknown as Record<string, unknown>)[n] === "function", `PartGraph 上有 ${n}`);
    eq(J(Object.keys(gs.dep)), "[]", "依赖图身上没有公开的字段");
    eq(J(Object.keys(gs.parts)), "[]", "部件图身上没有公开的字段");
    throwsRe(() => new DependencyGraph({} as DepSource), /give it the AssetWorkpiece/, "不给工件 = 抛（依赖图）");
    throwsRe(() => new PartGraph({} as PartSource), /give it the AssetWorkpiece/, "不给工件 = 抛（部件图）");
  });
  it("PartGraph.scan 照现在的样子算一份，等于笨办法（不接工件）", () => {
    const k = fresh(), A = k.aw, r = A.reader;
    L(A, 1, { parts: [{ guid: P(1), asset: { ref: gid(2) } }, { guid: P(1), asset: { ref: gid(2) } }] }); L(A, 2, { parts: [{ guid: P(2), asset: { ref: gid(3) } }] }); L(A, 3, { parts: { no: 1 } });
    compareParts(PartGraph.scan(r), r, [], "scan");
  });
  it("读到一半抛：部件图问到时补账、fault 记上、重算也坏、读就抛（第二十二刀第 4 节起部件图不在发布时补账）；依赖图写的那一下不读、问到时才抛；源好了之后都好、对笨办法", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures;
    L(A, 1, { parts: [{ guid: P(1), asset: { ref: gid(2) } }], m: { ref: gid(2) } }); L(A, 2, {});
    let flaky = false;
    const reader = new Proxy(r, { get(t, p) { const v = Reflect.get(t, p, t); if (p === "find" && typeof v === "function") return (x: Guid, path: readonly unknown[]) => { if (flaky && path.length === 0) throw new Error("flaky"); return (v as (x: Guid, path: readonly unknown[]) => unknown).call(t, x, path); }; return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(t) : v; } });
    const dep = new DependencyGraph({ reader, derived: A.derived, cursor: (w) => A.cursor(w) }), parts = new PartGraph({ reader, derived: A.derived, cursor: (w) => A.cursor(w) });
    flaky = true;
    g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(2), asset: { ref: gid(1) } }] } });
    eq(parts.fault, null, "部件图写的时候不读：写的那一下没事（第二十二刀第 4 节起它不听发布）");
    eq(dep.fault, null, "依赖图写的时候不读：写的那一下没事");
    for (const [n, f] of [["parts", () => parts.places(gid(1))], ["parts.placedBy", () => parts.placedBy(gid(2))], ["dep.uses", () => dep.uses(gid(1))]] as const) throwsRe(f, /cannot be read/, n);
    assert(parts.fault !== null && /flaky/.test(String((parts.fault.error as Error).message)), "部件图问到时补账、重算都读：记上了");
    assert(dep.fault !== null && /flaky/.test(String((dep.fault.error as Error).message)), "依赖图问到时补账、重算都读：记上了");
    flaky = false;
    compareDep(dep, r, [], "依赖图下一次读先重算：照旧对");
    parts.rebuild();
    compareParts(parts, r, [], "rebuild 之后（parts）");
  });
  it("onSettled 的人抛了：别的照叫；往外抛第一个（工件照它的规矩报成 ListenerError）；表自己照常、不算部件图也不算 PlaceChanges 出错", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures;
    L(A, 1, {}); L(A, 2, {});
    const gs = graphs(); gs.attach(A);
    const caught = (fn: () => void): unknown => { try { fn(); } catch (e) { return e; } return null; };
    let other = 0;
    const off = gs.places.onSettled(() => { throw new Error("first"); });
    gs.places.onSettled(() => { throw new Error("second"); });
    gs.places.onSettled(() => { other++; });
    const e1 = caught(() => g.do({ name: "setProp", args: { guid: gid(1), name: "parts", value: [{ guid: P(1), asset: { ref: gid(2) } }] } })) as { name?: string; cause?: unknown };
    eq(e1?.name, "ListenerError", "工件报成听的人抛了");
    eq(String((e1.cause as Error)?.message), "first", "往外抛的是第一个");
    eq(other, 1, "别的照叫");
    eq(gs.parts.fault, null, "不算部件图出错");
    eq(gs.places.fault, null, "不算 PlaceChanges 出错");
    compareParts(gs.parts, r, [], "表照常");
    off();
    const e2 = caught(() => g.do({ name: "setProp", args: { guid: gid(2), name: "x", value: 1 } })) as { cause?: unknown };
    eq(String((e2?.cause as Error)?.message), "second", "退订了第一个之后");
    eq(other, 2, "又叫了一次");
  });
});
