// test/asset-workpiece.test.ts —— 三维的工件的定点（大刀第四刀第 6 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第四刀）。只经 lib/undo/index.ts、lib/asset-workpiece/index.ts 和 kit。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { AssetWorkpiece, STORES, parseTableName, tableName, type AssetWriter } from "../lib/asset-workpiece/index.ts";
import { TYPES, Tagged, commands, fresh, gid, seeded, tagOf } from "./asset-workpiece-kit.ts";

const throwsLike = (f: () => unknown, re: RegExp, what: string): unknown => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`); return e; };
const direct = (k: ReturnType<typeof fresh>) => k.aw.gestures.begin({ label: "直接写", direct: true });
const W = (k: ReturnType<typeof fresh>) => k.aw.writer;

describe("第四刀定点 1：每个写的进门查（不满足 = 抛，什么都没动）", () => {
  it("名字和表名的小工具", () => {
    eq(tableName(gid(1), "pt"), `${gid(1)}/pt`);
    eq(JSON.stringify(parseTableName(`${gid(1)}/pt`)), JSON.stringify({ guid: gid(1), kind: "pt" }));
    for (const bad of ["x/pt", `${gid(1)}/`, `${gid(1)}`, `${gid(0xabc).toUpperCase()}/pt`, `${gid(1)}/a/b`]) eq(parseTableName(bad), null, bad);
    throwsLike(() => tableName(gid(1), "a/b"), /kind/, "种类里有 /"); throwsLike(() => tableName("nope", "a"), /GUID/, "坏 GUID");
    eq(JSON.stringify(STORES), JSON.stringify({ assets: "assets", geometry: "geometry", blobs: "blobs", view: "view" }));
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
      ["setProperty 没有", () => w.setProperty(p, gid(9), "a", 1), /no asset/],
      ["setProperty 保留的键", () => w.setProperty(p, gid(1), "_type", "plain"), /reserved/],
      ["setProperty 名字不是串", () => w.setProperty(p, gid(1), 3 as never, 1), /string/],
      ["setIn 空路", () => w.setIn(p, gid(1), [], 1), /non-empty/],
      ["setIn 保留的键", () => w.setIn(p, gid(1), ["_timestamp"], "t"), /reserved/],
      ["setIn 路穿过数", () => w.setIn(p, gid(1), ["name", "x"], 1), /goes through/],
      ["setIn 路上没有的键", () => w.setIn(p, gid(1), ["nope", "x"], 1), /not there/],
      ["addGeometry 没有", () => w.addGeometry(p, gid(9), "pt", 1, cols), /no asset/],
      ["addGeometry 类型不带几何（pic）", () => w.addGeometry(p, gid(2), "pt", 1, cols), /geometry/],
      ["addGeometry 类型不带几何（plain）", () => w.addGeometry(p, gid(3), "pt", 1, cols), /geometry/],
      ["addGeometry 种类有 /", () => w.addGeometry(p, gid(4), "a/b", 1, cols), /kind/],
      ["addGeometry 种类空", () => w.addGeometry(p, gid(4), "", 1, cols), /kind/],
      ["addGeometry 已经有", () => w.addGeometry(p, gid(1), "pt", 1, cols), /already/],
      ["addGeometry 列不对", () => w.addGeometry(p, gid(4), "pt", 2, cols), /./],
      ["removeGeometry 没这个种类", () => w.removeGeometry(p, gid(1), "zz"), /no kind/],
      ["removeGeometry 类型不带几何", () => w.removeGeometry(p, gid(3), "pt"), /geometry/],
      ["setBlob 类型不带 blob", () => w.setBlob(p, gid(1), new Tagged(1)), /blob/],
      ["setBlob 没有", () => w.setBlob(p, gid(9), new Tagged(1)), /no asset/],
      ["setView 名字不是串", () => w.setView(p, 1 as never, 1), /string/],
      ["setView 值不是 JSON", () => w.setView(p, "k", (() => 1) as never), /JSON/],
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
    w.setView(x.pass, "camera", { z: 2 }); eq(x.commit(), "committed");
    k.aw.gate = null;
    throwsLike(() => { k.aw.gate = 3 as never; }, /function or null/, "gate 不是函数");
  });
});

describe("第四刀定点 5：copy、repoint", () => {
  it("copy：类型、property（共用同一个冻住的值）、表（行号照原样、死行还是死行、看法的列不抄）；blob、view 不抄；_etag / _timestamp 是 null", () => {
    const k = seeded(), w = W(k);
    let x = direct(k); w.table(gid(1), "pt")!.removeRows(x.pass, [1]); x.commit();
    x = direct(k);
    w.copy(x.pass, gid(1), gid(9));
    const a = w.doc(gid(1))!, b = w.doc(gid(9))!;
    eq(b._type, "geo"); eq(b._etag, null); eq(b._timestamp, null);
    eq(JSON.stringify(Object.keys(b)), JSON.stringify(["_type", "_etag", "_timestamp", "name", "mat", "list"]), "键的先后");
    assert(b.mat === a.mat && b.list === a.list, "property 的值是同一个冻住的对象");
    eq(JSON.stringify(w.kinds(gid(9))), JSON.stringify(["ed", "pt"]));
    const ta = w.table(gid(1), "pt")!, tb = w.table(gid(9), "pt")!;
    eq(tb.end, ta.end); eq(tb.alive(1), false, "死行还是死行"); eq([0, 2, 3].every((r) => tb.alive(r)), true);
    eq(JSON.stringify(tb.columns().map((c) => c.name)), JSON.stringify(["p", "o"]), "看法的列不抄");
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
    x = direct(k);
    eq(w.repoint(x.pass, new Map([[gid(3), gid(6)]])), 2, "1 和 5 指着 3");
    const n1 = w.doc(gid(1))!, n5 = w.doc(gid(5))!;
    eq(JSON.stringify(n1.mat), JSON.stringify({ ref: gid(6) })); eq(JSON.stringify((n1.list as U.Json[])[2]), JSON.stringify({ deep: { ref: gid(6) } }));
    assert((n1.list as U.Json[])[0] === (d1.list as U.Json[])[0], "list 里没变的那一块还是原来的对象");
    assert(n5.keep === d5.keep, "没变的 property 还是原来的对象"); assert(w.doc(gid(2)) === d2, "没指着的东西整份没动");
    eq(n1._etag, d1._etag, "保留的键不动");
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
    L.geometry(gid(1), "pt", 1, [{ spec: { name: "p", type: "f64" }, data: [3] }]);
    L.view("v", 1);
    eq(k.aw.history.entries().length, 0); eq(pub, 0); eq(k.minted(), 0); eq(k.aw.reader.doc(gid(1))!._etag, "eX");
    throwsLike(() => L.geometry(gid(2), "pt", 1, []), /load the asset first/, "表在东西之前"); throwsLike(() => L.blob(gid(2), new Tagged(1)), /load the asset first/, "blob 在东西之前");
    throwsLike(() => L.asset(gid(1), { _type: "geo", _etag: null, _timestamp: null }), /already/, "已经有");
    throwsLike(() => L.asset(gid(2), { _etag: null, _type: "geo", _timestamp: null } as never), /starts with/, "头三个键的先后");
    throwsLike(() => L.asset(gid(2), { _type: "geo", _etag: 3, _timestamp: null } as never), /string or null/, "_etag 是数");
    const x = direct(k);
    throwsLike(() => L.asset(gid(2), { _type: "geo", _etag: null, _timestamp: null }), /step is open/, "asset");
    throwsLike(() => L.geometry(gid(1), "ed", 1, []), /step is open/, "geometry");
    throwsLike(() => L.blob(gid(1), new Tagged(1)), /step is open/, "blob");
    throwsLike(() => L.view("w", 1), /step is open/, "view");
    x.cancel();
  });
  it("没登记的类型照样放得进来，带几何、带 blob 都不拦；登记了的照登记查；add 只收登记了的", () => {
    const k = fresh(), L = k.aw.load;
    L.asset(gid(1), { _type: "alien", _etag: null, _timestamp: null, x: [1] });
    L.geometry(gid(1), "pt", 1, [{ spec: { name: "p", type: "f64" }, data: [1] }]); L.blob(gid(1), new Tagged(3));
    eq(tagOf(k.aw.reader.blob(gid(1))), 3); eq(k.aw.reader.kinds(gid(1)).join(), "pt");
    L.asset(gid(2), { _type: "plain", _etag: null, _timestamp: null });
    throwsLike(() => L.geometry(gid(2), "pt", 1, []), /does not carry geometry/, "plain 带几何"); throwsLike(() => L.blob(gid(2), new Tagged(4)), /does not carry a blob/, "plain 带 blob");
    const x = direct(k); throwsLike(() => k.aw.writer.add(x.pass, gid(3), "alien"), /not registered/, "add 没登记的"); x.cancel();
  });
});

describe("第四刀：构造", () => {
  it("坏的 opts = 抛", () => {
    const ok = { sources: { mintEtag: () => "e", now: () => "t" }, types: TYPES, commands: commands() };
    for (const [what, o] of [["没有 sources", { ...ok, sources: undefined }], ["types 不是对象", { ...ok, types: [] }], ["类型缺 blob", { ...ok, types: { a: { geometry: true } } }]] as const)
      throwsLike(() => new AssetWorkpiece(o as never), /AssetWorkpiece/, what);
    const aw = new AssetWorkpiece(ok);
    assert(aw.gestures.table.get("add") !== undefined, "命令表接上了");
    const w: AssetWriter = aw.writer; assert(Object.isFrozen(w) && Object.isFrozen(aw.reader), "两个面冻住");
  });
});
