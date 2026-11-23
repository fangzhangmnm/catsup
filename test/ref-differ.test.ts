// test/ref-differ.test.ts —— 大刀第十三刀（改）：比对的人对笨办法（测试第 1 条）、细到项（第 6 条）、坏了和听的人抛了（第 10 条里它的那一半）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 1 段）。施工单 ai-docs/20261121-big-knife-workorder.md「第十三刀（改）」。
// 只经 lib/dependency/index.ts、lib/asset-workpiece/index.ts（夹具 asset-workpiece-kit.ts、走法 ref-walk-kit.ts）。全程不调 rebuildRefs()。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import type { AssetChanges, AssetReader, Guid } from "../lib/asset-workpiece/index.ts";
import { RefDiffer, type RefDelta, type RefNow } from "../lib/dependency/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { J, P, type Doc, bruteRefs, enc, msDiff, refWalk } from "./ref-walk-kit.ts";

const PARTS = { parts: "guid" } as const;
const nowLine = (n: RefNow) => enc(n.user, n.at.key, n.at.item, n.at.field, n.at.direct, n.target);
const deltaLine = (d: RefDelta) => `${d.d > 0 ? "+" : "-"}${enc(d.user, d.at.key, d.at.item, d.at.field, d.at.direct, d.target)}`;
const allLines = (d: RefDiffer) => [...d.all()].map(nowLine).sort();
const deltaLines = (ds: readonly RefDelta[]) => ds.map(deltaLine).sort();
const srcOf = (aw: ReturnType<typeof fresh>["aw"], reader: AssetReader = aw.reader) => ({ reader, onChanges: (fn: (c: AssetChanges) => void) => aw.onChanges(fn), pending: () => aw.pending() });

