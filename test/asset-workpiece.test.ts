// test/asset-workpiece.test.ts —— 三维的工件的定点（大刀第四刀第 6 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）。只经 lib/undo/index.ts、lib/asset-workpiece/index.ts 和 kit；写明的例外一处：定点 7 用画（src/paint-blob/painting.ts，施工单第四刀第 6 节许的）。
import { describe, it, eq, assert, todo } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { AssetWorkpiece, RuleRefusedError, type AssetChanges, type AssetReader, type AssetWriter, type Rule } from "../lib/asset-workpiece/index.ts";
import { TYPES, Tagged, commands, fresh, gid, mentioned, recount, refsLook, seeded, tagOf } from "./asset-workpiece-kit.ts";
import { OPTS, W as PW, H as PH, printOf } from "./undo-painting-kit.ts";
import { Painting } from "../src/paint-blob/painting.ts";

const throwsLike = (f: () => unknown, re: RegExp, what: string): unknown => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`); return e; };
const direct = (k: ReturnType<typeof fresh>) => k.aw.gestures.begin({ label: "直接写", direct: true });
const W = (k: ReturnType<typeof fresh>) => k.aw.writer;

describe("第四刀定点 1：每个写的进门查（不满足 = 抛，什么都没动）", () => {
  it("GUID 和种类：经读写的口（第九刀起表名怎么拼不出口，这里只从外面看得见的地方钉）", () => {
    const k = seeded(), r = k.aw.reader;
    eq(r.kinds(gid(1)).join(","), "ed,pt", "列种类"); assert(r.table(gid(1), "pt") !== undefined, "按 GUID 和种类取表");
    for (const [g, kind] of [["x", "pt"], [gid(1), ""], [gid(0xabc).toUpperCase(), "pt"], [gid(1), "a/b"]] as const) eq(r.table(g, kind), undefined, `${g} / ${kind}`);
    eq(r.kinds("nope").length, 0, "坏 GUID 没有种类");
    const x = direct(k);
    throwsLike(() => W(k).addTable(x.pass, gid(1), "a/b", 0, []), /kind/, "种类里有 /");
    throwsLike(() => W(k).addTable(x.pass, "nope", "a", 0, []), /GUID/, "坏 GUID");
    x.cancel();
  });
  it("每一条坏的写：抛、样子没变、这一步什么都没报", () => {
    const k = seeded(), w = W(k), l0 = k.look();
    const x = direct(k), p = x.pass;
    const other = new U.Workpiece().begin();
    const cols = [{ spec: { name: "a", type: "f64" as const }, data: [0] }];
    const bad: [string, () => unknown, RegExp][] = [
      ["add 坏 GUID", () => w.add(p, "ABC", "geo"), /GUID/],
      ["add 大写 GUID", () => w.add(p, gid(0xabc).toUpperCase(), "geo"), /GUID/],
      ["add 已经有", () => w.add(p, gid(1), "geo"), /already/],
      ["add 没登记的类型", () => w.add(p, gid(9), "nope"), /not registered/],
      ["add 保留的键", () => w.add(p, gid(9), "geo", { _etag: "x" }), /reserved/],
      ["add property 不是对象", () => w.add(p, gid(9), "geo", [1] as never), /plain object/],
      ["add 值不是 JSON", () => w.add(p, gid(9), "geo", { a: NaN }), /finite/],
      ["add 别人的通行证", () => w.add(other.pass, gid(9), "geo"), /pass/],
      ["remove 没有", () => w.remove(p, gid(9)), /no asset/],
      ["put 没有", () => w.put(p, gid(9), [], ["a"], [1]), /no asset/],
      ["put 保留的键", () => w.put(p, gid(1), [], ["_type"], ["plain"]), /reserved/],
      ["put 名字不是串", () => w.put(p, gid(1), [], [3 as never], [1]), /string/],
      ["put 路上保留的键", () => w.put(p, gid(1), ["_timestamp"], ["x"], ["t"]), /reserved/],
      ["put 路穿过不是容器的", () => w.put(p, gid(1), ["name"], ["x"], [1]), /dictionary|list|goes through/],
      ["put 路上没有的键", () => w.put(p, gid(1), ["nope"], ["x"], [1]), /does not go through/],
      ["delete 保留的键", () => w.delete(p, gid(1), [], ["_etag"]), /reserved/],
      ["insert 路上保留的键", () => w.insert(p, gid(1), ["_type"], [{ id: 1 }], { by: "id" }), /reserved/],
      ["addTable 没有", () => w.addTable(p, gid(9), "pt", 1, cols), /no asset/],
      ["addTable 种类有 /", () => w.addTable(p, gid(4), "a/b", 1, cols), /kind/],
      ["addTable 种类空", () => w.addTable(p, gid(4), "", 1, cols), /kind/],
      ["addTable 已经有", () => w.addTable(p, gid(1), "pt", 1, cols), /already/],
      ["addTable 列不对", () => w.addTable(p, gid(4), "pt", 2, cols), /./],
      ["removeTable 没这个种类", () => w.removeTable(p, gid(1), "zz"), /no kind/],
      ["removeTable 这样东西没有这种", () => w.removeTable(p, gid(3), "pt"), /no kind/],
      ["setBlob 没有", () => w.setBlob(p, gid(9), new Tagged(1)), /no asset/],
      ["copy 来的没有", () => w.copy(p, gid(9), gid(10)), /no asset/],
      ["copy 去的已经有", () => w.copy(p, gid(1), gid(2)), /already/],
      ["copy 去的坏 GUID", () => w.copy(p, gid(1), "x"), /GUID/],
      ["repoint 不是 Map", () => w.repoint(p, {} as never), /Map/],
      ["repoint within 里没有的", () => w.repoint(p, new Map([[gid(3), gid(5)]]), [gid(9)]), /no asset/],
    ];
    for (const [what, f, re] of bad) {
      throwsLike(f, re, what);
      eq(k.look(), l0, `${what}：样子没变`); eq(x.changed().reports.size, 0, `${what}：这一步什么都没报`);
    }
    other.cancel(); x.cancel();
    throwsLike(() => w.add(p, gid(9), "geo"), /no step is open|pass/, "没有一步开着");
    eq(k.look(), l0);
  });
  it("修改锁的门：内容的写被拒 = 抛、什么都没动；看法的写照常", () => {
    const k = seeded(), w = W(k), l0 = k.look();
    k.aw.gate = () => "locked";
    const x = direct(k);
    for (const [what, f] of [["add", () => w.add(x.pass, gid(9), "geo")], ["remove", () => w.remove(x.pass, gid(1))], ["copy", () => w.copy(x.pass, gid(1), gid(9))], ["setBlob", () => w.setBlob(x.pass, gid(2), undefined)]] as const) {
      throwsLike(f, /refused/, what); eq(k.look(), l0, what);
    }
    w.put(x.pass, gid(1), [], ["look"], [{ z: 2 }]); eq(x.commit(), "committed");   // 清单里的路（原来是 setView）
    k.aw.gate = null;
    throwsLike(() => { k.aw.gate = 3 as never; }, /function or null/, "gate 不是函数");
  });
});

describe("第四刀定点 5：copy、repoint", () => {
  it("copy：类型、property（抄一份，互不影响）、表（行号照原样、死行还是死行、清单里的列也抄）；blob、view 不抄；_etag / _timestamp 是 null", () => {
    const k = seeded(), w = W(k);
    let x = direct(k); w.table(gid(1), "pt")!.removeRows(x.pass, [1]); x.commit();
    x = direct(k);
    w.copy(x.pass, gid(1), gid(9));
    const a = w.doc(gid(1))!, b = w.doc(gid(9))!;
    eq(b._type, "geo"); eq(b._etag, null); eq(b._timestamp, null);
    eq(JSON.stringify(Object.keys(b)), JSON.stringify(["_type", "_etag", "_timestamp", "name", "mat", "list"]), "键的先后");
    assert(b.mat !== a.mat && b.list !== a.list && JSON.stringify(b.mat) === JSON.stringify(a.mat) && JSON.stringify(b.list) === JSON.stringify(a.list), "property 抄了一份（第七刀：一份值是一棵树）");
    w.put(x.pass, gid(9), ["mat"], ["ref"], [gid(7)]); w.put(x.pass, gid(1), [], ["list"], [[1]]);
    eq(JSON.stringify(w.doc(gid(1))!.mat), JSON.stringify({ ref: gid(3) }), "改抄出来的那份，原来的不变（第七刀第 12 条）");
    eq(JSON.stringify(w.doc(gid(9))!.list), JSON.stringify([{ ref: gid(2) }, 5, { deep: { ref: gid(3) } }]), "改原来的，抄出来的不变");
    eq(JSON.stringify(w.kinds(gid(9))), JSON.stringify(["ed", "pt"]));
    const ta = w.table(gid(1), "pt")!, tb = w.table(gid(9), "pt")!;
    eq(tb.end, ta.end); eq(tb.alive(1), false, "死行还是死行"); eq([0, 2, 3].every((r) => tb.alive(r)), true);
    eq(JSON.stringify(tb.columns().map((c) => c.name)), JSON.stringify(["p", "sel", "o"]), "清单里的列也抄（第八刀：全抄；测试第 9 条）");
    eq(JSON.stringify(Array.from(tb.column("sel"))), JSON.stringify(Array.from(ta.column("sel")).map((v, r) => (ta.alive(r) ? v : 0))), "值一样（死行的格是 0）");
    eq(JSON.stringify(Array.from(tb.column("p"))), JSON.stringify([0, 0, 0, 0, 2, 2, 3, 3]), "死行的格是 0、活行照抄");
    eq(JSON.stringify(Array.from(tb.has("o")!)), JSON.stringify([1, 0, 1, 0]));
    eq(JSON.stringify(Array.from(w.table(gid(9), "ed")!.column("i"))), "[10,20]");
    eq(w.blob(gid(9)), undefined, "blob 不抄");
    w.copy(x.pass, gid(2), gid(10)); eq(w.blob(gid(10)), undefined, "pic 的 blob 也不抄"); eq(w.doc(gid(10))!.name, "img");
    eq(x.commit(), "committed");
    k.aw.history.undo(); eq(w.has(gid(9)), false); eq(w.table(gid(9), "pt"), undefined);
  });
  it("repoint：不给 within = 靠依赖图找所有指着的；给 within = 只改那几样；交回改了几样；没变的还是原来那个对象；保留的键不动", () => {
    const k = seeded(), w = W(k);
    let x = direct(k);
    w.add(x.pass, gid(5), "plain", { other: { ref: gid(3) }, keep: { a: [1, 2] } });
    x.commit();
    const d1 = w.doc(gid(1))!, d2 = w.doc(gid(2))!, d5 = w.doc(gid(5))!;
    const keep5 = d5.keep, list0 = JSON.stringify((d1.list as U.Json[])[0]), etag1 = d1._etag;
    x = direct(k);
    eq(w.repoint(x.pass, new Map([[gid(3), gid(6)]])), 2, "1 和 5 指着 3");
    const n1 = w.doc(gid(1))!, n5 = w.doc(gid(5))!;
    eq(JSON.stringify(n1.mat), JSON.stringify({ ref: gid(6) })); eq(JSON.stringify((n1.list as U.Json[])[2]), JSON.stringify({ deep: { ref: gid(6) } }));
    eq(JSON.stringify((n1.list as U.Json[])[0]), list0, "list 里没变的那一块值不变（第七刀：只换变了的 property，换的那一份是抄进去的）");
    assert(n5.keep === keep5, "没变的 property 还是原来的对象"); assert(w.doc(gid(2)) === d2, "没指着的东西整份没动");
    eq(n1._etag, etag1, "保留的键不动");
    x.cancel();
    x = direct(k);
    eq(w.repoint(x.pass, new Map([[gid(3), gid(6)]]), [gid(5), gid(2)]), 1, "within：只改 5（2 没指着，不算）");
    assert(w.doc(gid(1)) === d1, "1 不在 within 里，没动");
    eq(w.repoint(x.pass, new Map([[gid(3), gid(3)]])), 0, "改成自己 = 没改"); eq(w.repoint(x.pass, new Map([[gid(8), gid(6)]])), 0, "没人指着");
    x.commit();
  });
});

describe("第四刀定点 6：remove", () => {
  it("JSON、每张表、blob 一起没；撤销一起回来、重做又没了；别人指着它的引用不动", () => {
    const k = seeded(), w = W(k), l0 = k.look();
    let x = direct(k);
    w.remove(x.pass, gid(1)); w.remove(x.pass, gid(2));
    eq(w.has(gid(1)), false); eq(w.kinds(gid(1)).length, 0); eq(w.table(gid(1), "pt"), undefined); eq(w.blob(gid(2)), undefined);
    x.commit();
    const l1 = k.look();
    k.aw.history.undo(); eq(k.look(), l0, "撤销一起回来"); eq(tagOf(w.blob(gid(2))), 7);
    k.aw.history.redo(); eq(k.look(), l1);
    // 指着没有的东西是允许的
    x = direct(k); w.add(x.pass, gid(5), "plain", { r: { ref: gid(1) } }); x.commit(); eq(JSON.stringify(w.doc(gid(5))!.r), JSON.stringify({ ref: gid(1) }));
  });
});

describe("第四刀定点 9：load", () => {
  it("放进去的不进历史、不换戳、不发布；有一步开着 = 四个都抛；先放东西才能放表和 blob", () => {
    const k = fresh(); let pub = 0; k.aw.onChanges(() => { pub++; });
    const L = k.aw.load;
    L.asset(gid(1), { _type: "geo", _etag: "eX", _timestamp: "tX", a: 1 });
    L.table(gid(1), "pt", 1, [{ spec: { name: "p", type: "f64" }, data: [3] }]);
    eq(k.aw.history.entries().length, 0); eq(pub, 0); eq(k.minted(), 0); eq(k.aw.reader.doc(gid(1))!._etag, "eX");
    throwsLike(() => L.table(gid(2), "pt", 1, []), /load the asset first/, "表在东西之前"); throwsLike(() => L.blob(gid(2), new Tagged(1)), /load the asset first/, "blob 在东西之前");
    throwsLike(() => L.asset(gid(1), { _type: "geo", _etag: null, _timestamp: null }), /already/, "已经有");
    throwsLike(() => L.asset(gid(2), { _etag: null, _type: "geo", _timestamp: null } as never), /starts with/, "头三个键的先后");
    throwsLike(() => L.asset(gid(2), { _type: "geo", _etag: 3, _timestamp: null } as never), /string or null/, "_etag 是数");
    const x = direct(k);
    throwsLike(() => L.asset(gid(2), { _type: "geo", _etag: null, _timestamp: null }), /step is open/, "asset");
    throwsLike(() => L.table(gid(1), "ed", 1, []), /step is open/, "geometry");
    throwsLike(() => L.blob(gid(1), new Tagged(1)), /step is open/, "blob");
    x.cancel();
  });
  it("没登记的类型照样放得进来，带表、带 blob 都不拦；登记了的也一样（第八刀：类型只是名字）；add 只收登记了的", () => {
    const k = fresh(), L = k.aw.load;
    L.asset(gid(1), { _type: "alien", _etag: null, _timestamp: null, x: [1] });
    L.table(gid(1), "pt", 1, [{ spec: { name: "p", type: "f64" }, data: [1] }]); L.blob(gid(1), new Tagged(3));
    eq(tagOf(k.aw.reader.blob(gid(1))), 3); eq(k.aw.reader.kinds(gid(1)).join(), "pt");
    L.asset(gid(2), { _type: "plain", _etag: null, _timestamp: null });
    L.table(gid(2), "pt", 1, [{ spec: { name: "p", type: "f64" }, data: [2] }]); L.blob(gid(2), new Tagged(4)); L.tableNotes(gid(2), { a: "1" });
    eq(k.aw.reader.kinds(gid(2)).join(), "pt", "plain 带表"); eq(tagOf(k.aw.reader.blob(gid(2))), 4, "plain 带 blob"); eq(k.aw.reader.tableNotes(gid(2))?.a, "1", "plain 带说明");
    const x = direct(k); throwsLike(() => k.aw.writer.add(x.pass, gid(3), "alien"), /not registered/, "add 没登记的"); x.cancel();
  });
  it("第八刀第 6 节第 10 条：任何登记过的类型都能加表、放 blob、写说明（写的口），撤销回去", () => {
    for (const type of TYPES) {
      const k = fresh(), w = k.aw.writer, r = k.aw.reader;
      const x = direct(k); w.add(x.pass, gid(1), type); eq(x.commit(), "committed");
      const before = k.look();
      const y = direct(k);
      w.addTable(y.pass, gid(1), "pt", 2, [{ spec: { name: "p", type: "f64" }, data: [1, 2] }]);
      w.setBlob(y.pass, gid(1), new Tagged(5));
      w.setTableNote(y.pass, gid(1), "pt.p", "说明");
      eq(y.commit(), "committed", type);
      eq(r.kinds(gid(1)).join(), "pt", `${type} 带表`); eq(tagOf(r.blob(gid(1))), 5, `${type} 带 blob`); eq(r.tableNotes(gid(1))?.["pt.p"], "说明", `${type} 带说明`);
      k.aw.history.undo(); eq(k.look(), before, `${type} 撤销回去`);
    }
  });
});

describe("第四刀：构造", () => {
  it("坏的 opts = 抛", () => {
    const ok = { sources: { mintEtag: () => "e", now: () => "t" }, types: TYPES, commands: commands() };
    for (const [what, o] of [["没有 sources", { ...ok, sources: undefined }], ["types 不是清单", { ...ok, types: { a: {} } }], ["类型名是空串", { ...ok, types: [""] }], ["类型名不是串", { ...ok, types: [3] }], ["类型重复", { ...ok, types: ["a", "a"] }]] as const)
      throwsLike(() => new AssetWorkpiece(o as never), /AssetWorkpiece/, what);
    const aw = new AssetWorkpiece(ok);
    assert(aw.gestures.table.get("add") !== undefined, "命令表接上了");
    const w: AssetWriter = aw.writer; assert(Object.isFrozen(w) && Object.isFrozen(aw.reader), "两个面冻住");
  });
});

const stampOf = (r: AssetReader, n: number) => { const d = r.doc(gid(n)); return d ? `${d._etag}/${d._timestamp}` : "∅"; };
const stamps = (r: AssetReader, ns: number[]) => ns.map((n) => stampOf(r, n)).join(" ");

describe("第四刀定点 2：戳", () => {
  it("内容变了的换、同一步共用一对；没动的不换；撤销回来、重做回来", () => {
    const k = seeded(), r = k.aw.reader, g = k.aw.gestures;
    eq(stamps(r, [1, 2, 3, 4]), "e0/t0 e0/t0 null/null e0/t0");
    const x = g.begin({ label: "两样" });
    x.run({ name: "setProp", args: { guid: gid(1), name: "name", value: "B" } });
    x.run({ name: "setBlob", args: { guid: gid(2), tag: 8 } });
    eq(stamps(r, [1, 2]), "e0/t0 e0/t0", "落定之前不换");
    eq(x.commit(), "committed"); eq(k.minted(), 1, "一步铸一对");
    eq(stamps(r, [1, 2, 3, 4]), "e1/t1 e1/t1 null/null e0/t0", "变了的两样共用一对，别的不动");
    k.aw.history.undo(); eq(stamps(r, [1, 2]), "e0/t0 e0/t0", "撤销 = 原来的戳回来");
    k.aw.history.redo(); eq(stamps(r, [1, 2]), "e1/t1 e1/t1", "重做 = 那一对回来"); eq(k.minted(), 1, "撤销重做不铸");
  });
  it("几何：内容的列、加行、整张表来去 = 换；只动看法的列 = 不换；只动看法 / 看法的令牌 = 不铸", () => {
    const k = seeded(), r = k.aw.reader, g = k.aw.gestures;
    g.do({ name: "touch", args: { guid: gid(1), kind: "pt", column: "sel", rows: [0, 1] } }); eq(k.minted(), 0, "看法的列"); eq(stampOf(r, 1), "e0/t0");
    g.do({ name: "setLook", args: { guid: gid(1), value: { z: 9 } } }); eq(k.minted(), 0, "清单里的路"); eq(stampOf(r, 1), "e0/t0");
    g.do({ name: "touch", args: { guid: gid(1), kind: "pt", column: "p", rows: [2] } }); eq(stampOf(r, 1), "e1/t1", "内容的列");
    g.do({ name: "addRows", args: { guid: gid(1), kind: "ed", n: 2, column: "i", value: 3 } }); eq(stampOf(r, 1), "e2/t2", "加行");
    g.do({ name: "addGeo", args: { guid: gid(4), kind: "fc", rows: 1, cols: [{ name: "a", type: "f64" }] } }); eq(stampOf(r, 4), "e3/t3", "表来");
    g.do({ name: "removeGeo", args: { guid: gid(4), kind: "fc" } }); eq(stampOf(r, 4), "e4/t4", "表去");
    g.do({ name: "churnRows", args: { guid: gid(1), kind: "ed", add: 1 } }); eq(k.minted(), 4, "加了又删掉的那一行 = 没变，这一步什么都没落"); eq(stampOf(r, 1), "e2/t2");
  });
  it("新加的、抄出来的落定之前是 null；删掉的不出错、不换；只删 = 不铸", () => {
    const k = seeded(), r = k.aw.reader, w = r as AssetWriter, g = k.aw.gestures;
    const x = g.begin({ label: "加抄删", direct: true });
    k.aw.writer.add(x.pass, gid(9), "plain", { a: 1 }); k.aw.writer.copy(x.pass, gid(1), gid(10)); k.aw.writer.remove(x.pass, gid(4));
    eq(stamps(r, [9, 10]), "null/null null/null", "落定之前");
    eq(x.commit(), "committed"); eq(stamps(r, [9, 10, 4]), "e1/t1 e1/t1 ∅");
    void w;
    g.do({ name: "remove", args: { guid: gid(9) } }); eq(k.minted(), 1, "只删 = 没有活着的东西要换，不铸");
  });
  it("同一步删了又加回同一个 GUID：变动按净的算——带着戳的那份加回来戳是 null、JSON 变了 = 新的一对；本来就没戳、一字不差 = 什么都没变、不铸", () => {
    const k = seeded(), r = k.aw.reader, g = k.aw.gestures;
    let x = g.begin({ label: "删了又加回", direct: true });
    k.aw.writer.remove(x.pass, gid(2)); k.aw.writer.add(x.pass, gid(2), "pic", { name: "img" });
    eq(x.commit(), "committed"); eq(stampOf(r, 2), "e1/t1", "加回来的是新的一样东西"); eq(r.blob(gid(2)), undefined, "blob 跟着删了");
    x = g.begin({ label: "一字不差", direct: true });
    k.aw.writer.remove(x.pass, gid(3)); k.aw.writer.add(x.pass, gid(3), "plain", { name: "mat", tint: 3 });
    eq(x.commit(), "nothing"); eq(stampOf(r, 3), "null/null"); eq(k.minted(), 1, "没铸");
  });
  it("重新打开上一条：没改 = 原来那一对；改了再落定 = 新的一对", () => {
    const k = seeded(), r = k.aw.reader, g = k.aw.gestures;
    g.do({ name: "setProp", args: { guid: gid(3), name: "tint", value: 4 } }); eq(stampOf(r, 3), "e1/t1");
    let x = g.reopen()!; eq(x.commit(), "restored"); eq(stampOf(r, 3), "e1/t1", "没改"); eq(k.minted(), 1);
    x = g.reopen()!; x.backTo(0); x.run({ name: "setProp", args: { guid: gid(3), name: "tint", value: 5 } });
    eq(x.commit(), "committed"); eq(stampOf(r, 3), "e2/t2", "改了"); eq(k.aw.history.entries().length, 1);
    k.aw.history.undo(); eq(stampOf(r, 3), "null/null", "撤销回到最开始");
  });
  it("规矩拒了 = 不铸；sources 交回的不是串 = 落定抛、手势还开着", () => {
    const neg: Rule = { name: "tint≥0", check: (v) => { const d = v.doc(gid(3)); return d && typeof d.tint === "number" && d.tint < 0 ? [{ rule: "tint≥0", guid: gid(3), detail: "negative" }] : []; } };
    const k = seeded({ rules: [neg] }), g = k.aw.gestures;
    const x = g.begin({ label: "负" }); x.run({ name: "setProp", args: { guid: gid(3), name: "tint", value: -1 } });
    throwsLike(() => x.commit(), /refused by rules/, "拒"); eq(k.minted(), 0, "不铸"); assert(g.open === x, "手势还开着");
    x.cancel();
    const bad = new AssetWorkpiece({ sources: { mintEtag: () => 3 as never, now: () => "t" }, types: TYPES, commands: commands() });
    bad.load.asset(gid(1), { _type: "plain", _etag: null, _timestamp: null });
    const y = bad.gestures.begin({ label: "坏" }); y.run({ name: "setProp", args: { guid: gid(1), name: "a", value: 1 } });
    throwsLike(() => y.commit(), /non-empty strings/, "坏的 sources"); assert(bad.gestures.open === y, "还开着"); y.cancel();
  });
});

describe("第四刀定点 3：规矩", () => {
  const neg: Rule = {
    name: "tint≥0",
    check: (v, ch) => {
      const keys = ch === null ? [...v.guids()] : [...ch.assets.keys()];
      return keys.flatMap((g) => { const d = v.doc(g); return d && typeof d.tint === "number" && d.tint < 0 ? [{ rule: "tint≥0", guid: g, detail: `tint ${d.tint}` }] : []; });
    },
  };
  it("拒了 = RuleRefusedError 带全部问题、手势还开着；改了再落定成；只有看法变了也问；problems() 从头查", () => {
    let asked = 0;
    const counter: Rule = { name: "count", check: () => { asked++; return []; } };
    const k = seeded({ rules: [neg, counter] }), g = k.aw.gestures;
    const x = g.begin({ label: "负" });
    x.run({ name: "setProp", args: { guid: gid(3), name: "tint", value: -1 } });
    x.run({ name: "add", args: { guid: gid(9), type: "plain", props: { tint: -2 } } });
    const e = throwsLike(() => x.commit(), /refused/, "拒") as RuleRefusedError;
    assert(e instanceof RuleRefusedError, "是 RuleRefusedError");
    eq(JSON.stringify(e.problems), JSON.stringify([{ rule: "tint≥0", guid: gid(3), detail: "tint -1" }, { rule: "tint≥0", guid: gid(9), detail: "tint -2" }]));
    assert(g.open === x, "手势还开着"); eq(k.aw.history.entries().length, 0);
    x.backTo(0); x.run({ name: "setProp", args: { guid: gid(3), name: "tint", value: 1 } });
    eq(x.commit(), "committed");
    const n = asked; g.do({ name: "setLook", args: { guid: gid(1), value: 2 } }); eq(asked, n + 1, "只有清单里的变了也问");
    eq(k.aw.problems().length, 0);
    const k2 = fresh({ rules: [neg] }); k2.aw.load.asset(gid(1), { _type: "plain", _etag: null, _timestamp: null, tint: -5 });
    eq(JSON.stringify(k2.aw.problems().map((p) => p.guid)), JSON.stringify([gid(1)]), "打开之后从头查");
  });
  it("坏的规矩 = 构造时抛；check 交回的不是表 = 落定抛", () => {
    const ok = { sources: { mintEtag: () => "e", now: () => "t" }, types: TYPES, commands: commands() };
    throwsLike(() => new AssetWorkpiece({ ...ok, rules: [{ name: "", check: () => [] }] }), /rule/, "没名字");
    throwsLike(() => new AssetWorkpiece({ ...ok, rules: [neg, neg] }), /two rules/, "重名");
    const k = seeded({ rules: [{ name: "bad", check: () => 3 as never }] });
    throwsLike(() => k.aw.gestures.do({ name: "setLook", args: { guid: gid(1), value: 1 } }), /returns a list/, "交回的不是表");
  });
});

describe("第七刀第 11 条：引用关系表接当场的订阅", () => {
  it("往一个引用里加一个键、删到只剩 ref、只改 ref 的值、整个换掉、引用在没有身份的清单里（整份换那张清单）；撤销重做", () => {
    const k = seeded(), r = k.aw.reader, w = W(k), all = Array.from({ length: 20 }, (_, i) => gid(i));
    const same = (what: string) => { const a = recount(r), b = refsLook(r, all); eq(b.from, a.from, `${what}：from`); eq(b.to, a.to, `${what}：to`); };
    const n = (t: number) => r.refs.to(gid(t)).reduce((x, c) => x + c.count, 0);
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
    const k = seeded(), r = k.aw.reader, w = W(k), all = Array.from({ length: 20 }, (_, i) => gid(i));
    const same = (what: string) => { const a = recount(r), b = refsLook(r, all); eq(b.from, a.from, `${what}：from`); eq(b.to, a.to, `${what}：to`); };
    const n = (t: number) => r.refs.to(gid(t)).reduce((x, c) => x + c.count, 0);
    let x = direct(k); w.put(x.pass, gid(1), ["mat"], ["extra"], [1]); x.commit(); same("mat = {ref, extra}"); eq(n(3), 1, "不是引用");
    x = direct(k); w.delete(x.pass, gid(1), ["mat"], ["ref", "extra"]); x.commit(); same("删光"); eq(Object.keys((r.doc(gid(1))!.mat) as object).join(","), "");
    k.aw.history.undo(); same("撤销：先后放回 extra、ref"); eq(n(3), 1, "放回之后两个键都在 = 不是引用");
    eq(Object.keys((r.doc(gid(1))!.mat) as object).join(","), "ref,extra", "先后回来了");
    k.aw.history.redo(); same("重做"); k.aw.history.undo(); same("再撤销");
    x = direct(k); w.delete(x.pass, gid(1), ["mat"], ["extra"]); x.commit(); same("删到只剩 ref"); eq(n(3), 2);
    k.aw.history.undo(); same("撤销：放回 extra"); eq(n(3), 1);
  });  it("一步里先改一样东西里面的引用、再把它整份换掉；回到记号、取消、撤销、重做每一下都和从头数的一样（逐下叫才数得对）", () => {
    const k = seeded(), r = k.aw.reader, w = W(k), all = Array.from({ length: 20 }, (_, i) => gid(i));
    const same = (what: string) => { const a = recount(r), b = refsLook(r, all); eq(b.from, a.from, `${what}：from`); eq(b.to, a.to, `${what}：to`); };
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

describe("第四刀定点 4：依赖图任何时候都等于从头数的", () => {
  it("加、改、只换一小块、删、copy、repoint、回到记号、取消、撤销、重做之后；指着没有的东西也在", () => {
    const k = seeded(), r = k.aw.reader, g = k.aw.gestures, all = Array.from({ length: 20 }, (_, i) => gid(i));
    const same = (what: string) => { const a = recount(r), b = refsLook(r, all); eq(b.from, a.from, `${what}：from`); eq(b.to, a.to, `${what}：to`); };
    same("打开");
    assert(r.refs.to(gid(3)).length === 1 && r.refs.from(gid(1)).find((c) => c.guid === gid(3))?.count === 2, "1 指着 3 两次");
    const x = g.begin({ label: "一串" });
    x.run({ name: "add", args: { guid: gid(9), type: "plain", props: { a: { ref: gid(15) }, b: [{ ref: gid(1) }] } } }); same("加（指着没有的 15）");
    eq(r.refs.to(gid(15)).length, 1, "指着没有的东西也在");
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

describe("第四刀定点 7：直接写的手势", () => {
  it("经 writer 和 gesture.pass 写 property、touch 数组、在 blob 的画上画；笔没抬时每一帧订阅的人都被叫到；落定一条、戳换了", () => {
    const k = seeded(), r = k.aw.reader, w = k.aw.writer, g = k.aw.gestures;
    const p = Painting.blank(PW, PH, OPTS), pk = p.kernel!, leaf = () => pk.layerTree!.view().activeId!;
    k.aw.load.asset(gid(5), { _type: "pic", _etag: "e0", _timestamp: "t0" }); k.aw.load.blob(gid(5), p);
    const before = JSON.stringify(printOf(p)), l0 = k.look();
    const frames: AssetChanges[] = []; k.aw.onChanges((c) => { frames.push(c); });
    const x = g.begin({ label: "笔", direct: true });
    w.put(x.pass, gid(3), [], ["tint"], [7]);
    const v = w.table(gid(1), "pt")!.touch(x.pass, "p", [0]); v.data[0] = 42;
    const t = p.begin(x.pass, "pixels");
    for (let i = 0; i < 3; i++) {
      pk.layerTiles.putRegion(leaf(), i, i, 1, 1, Uint8ClampedArray.of(9, 9, 9, 255));
      x.flush(); eq(frames.length, i + 1, `第 ${i + 1} 帧`);
      const b = frames[i].assets.get(gid(5))?.blob;
      assert(b?.replaced === false && b.areas.includes("picture"), `第 ${i + 1} 帧报告里有这张画（还是同一个、画面那一块）`);
    }
    eq(stamps(r, [1, 3, 5]), "e0/t0 null/null e0/t0", "笔没抬不换戳");
    eq(x.commit(), "committed"); eq(t.open, false);
    eq(k.aw.history.entries().length, 1); eq(stamps(r, [1, 3, 5]), "e1/t1 e1/t1 e1/t1", "三样都换了同一对");
    k.aw.history.undo(); eq(JSON.stringify(printOf(p)), before, "画撤回去"); eq(k.look(), l0, "样子撤回去");
  });
  it("只在画上动看法（令牌 view）= 不换戳", () => {
    const k = fresh(), p = Painting.blank(PW, PH, OPTS);
    k.aw.load.asset(gid(5), { _type: "pic", _etag: "e0", _timestamp: "t0" }); k.aw.load.blob(gid(5), p);
    const x = k.aw.gestures.begin({ label: "选", direct: true });
    const t = p.begin(x.pass, "sel", { view: true }); void t;
    x.flush(); x.commit();
    eq(stampOf(k.aw.reader, 5), "e0/t0"); eq(k.minted(), 0);
  });
});

describe("第四刀定点 8：摸不到核心", () => {
  it("AssetWorkpiece、reader、writer、gestures（和开着的手势、refs、load）上自己的和原型上的每个属性值（下划线开头的不算），没有一个是核心的 Workpiece、Step；gestures 上没有 workpiece", () => {
    const k = seeded(), aw = k.aw;
    const x = aw.gestures.begin({ label: "开着" });
    const bad: string[] = [];
    const scan = (name: string, o: object) => {
      for (let p: object | null = o; p && p !== Object.prototype && p !== Function.prototype; p = Object.getPrototypeOf(p)) {
        for (const key of Reflect.ownKeys(p)) {
          if (typeof key === "string" && key.startsWith("_")) continue;   // 下划线开头的内部字段：施工单写明这一条不管（第六刀守卫里一起看）
          let v: unknown; try { v = (o as Record<PropertyKey, unknown>)[key as string]; } catch { continue; }
          if (v instanceof U.Workpiece || v instanceof U.Step) bad.push(`${name}.${String(key)}`);
        }
      }
    };
    for (const [n, o] of [["aw", aw], ["reader", aw.reader], ["writer", aw.writer], ["gestures", aw.gestures], ["open", x], ["refs", aw.reader.refs], ["load", aw.load], ["history", aw.history]] as const) scan(n, o);
    eq(bad.join(", "), "");
    eq("workpiece" in aw.gestures, false); eq("workpiece" in aw, false);
    x.cancel();
  });
});

describe("第四刀：每条例子命令过体检（look 算上戳）", () => {
  const make = () => { const k = seeded(); return { gestures: k.aw.gestures, look: () => k.look(true) }; };
  const OTHER: U.Call = { name: "setLook", args: { guid: gid(1), value: "other" } };
  const CASES: U.Call[] = [
    { name: "add", args: { guid: gid(9), type: "geo", props: { a: { ref: gid(1) } } } },
    { name: "remove", args: { guid: gid(1) } },
    { name: "setProp", args: { guid: gid(3), name: "tint", value: 5 } },
    { name: "setIn", args: { guid: gid(1), at: ["mat"], name: "ref", value: gid(4) } },
    { name: "addGeo", args: { guid: gid(4), kind: "pt", rows: 3, cols: [{ name: "p", type: "f64", width: 3 }, { name: "s", type: "u8" }] } },
    { name: "removeGeo", args: { guid: gid(1), kind: "ed" } },
    { name: "addRows", args: { guid: gid(1), kind: "pt", n: 3, column: "p", value: 2 } },
    { name: "touch", args: { guid: gid(1), kind: "pt", column: "p", rows: [0, 3] } },
    { name: "churnRows", args: { guid: gid(1), kind: "pt", add: 2, remove: [1] } },
    { name: "setBlob", args: { guid: gid(2), tag: 9 } },
    { name: "setLook", args: { guid: gid(1), value: { z: 3 } } },
    { name: "copy", args: { from: gid(1), to: gid(9) } },
    { name: "repoint", args: { map: [[gid(3), gid(4)]] } },
    { name: "halfThrow", args: { guid: gid(3), name: "tint", value: 1 } },
    { name: "remove", args: { guid: gid(9) } },   // 没有 = 抛 → 走第 6 条
  ];
  for (const c of CASES) it(`${c.name}${c.name === "remove" && (c.args as { guid: string }).guid === gid(9) ? "（没有这样东西）" : ""} 过体检`, async () => { await U.checkCommand(make, c, OTHER); });
});

// ---- 大刀第五刀第 2 节：几何的说明、busy（定点 9、13 里不靠文件库的那部分）----
describe("第五刀：几何的说明（第五个组件）和 busy", () => {
  const notesOf = (r: AssetReader, n: number) => JSON.stringify(r.tableNotes(gid(n)) ?? null);
  it("setTableNote：加、改、拿掉；拿掉最后一条 = 没有这个键；键的先后照写进去的；变了 = 换戳", () => {
    const k = seeded(), r = k.aw.reader, w = k.aw.writer;
    eq(notesOf(r, 1), "null", "开头没有");
    let x = direct(k); w.setTableNote(x.pass, gid(1), "pt.p", '{"unit":"m"}'); w.setTableNote(x.pass, gid(1), "a", "1"); eq(x.commit(), "committed");
    eq(notesOf(r, 1), '{"pt.p":"{\\"unit\\":\\"m\\"}","a":"1"}'); eq(stampOf(r, 1), "e1/t1", "说明变了算内容变了");
    x = direct(k); w.setTableNote(x.pass, gid(1), "pt.p", "x"); x.commit(); eq(notesOf(r, 1), '{"pt.p":"x","a":"1"}', "改 = 原地");
    x = direct(k); w.setTableNote(x.pass, gid(1), "pt.p", undefined); w.setTableNote(x.pass, gid(1), "zz", undefined); x.commit(); eq(notesOf(r, 1), '{"a":"1"}');
    x = direct(k); w.setTableNote(x.pass, gid(1), "a", undefined); x.commit(); eq(notesOf(r, 1), "null", "拿掉最后一条");
    x = direct(k); w.setTableNote(x.pass, gid(4), "note", "空的也能写"); eq(x.commit(), "committed"); eq(r.kinds(gid(4)).length, 0, "一张表都没有也能写说明");
    k.aw.history.undo(); eq(notesOf(r, 4), "null", "撤销跟着回来");
  });
  it("setTableNote 进门查：东西不在 / key 不是非空串 / value 不是串 = 抛，什么都没动（类型不再查）", () => {
    const k = seeded(), w = k.aw.writer, before = k.look();
    const x = direct(k), p = x.pass;
    throwsLike(() => w.setTableNote(p, gid(9), "a", "1"), /no asset/, "不在");
    throwsLike(() => w.setTableNote(p, gid(1), "", "1"), /non-empty string/, "空键");
    throwsLike(() => w.setTableNote(p, gid(1), 3 as unknown as string, "1"), /non-empty string/, "键不是串");
    throwsLike(() => w.setTableNote(p, gid(1), "a", 3 as unknown as string), /string or undefined/, "值不是串");
    eq(x.commit(), "nothing"); eq(k.look(), before);
  });
  it("load.tableNotes：先 asset；非空、值全是串的普通对象；什么类型都放行；有一步开着拒", () => {
    const k = fresh(), L = k.aw.load;
    throwsLike(() => L.tableNotes(gid(1), { a: "1" }), /load the asset first/, "东西之前");
    L.asset(gid(1), { _type: "geo", _etag: null, _timestamp: null });
    L.asset(gid(2), { _type: "plain", _etag: null, _timestamp: null });
    L.asset(gid(3), { _type: "nobody-knows", _etag: null, _timestamp: null });
    throwsLike(() => L.tableNotes(gid(1), {}), /non-empty plain object/, "空对象");
    throwsLike(() => L.tableNotes(gid(1), { a: 1 } as unknown as Record<string, string>), /not a string/, "值不是串");
    throwsLike(() => L.tableNotes(gid(1), [] as unknown as Record<string, string>), /plain object/, "数组");
    L.tableNotes(gid(2), { a: "1" }); eq(notesOf(k.aw.reader, 2), '{"a":"1"}', "plain 也放");
    L.tableNotes(gid(1), { "pt.p": '{"index_of":"pt"}', "__x": "y" }); L.tableNotes(gid(3), { a: "b" });
    eq(notesOf(k.aw.reader, 1), '{"pt.p":"{\\"index_of\\":\\"pt\\"}","__x":"y"}'); eq(notesOf(k.aw.reader, 3), '{"a":"b"}');
    const x = direct(k); throwsLike(() => L.tableNotes(gid(1), { a: "1" }), /step is open/, "一步开着"); x.cancel();
  });
  it("remove 连说明一起拿掉；copy 整份照抄；删列之后那条备注还在；说明不进依赖图（长得像引用也不算）", () => {
    const k = seeded(), r = k.aw.reader, w = k.aw.writer;
    const to3 = JSON.stringify(r.refs.to(gid(3)));
    let x = direct(k); w.setTableNote(x.pass, gid(1), "pt.o", `{"ref":"${gid(3)}"}`); w.setTableNote(x.pass, gid(1), "ed.i", '{"index_of":"pt"}'); x.commit();
    eq(JSON.stringify(r.refs.to(gid(3))), to3, "说明不进依赖图（长得像引用也不算）");
    eq(JSON.stringify(refsLook(r)), JSON.stringify(recount(r)), "依赖图 = 从头数 property 的");
    x = direct(k); w.copy(x.pass, gid(1), gid(5)); x.commit();
    eq(notesOf(r, 5), notesOf(r, 1), "copy 照抄");
    x = direct(k); w.removeTable(x.pass, gid(1), "ed"); x.commit();
    eq(notesOf(r, 1), notesOf(r, 5), "删了列（这里删整张表），那条备注还在");
    x = direct(k); w.remove(x.pass, gid(1)); x.commit(); eq(notesOf(r, 1), "null", "remove 一起拿掉");
    k.aw.history.undo(); assert(notesOf(r, 1).includes("index_of"), "撤销回来");
  });
  it("「变了什么」按东西排（第九刀）：改说明 = 那样东西的 notes 是 true；改说明 = 问门", () => {
    const k = seeded(), w = k.aw.writer;
    const seen: string[] = []; k.aw.onChanges((c) => { for (const [g, a] of c.assets) if (a.notes) seen.push(g); });
    const asked: string[] = []; k.aw.gate = (what) => { asked.push(what); return null; };
    const x = direct(k); w.setTableNote(x.pass, gid(1), "a", "1"); x.commit();
    eq(seen.join(","), gid(1), "只有改了说明的那一样");
    assert(asked.length > 0, "问了门");
    k.aw.gate = () => "锁着"; const y = direct(k); throwsLike(() => w.setTableNote(y.pass, gid(1), "b", "2"), /锁着/, "锁着拒"); y.cancel();
  });
  it("busy：有一步开着 = true；落定、取消之后 = false", () => {
    const k = seeded();
    eq(k.aw.busy, false); const x = direct(k); eq(k.aw.busy, true); x.cancel(); eq(k.aw.busy, false);
    const y = direct(k); W(k).put(y.pass, gid(3), [], ["tint"], [4]); y.commit(); eq(k.aw.busy, false);
  });
  it("blob 的格式名原样带着（经三维的工件放进去、读出来）", () => {
    const k = fresh(); k.aw.load.asset(gid(2), { _type: "pic", _etag: null, _timestamp: null });
    k.aw.load.blob(gid(2), new Tagged(1, "png")); eq(k.aw.reader.blob(gid(2))!.format, "png");
    const x = direct(k); throwsLike(() => W(k).setBlob(x.pass, gid(2), new Tagged(2, "")), /format/, "空格式名拒"); eq(x.commit(), "nothing");
  });
});

describe("第七刀第 1 节：asset 那一层的三种动作（第 10、13 条）", () => {
  it("第 10 条：放 / 插 / 删经 writer 走通；头三个保留的键三种写法都拒；find 空的路 = 整份", () => {
    const k = seeded(), w = W(k), r = k.aw.reader;
    const x = direct(k);
    w.put(x.pass, gid(3), [], ["parts"], [[{ id: 1, at: [0, 0, 0] }]]);
    w.insert(x.pass, gid(3), ["parts"], [{ id: 2, at: [1, 1, 1] }], { by: "id" });
    w.put(x.pass, gid(3), ["parts", { by: "id", is: 2 }], ["at"], [[5, 5, 5]]);
    w.delete(x.pass, gid(3), ["parts"], [1], { by: "id" });
    w.delete(x.pass, gid(3), [], ["tint"]);
    eq(JSON.stringify(r.find(gid(3), ["parts"])), JSON.stringify([{ id: 2, at: [5, 5, 5] }]), "三种动作都落到了");
    eq(JSON.stringify(r.find(gid(3), ["parts", { by: "id", is: 2 }, "at"])), "[5,5,5]", "find 走身份");
    eq(JSON.stringify(r.find(gid(3), [])), JSON.stringify(r.doc(gid(3))), "空的路 = 整份");
    eq(r.find(gid(3), [])!.hasOwnProperty("tint"), false, "删掉的不在");
    eq(r.find(gid(9), []), undefined, "没有的东西 = undefined");
    eq(r.find(gid(3), ["nope"]), undefined, "没有的键 = undefined");
    throwsLike(() => r.find(gid(3), "parts" as never), /path/, "路不是数组");
    const l0 = k.look();
    for (const key of ["_type", "_etag", "_timestamp"]) {
      throwsLike(() => w.put(x.pass, gid(3), [], [key], ["x"]), /reserved/, `put ${key}`);
      throwsLike(() => w.put(x.pass, gid(3), [key], ["a"], [1]), /reserved/, `put 往 ${key} 里`);
      throwsLike(() => w.delete(x.pass, gid(3), [], [key]), /reserved/, `delete ${key}`);
      throwsLike(() => w.delete(x.pass, gid(3), [key], ["a"]), /reserved/, `delete 往 ${key} 里`);
      throwsLike(() => w.insert(x.pass, gid(3), [key], [{ id: 9 }], { by: "id" }), /reserved/, `insert 进 ${key}`);
      throwsLike(() => w.put(x.pass, gid(3), [], ["name", key], ["x", "y"]), /reserved/, `一批里夹着 ${key}`);
    }
    eq(k.look(), l0, "拒的那些什么都没动");
    x.commit();
    eq(JSON.stringify(r.find(gid(3), ["parts"])), JSON.stringify([{ id: 2, at: [5, 5, 5] }]), "落定之后还在");
    k.aw.history.undo(); eq(r.find(gid(3), ["parts"]), undefined, "撤销回去"); eq(r.find(gid(3), ["tint"]), 3);
  });
  it("第 13 条：一步里改了三样东西，落定之后三样的戳是同一对新的；只动了一样的不动另两样", () => {
    const k = seeded(), w = W(k), r = k.aw.reader;
    const st = (n: number) => { const d = r.doc(gid(n))!; return `${d._etag}/${d._timestamp}`; };
    let x = direct(k);
    w.put(x.pass, gid(1), [], ["name"], ["盒"]);
    w.put(x.pass, gid(2), [], ["name"], ["图"]);
    w.delete(x.pass, gid(3), [], ["tint"]);
    x.commit();
    eq(`${st(1)} ${st(2)} ${st(3)} ${st(4)}`, "e1/t1 e1/t1 e1/t1 e0/t0", "三样同一对新戳，没动的那样不动");
    x = direct(k); w.put(x.pass, gid(2), [], ["name"], ["图二"]); x.commit();
    eq(`${st(1)} ${st(2)} ${st(3)} ${st(4)}`, "e1/t1 e2/t2 e1/t1 e0/t0", "只动一样，另两样不动");
    k.aw.history.undo(); eq(`${st(1)} ${st(2)} ${st(3)}`, "e1/t1 e1/t1 e1/t1", "撤销连戳一起回去");
  });
});

// ---- 大刀第十二刀发现的：同一步里新建、改了引用、再删掉，倒回去之后引用关系表对不上（待办） ----
// added 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十二刀第 3 段）。统筹 11-23 定成待办：lib/undo 这一刀不动，修不修、谁修、什么时候修由 user 定。
// 是 test/dependency.test.ts 第 2 条随机走抓到的。
// 表现：一个直接手势里 add(Y，m 指着 Z) → 把 m 改成指着 Q → remove(Y) → 落定（取消也一样）：
//   refs.to(Z) = [{Y, 1}]、refs.to(Q) = [{Y, −1}]，Y 却不在了；撤销、重做都带着；开着的时候是对的。
//   只 add 再 remove（中间不改）没事；改一样本来就在的东西再删掉它，也没事。add 换成 copy、改换成 repoint 一样出。
// 录到的通知（临时给 RefGraph.write 套一层日志录的，没进仓）：
//   add：名字那一层 Y：不在 → {m: Z}；put：Y 的字典里 m：Z → Q；remove：名字那一层 Y：{m: Q} → 不在；
//   落定（seal 把开头、结尾一样的名字倒回去）/ 取消（rewindTo）时只多叫了一下：Y 原来那个字典里 m：Q → Z——
//   那一刻 Y 不在树上，违反 lib/undo/json.ts 文件头不变量 3（「每一下原始的写发生的那一刻，它的容器在树上」）；
//   名字那一层的放回、删掉都没叫。引用关系表照这一下记：Y→Z +1、Y→Q −1。
//   命令手势里一条命令跑失败、整段退回去再重放：Y 收到四下，第一下同样落在离开了树的字典上。
// 原因的读法（没逐行核）：同一段里一个名字最上面那一层只记一次旧值（不在），后面整份删掉没有另记一行；
//   倒回时先在离开了树的字典上放里面那一行（照叫 onWrite），名字那一层「不在 → 不在」算同一个值、不做、不叫。
// 往外的后果：refs.from / to 列着不在的东西、次数可能是负的，一直错到 rebuildRefs()；lib/dependency 的 uses / usedBy
//   碰到负数抛「引用关系表的账不对」；inventory 的使用者数多算。树本身（has / doc）是对的。
/** 待办：测试体照样过类型检查、不跑；lib/undo/json.ts 倒回去那条路修好了把 waiting 换成 it。 */
const waiting = (name: string, body: () => void): void => { void body; todo(name); };
const Z12 = gid(0x203), Q12 = gid(0x204), Y12 = gid(0x209), M12 = gid(0x277);
function twelve(): ReturnType<typeof fresh> {
  const k = fresh();
  for (const x of [Z12, Q12]) k.aw.load.asset(x, { _type: "plain", _etag: null, _timestamp: null } as never);
  return k;
}
/** refs.to(Z)、refs.to(Q) 里没有 Y、没有负数；整张表 = 从头数。 */
function noStale(k: ReturnType<typeof fresh>, what: string): void {
  const r = k.aw.reader;
  for (const [t, name] of [[Z12, "Z"], [Q12, "Q"]] as const) {
    const rows = r.refs.to(t);
    assert(!rows.some((x) => x.guid === Y12), `${what}：refs.to(${name}) 里不该有 Y：${JSON.stringify(rows)}`);
    assert(rows.every((x) => x.count > 0), `${what}：refs.to(${name}) 里不该有负数：${JSON.stringify(rows)}`);
  }
  eq(JSON.stringify(refsLook(r, [Y12])), JSON.stringify(recount(r)), `${what}：引用关系表 = 从头数`);
}
function addChangeRemove(k: ReturnType<typeof fresh>, x: ReturnType<typeof direct>): void {
  W(k).add(x.pass, Y12, "plain", { m: { ref: Z12 } });
  W(k).put(x.pass, Y12, [], ["m"], [{ ref: Q12 }]);
  W(k).remove(x.pass, Y12);
}

describe("第十二刀发现：同一步里新建、改了引用、再删掉，倒回去之后引用关系表留下不在的东西和负数（待办，等 lib/undo/json.ts）", () => {
  waiting("直接手势 add(Y→Z) → 改成 Q → remove(Y) → 落定：refs.to(Z)、refs.to(Q) 里没有 Y、没有负数", () => {
    const k = twelve(), x = direct(k);
    addChangeRemove(k, x); noStale(k, "开着");
    x.commit(); noStale(k, "落定");
  });
  waiting("同上，取消：refs.to(Z)、refs.to(Q) 里没有 Y、没有负数", () => {
    const k = twelve(), x = direct(k);
    addChangeRemove(k, x);
    x.cancel(); noStale(k, "取消");
  });
  waiting("命令手势里 run add(Y→Z) / setProp 改成 Q / remove(Y) 之后一条命令跑失败（退回去重放）：手势开着时 refs.to(Z)、refs.to(Q) 里没有 Y、没有负数", () => {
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
