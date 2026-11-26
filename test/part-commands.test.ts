// test/part-commands.test.ts —— 大刀第十刀测试第 5、6 条：部件的两条规矩、七条部件命令。施工单 ai-docs/20261121-big-knife-workorder.md「第十刀」第 3、4、5 节。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 3 段）。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十三刀（改）第 3 段）：规矩拿部件图；接线照 ref-walk-kit.ts 的先后（两张表 → 工件 → 装 → attach）。
//   原来问「用的人那份 PlaceIndex」的断言改问 parts；「和从头算一样」改成对 PartGraph.scan。断言本身没改。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 2 段）：部件命令经工件自带的登记册登记（k.reg）；参数的样子改由登记册查，五句报错的话跟着改（施工记录里一条一行）。
// 只经 lib/expansion/index.ts、lib/asset-workpiece/index.ts、lib/undo/index.ts（夹具 asset-workpiece-kit.ts）。样本全是这里手写的新的。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import type { AssetDoc, Guid } from "../lib/asset-workpiece/index.ts";
import type { Json } from "../lib/undo/index.ts";
import { PartGraph, partRules, registerPartCommands, PART_GUID_UNIQUE, NO_PLACE_LOOP } from "../lib/expansion/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { graphs } from "./ref-walk-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const P = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
type Doc = { [k: string]: Json };
const item = (p: number, asset: number, override?: Doc): Doc => ({ guid: P(p), asset: { ref: gid(asset) }, ...(override ? { override } : {}) });

/** 一份装好规矩和部件命令的工件；部件图和规矩共用一张。装完 ready() = 两张图接上。 */
function kit() {
  const gs = graphs();
  const k = fresh({ rules: partRules(() => gs.parts) });
  registerPartCommands(k.reg);
  const L = (n: number, d: Doc) => k.aw.load.asset(gid(n), { _type: "plain", _etag: null, _timestamp: null, ...d } as never);
  const ready = () => gs.attach(k.aw);
  return { ...k, get ix() { return gs.parts; }, L, ready };
}
/** 命令那一组用的样本：
 *  1 摆 2、3、2（P2 盖了 transform 和 display）；2 摆 3、带两个引用（3 在这一组里、4 在外面）；3 引用 2；4 没有 parts 这个键；
 *  5 的 parts 认不出；6 的 parts 里 guid 重了（装进来的，规矩不查装）；7 有 P1（和 1 的 P1 同 guid）和一个摆着不在的东西的 P8。 */
function sample() {
  const k = kit();
  k.L(1, { parts: [item(1, 2), item(2, 3, { transform: { position: [1, 0, 0] }, display: { hidden: true } }), item(3, 2)] });
  k.L(2, { parts: [item(4, 3)], link: { ref: gid(3) }, mat: { ref: gid(4) }, name: "two" });
  k.L(3, { name: "leaf", back: { ref: gid(2) } });
  k.L(4, { name: "empty" });
  k.L(5, { parts: "坏的" });
  k.L(6, { parts: [item(9, 3), item(9, 4)] });
  k.L(7, { parts: [item(1, 3), item(8, 0xff)] });
  k.ready();
  return k;
}
const make = () => { const k = sample(); return { gestures: k.aw.gestures, look: () => k.look(true) }; };
const OTHER: U.Call = { name: "setProp", args: { guid: gid(3), name: "tint", value: 1 } };
const doc = (k: ReturnType<typeof kit>, n: number) => (k.aw.reader.find(gid(n), []) as AssetDoc | undefined) as Doc | undefined;
const partIds = (k: ReturnType<typeof kit>, n: number) => ((doc(k, n)?.parts ?? []) as Doc[]).map((x) => x.guid);
/** 部件图做完的那一份和从头算的逐样一样（places、placedBy）。 */
function sameAsRebuild(k: ReturnType<typeof kit>, what: string): void {
  const f = PartGraph.scan(k.aw.reader);
  const gs = new Set<Guid>([...k.aw.reader.guids()]);
  for (const g of k.aw.reader.guids()) for (const x of f.places(g)) gs.add(x);
  for (const g of [...gs].sort()) {
    eq(J(k.ix.places(g)), J(f.places(g)), `${what}: places(${g.slice(-2)})`);
    eq(J(k.ix.placedBy(g)), J(f.placedBy(g)), `${what}: placedBy(${g.slice(-2)})`);
  }
}
function refusedBy(f: () => unknown): string[] {
  try { f(); } catch (e) { if (e instanceof Error && e.name === "RuleRefusedError") return (e as unknown as { problems: { rule: string; guid: string }[] }).problems.map((p) => `${p.rule}@${p.guid.slice(-2)}`); throw e; }
  return [];
}

