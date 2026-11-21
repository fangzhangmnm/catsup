// test/workpiece-knife6b.test.ts —— 弥补刀（第六刀之二）：施工单 ai-docs/20261121-knife6b-fixup-workorder.md 第六节，每条写成去攻的测试。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，弥补刀）。只用工件的公开面（lib/workpiece/index.ts）。
import { describe, it, eq, assert } from "./runner.mjs";
import { changesBytes, follow, open, type Changes, type Guid, type Listener, type Workpiece } from "../lib/workpiece/index.ts";

const MANIFEST = `{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`;
const enc = new TextEncoder();
const throws = (fn: () => unknown, re: RegExp): void => {
  let e: unknown = null;
  try { fn(); } catch (x) { e = x; }
  assert(e !== null, `应该抛 ${re}`);
  assert(re.test(String((e as Error).message ?? e)), `抛的是「${String((e as Error).message ?? e)}」，不合 ${re}`);
};
const G = (n: number): Guid => `00000000-0000-4000-a600-${n.toString(16).padStart(12, "0")}`;
const A = G(1), B = G(2), C = G(3), D = G(4);
let k = 0;
type More = { logBytes?: number; quotaBytes?: number; devChecks?: boolean };
const blank = (more: More = {}): Workpiece => open(new Map([["manifest.json", enc.encode(MANIFEST)]]), [], { devChecks: true, ...more, sources: { mintEtag: () => `e${++k}`, now: () => "2026-11-21T00:00:00Z" } });
/** A 有一份几何（edge 三行、i32 列 id）；B 空。 */
function sample(more: More = {}): Workpiece {
  const wp = blank(more), s = wp.begin({ name: "建" });
  s.addAsset("definitions", A, { name: "甲" });
  s.addAsset("definitions", B, { name: "乙" });
  s.addGeometryKind(A, "edge", 3, [{ info: { name: "id", type: "i32" }, data: Int32Array.from([7, 8, 9]) }]);
  s.commit();
  return wp;
}
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);