describe("第十三刀（改）测试第 1 条：比对的人对笨办法（随机走，全程不调 rebuildRefs）", () => {
  it("10 个种子 × 250 步：每次发布之后 all() 逐条等于笨办法；这一次的差 = 发布前后两份 all() 的差；一步开着时 pending() = 笨办法现数的减 all()，问完 all() 没变；三个比对的人（登记 parts / 不登记 / 有时同一份交两遍）", () => {
    const sum: Record<string, number> = {};
    for (let seed = 1; seed <= 10; seed++) {
      let d1!: RefDiffer, d2!: RefDiffer, d3!: RefDiffer, r!: AssetReader, failure: unknown = null, prev: string[] = [], twice = 0;
      const kinds = refWalk(seed * 7919, 250, {
        setup(w) {
          r = w.aw.reader;
          d1 = new RefDiffer({ keyed: [{ key: "parts", by: "guid" }] });
          d2 = new RefDiffer();
          d3 = new RefDiffer({ keyed: [{ key: "parts", by: "guid" }] });
          d1.attach(w.aw); d2.attach(srcOf(w.aw));
          d3.attach({ ...srcOf(w.aw), onChanges: (fn) => w.aw.onChanges((c) => { fn(c); if (w.rand() < 0.2) { twice++; fn(c); } }) });
          prev = allLines(d1);
          d1.onDiff((c, ds) => {
            if (failure || !c) return;
            try {
              w.count(`发布:${c.why}`);
              const now = allLines(d1), want = msDiff(prev, now);
              eq(J(deltaLines(ds!)), J(want), `seed ${seed}: deltas of a ${c.why} publish = the difference of all() before and after`);
              if (ds!.length) w.count("引用变了");
              prev = now;
            } catch (x) { failure = x; }
          });
          let lastC: AssetChanges | null = null;
          d3.onDiff((c, ds) => { if (failure || !c) return; if (c === lastC && ds!.length) failure = new Error(`seed ${seed}: the same changes fed twice gave deltas the second time: ${J(deltaLines(ds!))}`); lastC = c; });
        },
        settled(what) {
          if (failure) throw failure;
          const want = bruteRefs(r, PARTS);
          eq(J(allLines(d1)), J(want), `${what}: all() (parts registered)`);
          eq(J(allLines(d3)), J(want), `${what}: all() (sometimes fed twice)`);
          eq(J(allLines(d2)), J(bruteRefs(r, {})), `${what}: all() (nothing registered)`);
        },
        midStep(what) {
          const before = allLines(d1), p = d1.pending();
          eq(J(deltaLines(p)), J(msDiff(before, bruteRefs(r, PARTS))), `${what}: pending() = now − settled`);
          eq(J(allLines(d1)), J(before), `${what}: pending() did not touch the old record`);
          eq(J(deltaLines(d2.pending())), J(msDiff(allLines(d2), bruteRefs(r, {}))), `${what}: pending() (nothing registered)`);
        },
      });
      for (const [n, c] of Object.entries(kinds)) sum[n] = (sum[n] ?? 0) + c;
      if (twice) sum["同一份交两遍"] = (sum["同一份交两遍"] ?? 0) + twice;
      eq(d1.fault, null, "d1 的听的人没抛"); eq(d3.fault, null, "d3 的听的人没抛");
      eq(d1.broken, null, "d1 没坏");
    }
    for (const n of ["发布:commit", "发布:cancel", "发布:undo", "发布:redo", "发布:frame", "引用变了", "规矩拒了", "命令失败退回去", "跑成三条", "预演", "同一份交两遍", "一步开着时问过",
      "写:seq", "写:overrideDeep", "写:whole", "写:remove", "写:copy", "写:repoint", "写:ownInner", "写:itemNote", "写:insert", "写:delPart",
      "成:part.add", "成:part.setOverride", "成:part.move", "成:asset.remove", "成:asset.repoint", "成:setProp", "成:add"]) assert((sum[n] ?? 0) > 2, `走到了 ${n}：${sum[n] ?? 0}`);
  });
  it("手写：清单里两项身份相同（load 进来就重 / 写出来的重），引用的 item 都是那个身份；删掉其中一项、改另一项都对；成和不成来回变 = 这个键的引用先减后加", () => {
    const k = fresh(), A = k.aw, r = A.reader, g = A.gestures, W = A.writer;
    A.load.asset(gid(1), { _type: "plain", _etag: null, _timestamp: null, parts: [{ guid: P(1), of: { ref: gid(2) } }, { guid: P(1), of: { ref: gid(3) } }], m: { ref: gid(2) } } as never);
    A.load.asset(gid(2), { _type: "plain", _etag: null, _timestamp: null } as never);
    const d = new RefDiffer({ keyed: [{ key: "parts", by: "guid" }] });
    d.attach(A);
    const check = (what: string) => eq(J(allLines(d)), J(bruteRefs(r, PARTS)), what);
    check("load 进来就重");
    assert(allLines(d).filter((x) => x.includes(`|string:${P(1)}|of|1|`)).length === 2, "两项的 of 都记在 P1 下");
    let last: readonly RefDelta[] = [];
    d.onDiff((_c, ds) => { if (ds) last = ds; });
    const o = g.begin({ label: "删一项", direct: true });   // 底层不能按身份找重了的项：整张换成只剩一项
    W.put(o.pass, gid(1), [], ["parts"], [[{ guid: P(1), of: { ref: gid(2) } }]]);
    o.commit();
    check("删掉其中一项");
    const o2 = g.begin({ label: "改剩下那项", direct: true });
    W.put(o2.pass, gid(1), ["parts", { by: "guid", is: P(1) }], ["of"], [{ ref: gid(9) }]);
    o2.commit();
    check("没有重的了：逐项改那一项");
    eq(J(deltaLines(last)), J([`+${enc(gid(1), "parts", P(1), "of", true, gid(9))}`, `-${enc(gid(1), "parts", P(1), "of", true, gid(2))}`].sort()), "这一次只差那一处");
    const o3 = g.begin({ label: "不成清单", direct: true });
    W.put(o3.pass, gid(1), [], ["parts"], [[{ guid: P(1), of: { ref: gid(9) } }, { x: { ref: gid(2) } }]]);
    o3.commit();
    check("有一项没有身份：整个键照普通的值记");
    assert(last.some((x) => x.d < 0 && x.at.item !== null) && last.some((x) => x.d > 0 && x.at.item === null), "先减后加（at 变了）");
    const o4 = g.begin({ label: "写出来的重", direct: true });
    W.put(o4.pass, gid(1), [], ["parts"], [[{ guid: P(2), of: { ref: gid(2) } }, { guid: P(2), of: { ref: gid(3) } }]]);
    o4.commit();
    check("写出来的重");
    const o5 = g.begin({ label: "回到不重", direct: true });
    W.put(o5.pass, gid(1), [], ["parts"], [[{ guid: P(2), of: { ref: gid(2) } }, { guid: P(3), of: { ref: gid(3) } }, { guid: P(4), of: { ref: gid(4) } }]]);
    o5.commit();
    check("回到不重");
    const o7 = g.begin({ label: "改名成数", direct: true });
    W.put(o7.pass, gid(1), [], ["parts"], [[{ guid: 7.5, of: { ref: gid(2) } }, { guid: 7.5, of: { ref: gid(3) } }]]);
    o7.commit();
    check("身份是有限的数也算（也可以重）");
  });
});