describe("第十刀测试第 5 条：部件的两条规矩", () => {
  it("一张 parts 里 guid 重了 = 拒（落定时只查 parts 被写过的；装进来就坏的不挡别的步）", () => {
    const k = sample(), before = J(k.look(true));
    eq(J(refusedBy(() => k.aw.gestures.do({ name: "setProp", args: { guid: gid(3), name: "parts", value: [item(30, 4), item(30, 4)] } }))), J([`${PART_GUID_UNIQUE}@03`]), "重了被拒");
    eq(J(k.look(true)), before, "被拒 = 什么都没留");
    k.aw.gestures.do({ name: "setProp", args: { guid: gid(6), name: "name", value: "x" } });   // 6 装进来就重了，这一步没写它的 parts
    eq(doc(k, 6)?.name, "x", "没写 parts 的步不查它");
  });
  it("自己摆自己、绕两层摆回自己 = 拒；绕三层也拒", () => {
    const k = sample();
    eq(J(refusedBy(() => k.aw.gestures.do({ name: "part.add", args: { owner: gid(4), part: { guid: P(40), asset: gid(4) } } }))), J([`${NO_PLACE_LOOP}@04`]), "摆自己");
    eq(J(refusedBy(() => k.aw.gestures.do({ name: "part.add", args: { owner: gid(3), part: { guid: P(41), asset: gid(2) } } }))), J([`${NO_PLACE_LOOP}@03`]), "2 → 3 → 2");
    eq(J(refusedBy(() => k.aw.gestures.do({ name: "part.setAsset", args: { owner: gid(2), parts: [P(4)], asset: gid(1) } }))), J([`${NO_PLACE_LOOP}@02`]), "1 → 2 → 1（换 asset）");
    eq(J(refusedBy(() => k.aw.gestures.do({ name: "part.setOwner", args: { owner: gid(1), part: P(1), to: gid(2) } }))), J([`${NO_PLACE_LOOP}@02`]), "挪进去成了 2 摆 2");
    eq(J(k.ix.places(gid(3))), "[]", "被拒的都没留在 index 里");
  });
  it("经过不在的东西的不算圈；那个东西出现了、接上圈了 = 拒", () => {
    const k = sample();
    k.aw.gestures.do({ name: "part.add", args: { owner: gid(3), part: { guid: P(42), asset: gid(0x77) } } });
    eq(J(partIds(k, 3)), J([P(42)]), "摆着不在的 0x77：过");
    eq(J(refusedBy(() => k.aw.gestures.do({ name: "add", args: { guid: gid(0x77), type: "plain", props: { parts: [item(43, 2)] } } }))), J([`${NO_PLACE_LOOP}@77`]), "加进 0x77、它摆 2：2 → 3 → 0x77 → 2");
    eq(J(refusedBy(() => k.aw.gestures.do({ name: "copy", args: { from: gid(2), to: gid(0x77) } }))), J([`${NO_PLACE_LOOP}@77`]), "拷一份成 0x77（照抄摆 3）：3 → 0x77 → 3");
    eq(k.aw.reader.has(gid(0x77)), false, "两次都没留下");
  });
  it("两样东西只是互相「提到」（不是摆）不算圈；摆一边、另一边只提到也不算", () => {
    const k = sample();
    k.aw.gestures.do({ name: "setProp", args: { guid: gid(4), name: "see", value: { ref: gid(3) } } });
    k.aw.gestures.do({ name: "setProp", args: { guid: gid(3), name: "see", value: { ref: gid(4) } } });
    k.aw.gestures.do({ name: "part.add", args: { owner: gid(4), part: { guid: P(44), asset: gid(3) } } });   // 4 摆 3，3 只提到 4
    eq(J(k.ix.places(gid(4))), J([gid(3)]), "过");
    eq(J(k.aw.problems().filter((p) => p.rule === NO_PLACE_LOOP)), "[]", "从头查也没有圈");
  });
  it("被拒之后取消，再做一步合法的，过；index 和从头算的一样（拒之前发过帧、没发过帧两种）", () => {
    for (const flushFirst of [false, true]) {
      const k = sample(), before = J(k.look(true)), g = k.aw.gestures.begin({ label: "会成圈" });
      g.run({ name: "part.add", args: { owner: gid(3), part: { guid: P(45), asset: gid(1) } } });
      if (flushFirst) g.flush();
      eq(J(refusedBy(() => g.commit())), J([`${NO_PLACE_LOOP}@03`]), `拒（${flushFirst ? "发过帧" : "没发过帧"}）`);
      assert(!g.closed && k.aw.gestures.open === g, "被拒之后这一步照旧开着");
      g.cancel();
      eq(J(k.look(true)), before, "取消 = 回到原样");
      sameAsRebuild(k, `取消之后（${flushFirst ? "发过帧" : "没发过帧"}）`);
      k.aw.gestures.do({ name: "part.add", args: { owner: gid(3), part: { guid: P(45), asset: gid(4) } } });
      eq(J(k.ix.places(gid(3))), J([gid(4)]), "合法的一步过了");
      sameAsRebuild(k, "合法的一步之后");
    }
  });
  it("一步开着时调 problems()：照现在的样子报；用的人问部件图也是这一刻（第十六刀：图只有这一刻）", () => {
    const k = sample(), g = k.aw.gestures.begin({ label: "开着" });
    g.run({ name: "part.add", args: { owner: gid(3), part: { guid: P(46), asset: gid(1) } } });   // 1 → 2 → 3 → 1
    eq(J(k.aw.problems().filter((p) => p.rule === NO_PLACE_LOOP).map((p) => (p.guid ?? "").slice(-2))), J(["01", "02", "03"]), "照开着的样子报");
    eq(J(k.ix.places(gid(3))), J([gid(1)]), "第十六刀起部件图只有这一刻：用的人问到的也是开着的样子（问不改表的答案，只把账上的补进来）");
    g.cancel();
    sameAsRebuild(k, "取消之后");
  });
  it("problems() 在一份手编的坏样本上两条都报得出，只报该报的", () => {
    const k = kit();
    k.L(1, { parts: [item(1, 2), item(1, 3), item(1, 4)] });   // guid 重了（三次只报一条）；1 不在圈上
    k.L(2, { parts: [item(2, 3)] });
    k.L(3, { parts: [item(3, 2)] });                          // 2 ↔ 3
    k.L(4, { parts: [item(4, 4)] });                          // 摆自己
    k.L(5, { parts: "坏的", ref: { ref: gid(5) } });          // 认不出：两条都不报
    k.L(6, { parts: [item(6, 0xff)] });                       // 摆着不在的
    k.L(7, { see: { ref: gid(8) } }); k.L(8, { see: { ref: gid(7) } });   // 只是互相提到
    k.ready();
    eq(J(k.aw.problems().map((p) => `${p.rule}@${(p.guid ?? "").slice(-2)}`)), J([`${PART_GUID_UNIQUE}@01`, `${NO_PLACE_LOOP}@02`, `${NO_PLACE_LOOP}@03`, `${NO_PLACE_LOOP}@04`]), "四条");
  });
});

