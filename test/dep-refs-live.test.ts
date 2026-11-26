// test/dep-refs-live.test.ts —— 依赖图接在工件上，任何时候（开着、回到记号、取消、落定、撤销、重做）都等于从头数的；repoint（大刀第十五刀第 1 节）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十五刀第 1 段）：从 test/asset-workpiece.test.ts 搬来（工件不再认识引用，
//   那几条原来问工件的 reader.refs，现在问一张接在同一个工件上的 DependencyGraph；第十六刀起它只有这一刻）；第十二刀发现的三条待办在新路上真跑。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十六刀第 4 段）：「原地改引用之后两张图 = 笨办法」从删掉的 test/dep-ref-changes.test.ts 搬来（它只经两张图，不经算差）。
import { describe, it, eq, assert } from "./runner.mjs";
import type { AssetDoc } from "../lib/asset-workpiece/index.ts";
import * as U from "../lib/undo/index.ts";
import { DependencyGraph } from "../lib/dependency/index.ts";
import { repoint } from "../lib/dependency/refs.ts";
import { fresh, gid, mentioned, recount, refsLook, seeded } from "./asset-workpiece-kit.ts";
import { compareDep, compareParts, P, wired } from "./ref-walk-kit.ts";

const throwsLike = (f: () => unknown, re: RegExp, what: string): unknown => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`); return e; };
const direct = (k: ReturnType<typeof fresh>) => k.aw.gestures.begin({ label: "直接写", direct: true });
const W = (k: ReturnType<typeof fresh>) => k.aw.writer;

describe("repoint（搬自工件写的面）", () => {
  it("repoint：within = 全部 / 只那几样；交回改了几样；没变的还是原来那个对象；保留的键不动；坏参数抛、什么都没写", () => {
    const k = seeded(), w = W(k);
    let x = direct(k);
    w.add(x.pass, gid(5), "plain", { other: { ref: gid(3) }, keep: { a: [1, 2] } });
    x.commit();
    const d1 = (w.find(gid(1), []) as AssetDoc | undefined)!, d2 = (w.find(gid(2), []) as AssetDoc | undefined)!, d5 = (w.find(gid(5), []) as AssetDoc | undefined)!;
    const keep5 = d5.keep, list0 = JSON.stringify((d1.list as U.Json[])[0]), etag1 = d1._etag;
    x = direct(k);
    eq(repoint(w, x.pass, new Map([[gid(3), gid(6)]]), [...w.guids()]), 2, "1 和 5 指着 3");
    const n1 = (w.find(gid(1), []) as AssetDoc | undefined)!, n5 = (w.find(gid(5), []) as AssetDoc | undefined)!;
    eq(JSON.stringify(n1.mat), JSON.stringify({ ref: gid(6) })); eq(JSON.stringify((n1.list as U.Json[])[2]), JSON.stringify({ deep: { ref: gid(6) } }));
    eq(JSON.stringify((n1.list as U.Json[])[0]), list0, "list 里没变的那一块值不变（第七刀：只换变了的 property，换的那一份是抄进去的）");
    assert(n5.keep === keep5, "没变的 property 还是原来的对象"); assert((w.find(gid(2), []) as AssetDoc | undefined) === d2, "没指着的东西整份没动");
    eq(n1._etag, etag1, "保留的键不动");
    x.cancel();
    x = direct(k);
    eq(repoint(w, x.pass, new Map([[gid(3), gid(6)]]), [gid(5), gid(2)]), 1, "within：只改 5（2 没指着，不算）");
    assert((w.find(gid(1), []) as AssetDoc | undefined) === d1, "1 不在 within 里，没动");
    eq(repoint(w, x.pass, new Map([[gid(3), gid(3)]]), [...w.guids()]), 0, "改成自己 = 没改"); eq(repoint(w, x.pass, new Map([[gid(8), gid(6)]]), [...w.guids()]), 0, "没人指着");
    const l0 = k.look();
    throwsLike(() => repoint(w, x.pass, {} as never, []), /Map/, "map 不是 Map");
    throwsLike(() => repoint(w, x.pass, new Map([[gid(3), gid(5)]]), [gid(9)]), /no asset/, "within 里有不在的");
    throwsLike(() => repoint(w, x.pass, new Map([[gid(3), gid(5)]]), undefined as never), /within/, "within 不给");
    eq(k.look(), l0, "坏参数什么都没写");
    x.commit();
  });
});

describe("依赖图接工件（第七刀第 11 条；第十六刀起问到才补账，原地改了引用的那样东西照现在的样子重数）", () => {
  it("往一个引用里加一个键、删到只剩 ref、只改 ref 的值、整个换掉、引用在没有身份的清单里（整份换那张清单）；撤销重做", () => {
    const k = seeded(), dep = new DependencyGraph(k.aw), r = k.aw.reader, w = W(k), all = Array.from({ length: 20 }, (_, i) => gid(i));
    const same = (what: string) => { const a = recount(r), b = refsLook(r, dep, all); eq(b.from, a.from, `${what}：from`); eq(b.to, a.to, `${what}：to`); };
    const n = (t: number) => dep.usedBy(gid(t)).reduce((x, c) => x + c.count, 0);
    same("打开"); eq(n(3), 2, "1 指着 3 两次");
    let x = direct(k); w.put(x.pass, gid(1), ["mat"], ["extra"], [1]); same("往引用里加一个键"); eq(n(3), 1, "mat 不再是引用");
    w.delete(x.pass, gid(1), ["mat"], ["extra"]); same("删到只剩 ref"); eq(n(3), 2, "又是引用");
    w.put(x.pass, gid(1), ["mat"], ["ref"], [gid(5)]); same("只改 ref 的值"); eq(n(3), 1); eq(n(5), 1);
    w.put(x.pass, gid(1), [], ["mat"], [{ ref: gid(6) }]); same("整个换掉"); eq(n(5), 0); eq(n(6), 1);
    w.put(x.pass, gid(1), ["mat"], ["ref"], [7]); same("ref 的值不是字符串"); eq(n(6), 0);
    w.put(x.pass, gid(1), [], ["list"], [[{ ref: gid(8) }, { ref: gid(8) }, { deep: { ref: gid(2) } }]]); same("没有身份的清单整份换"); eq(n(8), 2); eq(n(2), 1);
    x.commit(); same("落定");
    k.aw.history.undo(); same("撤销"); eq(n(3), 2);
    k.aw.history.redo(); same("重做"); eq(n(8), 2);
  });
  it("第 5½ 节后半：撤销放回一个 ref 键和另一个键的字典（一下一下放回，叫的那一刻有哪些键是准的）；引用数和从头数的对得上", () => {
    const k = seeded(), dep = new DependencyGraph(k.aw), r = k.aw.reader, w = W(k), all = Array.from({ length: 20 }, (_, i) => gid(i));
    const same = (what: string) => { const a = recount(r), b = refsLook(r, dep, all); eq(b.from, a.from, `${what}：from`); eq(b.to, a.to, `${what}：to`); };
    const n = (t: number) => dep.usedBy(gid(t)).reduce((x, c) => x + c.count, 0);
    let x = direct(k); w.put(x.pass, gid(1), ["mat"], ["extra"], [1]); x.commit(); same("mat = {ref, extra}"); eq(n(3), 1, "不是引用");
    x = direct(k); w.delete(x.pass, gid(1), ["mat"], ["ref", "extra"]); x.commit(); same("删光"); eq(Object.keys(((r.find(gid(1), []) as AssetDoc | undefined)!.mat) as object).join(","), "");
    k.aw.history.undo(); same("撤销：先后放回 extra、ref"); eq(n(3), 1, "放回之后两个键都在 = 不是引用");
    eq(Object.keys(((r.find(gid(1), []) as AssetDoc | undefined)!.mat) as object).join(","), "ref,extra", "先后回来了");
    k.aw.history.redo(); same("重做"); k.aw.history.undo(); same("再撤销");
    x = direct(k); w.delete(x.pass, gid(1), ["mat"], ["extra"]); x.commit(); same("删到只剩 ref"); eq(n(3), 2);
    k.aw.history.undo(); same("撤销：放回 extra"); eq(n(3), 1);
  });  it("一步里先改一样东西里面的引用、再把它整份换掉；回到记号、取消、撤销、重做每一下都和从头数的一样（逐下叫才数得对）", () => {
    const k = seeded(), dep = new DependencyGraph(k.aw), r = k.aw.reader, w = W(k), all = Array.from({ length: 20 }, (_, i) => gid(i));
    const same = (what: string) => { const a = recount(r), b = refsLook(r, dep, all); eq(b.from, a.from, `${what}：from`); eq(b.to, a.to, `${what}：to`); };
    let x = direct(k); x.mark();
    w.put(x.pass, gid(1), ["mat"], ["ref"], [gid(5)]);
    w.put(x.pass, gid(1), [], ["mat", "list"], [{ ref: gid(7) }, [{ ref: gid(8) }]]); same("改里面再整份换");
    x.backTo(1); same("回到记号");
    w.put(x.pass, gid(1), ["mat"], ["ref"], [gid(5)]); w.put(x.pass, gid(1), [], ["mat"], [{ ref: gid(9), extra: 1 }]); same("第二帧");
    x.cancel(); same("取消");
    x = direct(k);
    w.put(x.pass, gid(1), ["mat"], ["ref"], [gid(5)]); w.put(x.pass, gid(1), [], ["mat"], [{ ref: gid(7) }]); w.put(x.pass, gid(1), ["mat"], ["ref"], [gid(8)]);
    x.commit(); same("落定");
    k.aw.history.undo(); same("撤销"); k.aw.history.redo(); same("重做"); k.aw.history.undo(); same("再撤销");
  });
});

describe("第四刀定点 4（搬自 asset-workpiece）：依赖图任何时候都等于从头数的", () => {
  it("加、改、只换一小块、删、copy、repoint、回到记号、取消、撤销、重做之后；指着没有的东西也在", () => {
    const k = seeded(), dep = new DependencyGraph(k.aw), r = k.aw.reader, g = k.aw.gestures, all = Array.from({ length: 20 }, (_, i) => gid(i));
    const same = (what: string) => { const a = recount(r), b = refsLook(r, dep, all); eq(b.from, a.from, `${what}：from`); eq(b.to, a.to, `${what}：to`); };
    same("打开");
    assert(dep.usedBy(gid(3)).length === 1 && dep.uses(gid(1)).find((c) => c.guid === gid(3))?.count === 2, "1 指着 3 两次");
    const x = g.begin({ label: "一串" });
    x.run({ name: "add", args: { guid: gid(9), type: "plain", props: { a: { ref: gid(15) }, b: [{ ref: gid(1) }] } } }); same("加（指着没有的 15）");
    eq(dep.usedBy(gid(15)).length, 1, "指着没有的东西也在");
    x.mark();
    x.run({ name: "setIn", args: { guid: gid(1), at: ["mat"], name: "ref", value: gid(9) } }); same("只换一小块（引用里的那个名字）");
    x.run({ name: "setProp", args: { guid: gid(1), name: "mat", del: true } }); same("改（拿掉）");
    x.run({ name: "copy", args: { from: gid(1), to: gid(10) } }); same("copy");
    x.run({ name: "repoint", args: { map: [[gid(2), gid(11)], [gid(9), gid(12)]] } }); same("repoint");
    x.run({ name: "remove", args: { guid: gid(9) } }); same("删（别人指着它的不动）");
    x.backTo(1); same("回到记号");
    x.cancel(); same("取消");
    g.do({ name: "repoint", args: { map: [[gid(3), gid(4)]] } }); same("落定");
    k.aw.history.undo(); same("撤销"); k.aw.history.redo(); same("重做");
    eq(JSON.stringify(mentioned(r).sort()), JSON.stringify([gid(2), gid(4)].sort()));
  });
});


describe("说明不进依赖图", () => {
  it("说明长得像引用也不算；依赖图 = 从头数 property 的", () => {
    const k = seeded(), dep = new DependencyGraph(k.aw), r = k.aw.reader, w = k.aw.writer;
    const to3 = JSON.stringify(dep.usedBy(gid(3)));
    const x = direct(k); w.setTableNote(x.pass, gid(1), "pt.o", `{"ref":"${gid(3)}"}`); w.setTableNote(x.pass, gid(1), "ed.i", '{"index_of":"pt"}'); x.commit();
    eq(JSON.stringify(dep.usedBy(gid(3))), to3, "说明不进依赖图（长得像引用也不算）");
    eq(JSON.stringify(refsLook(r, dep)), JSON.stringify(recount(r)), "依赖图 = 从头数 property 的");
  });
});

const Z12 = gid(0x203), Q12 = gid(0x204), Y12 = gid(0x209), M12 = gid(0x277);
function twelve(): ReturnType<typeof fresh> & { dep: DependencyGraph } {
  const k = fresh();
  for (const x of [Z12, Q12]) k.aw.load.asset(x, { _type: "plain", _etag: null, _timestamp: null } as never);
  return Object.assign(k, { dep: new DependencyGraph(k.aw) });
}
/** usedBy(Z)、usedBy(Q) 里没有 Y、没有负数；整张表 = 从头数。 */
function noStale(k: ReturnType<typeof twelve>, what: string): void {
  const r = k.aw.reader, v = k.dep;
  for (const [t, name] of [[Z12, "Z"], [Q12, "Q"]] as const) {
    const rows = v.usedBy(t);
    assert(!rows.some((x) => x.guid === Y12), `${what}：refs.to(${name}) 里不该有 Y：${JSON.stringify(rows)}`);
    assert(rows.every((x) => x.count > 0), `${what}：refs.to(${name}) 里不该有负数：${JSON.stringify(rows)}`);
  }
  eq(JSON.stringify(refsLook(r, v, [Y12])), JSON.stringify(recount(r)), `${what}：引用关系表 = 从头数`);
}
function addChangeRemove(k: ReturnType<typeof fresh>, x: ReturnType<typeof direct>): void {
  W(k).add(x.pass, Y12, "plain", { m: { ref: Z12 } });
  W(k).put(x.pass, Y12, [], ["m"], [{ ref: Q12 }]);
  W(k).remove(x.pass, Y12);
}

describe("第十二刀发现的那条路（第十五刀起不再走 onWrite）：同一步里新建、改了引用、再删掉，倒回去之后依赖图里没有不在的东西、没有负数", () => {
  it("直接手势 add(Y→Z) → 改成 Q → remove(Y) → 落定：refs.to(Z)、refs.to(Q) 里没有 Y、没有负数", () => {
    const k = twelve(), x = direct(k);
    addChangeRemove(k, x); noStale(k, "开着");
    x.commit(); noStale(k, "落定");
  });
  it("同上，取消：refs.to(Z)、refs.to(Q) 里没有 Y、没有负数", () => {
    const k = twelve(), x = direct(k);
    addChangeRemove(k, x);
    x.cancel(); noStale(k, "取消");
  });
  it("命令手势里 run add(Y→Z) / setProp 改成 Q / remove(Y) 之后一条命令跑失败（退回去重放）：手势开着时 refs.to(Z)、refs.to(Q) 里没有 Y、没有负数", () => {
    const k = twelve(), gs = k.aw.gestures.begin({ label: "命令" });
    gs.run({ name: "add", args: { guid: Y12, type: "plain", props: { m: { ref: Z12 } } } });
    gs.run({ name: "setProp", args: { guid: Y12, name: "m", value: { ref: Q12 } } });
    gs.run({ name: "remove", args: { guid: Y12 } });
    noStale(k, "三条都跑了");
    throwsLike(() => gs.run({ name: "remove", args: { guid: M12 } }), /no asset/, "删一样不在的东西");
    noStale(k, "跑失败、退回去之后（手势还开着）");
    gs.cancel(); noStale(k, "取消");
  });
});

describe("原地改引用（搬自 dep-ref-changes，第十五刀 4½；第十六刀起两张图问到才补账）", () => {
  it("原地改引用（依赖图的 link、部件图的 asset）：换 ref 那一格、往引用里加键、再拿掉；每一下之后两张图 = 笨办法", () => {
    const G = gid(1), T = gid(2), U = gid(3), I = P(1);
    const w = wired({ load: (aw) => {
      aw.load.asset(G, { _type: "plain", _etag: null, _timestamp: null, link: { ref: T }, parts: [{ guid: I, asset: { ref: T } }] });
      for (const x of [T, U]) aw.load.asset(x, { _type: "plain", _etag: null, _timestamp: null });
    } });
    const A = w.k.aw, W = A.writer, r = A.reader, at = ["parts", { by: "guid", is: I }, "asset"] as const;
    const both = (what: string) => {
      compareDep(w.dep, r, [], `${what} dep`); compareParts(w.parts, r, [], `${what} parts`);
    };
    both("开头");
    const steps: [string, (p: never) => void][] = [
      ["换 link 的 ref", (p) => W.put(p, G, ["link"], ["ref"], [U])],
      ["换 asset 的 ref", (p) => W.put(p, G, at as never, ["ref"], [U])],
      ["link 里加键（不再是引用）", (p) => W.put(p, G, ["link"], ["x"], [1])],
      ["asset 里加键（不再是引用）", (p) => W.put(p, G, at as never, ["x"], [1])],
      ["link 里拿掉（又是了）", (p) => W.delete(p, G, ["link"], ["x"])],
      ["asset 里拿掉（又是了）", (p) => W.delete(p, G, at as never, ["x"])],
      ["asset 的 ref 换成数（不再是引用）", (p) => W.put(p, G, at as never, ["ref"], [5])],
      ["asset 的 ref 换回字符串", (p) => W.put(p, G, at as never, ["ref"], [T])],
    ];
    for (const [what, f] of steps) {
      const x = A.gestures.begin({ label: what, direct: true });
      f(x.pass as never);
      both(`${what}（开着）`);
      x.commit();
      both(`${what}（落定）`);
    }
    A.history.undo(); both("撤销一步"); A.history.undo(); both("撤销两步");
    A.history.redo(); both("重做");
    const x = A.gestures.begin({ label: "一步里连着改", direct: true });
    for (const [, f] of steps) { f(x.pass as never); both("一步里连着改（开着）"); }
    x.cancel(); both("取消");
  });
});