describe("第十三刀（改）测试第 6 条：细到项（数读了几次，不量时间）", () => {
  it("十万项的清单里改一项 / 插一项 / 删一项：比对的人只读一次 doc、一次 find；差只有那一处", () => {
    const k = fresh(), A = k.aw, W = A.writer, g = A.gestures;
    const N = 100_000, items: Doc[] = [];
    for (let i = 0; i < N; i++) items.push({ guid: P(i + 1), of: { ref: gid(2) } });
    A.load.asset(gid(1), { _type: "plain", _etag: null, _timestamp: null, parts: items, m: { ref: gid(3) } } as never);
    A.load.asset(gid(2), { _type: "plain", _etag: null, _timestamp: null } as never);
    const n = { doc: 0, find: 0 };
    const counting = new Proxy(A.reader, { get(t, p) {
      const v = Reflect.get(t, p) as unknown;
      if (p === "doc" || p === "find") return (...a: unknown[]) => { n[p]++; return (v as (...x: unknown[]) => unknown).apply(t, a); };
      return typeof v === "function" ? (v as (...x: unknown[]) => unknown).bind(t) : v;
    } }) as AssetReader;
    const d = new RefDiffer({ keyed: [{ key: "parts", by: "guid" }] });
    d.attach(srcOf(A, counting));
    let last: readonly RefDelta[] = [];
    d.onDiff((_c, ds) => { if (ds) last = ds; });
    const one = (what: string, fn: (p: U.WritePass) => void, want: string[]) => {
      const o = g.begin({ label: what, direct: true });
      fn(o.pass);
      n.doc = 0; n.find = 0;
      o.commit();
      eq(n.doc, 1, `${what}: 读了一次 doc`); eq(n.find, 1, `${what}: 读了一次 find`);
      eq(J(deltaLines(last)), J(want.sort()), `${what}: 差只有那一处`);
    };
    one("改一项的 of", (p) => W.put(p, gid(1), ["parts", { by: "guid", is: P(50_000) }], ["of"], [{ ref: gid(3) }]),
      [`-${enc(gid(1), "parts", P(50_000), "of", true, gid(2))}`, `+${enc(gid(1), "parts", P(50_000), "of", true, gid(3))}`]);
    one("插一项", (p) => W.insert(p, gid(1), ["parts"], [{ guid: P(N + 1), of: { ref: gid(3) } }], { by: "guid" }),
      [`+${enc(gid(1), "parts", P(N + 1), "of", true, gid(3))}`]);
    one("删一项", (p) => W.delete(p, gid(1), ["parts"], [P(7)], { by: "guid" }),
      [`-${enc(gid(1), "parts", P(7), "of", true, gid(2))}`]);
    const o = g.begin({ label: "parts 以外", direct: true });
    W.put(o.pass, gid(1), [], ["m"], [{ ref: gid(2) }]);
    n.doc = 0; n.find = 0;
    o.commit();
    eq(n.find, 0, "parts 以外的键：不找项"); eq(n.doc, 1, "读一次 doc");
    eq(J(deltaLines(last)), J([`-${enc(gid(1), "m", null, null, true, gid(3))}`, `+${enc(gid(1), "m", null, null, true, gid(2))}`].sort()), "差只有 m 那一处");
    const o2 = g.begin({ label: "一步开着", direct: true });
    W.put(o2.pass, gid(1), ["parts", { by: "guid", is: P(9) }], ["of"], [{ ref: gid(1) }]);
    n.doc = 0; n.find = 0;
    eq(d.pending().length, 2, "pending：那一处的一减一加");
    eq(n.find, 1, "pending 也只找那一项"); eq(n.doc, 1, "pending 读一次 doc");
    o2.cancel();
  });
});