// ---- 第 6 条：七条命令 ----
interface Case {
  readonly call: U.Call;
  /** 做完之后读出来对不对：说不对的那一样（对 = null）。 */
  readonly check: (k: ReturnType<typeof kit>) => string | null;
  /** 预演用的另一条（先预演它几帧，再预演 call、落定）。 */
  readonly alt: U.Call;
  /** 参数不对的每一种：参数 → 抛的话里要有的字。 */
  readonly bad: readonly [Json, string][];
}
const expectEq = (what: string, a: unknown, b: unknown): string | null => (J(a) === J(b) ? null : `${what}: ${J(a)} ≠ ${J(b)}`);
const first = (...xs: (string | null)[]) => xs.find((x) => x !== null) ?? null;
const findPart = (k: ReturnType<typeof kit>, n: number, p: number) => ((doc(k, n)?.parts ?? []) as Doc[]).find((x) => x.guid === P(p));

const CASES: Record<string, Case> = {
  "part.add": {
    call: { name: "part.add", args: { owner: gid(1), part: { guid: P(20), asset: gid(4), override: { display: { hidden: true } } }, before: P(2) } },
    check: (k) => first(expectEq("先后", partIds(k, 1), [P(1), P(20), P(2), P(3)]), expectEq("那一项", findPart(k, 1, 20), { guid: P(20), asset: { ref: gid(4) }, override: { display: { hidden: true } } })),
    alt: { name: "part.add", args: { owner: gid(1), part: { guid: P(20), asset: gid(3) } } },
    bad: [
      [null, "args is a dictionary"], [{ owner: gid(1) }, "missing arg part"], [{ owner: gid(1), part: { guid: P(20), asset: gid(4) }, x: 1 }, "unknown arg"],
      [{ owner: gid(0x99), part: { guid: P(20), asset: gid(4) } }, "is not there"], [{ owner: "x", part: { guid: P(20), asset: gid(4) } }, "not a lowercase"],
      [{ owner: gid(5), part: { guid: P(20), asset: gid(4) } }, "can't be read"], [{ owner: gid(6), part: { guid: P(20), asset: gid(4) } }, "twice"],
      [{ owner: gid(1), part: { guid: P(1), asset: gid(4) } }, "already in the parts"], [{ owner: gid(1), part: { guid: P(20), asset: gid(4) }, before: P(99) }, "is not in the parts"],
      [{ owner: gid(1), part: [1] }, "part is"], [{ owner: gid(1), part: { guid: P(20), asset: { ref: gid(4) } } }, "part.asset"], [{ owner: gid(1), part: { guid: P(20), asset: gid(4), override: 3 } }, "override is a dictionary"],
      [{ owner: gid(1), part: { guid: P(20), asset: gid(4), x: 1 } }, "unknown key"], [{ owner: gid(1), part: { guid: "", asset: gid(4) } }, "part.guid"],
    ],
  },
  "part.delete": {
    call: { name: "part.delete", args: { owner: gid(1), parts: [P(1), P(3)] } },
    check: (k) => first(expectEq("剩下的", partIds(k, 1), [P(2)]), expectEq("原样", findPart(k, 1, 2), item(2, 3, { transform: { position: [1, 0, 0] }, display: { hidden: true } }))),
    alt: { name: "part.delete", args: { owner: gid(1), parts: [P(2)] } },
    bad: [
      [{ owner: gid(1), parts: [] }, "non-empty list"], [{ owner: gid(1), parts: P(1) }, "non-empty list"], [{ owner: gid(1), parts: [P(99)] }, "is not in the parts"],
      [{ owner: gid(1), parts: [P(1), P(1)] }, "twice"], [{ owner: gid(0x99), parts: [P(1)] }, "is not there"], [{ owner: gid(5), parts: [P(1)] }, "can't be read"], [{ owner: gid(1) }, "missing arg parts"],
    ],
  },
  "part.setOwner": {
    call: { name: "part.setOwner", args: { owner: gid(1), part: P(2), to: gid(2) } },
    check: (k) => first(expectEq("1 剩下", partIds(k, 1), [P(1), P(3)]), expectEq("2：放在最后", partIds(k, 2), [P(4), P(2)]),
      expectEq("那一项原样", findPart(k, 2, 2), item(2, 3, { transform: { position: [1, 0, 0] }, display: { hidden: true } }))),
    alt: { name: "part.setOwner", args: { owner: gid(1), part: P(2), to: gid(4) } },
    bad: [
      [{ owner: gid(1), part: P(99), to: gid(2) }, "is not in the parts"], [{ owner: gid(1), part: P(1), to: gid(0x99) }, "is not there"],
      [{ owner: gid(1), part: P(1), to: gid(7) }, "already in the parts"], [{ owner: gid(1), part: P(1), to: gid(1) }, "to is the current owner"],
      [{ owner: gid(1), part: P(1), to: gid(5) }, "can't be read"], [{ owner: gid(1), part: 7, to: gid(2) }, "part 7 is not a non-empty string"],
      [{ owner: gid(1), part: P(1) }, "missing arg to"], [{ owner: gid(1), part: P(2), to: gid(2), before: P(4) }, "unknown arg"],
    ],
  },
  "part.reorder": {
    call: { name: "part.reorder", args: { owner: gid(1), part: P(3), before: P(1) } },
    check: (k) => first(expectEq("先后", partIds(k, 1), [P(3), P(1), P(2)]), expectEq("那一项原样", findPart(k, 1, 3), item(3, 2))),
    alt: { name: "part.reorder", args: { owner: gid(1), part: P(1) } },
    bad: [
      [{ owner: gid(1), part: P(99) }, "is not in the parts"], [{ owner: gid(1), part: P(1), before: P(1) }, "before is the part itself"],
      [{ owner: gid(1), part: P(1), before: P(99) }, "is not in the parts"], [{ owner: gid(5), part: P(1) }, "can't be read"],
      [{ owner: gid(0x99), part: P(1) }, "is not there"], [{ owner: gid(1), part: P(1), to: gid(2) }, "unknown arg"],
    ],
  },
  "part.setAsset": {
    call: { name: "part.setAsset", args: { owner: gid(1), parts: [P(1), P(3)], asset: gid(4) } },
    check: (k) => first(expectEq("P1", findPart(k, 1, 1), item(1, 4)), expectEq("P3", findPart(k, 1, 3), item(3, 4)), expectEq("先后", partIds(k, 1), [P(1), P(2), P(3)])),
    alt: { name: "part.setAsset", args: { owner: gid(1), parts: [P(1)], asset: gid(3) } },
    bad: [[{ owner: gid(1), parts: [P(1)], asset: "x" }, "not a lowercase"], [{ owner: gid(1), parts: [P(99)], asset: gid(4) }, "is not in the parts"], [{ owner: gid(6), parts: [P(9)], asset: gid(4) }, "twice"]],
  },
  "part.setProperty": {
    call: { name: "part.setProperty", args: { owner: gid(1), parts: [P(1), P(2), P(3)], name: "transform", values: [{ position: [0, 0, 5] }, null, { position: [1, 1, 1] }] } },
    check: (k) => first(expectEq("P1 新设", findPart(k, 1, 1), item(1, 2, { transform: { position: [0, 0, 5] } })),
      expectEq("P2：null 是普通的值，这一格存成 null；别的格留着", findPart(k, 1, 2), item(2, 3, { transform: null, display: { hidden: true } })), expectEq("P3", findPart(k, 1, 3), item(3, 2, { transform: { position: [1, 1, 1] } }))),
    alt: { name: "part.setProperty", args: { owner: gid(1), parts: [P(1), P(2), P(3)], name: "transform", values: [1, 2, 3] } },
    bad: [
      [{ owner: gid(1), parts: [P(1)], name: "transform", values: [1, 2] }, "as long as parts"], [{ owner: gid(1), parts: [P(1)], name: "", values: [1] }, "name \"\" is not a non-empty string"],
      [{ owner: gid(1), parts: [P(1)], name: 3, values: [1] }, "name 3 is not a non-empty string"], [{ owner: gid(1), parts: [P(1)], name: "x", values: 1 }, "values is a non-empty list"], [{ owner: gid(1), parts: [P(99)], name: "x", values: [1] }, "is not in the parts"],
    ],
  },
  "part.revertProperty": {
    call: { name: "part.revertProperty", args: { owner: gid(1), parts: [P(2), P(3)], name: "transform" } },
    check: (k) => first(expectEq("P2 拿掉这一格、别的格留着", findPart(k, 1, 2), item(2, 3, { display: { hidden: true } })), expectEq("P3 本来就没有 = 跳过", findPart(k, 1, 3), item(3, 2))),
    alt: { name: "part.revertProperty", args: { owner: gid(1), parts: [P(2)], name: "display" } },
    bad: [
      [{ owner: gid(1), parts: [P(99)], name: "x" }, "is not in the parts"], [{ owner: gid(1), parts: [P(1)], name: "" }, "name \"\" is not a non-empty string"],
      [{ owner: gid(1), parts: [P(1)], name: "x", values: [1] }, "unknown arg"], [{ owner: gid(1), parts: [P(1)] }, "missing arg name"], [{ owner: gid(0x99), parts: [P(1)], name: "x" }, "is not there"],
    ],
  },
  "asset.shallowCopy": {
    call: { name: "asset.shallowCopy", args: { pairs: [[gid(2), gid(0x12)], [gid(3), gid(0x13)]] } },
    check: (k) => first(
      expectEq("2 的那份", { ...doc(k, 0x12), _etag: 0, _timestamp: 0 }, { _type: "plain", _etag: 0, _timestamp: 0, parts: [item(4, 0x13)], link: { ref: gid(0x13) }, mat: { ref: gid(4) }, name: "two" }),
      expectEq("3 的那份", { ...doc(k, 0x13), _etag: 0, _timestamp: 0 }, { _type: "plain", _etag: 0, _timestamp: 0, name: "leaf", back: { ref: gid(0x12) } }),
      expectEq("原来的不动", [doc(k, 2)?.link, doc(k, 3)?.back, partIds(k, 2)], [{ ref: gid(3) }, { ref: gid(2) }, [P(4)]])),
    alt: { name: "asset.shallowCopy", args: { pairs: [[gid(2), gid(0x12)]] } },
    bad: [
      [{ pairs: [] }, "non-empty list"], [{ pairs: [[gid(2)]] }, "pairs[0] is a list of 2"], [{ pairs: [[gid(0x99), gid(0x12)]] }, "is not there"], [{ pairs: [[gid(2), gid(3)]] }, "is already there"],
      [{ pairs: [[gid(2), gid(0x12)], [gid(2), gid(0x13)]] }, "twice"], [{ pairs: [[gid(2), gid(0x12)], [gid(3), gid(0x12)]] }, "twice"], [{ pairs: [[gid(2), "x"]] }, "not a lowercase"],
    ],
  },
  "part.makeUnique": {
    call: { name: "part.makeUnique", args: { owner: gid(1), parts: [P(1), P(3)], guid: gid(0x14) } },
    check: (k) => first(expectEq("新的一份 = 2 照抄（不改里面的引用）", { ...doc(k, 0x14), _etag: 0, _timestamp: 0 }, { ...doc(k, 2), _etag: 0, _timestamp: 0 }),
      expectEq("这两项改摆新的", [findPart(k, 1, 1), findPart(k, 1, 3)], [item(1, 0x14), item(3, 0x14)]), expectEq("别的项不动", findPart(k, 1, 2)?.asset, { ref: gid(3) })),
    alt: { name: "part.makeUnique", args: { owner: gid(1), parts: [P(1)], guid: gid(0x14) } },
    bad: [
      [{ owner: gid(1), parts: [P(1), P(2)], guid: gid(0x14) }, "don't all place the same thing"], [{ owner: gid(1), parts: [P(1)], guid: gid(3) }, "is already there"],
      [{ owner: gid(7), parts: [P(8)], guid: gid(0x14) }, "which is not there"], [{ owner: gid(1), parts: [P(1)], guid: "x" }, "not a lowercase"], [{ owner: gid(1), parts: [P(99)], guid: gid(0x14) }, "is not in the parts"],
    ],
  },
};