describe("弥补刀第一段：工件的七处小改", () => {
  it("第 1 条：落定时交命令清单——history 最后一条就是那两条，撤销重做之后还是；交空的 = 抛，这一步还开着、没变", () => {
    const wp = sample(), s = wp.begin({ name: "拖" });
    for (const v of [1, 2, 3]) s.setCells(A, "edge", "id", [0], [v]);
    const cmds = [{ name: "挪", args: { by: [1, 2, 3] } }, { name: "转", args: 90 }];
    throws(() => s.commit([]), /non-empty/);
    throws(() => s.commit([{ name: "" }]), /no name/);
    throws(() => s.commit([{ name: "坏", args: NaN as never }]), /JSON/);
    eq(wp.openSeq, 3, "还开着、没变");
    eq(wp.asset(A)!.geometry!.column("edge", "id")[0], 3);
    s.commit(cmds);
    const last = () => wp.history[wp.history.length - 1].commands;
    eq(JSON.stringify(last()), JSON.stringify(cmds));
    wp.undo(); wp.redo();
    eq(JSON.stringify(last()), JSON.stringify(cmds), "撤销再重做之后还是");
    const s2 = wp.begin({ name: "不给" }); s2.setCells(A, "edge", "id", [0], [4]); s2.commit();
    eq(JSON.stringify(last()), JSON.stringify([{ name: "不给" }]), "不给 = 照旧");
  });

  it("第 2 条：peekUndo——五步撤两步：0 是第三步、1 是第二步、3 是 undefined；有一步开着照样答", () => {
    const wp = blank();
    for (let i = 1; i <= 5; i++) { const s = wp.begin({ name: `第${i}步` }); s.addAsset("definitions", G(100 + i)); s.commit(); }
    wp.undo(); wp.undo();
    eq(wp.peekUndo()!.commands[0].name, "第3步");
    eq(wp.peekUndo(0)!.commands[0].name, "第3步");
    eq(wp.peekUndo(1)!.commands[0].name, "第2步");
    eq(wp.peekUndo(2)!.commands[0].name, "第1步");
    eq(wp.peekUndo(3), undefined);
    const s = wp.begin({ name: "开着" }); s.addAsset("definitions", G(200));
    eq(wp.peekUndo()!.commands[0].name, "第3步", "开着时照样答");
    s.cancel();
    throws(() => wp.peekUndo(-1), /whole number/);
  });

  it("第 3 条：开一步「写、退回」三百次，再写、落定：changesSince(开步之前的号) 只有一份", () => {
    const wp = sample(), at = wp.changeSeq, s = wp.begin({ name: "拖" });
    for (let i = 0; i < 300; i++) { s.setCells(A, "edge", "id", [1], [i]); s.rewind(); }
    eq(wp.changeSeq, at, "退回不加 changeSeq");
    assert(wp.openSeq >= 600, "openSeq 照旧加");
    s.setCells(A, "edge", "id", [1], [42]); s.commit();
    eq(wp.changesSince(at)!.length, 1);
  });

  it("第 4 条：预算——一千个小步都问得到；一份比预算还大的问得到、之前的都 null；随机一万步之后留着的不超过预算加最新那一份", () => {
    const wp = sample({ devChecks: false }), at = wp.changeSeq;
    for (let i = 0; i < 1000; i++) { const s = wp.begin({ name: `小${i}` }); s.setCells(A, "edge", "id", [i % 3], [i]); s.commit(); }
    eq(wp.changesSince(at)!.length, 1000);
    const s = wp.begin({ name: "大" }); s.addRows(A, "edge", 1_100_000); const big = s.commit();
    assert(changesBytes(big) > 4 * 1024 * 1024, `那一份估出来 ${changesBytes(big)} 字节，比预算大`);
    eq(wp.changesSince(wp.changeSeq - 1)![0], big, "它问得到");
    eq(wp.changesSince(wp.changeSeq - 2), null, "它之前的都答 null");
    const budget = 30_000, w2 = sample({ devChecks: false, logBytes: budget }), r = rng(4);
    for (let i = 0; i < 10_000; i++) { const t = w2.begin({ name: `r${i}` }); t.addRows(A, "edge", 1 + Math.floor(r() * (r() < 0.01 ? 20000 : 200))); t.commit(); }
    let n = 0; while (w2.changesSince(w2.changeSeq - n - 1) !== null) n++;
    const kept = w2.changesSince(w2.changeSeq - n)!, total = kept.reduce((x, c) => x + changesBytes(c), 0);
    assert(total <= budget + changesBytes(kept[kept.length - 1]), `留着 ${n} 份共 ${total} 字节，预算 ${budget}`);
    assert(n > 1, "不是只剩一份");
  });

  /** 跟着的：每个 asset 有哪些 property 名（排好的、用逗号连起来）。reset 数一共叫了几次。 */
  function propNames(wp: Workpiece): Listener<string> & { resets: number } {
    const all = (): string => [...wp.assets()].map((a) => `${a.guid}:${[...a.propertyNames()].sort().join(",")}`).sort().join("|");
    const have = new Map<Guid, string>(), stale = new Set<Guid>();
    const one = (g: Guid): void => { const a = wp.asset(g); if (a) have.set(g, [...a.propertyNames()].sort().join(",")); else have.delete(g); };
    const self = {
      resets: 0,
      mark(c: Changes): void { for (const g of [...c.added, ...c.removed, ...c.changed.keys()]) stale.add(g); },
      sync(): void { for (const g of stale) one(g); stale.clear(); },
      state: (): string => [...have].map(([g, v]) => `${g}:${v}`).sort().join("|"),
      rebuilt: all,
      reset(): void { self.resets++; have.clear(); stale.clear(); for (const a of wp.assets()) one(a.guid); },
    };
    self.reset(); self.resets = 0;
    return self;
  }

  it("第 5 条：两个跟着的（每步都读含开着时 / 只在最后读一次），随机两百步之后都和从头算的一样（三个种子）", () => {
    for (const seed of [11, 22, 33]) {
      const wp = sample(), r = rng(seed), l1 = propNames(wp), l2 = propNames(wp);
      const f1 = follow(wp, l1, (a, b) => a === b), f2 = follow(wp, l2, (a, b) => a === b);
      const names = ["x", "y", "z"], gs = [A, B];
      for (let i = 0; i < 200; i++) {
        const x = r();
        if (x < 0.12) wp.undo();
        else if (x < 0.22) wp.redo();
        else {
          const s = wp.begin({ name: `随${i}` });
          for (let j = 0, n = 1 + Math.floor(r() * 4); j < n; j++) {
            const y = r(), g = gs[Math.floor(r() * 2)], nm = names[Math.floor(r() * 3)];
            if (y < 0.4) s.setProperty(g, nm, Math.floor(r() * 9));
            else if (y < 0.55) s.setProperty(g, nm, undefined);
            else if (y < 0.7) s.rewind();
            else if (y < 0.85) { const was = wp.asset(g)!.property(nm); s.setProperty(g, nm, 5); s.setProperty(g, nm, was); }   // 写了又写回原值
            else s.setProperty(g, nm, "s");
            f1.check();   // 开着时也读
          }
          if (r() < 0.2) s.cancel(); else s.commit();
        }
        f1.check();
      }
      f1.check(); f2.check();
      eq(f2.read(), l2.rebuilt(), `种子 ${seed}`);
    }
  });

  it("第 6 条：隔着超过预算才来读——这一次读到的和从头算的一样；之后十步每步读一次，reset 一共一次", () => {
    const wp = sample({ logBytes: 2000 }), l = propNames(wp), f = follow(wp, l, (a, b) => a === b);
    for (let i = 0; i < 60; i++) { const s = wp.begin({ name: `${i}` }); s.setProperty(A, `p${i % 7}`, i); s.commit(); }
    f.check();
    eq(l.resets, 1);
    for (let i = 0; i < 10; i++) {
      const s = wp.begin({ name: `后${i}` }); s.setProperty(B, `q${i}`, i);
      if (i % 3 === 0) { f.check(); s.rewind(); }   // 开着时读，再退回
      s.commit(); f.check();
    }
    eq(l.resets, 1, "只叫了一次");
    // 一步开着时跟丢：reset 之后退回，读到的照样对
    const w3 = sample({ logBytes: 2000 }), l3 = propNames(w3), f3 = follow(w3, l3, (a, b) => a === b);
    for (let i = 0; i < 60; i++) { const s = w3.begin({ name: `${i}` }); s.setProperty(A, `p${i % 7}`, i); s.commit(); }
    const s3 = w3.begin({ name: "开着丢" }); s3.setProperty(B, "新", 1);
    f3.check(); eq(l3.resets, 1);
    s3.rewind(); f3.check(); s3.commit(); f3.check();
  });

  it("第 7 条：一条命令参数有一兆的历史算进配额——配额设成一兆多一点，再落定一步大的，前面的小步被整步挤掉，最新的一直在", () => {
    const wp = sample({ quotaBytes: 1024 * 1024 + 4096, devChecks: false });
    const s1 = wp.begin({ name: "小" }); s1.setCells(A, "edge", "id", [0], [1]); s1.commit();
    eq(wp.history.length, 2, "sample 那一步 + 小");
    const s2 = wp.begin({ name: "大" }); s2.setCells(A, "edge", "id", [0], [2]); s2.commit([{ name: "大", args: "x".repeat(1024 * 1024) }]);
    eq(wp.history.length, 1, "参数一兆（写成 JSON 乘二 = 两兆）超了配额：前面的整步挤掉、最新的这一步还在");
    eq(wp.history[0].commands[0].name, "大");
    const s3 = wp.begin({ name: "再小" }); s3.setCells(A, "edge", "id", [0], [3]); s3.commit();
    eq(wp.history.length, 1, "再来一步：大的那一步被挤掉");
    eq(wp.history[0].commands[0].name, "再小");
  });

  it("第 8 条：partsOrder——挪一个部件（格子）只有 parts；加、删、换先后、甲挪到乙（两边）是真；改摆的是谁是假；同一步加了又删两样都假", () => {
    const wp = blank(), s = wp.begin({ name: "建" });
    for (const g of [A, B, C, D]) s.addAsset("definitions", g);
    s.addPart(A, { guid: G(11), of: C, transform: { position: [0, 0, 0] } });
    s.addPart(A, { guid: G(12), of: C });
    s.addPart(B, { guid: G(13), of: D });
    s.commit();
    const run = (f: (st: ReturnType<Workpiece["begin"]>) => void): Changes => { const st = wp.begin({ name: "x" }); f(st); return st.commit(); };
    const pc = (c: Changes, g: Guid): string => { const a = c.changed.get(g); return a ? `${a.parts}/${a.partsOrder}` : "none"; };
    eq(pc(run((st) => st.setPartCells("position", [wp.parts.rowOf(A, G(11))!], [1, 2, 3])), A), "true/false", "挪位置");
    eq(pc(run((st) => st.addPart(A, { guid: G(14), of: D })), A), "true/true", "加一个");
    eq(pc(run((st) => st.removePart(A, G(14))), A), "true/true", "删一个");
    eq(pc(run((st) => st.movePart(A, G(12), A, G(11))), A), "true/true", "同一张里换先后");
    const mv = run((st) => st.movePart(A, G(12), B));
    eq(pc(mv, A) + " " + pc(mv, B), "true/true true/true", "甲挪到乙，两边都算");
    eq(pc(run((st) => st.setPartOf(B, G(13), C)), B), "true/false", "改摆的是谁");
    const both = run((st) => { st.addPart(A, { guid: G(15), of: D }); st.removePart(A, G(15)); });
    const a = both.changed.get(A);
    eq(a ? `${a.parts}/${a.partsOrder}` : "none", "none", "同一步加了又删：两样都假（不在 changed 里）");
    const u = wp.undo()!; eq(pc(u, B), "true/false", "撤销改摆的是谁：假");
    const u2 = wp.undo()!;   // 加了又删那一步不进历史（什么都没留下），下一次撤销翻的就是甲挪到乙
    eq(pc(u2, A) + " " + pc(u2, B), "true/true true/true", "撤销甲挪到乙：两边都真");
    const rd = wp.redo()!; eq(pc(rd, A), "true/true", "重做也真");
    const st = wp.begin({ name: "退回" }); st.addPart(A, { guid: G(16), of: D }); const rw = st.rewind();
    eq(pc(rw, A), "true/true", "退回加过一个的：真");
    st.setPartCells("position", [wp.parts.rowOf(A, G(11))!], [9, 9, 9]); const rw2 = st.rewind(); st.cancel();
    eq(pc(rw2, A), "true/false", "退回只挪过位置的：假");
  });
});