describe("第十三刀（改）测试第 10 条（比对的人那一半）：接法、坏了、听的人抛了", () => {
  it("没接之前读 = 抛；接第二次 = 抛；登记写错 = 抛；没有一步开着 pending() 是空的", () => {
    const d = new RefDiffer();
    let threw = 0;
    for (const f of [() => [...d.all()], () => d.pending(), () => d.rebuild(), () => d.reader]) { try { f(); } catch { threw++; } }
    eq(threw, 4, "没接之前：all / pending / rebuild / reader 都抛");
    const k = fresh();
    d.attach(k.aw);
    let again = false;
    try { d.attach(k.aw); } catch { again = true; }
    assert(again, "接第二次 = 抛");
    eq(d.pending().length, 0, "没有一步开着：空的");
    for (const bad of [[{ key: "", by: "guid" }], [{ key: "_type", by: "guid" }], [{ key: "p", by: "" }], [{ key: "p", by: "a" }, { key: "p", by: "b" }]]) {
      let t = false;
      try { new RefDiffer({ keyed: bad }); } catch { t = true; }
      assert(t, `登记写错 = 抛：${J(bad)}`);
    }
    const names = Object.getOwnPropertyNames(RefDiffer.prototype).filter((x) => x !== "constructor").sort();
    eq(J(names), J(["all", "attach", "attached", "broken", "clearFault", "dispose", "fault", "onDiff", "pending", "pendingWrites", "reader", "rebuild"]), "公开的口就这些（没有补齐的口）");
  });
  it("自己比到一半抛了：broken 记上、往外抛（底层报成听的人抛了）；之后 all() / pending() 抛；发布照到但不比；rebuild() 之后好，叫一遍听的人（两个 null）", () => {
    const k = fresh(), A = k.aw, g = A.gestures;
    A.load.asset(gid(1), { _type: "plain", _etag: null, _timestamp: null, m: { ref: gid(2) } } as never);
    let boom = false;
    const flaky = new Proxy(A.reader, { get(t, p) {
      const v = Reflect.get(t, p) as unknown;
      if (p === "doc") return (...a: unknown[]) => { if (boom) throw new Error("reader broke"); return (v as (...x: unknown[]) => unknown).apply(t, a); };
      return typeof v === "function" ? (v as (...x: unknown[]) => unknown).bind(t) : v;
    } }) as AssetReader;
    const d = new RefDiffer();
    d.attach(srcOf(A, flaky));
    const calls: string[] = [];
    d.onDiff((c) => { calls.push(c ? c.why : "null"); });
    boom = true;
    let surfaced = false;
    try { g.do({ name: "setProp", args: { guid: gid(1), name: "m", value: { ref: gid(3) } } }); } catch (e) { surfaced = e instanceof U.ListenerError; }
    assert(surfaced, "往外抛（底层的 ListenerError）");
    assert(d.broken !== null && String((d.broken.error as Error).message) === "reader broke", "broken 记上");
    eq(J(calls), "[]", "坏的时候不叫听的人");
    let threw = 0;
    for (const f of [() => d.all(), () => d.pending()]) { try { f(); } catch { threw++; } }
    eq(threw, 2, "坏了：all / pending 都抛");
    boom = false;
    g.do({ name: "setProp", args: { guid: gid(1), name: "m", value: { ref: gid(4) } } });
    eq(J(calls), "[]", "坏着：发布照到但不比、不叫");
    d.rebuild();
    eq(d.broken, null, "rebuild 之后好");
    eq(J(calls), '["null"]', "rebuild 叫一遍（两个 null）");
    eq(J(allLines(d)), J(bruteRefs(A.reader, {})), "rebuild 之后对");
  });
  it("听的人抛了：记在 fault 上（留第一个），别的听的人照叫，比对的人自己照常", () => {
    const k = fresh(), A = k.aw, g = A.gestures;
    A.load.asset(gid(1), { _type: "plain", _etag: null, _timestamp: null } as never);
    const d = new RefDiffer();
    d.attach(A);
    let n = 0, seen = 0;
    d.onDiff(() => { n++; throw new Error(`boom ${n}`); });
    d.onDiff((c) => { if (c) seen++; });
    g.do({ name: "setProp", args: { guid: gid(1), name: "m", value: { ref: gid(2) } } });
    g.do({ name: "setProp", args: { guid: gid(1), name: "m", value: { ref: gid(3) } } });
    eq(seen, 2, "后一个照叫"); eq(n, 2, "抛的那个也照叫");
    eq(String((d.fault!.error as Error).message), "boom 1", "fault 留第一个");
    eq(J(allLines(d)), J(bruteRefs(A.reader, {})), "自己照常");
    eq(d.broken, null, "听的人抛了不算它坏");
    d.clearFault(); eq(d.fault, null, "clearFault");
  });
});