describe("第十刀测试第 6 条：部件命令（第十八刀起九条）", () => {
  eq(Object.keys(CASES).length, 9, "九条都在");
  for (const [name, c] of Object.entries(CASES)) {
    it(`${name}：做了什么（读出来对）；撤销、重做；预演几帧再落定`, () => {
      const k = sample(), before = J(k.look(true));
      k.aw.gestures.do(c.call);
      const bad = c.check(k); if (bad) throw new Error(bad);
      const after = J(k.look(true));
      sameAsRebuild(k, `${name} 之后`);
      k.aw.history.undo(); eq(J(k.look(true)), before, "撤销 = 原样"); sameAsRebuild(k, `${name} 撤销之后`);
      k.aw.history.redo(); eq(J(k.look(true)), after, "重做 = 做完的样子"); sameAsRebuild(k, `${name} 重做之后`);
      // 预演：另一条预演两帧、再预演这一条一帧，落定 = 和直接做一样（戳除外）
      const k2 = sample(), g = k2.aw.gestures.begin({ label: "预演" });
      g.preview(c.alt); g.flush(); g.preview(c.alt); g.flush(); g.preview(c.call); g.flush(); g.commit();
      eq(J(k2.look(false)), J(k.look(false)), "预演几帧再落定 = 直接做");
      sameAsRebuild(k2, `${name} 预演落定之后`);
    });
    it(`${name}：参数不对的每一种都抛、说清是哪一样、什么都没写`, () => {
      const k = sample(), before = J(k.look(true)), h0 = k.aw.history.entries().length;
      for (const [args, words] of c.bad) {
        let msg = "";
        try { k.aw.gestures.do({ name, args }); } catch (e) { msg = String((e as Error).message); }
        assert(msg.includes(words), `${name} ${J(args)}：抛的话「${msg}」里该有「${words}」`);
        eq(J(k.look(true)), before, `${name} ${J(args)}：什么都没写`);
      }
      eq(k.aw.history.entries().length, h0, "历史没多一条");
      assert(c.bad.length >= 3, "参数不对的至少三种");
    });
    it(`${name}：过一遍现成的体检（checkCommand）`, async () => {
      await U.checkCommand(make, c.call, OTHER);
      await U.checkCommand(make, c.alt, OTHER);
      await U.checkCommand(make, { name, args: c.bad[0][0] }, OTHER);
    });
  }
  it("part.add 往没有 parts 这个键的东西里放 = 先放一张空的；换主人再指定位置 = 一个手势里 setOwner + reorder，一步撤销；reorder 只换先后", () => {
    const k = sample();
    k.aw.gestures.do({ name: "part.add", args: { owner: gid(4), part: { guid: P(21), asset: gid(3) } } });
    eq(J(doc(k, 4)?.parts), J([item(21, 3)]), "add 到没有 parts 的");
    const g = k.aw.gestures.begin({ label: "放到 4 的 P21 前面" });
    g.run({ name: "part.setOwner", args: { owner: gid(1), part: P(1), to: gid(4) } });
    g.run({ name: "part.reorder", args: { owner: gid(4), part: P(1), before: P(21) } });
    g.commit();
    eq(J(partIds(k, 4)), J([P(1), P(21)]), "换了主人、插在 P21 前面");
    k.aw.history.undo(); eq(J([partIds(k, 4), partIds(k, 1)]), J([[P(21)], [P(1), P(2), P(3)]]), "一步撤销两条");
    k.aw.history.redo(); eq(J(partIds(k, 4)), J([P(1), P(21)]), "重做");
    k.aw.gestures.do({ name: "part.reorder", args: { owner: gid(1), part: P(3), before: P(2) } });
    eq(J(partIds(k, 1)), J([P(3), P(2)]), "同一张里只换先后");
    k.aw.gestures.do({ name: "part.reorder", args: { owner: gid(1), part: P(3) } });
    eq(J(partIds(k, 1)), J([P(2), P(3)]), "没给 before = 放到最后");
    sameAsRebuild(k, "几步之后");
  });
  it("part.revertProperty：本来就没有这一格的 = 不写；全是这种 = 这一步什么都没改；part.setProperty 在盖着别的格的项上只换这一格；null 存进去、不是拿掉", () => {
    const k = sample(), before = J(k.look(true));
    k.aw.gestures.do({ name: "part.revertProperty", args: { owner: gid(1), parts: [P(1), P(3)], name: "tint" } });
    eq(J(k.look(true)), before, "什么都没改");
    k.aw.gestures.do({ name: "part.setProperty", args: { owner: gid(1), parts: [P(2)], name: "transform", values: [{ position: [9, 9, 9] }] } });
    eq(J(findPart(k, 1, 2)), J(item(2, 3, { transform: { position: [9, 9, 9] }, display: { hidden: true } })), "盖着别的格的：只换这一格，别的格和先后都留着");
    k.aw.gestures.do({ name: "part.setProperty", args: { owner: gid(1), parts: [P(1)], name: "tint", values: [null] } });
    eq(J(findPart(k, 1, 1)), J(item(1, 2, { tint: null })), "null 是一个值：存成 null");
  });
});

// ---- 大刀第十六刀测试第 5 条（created 2026-11-23 by Claude Opus 5.5，Catsup小弟，第十六刀第 3 段）----
// 「命令里不过整张清单」怎么看出来（只经公开的面）：① 远处放一项认不出的部件（身份照样认得出、asset 认不出）——旧做法每次把整张验一遍，
// 挪别的那一项也会被它拒；现在只看拿到的那几项，照样成。② 撤销库编身份表的计数（U.jsonIdentityBuilds）在命令前后不变 = 没有按整张重编。
describe("大刀第十六刀测试第 5 条：十万个部件的主人上挪一个，命令不过整张清单", () => {
  it("十万项里换先后、挪去别处、改 asset、删一项：远处那一项认不出也照样成；身份表一次没重编；挪的那一项自己认不出 = 拒", () => {
    const N = 100_000, k = kit();
    const list: Doc[] = [];
    for (let i = 0; i < N; i++) list.push(i === N - 7 ? { guid: P(i), asset: 5 } : item(i, 2));
    k.L(1, { parts: list }); k.L(2, {}); k.L(3, { parts: [item(N + 1, 2)] });
    k.ready();
    const g = k.aw.gestures;
    const run = (c: U.Call) => { const x = g.begin({ label: c.name }); x.run(c); x.commit(); };
    run({ name: "part.setAsset", args: { owner: gid(1), parts: [P(10)], asset: gid(3) } });   // 第一次按身份写：身份表编一次
    run({ name: "part.setAsset", args: { owner: gid(3), parts: [P(N + 1)], asset: gid(2) } }); // 3 那张小清单也先用一次（新清单第一次用到编一次，照旧）
    const b0 = U.jsonIdentityBuilds();
    run({ name: "part.reorder", args: { owner: gid(1), part: P(50_000), before: P(3) } });
    run({ name: "part.setOwner", args: { owner: gid(1), part: P(60_000), to: gid(3) } });
    run({ name: "part.setAsset", args: { owner: gid(1), parts: [P(70_000)], asset: gid(3) } });
    run({ name: "part.delete", args: { owner: gid(1), parts: [P(80_000)] } });
    eq(U.jsonIdentityBuilds() - b0, 0, "四条命令：身份表一次没重编");
    const ids = partIds(k, 1);
    eq(J([ids.length, ids.indexOf(P(50_000)) < ids.indexOf(P(3)), ids.includes(P(60_000)), ids.includes(P(80_000))]), J([N - 2, true, false, false]), "先后、挪走、删掉都对");
    eq(J(partIds(k, 3)), J([P(N + 1), P(60_000)]), "挪到 3 了");
    eq(k.ix.placeCount(gid(1), gid(3)), 0, "部件图：1 有一项认不出 = 整张不摆（照规矩）");
    eq(k.ix.placeCount(gid(3), gid(2)), 2, "部件图：3 摆 2 两次（原来的一项 + 挪过去的 P60000）");
    sameAsRebuild(k, "四条命令之后");
    let why = "";
    try { run({ name: "part.setOwner", args: { owner: gid(1), part: P(N - 7), to: gid(3) } }); } catch (e) { why = String((e as Error).message); }
    assert(/can't be read/.test(why), `挪的那一项自己认不出 = 拒：${why}`);
    eq(partIds(k, 3).length, 2, "拒了什么都没写");
  });
});
